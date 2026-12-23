import { html, css, nothing, type PropertyValues } from 'lit';
import { base, define } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import { lockScroll, unlockScroll, deepActiveElement } from '../overlay.js';
import { pushOverlay, popOverlay } from '../overlay-stack.js';
import './icon.js';
import './avatar.js';

const strings = defineStrings('headerBar', {
  /** Accessible name of the header. */
  label: 'Admin',
  /** Accessible names of the store switcher, the wallet pill and the user pill. */
  store: 'Store: {store}. Switch store',
  balance: 'Wallet balance {balance}',
  account: 'Account: {name}',
  /** Accessible name of the search button on narrow bars, and of the full-screen search layer it opens. */
  search: 'Search',
});
declare module '../localize.js' { interface CmStrings { headerBar: typeof strings } }

/**
 * The white bar across the top of the admin: logo, store switcher, then account actions, the wallet
 * balance and the signed-in user on the right. For Commmerce products only, not for apps.
 *
 * The bar adapts to its own width: under 900px the actions hide; under 640px the balance hides too and the user pill shrinks to the avatar; put those
 * destinations in the Mobile menu instead.
 *
 * Global search goes in the `search` slot (usually a `cm-global-search`): inline after the store switcher while the bar is wider
 * than 900px; at 900px or narrower the bar shows a search button instead, which opens the search full screen.
 * @element cm-header-bar
 * @slot logo - The product logo (an `<img>` or `<svg>`), linked to the dashboard if you wrap it in `<a>`.
 * @slot actions - Buttons such as "Hire an expert" (secondary) and "My subscription" (primary).
 * @slot end - Controls before the signed-in person, in this order: refresh, then notifications (1.9.2: the user comes last).
 * @slot account - The signed-in person's menu, last in the bar: a `cm-account-menu` (since 1.9.2). Use it instead of `user-name`.
 * @slot search - One search box for the whole product, usually `cm-global-search`. Inline on wide bars; behind a search button that opens a full-screen layer at 900px or narrower.
 * @fires cm-store-switch - When the store switcher is pressed. Open your store list in response.
 * @fires cm-wallet - When the wallet balance is pressed.
 * @fires cm-account - When the user pill is pressed. Open the account menu in response.
 * @fires cm-search-toggle - When the full-screen search layer opens or closes (narrow bars), with `detail: { open }`.
 * @csspart search-button - The search button shown on narrow bars.
 * @csspart search-layer - The full-screen search layer (a modal `<dialog>`).
 */
export class CmHeaderBar extends CmLocalizedElement {
  static properties = {
    store: {},
    balance: {},
    userName: { attribute: 'user-name' },
    avatarSrc: { attribute: 'avatar-src' },
    label: { string: 'label' },
    searchLabel: { attribute: 'search-label', string: 'search' },
    _narrow: { state: true },
    _hasSearch: { state: true },
    _searchOpen: { state: true },
  };

  /** Current store's address or name, shown as the store switcher ("preprod.commmerce.com"). Empty hides it. */
  store = '';
  /** Wallet balance, already formatted ("₹ 2,312"). Empty hides the pill. */
  balance = '';
  /** Signed-in user's name. Empty hides the user pill. */
  userName = '';
  /** Avatar image URL. Without it, the initials of `user-name` are shown. */
  avatarSrc = '';
  /** Accessible name of the header's toolbar region. Default: the built-in string `label` ("Admin"). */
  label!: string;
  /** Accessible name of the search button on narrow bars and of the search layer. Default: the built-in string `search` ("Search"). */
  searchLabel!: string;

  _narrow = false;
  _hasSearch = false;
  _searchOpen = false;
  #resize?: ResizeObserver;
  #locked = false;
  #opener: HTMLElement | null = null;

  /** True while the full-screen search layer is open. */
  get searchOpen(): boolean { return this._searchOpen; }

