import { html, css, nothing } from 'lit';
import { base, define, safeHref } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import { type NavItem, readNavItems, watchNavItems, fireNavigate } from './nav-item.js';

const strings = defineStrings('linkTabs', {
  /** Accessible name of the navigation landmark. */
  label: 'Sections',
});
declare module '../localize.js' { interface CmStrings { linkTabs: typeof strings } }

/**
 * A row of links between sibling pages, such as the sections of Settings or the parts of a product
 * (Details, Variants, Inventory). It looks like Status tabs but each tab is a link to its own page:
 * the current page is black, semibold and underlined, and counts are pills, exactly as in Status tabs. Narrower than
 * 640px (its own width, not the window's) the tabs sit 16px apart instead of 24. Too many tabs for the width scroll sideways: the row fades at the edge that
 * has more tabs past it (1.20.1), and the current tab is scrolled into view.
 *
 * With `panel` (1.35) the links are a section panel: a second-level menu beside the content, for a page with four or
 * more sections (reports, settings groups). In a window 1000px wide or less it becomes one row of chips above the content.
 * In the v2 look the current item is a filled chip with a black line on the panel's start edge (under the chip in the
 * row), never the accent, which marks the black menus only. For two or three sections use the tabs.
 *
 * To filter one list without leaving the page, use Status tabs instead.
 * @element cm-link-tabs
 * @slot - `cm-nav-item` elements with `href`; mark the page you are on `current`.
 * @fires cm-navigate - When a tab is chosen. `detail: { item, value, href }`. Cancelable: call `preventDefault()` to route in your app.
 */
export class CmLinkTabs extends CmLocalizedElement {
  static properties = {
    items: { type: Array },
    label: { string: 'label' },
    panel: { type: Boolean, reflect: true },
    _slotted: { state: true },
    _more: { state: true },
    _narrow: { state: true },
  };

  /** Tabs as data (`{ label, href, current }`). Used instead of `cm-nav-item` children when set. */
  items: NavItem[] = [];
  /** Accessible name of the navigation, e.g. "Settings sections". Default: the built-in string `label` ("Sections"). */
  label!: string;
  /**
   * Draws the links as a section panel, one under the other, to sit beside the content. The panel fills the width you
   * give it (200 to 240px suits most labels). In a window 1000px wide or less it is a row of chips. Since 1.35.
   */
  panel = false;

