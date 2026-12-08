// Cloudflare Worker "commmerceui-proxy" (commmerce.com zone).
// Routes: commmerce.com/commmerceui, commmerce.com/commmerceui/* and cdn.commmerce.com/commmerceui/* (added 22 Nov 2026)
// Serves the docs at commmerce.com/commmerceui/ from the blog server, which keeps serving them at
// /blog/commmerceui/ (nginx `location ^~ /blog/commmerceui/`). Same pattern as the blog-proxy Worker.
// Paste this file into the Worker in the Cloudflare dashboard; this copy is the record of what runs there.
//
// What it lets through (review R9): the docs are static files, so
// - only GET and HEAD (anything else: 405);
// - a path that could climb out of /blog/commmerceui/ (a `..` segment, an encoded dot, slash or backslash) is refused (400);
// - the request to the origin is built fresh with a short list of headers: never the visitor's cookies or Authorization;
// - the origin can't set cookies on commmerce.com (Set-Cookie is dropped), and every response gets nosniff, a referrer
//   policy and a CSP that blocks plugins, <base> rewrites, foreign form targets and framing by other sites.
//   script-src is not restricted yet: the page and its srcdoc examples use inline scripts.
// The Review API, the remote MCP server and the docs forms live under the same route, at /commmerceui/api/ (review P2).
// They are passed through with their method and body, and with the headers an API needs (Authorization, Content-Type,
// Origin, CORS preflight, MCP session, the docs status page's x-status-token: review P42); cookies still never reach
// the origin and Set-Cookie never reaches the visitor. Client-IP headers are not copied (review P42): a visitor's own
// X-Forwarded-For must not choose the IP the origin's per-IP limits see.
// The visitor's IP (8 Dec 2026): on this subrequest Cloudflare sets CF-Connecting-IP to the Worker's own address, so
// every visitor looked like one IP to the review service's per-IP limits. API requests now carry the visitor's address
// as Cloudflare saw it at the edge (CF-Connecting-IP on the incoming request: Cloudflare sets it, a visitor can't) in
// x-commmerce-client-ip, with the shared secret PROXY_KEY in x-commmerce-proxy-key. The service trusts the IP only when
// the key matches, so a request that reaches the origin directly can't choose its IP. PROXY_KEY is a Worker secret
// (Settings > Variables and Secrets); without it nothing extra is sent.
// Tests: scripts/test/cloudflare-proxy.test.mjs.
const ORIGIN = 'https://blog.commmerce.com';
const PUBLIC_PREFIX = '/commmerceui';
const ORIGIN_PREFIX = '/blog/commmerceui';

const FORWARD_HEADERS = ['accept', 'accept-encoding', 'accept-language', 'cache-control', 'if-modified-since', 'if-none-match', 'if-range', 'range', 'user-agent'];
const API_PREFIX = `${PUBLIC_PREFIX}/api/`;
const API_HEADERS = [...FORWARD_HEADERS, 'authorization', 'content-type', 'content-length', 'origin', 'access-control-request-method',
  'access-control-request-headers', 'mcp-session-id', 'mcp-protocol-version', 'last-event-id', 'x-status-token'];
const SECURITY_HEADERS = {
  'x-content-type-options': 'nosniff',
  'referrer-policy': 'strict-origin-when-cross-origin',
  'content-security-policy': "object-src 'none'; base-uri 'self'; form-action 'self'; frame-ancestors 'self'",
};

const plain = (status, text, extra = {}) =>
  new Response(text, { status, headers: { 'content-type': 'text/plain; charset=utf-8', ...SECURITY_HEADERS, ...extra } });

// The raw path as sent (before any decoding), so encoded tricks are seen as they are.
function unsafePath(rawPath) {
  if (/%2e|%2f|%5c|\\/i.test(rawPath)) return true;
  return rawPath.split('/').some((seg) => seg === '..' || seg === '.');
}

export default {
  async fetch(request, env = {}) {
    const url = new URL(request.url);
    const api = url.pathname.startsWith(API_PREFIX);
    if (!api && request.method !== 'GET' && request.method !== 'HEAD') {
      return plain(405, 'Method not allowed', { allow: 'GET, HEAD' });
    }
    // The page uses relative links, so it needs the trailing slash.
    if (url.pathname === PUBLIC_PREFIX) {
      return Response.redirect(`https://commmerce.com${PUBLIC_PREFIX}/${url.search}`, 301);
    }
    if (!url.pathname.startsWith(`${PUBLIC_PREFIX}/`) || unsafePath(url.pathname)) return plain(400, 'Bad request');
    const target = `${ORIGIN}${ORIGIN_PREFIX}${url.pathname.slice(PUBLIC_PREFIX.length)}${url.search}`;
    const headers = new Headers();
    for (const name of api ? API_HEADERS : FORWARD_HEADERS) {
      const v = request.headers.get(name);
      if (v !== null) headers.set(name, v);
    }
    const visitorIp = request.headers.get('cf-connecting-ip');
    if (api && env.PROXY_KEY && visitorIp) {
      headers.set('x-commmerce-client-ip', visitorIp);
      headers.set('x-commmerce-proxy-key', env.PROXY_KEY);
    }
    const hasBody = api && request.method !== 'GET' && request.method !== 'HEAD' && request.body !== null;
    const res = await fetch(target, {
      method: request.method, headers, redirect: 'manual',
      ...(hasBody ? { body: request.body, duplex: 'half' } : {}),
    });
    const out = new Headers(res.headers);
    out.delete('set-cookie');
    for (const [k, v] of Object.entries(SECURITY_HEADERS)) out.set(k, v);
    // Keep any redirect the origin sends on the public address.
    const loc = res.headers.get('location');
    if (loc) {
      const fixed = loc.replace(`${ORIGIN}${ORIGIN_PREFIX}`, `https://commmerce.com${PUBLIC_PREFIX}`)
        .replace(new RegExp(`^${ORIGIN_PREFIX}`), PUBLIC_PREFIX);
      out.set('location', fixed);
    }
    return new Response(res.body, { status: res.status, statusText: res.statusText, headers: out });
  },
};
