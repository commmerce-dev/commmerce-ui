/**
 * Where focus goes when a component hides itself while it holds focus (a dismissed banner, offer bar or setup
 * guide): the nearest focusable thing after it in the page, else the nearest before it, so keyboard and screen
 * reader users stay where they were instead of being dropped to <body>. Internal; not exported from the package.
 */
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

const visible = (el: Element) => (typeof el.checkVisibility === 'function' ? el.checkVisibility() : true) && !el.closest('[inert]');

/** The control in `el` that would take focus: `el` itself, or a component's first focusable control. */
function focusTarget(el: Element): HTMLElement | null {
  const target = el.matches(FOCUSABLE) ? el : el.shadowRoot?.querySelector(FOCUSABLE);
  return target instanceof HTMLElement && visible(target) && visible(el) ? target : null;
}

/** Whether any of `el` is inside the window. */
function onScreen(el: Element) {
  const r = el.getBoundingClientRect();
  return r.bottom > 0 && r.right > 0 && r.top < innerHeight && r.left < innerWidth && (r.width > 0 || r.height > 0);
}

/** Focuses `target` without scrolling. True when it took focus. */
function tryFocus(target: HTMLElement): boolean {
  target.focus({ preventScroll: true });
  return target.matches(':focus');
}

/**
 * Whether the focus inside `host` (crossing shadow roots) is keyboard focus (:focus-visible). A mouse click or a touch
 * tap on a close button focuses it without :focus-visible: then focus is not moved, so the page doesn't scroll to a far
 * link and a phone doesn't raise its keyboard for the next text field (review P8).
 */
export function keyboardFocusWithin(host: HTMLElement): boolean {
  if (!host.matches(':focus-within')) return false;
  let a: Element | null = document.activeElement;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
  try { return !!a?.matches(':focus-visible'); } catch { return true; }
}

/**
 * Moves focus to the nearest focusable element after `host` (else before it) in the same document or shadow root,
 * preferring one that is on screen. Called for keyboard dismissal only (see keyboardFocusWithin).
 */
export function focusAfter(host: HTMLElement): boolean {
  const root = host.getRootNode() as Document | ShadowRoot;
  const all = [...root.querySelectorAll('*')].filter((el) => el !== host && !host.contains(el));
  const after = all.filter((el) => host.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
  const before = all.filter((el) => host.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING).reverse();
  const targets = [...after, ...before].map(focusTarget).filter((t): t is HTMLElement => !!t);
  // The nearest one on screen first, so the focus ring stays in view without scrolling (review P52). With none on
  // screen, the nearest one, scrolled just into view: focus off screen would leave a keyboard user lost.
  for (const t of targets) if (onScreen(t) && tryFocus(t)) return true;
  for (const t of targets) {
    if (tryFocus(t)) { if (!onScreen(t)) t.scrollIntoView({ block: 'nearest', inline: 'nearest' }); return true; }
  }
  return false;
}
