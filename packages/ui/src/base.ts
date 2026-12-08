import { css } from 'lit';

/** Shared host reset. Tokens are CSS custom properties, so they cross the shadow boundary. */
export const base = css`
  :host {
    font-family: var(--cm-font-sans, 'Poppins', system-ui, sans-serif);
    color: var(--cm-text-default, #000);
    box-sizing: border-box;
  }
  :host([hidden]) { display: none !important; }
  *, *::before, *::after { box-sizing: inherit; }
  /* Scroll areas scroll, but never draw a scrollbar: a classic (always-on) scrollbar takes width as it appears and
     shifts the layout. Overflow is shown instead by the component (fades, "more" hints, sticky edges). */
  :host, * { scrollbar-width: none; }
  ::-webkit-scrollbar { display: none; }
  /* Text wrapping (Dec 2026): headings balance their lines, so a two-line title never ends on one word; descriptions
     avoid a single word alone on their last line. The longhand (text-wrap-style) never turns wrapping back on where a
     component truncates, and :where() keeps it at zero specificity so any component rule wins. Browsers without it
     wrap as before. */
  :where(h1, h2, h3, h4, h5, h6, .title, .heading) { text-wrap-style: balance; }
  :where(p, .desc, .description) { text-wrap-style: pretty; }
`;

export const focusRing = css`
  outline: 2px solid var(--cm-border-strong);
  outline-offset: 2px;
`;

let uid = 0;
export const nextId = (p: string) => `${p}-${++uid}`;

/**
 * Chromium treats the old HTML `align` attribute as a presentational hint on every element, custom elements included,
 * so `align="end"` on a layout component also set `text-align: end`, and everything inside it inherited that (field
 * labels and values sat at the right edge of their boxes). Components whose `align` means layout call this once. The
 * document rule has zero specificity: it outranks the hint (hints come first in the cascade) and still loses to any
 * rule an app writes.
 */
const alignTags = new Set<string>();
let alignSheet: CSSStyleSheet | undefined;
export function ignoreAlignHint(tag: string) {
  if (alignTags.has(tag) || typeof document === 'undefined' || typeof CSSStyleSheet === 'undefined') return;
  alignTags.add(tag);
  if (!alignSheet) {
    alignSheet = new CSSStyleSheet();
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, alignSheet];
  }
  alignSheet.replaceSync(`:where(${[...alignTags].map((t) => `${t}[align]`).join(', ')}) { text-align: inherit; }`);
}

/** Registers a custom element once, so two copies of the library on one page don't throw. */
export function define(tag: string, ctor: CustomElementConstructor) {
  if (!customElements.get(tag)) customElements.define(tag, ctor);
}

export type Tone = 'attention' | 'information' | 'success' | 'critical';

/**
 * The arrow key as it reads in the element's direction: in right-to-left text ArrowLeft moves forward, so it is
 * reported as ArrowRight (and the other way round). Up, down and every other key are unchanged.
 */
export function logicalKey(e: KeyboardEvent, el: Element): string {
  const k = e.key;
  if ((k === 'ArrowLeft' || k === 'ArrowRight') && getComputedStyle(el).direction === 'rtl') return k === 'ArrowLeft' ? 'ArrowRight' : 'ArrowLeft';
  return k;
}

const SAFE_SCHEMES = new Set(['http:', 'https:', 'mailto:', 'tel:']);
const warned = new Set<string>();
/** Schemes warned about one by one; after that, one last warning says more were refused (review P50). */
const MAX_WARNED = 20;
/**
 * Says once per scheme, in the console, that a link was refused: otherwise it just silently isn't a link. At most 20
 * schemes are named, each cut to 40 characters, so data full of odd schemes can't flood the console.
 */
function warnRefused(scheme: string) {
  if (warned.has(scheme) || warned.size > MAX_WARNED) return;
  if (warned.size === MAX_WARNED) {
    warned.add('\u0000more');
    console.warn('Commmerce UI: more links with other schemes were refused; no further warnings.');
    return;
  }
  warned.add(scheme);
  const shown = scheme.length > 40 ? `${scheme.slice(0, 39)}…` : scheme;
  console.warn(`Commmerce UI: a ${shown} link was refused and is shown as text or a button. Links may be relative, #hash, http(s), mailto or tel (blob: too for message attachments).`);
}
/** A URL object, also one from another window or frame (instanceof URL is false for those: review P50). */
const isUrlObject = (v: unknown): v is URL => v instanceof URL
  || (typeof v === 'object' && v !== null && Object.prototype.toString.call(v) === '[object URL]' && typeof (v as URL).href === 'string');
/**
 * A link address that is safe to put in `href`, or undefined. Relative, hash, http(s), mailto and tel links pass;
 * every other scheme (javascript:, data:, vbscript:, blob:, file:) is refused, with one console warning per scheme.
 * Checked the way a browser reads it: URL parsers drop leading C0 controls and spaces and every tab and newline, so
 * `java\tscript:` and `\u0001javascript:` are javascript: links even though they don't look like one. A `URL` object
 * is read as its address (`btn.href = new URL(...)`). `{ blob: true }` also lets through a blob: address, which only
 * script on the page can create (message attachments the app made). Used for every href that can come from data
 * (1.29.0). Components render a refused link through their non-link branch (a button or text), not as an <a>
 * without href (review P14).
 */
export function safeHref(href: unknown, options: { blob?: boolean } = {}): string | undefined {
  if (isUrlObject(href)) href = href.href;
  if (typeof href !== 'string') return undefined;
  // oxlint-disable-next-line no-control-regex -- dropping the control characters a URL parser drops is the point of this check
  const cleaned = href.replace(/[\t\n\r]/g, '').replace(/^[\u0000- ]+/, '');
  if (!cleaned) return undefined;
  const scheme = /^([a-z][a-z0-9+.-]*):/i.exec(cleaned);
  if (!scheme) return href; // relative, protocol-relative (//host) or #hash: same scheme as the page
  const name = `${scheme[1].toLowerCase()}:`;
  const allowed = (p: string) => SAFE_SCHEMES.has(p) || (options.blob === true && p === 'blob:');
  if (!allowed(name)) { warnRefused(name); return undefined; }
  try {
    if (allowed(new URL(cleaned).protocol)) return href;
  } catch { /* not a URL */ }
  warnRefused(name);
  return undefined;
}

/**
 * Runs `fn` once every listener of `e` has run, unless one of them called preventDefault(): a native control's default
 * action (a submit button submitting, Enter submitting a form). Called from a component's own listener, which runs
 * before the app's listeners on the host and its ancestors. The window's bubble listener is the last stop of a
 * composed event; if a listener stopped propagation, a timer runs it once the dispatch is over. Since 1.29.0.
 */
export function afterDispatch(e: Event, fn: () => void) {
  let done = false;
  const run = () => {
    if (done) return;
    done = true;
    window.removeEventListener(e.type, onWindow);
    clearTimeout(timer);
    if (!e.defaultPrevented) fn();
  };
  const onWindow = (ev: Event) => { if (ev === e) run(); };
  window.addEventListener(e.type, onWindow);
  const timer = setTimeout(run, 0);
}
