import { html, css, nothing } from 'lit';
import { base, define, nextId, safeHref } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import { type NavItem, readNavItems, watchNavItems, hasCurrent, fireNavigate } from './nav-item.js';
import './icon.js';

const strings = defineStrings('mobileMenu', {
  /** Accessible name of the navigation landmark. */
  label: 'Menu',
  /** Heading of the store and user card, and the line above the store name. */
  profile: 'Profile',
  store: 'Logged in to store',
  /** First row of a sub-page whose row is also a page (`href` and sub-items): it goes to that page. */
  overview: 'Overview',
});
declare module '../localize.js' { interface CmStrings { mobileMenu: typeof strings } }

/**
 * The admin's full menu on phones, opened from "More" in the Bottom navigation. A grey page of white
 * rounded cards: the store and the signed-in user first, then labelled sections of rows. Rows with
 * sub-items open them on a second screen with a back button. For Commmerce products only, not for apps.
 *
 * Top-level `cm-nav-item`s are sections (their `label` is the heading; leave it empty for a card without
 * one). Their children are rows. A child marked `primary` is the section's action, e.g. "Add channel".
 * A row with sub-items opens a second screen. If that row also has an `href`, the second screen starts with an
 * "Overview" row to its page. Deeper levels are listed on the same second screen, indented under their parent
 * (as in `cm-side-navigation`).
 *
 * Since 1.35 the v2 look draws it as a black panel: rows in two columns, the current one on a raised chip with the
 * accent marker at its start edge. In `cm-app-frame` the panel floats just above the bottom navigation.
 * @element cm-mobile-menu
 * @slot - `cm-nav-item` sections, each holding row items.
 * @fires cm-navigate - When a row is chosen. `detail: { item, value, href }`. Cancelable: call `preventDefault()` to route in your app.
 * @fires cm-store-switch - When the store card is pressed.
 * @fires cm-account - When the user row is pressed.
 * @fires cm-menu-current - When the current page moves into or out of the menu. `detail: { current }`. `cm-app-frame` listens to it. Since 1.35.
 */
export class CmMobileMenu extends CmLocalizedElement {
  static properties = {
    items: { type: Array },
    store: {},
    userName: { attribute: 'user-name' },
    userEmail: { attribute: 'user-email' },
    avatarSrc: { attribute: 'avatar-src' },
    label: { string: 'label' },
    _slotted: { state: true },
    _page: { state: true },
  };

  /** Sections as data: `[{ label: 'Panels', items: [{ label: 'Reports', icon: 'chart', href }] }]`. Used instead of children when set. */
  items: NavItem[] = [];
  /** Store the merchant is signed in to. Empty hides the store row. */
  store = '';
  /** Signed-in user's name. Empty hides the user row. */
  userName = '';
  /** Signed-in user's email, under the name. */
  userEmail = '';
  /** Avatar image URL. Without it, the first letter of the name is shown. */
  avatarSrc = '';
  /** Accessible name of the navigation landmark. Default: the built-in string `label` ("Menu"). */
  label!: string;

  _slotted: NavItem[] = [];
  /** Path of the open sub-page as [section, row], or null on the main page. */
  _page: [number, number] | null = null;
  #observer?: MutationObserver;
  #id = nextId('cm-mmenu');

