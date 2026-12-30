import { html, css, nothing } from 'lit';
import { base, define, safeHref } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import { type NavItem, readNavItems, watchNavItems, fireNavigate } from './nav-item.js';
import './icon.js';

const strings = defineStrings('bottomNavigation', {
  /** Accessible name of the navigation landmark. */
  label: 'Main',
});
declare module '../localize.js' { interface CmStrings { bottomNavigation: typeof strings } }

/**
 * The admin's tab bar on phones and small tablets: up to five destinations with an icon over a short
 * label, in a white bar with rounded top corners. The last item ("More") usually opens the Mobile menu.
 * For Commmerce products only, not for apps.
 * Since 1.35 the v2 look draws it as a floating black bar, like the side navigation: the current tab is white on a
 * raised chip under an accent marker, and counts stay off the accent.
 *
 * Items come from `cm-nav-item` children or the `items` property. Mark the main action `primary`
 * (Quick add) to draw its icon as a black square.
 * Since 1.34 an item with `icon="assistant"` is the assistant's tab: it draws the `cm-agent` face in a circle in place of an icon.
 *
 * Set `menu-item` to the value of the item that opens the Mobile menu, and `menu-open` while it is open: that item
 * then shows as the current tab and reports `aria-expanded`. Inside `cm-app-frame` with its own `menu-item`, the
 * frame sets both for you.
 * @element cm-bottom-navigation
 * @slot - `cm-nav-item` elements (no nesting).
 * @fires cm-navigate - When an item is chosen. `detail: { item, value, href }`. Cancelable: call `preventDefault()` to route in your app. Items without `href` only fire this event (e.g. "More" opens the Mobile menu).
 */
export class CmBottomNavigation extends CmLocalizedElement {
  static properties = {
    items: { type: Array },
    label: { string: 'label' },
    fixed: { type: Boolean, reflect: true },
    menuItem: { attribute: 'menu-item' },
    menuOpen: { type: Boolean, attribute: 'menu-open', reflect: true },
    _slotted: { state: true },
  };

  /** Items as data. Used instead of `cm-nav-item` children when set. */
  items: NavItem[] = [];
  /** Accessible name of the navigation landmark. Default: the built-in string `label` ("Main"). */
  label!: string;
  /** Pins the bar to the bottom of the viewport, above the device's home indicator. */
  fixed = false;
  /** Value of the item that opens the Mobile menu (usually `more`). It gets `aria-expanded`. */
  menuItem = '';
  /** The Mobile menu is open: the `menu-item` shows as the current tab instead of the page's own tab. */
  menuOpen = false;

  _slotted: NavItem[] = [];
  #observer?: MutationObserver;

