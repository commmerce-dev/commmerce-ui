/**
 * Where focus goes when a component hides itself while it holds focus (a dismissed banner, offer bar or setup
 * guide): the nearest focusable thing after it in the page, else the nearest before it, so keyboard and screen
 * reader users stay where they were instead of being dropped to <body>. Internal; not exported from the package.
 */
const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]):not([type="hidden"]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"]), [contenteditable="true"]';

const visible = (el: Element) => (typeof el.checkVisibility === 'function' ? el.checkVisibility() : true) && !el.closest('[inert]');

/** Focuses `el`, or for a component the first focusable control in its shadow root. True when it took focus. */
function tryFocus(el: Element): boolean {
  const target = el.matches(FOCUSABLE) ? el : el.shadowRoot?.querySelector(FOCUSABLE);
  if (!(target instanceof HTMLElement) || !visible(target) || !visible(el)) return false;
  target.focus();
  return target.matches(':focus');
}

/** Moves focus to the nearest focusable element after `host` (else before it) in the same document or shadow root. */
export function focusAfter(host: HTMLElement): boolean {
  const root = host.getRootNode() as Document | ShadowRoot;
  const all = [...root.querySelectorAll('*')].filter((el) => el !== host && !host.contains(el));
  const after = all.filter((el) => host.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_FOLLOWING);
  const before = all.filter((el) => host.compareDocumentPosition(el) & Node.DOCUMENT_POSITION_PRECEDING).reverse();
  for (const el of [...after, ...before]) if (tryFocus(el)) return true;
  return false;
}