  static styles = [
    base,
    css`
      /* The v2 look (1.35) sets the --cm-mmenu-* values: a black panel with rows in two columns. Each falls back to the
         grey page of white cards, so the other looks do not change. */
      :host { display: block; background: var(--cm-mmenu-bg, var(--cm-bg-page)); border-radius: var(--cm-mmenu-radius, 0px); }
      nav { padding: var(--cm-mmenu-pad, var(--cm-space-20)); display: flex; flex-direction: column; gap: var(--cm-mmenu-gap, var(--cm-space-20)); }
      .heading {
        margin: 0 0 var(--cm-space-8); font-size: var(--cm-font-size-13); line-height: var(--cm-line-height-13); font-weight: 500;
        color: var(--cm-mmenu-text, var(--cm-text-tertiary)); padding-inline: var(--cm-mmenu-row-pad, 0px);
      }
      .card {
        display: var(--cm-mmenu-list, block); gap: var(--cm-space-4);
        /* Two columns; one when a column would be under 156px (a 320px phone), so words stay whole. */
        grid-template-columns: repeat(auto-fill, minmax(max(156px, calc(50% - var(--cm-space-4))), 1fr));
        list-style: none; margin: 0; padding: 0 var(--cm-mmenu-card-pad, var(--cm-space-16)); background: var(--cm-mmenu-card-bg, var(--cm-bg-surface)); border-radius: var(--cm-radius-lg);
      }
      .card.one { grid-template-columns: minmax(0, 1fr); }
      .card > .full { grid-column: 1 / -1; }
      .card > li + li { border-top: var(--cm-mmenu-rule, var(--cm-border-1)) solid var(--cm-border-subtle); }
      .row {
        display: flex; align-items: center; gap: var(--cm-mmenu-row-gap, var(--cm-space-12)); width: 100%; min-height: 48px; padding-block: var(--cm-space-8); padding-inline: var(--_pad);
        --_pad: var(--cm-mmenu-row-pad, var(--cm-space-4)); position: relative;
        font: inherit; font-size: var(--cm-mmenu-row-size, var(--cm-font-size-16)); line-height: var(--cm-line-height-16); font-weight: 500; color: var(--cm-mmenu-text, var(--cm-text-default)); text-align: start; text-decoration: none;
        background: none; border: 0; cursor: pointer;
      }
      @media (hover: hover) { .row:hover { color: var(--cm-mmenu-strong, var(--cm-text-default)); } }
      .row:focus-visible { outline: 2px solid var(--cm-mmenu-strong, var(--cm-border-strong)); outline-offset: -2px; border-radius: var(--cm-radius-sm); }
      .row .icon { color: var(--cm-mmenu-text, var(--cm-icon-responsive-menu)); }
      /* The current page (1.19, from the CRM): a tinted, bold row that reaches the card's edges less a small inset. */
      .card .row[aria-current='page'] {
        --_out: var(--cm-mmenu-row-out, var(--cm-space-12));
        width: calc(100% + 2 * var(--_out)); margin-inline: calc(-1 * var(--_out)); padding-inline: calc(var(--_pad) + var(--_out));
        background: var(--cm-nav-current-bg, var(--cm-bg-selected)); border-radius: var(--cm-nav-row-radius, var(--cm-radius-sm)); font-weight: 600;
        color: var(--cm-mmenu-strong, var(--cm-text-default));
      }
      /* v2 (1.35): a row whose second screen holds the page takes the same chip, and both carry the side navigation's
         accent marker at their start edge. --cm-nav-current-bg and --cm-nav-marker are only set in that look. */
      .row.within { background: var(--cm-nav-current-bg, none); border-radius: var(--cm-nav-row-radius, 0px); color: var(--cm-mmenu-strong, var(--cm-text-default)); }
      .row[aria-current='page'] .icon, .row.within .icon { color: var(--cm-mmenu-strong, var(--cm-icon-responsive-menu)); }
      .row[aria-current='page']::before, .row.within::before {
        content: ''; position: absolute; inset-block: var(--cm-space-12); inset-inline-start: 0; inline-size: var(--cm-nav-marker, 0px);
        border-start-end-radius: var(--cm-nav-marker-radius, 0px); border-end-end-radius: var(--cm-nav-marker-radius, 0px); background: var(--cm-accent);
      }
      /* Label and badge share a wrapping line (1.13): when both don't fit, the badge moves under the label instead of
         squeezing it, and the label breaks between words, never inside one (unless a single word is wider than the row). */
      .text { flex: 1; min-width: 0; display: flex; flex-wrap: wrap; align-items: center; gap: var(--cm-space-4) var(--cm-space-8); }
      .label { min-width: 0; overflow-wrap: break-word; }
      .text .badge { margin-inline-start: auto; }
      .chev { color: var(--cm-mmenu-text, var(--cm-icon-selected)); }
      .chev.go { display: var(--cm-mmenu-link-arrow, inline-flex); }
      .badge {
        flex: none; padding: 2px var(--cm-space-8); border-radius: var(--cm-radius-full); font-size: var(--cm-font-size-12); line-height: var(--cm-line-height-12); font-weight: 500;
        font-variant-numeric: tabular-nums; color: var(--cm-bnav-count-text, var(--cm-count-text)); background: var(--cm-bnav-count-bg, var(--cm-count-bg));
      }
      .action { justify-content: center; font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14); }
      .eyebrow { display: block; font-size: var(--cm-font-size-12); line-height: var(--cm-line-height-12); font-weight: 400; color: var(--cm-mmenu-text, var(--cm-text-tertiary)); }
      .one .stack { color: var(--cm-mmenu-strong, inherit); }
      .stack { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: 2px; overflow-wrap: anywhere; }
      .email { font-size: var(--cm-font-size-12); line-height: var(--cm-line-height-12); font-weight: 400; color: var(--cm-mmenu-text, var(--cm-text-tertiary)); }
      .avatar {
        display: grid; place-items: center; flex: none; width: 36px; height: 36px; border-radius: 50%; overflow: hidden;
        font-size: 12px; background: var(--cm-avatar-bg); border: var(--cm-border-1) solid var(--cm-border-strong); color: var(--cm-text-default);
      }
      .avatar img { width: 100%; height: 100%; object-fit: cover; }
      .back {
        display: inline-flex; align-items: center; gap: var(--cm-space-8); align-self: flex-start; min-height: var(--cm-control-height-md); padding: var(--cm-space-4); font: inherit; font-size: var(--cm-font-size-16); font-weight: 500;
        color: var(--cm-mmenu-strong, var(--cm-text-default)); background: none; border: 0; cursor: pointer; border-radius: var(--cm-radius-sm);
      }
      .back:focus-visible { outline: 2px solid var(--cm-mmenu-strong, var(--cm-border-strong)); outline-offset: 2px; }
      .sub .row { font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14); }
      .sub .row.deep { padding-inline-start: calc(var(--_pad) + var(--cm-space-16)); }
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

  /** The sections in use. */
  get sections(): NavItem[] { return this.items.length ? this.items : this._slotted; }

  /** True when a row of the menu, at any level, is the current page. Since 1.35. */
  get hasCurrentPage(): boolean { return this.sections.some(hasCurrent); }
  #hadCurrent = false;

  updated() {
    // Tells cm-app-frame that the current page moved into or out of the menu, so the bottom navigation can mark "More".
    if (this.hasCurrentPage === this.#hadCurrent) return;
    this.#hadCurrent = !this.#hadCurrent;
    this.dispatchEvent(new CustomEvent('cm-menu-current', { bubbles: true, detail: { current: this.#hadCurrent } }));
  }

  #read() { this._slotted = readNavItems(this); }

  /** Returns to the main page from a sub-page. */
  back() {
    if (!this._page) return;
    const [s, r] = this._page;
    this._page = null;
    this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>(`[data-row="${s}-${r}"]`)?.focus());
  }

  #open(s: number, r: number) {
    this._page = [s, r];
    this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>('.back')?.focus());
  }

  #fire(name: string) { this.dispatchEvent(new CustomEvent(name, { bubbles: true, composed: true })); }

  /** A sub-page's rows: the items and, indented under each, their own sub-items (every level, none dropped). */
  #flatten(items: NavItem[], depth = 0): Array<[NavItem, number]> {
    return items.flatMap((it) => [[it, depth] as [NavItem, number], ...this.#flatten(it.items ?? [], depth + 1)]);
  }

  #row(it: NavItem, s: number, r: number, sub = false, deep = false, label = it.label) {
    const go = (e: Event) => { if (!fireNavigate(this, it)) e.preventDefault(); };
    if (it.primary && !sub) return html`<button type="button" class="row action" part="row" @click=${go}>${it.label}</button>`;
    const icon = it.icon && !sub ? html`<cm-icon class="icon" name=${it.icon} size="20"></cm-icon>` : nothing;
    const badge = it.badge && label === it.label ? html`<span class="badge">${it.badge}</span>` : nothing;
    if (it.items?.length && !sub) {
      return html`<button type="button" class="row ${hasCurrent(it) ? 'within' : ''}" part="row" data-row="${s}-${r}"
          @click=${() => this.#open(s, r)}>${icon}<span class="text"><span class="label">${it.label}</span>${badge}</span><cm-icon class="chev" name="chevron-right" size="16"></cm-icon></button>`;
    }
    const inner = html`${icon}<span class="text"><span class="label">${label}</span>${badge}</span>${safeHref(it.href) && !sub ? html`<cm-icon class="chev go" name="chevron-right" size="16"></cm-icon>` : nothing}`;
    const cls = `row${deep ? ' deep' : ''}`;
    return safeHref(it.href)
      ? html`<a class=${cls} part="row" href=${safeHref(it.href) ?? nothing} aria-current=${it.current ? 'page' : nothing} @click=${go}>${inner}</a>`
      : html`<button type="button" class=${cls} part="row" aria-current=${it.current ? 'page' : nothing} @click=${go}>${inner}</button>`;
  }

