/**
 * @internal The open modal overlays (cm-modal, cm-side-panel, cm-bottom-sheet, ...), in the order they opened.
 *
 * Their `<dialog>` lives in a shadow root, so `document.querySelectorAll('dialog[open]')` cannot find it, and document
 * order says nothing about which one is on top. While one is open everything outside it is inert, so whatever must
 * stay usable or audible (announce()'s live region, the toast region) has to be placed inside the top one.
 * No imports, so the a11y helpers can use it without pulling in the overlay components.
 */
const stack: HTMLDialogElement[] = [];
const listeners = new Set<() => void>();

// A snapshot, so a listener may unsubscribe (or subscribe) while they run.
const changed = () => { for (const fn of Array.from(listeners)) fn(); };

/** Records `dialog` as the newest open modal. */
export function pushOverlay(dialog: HTMLDialogElement) {
  const i = stack.indexOf(dialog);
  if (i >= 0) stack.splice(i, 1);
  stack.push(dialog);
  changed();
}

/** Forgets `dialog` (closed or taken off the page). */
export function popOverlay(dialog: HTMLDialogElement) {
  const i = stack.indexOf(dialog);
  if (i < 0) return;
  stack.splice(i, 1);
  changed();
}

/** The `<dialog>` of the newest overlay that is still open and modal in `doc`, or null. */
export function topOverlayDialog(doc: Document = document): HTMLDialogElement | null {
  for (let i = stack.length - 1; i >= 0; i--) {
    const d = stack[i];
    if (d.ownerDocument !== doc || !d.isConnected || !d.open) continue;
    try { if (!d.matches(':modal')) continue; } catch { /* :modal unsupported: trust `open` */ }
    return d;
  }
  return null;
}

/** Calls `fn` whenever an overlay opens or closes. Returns the unsubscribe function. */
export function onOverlayStackChange(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}
