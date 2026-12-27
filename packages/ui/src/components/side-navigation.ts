import { html, css, nothing } from 'lit';
import { base, define, nextId, logicalKey, safeHref } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import { type NavItem, readNavItems, watchNavItems, hasCurrent, fireNavigate, navValue } from './nav-item.js';
import './icon.js';
import './tooltip.js';

const strings = defineStrings('sideNavigation', {
  /** Accessible name of the navigation landmark. */
  label: 'Main',
  /** The built-in collapse button, while the full menu is shown. */
  collapse: 'Collapse menu',
  /** The built-in collapse button, while only icons are shown. */
  expand: 'Expand menu',
  /** The button beside a section that is also a page (a parent item with `href`): it shows and hides the sub-items. {label} is the section. */
  section: '{label}: sub-items',
});
declare module '../localize.js' { interface CmStrings { sideNavigation: typeof strings } }

/**
 * The admin's main menu: a black rounded panel down the left of the page, with an icon and a label per
 * destination and sections that open to show their sub-items. For Commmerce products only, not for apps:
 * apps are shown inside the admin, which already has this menu.
 *
 * Items come from `cm-nav-item` children or the `items` property, so every Commmerce product can use it.
 *
 * `collapsed` turns it into a narrow rail of icons, to give wide pages (tables, reports) more room. Each item's
 * label is still its accessible name and shows as a tooltip on hover and focus; badges become a dot (or a small
 * count when the badge is a number). Add `collapsible` for a built-in button that switches between the two: it
 * fires `cm-collapse` so the app can remember the choice.
 *
 * `variant="list"` is the light list of a section's own pages (Tasks, Settings), beside the black main menu: one
 * column of quiet rows on a card. In it a group (an item with sub-items and no `href`) is a small heading over its rows,
 * always open, and `collapsed` and `collapsible` do nothing.
 * @element cm-side-navigation
 * @slot - `cm-nav-item` elements (nest them for sub-items).
 * @slot header - Optional content above the items, such as a store switcher on narrow layouts.
 * @slot footer - Optional content below the items.
 * @csspart expander - The button beside a section that has its own page (`href` and sub-items) that shows and hides them.
 * @fires cm-navigate - When an item is chosen. `detail: { item, value, href }`. Cancelable: call `preventDefault()` to route in your app instead of following the link.
 * @fires cm-expand - When a section opens or closes. `detail: { item, expanded }`.
 * @fires cm-collapse - When the merchant collapses the menu to icons or expands it again: from the built-in button (`collapsible`), or by choosing a section while collapsed (that expands the menu and opens the section). `detail: { collapsed }`. Cancelable: call `preventDefault()` to keep the current state. Not fired when you set `collapsed` yourself.
 * @cssprop --cm-side-navigation-width - Width of the full menu. Default `220px` (owner standard, 1.6; was 250px).
 * @cssprop --cm-side-navigation-collapsed-width - Width of the icon rail (`collapsed`). Default `72px`.
 */
export class CmSideNavigation extends CmLocalizedElement {
  static properties = {
    items: { type: Array },
    label: { string: 'label' },
    collapsed: { type: Boolean, reflect: true },
    collapsible: { type: Boolean, reflect: true },
    variant: { reflect: true },
    _slotted: { state: true },
    _open: { state: true },
  };

  /** Items as data. Used instead of `cm-nav-item` children when set. */
  items: NavItem[] = [];
  /** Accessible name of the navigation landmark. Default: the built-in string `label` ("Main"). */
  label!: string;
  /** Shows only the icons, in a narrow rail. Labels become tooltips and stay the items' accessible names; sub-items are hidden. */
  collapsed = false;
  /** Adds a button at the bottom that collapses the menu to icons and expands it again, firing `cm-collapse`. */
  collapsible = false;
  /** `menu` is the black main menu. `list` is the light list of a section's own pages, with groups as headings. */
  variant: 'menu' | 'list' = 'menu';

