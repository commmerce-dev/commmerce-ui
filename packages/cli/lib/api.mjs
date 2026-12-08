// Client for the Commmerce review service (API v1). The key comes from COMMMERCE_REVIEW_KEY; keys are issued by
// Commmerce by email, after a request on the key form (KEY_FORM; `commmerce key request` and request_key give its link).

export const FEEDBACK_FORM = 'https://commmerce.com/commmerceui/#apps--feedback';
export const DEFAULT_BASE = 'https://commmerce.com/commmerceui/api/v1';
export const KEY_FORM = 'https://commmerce.com/commmerceui/#apps--key';
export const KEY_HELP = `Set COMMMERCE_REVIEW_KEY to your review key. Get one by email with the key form: ${KEY_FORM}`;
const KEY_MAX = { email: 200, name: 100, team: 60 };
/**
 * The key form's address with the person's details filled in. The form has an anti-spam check, so neither the CLI nor an
 * agent can send it: the person opens the link and sends it. Values travel in the # part, which browsers never send to
 * a server. @param {{ email?: unknown, name?: unknown, team?: unknown }} [v]
 */
export function keyFormUrl(v = {}) {
  const q = new URLSearchParams();
  for (const k of /** @type {const} */ (['email', 'name', 'team'])) {
    const x = typeof v[k] === 'string' ? v[k].trim().slice(0, KEY_MAX[k]) : '';
    if (x) q.set(k, x);
  }
  const qs = q.toString();
  return qs ? `${KEY_FORM}?${qs}` : KEY_FORM;
}
export const keyFormAnswer = (/** @type {{ email?: unknown, name?: unknown, team?: unknown }} */ v) => ({
  form_url: keyFormUrl(v),
  message: 'Open the key form, check your details and send it (it has an anti-spam check, so only you can send it). Commmerce then emails the key with the one command that adds it.',
});

/**
 * Null when `base` may receive the review key and submissions: https, or plain http only on this computer (a local
 * copy of the service). Otherwise the reason it is refused. COMMMERCE_REVIEW_URL pointing anywhere else would hand
 * the Bearer key and the screens to whoever answers. @param {string} base
 */
export function refuseBase(base) {
  let u;
  try { u = new URL(base); } catch { return `COMMMERCE_REVIEW_URL is not a valid address: ${base}`; }
  if (u.protocol === 'https:') return null;
  if (u.protocol === 'http:' && ['localhost', '127.0.0.1', '[::1]'].includes(u.hostname)) return null;
  return `COMMMERCE_REVIEW_URL must be an https address (plain http only for localhost); got ${u.protocol}//${u.host}. Nothing was sent.`;
}

/**
 * A notice when `base` is not Commmerce's own review service (review R36): the privacy promise (seen only by Commmerce
 * and your team, deleted after 30 days) is about that service, and whoever runs another address decides what happens
 * there. Null for the default address. @param {string} base
 */
export function otherServiceNotice(base) {
  if (base.replace(/\/+$/, '') === DEFAULT_BASE) return null;
  let host = base;
  try { host = new URL(base).host; } catch { /* refuseBase reports it */ }
  return `Note: sending to ${host} (COMMMERCE_REVIEW_URL), not Commmerce's review service. Commmerce's privacy promise covers its own service only.`;
}

export class ApiError extends Error {
  /** @param {number} status @param {string} code @param {string} message */
  constructor(status, code, message) { super(message); this.status = status; this.code = code; }
}