  #profile() {
    if (!this.store && !this.userName) return nothing;
    const initial = this.userName.trim().charAt(0).toUpperCase();
    return html`<section aria-labelledby="${this.#id}-profile">
      <h2 class="heading" id="${this.#id}-profile">${this.t('profile')}</h2>
      <ul class="card one">
        ${this.store ? html`<li><button type="button" class="row" part="row" @click=${() => this.#fire('cm-store-switch')}>
            <span class="stack"><span class="eyebrow">${this.t('store')}</span><span>${this.store}</span></span>
            <cm-icon class="chev" name="chevron-right" size="16"></cm-icon></button></li>` : nothing}
        ${this.userName ? html`<li><button type="button" class="row" part="row" @click=${() => this.#fire('cm-account')}>
            <span class="avatar">${this.avatarSrc ? html`<img src=${this.avatarSrc} alt="">` : html`<span aria-hidden="true">${initial}</span>`}</span>
            <span class="stack"><span>${this.userName}</span>${this.userEmail ? html`<span class="email">${this.userEmail}</span>` : nothing}</span>
            <cm-icon class="chev" name="chevron-right" size="16"></cm-icon></button></li>` : nothing}
      </ul>
    </section>`;
  }

  render() {
    const secs = this.sections;
    const page = this._page ? secs[this._page[0]]?.items?.[this._page[1]] : undefined;
    if (page) {
      return html`<nav part="nav" class="sub" aria-label=${this.label || this.t('label')} id="${this.#id}-sub"
          @keydown=${(e: KeyboardEvent) => { if (e.key === 'Escape') { e.preventDefault(); this.back(); } }}>
        <button type="button" class="back" part="back" @click=${() => this.back()}><cm-icon name="arrow-left" size="16"></cm-icon>
${page.label}</button>
        <ul class="card ${page.items!.some((it) => it.items?.length) ? 'one' : ''}" aria-label=${page.label}>
          ${safeHref(page.href) ? html`<li>${this.#row(page, 0, 0, true, false, this.t('overview'))}</li>` : nothing}
          ${this.#flatten(page.items!).map(([it, d]) => html`<li>${this.#row(it, 0, 0, true, d > 0)}</li>`)}</ul>
        <slot hidden></slot>
      </nav>`;
    }
    return html`<nav part="nav" aria-label=${this.label || this.t('label')}>
      ${this.#profile()}
      ${secs.map((sec, s) => {
        const hid = `${this.#id}-s${s}`;
        return html`<section aria-labelledby=${sec.label ? hid : nothing}>
          ${sec.label ? html`<h2 class="heading" id=${hid}>${sec.label}</h2>` : nothing}
          <ul class="card">${(sec.items ?? []).map((it, r) => html`<li class=${it.primary ? 'full' : ''}>${this.#row(it, s, r)}</li>`)}</ul>
        </section>`;
      })}
      <slot hidden></slot>
    </nav>`;
  }
}
define('cm-mobile-menu', CmMobileMenu);

declare global { interface HTMLElementTagNameMap { 'cm-mobile-menu': CmMobileMenu } }
