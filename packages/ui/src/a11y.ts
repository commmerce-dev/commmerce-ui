/**
 * Accessibility helpers for parts an app builds itself, the same ones Commmerce UI's components use: speak a message
 * to screen readers, keep focus inside an open panel, and move through a list with the arrow keys and typed letters.
 * Prefer a component when one exists (cm-modal and cm-side-panel already trap focus; cm-select, cm-action-menu and
 * cm-option-group already move with the keyboard). Docs: Foundations > Accessibility, "Helpers for your own parts".
 */
import { Announcer } from './move-model.js';
import { topOverlayDialog } from './overlay-stack.js';

// ---------- announce ----------

const announcers = new WeakMap<Document, { polite: Announcer; assertive: Announcer }>();

const isModal = (d: Element) => { try { return d.matches(':modal'); } catch { return false; } };

/**
 * The open modal dialog on top, if any: a live region outside it is inert, so screen readers would not hear it.
 * Commmerce UI overlays (cm-modal, cm-side-panel, ...) keep their <dialog> in a shadow root, where a document query
 * cannot see it, so they are taken from the overlay stack, newest first. A page's own light-DOM <dialog> wins only
 * when there is no overlay or it sits inside the top overlay (it was opened from it); otherwise the overlay was
 * opened later and is on top. Among light-DOM dialogs alone, the last in document order is used.
 */
function topModal(doc: Document): HTMLElement | null {
  const overlay = topOverlayDialog(doc);
  const host = overlay ? (overlay.getRootNode() as ShadowRoot).host : null;
  const light = [...doc.querySelectorAll<HTMLDialogElement>('dialog[open]')].filter(isModal)
    .filter((d) => !host || host.contains(d));
  return light.at(-1) ?? overlay ?? null;
}

/**
 * Speaks `text` to screen readers without moving focus: "Saved", "3 results", "Moved to position 2". `polite` (the
 * default) waits until the reader is quiet; use `assertive` only for the answer to a key just pressed or an error that
 * stops the task. The same text twice in a row is spoken twice. While a modal dialog is open, the message is spoken
 * from inside it (a live region behind a modal is inert). Text only: it is never read as HTML.
 */
export function announce(text: string, { politeness = 'polite', document: doc = document }: { politeness?: 'polite' | 'assertive'; document?: Document } = {}) {
  let pair = announcers.get(doc);
  if (!pair) {
    pair = { polite: new Announcer(doc, 'polite'), assertive: new Announcer(doc, 'assertive') };
    announcers.set(doc, pair);
  }
  const a = politeness === 'assertive' ? pair.assertive : pair.polite;
  const host = topModal(doc) ?? doc.body;
  if (a.element.parentNode !== host) host.append(a.element);
  a.announce(String(text ?? ''));
}

// ---------- trapFocus ----------

const FOCUSABLE = 'a[href], area[href], button, input, select, textarea, iframe, summary, [tabindex], [contenteditable]:not([contenteditable="false"])';

const visible = (el: HTMLElement) => (typeof el.checkVisibility === 'function'
  ? el.checkVisibility({ visibilityProperty: true } as CheckVisibilityOptions)
  : el.getClientRects().length > 0);

/**
 * The first element in `root` that Tab would reach, in document order, or null. Looks inside open shadow roots, so
 * for a `cm-button` it returns the native button inside it (a host that delegates focus is returned itself).
 */
export function firstFocusable(root: Element | ShadowRoot): HTMLElement | null {
  for (const el of root.querySelectorAll<HTMLElement>('*')) {
    if (el.closest('[inert]')) continue;
    if (el.shadowRoot) {
      if (el.shadowRoot.delegatesFocus) { if (visible(el) && !el.matches(':disabled')) return el; continue; }
      const inner = firstFocusable(el.shadowRoot);
      if (inner) return inner;
      continue;
    }
    if (el.matches(FOCUSABLE) && !el.matches(':disabled') && el.getAttribute('tabindex') !== '-1' && visible(el)) return el;
  }
  return null;
}

/**
 * Keeps keyboard and screen-reader focus inside `container` (a panel, popover or wizard step the app draws itself)
 * until `release()` is called: everything else on the page becomes `inert`, the way a native modal `<dialog>` works.
 * Focus moves to the child with `autofocus`, else `initialFocus`, else the first focusable child, else the container
 * (give it `tabindex="-1"`). `release()` restores the page and returns focus where it was. Escape is left to you.
 * Prefer `<dialog>` with `showModal()`, `cm-modal` or `cm-side-panel` when they fit; they do this already.
 */