/** @param {{ key?: string, base?: string, fetch?: typeof fetch, warn?: (message: string) => void }} [opts] */
export function createClient(opts = {}) {
  const key = opts.key ?? process.env.COMMMERCE_REVIEW_KEY;
  const base = (opts.base ?? process.env.COMMMERCE_REVIEW_URL ?? DEFAULT_BASE).replace(/\/+$/, '');
  const f = opts.fetch ?? fetch;
  const warn = opts.warn ?? ((/** @type {string} */ m) => { process.stderr.write(`${m}\n`); });
  let warned = false;

  /** @param {string} method @param {string} path @param {unknown} [body] @returns {Promise<any>} */
  async function call(method, path, body) {
    if (!key) throw new ApiError(0, 'no_key', KEY_HELP);
    const refused = refuseBase(base);
    if (refused) throw new ApiError(0, 'insecure_base', refused);
    const notice = otherServiceNotice(base);
    if (notice && !warned) { warned = true; warn(notice); } // stderr: stdout stays the MCP protocol / --json output
    let res;
    try {
      res = await f(base + path, {
        method,
        headers: { authorization: `Bearer ${key}`, accept: 'application/json', ...(body === undefined ? {} : { 'content-type': 'application/json' }) },
        body: body === undefined ? undefined : JSON.stringify(body),
        // Never follow a redirect: fetch drops the key on another origin but re-sends the body (source files,
        // screenshots), even to plain http (review P27).
        redirect: 'error',
      });
    } catch (e) {
      if (e instanceof Error && /redirect/i.test(`${e.message} ${/** @type {any} */ (e).cause?.message ?? ''}`)) {
        throw new ApiError(0, 'redirect', `${base} answered with a redirect; nothing was sent there. Check COMMMERCE_REVIEW_URL.`);
      }
      throw new ApiError(0, 'network', `Could not reach ${base}: ${e instanceof Error ? e.message : e}`);
    }
    if (res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400)) {
      throw new ApiError(res.status, 'redirect', `${base} answered with a redirect; nothing was sent there. Check COMMMERCE_REVIEW_URL.`);
    }
    const text = await res.text();
    let data = null;
    try { data = text ? JSON.parse(text) : null; } catch { /* not JSON */ }
    if (!res.ok) {
      const msg = data?.error?.message ?? `HTTP ${res.status}`;
      throw new ApiError(res.status, data?.error?.code ?? 'http', res.status === 401 ? `${msg} ${KEY_HELP}` : msg);
    }
    // The notice also travels in the result: an MCP client never shows the server's stderr (review P27).
    if (notice && data && typeof data === 'object' && !Array.isArray(data)) return { ...data, service_notice: notice };
    return data;
  }

  return {
    base,
    hasKey: !!key,
    /** The notice when `base` is not Commmerce's own service, else null (also added to every result as service_notice). */
    notice: otherServiceNotice(base),
    /** @param {object} body */
    submitReview: (body) => call('POST', '/reviews', body),
    /** @param {string} id */
    getItem: (id) => call('GET', `/reviews/${encodeURIComponent(id)}`),
    listItems: () => call('GET', '/reviews'),
    /** @param {{name: string, need: string, app: string, example?: string}} body */
    requestComponent: (body) => call('POST', '/component-requests', body),
    /** @param {{kind: string, title: string, body: string, app?: string, images?: string[]}} body */
    sendFeedback: (body) => call('POST', '/feedback', body),
    /**
     * Since 1.25.0 keys are requested on the key form (it has an anti-spam check): this returns its link with the
     * details filled in, and sends nothing. @param {{email?: string, name?: string, team?: string}} [args]
     */
    requestKey: async (args) => keyFormAnswer(args ?? {}),
  };
}

const FINAL = ['done', 'failed'];
/**
 * Polls an item until it is done/failed (or needs-owner, which can take days), or the timeout passes.
 * @param {ReturnType<typeof createClient>} client @param {string} id
 * @param {{ timeoutS?: number, onPoll?: (item: any) => void, sleep?: (ms: number) => Promise<void>, untilNeedsOwner?: boolean }} [opts]
 */
export async function waitFor(client, id, opts = {}) {
  const sleep = opts.sleep ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const deadline = Date.now() + (opts.timeoutS ?? 1800) * 1000;
  for (;;) {
    const item = await client.getItem(id);
    opts.onPoll?.(item);
    if (FINAL.includes(item.status) || (item.status === 'needs-owner' && opts.untilNeedsOwner !== false)) return { item, timedOut: false };
    const wait = Math.min(Math.max(item.poll_after_s ?? 60, 5), 300) * 1000;
    if (Date.now() + wait > deadline) return { item, timedOut: true };
    await sleep(wait);
  }
}