  _slotted: NavItem[] = [];
  _open = new Set<string>();
  #seen = new Set<string>();
  /** Key of the section that held the current page at the last update. */
  #currentSection?: string;
  #observer?: MutationObserver;
  #id = nextId('cm-sidenav');

  static styles = [
    base,
    css`
      :host { display: block; width: var(--cm-side-navigation-width, 220px); }
      nav {
        background: var(--cm-bg-dashboard); color: var(--cm-text-on-dark-secondary); border-radius: var(--cm-nav-radius, var(--cm-radius-lg));
        padding: var(--cm-nav-pad, var(--cm-space-12)) 0; font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14);
        /* A hairline edge: in the dark theme the black card on the near-black page had no visible edge; in light it
           sits next to bg-page in almost the same grey, so the card looks as before. */
        border: var(--cm-border-1) solid var(--cm-border-subtle);
      }
      ul { list-style: none; margin: 0; padding: 0; }
      /* Row geometry (1.34.3). Each has the value it always had as its fallback; the v2 look sets them to the
         Workspace and Connect menu: 36px rows 10px in from the card's edge, 10px side padding, 12px between icon and
         label, a 7px corner and 2px between rows. */
      nav {
        --_inset: var(--cm-nav-row-inset, var(--cm-space-8)); --_pad: var(--cm-nav-row-pad, var(--cm-space-12));
        --_gap: var(--cm-nav-row-gap, var(--cm-space-8)); --_between: var(--cm-nav-row-space, 0px);
      }
      li + li, .sub { margin-block-start: var(--_between); }
      .item {
        display: flex; align-items: center; gap: var(--_gap); box-sizing: border-box; width: calc(100% - 2 * var(--_inset));
        min-height: var(--cm-nav-row-height, var(--cm-control-height-md)); margin: 0 var(--_inset); padding-block: var(--cm-space-4); padding-inline: var(--_pad);
        font: inherit; color: inherit; text-align: start; text-decoration: none; background: none; border: 0; border-radius: var(--cm-nav-row-radius, var(--cm-radius-sm)); cursor: pointer;
        /* v2 (1.34.1): rows are medium weight and the current row is not bolder, as in Workspace and Connect; sub-items are regular. */
        font-weight: var(--cm-nav-weight, inherit);
      }
      .sub .item:not([aria-current='page']) { font-weight: var(--cm-nav-sub-weight, inherit); }
      /* Owner standard (1.6): a 220px menu of 36px rows with 12px side padding. */
      @media (hover: hover) { .item:hover { color: var(--cm-text-on-dark); background: var(--cm-nav-active); } }
      .item:active { background: color-mix(in srgb, var(--cm-nav-active), var(--cm-text-on-dark) 10%); }
      .item:focus-visible { outline: 2px solid var(--cm-text-on-dark); outline-offset: -2px; color: var(--cm-text-on-dark); }
      .item[aria-current='page'] { color: var(--cm-text-on-dark); font-weight: var(--cm-nav-current-weight, 600); background: var(--cm-nav-current-bg, none); position: relative; }
      /* The v2 look (1.33) marks the current row with a filled row and an accent bar at its start edge: --cm-nav-current-bg
         and --cm-nav-marker are only set there. */
      .item[aria-current='page']::before {
        content: ''; position: absolute; inset-block: var(--cm-nav-marker-inset, var(--cm-space-8)); inset-inline-start: calc(-1 * var(--_inset));
        inline-size: var(--cm-nav-marker, 0px); border-start-end-radius: var(--cm-nav-marker-radius, var(--cm-radius-full)); border-end-end-radius: var(--cm-nav-marker-radius, var(--cm-radius-full)); background: var(--cm-accent);
      }
      .parent.has-current { color: var(--cm-text-on-dark); }
      /* A folded section (and every section in the rail) stands in for the current page inside it: the same fill and
         marker as a current row. Both are only set in the v2 look, so the other looks do not change. */
      .parent.has-current[aria-expanded='false'] { background: var(--cm-nav-current-bg, none); position: relative; }
      .parent.has-current[aria-expanded='false']::before {
        content: ''; position: absolute; inset-block: var(--cm-nav-marker-inset, var(--cm-space-8)); inset-inline-start: calc(-1 * var(--_inset));
        inline-size: var(--cm-nav-marker, 0px); border-start-end-radius: var(--cm-nav-marker-radius, var(--cm-radius-full)); border-end-end-radius: var(--cm-nav-marker-radius, var(--cm-radius-full)); background: var(--cm-accent);
      }
      /* Label and badge share a wrapping line, as in cm-mobile-menu: when both don't fit, the badge moves under the label
         instead of squeezing it to a few letters a line, and the label breaks between words, never inside one (unless a
         single word is wider than the row). The 4px block padding only shows on a row that wraps to two lines. */
      .text { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: var(--cm-space-4) var(--cm-space-8); }
      .label { min-width: 0; overflow-wrap: break-word; }
      .text .badge { margin-inline-start: auto; }
      /* A section that is also a page (href): its link, then a separate button that shows and hides the sub-items. */
      .split { display: flex; align-items: center; gap: var(--cm-space-4); margin: 0 var(--_inset); }
      .split .item { flex: 1; width: auto; min-width: 0; margin: 0; }
      .expander {
        flex: none; display: grid; place-items: center; width: var(--cm-control-height-md); height: var(--cm-control-height-md); padding: 0;
        color: inherit; background: none; border: 0; border-radius: var(--cm-radius-sm); cursor: pointer;
      }
      @media (hover: hover) { .expander:hover { color: var(--cm-text-on-dark); background: var(--cm-nav-active); } }
      .expander:focus-visible { outline: 2px solid var(--cm-text-on-dark); outline-offset: -2px; color: var(--cm-text-on-dark); }
      @media (pointer: coarse) { .expander { width: var(--cm-control-height-touch); height: var(--cm-control-height-touch); } }
      .chev { transition: transform var(--cm-duration-fast) var(--cm-easing-standard); }
      /* 1.34.4: a section's arrow points along the reading direction while closed and turns to point down when open, as in
         Connect (it used to point down and flip up). chevron-right is mirrored in right-to-left text, so it turns the other way there. */
      [aria-expanded='true'] .chev { transform: rotate(90deg); }
      :host(:dir(rtl)) [aria-expanded='true'] .chev { transform: rotate(-90deg); }
      .badge {
        flex: none; box-sizing: border-box; min-inline-size: var(--cm-space-20); padding: 0 var(--cm-nav-count-pad, var(--cm-space-4)); text-align: center;
        border-radius: var(--cm-nav-count-radius, var(--cm-radius-full)); font-size: var(--cm-font-size-12); line-height: var(--cm-nav-count-line, var(--cm-line-height-12)); font-weight: 500;
        font-variant-numeric: tabular-nums; color: var(--cm-nav-count-text, var(--cm-count-text)); background: var(--cm-nav-count-bg, var(--cm-count-bg));
      }
      .sub { padding: 0 0 var(--cm-space-4); }
      /* Sub-items line up with the labels above them. The v2 look (1.34) sets --cm-nav-sub-guide to 1 (a number: 1 = on): a hairline
         guide then runs down beside them under the section's icon, each row starts to the right of it (so the current
         row's fill never crosses the line), and the stretch of guide beside the current row is the accent marker.
         --_in is how far the row moves in: 0 without the guide, so the default and refined looks are as before. */
      .sub { --_g: calc(var(--cm-nav-sub-guide, 0) * var(--cm-border-1)); --_in: calc(var(--cm-nav-sub-guide, 0) * (var(--_pad) + var(--cm-icon-size-md) / 2 + var(--cm-space-8))); }
      .sub .item {
        position: relative; min-height: var(--cm-control-height-sm);
        width: calc(100% - 2 * var(--_inset) - var(--_in)); margin-inline-start: calc(var(--_inset) + var(--_in));
        padding-inline-start: calc(var(--_pad) + var(--cm-icon-size-md) + var(--_gap) - var(--_in));
      }
      .sub .item.deep { padding-inline-start: calc(var(--_pad) + var(--cm-icon-size-md) + var(--_gap) + var(--cm-space-16) - var(--_in)); }
      .sub .item::after {
        /* The guide bridges the space between rows, so it reads as one line. */
        content: ''; position: absolute; inset-block: calc(-0.5 * var(--_between)); inset-inline-start: calc(-1 * var(--cm-space-8) - var(--_g));
        inline-size: var(--_g); background: var(--cm-nav-active);
      }
      .sub .item[aria-current='page']::before {
        inset-block: var(--cm-nav-sub-marker-inset, var(--cm-space-4)); inset-inline-start: calc(-1 * var(--cm-space-8) - var(--_g) * 2);
        border-radius: var(--cm-nav-marker-radius, var(--cm-radius-full)); z-index: 1;
      }
      @media (prefers-reduced-motion: reduce) { .chev { transition: none; } }
      /* Touch screens: rows at least 44px tall. */
      @media (pointer: coarse) { .item, .sub .item, :host([collapsed]:not([variant='list'])) .item { min-height: var(--cm-control-height-touch); } }
      .sr { position: absolute; width: 1px; height: 1px; margin: -1px; padding: 0; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; border: 0; }
      .toggle { margin-block-start: var(--cm-space-8); color: var(--cm-text-on-dark-secondary); }
      /* Collapsed: an icon rail. */
      :host([collapsed]:not([variant='list'])) { width: var(--cm-side-navigation-collapsed-width, 72px); }
      :host([collapsed]:not([variant='list'])) cm-tooltip { display: block; color: inherit; }
      :host([collapsed]:not([variant='list'])) .item { position: relative; justify-content: center; min-height: var(--cm-control-height-lg); padding: 0; }
      :host([collapsed]:not([variant='list'])) li + li { margin-block-start: 0; }
      /* In the rail the current item is a nav-active pill, so hover is a quieter half-tone of it: the current item stays
         recognisable while the pointer is on another one. */
      @media (hover: hover) { :host([collapsed]:not([variant='list'])) .item:hover { background: color-mix(in srgb, var(--cm-nav-active) 50%, var(--cm-bg-dashboard)); } }
      :host([collapsed]:not([variant='list'])) .item:active { background: var(--cm-nav-active); }
      :host([collapsed]:not([variant='list'])) .item[aria-current='page'], :host([collapsed]:not([variant='list'])) .parent.has-current { background: var(--cm-nav-active); }
      .initial { display: grid; place-items: center; width: var(--cm-icon-size-md); height: var(--cm-icon-size-md); font-size: var(--cm-font-size-14); font-weight: 600; }
      .dot {
        position: absolute; inset-block-start: 6px; inset-inline-start: calc(50% + 4px); min-width: 8px; height: 8px; border-radius: var(--cm-radius-full);
        background: var(--cm-count-bg); box-shadow: 0 0 0 2px var(--cm-bg-dashboard);
      }
      .dot.count { inset-block-start: 2px; height: 16px; padding: 0 var(--cm-space-4); font-size: var(--cm-font-size-12); font-weight: 600; line-height: 16px; text-align: center; font-variant-numeric: tabular-nums; color: var(--cm-count-text); }
      /* The light list (variant="list"): the same rows on a card, in the page's own colours. The menu's colours are set
         again for the rows, so hover, pressed, focus and the current row all follow. */
      :host([variant='list']) nav {
        --_inset: var(--cm-space-8); --_pad: 10px; --_gap: 12px; --_between: 2px; /* scale-exempt: the menu's row geometry */
        --cm-nav-active: var(--cm-bg-hover); --cm-text-on-dark: var(--cm-text-default); --cm-text-on-dark-secondary: var(--cm-text-default);
        --cm-nav-current-bg: var(--cm-bg-inset); --cm-nav-current-weight: 600; --cm-nav-weight: 400; --cm-nav-sub-weight: 400;
        --cm-nav-marker: 3px; --cm-nav-marker-inset: 7px; --cm-nav-row-height: 34px; --cm-nav-row-radius: 8px;
        padding: var(--cm-space-8) 0; background: var(--cm-bg-surface); border-radius: var(--cm-radius-md); box-shadow: var(--cm-card-shadow, none);
      }
      :host([variant='list']) .item:focus-visible, :host([variant='list']) .expander:focus-visible { outline-color: var(--cm-border-strong); }
      :host([variant='list']) .item[aria-current='page']::before { background: var(--cm-border-strong); }
      :host([variant='list']) .item cm-icon { flex: none; color: var(--cm-text-tertiary); }
      :host([variant='list']) .badge { min-inline-size: 0; padding: 0; font-weight: inherit; color: var(--cm-text-tertiary); background: none; }
      :host([variant='list']) .item.deep { padding-inline-start: calc(var(--_pad) + var(--cm-space-20)); }
      .group-label {
        display: block; margin: var(--cm-space-8) var(--_inset) var(--cm-space-4); padding: var(--cm-space-12) var(--_pad) 0; border-block-start: var(--cm-border-1) solid var(--cm-border-subtle);
        font-size: var(--cm-font-size-12); line-height: var(--cm-line-height-12); font-weight: 500; color: var(--cm-text-tertiary);
      }
      .group:first-child .group-label { margin-block-start: 0; padding-block-start: var(--cm-space-4); border-block-start: 0; }
    `,
  ];