export function trapFocus(container: HTMLElement, { initialFocus, returnFocus = true }: { initialFocus?: HTMLElement | null; returnFocus?: boolean } = {}): { release: () => void } {
  const doc = container.ownerDocument;
  // The focused element itself, inside shadow roots: for a cm-button opener that is its inner <button>. The host
  // (document.activeElement) is not focusable, so focusing it again on release would drop focus to <body>.
  let before = doc.activeElement as HTMLElement | null;
  while (before?.shadowRoot?.activeElement) before = before.shadowRoot.activeElement as HTMLElement;
  const made: Element[] = [];
  // Walk up to <body>, crossing shadow roots, and make every sibling on the way inert (unless it already was).
  let node: Element | null = container;
  while (node && node !== doc.body && node !== doc.documentElement) {
    const parent: Element | null = node.parentElement ?? ((node.getRootNode() as ShadowRoot).host ?? null);
    const siblings = node.parentElement ? [...node.parentElement.children] : [...(node.parentNode as ParentNode)?.children ?? []];
    for (const s of siblings) {
      if (s === node || s.hasAttribute('inert') || /^(SCRIPT|STYLE|TEMPLATE|LINK|META)$/.test(s.tagName)) continue;
      if (s.classList.contains('cm-announcer')) continue; // keep announcements audible
      s.setAttribute('inert', '');
      made.push(s);
    }
    node = parent;
  }
  const target = container.querySelector<HTMLElement>('[autofocus]') ?? initialFocus ?? firstFocusable(container) ?? container;
  target.focus({ preventScroll: false });
  let released = false;
  return {
    release() {
      if (released) return;
      released = true;
      for (const s of made) s.removeAttribute('inert');
      if (returnFocus && before?.isConnected && typeof before.focus === 'function') before.focus();
    },
  };
}

// ---------- typeahead and rovingFocus ----------

/**
 * The index to move to after typing `typed` in a list of `labels`, starting from `current` (-1 for none), or -1. A
 * repeated letter ("aaa") cycles through the items that start with it; a longer string matches from the current item.
 * Items whose `disabled[i]` is true are skipped. The same rule as cm-select and cm-action-menu.
 */
export function typeaheadMatch(labels: readonly string[], typed: string, current: number, disabled: readonly boolean[] = []): number {
  if (!typed || !labels.length) return -1;
  const same = [...typed].every((c) => c === typed[0]);
  const q = (same ? typed[0] : typed).toLowerCase();
  const start = current < 0 ? 0 : current;
  const from = same || typed.length === 1 ? (current < 0 ? 0 : start + 1) : start;
  for (let k = 0; k < labels.length; k++) {
    const i = (from + k) % labels.length;
    if (!disabled[i] && labels[i].trim().toLowerCase().startsWith(q)) return i;
  }
  return -1;
}