  /** Brings up the search: focuses it on wide bars, or opens the full-screen layer on narrow ones. */
  openSearch() {
    if (!this._narrow) { this.#searchEl()?.focus(); return; }
    if (this._searchOpen) return;
    this.#opener = deepActiveElement();
    this._searchOpen = true;
  }

  /** Closes the full-screen search layer, and returns focus to the search button. */
  closeSearch() {
    if (this._searchOpen) this._searchOpen = false;
  }

  #searchEl() { return this.querySelector<HTMLElement>(':scope > [slot="search"]'); }

  constructor() {
    super();
    // Choosing a result in the layer navigates: close it (even when the app cancels the link to route itself).
    this.addEventListener('cm-select', (e) => {
      const s = this.#searchEl();
      if (this._searchOpen && s && e.composedPath().includes(s)) this.closeSearch();
    });
  }

  connectedCallback() {
    super.connectedCallback();
    // Moved while the search layer was open: the move took its <dialog> out of the top layer. Show it as a modal again
    // (its late close event is ignored, since the dialog is open again by then). 1.29.0.
    if (this.hasUpdated && this._searchOpen) {
      const d = this.renderRoot.querySelector<HTMLDialogElement>('dialog.layer');
      if (d) { if (d.open) d.close(); d.showModal(); pushOverlay(d); this.#layer = d; }
      if (!this.#locked) { lockScroll(); this.#locked = true; }
    }
    this.#resize = new ResizeObserver(([entry]) => {
      const narrow = entry.contentRect.width <= 900;
      if (narrow !== this._narrow) {
        this._narrow = narrow;
        if (!narrow) this.closeSearch();
      }
    });
    this.#resize.observe(this);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#resize?.disconnect();
    if (this.#locked) { unlockScroll(); this.#locked = false; }
    const d = this.#layer ?? this.renderRoot?.querySelector<HTMLDialogElement>('dialog.layer');
    if (d) popOverlay(d);
    this.#layer = null;
  }

  /**
   * The layer's <dialog> while it is on the overlay stack. Kept, because widening the bar past the breakpoint closes
   * the search and stops rendering the dialog in one update: it must still be popped (review P43).
   */
  #layer: HTMLDialogElement | null = null;

  updated(changed: PropertyValues) {
    if (!changed.has('_searchOpen')) return;
    const d = this.renderRoot.querySelector<HTMLDialogElement>('dialog.layer');
    if (this._searchOpen && d && !d.open) {
      d.showModal();
      // On the overlay stack like any modal overlay, so toasts and announce() move into it instead of staying inert
      // behind it (review P15).
      pushOverlay(d);
      this.#layer = d;
      if (!this.#locked) { lockScroll(); this.#locked = true; }
      this.#searchEl()?.focus();
      this.#fire('cm-search-toggle', { open: true });
    } else if (!this._searchOpen && changed.get('_searchOpen')) {
      const layer = this.#layer ?? d;
      this.#layer = null;
      if (layer?.open) layer.close();
      if (layer) popOverlay(layer);
      if (this.#locked) { unlockScroll(); this.#locked = false; }
      const o = this.#opener ?? this.renderRoot.querySelector<HTMLElement>('.search-btn');
      this.#opener = null;
      if (o?.isConnected) o.focus();
      this.#fire('cm-search-toggle', { open: false });
    }
  }

  #onSearchSlot() {
    // Read the light DOM, not the event's slot: the slot moves between the bar and the layer, and the old one
    // reports an empty assignment after it is removed.
    this._hasSearch = !!this.#searchEl();
  }

  static styles = [
    base,
    css`
      :host {
        display: block; background: var(--cm-header-bg, var(--cm-bg-surface)); container-type: inline-size;
        --cm-count-ring: var(--cm-header-bg, var(--cm-bg-surface));
        --_h: var(--cm-control-height-md); --_touch: var(--cm-control-height-touch);
      }
      /* 56px: a 40px row with space-8 above and below. Every control in the bar is control-height-md (36px). */
      header {
        display: flex; align-items: center; gap: var(--cm-space-16);
        min-height: var(--cm-header-height, calc(var(--cm-control-height-lg) + 2 * var(--cm-space-8)));
        padding-block: var(--cm-space-8); padding-inline: var(--cm-space-20);
        font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14);
      }
      /* The store name gives way first: its flex-shrink is far larger than the logo's, so it ellipsises down to its
         chevron before the logo shrinks at all (a 260x20 logo used to shrink to 47x7 beside a half-shown name). */
      .logo { display: flex; align-items: center; flex: 0 1 auto; min-width: 0; }
      ::slotted([slot='logo']) { display: block; max-height: var(--cm-space-24); width: auto; max-width: 100%; object-fit: contain; }
      .store, .pill, .user {
        display: inline-flex; align-items: center; gap: var(--cm-space-8); min-height: var(--_h); box-sizing: border-box;
        font: inherit; font-weight: 500; color: var(--cm-text-default); background: none; cursor: pointer;
      }
      .store {
        margin-inline-start: var(--cm-space-24); padding: 0 var(--cm-space-8); border: 0; border-radius: var(--cm-radius-sm);
        min-width: calc(2 * var(--cm-space-8) + var(--cm-space-16)); flex: 0 1000 auto;
      }
      .store span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      @media (hover: hover) { .store:hover { background: var(--cm-bg-hover); } }
      .grow { flex: 1; }
      .end { display: flex; align-items: center; gap: var(--cm-space-12); flex: none; white-space: nowrap; }
      .actions { display: flex; align-items: center; gap: var(--cm-space-8); }
      .pill {
        padding: 0 var(--cm-space-12); font-variant-numeric: tabular-nums;
        border: var(--cm-border-1) solid var(--cm-border-input); border-radius: var(--cm-radius-sm);
      }
      @media (hover: hover) { .pill:hover, .user:hover { background: var(--cm-bg-hover); } }
      /* The user pill: 36px, 14px name, 28px avatar (the pill's height less space-4), centred. */
      .user {
        padding-block: 0; padding-inline: var(--cm-space-12) var(--cm-space-4);
        border: var(--cm-border-1) solid var(--cm-border-input); border-radius: var(--cm-radius-full);
      }
      .avatar { --cm-avatar-size: calc(var(--_h) - 2 * var(--cm-space-4)); }
      .search { display: none; flex: 1 1 240px; min-width: 200px; max-width: 560px; }
      .search.has { display: block; }
      .search-btn, .layer-close {
        display: inline-grid; place-items: center; flex: none; width: var(--_h); height: var(--_h); padding: 0; border: 0;
        border-radius: var(--cm-radius-sm); background: none; color: var(--cm-icon-selected); cursor: pointer;
      }
      /* v2 (1.34.1): the header is the page colour, so its search button is a white tile like the secondary icon
         buttons and the account button beside it. --cm-header-tile-bg is only set in the v2 look. */
      .search-btn {
        background: var(--cm-header-tile-bg, none); box-sizing: border-box;
        border: var(--cm-border-1) solid var(--cm-header-tile-border, transparent); box-shadow: var(--cm-header-tile-shadow, none);
      }
      @media (hover: hover) { .search-btn:hover, .layer-close:hover { background: var(--cm-bg-hover); } }
      .layer {
        position: fixed; inset: 0; width: 100%; height: 100%; max-width: none; max-height: none; margin: 0; padding: 0; border: 0;
        background: var(--cm-bg-surface); color: var(--cm-text-default); font: inherit;
        --cm-global-search-results-position: static; --cm-global-search-results-shadow: none; --cm-global-search-results-max-height: none;
      }
      .layer[open] { display: flex; flex-direction: column; }
      .layer::backdrop { background: var(--cm-bg-surface); }
      .layer-bar { display: flex; align-items: flex-start; gap: var(--cm-space-8); flex: 1 1 auto; min-height: 0; overflow: auto; padding: var(--cm-space-8) var(--cm-space-16); }
      .layer-search { flex: 1; min-width: 0; }
      button:focus-visible { outline: 2px solid var(--cm-border-strong); outline-offset: 2px; }
      /* Touch screens: every control in the bar is at least 44 x 44. */
      @media (pointer: coarse) {
        .store, .pill, .user, .search-btn, .layer-close { min-height: var(--_touch); }
        .search-btn, .layer-close { width: var(--_touch); height: var(--_touch); }
      }
      @container (max-width: 1100px) {
        .store { margin-inline-start: 0; }
      }
      @container (max-width: 900px) {
        .actions { display: none; }
      }
      @container (max-width: 640px) {
        header { gap: var(--cm-space-8); padding-inline: var(--cm-space-16); }
        .actions, .pill { display: none; }
        .user { padding: 0; min-width: var(--_h); justify-content: center; border-color: transparent; }
        .user .name { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
        /* A smaller gap on phones (the logo gives way first), but never none: outlined controls would share a border
           and tertiary ones would run their hover fills together. */
        .end { gap: var(--cm-space-4); }
      }
      @media (pointer: coarse) {
        @container (max-width: 640px) { .user { min-width: var(--_touch); } }
      }
    `,
  ];

  #fire(name: string, detail?: unknown) {
    this.dispatchEvent(new CustomEvent(name, { bubbles: true, composed: true, detail }));
  }

  render() {
    return html`
      <header part="bar" role="banner" aria-label=${this.label || nothing}>
        <div class="logo"><slot name="logo"></slot></div>
        ${this.store ? html`<button type="button" class="store" part="store" aria-haspopup="true" aria-label=${this.t('store', { store: this.store })}
            @click=${() => this.#fire('cm-store-switch')}><span>${this.store}</span><cm-icon name="chevron-down" size="16"></cm-icon></button>` : nothing}
        ${this._narrow ? nothing : html`<div class="search${this._hasSearch ? ' has' : ''}" part="search"><slot name="search" @slotchange=${this.#onSearchSlot}></slot></div>`}
        <span class="grow"></span>
        <div class="end">
          ${this._narrow && this._hasSearch ? html`<button type="button" class="search-btn" part="search-button" aria-label=${this.searchLabel}
              aria-haspopup="dialog" aria-expanded=${this._searchOpen ? 'true' : 'false'} @click=${() => this.openSearch()}><cm-icon name="search" size="20"></cm-icon></button>` : nothing}
          <div class="actions"><slot name="actions"></slot></div>
          ${this.balance ? html`<button type="button" class="pill" part="balance" aria-label=${this.t('balance', { balance: this.balance })}
              @click=${() => this.#fire('cm-wallet')}>${this.balance}</button>` : nothing}
          <slot name="end"></slot>
          ${this.userName ? html`<button type="button" class="user" part="user" aria-haspopup="true" aria-label=${this.t('account', { name: this.userName })}
              @click=${() => this.#fire('cm-account')}><span class="name">${this.userName}</span>
              <cm-avatar class="avatar" name=${this.userName} src=${this.avatarSrc} decorative></cm-avatar></button>` : nothing}
          <slot name="account"></slot>
        </div>
      </header>
      ${this._narrow ? html`<dialog class="layer" part="search-layer" aria-label=${this.searchLabel}
          @keydown=${(e: KeyboardEvent) => {
            // Handle Escape here rather than relying on the dialog's cancel event, which browsers may skip after
            // repeated Escapes without other input. The search box claims the Escapes it uses with preventDefault.
            if (e.key === 'Escape' && !e.defaultPrevented) { e.preventDefault(); this.closeSearch(); }
          }}
          @cancel=${(e: Event) => { e.preventDefault(); this.closeSearch(); }}
          @close=${(e: Event) => { if (!(e.target as HTMLDialogElement).open) this.closeSearch(); }}>
        <div class="layer-bar">
          <div class="layer-search"><slot name="search" @slotchange=${this.#onSearchSlot}></slot></div>
          <button type="button" class="layer-close" aria-label=${this.t('close')} @click=${() => this.closeSearch()}><cm-icon name="close" size="20"></cm-icon></button>
        </div>
      </dialog>` : nothing}
    `;
  }
}
define('cm-header-bar', CmHeaderBar);

declare global { interface HTMLElementTagNameMap { 'cm-header-bar': CmHeaderBar } }