  connectedCallback() {
    super.connectedCallback();
    this.#read();
    this.#observer = watchNavItems(this, () => this.#read());
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.#observer?.disconnect();
  }

  /** The items in use. */
  get navItems(): NavItem[] { return this.items.length ? this.items : this._slotted; }

  #read() { this._slotted = readNavItems(this); }

  willUpdate() {
    // Sections open when they hold the current page or ask to, the first time they are seen.
    let holder: string | undefined;
    this.navItems.forEach((it, i) => {
      if (!it.items?.length) return;
      const k = this.#key(it, i);
      const current = hasCurrent(it);
      if (current) holder ??= k;
      if (this.#seen.has(k)) return;
      this.#seen.add(k);
      if (it.expanded || current) this._open.add(k);
    });
    // The current page moved to another section (or out of one): open the section that holds it now and close the
    // one it left, so the menu shows where the merchant is. Sections opened or closed by hand otherwise stay as they are.
    if (holder !== this.#currentSection) {
      if (this.#currentSection) this._open.delete(this.#currentSection);
      if (holder) this._open.add(holder);
      this.#currentSection = holder;
    }
  }

  #key(it: NavItem, i: number) { return `${i}:${navValue(it)}`; }

  /** Opens or closes the section at `index`. */
  toggle(index: number, open?: boolean) {
    const it = this.navItems[index];
    if (!it?.items?.length) return;
    const k = this.#key(it, index);
    const next = open ?? !this._open.has(k);
    if (next === this._open.has(k)) return;
    const s = new Set(this._open);
    if (next) s.add(k);
    else s.delete(k);
    this._open = s;
    this.dispatchEvent(new CustomEvent('cm-expand', { bubbles: true, composed: true, detail: { item: it, expanded: next } }));
  }

  #choose(e: Event, it: NavItem) {
    if (!fireNavigate(this, it)) e.preventDefault();
  }

  #focusables() {
    return [...this.renderRoot.querySelectorAll<HTMLElement>('.item')].filter((el) => !el.closest('[hidden]'));
  }

