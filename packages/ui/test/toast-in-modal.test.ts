// Review batch 1 (R2): toasts shown while a modal overlay is open. Everything outside an open modal <dialog> is inert,
// so a toast region left under <body> could not be clicked, focused or announced. The region now moves into the top
// overlay's dialog while one is open, and goes back where the page put it afterwards.
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import '../src/index.js';
import { showToast, type CmToast, type CmToastRegion } from '../src/index.js';

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const deepActive = () => {
  let a = document.activeElement as Element | null;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
  return a;
};
const dialogOf = (m: Element) => m.shadowRoot!.querySelector('dialog')!;
const regionIn = (root: ParentNode) => root.querySelector('cm-toast-region') as CmToastRegion | null;
const openModal = async (m: any) => { m.open = true; await m.updateComplete; await tick(); };
const closeModal = async (m: any) => { m.open = false; await m.updateComplete; await tick(); };
/** showToast() waits for a new live region to register before adding the toast; wait for it. */
const shown = async (t: CmToast) => { for (let i = 0; i < 50 && !t.isConnected; i++) await tick(20); await t.updateComplete; return t; };

beforeEach(() => {
  // A real pointer resting where a toast appears would pause its timer (see toast-undo.test.ts).
  document.body.innerHTML = '<style>cm-toast { pointer-events: none; }</style>';
});
afterEach(() => { document.body.innerHTML = ''; });

describe('toasts while a modal overlay is open (R2)', () => {
  it('a toast shown from inside an open cm-modal is in the modal, focusable and its action works', async () => {
    document.body.insertAdjacentHTML('beforeend', '<cm-modal heading="Edit product"><input id="name" aria-label="Name"></cm-modal>');
    const m = document.querySelector('cm-modal')!;
    await openModal(m);
    let undone = 0;
    const t = await shown(showToast("Couldn't save", { tone: 'critical', action: { label: 'Retry', onAction: () => undone++ } }));
    const region = t.parentElement as CmToastRegion;
    expect(region.localName).toBe('cm-toast-region');
    expect(dialogOf(m).contains(region)).toBe(true);
    // An inert button can't take focus: this is what failed before.
    const action = t.shadowRoot!.querySelector('.action') as HTMLButtonElement;
    action.focus();
    expect(deepActive()).toBe(action);
    action.click();
    expect(undone).toBe(1);
    expect(m.open).toBe(true);
  });

  it('F6 reaches the toast inside the modal, and Esc there closes the toast, not the modal', async () => {
    document.body.insertAdjacentHTML('beforeend', '<cm-modal heading="Edit"><input id="name" aria-label="Name"></cm-modal>');
    const m = document.querySelector('cm-modal')!;
    await openModal(m);
    const t = await shown(showToast('Saved', { action: { label: 'Undo', onAction: () => {} } }));
    (document.getElementById('name') as HTMLInputElement).focus();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'F6', bubbles: true, cancelable: true }));
    const action = t.shadowRoot!.querySelector('.action')!;
    expect(deepActive()).toBe(action);
    action.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true }));
    await tick();
    expect(t.open).toBe(false);
    expect(m.open).toBe(true);
  });

  it('reuses the one region while it is borrowed, and returns it (with its open toasts) when the modal closes', async () => {
    document.body.insertAdjacentHTML('beforeend', '<cm-modal heading="Edit"></cm-modal>');
    const m = document.querySelector('cm-modal')!;
    await openModal(m);
    const a = await shown(showToast('First'));
    const b = await shown(showToast('Second'));
    expect(a.parentElement).toBe(b.parentElement);
    expect(document.querySelectorAll('cm-toast-region').length + dialogOf(m).querySelectorAll('cm-toast-region').length).toBe(1);
    await closeModal(m);
    const region = regionIn(document.body)!;
    expect(region).not.toBeNull();
    expect(region.parentElement).toBe(document.body);
    expect(a.isConnected && a.open && b.open).toBe(true);
    // A third toast after the modal closed goes to the same region at its home.
    const c = await shown(showToast('Third'));
    expect(c.parentElement).toBe(region);
  });

  it('a region the page placed follows stacked overlays and goes back to the same spot', async () => {
    document.body.insertAdjacentHTML('beforeend', '<main><cm-toast-region id="r"></cm-toast-region><p id="after">x</p></main><cm-modal id="a" heading="A"></cm-modal><cm-side-panel id="b" heading="B"></cm-side-panel>');
    const region = document.getElementById('r') as CmToastRegion;
    const a = document.getElementById('a')!, b = document.getElementById('b')!;
    await region.updateComplete;
    await openModal(a);
    expect(dialogOf(a).contains(region)).toBe(true);
    await openModal(b);
    expect(dialogOf(b).contains(region)).toBe(true);
    await closeModal(b);
    expect(dialogOf(a).contains(region)).toBe(true);
    await closeModal(a);
    expect(region.parentElement!.localName).toBe('main');
    expect(region.nextElementSibling!.id).toBe('after');
  });

  it('a toast moved with its region keeps counting down and still times out', async () => {
    document.body.insertAdjacentHTML('beforeend', '<cm-modal heading="Edit"></cm-modal>');
    const m = document.querySelector('cm-modal')!;
    await openModal(m);
    const t = await shown(showToast('Saved', { duration: 2000 }));
    const closed = t.closed;
    await closeModal(m);
    const reason = await Promise.race([closed, tick(4000).then(() => 'stuck')]);
    expect(reason).toBe('timeout');
  });

  it('leaves alone a region the page put inside the modal content', async () => {
    document.body.insertAdjacentHTML('beforeend', '<cm-modal heading="Edit"><cm-toast-region id="own"></cm-toast-region></cm-modal>');
    const m = document.querySelector('cm-modal')!;
    const region = document.getElementById('own')!;
    await openModal(m);
    expect(region.parentElement).toBe(m);
  });
});
