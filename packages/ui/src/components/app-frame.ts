import { LitElement, html, css } from 'lit';
import { base, define } from '../base.js';
import { lockScroll, unlockScroll } from '../overlay.js';
import { ScrollFade, scrollFadeStyles } from '../popover.js';

/** Frames at least this wide show the side navigation; narrower ones show the bottom navigation. */
const WIDE = 1024;

/** The element that has focus, looking inside shadow roots. */
const deepActive = (): HTMLElement | null => {
  let a = document.activeElement as HTMLElement | null;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement as HTMLElement;
  return a;
};

/**
 * The admin's frame: puts the Header bar, the Side navigation, the page, the Bottom navigation and the Mobile
 * menu in their places, so every Commmerce product gets the same grid. For Commmerce products only, not for apps:
 * apps run inside the admin, which already has this frame.
 *
 * When the frame is 1024px wide or more, the side navigation sits on the start side under the header; narrower,
 * it is hidden and the bottom navigation is fixed to the bottom of the window. The frame follows its own width
 * (normally the window's). The header sticks to the top (below the device's notch or status bar), the side
 * navigation sticks under it and scrolls on its own when it is taller than the window, and the page scrolls with
 * the window. The page gets bottom padding as tall as the bottom navigation, so nothing hides behind it.
 *
 * The mobile menu is a full-screen layer above the page and below the bottom navigation, shown while
 * `menu-open` is set. Set `menu-item` to the value of the bottom navigation item that opens it (usually `more`)
 * and the frame opens and closes it for you; otherwise listen for `cm-navigate` and set `menu-open` yourself.
 *
 * Since 1.35, in the v2 look, the menu is a black panel just above the bottom navigation with the page dimmed behind it
 * (a tap outside closes it), "More" is the current tab while the page is one of the menu's, and a side navigation taller
 * than the window scrolls inside its card, which keeps its place and its corners.
 *
 * The frame adds one landmark, `main`, around the page. The header bar (`banner`) and the navigations (`nav`)
 * bring their own, so don't wrap them, and don't put another `main` in the page.
 * @element cm-app-frame
 * @slot header - A `cm-header-bar`.
 * @slot navigation - A `cm-side-navigation`. Shown when the frame is 1024px wide or more. Collapse it with its `collapsed` attribute; the frame follows its width.
 * @slot - The page, usually a `cm-page`. Wrapped in the frame's `main` landmark.
 * @slot bottom-navigation - A `cm-bottom-navigation`. Shown, fixed to the bottom of the window, when the frame is narrower than 1024px. No need to set its `fixed` attribute.
 * @slot mobile-menu - A `cm-mobile-menu`. Shown over the page while `menu-open` is set and the frame is narrower than 1024px.
 * @fires cm-menu-toggle - When the frame opens or closes the mobile menu itself: from the `menu-item` in the bottom navigation, Escape, or a choice in the menu. `detail: { open }`. Not fired when you set `menu-open` yourself.
 * With `panel` the frame takes the merchant dashboard's look: the page sits in a white rounded panel (`bg-surface`,
 * `radius-lg`, a 1px `border-subtle`) with a `space-20` gutter beside and below the side navigation card, on the grey
 * `bg-page` under the white header. A `cm-page` inside drops its own grey background. Narrower than 1024px (bottom
 * navigation) the panel runs edge to edge, white, without a gutter or corners, so phones keep every pixel of width.
 * @cssprop --cm-app-frame-gutter - Gap around the panel (`panel`) and around the side navigation. Default `var(--cm-space-20)`.
 * @cssprop --cm-app-frame-gutter-top - Gap between the header and the side navigation and panel under it. Default: the gutter. The v2 look sets 4px, so both sit close under the header (since 1.33.1).
 * @cssprop --cm-app-frame-panel-inset - Gap between the panel and the window's end and bottom edges. Default: the gutter. The v2 look sets 12px (since 1.33.1).
 * @cssprop --cm-app-frame-panel-radius - The panel's corner radius. Default `var(--cm-radius-lg)`. The v2 look sets 12px (since 1.33.1).
 * @cssprop --cm-app-frame-gap - Gap between the side navigation and the panel. Default: the gutter. The v2 look sets 12px (since 1.33.1).
 * @cssprop --cm-app-frame-bottom-offset - Extra space at the end of the page, for a bar of your own fixed to the bottom of the window (e.g. a field app's own bottom navigation). Added to the frame's padding for its bottom navigation. Default `0px`.
 * @cssprop --cm-app-frame-height - Height the side navigation fits in (it scrolls when taller). Default `100dvh`, the window. Set it when the frame is inside a box of its own.
 */
