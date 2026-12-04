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