  #onKeyDown(e: KeyboardEvent) {
    const t = (e.composedPath()[0] as HTMLElement)?.closest?.('.item') as HTMLElement | null;
    if (!t) return;
    const all = this.#focusables();
    const i = all.indexOf(t);
    const idx = Number(t.dataset.index);
    const key = logicalKey(e, this);
    let next: HTMLElement | undefined;
    if (e.key === 'ArrowDown') next = all[(i + 1) % all.length];
    else if (e.key === 'ArrowUp') next = all[(i - 1 + all.length) % all.length];
    else if (e.key === 'Home') next = all[0];
    else if (e.key === 'End') next = all[all.length - 1];
    else if (this.#rail && (key === 'ArrowRight' || key === 'ArrowLeft')) return;
    else if (key === 'ArrowRight' && t.classList.contains('parent')) { this.toggle(idx, true); e.preventDefault(); return; }
    else if (key === 'ArrowLeft') {
      if (t.classList.contains('parent')) this.toggle(idx, false);
      else if (t.dataset.parent) next = this.renderRoot.querySelector<HTMLElement>(`.parent[data-index="${t.dataset.parent}"]`) ?? undefined;
      if (!next) { e.preventDefault(); return; }
    } else return;
    e.preventDefault();
    next?.focus();
  }