  static styles = [
    base,
    css`
      :host { display: block; }
      :host([fixed]) { position: fixed; inset-inline: 0; bottom: 0; z-index: 20; }
      /* The v2 look (1.35) floats the bar: black like the side navigation, inset from the edges, every corner rounded.
         --cm-bnav-float is a number (1 = on) that moves the home-indicator space from inside the bar to under it; the
         other --cm-bnav-* values are only set in the v2 look, so the default and refined looks do not change. */
      nav {
        --_float: var(--cm-bnav-float, 0);
        background: var(--cm-bnav-bg, var(--cm-bg-surface)); border-radius: var(--cm-bnav-radius, var(--cm-radius-lg) var(--cm-radius-lg) 0 0);
        border-block-start: var(--cm-border-1) solid var(--cm-bnav-border, var(--cm-border-subtle));
        box-shadow: var(--cm-bnav-shadow, none);
        margin: 0 var(--cm-bnav-inset, 0px) calc((var(--cm-bnav-inset, 0px) + env(safe-area-inset-bottom, 0px)) * var(--_float));
        padding: var(--cm-bnav-pad, var(--cm-space-8)) var(--cm-space-4) calc(var(--cm-bnav-pad, var(--cm-space-8)) + env(safe-area-inset-bottom, 0px) * (1 - var(--_float)));
      }
      /* A 4px gap and 4px inline padding per item keep neighbouring labels at least 12px apart; a label that can't fit
         ends with an ellipsis instead of running into the next one ("ComponentsPatterns"). */
      ul { display: flex; gap: var(--cm-space-4); list-style: none; margin: 0; padding: 0; }
      li { flex: 1; min-width: 0; display: flex; }
      .item {
        flex: 1; min-width: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--cm-space-4);
        min-height: var(--cm-space-48); padding: var(--cm-space-4) var(--cm-space-4) 0;
        font: inherit; font-size: var(--cm-font-size-12); line-height: var(--cm-line-height-12); font-weight: 500;
        color: var(--cm-bnav-text, var(--cm-text-tertiary)); text-decoration: none; background: none; border: 0; border-radius: var(--cm-radius-sm); cursor: pointer;
        position: relative;
      }
      .item.on { color: var(--cm-bnav-current-text, var(--cm-text-default)); background: var(--cm-bnav-current-bg, none); }
      @media (hover: hover) { .item:hover { color: var(--cm-bnav-current-text, var(--cm-text-default)); } }
      /* v2 (1.35): the same accent marker as the current row of the side navigation, along the top of the current tab. 0px elsewhere. */
      .item.on::before {
        content: ''; position: absolute; inset-block-start: 0; inset-inline-start: calc(50% - var(--cm-space-20) / 2);
        inline-size: var(--cm-space-20); block-size: var(--cm-bnav-marker, 0px);
        border-end-start-radius: var(--cm-nav-marker-radius, var(--cm-radius-full)); border-end-end-radius: var(--cm-nav-marker-radius, var(--cm-radius-full));
        background: var(--cm-accent);
      }
      /* The current tab (1.19, from the CRM): bold label and a tinted pill behind the icon, so it shows in every look. */
      .item.on { font-weight: 600; }
      .item.on:not(.primary) .icon { background: var(--cm-bnav-current-icon-bg, var(--cm-bg-selected)); color: var(--cm-bnav-current-icon, var(--cm-icon-selected)); }
      .item.on .icon.face { background: none; }
      .item:focus-visible { outline: 2px solid var(--cm-bnav-focus, var(--cm-border-strong)); outline-offset: 0; }
      .icon { display: grid; place-items: center; width: calc(var(--cm-space-48) + var(--cm-space-8)); height: calc(var(--cm-space-24) + var(--cm-space-4)); border-radius: var(--cm-radius-full); }
      /* The primary (quick add) square is 24px, centred in the same 28px row as the other icons so every label lines up. */
      .primary .icon { width: var(--cm-icon-size-lg); height: var(--cm-icon-size-lg); margin-block: calc((var(--cm-space-24) + var(--cm-space-4) - var(--cm-icon-size-lg)) / 2); }
      .primary .icon { color: var(--cm-bnav-primary-text, var(--cm-action-primary-text)); background: var(--cm-bnav-primary-bg, var(--cm-action-primary)); border-radius: var(--cm-radius-xs); }
      .label { max-width: 100%; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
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

  #item(it: NavItem) {
    const isMenu = !!this.menuItem && it.value === this.menuItem;
    // While the menu is open it covers the page, so its tab is the one shown as current (aria-current stays on the page).
    const on = this.menuOpen && this.menuItem ? isMenu : !!it.current;
    const cls = `item ${it.primary ? 'primary' : ''} ${on ? 'on' : ''}`;
    // icon "assistant" is the assistant's tab (1.34): the agent's face in a circle, in place of an icon. Loaded on first use.
    const face = it.icon === 'assistant';
    if (face && !customElements.get('cm-agent')) void import('./agent.js');
    const inner = html`<span class="icon ${face ? 'face' : ''}">${face ? html`<cm-agent size="28" shape="circle" limbs="off" follow aria-hidden="true"></cm-agent>` : it.icon ? html`<cm-icon name=${it.icon} size=${it.primary ? 16 : 20}></cm-icon>` : nothing}</span><span class="label">${it.label}</span>`;
    const go = (e: Event) => { if (!fireNavigate(this, it)) e.preventDefault(); };
    return safeHref(it.href)
      ? html`<a class=${cls} part="item" href=${safeHref(it.href) ?? nothing} aria-current=${it.current ? 'page' : nothing} @click=${go}>${inner}</a>`
      : html`<button type="button" class=${cls} part="item" aria-current=${it.current ? 'page' : nothing}
          aria-expanded=${isMenu ? String(this.menuOpen) : nothing} @click=${go}>${inner}</button>`;
  }

  render() {
    return html`<nav part="nav" aria-label=${this.label || this.t('label')}>
      <ul>${this.navItems.slice(0, 5).map((it) => html`<li>${this.#item(it)}</li>`)}</ul>
      <slot hidden></slot>
    </nav>`;
  }
}
define('cm-bottom-navigation', CmBottomNavigation);

declare global { interface HTMLElementTagNameMap { 'cm-bottom-navigation': CmBottomNavigation } }
