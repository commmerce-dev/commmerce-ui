// scripts/cloudflare/commmerceui-proxy.js (review R9), with the origin fetch stubbed.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../cloudflare/commmerceui-proxy.js';

let calls;
let reply;
beforeEach(() => {
  calls = [];
  reply = () => new Response('ok', { status: 200, headers: { 'content-type': 'text/html', 'set-cookie': 'blog=1; Path=/' } });
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return reply();
  };
});

const req = (path, init = {}) => new Request(`https://commmerce.com${path}`, init);

test('forwards a page to the blog origin without cookies or Authorization', async () => {
  const res = await worker.fetch(req('/commmerceui/app.js?v=1', {
    headers: { cookie: 'session=secret', authorization: 'Bearer secret', accept: 'text/javascript', 'if-none-match': '"abc"', 'x-custom': 'y' },
  }));
  assert.equal(res.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://blog.commmerce.com/blog/commmerceui/app.js?v=1');
  const h = calls[0].init.headers;
  assert.equal(h.get('cookie'), null);
  assert.equal(h.get('authorization'), null);
  assert.equal(h.get('x-custom'), null);
  assert.equal(h.get('accept'), 'text/javascript');
  assert.equal(h.get('if-none-match'), '"abc"');
  assert.equal(calls[0].init.method, 'GET');
  assert.equal(calls[0].init.redirect, 'manual');
});

test('adds security headers and drops Set-Cookie from the origin', async () => {
  const res = await worker.fetch(req('/commmerceui/'));
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.match(res.headers.get('content-security-policy'), /frame-ancestors 'self'/);
  assert.match(res.headers.get('content-security-policy'), /object-src 'none'/);
  assert.equal(res.headers.get('set-cookie'), null);
  assert.equal(res.headers.get('content-type'), 'text/html');
});

test('HEAD is forwarded as HEAD', async () => {
  await worker.fetch(req('/commmerceui/', { method: 'HEAD' }));
  assert.equal(calls[0].init.method, 'HEAD');
});

for (const method of ['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']) {
  test(`refuses ${method} without calling the origin`, async () => {
    const res = await worker.fetch(req('/commmerceui/', { method, ...(method === 'POST' || method === 'PUT' || method === 'PATCH' ? { body: 'x' } : {}) }));
    assert.equal(res.status, 405);
    assert.equal(res.headers.get('allow'), 'GET, HEAD');
    assert.equal(calls.length, 0);
  });
}

for (const path of [
  '/commmerceui/..%2f..%2fwp-admin',
  '/commmerceui/%2e%2e/%2e%2e/x',
  '/commmerceui/%2E%2E/x',
  '/commmerceui/a%5c..%5cb',
  '/commmerceui/a%2Fb',
  '/commmerceui/../../etc/passwd', // the URL parser collapses this to /etc/passwd, outside the prefix
  '/commmerceuix/app.js',
]) {
  test(`refuses ${path}`, async () => {
    const res = await worker.fetch(req(path));
    assert.equal(res.status, 400);
    assert.equal(calls.length, 0);
  });
}

test('a bare /commmerceui redirects to the trailing-slash address, keeping the query', async () => {
  const res = await worker.fetch(req('/commmerceui?x=1'));
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), 'https://commmerce.com/commmerceui/?x=1');
  assert.equal(calls.length, 0);
});

test('rewrites an origin redirect onto the public address', async () => {
  reply = () => new Response(null, { status: 301, headers: { location: 'https://blog.commmerce.com/blog/commmerceui/v/1.0.0/' } });
  const res = await worker.fetch(req('/commmerceui/v/1.0.0'));
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), 'https://commmerce.com/commmerceui/v/1.0.0/');
  reply = () => new Response(null, { status: 302, headers: { location: '/blog/commmerceui/x/' } });
  const rel = await worker.fetch(req('/commmerceui/x'));
  assert.equal(rel.headers.get('location'), '/commmerceui/x/');
  assert.equal(rel.headers.get('x-content-type-options'), 'nosniff');
});