export class CmAppFrame extends LitElement {
  static properties = {
    menuOpen: { type: Boolean, attribute: 'menu-open', reflect: true },
    menuItem: { attribute: 'menu-item' },
    panel: { type: Boolean, reflect: true },
    _wide: { state: true },
  };

  /** Shows the mobile menu (on narrow frames). Set it yourself, or let `menu-item` do it. */
  menuOpen = false;
  /**
   * Value of the bottom navigation item that opens and closes the mobile menu, e.g. `more` for
   * `<cm-nav-item label="More" value="more">`. When set, choosing it toggles `menu-open`, Escape closes the
   * menu, and choosing a row in the menu closes it. Empty: you wire the menu yourself.
   */
  menuItem = '';
  /**
   * Shows the page in a white rounded panel beside the side navigation, with a gutter around it, on the grey page:
   * the merchant dashboard frame. A `cm-page` inside gets a transparent background. Phones: the panel is edge to edge.
   */
  panel = false;

  _wide = false;
  #ro?: ResizeObserver;
  #returnFocus: HTMLElement | null = null;
  #locked = false;
  #menuFade = new ScrollFade();

  static styles = [
    base,
    scrollFadeStyles,
    css`
      :host { display: block; min-block-size: var(--cm-app-frame-height, 100dvh); background: var(--cm-bg-page); --_header: 0px; --_bottom: 0px; }
      .header { position: sticky; inset-block-start: 0; z-index: 30; padding-block-start: env(safe-area-inset-top, 0px); background: var(--cm-header-bg, var(--cm-bg-surface)); }
      .header.scrolled { box-shadow: 0 var(--cm-header-scrolled-rule, 0px) 0 var(--cm-border-subtle); }
      .hold { display: none; }
      :host([panel]) .wide .hold {
        display: block; position: sticky; z-index: 25; block-size: 0; pointer-events: none; opacity: var(--cm-app-frame-hold, 0);
        --_r: var(--_pr); --_b: var(--cm-border-1); --_g: transparent calc(var(--_r) - var(--_b) - 0.5px), var(--_line) calc(var(--_r) - var(--_b)), var(--_line) calc(var(--_r) - 0.5px), var(--_page) var(--_r); --_line: var(--cm-border-subtle); --_page: var(--cm-bg-page);
      }
      .hold.cap-a { inset-block-start: calc(var(--_header) + var(--_top) + var(--_b)); }
      .hold.cap-z { inset-block-end: calc(var(--_end) + var(--_b)); }
      .hold::before, .hold::after { content: ''; position: absolute; inset-inline: calc(-1 * var(--_b)); }
      .hold::before { block-size: calc(var(--_end) + var(--_b)); background: var(--_page); }
      .hold.cap-a::before { inset-block-end: 0; block-size: calc(var(--_top) + var(--_b)); }
      .hold.cap-z::before { inset-block-start: 0; }
      .hold::after { block-size: var(--_r); background-repeat: no-repeat; background-size: var(--_r) var(--_r), var(--_r) var(--_r), calc(100% - 2 * var(--_r)) var(--_b); }
      .hold::after {
        background-image: radial-gradient(circle at 100% 100%, var(--_g)), radial-gradient(circle at 0 100%, var(--_g)), linear-gradient(var(--_line), var(--_line));
        background-position: left top, right top, var(--_r) top;
      }
      .hold.cap-a::after { inset-block-start: calc(-1 * var(--_b)); }
      .hold.cap-z::after { inset-block-end: calc(-1 * var(--_b)); transform: scaleY(-1); }
      :host([panel]) .wide .header.scrolled { box-shadow: 0 calc(var(--cm-header-scrolled-rule, 0px) * (1 - var(--cm-app-frame-hold, 0))) 0 var(--cm-border-subtle); }
      .body { display: grid; grid-template-columns: minmax(0, 1fr); align-items: start; }
      .wide .body { grid-template-columns: auto minmax(0, 1fr); }
      .nav {
        position: sticky; inset-block-start: var(--_header); box-sizing: border-box;
        max-block-size: calc(var(--cm-app-frame-height, 100dvh) - var(--_header));
        overflow-y: auto; overscroll-behavior: contain;
        padding: var(--_gutter); padding-inline-end: 0; padding-block-start: var(--_top);
        /* v2 (1.35, --cm-nav-hold: 1): the card fits the window and scrolls inside itself. Without it the limit is out of reach. */
        --_cm-nav-max: calc(var(--cm-app-frame-height, 100dvh) - var(--_header) - var(--_top) - var(--_gutter) + (1 - var(--cm-nav-hold, 0)) * 100000px);
      }
      .frame { --_gutter: var(--cm-app-frame-gutter, var(--cm-space-20)); --_top: var(--cm-app-frame-gutter-top, var(--_gutter)); --_gap: var(--cm-app-frame-gap, var(--_gutter)); --_end: var(--cm-app-frame-panel-inset, var(--_gutter)); --_pr: var(--cm-app-frame-panel-radius, var(--cm-radius-lg)); }
      main { display: block; min-inline-size: 0; padding-block-end: calc(var(--_bottom) + var(--cm-app-frame-bottom-offset, 0px)); }
      /* Panel: the page in a white rounded card with a gutter on the grey page (the merchant dashboard frame). */
      :host([panel]) main { background: var(--cm-bg-surface); }
      /* Narrow: the white page runs down to the bottom navigation (its padding sits behind the bar), with no grey band. */
      :host([panel]) .frame:not(.wide) main { box-sizing: border-box; min-block-size: calc(var(--cm-app-frame-height, 100dvh) - var(--_header)); }
      :host([panel]) .wide main {
        box-sizing: border-box; margin: var(--_top) var(--_end) var(--_end) var(--_gap);
        min-block-size: calc(var(--cm-app-frame-height, 100dvh) - var(--_header) - var(--_top) - var(--_end));
        border: var(--cm-border-1) solid var(--cm-border-subtle); border-radius: var(--_pr);
      }
      /* Inherited, so a cm-page inside a wrapper element (not slotted directly) is transparent too. */
      :host([panel]) { --cm-page-background: transparent; --cm-page-header-background: transparent; } /* the white panel shows through, rounded corners intact (1.8.2) */
      :host([panel]) ::slotted(cm-page) { background: transparent; }
      main:focus { outline: none; }
      .bottom { position: fixed; inset-inline: 0; inset-block-end: 0; z-index: 40; }
      ::slotted([slot='bottom-navigation']) { position: static; }
      .menu {
        /* v2 (1.35): a panel just above the floating bar, as tall as its rows need up to the header. --_f is 1 there and 0
           elsewhere, where the menu covers the window and pads for the bar. */
        --_f: var(--cm-bnav-float, 0); --_i: var(--cm-bnav-inset, 0px);
        position: fixed; inset: var(--cm-mmenu-top, 0px) var(--_i) calc((var(--_bottom) + var(--_i)) * var(--_f)); z-index: 35; overflow-y: auto; overscroll-behavior: contain;
        box-sizing: border-box; max-block-size: calc(var(--cm-app-frame-height, 100dvh) - (var(--_header) + var(--_bottom) + 2 * var(--_i)) * var(--_f));
        scrollbar-width: none; /* scrolls without a scrollbar, like .nav */
        padding-block: calc(env(safe-area-inset-top, 0px) * (1 - var(--_f))) calc(var(--_bottom) * (1 - var(--_f))); background: var(--cm-mmenu-bg, var(--cm-bg-page));
        border: var(--cm-mmenu-edge, 0px) solid var(--cm-nav-divider); border-radius: var(--cm-mmenu-radius, 0px); box-shadow: var(--cm-bnav-shadow, none);
      }
      .scrim { position: fixed; inset: 0; z-index: 34; background: var(--cm-mmenu-scrim, transparent); }
      .menu::-webkit-scrollbar { display: none; }
      /* v2: a panel taller than its room fades at the edge with more. Zero elsewhere, so the other looks do not change. */
      .menu { --_fade: calc(var(--cm-space-24) * var(--_f)); scroll-padding-block: var(--_fade); }
      .menu[data-cm-more-above]::before, .menu[data-cm-more-below]::after { block-size: var(--_fade); }
      .menu[data-cm-more-above]::before { margin-block-end: calc(-1 * var(--_fade)); background: linear-gradient(var(--cm-mmenu-bg, transparent), transparent); }
      .menu[data-cm-more-below]::after { margin-block-start: calc(-1 * var(--_fade)); background: linear-gradient(transparent, var(--cm-mmenu-bg, transparent)); }
      .probe { block-size: 0; }
      [hidden] { display: none !important; }
    `,
  ];

