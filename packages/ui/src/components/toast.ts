import { html, css, nothing } from 'lit';
import { base, define } from '../base.js';
import { CmLocalizedElement, defineStrings, translate } from '../localize.js';
import './icon.js';
import { onOverlayStackChange, topOverlayDialog } from '../overlay-stack.js';

export type ToastTone = 'default' | 'critical';
export type ToastDismissReason = 'timeout' | 'close' | 'action';
/** How a toast closed, as `closed` resolves: a dismiss reason, or `removed` when it left the page while open. */
export type ToastCloseReason = ToastDismissReason | 'removed';

const regionStrings = defineStrings('toastRegion', {
  /** Accessible name of the toast region (a live region). */
  label: 'Notifications',
});
const toastStrings = defineStrings('toast', {
  /** Label of the action that `undoable()` adds. */
  undo: 'Undo',
  /** Read after a toast that has an action, in a toast region: how to reach it from the keyboard. Empty: not read. */
  shortcut: 'Press F6 to reach it.',
});
declare module '../localize.js' { interface CmStrings { toastRegion: typeof regionStrings; toast: typeof toastStrings } }

/** The focused element, looking inside shadow roots. */
const deepActive = (): HTMLElement | null => {
  let a = document.activeElement as HTMLElement | null;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement as HTMLElement;
  return a && a !== document.body ? a : null;
};
/** Whether `node` is `host` or inside it, crossing shadow roots. */
const within = (host: Element, node: Node | null): boolean => {
  for (let n: Node | null = node; n; n = n.parentNode ?? (n as ShadowRoot).host ?? null) if (n === host) return true;
  return false;
};

const MIN = 2000;
const MAX = 10000;
/** How long a new live region gets before its first message, so screen readers register it (ms). */
const LIVE_REGION_DELAY = 150;

/**
 * A short confirmation that appears at the bottom of the screen and goes away on its own ("Product saved").
 * Usually shown with `showToast()`, which puts it in the page's toast region so screen readers announce it.
 * Hovering or focusing it pauses the timer. In a toast region, F6 moves focus to the newest toast's action and back.
 * `closed` resolves with how it closed, so code can wait for an Undo (or for the toast to go).
 * @element cm-toast
 * @slot - The message, if not given with `message`.
 * @fires cm-action - The action button was pressed (cancelable; by default the toast then closes).
 * @fires cm-dismiss - The toast is closing: `detail.reason` is `timeout`, `close` or `action` (cancelable; keeps it open).
 */
export class CmToast extends CmLocalizedElement {
  static properties = {
    message: {},
    tone: { reflect: true },
    duration: { type: Number },
    actionLabel: { attribute: 'action-label' },
    open: { type: Boolean, reflect: true },
    _inRegion: { state: true },
    _primed: { state: true },
  };

  /** The text: one short sentence, up to about 50 characters. */
  message = '';
  /** `critical` for failures. Never the only place an error is shown: also say it next to what failed. */
  tone: ToastTone = 'default';
  /** How long it stays, in ms: 2000–10000. Default 5000, or 10000 when it has an action. */
  duration?: number;
  /** Label of one optional action ("Undo", "View"). The toast stays 10 seconds when it has one. */
  actionLabel = '';
  /** Whether it is showing. Set it to show the toast again; it is cleared when the toast closes. */
  open = true;
  /** @internal */
  _inRegion = false;
  /** Alone, the toast's live region must exist before its text, or screen readers skip the first message. */
  _primed = false;
  #primeTimer?: ReturnType<typeof setTimeout>;

  #timer?: ReturnType<typeof setTimeout>;
  #remaining = 0;
  #startedAt = 0;
  #hovered = false;
  #focused = false;
  #closed?: Promise<ToastCloseReason>;
  #settle?: (reason: ToastCloseReason) => void;
  #reason?: ToastCloseReason;