// The Review API, remote MCP and docs forms sit under /commmerceui/api/ (review P2).
test('passes a Review API POST through with its body, Authorization and Content-Type, but no cookies', async () => {
  reply = () => new Response('{"id":"rv_1"}', { status: 201, headers: { 'content-type': 'application/json', 'set-cookie': 'x=1' } });
  const res = await worker.fetch(req('/commmerceui/api/v1/reviews?wait=1', {
    method: 'POST', body: '{"title":"t"}',
    headers: { authorization: 'Bearer cmr_k', 'content-type': 'application/json', cookie: 'session=secret', origin: 'https://commmerce.com' },
  }));
  assert.equal(res.status, 201);
  assert.equal(res.headers.get('set-cookie'), null);
  assert.equal(calls[0].url, 'https://blog.commmerce.com/blog/commmerceui/api/v1/reviews?wait=1');
  assert.equal(calls[0].init.method, 'POST');
  const h = calls[0].init.headers;
  assert.equal(h.get('authorization'), 'Bearer cmr_k');
  assert.equal(h.get('content-type'), 'application/json');
  assert.equal(h.get('origin'), 'https://commmerce.com');
  assert.equal(h.get('cookie'), null);
  assert.equal(await new Response(calls[0].init.body).text(), '{"title":"t"}');
});

test('passes a CORS preflight through with its request headers', async () => {
  reply = () => new Response(null, { status: 204, headers: { 'access-control-allow-origin': 'https://commmerce.com' } });
  const res = await worker.fetch(req('/commmerceui/api/v1/public/feedback', {
    method: 'OPTIONS', headers: { origin: 'https://commmerce.com', 'access-control-request-method': 'POST', 'access-control-request-headers': 'content-type' },
  }));
  assert.equal(res.status, 204);
  assert.equal(res.headers.get('access-control-allow-origin'), 'https://commmerce.com');
  const h = calls[0].init.headers;
  assert.equal(calls[0].init.method, 'OPTIONS');
  assert.equal(h.get('access-control-request-method'), 'POST');
  assert.equal(h.get('access-control-request-headers'), 'content-type');
  assert.equal(calls[0].init.body, undefined);
});

test('passes the remote MCP session headers and a GET with Authorization', async () => {
  await worker.fetch(req('/commmerceui/api/mcp', { headers: { authorization: 'Bearer cmr_k', 'mcp-session-id': 's1', 'mcp-protocol-version': '2025-06-18' } }));
  const h = calls[0].init.headers;
  assert.equal(h.get('authorization'), 'Bearer cmr_k');
  assert.equal(h.get('mcp-session-id'), 's1');
  assert.equal(h.get('mcp-protocol-version'), '2025-06-18');
});

for (const method of ['PUT', 'PATCH', 'DELETE']) {
  test(`passes an API ${method} through`, async () => {
    const res = await worker.fetch(req('/commmerceui/api/v1/keys/k1', { method, ...(method === 'DELETE' ? {} : { body: 'x' }) }));
    assert.equal(res.status, 200);
    assert.equal(calls[0].init.method, method);
  });
}

test('the API path still refuses traversal, and a lookalike prefix is not the API', async () => {
  // %2e%2e is collapsed by the URL parser (out of /api/, so 405 for a POST); %2f stays and is refused (400).
  for (const [path, status] of [['/commmerceui/api/..%2f..%2fwp-admin', 400], ['/commmerceui/api/a%5cb', 400], ['/commmerceui/api/%2e%2e/x', 405]]) {
    const res = await worker.fetch(req(path, { method: 'POST', body: 'x' }));
    assert.equal(res.status, status, path);
  }
  for (const path of ['/commmerceui/apix/v1', '/commmerceui/api']) {
    const res = await worker.fetch(req(path, { method: 'POST', body: 'x' }));
    assert.equal(res.status, 405, path);
  }
  assert.equal(calls.length, 0);
});

test('static paths still drop Authorization', async () => {
  await worker.fetch(req('/commmerceui/v/1.0.0/cdn.js', { headers: { authorization: 'Bearer x', 'content-type': 'text/plain' } }));
  assert.equal(calls[0].init.headers.get('authorization'), null);
  assert.equal(calls[0].init.headers.get('content-type'), null);
});