  connectedCallback() {
    super.connectedCallback();
    this.addEventListener('cm-navigate', this.#onNavigate);
    this.addEventListener('keydown', this.#onKey);
    this.addEventListener('cm-menu-current', this.#syncBottom);
    window.addEventListener('scroll', this.#onScroll, { passive: true });
    // Pick the layout before the first render, so a wide frame never flashes the narrow one.
    const w = this.getBoundingClientRect().width;
    if (w > 0) this._wide = w >= WIDE;
    if (this.hasUpdated) this.#syncLock(); // moved back into the page with the menu still open
    // Moved (a keyed list reordered, a portal): disconnectedCallback stopped the observers; watch again (1.29.0).
    if (this.hasUpdated && !this.#ro) this.#watch();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener('cm-navigate', this.#onNavigate);
    this.removeEventListener('keydown', this.#onKey);
    this.removeEventListener('cm-menu-current', this.#syncBottom);
    window.removeEventListener('scroll', this.#onScroll);
    this.#ro?.disconnect();
    this.#menuFade.stop();
    this.#ro = undefined;
    if (this.#locked) { unlockScroll(); this.#locked = false; }
  }

  /** True while the frame is 1024px wide or more and shows the side navigation instead of the bottom navigation. */
  get wide() { return this._wide; }

  firstUpdated() { this.#watch(); this.#onScroll(); }

  // Scrolled edge and held panel (1.33.1; explained here, not in the CSS, to keep the first load in budget).
  // .header.scrolled: a header in the page colour (v2) has no edge, so --cm-header-scrolled-rule draws a hairline
  // under it only while the page is scrolled. .hold caps: with panel on a wide screen in v2 (--cm-app-frame-hold: 1)
  // two sticky caps repaint the gutter in the page colour and the panel's rounded edge over the moving content, so the
  // panel keeps its shape while the window scrolls; ::before is the gutter band, ::after the corners and border.
  #onScroll = () => { this.renderRoot.querySelector('.header')?.classList.toggle('scrolled', window.scrollY > 0); };

  #watch() {
    // Watches the frame's width (through a zero-height probe, so the frame's own height changes don't count) and the
    // heights of the header and the bottom bar. Heights are applied at once, before paint: they only change padding
    // and offsets, nothing watched. Crossing 1024px shows and hides watched parts, so that is applied in the next
    // frame instead (inside the callback it would be a resize loop error).
    let raf = 0;
    this.#ro = new ResizeObserver(() => {
      this.#heights();
      requestAnimationFrame(this.#menuFade.update); // the menu changed height (a sub-page opened)
      const w = this.renderRoot.querySelector('.probe')!.getBoundingClientRect().width;
      if (w > 0 && w >= WIDE !== this._wide) {
        cancelAnimationFrame(raf);
        raf = requestAnimationFrame(() => { this._wide = w >= WIDE; });
      }
    });
    this.renderRoot.querySelectorAll('.probe, .header, .bottom').forEach((el) => this.#ro!.observe(el));
  }

  #heights() {
    const frame = this.renderRoot.querySelector<HTMLElement>('.frame');
    if (!frame) return;
    const h = (sel: string) => Math.round(this.renderRoot.querySelector<HTMLElement>(sel)?.getBoundingClientRect().height ?? 0);
    frame.style.setProperty('--_header', `${h('.header')}px`);
    frame.style.setProperty('--_bottom', `${this._wide ? 0 : h('.bottom')}px`);
  }

  updated(changed: Map<string, unknown>) {
    if (changed.has('_wide')) this.#heights();
    if (changed.has('menuOpen') || changed.has('menuItem')) this.#syncBottom();
    this.#syncLock();
    const covered = this.#covered(), menu = this.querySelector(':scope > [slot="mobile-menu"]');
    this.#menuFade.watch(covered ? this.renderRoot.querySelector<HTMLElement>('.menu') : null);
    if (covered && menu) this.#ro?.observe(menu);
  }

  /** True while the mobile menu covers the page: open, narrow, and a menu is slotted. */
  #covered() {
    return this.menuOpen && !this._wide && !!this.querySelector(':scope > [slot="mobile-menu"]');
  }

  /**
   * Stops the page behind the mobile menu from scrolling while the menu covers it, with the shared overlay lock (counted,
   * keeps a classic scrollbar's gutter so nothing jumps sideways). Released when the menu closes, the frame widens or
   * the frame leaves the page.
   */
  #syncLock() {
    const covered = this.isConnected && this.#covered();
    if (covered && !this.#locked) { lockScroll(); this.#locked = true; }
    else if (!covered && this.#locked) { unlockScroll(); this.#locked = false; }
  }

  /** Tells the bottom navigation which item opens the menu, whether it is open and whether the page is in it, so that item shows as current. */
  #syncBottom = () => {
    if (!this.menuItem) return;
    const bar = this.querySelector<HTMLElement & { menuItem: string; menuOpen: boolean; menuCurrent: boolean }>(':scope > [slot="bottom-navigation"]');
    if (!bar) return;
    bar.menuItem = this.menuItem;
    bar.menuOpen = this.menuOpen;
    bar.menuCurrent = !!this.querySelector<HTMLElement & { hasCurrentPage?: boolean }>(':scope > [slot="mobile-menu"]')?.hasCurrentPage;
  };

  /** Opens the mobile menu and moves focus into it. */
  openMenu() { this.#set(true); }
  /** Closes the mobile menu and returns focus to where it was before the menu opened. */
  closeMenu() { this.#set(false); }
  /** Opens the mobile menu if it is closed, closes it if it is open. */
  toggleMenu() { this.#set(!this.menuOpen); }

  #set(open: boolean, restore = true) {
    if (open === this.menuOpen) return;
    if (open) this.#returnFocus = deepActive();
    this.menuOpen = open;
    this.dispatchEvent(new CustomEvent('cm-menu-toggle', { bubbles: true, composed: true, detail: { open } }));
    this.updateComplete.then(() => {
      if (open) {
        const menu = this.querySelector<HTMLElement>(':scope > [slot="mobile-menu"]');
        const first = (menu?.shadowRoot ?? menu)?.querySelector<HTMLElement>('a[href], button');
        first?.focus();
      } else if (restore) {
        this.#returnFocus?.focus();
        this.#returnFocus = null;
      }
    });
  }

  #slotOf(e: Event) {
    const own = e.composedPath().find((n) => (n as Element).parentElement === this) as Element | undefined;
    return own?.getAttribute('slot') ?? '';
  }

  #onNavigate = (e: Event) => {
    if (!this.menuItem) return;
    const slot = this.#slotOf(e);
    const value = (e as CustomEvent<{ value: string }>).detail?.value;
    if (slot === 'bottom-navigation' && value === this.menuItem) this.#set(!this.menuOpen);
    else if (slot === 'mobile-menu' || slot === 'bottom-navigation') this.#set(false, false);
  };

  #onKey = (e: KeyboardEvent) => {
    // The mobile menu uses Escape itself to leave a sub-screen.
    if (e.key !== 'Escape' || e.defaultPrevented || !this.menuItem || !this.menuOpen || this._wide) return;
    e.preventDefault();
    this.#set(false);
  };

  render() {
    const wide = this._wide;
    // While the menu covers the page, the page and header can't be reached behind it; the bottom bar can.
    const covered = this.#covered();
    return html`<div class="frame ${wide ? 'wide' : ''}" part="frame">
      <div class="probe"></div>
      <div class="header" part="header" ?inert=${covered}><slot name="header"></slot></div>
      <div class="body">
        <div class="nav" part="navigation" ?hidden=${!wide}><slot name="navigation"></slot></div>
        <main part="main" ?inert=${covered}><div class="hold cap-a" aria-hidden="true"></div><slot></slot><div class="hold cap-z" aria-hidden="true"></div></main>
      </div>
      <div class="scrim" ?hidden=${!covered} @click=${() => { if (this.menuItem) this.#set(false); }}></div>
      <div class="menu" part="mobile-menu" ?hidden=${!covered}><slot name="mobile-menu" @slotchange=${() => { this.requestUpdate(); this.#syncBottom(); }}></slot></div>
      <div class="bottom" part="bottom-navigation" ?hidden=${wide}><slot name="bottom-navigation" @slotchange=${() => this.#syncBottom()}></slot></div>
    </div>`;
  }
}
define('cm-app-frame', CmAppFrame);

declare global { interface HTMLElementTagNameMap { 'cm-app-frame': CmAppFrame } }