  /**
   * Resolves when the toast closes (this time it is shown), with the reason: `action` (its action was pressed),
   * `close` (Dismiss, Esc or `open = false`), `timeout`, or `removed` (taken off the page while open, e.g. pushed out by newer toasts).
   */
  get closed(): Promise<ToastCloseReason> {
    if (!this.#closed) {
      if (!this.open && this.#reason) return Promise.resolve(this.#reason);
      this.#closed = new Promise((resolve) => { this.#settle = resolve; });
    }
    return this.#closed;
  }

  #finish(reason: ToastCloseReason) {
    this.#reason = reason;
    const settle = this.#settle;
    this.#closed = this.#settle = undefined;
    settle?.(reason);
  }

  static styles = [
    base,
    css`
      :host { display: block; pointer-events: auto; }
      :host(:not([open])) { display: none; }
      .toast {
        display: flex; align-items: center; gap: var(--cm-space-12);
        min-block-size: var(--cm-toast-height, 48px); max-inline-size: min(480px, calc(100vw - 32px));
        padding-block: var(--cm-toast-pad-block, var(--cm-space-8)); padding-inline: var(--cm-toast-pad-inline, var(--cm-space-20)) var(--cm-space-8);
        border-radius: var(--cm-toast-radius, var(--cm-radius-md)); box-shadow: var(--cm-shadow-lg);
        background: var(--cm-bg-dashboard); color: var(--cm-text-on-dark);
        outline: 1px solid var(--cm-nav-divider); font-size: var(--cm-toast-size, 14px); line-height: 20px;
      }
      :host([tone='critical']) .toast { background: var(--cm-bg-error-bar); color: var(--cm-text-default); outline-color: var(--cm-border-critical); }
      .icon { flex: none; color: var(--cm-icon-critical); }
      .message { flex: 1; min-inline-size: 0; padding-block: 4px; }
      button {
        flex: none; display: inline-flex; align-items: center; justify-content: center; min-block-size: 32px;
        padding: 0 var(--cm-space-8); border: 0; border-radius: var(--cm-radius-sm); background: none;
        color: inherit; font: inherit; font-weight: 600; cursor: pointer;
      }
      .action { text-decoration: underline; text-underline-offset: 3px; }
      .close { inline-size: 32px; padding: 0; }
      /* Plain: not a failure and no action. It goes by itself in seconds, so the v2 look hides its close button
         with a mouse until the keyboard reaches it (F6). Touch screens, failures and toasts with an action keep it in every look. */
      @media (pointer: fine) {
        .toast.plain { padding-inline-end: var(--cm-toast-pad-end, var(--cm-space-8)); }
        .toast.plain .close:not(:focus) { position: var(--cm-toast-close-position, static); clip-path: var(--cm-toast-close-clip, none); }
      }
      /* Slim (32) inside the toast; on touch screens drawn 40 with a 44px hit area (owner standard 1.6). */
      @media (pointer: coarse) {
        button { position: relative; min-block-size: var(--cm-control-height-lg, 40px); }
        .close { inline-size: var(--cm-control-height-lg, 40px); }
        button::after { content: ''; position: absolute; inset: -2px; }
      }
      .hint { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
      @media (hover: hover) { button:hover { background: color-mix(in srgb, var(--cm-text-on-dark) 14%, transparent); }
        :host([tone='critical']) button:hover { background: var(--cm-bg-hover); }
      }
      button:focus-visible { outline: 2px solid var(--cm-text-on-dark); outline-offset: 1px; }
      :host([tone='critical']) button:focus-visible { outline-color: var(--cm-border-strong); }
    `,
  ];

  /** The time the toast stays, clamped to 2000–10000 ms. */
  get effectiveDuration(): number {
    const d = this.duration ?? (this.actionLabel ? MAX : 5000);
    return Math.min(MAX, Math.max(MIN, Number(d) || 5000));
  }