/** Collects typed letters into a search string; letters more than `delay` ms apart start a new one. */
export class TypeaheadBuffer {
  #typed = '';
  #at = 0;
  constructor(readonly delay = 500) {}
  /** Adds a typed character and returns the whole string typed so far. */
  add(ch: string, now = Date.now()): string {
    this.#typed = now - this.#at > this.delay ? ch : this.#typed + ch;
    this.#at = now;
    return this.#typed;
  }
  /** The string being typed, or '' when the last letter is older than `delay` (so Space can join a word: "New York"). */
  typing(now = Date.now()): string { return now - this.#at > this.delay ? '' : this.#typed; }
  reset() { this.#typed = ''; this.#at = 0; }
}

export interface RovingFocusOptions {
  /** The items, in order. Default: the container's children with `role` option, menuitem, menuitemradio, menuitemcheckbox, tab, radio, treeitem or gridcell, else all its element children. */
  items?: () => HTMLElement[];
  /** Which arrows move: `vertical` (Up/Down, the default), `horizontal` (Left/Right, flipped in right-to-left) or `both`. */
  orientation?: 'vertical' | 'horizontal' | 'both';
  /** From the last item, the next arrow goes to the first (and back). Default true. */
  loop?: boolean;
  /** Typing letters jumps to the next item that starts with them. Default true. */
  typeahead?: boolean;
  /** The text an item is matched by. Default: `aria-label`, else its text. */
  label?: (item: HTMLElement) => string;
  /** Called after focus moves to an item (by key or by `focus()`). */
  onMove?: (item: HTMLElement, index: number) => void;
}

const ROLES = '[role="option"], [role="menuitem"], [role="menuitemradio"], [role="menuitemcheckbox"], [role="tab"], [role="radio"], [role="treeitem"], [role="gridcell"]';
const isDisabled = (el: HTMLElement) => el.matches(':disabled') || el.getAttribute('aria-disabled') === 'true' || el.hidden;

/**
 * One Tab stop for a group (a toolbar, a list of choices, a row of tabs, a custom menu): only the current item has
 * `tabindex="0"`, the rest `-1`, and the arrow keys, Home and End move between them, skipping disabled ones; typed
 * letters jump to an item. The container keeps its own role and ARIA (listbox, menu, tablist, toolbar, radiogroup).
 * `destroy()` removes the key handling and leaves the tabindex values as they are.
 */
export function rovingFocus(container: HTMLElement, options: RovingFocusOptions = {}) {
  const { orientation = 'vertical', loop = true, typeahead = true } = options;
  const items = () => (options.items?.() ?? (() => {
    const byRole = [...container.querySelectorAll<HTMLElement>(ROLES)];
    return byRole.length ? byRole : [...container.children] as HTMLElement[];
  })()).filter((el) => el.isConnected);
  const label = options.label ?? ((el: HTMLElement) => el.getAttribute('aria-label') ?? el.textContent ?? '');
  const buffer = new TypeaheadBuffer();
  let current = -1;

  const sync = (list = items()) => {
    if (current >= list.length || (current >= 0 && isDisabled(list[current]))) current = -1;
    if (current < 0) current = Math.max(0, list.findIndex((el) => el.tabIndex === 0 && !isDisabled(el)));
    if (isDisabled(list[current] ?? container)) current = list.findIndex((el) => !isDisabled(el));
    list.forEach((el, i) => { el.tabIndex = i === current ? 0 : -1; });
  };
  const focus = (index: number) => {
    const list = items();
    if (!list[index] || isDisabled(list[index])) return;
    current = index;
    sync(list);
    list[index].focus();
    options.onMove?.(list[index], index);
  };
  const step = (list: HTMLElement[], from: number, dir: 1 | -1) => {
    for (let k = 1; k <= list.length; k++) {
      let i = from + dir * k;
      if (!loop && (i < 0 || i >= list.length)) return -1;
      i = (i + list.length) % list.length;
      if (!isDisabled(list[i])) return i;
    }
    return -1;
  };

  const onKeyDown = (e: KeyboardEvent) => {
    if (e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey) return;
    const list = items();
    const at = list.findIndex((el) => el === e.target || el.contains(e.target as Node));
    if (at < 0) return;
    const rtl = getComputedStyle(container).direction === 'rtl';
    const v = orientation !== 'horizontal', h = orientation !== 'vertical';
    const key = e.key;
    let next = -1;
    if ((v && key === 'ArrowDown') || (h && key === (rtl ? 'ArrowLeft' : 'ArrowRight'))) next = step(list, at, 1);
    else if ((v && key === 'ArrowUp') || (h && key === (rtl ? 'ArrowRight' : 'ArrowLeft'))) next = step(list, at, -1);
    else if (key === 'Home') next = step(list, -1, 1);
    else if (key === 'End') next = step(list, list.length, -1);
    else if (typeahead && key.length === 1 && (key !== ' ' || buffer.typing()) && !e.isComposing) {
      next = typeaheadMatch(list.map(label), buffer.add(key), at, list.map(isDisabled));
      if (next < 0) return;
    } else return;
    e.preventDefault();
    if (next >= 0) focus(next);
  };
  // A click or programmatic focus on an item makes it the Tab stop.
  const onFocusIn = (e: FocusEvent) => {
    const list = items();
    const at = list.findIndex((el) => el === e.target || el.contains(e.target as Node));
    if (at >= 0 && at !== current && !isDisabled(list[at])) { current = at; sync(list); }
  };
  container.addEventListener('keydown', onKeyDown);
  container.addEventListener('focusin', onFocusIn);
  sync();
  return {
    /** Moves focus to the item at `index` (ignored if it is disabled or missing). */
    focus,
    /** The index of the current item (the Tab stop). */
    get index() { return current; },
    /** Call after adding, removing or disabling items, so exactly one item stays reachable by Tab. */
    refresh: () => sync(),
    destroy() {
      container.removeEventListener('keydown', onKeyDown);
      container.removeEventListener('focusin', onFocusIn);
    },
  };
}