  #flatten(items: NavItem[], depth = 0): Array<[NavItem, number]> {
    return items.flatMap((it) => [[it, depth] as [NavItem, number], ...this.#flatten(it.items ?? [], depth + 1)]);
  }

  /** Collapses or expands the menu as the merchant asked, unless a `cm-collapse` handler cancels it. */
  #setCollapsed(next: boolean) {
    if (next === this.collapsed) return true;
    const ok = this.dispatchEvent(new CustomEvent('cm-collapse', { bubbles: true, composed: true, cancelable: true, detail: { collapsed: next } }));
    if (ok) this.collapsed = next;
    return ok;
  }

  /** A section chosen in the rail: expand the menu and open it. */
  #openFromRail(i: number) {
    if (!this.#setCollapsed(false)) return;
    this.toggle(i, true);
    this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>(`.parent[data-index="${i}"]`)?.focus());
  }

  /** The icon rail: only the black menu has one. */
  get #rail() { return this.collapsed && this.variant !== 'list'; }

  #icon(it: NavItem) {
    if (it.icon) return html`<cm-icon name=${it.icon} size=${this.variant === 'list' ? 16 : 20}></cm-icon>`;
    return this.#rail ? html`<span class="initial" aria-hidden="true">${([...it.label.trim()][0] ?? '').toLocaleUpperCase(this.locale)}</span>` : nothing;
  }

  /** Label and badge. In the rail the label is hidden visually (it stays the accessible name) and the badge is a dot or a short count. */
  #text(it: NavItem) {
    if (!this.#rail) return html`<span class="text"><span class="label">${it.label}</span>${it.badge ? html`<span class="badge">${it.badge}</span>` : nothing}</span>`;
    const count = it.badge && /^\d{1,2}\+?$/.test(it.badge.trim());
    return html`<span class="sr">${it.label}${it.badge ? ` (${it.badge})` : ''}</span>${it.badge ? html`<span class="dot ${count ? 'count' : ''}" aria-hidden="true">${count ? it.badge : nothing}</span>` : nothing}`;
  }

  /** In the rail, every item is wrapped in a tooltip that shows its label. */
  #tip(it: NavItem, inner: unknown) {
    return this.#rail ? html`<cm-tooltip content=${it.label} placement="end" visual-only>${inner}</cm-tooltip>` : inner;
  }

  #link(it: NavItem, cls: string, extra: { index?: number; parent?: number } = {}) {
    const inner = html`${this.#icon(it)}${this.#text(it)}`;
    return this.#tip(it, safeHref(it.href)
      ? html`<a class="item ${cls}" part="item" href=${safeHref(it.href) ?? nothing} aria-current=${it.current ? 'page' : nothing}
          data-index=${extra.index ?? nothing} data-parent=${extra.parent ?? nothing} @click=${(e: Event) => this.#choose(e, it)}>${inner}</a>`
      : html`<button type="button" class="item ${cls}" part="item" aria-current=${it.current ? 'page' : nothing}
          data-index=${extra.index ?? nothing} data-parent=${extra.parent ?? nothing} @click=${(e: Event) => this.#choose(e, it)}>${inner}</button>`);
  }

  #toggleButton() {
    if (!this.collapsible || this.variant === 'list') return nothing;
    const label = this.t(this.collapsed ? 'expand' : 'collapse');
    const inner = html`<cm-icon name=${this.collapsed ? 'chevron-right' : 'chevron-left'} size="20"></cm-icon>${this.collapsed
      ? html`<span class="sr">${label}</span>` : html`<span class="label">${label}</span>`}`;
    return html`<div class="toggle-row">${this.#tip({ label }, html`<button type="button" class="item toggle" part="collapse-button"
      @click=${() => this.#setCollapsed(!this.collapsed)}>${inner}</button>`)}</div>`;
  }

  render() {
    const list = this.variant === 'list';
    const rail = this.#rail;
    return html`
      <nav part="nav" aria-label=${this.label || this.t('label')} @keydown=${this.#onKeyDown}>
        <slot name="header"></slot>
        <ul part="list">
          ${this.navItems.map((it, i) => {
            if (!it.items?.length) return html`<li>${this.#link(it, '', { index: i })}</li>`;
            const sub = `${this.#id}-${i}`;
            if (list && !safeHref(it.href)) {
              return html`<li class="group">
                <span class="group-label" id=${sub} part="group-label">${it.label}</span>
                <ul aria-labelledby=${sub}>${this.#flatten(it.items).map(([s, d]) => html`<li>${this.#link(s, d ? 'deep' : '')}</li>`)}</ul>
              </li>`;
            }
            const open = !rail && this._open.has(this.#key(it, i));
            // A section with its own page keeps its link (nav-item: "items with children and no href are buttons");
            // the sub-items open from the button beside it, or with → / ← on the link as on a section button.
            const head = safeHref(it.href) && !rail
              ? html`<div class="split">
                  <a class="item parent ${hasCurrent(it) ? 'has-current' : ''}" part="item" data-index=${i} href=${safeHref(it.href) ?? nothing}
                    aria-current=${it.current ? 'page' : nothing} @click=${(e: Event) => this.#choose(e, it)}>${this.#icon(it)}${this.#text(it)}</a>
                  <button type="button" class="expander" part="expander" aria-expanded=${open ? 'true' : 'false'} aria-controls=${sub}
                    aria-label=${this.t('section', { label: it.label })} @click=${() => this.toggle(i)}><cm-icon class="chev" name="chevron-right" size="16"></cm-icon></button>
                </div>`
              : nothing;
            return html`<li>
              ${head !== nothing ? head : this.#tip(it, html`<button type="button" class="item parent ${hasCurrent(it) ? 'has-current' : ''}" part="item" data-index=${i}
                aria-expanded=${open ? 'true' : 'false'} aria-controls=${sub} @click=${() => (rail ? this.#openFromRail(i) : this.toggle(i))}>
                ${this.#icon(it)}${this.#text(it)}
                ${rail ? nothing : html`<cm-icon class="chev" name="chevron-right" size="16"></cm-icon>`}
              </button>`)}
              <ul class="sub" id=${sub} ?hidden=${!open} aria-label=${it.label}>
                ${this.#flatten(it.items).map(([s, d]) => html`<li>${this.#link({ ...s, icon: undefined }, d ? 'deep' : '', { parent: i })}</li>`)}
              </ul>
            </li>`;
          })}
        </ul>
        ${this.#toggleButton()}
        <slot name="footer"></slot>
        <slot hidden></slot>
      </nav>
    `;
  }
}
define('cm-side-navigation', CmSideNavigation);

declare global { interface HTMLElementTagNameMap { 'cm-side-navigation': CmSideNavigation } }