  // Narrow by the tabs' own width (not the window's): a ResizeObserver, not a CSS container, so the tabs can still
  // size to their content in a flex row.
  _narrow = false;
  // Applied in the next frame: changing layout inside a ResizeObserver callback makes WebKit report a
  // "ResizeObserver loop" error when that change resizes another observed element.
  #hostResize = new ResizeObserver(() => requestAnimationFrame(() => this.#measureNarrow()));
  #measureNarrow() {
    const w = this.getBoundingClientRect().width, narrow = w > 0 && w <= 640;
    if (narrow !== this._narrow) this._narrow = narrow;
  }

  _slotted: NavItem[] = [];
  _more = '';
  #observer?: MutationObserver;
  #resize = new ResizeObserver(() => this.#measure());
  #shown = '';

  static styles = [
    base,
    css`
      :host { display: block; }
      /* The same row as Status tabs: 40px tabs, 14px labels (medium; semibold when current) over a 2px underline drawn
         inside the row on a hairline (an underline below the row was clipped to 1px by the scrolling row). */
      ul {
        display: flex; gap: var(--cm-tabs-gap, var(--cm-space-24)); margin: 0; padding: var(--cm-tabs-pad, 2px 2px 0); list-style: none; overflow-x: auto;
        box-shadow: inset 0 calc(-1 * var(--cm-tabs-rule, var(--cm-border-1))) 0 var(--cm-border-subtle); white-space: nowrap;
        /* The v2 look (1.33): a segmented switch, as in Status tabs. The --cm-tabs-* switches are only set in that look. */
        inline-size: var(--cm-tabs-width, auto); max-inline-size: 100%; box-sizing: border-box;
        background: var(--cm-tabs-track, none); border-radius: var(--cm-tabs-radius, 0px);
      }
      li { flex: none; display: flex; }
      a {
        position: relative; display: inline-flex; align-items: center; gap: var(--cm-space-8); min-block-size: var(--cm-tabs-item-height, var(--cm-control-height-lg)); padding: 0 var(--cm-tabs-item-pad, 0px); border-radius: var(--cm-tabs-item-radius, 0px);
        font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14); font-weight: 500; color: var(--cm-text-tertiary); text-decoration: none;
      }
      @media (pointer: coarse) { a { min-block-size: var(--cm-control-height-lg); } }
      a::after { content: ''; position: absolute; inset-inline: 0; bottom: 0; height: var(--cm-tabs-indicator, 2px); border-radius: var(--cm-radius-full); background: transparent; }
      @media (hover: hover) { a:hover { color: var(--cm-text-default); } }
      a[aria-current='page'] { color: var(--cm-text-default); font-weight: 600; background: var(--cm-tabs-selected-bg, none); box-shadow: var(--cm-tabs-selected-shadow, none); }
      a[aria-current='page']::after { background: var(--cm-tab-indicator); }
      /* The current tab's bold label takes no extra room: each label reserves the width of its bold version. */
      .label { display: inline-grid; }
      .label::after { content: attr(data-text); content: attr(data-text) / ''; font-weight: 600; block-size: 0; overflow: hidden; visibility: hidden; }
      a:focus-visible { outline: 2px solid var(--cm-border-strong); outline-offset: 2px; border-radius: var(--cm-radius-xs); }
      /* Counts are pills, as in Status tabs. */
      .badge {
        display: inline-flex; align-items: center; justify-content: center; box-sizing: border-box;
        min-inline-size: var(--cm-space-20); block-size: var(--cm-space-20); padding: 0 var(--cm-space-4);
        border-radius: var(--cm-radius-full); background: var(--cm-bg-tag); color: var(--cm-text-default);
        font-size: var(--cm-font-size-12); line-height: var(--cm-line-height-12); font-weight: 500; font-variant-numeric: tabular-nums;
      }
      .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
      /* Scroll affordance, as in Status tabs: the edge with more tabs past it fades out over 32px, so a cut-off row reads
         as one that scrolls. The mask is a gradient of opacity (only the alpha of the opaque surface token counts), so it works on any background and theme; nothing coloured is drawn. */
      ul.more-end { mask-image: linear-gradient(to right, var(--cm-bg-surface) calc(100% - var(--cm-space-32)), transparent); }
      ul.more-start { mask-image: linear-gradient(to left, var(--cm-bg-surface) calc(100% - var(--cm-space-32)), transparent); }
      ul.more-both { mask-image: linear-gradient(to right, transparent, var(--cm-bg-surface) var(--cm-space-32), var(--cm-bg-surface) calc(100% - var(--cm-space-32)), transparent); }
      :host(:dir(rtl)) ul.more-end { mask-image: linear-gradient(to left, var(--cm-bg-surface) calc(100% - var(--cm-space-32)), transparent); }
      :host(:dir(rtl)) ul.more-start { mask-image: linear-gradient(to right, var(--cm-bg-surface) calc(100% - var(--cm-space-32)), transparent); }
      ul.narrow { gap: var(--cm-space-16); } /* 640px wide or less (its own width, from a ResizeObserver) */

      /* Section panel (1.35). The v2 look sets --cm-section-marker and --cm-section-current-bg; elsewhere the current item
         is the selected-row fill and the bold label. First the parts both layouts share, drawn as the row of chips. */
      :host([panel]) ul { inline-size: auto; gap: var(--cm-space-4); padding: 0 0 var(--cm-space-8); background: none; border-radius: 0; box-shadow: none; }
      :host([panel]) a { min-block-size: var(--cm-control-height-md); padding: 0 var(--cm-space-12); border-radius: var(--cm-radius-sm); }
      :host([panel]) a[aria-current='page'] { background: var(--cm-section-current-bg, var(--cm-bg-selected)); box-shadow: none; }
      :host([panel]) a::after { inset-inline: var(--cm-space-12); bottom: calc(-1 * var(--cm-space-8)); block-size: var(--cm-section-marker, 0px); border-radius: var(--cm-nav-marker-radius, 0px); }
      :host([panel]) a[aria-current='page']::after { background: var(--cm-text-default); }
      :host([panel]) a:focus-visible { outline-offset: -2px; border-radius: var(--cm-radius-sm); }
      @media (hover: hover) { :host([panel]) a:not([aria-current='page']):hover { background: var(--cm-bg-hover); } }
      @media (pointer: coarse) { :host([panel]) a { min-block-size: var(--cm-control-height-touch); } }
      @media (min-width: 1001px) {
        :host([panel]) ul { flex-direction: column; gap: 2px; padding: 0; white-space: normal; }
        :host([panel]) a { flex: 1; min-inline-size: 0; margin-inline-start: var(--cm-space-12); padding-block: var(--cm-space-4); }
        :host([panel]) a::after { inset-block: var(--cm-space-8); inset-inline: calc(-1 * var(--cm-space-12)) auto; block-size: auto; inline-size: var(--cm-section-marker, 0px); }
        :host([panel]) .label { min-inline-size: 0; overflow-wrap: break-word; }
        :host([panel]) .badge { margin-inline-start: auto; }
      }
    `,
  ];

  connectedCallback() {
    super.connectedCallback();
    this.#hostResize.observe(this);
    this.#read();
    this.#observer = watchNavItems(this, () => this.#read());
    // Moved (a keyed list reordered, a portal): disconnectedCallback stopped the observers; watch again (1.29.0).
    if (this.hasUpdated) { this.#resize.observe(this.renderRoot.querySelector('ul')!); this.requestUpdate(); }
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.#observer?.disconnect();
    this.#resize.disconnect();
    this.#hostResize.disconnect();
  }

  firstUpdated() {
    this.#measureNarrow();
    const row = this.renderRoot.querySelector('ul')!;
    this.#resize.observe(row);
    row.addEventListener('scroll', () => this.#measure(), { passive: true });
    document.fonts?.ready.then(() => this.#measure());
  }

  updated() {
    // Measure after every render and watch each tab: badges or the web font can widen tabs without resizing the row.
    for (const li of this.renderRoot.querySelectorAll('li')) this.#resize.observe(li);
    this.#reveal();
    this.#measure();
  }

  /** Scrolls the row (never the page) so the current tab is fully visible, once per current tab. */
  #reveal() {
    const row = this.renderRoot.querySelector<HTMLElement>('ul');
    const a = this.renderRoot.querySelector<HTMLElement>('a[aria-current="page"]');
    const key = a?.getAttribute('href') ?? '';
    if (!row || !a || key === this.#shown || row.scrollWidth <= row.clientWidth) return;
    this.#shown = key;
    const r = row.getBoundingClientRect();
    const t = a.getBoundingClientRect();
    const pad = 32;
    if (t.right > r.right - pad) row.scrollLeft += t.right - r.right + pad;
    else if (t.left < r.left + pad) row.scrollLeft -= r.left + pad - t.left;
  }

  /** Works out which edges of the row have tabs past them (for the fade). */
  #measure() {
    const row = this.renderRoot.querySelector<HTMLElement>('ul');
    if (!row) return;
    const max = row.scrollWidth - row.clientWidth;
    const at = Math.abs(row.scrollLeft); // negative in right-to-left rows
    const start = max > 1 && at > 1;
    const end = max > 1 && at < max - 1;
    const more = start && end ? 'both' : start ? 'start' : end ? 'end' : '';
    if (more !== this._more) this._more = more;
  }

  /** The tabs in use. */
  get tabs(): NavItem[] { return this.items.length ? this.items : this._slotted; }

  #read() { this._slotted = readNavItems(this); }

  render() {
    return html`<nav part="nav" aria-label=${this.label || this.t('label')}>
      <ul part="tabs" class=${`${this._more ? `more-${this._more}` : ''}${this._narrow ? ' narrow' : ''}`}>${this.tabs.map((t) => html`<li><a part="tab" href=${safeHref(t.href) ?? '#'} aria-current=${t.current ? 'page' : nothing}
          @click=${(e: Event) => { if (!fireNavigate(this, t)) e.preventDefault(); }}><span class="label" data-text=${t.label}>${t.label}</span>${t.badge
            ? html`<span class="sr">, </span><span class="badge" part="count">${t.badge}</span>` : nothing}</a></li>`)}</ul>
      <slot hidden></slot>
    </nav>`;
  }
}
define('cm-link-tabs', CmLinkTabs);

declare global { interface HTMLElementTagNameMap { 'cm-link-tabs': CmLinkTabs } }