  connectedCallback() {
    super.connectedCallback();
    this._inRegion = !!this.parentElement?.closest('cm-toast-region');
    if (!this._inRegion && !this._primed) this.#primeTimer = setTimeout(() => { this._primed = true; }, LIVE_REGION_DELAY);
    this.addEventListener('pointerenter', this.#onEnter);
    this.addEventListener('pointerleave', this.#onLeave);
    this.addEventListener('focusin', this.#onFocusIn);
    this.addEventListener('focusout', this.#onFocusOut);
    // Moved (its region follows an open modal): carry on with the time it had left.
    if (this.hasUpdated && this.open && (this._inRegion || this._primed)) this.#resume();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    // Taken off the page while showing (not just moved): whoever waits on `closed` hears about it.
    if (this.open && this.#settle) queueMicrotask(() => { if (!this.isConnected && this.open) this.#finish('removed'); });
    this.#pause();
    clearTimeout(this.#primeTimer);
    this.removeEventListener('pointerenter', this.#onEnter);
    this.removeEventListener('pointerleave', this.#onLeave);
    this.removeEventListener('focusin', this.#onFocusIn);
    this.removeEventListener('focusout', this.#onFocusOut);
  }

  updated(changed: Map<string, unknown>) {
    if (changed.has('open') && changed.get('open') !== undefined) {
      if (this.open) this.#reason = undefined;
      // Closed by `open = false` (dismiss() has already set its reason): settle `closed` now, or for whoever asks
      // later, and let the region drop the toast as it does a dismissed one.
      else if (this.#reason === undefined) {
        this.#finish('close');
        this.dispatchEvent(new Event('cm-toast-closed', { bubbles: true }));
      }
    }
    if (changed.has('open') || changed.has('duration') || changed.has('actionLabel') || changed.has('_primed') || changed.has('_inRegion')) {
      clearTimeout(this.#timer);
      // The time on screen starts when the message is shown.
      if (this.open && (this._inRegion || this._primed)) { this.#remaining = this.effectiveDuration; this.#resume(); }
    }
  }

  /** Shows the toast again and restarts its timer. */
  show() { if (this.open) { this.#remaining = this.effectiveDuration; this.#resume(); } else this.open = true; }

  /** Closes the toast, as if the close button were pressed. Returns false if a listener kept it open. */
  dismiss(reason: ToastDismissReason = 'close'): boolean {
    const ev = new CustomEvent('cm-dismiss', { bubbles: true, composed: true, cancelable: true, detail: { reason } });
    if (!this.dispatchEvent(ev)) { if (reason === 'timeout') { this.#remaining = this.effectiveDuration; this.#resume(); } return false; }
    clearTimeout(this.#timer);
    this.open = false;
    this.#finish(reason);
    return true;
  }

  get #paused() { return this.#hovered || this.#focused; }

  #resume() {
    clearTimeout(this.#timer);
    if (!this.open || this.#paused) return;
    this.#startedAt = Date.now();
    this.#timer = setTimeout(() => this.dismiss('timeout'), this.#remaining);
  }

  #pause() {
    if (this.#timer === undefined) return;
    clearTimeout(this.#timer);
    this.#timer = undefined;
    this.#remaining = Math.max(1000, this.#remaining - (Date.now() - this.#startedAt));
  }

  #onEnter = () => { this.#hovered = true; this.#pause(); };
  #onLeave = () => { this.#hovered = false; this.#resume(); };
  #onFocusIn = () => { this.#focused = true; this.#pause(); };
  #onFocusOut = (e: FocusEvent) => {
    if (e.relatedTarget instanceof Node && this.contains(e.relatedTarget)) return;
    if (e.relatedTarget instanceof Node && this.shadowRoot?.contains(e.relatedTarget)) return;
    this.#focused = false; this.#resume();
  };

  #action() {
    const ev = new CustomEvent('cm-action', { bubbles: true, composed: true, cancelable: true });
    if (this.dispatchEvent(ev)) this.dismiss('action');
  }

  render() {
    const body = html`<div class="toast ${this.tone !== 'critical' && !this.actionLabel ? 'plain' : ''}" part="toast">
      ${this.tone === 'critical' ? html`<cm-icon class="icon" name="alert" size="20"></cm-icon>` : nothing}
      <div class="message" part="message">${this.message}<slot></slot></div>
      ${this.actionLabel ? html`<button class="action" part="action" aria-keyshortcuts=${this._inRegion ? 'F6' : nothing} @click=${this.#action}>${this.actionLabel}</button>` : nothing}
      <button class="close" part="close" aria-label=${this.t('dismiss')} @click=${() => this.dismiss('close')}>
        <svg width="16" height="16" viewBox="0 0 16 16" aria-hidden="true"><path d="m4 4 8 8M12 4l-8 8" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>
      </button>
      ${this.actionLabel && this._inRegion && this.t('shortcut') ? html`<span class="hint">${this.t('shortcut')}</span>` : nothing}
    </div>`;
    // Inside a toast region the region is the live region; alone, the toast carries its own.
    return this._inRegion ? body : html`<div role="status" aria-live="polite" aria-atomic="false">${this.open && this._primed ? body : nothing}</div>`;
  }
}
define('cm-toast', CmToast);

/** The page's connected toast regions (not the relays inside overlays), so showToast() finds the one at `root`. */
const regions = new Set<CmToastRegion>();

/**
 * The page's toast area: bottom centre, above everything, a polite live region so new toasts are announced.
 * `showToast()` creates one when needed; add it yourself only to change where toasts appear. While a modal overlay
 * (cm-modal, cm-side-panel, ...) is open its toasts show inside that overlay, so they stay usable and are announced; the
 * region itself stays where the page put it. There the toasts keep the region's place, class, inline style and layout;
 * page `cm-toast::part()` rules don't reach them, and they are not the region's children (use `toast.dismiss()`, not
 * `region.removeChild()`).
 * Keyboard: F6 (or Shift+F6) moves focus to the newest toast with an action (else the newest toast) and, pressed
 * again, back to where it was; Esc closes the focused toast. When a focused toast closes, focus goes back too.
 * @element cm-toast-region
 * @slot - `cm-toast` elements. Closed toasts are removed.
 */
export class CmToastRegion extends CmLocalizedElement {
  static properties = { max: { type: Number } };
  /** Most toasts shown at once. When a new one would exceed it, the oldest is removed. Default 3. */
  max = 3;

  static styles = [
    base,
    css`
      :host {
        position: fixed; inset-block-end: var(--cm-space-20); inset-inline: 0; z-index: 1000;
        display: flex; flex-direction: column; align-items: center; gap: var(--cm-space-8);
        padding-inline: var(--cm-space-12); pointer-events: none;
      }
    `,
  ];

  connectedCallback() {
    super.connectedCallback();
    this.setAttribute('role', 'status');
    this.setAttribute('aria-live', 'polite');
    // Read each new toast on its own, not every toast still on screen.
    this.setAttribute('aria-atomic', 'false');
    if (!this.hasAttribute('aria-label')) { this.setAttribute('aria-label', this.t('label')); this.#ownLabel = true; }
    this.addEventListener('cm-dismiss', this.#onDismiss);
    this.addEventListener('cm-toast-closed', this.#onDismiss);
    this.addEventListener('focusin', this.#onFocusIn);
    this.addEventListener('keydown', this.#onKeyDown);
    document.addEventListener('keydown', this.#onDocKeyDown);
    if (!this._owner) {
      regions.add(this);
      this.#unfollow ??= onOverlayStackChange(this.#follow);
      queueMicrotask(this.#follow);
    }
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener('cm-dismiss', this.#onDismiss);
    this.removeEventListener('cm-toast-closed', this.#onDismiss);
    this.removeEventListener('focusin', this.#onFocusIn);
    this.removeEventListener('keydown', this.#onKeyDown);
    document.removeEventListener('keydown', this.#onDocKeyDown);
    if (!this._owner) {
      regions.delete(this);
      this.#unfollow?.();
      this.#unfollow = undefined;
      // The page took its region away: its toasts go with it, wherever they are shown.
      const relay = this.#relay;
      this.#relay = null;
      this.#stopResize();
      if (relay) { relay.remove(); this.append(...relay.children); }
    }
  }

  // While a modal overlay (cm-modal, cm-side-panel, cm-bottom-sheet, ...) is open, everything outside its dialog is
  // inert: toasts there could not be clicked, focused or heard. So while one is open the region shows its toasts in a
  // relay region inside the top overlay's <dialog>, which follows overlays as they stack and close; the toasts come
  // back when none is open. The region itself never moves (review P4): the page (or React, Vue) still finds it where
  // it put it, and an overlay taken off the page while open hands the toasts back instead of taking them with it.
  /** @internal The page's region this one relays for, inside an open overlay. */
  _owner: CmToastRegion | null = null;
  #relay: CmToastRegion | null = null;
  #unfollow?: () => void;
  /** @internal Where the page put this region. */
  get _home(): Node | null { return this.parentNode; }
  /** Where this region's toasts are showing: in its relay while an overlay is open, else in itself. */
  get #shown(): CmToastRegion { return this.#relay ?? this; }

  #follow = () => {
    if (!this.isConnected) return;
    const top = topOverlayDialog(this.ownerDocument);
    // The page placed the region inside the overlay's own content: it is already usable there.
    const usable = !top || top.contains(this) || !!(top.getRootNode() as ShadowRoot).host?.contains(this);
    if (!usable) {
      let relay = this.#relay;
      if (!relay) {
        relay = document.createElement('cm-toast-region') as CmToastRegion;
        relay._owner = this;
        relay.max = this.max;
        relay.setAttribute('aria-label', this.getAttribute('aria-label') ?? this.t('label'));
        this.#relay = relay;
      }
      if (relay.parentNode !== top) CmToastRegion.#moveInto(top!, relay);
      this.#place(relay);
      CmToastRegion.#moveToasts(this, relay);
      if (!this.#onResize) { this.#onResize = () => { if (this.#relay?.isConnected) this.#place(this.#relay); }; window.addEventListener('resize', this.#onResize); }
    } else if (this.#relay) {
      const relay = this.#relay;
      this.#relay = null;
      this.#stopResize();
      CmToastRegion.#moveToasts(relay, this);
      relay.remove();
    }
  };

  #onResize: (() => void) | null = null;
  #stopResize() { if (this.#onResize) window.removeEventListener('resize', this.#onResize); this.#onResize = null; }

  /**
   * Puts the relay where the page put this region (review P45): its class and inline style are copied, and, since page
   * CSS does not reach into the overlay's shadow root, so are its computed placement and layout. The overlay's dialog
   * may be the containing block, so the insets are measured against it. Page `cm-toast::part()` rules still do not
   * reach the relay: see the toast docs.
   */
  #place(relay: CmToastRegion) {
    const cls = this.getAttribute('class');
    if (cls) relay.setAttribute('class', cls); else relay.removeAttribute('class');
    const own = this.getAttribute('style');
    if (own) relay.setAttribute('style', own); else relay.removeAttribute('style');
    const cs = getComputedStyle(this);
    for (const p of ['align-items', 'justify-content', 'flex-direction', 'gap', 'padding-top', 'padding-right', 'padding-bottom',
      'padding-left', 'max-width', 'z-index']) relay.style.setProperty(p, cs.getPropertyValue(p));
    if (cs.position !== 'fixed') return;
    // Which edges the page anchored it by: grow it for a moment (no paint happens in between) and see which edges stay.
    const r0 = this.getBoundingClientRect();
    const prev = this.getAttribute('style');
    this.style.setProperty('min-height', `${r0.height + 64}px`, 'important');
    this.style.setProperty('min-width', `${r0.width + 64}px`, 'important');
    const r1 = this.getBoundingClientRect();
    // Whether its width comes from its toasts (a corner region, `inset-inline: auto 16px`): then the relay must size to
    // its own toasts too, not keep the width measured now, which add() never re-measures (review P62).
    if (prev === null) this.removeAttribute('style'); else this.setAttribute('style', prev);
    this.style.setProperty('width', 'fit-content', 'important');
    const fits = Math.abs(this.getBoundingClientRect().width - r0.width) < 0.5;
    if (prev === null) this.removeAttribute('style'); else this.setAttribute('style', prev);
    // Where the relay's containing block is (the overlay's dialog may be one): measured with zero insets.
    const probe = (v: 'top' | 'bottom', h: 'left' | 'right') => {
      relay.style.top = relay.style.bottom = relay.style.left = relay.style.right = 'auto';
      relay.style.setProperty(v, '0px'); relay.style.setProperty(h, '0px');
      return relay.getBoundingClientRect();
    };
    const tl = probe('top', 'left'), br = probe('bottom', 'right');
    const top = r1.top === r0.top, bottom = r1.bottom === r0.bottom || !top;
    const left = r1.left === r0.left, right = r1.right === r0.right || !left;
    relay.style.top = top ? `${r0.top - tl.top}px` : 'auto';
    relay.style.bottom = bottom ? `${br.bottom - r0.bottom}px` : 'auto';
    relay.style.left = left ? `${r0.left - tl.left}px` : 'auto';
    relay.style.right = right && !left ? `${br.right - r0.right}px` : 'auto';
    // A stretched or set-width region: the same width. One that fits its toasts: whatever the page set inline (or auto).
    relay.style.width = fits ? this.style.width : `${r0.width}px`;
    relay.style.boxSizing = 'border-box';
  }

  /** Moves `el` into `parent`, keeping focus where it was inside it. */
  static #moveInto(parent: Node, el: Element) {
    const focused = el.isConnected && el.matches(':focus-within') ? deepActive() : null;
    parent.appendChild(el);
    focused?.focus();
  }

  /** Moves every toast from one region to another, in order, keeping focus on the one that had it. */
  static #moveToasts(from: CmToastRegion, to: CmToastRegion) {
    const toasts = [...from.querySelectorAll<CmToast>(':scope > cm-toast')];
    if (!toasts.length) return;
    const focused = from.isConnected && from.matches(':focus-within') ? deepActive() : null;
    to.append(...toasts);
    if (focused?.isConnected) focused.focus();
    to.#returnTo ??= from.#returnTo;
  }

  /** Where focus was before it moved into a toast, to go back to. */
  #returnTo: HTMLElement | null = null;
  /** The region names itself (unless the page set `aria-label`): keep that name in the current language. */
  #ownLabel = false;
  updated() { if (this.#ownLabel) this.setAttribute('aria-label', this.t('label')); }

  #onDismiss = (e: Event) => {
    const t = e.target as CmToast;
    // Remove after the toast has handled the event (and only if nobody cancelled it).
    queueMicrotask(() => {
      if (t.localName !== 'cm-toast' || t.open) return;
      const hadFocus = t.matches(':focus-within');
      t.remove();
      if (hadFocus) this.#giveFocusBack();
    });
  };

  #onFocusIn = (e: FocusEvent) => {
    const from = e.relatedTarget as HTMLElement | null;
    if (from && !within(this, from)) this.#returnTo = from;
  };

  #onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || e.defaultPrevented) return;
    const t = e.composedPath().find((n) => (n as Element).localName === 'cm-toast') as CmToast | undefined;
    if (t && t.parentElement === this) { e.preventDefault(); t.dismiss('close'); }
  };

  #onDocKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'F6' || e.altKey || e.ctrlKey || e.metaKey || e.defaultPrevented || this.#relay) return;
    const moved = this.matches(':focus-within') ? this.#giveFocusBack() : this.focusToast();
    if (moved) e.preventDefault();
  };

  /** Focus where it was before it moved into a toast. */
  #giveFocusBack(): boolean {
    const to = this.#returnTo;
    this.#returnTo = null;
    if (!to?.isConnected) return false;
    to.focus();
    // A component host that doesn't pass focus on: focus the first focusable thing inside it.
    if (!within(to, deepActive())) to.shadowRoot?.querySelector<HTMLElement>('button, a[href], input, select, textarea, [tabindex]')?.focus();
    return true;
  }

  /**
   * Moves focus to the newest open toast with an action (else the newest toast): its action, or its Dismiss button.
   * F6 does this; call it to offer another shortcut. Returns false when there is no toast to focus.
   */
  focusToast(): boolean {
    if (this.#relay) return this.#relay.focusToast();
    const open = [...this.querySelectorAll<CmToast>(':scope > cm-toast[open]')].reverse();
    const t = open.find((x) => x.actionLabel) ?? open[0];
    const target = t?.shadowRoot?.querySelector<HTMLElement>('.action') ?? t?.shadowRoot?.querySelector<HTMLElement>('.close');
    if (!target) return false;
    const from = deepActive();
    if (from && !within(this, from)) this.#returnTo = from;
    target.focus();
    return true;
  }

  /** Adds a toast, removing the oldest ones above `max`. */
  add(toast: CmToast) {
    // The overlay the relay sits in was taken out of the page without leaving the stack (a re-render that drops its
    // <dialog>): follow again first, or the toast would go into a detached region (review P43).
    if (this.#relay && !this.#relay.isConnected) this.#follow();
    const at = this.#shown;
    if (at !== this) at.max = this.max;
    at.append(toast);
    const all = [...at.querySelectorAll(':scope > cm-toast')];
    const gone = all.slice(0, Math.max(0, all.length - Math.max(1, this.max)));
    const hadFocus = gone.some((t) => t.matches(':focus-within'));
    gone.forEach((t) => t.remove());
    if (hadFocus) at.#giveFocusBack();
    return toast;
  }

  render() { return html`<slot></slot>`; }
}
define('cm-toast-region', CmToastRegion);

export interface ShowToastOptions {
  tone?: ToastTone;
  /** ms, 2000–10000. */
  duration?: number;
  /** One action: its label and what it does. */
  action?: { label: string; onAction: () => void };
  /** Where to put the toast region. Default `document.body`. */
  root?: HTMLElement;
}

/**
 * Shows a toast in the page's toast region (created on first use) and returns it. The message is text, never HTML.
 * The returned toast is the handle: `toast.dismiss()` closes it, and `await toast.closed` gives how it closed
 * (`action`, `timeout`, `close` or `removed`).
 * @example showToast('Product saved'); showToast('Order archived', { action: { label: 'Undo', onAction: undo } });
 */
export function showToast(message: string, options: ShowToastOptions = {}): CmToast {
  const root = options.root ?? document.body;
  let region = [...regions].find((r) => r.parentNode === root) ?? root.querySelector<CmToastRegion>(':scope > cm-toast-region');
  const fresh = !region;
  if (!region) { region = document.createElement('cm-toast-region') as CmToastRegion; root.append(region); }
  const toast = document.createElement('cm-toast') as CmToast;
  toast.message = String(message);
  if (options.tone) toast.tone = options.tone;
  if (options.duration !== undefined) toast.duration = options.duration;
  if (options.action) {
    toast.actionLabel = options.action.label;
    const run = options.action.onAction;
    toast.addEventListener('cm-action', () => run());
  }
  // A live region added in the same moment as its text is not announced: give a new region time to register.
  // Later calls in that moment queue behind it, so toasts always appear in the order they were shown.
  const queue = waiting.get(region);
  if (queue) { queue.push(toast); return toast; }
  if (fresh) {
    const r = region, q = [toast];
    waiting.set(r, q);
    setTimeout(() => { waiting.delete(r); q.forEach((t) => r.add(t)); }, LIVE_REGION_DELAY);
    return toast;
  }
  return region.add(toast);
}

/** Toasts waiting for a just-created region to register as a live region, in call order. */
const waiting = new WeakMap<CmToastRegion, CmToast[]>();

export interface UndoableOptions extends Omit<ShowToastOptions, 'action'> {
  /** What just happened, in the past tense: "Lead archived". */
  message: string;
  /** Label of the action. Default: the built-in string `toast.undo` ("Undo"). */
  undoLabel?: string;
}

/**
 * Undo instead of confirm: runs `doIt` at once, then shows `message` in a toast with Undo, and runs `undoIt` if Undo
 * is pressed. Resolves with how the toast closed once that is known (`action` only after `undoIt` has finished), so
 * a caller can, say, really delete a record only on `timeout`. If `doIt` throws, no toast is shown and the promise rejects.
 * @example await undoable(() => api.archive(lead), () => api.unarchive(lead), { message: 'Lead archived' });
 */
export async function undoable(doIt: () => unknown, undoIt: () => unknown, options: UndoableOptions): Promise<ToastCloseReason> {
  await doIt();
  const { message, undoLabel, ...rest } = options;
  const label = undoLabel ?? translate('toast', 'undo', undefined, rest.root ?? document.body);
  const reason = await showToast(message, { ...rest, action: { label, onAction: () => {} } }).closed;
  if (reason === 'action') await undoIt();
  return reason;
}

// On-demand components (cm-line-items) reach undoable() through the registered cm-toast class instead of importing
// this file, which would move the toast code out of the hosted loader's first file into a shared chunk.
(CmToast as unknown as { undoable: typeof undoable }).undoable = undoable;

declare global { interface HTMLElementTagNameMap { 'cm-toast': CmToast; 'cm-toast-region': CmToastRegion } }
