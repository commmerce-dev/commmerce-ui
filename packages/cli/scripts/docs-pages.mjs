// Renders the docs site's own guide pages (patterns, foundations, get started, apps, releases) to plain text for
// `commmerce docs <page>`, the MCP tool get_docs and llms-full.txt. It runs the real page functions from docs/app.js
// (so the text can never disagree with the site) in Node, with stand-ins for the browser: every DOM call is a no-op,
// docs/vendor/* is filled from the built packages, and fetch reads local files. Nothing is fetched from the network.
// The build fails if a page doesn't render or comes out nearly empty, so a docs change that breaks this is caught.
import { cpSync, mkdtempSync, rmSync, writeFileSync, readFileSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL, fileURLToPath } from 'node:url';

// Sections served as pages. Components come from components.json (richer), icons are a gallery, so both are left out.
const SECTIONS = ['start', 'apps', 'templates', 'patterns', 'foundations', 'releases'];

/** A value that accepts any property read, call, `new` or assignment, for browser APIs the page scripts touch. */
function anything() {
  /** @type {any} */
  const p = new Proxy(function () {}, {
    get: (_, k) => (k === Symbol.toPrimitive ? () => '' : k === 'then' ? undefined : k === Symbol.iterator ? function* () {} : k === 'length' ? 0 : p),
    apply: () => p, construct: () => p, set: () => true, has: () => false,
  });
  return p;
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', '#39': "'", apos: "'", nbsp: ' ', rarr: '→', larr: '←', middot: '·', mdash: '—', ndash: '–', hellip: '…', times: '×', check: '✓' };
const decode = (s) => s.replace(/&(#x[0-9a-f]+|#\d+|[a-z0-9]+);/gi, (m, e) => (e[0] === '#' ? String.fromCodePoint(e[1] === 'x' || e[1] === 'X' ? parseInt(e.slice(2), 16) : Number(e.slice(1))) : ENTITIES[e] ?? m));

/** Page HTML to Markdown-ish text: headings, lists, tables, code. Live examples and controls are dropped. @param {string} html */
export function htmlToText(html) {
  let s = String(html);
  /** @type {string[]} */
  const kept = [];
  const keep = (/** @type {string} */ t) => `\uE000${kept.push(t) - 1}\uE000`;
  s = s.replace(/<(script|style|iframe|template|form|cm-option-group|cm-icon)\b[\s\S]*?<\/\1>/gi, '');
  s = s.replace(/<button\b[^>]*class="copy"[^>]*>[\s\S]*?<\/button>/gi, ''); // copy buttons; other buttons (swatches) keep their text
  s = s.replace(/<a class="anchor"[^>]*>[\s\S]*?<\/a>/gi, '');
  // Tab bars, copy buttons and example toolbars.
  s = s.replace(/<div class="(code-bar|ex-bar|tabs)\b[^"]*"[^>]*>[\s\S]*?<\/div>/gi, '');
  s = s.replace(/<span class="code-label">[\s\S]*?<\/span>/gi, '');
  // Code: the visible language only (HTML; the React tab is generated from it). Code is escaped in the page, so it is
  // set aside before tags are removed and put back at the end.
  s = s.replace(/<pre\b[^>]*\bhidden\b[^>]*>[\s\S]*?<\/pre>/gi, '');
  s = s.replace(/<pre\b[^>]*>([\s\S]*?)<\/pre>/gi, (_, c) => `\n\n${keep(`\`\`\`\n${decode(c.replace(/<[^>]+>/g, '')).replace(/^\n+|\n+$/g, '')}\n\`\`\``)}\n\n`);
  s = s.replace(/<code\b[^>]*>([\s\S]*?)<\/code>/gi, (_, c) => keep(`\`${decode(c.replace(/<[^>]+>/g, ''))}\``));
  // Live examples (rendered components) are not text.
  s = s.replace(/<div class="ex-stage[^"]*"[^>]*>[\s\S]*?(?=<div class="code|\uE000)/gi, '');
  s = s.replace(/<h([1-4])\b[^>]*>([\s\S]*?)<\/h\1>/gi, (_, n, t) => `\n\n${'#'.repeat(Number(n))} ${t.replace(/<[^>]+>/g, '').trim()}\n\n`);
  // Inline elements side by side ("Modal Button", "bg-page #f6f6f6") keep a space between them.
  s = s.replace(/<\/(strong|b|a|span|small|em|i)>(?=[^\s.,;:)\]!?'"<]|<(?!\/))/gi, '</$1> ');
  s = s.replace(/<(strong|b)\b[^>]*>([\s\S]*?)<\/\1>/gi, '**$2**');
  s = s.replace(/<a\b[^>]*href="#(\/[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, '$2 (docs $1)');
  s = s.replace(/<a\b[^>]*href="(https?:[^"]*)"[^>]*>([\s\S]*?)<\/a>/gi, (m, u, t) => (t.replace(/<[^>]+>/g, '').trim() === u ? u : `${t} (${u})`));
  s = s.replace(/<li\b[^>]*>/gi, '\n- ').replace(/<\/li>/gi, '');
  s = s.replace(/<tr\b[^>]*>/gi, '\n').replace(/<\/t[dh]>\s*<t[dh]\b[^>]*>/gi, ' | ');
  s = s.replace(/<(p|div|ul|ol|table|section|figure|figcaption|br|dl|dt|dd|blockquote|cm-[a-z-]+)\b[^>]*>/gi, '\n')
    .replace(/<\/(p|div|ul|ol|table|section|figure|figcaption|dl|dt|dd|blockquote|cm-[a-z-]+)>/gi, '\n');
  // Inline elements side by side ("Modal Button", "bg-page #f6f6f6") keep a space between them.
  s = s.replace(/<[^>]+>/g, '');
  s = decode(s);
  const out = [];
  for (const raw of s.split('\n')) {
    const line = raw.replace(/[ \t]+/g, ' ').trim();
    if (line === '-') continue; // a list item that starts with a heading or a block
    if (!line && (out.length === 0 || out[out.length - 1] === '')) continue;
    out.push(line);
  }
  return out.join('\n').trim().replace(/\uE000(\d+)\uE000/g, (_, i) => kept[Number(i)]);
}