// Review P42: the docs status page sends its private token in x-status-token; the Worker dropped it. Client-IP headers
// are not copied: Cloudflare sets CF-Connecting-IP on the same-zone origin request itself, and copying a visitor's own
// CF-Connecting-IP or X-Forwarded-For would let them choose the IP the origin's per-IP limits see.
test('passes the docs status token through on the API, not on static paths', async () => {
  await worker.fetch(req('/commmerceui/api/v1/public/items/fb_1', { headers: { 'x-status-token': 'tok_1', cookie: 'a=b' } }));
  assert.equal(calls[0].init.headers.get('x-status-token'), 'tok_1');
  assert.equal(calls[0].init.headers.get('cookie'), null);
  await worker.fetch(req('/commmerceui/app.js', { headers: { 'x-status-token': 'tok_1' } }));
  assert.equal(calls[1].init.headers.get('x-status-token'), null);
});

test('a client-sent CF-Connecting-IP or X-Forwarded-For is not copied to the origin', async () => {
  await worker.fetch(req('/commmerceui/api/v1/public/feedback', { method: 'POST', body: '{}', headers: { 'content-type': 'application/json', 'cf-connecting-ip': '1.2.3.4', 'x-forwarded-for': '5.6.7.8' } }));
  const h = calls[0].init.headers;
  assert.equal(h.get('cf-connecting-ip'), null);
  assert.equal(h.get('x-forwarded-for'), null);
});

test('with PROXY_KEY set, API requests carry the edge-seen visitor IP and the key; docs requests do not', async () => {
  const env = { PROXY_KEY: 'k_test' };
  await worker.fetch(req('/commmerceui/api/v1/public/feedback', { method: 'POST', body: '{}', headers: { 'cf-connecting-ip': '203.0.113.7', 'x-forwarded-for': '5.6.7.8' } }), env);
  const api = calls[0].init.headers;
  assert.equal(api.get('x-commmerce-client-ip'), '203.0.113.7');
  assert.equal(api.get('x-commmerce-proxy-key'), 'k_test');
  assert.equal(api.get('x-forwarded-for'), null);
  await worker.fetch(req('/commmerceui/app.js', { headers: { 'cf-connecting-ip': '203.0.113.7' } }), env);
  const docs = calls[1].init.headers;
  assert.equal(docs.get('x-commmerce-client-ip'), null);
  assert.equal(docs.get('x-commmerce-proxy-key'), null);
});

test('a visitor cannot set the client-IP or key headers themselves', async () => {
  await worker.fetch(req('/commmerceui/api/mcp', { method: 'POST', body: '{}', headers: { 'x-commmerce-client-ip': '9.9.9.9', 'x-commmerce-proxy-key': 'guess' } }));
  const h = calls[0].init.headers;
  assert.equal(h.get('x-commmerce-client-ip'), null);
  assert.equal(h.get('x-commmerce-proxy-key'), null);
});

test('without PROXY_KEY nothing extra is sent (safe before the secret is added)', async () => {
  await worker.fetch(req('/commmerceui/api/v1/health', { headers: { 'cf-connecting-ip': '203.0.113.7' } }), {});
  assert.equal(calls[0].init.headers.get('x-commmerce-client-ip'), null);
});

test('with PROXY_KEY set, a visitor-sent x-commmerce-client-ip loses to the edge value, and is dropped when there is none', async () => {
  const env = { PROXY_KEY: 'k_test' };
  await worker.fetch(req('/commmerceui/api/mcp', { method: 'POST', body: '{}', headers: { 'cf-connecting-ip': '203.0.113.7', 'x-commmerce-client-ip': '9.9.9.9', 'x-commmerce-proxy-key': 'guess' } }), env);
  assert.equal(calls[0].init.headers.get('x-commmerce-client-ip'), '203.0.113.7');
  assert.equal(calls[0].init.headers.get('x-commmerce-proxy-key'), 'k_test');
  await worker.fetch(req('/commmerceui/api/mcp', { method: 'POST', body: '{}', headers: { 'x-commmerce-client-ip': '9.9.9.9' } }), env);
  assert.equal(calls[1].init.headers.get('x-commmerce-client-ip'), null);
  assert.equal(calls[1].init.headers.get('x-commmerce-proxy-key'), null);
});

test('the key never appears in the response the visitor gets', async () => {
  reply = () => new Response('ok', { status: 200, headers: { 'x-commmerce-proxy-key': 'echoed' } });
  const res = await worker.fetch(req('/commmerceui/api/v1/health', { headers: { 'cf-connecting-ip': '203.0.113.7' } }), { PROXY_KEY: 'k_test' });
  assert.equal([...res.headers.values()].some((v) => v.includes('k_test')), false);
});