/** The token list, which the tokens page fills in the browser. @param {{ tokens: any[] }} data */
export function tokensText(data) {
  const fam = new Map();
  for (const t of data.tokens) { if (!fam.has(t.family)) fam.set(t.family, []); fam.get(t.family).push(t); }
  const out = ['## Every token'];
  for (const [f, list] of fam) {
    out.push('', `### ${f}`);
    for (const t of list) {
      const v = typeof t.value === 'object' && t.value ? `${t.value.light} (dark ${t.value.dark})` : t.value;
      out.push(`- ${t.cssVar ?? t.name}: ${v}${t.usage ? `. ${t.usage}` : ''}`);
    }
  }
  return out.join('\n');
}

/**
 * Renders every guide page. Needs the packages built (ui, tokens, icons) and the CLI's package.json version.
 * @param {string} root repo root @returns {Promise<{ path: string, title: string, section: string, text: string }[]>}
 */
export async function renderDocsPages(root) {
  const tmp = mkdtempSync(join(tmpdir(), 'cm-docs-pages-'));
  const saved = {};
  const set = (k, v) => { saved[k] = Object.getOwnPropertyDescriptor(globalThis, k); Object.defineProperty(globalThis, k, { value: v, configurable: true, writable: true }); };
  try {
    for (const f of ['app.js', 'content.js', 'site.js', 'releases.js', 'starters.js', 'templates.js']) cpSync(join(root, 'docs', f), join(tmp, f));
    writeFileSync(join(tmp, 'package.json'), '{"type":"module"}');
    mkdirSync(join(tmp, 'vendor', 'icons'), { recursive: true });
    // Not the component bundle (it needs a real DOM): the built-in strings for real, the rest as no-ops (only used on clicks).
    writeFileSync(join(tmp, 'vendor/commmerce-ui.js'), `export { getDefaultStrings } from ${JSON.stringify(pathToFileURL(join(root, 'packages/ui/dist/localize.js')).href)};\nexport const undoable = () => {}, showToast = () => {};\n`);
    cpSync(join(root, 'packages/ui/dist/custom-elements.json'), join(tmp, 'vendor/custom-elements.json'));
    cpSync(join(root, 'packages/tokens/dist/tokens.json'), join(tmp, 'vendor/tokens.json'));
    cpSync(join(root, 'packages/icons/dist/index.js'), join(tmp, 'vendor/icons/index.js'));
    const { version } = JSON.parse(readFileSync(join(root, 'packages/cli/package.json'), 'utf8'));
    writeFileSync(join(tmp, 'vendor/version.js'), `export const VERSION = '${version}';\nexport const LOADER_KB = 0, CDN_KB = 0;\n`);
    // Expose the page table; the browser build never sees this line.
    writeFileSync(join(tmp, 'app.js'), `${readFileSync(join(tmp, 'app.js'), 'utf8')}\nexport { pages as __pages, SECTIONS as __SECTIONS };\n`);

    // Load the strings module (and Lit) before the stand-ins exist: Lit checks for browser globals when it loads.
    await import(pathToFileURL(join(root, 'packages/ui/dist/localize.js')).href);
    const any = anything();
    for (const k of ['document', 'localStorage', 'sessionStorage', 'history', 'navigator', 'CSS', 'getComputedStyle', 'matchMedia',
      'requestAnimationFrame', 'cancelAnimationFrame', 'MutationObserver', 'ResizeObserver', 'IntersectionObserver', 'CSSStyleSheet',
      'ShadowRoot', 'Element', 'Node', 'DocumentFragment', 'Event', 'CustomEvent', 'KeyboardEvent', 'FocusEvent', 'MouseEvent', 'PointerEvent',
      'DOMParser', 'Image', 'scrollTo', 'addEventListener', 'removeEventListener', 'innerHeight', 'innerWidth', 'scrollY', 'devicePixelRatio']) set(k, any);
    set('HTMLElement', function HTMLElement() {});
    // The router reads the address: a real URL object, on the home page.
    set('location', new URL('https://commmerce.com/commmerceui/')); set('window', globalThis); set('self', globalThis);
    set('customElements', { define() {}, get() {}, whenDefined: () => Promise.resolve() });
    set('fetch', async (/** @type {any} */ u) => {
      const url = String(u);
      if (!url.startsWith('file:')) throw new Error(`docs-pages: no network (${url})`);
      const body = readFileSync(fileURLToPath(url), 'utf8');
      return { ok: true, json: async () => JSON.parse(body), text: async () => body };
    });
    // The shell's timers (toasts, debounce) must not keep the build alive.
    const st = globalThis.setTimeout;
    set('setTimeout', (/** @type {any} */ fn, /** @type {any} */ ms, /** @type {any[]} */ ...a) => { const t = st(fn, ms, ...a); t.unref?.(); return t; });

    let mod;
    try { mod = await import(pathToFileURL(join(tmp, 'app.js')).href); } catch (e) {
      throw new Error(`docs-pages: docs/app.js didn't load in Node. If it now uses another browser API at load time, add a stand-in in packages/cli/scripts/docs-pages.mjs. ${/** @type {Error} */ (e).message ?? e}`, { cause: e });
    }
    const out = [];
    for (const s of mod.__SECTIONS.filter((/** @type {any} */ x) => SECTIONS.includes(x.id))) {
      for (const p of s.pages) {
        const fn = mod.__pages[p.path];
        if (!fn) throw new Error(`docs-pages: no page function for ${p.path}`);
        const page = fn(new URLSearchParams());
        let text = htmlToText(page.html);
        if (p.path === '/foundations/tokens') text += `\n\n${tokensText(JSON.parse(readFileSync(join(tmp, 'vendor/tokens.json'), 'utf8')))}`;
        if (text.length < 200) throw new Error(`docs-pages: ${p.path} rendered only ${text.length} characters`);
        out.push({ path: p.path, title: p.title, section: s.title, text });
      }
    }
    return out;
  } finally {
    for (const [k, d] of Object.entries(saved)) { if (d) Object.defineProperty(globalThis, k, d); else delete globalThis[k]; }
    rmSync(tmp, { recursive: true, force: true });
  }
}
