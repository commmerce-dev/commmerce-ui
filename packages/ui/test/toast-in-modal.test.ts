// Review batch 1 (R2): toasts shown while a modal overlay is open. Everything outside an open modal <dialog> is inert,
// so a toast region left under <body> could not be clicked, focused or announced. While one is open the toasts show in
// a relay region inside the top overlay's dialog, and come back to the page's region afterwards. The page's region
// itself never moves (P4).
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

  it('uses one relay while the modal is open, and gives the open toasts back to the page region when it closes', async () => {
    document.body.insertAdjacentHTML('beforeend', '<cm-modal heading="Edit"></cm-modal>');
    const m = document.querySelector('cm-modal')!;
    await openModal(m);
    const a = await shown(showToast('First'));
    const b = await shown(showToast('Second'));
    expect(a.parentElement).toBe(b.parentElement);
    expect(dialogOf(m).querySelectorAll('cm-toast-region').length).toBe(1);
    expect(document.querySelectorAll('body > cm-toast-region').length).toBe(1);
    await closeModal(m);
    const region = regionIn(document.body)!;
    expect(region.parentElement).toBe(document.body);
    expect(a.parentElement).toBe(region);
    expect(a.isConnected && a.open && b.open).toBe(true);
    expect(dialogOf(m).querySelector('cm-toast-region')).toBeNull();
    // A third toast after the modal closed goes to the same region.
    const c = await shown(showToast('Third'));
    expect(c.parentElement).toBe(region);
  });

  it('toasts follow stacked overlays, and a region the page placed never leaves its spot', async () => {
    document.body.insertAdjacentHTML('beforeend', '<main><cm-toast-region id="r"></cm-toast-region><p id="after">x</p></main><cm-modal id="a" heading="A"></cm-modal><cm-side-panel id="b" heading="B"></cm-side-panel>');
    const region = document.getElementById('r') as CmToastRegion;
    const a = document.getElementById('a')!, b = document.getElementById('b')!;
    await region.updateComplete;
    const here = () => { expect(region.parentElement!.localName).toBe('main'); expect(region.nextElementSibling!.id).toBe('after'); };
    await openModal(a);
    const t = await shown(showToast('Saved', { root: document.querySelector('main')! }));
    expect(t.parentElement).not.toBe(region);
    expect(dialogOf(a).contains(t)).toBe(true);
    here();
    await openModal(b);
    expect(dialogOf(b).contains(t)).toBe(true);
    here();
    await closeModal(b);
    expect(dialogOf(a).contains(t)).toBe(true);
    await closeModal(a);
    expect(t.parentElement).toBe(region);
    here();
  });

  it('a toast moved with its region keeps counting down and still times out', async () => {
    document.body.insertAdjacentHTML('beforeend', '<cm-modal heading="Edit"></cm-modal>');
    const m = document.querySelector('cm-modal')!;
    await openModal(m);
    const t = await shown(showToast('Saved', { duration: 2000 }));
    const closed = t.closed;
    await closeModal(m);
    // The relay sits where the page region is (P45): a real pointer left resting there by another test file pauses
    // the toast, as hover should. That is not what this test is about, so end any such hover.
    t.dispatchEvent(new PointerEvent('pointerleave'));
    const reason = await Promise.race([closed, tick(4000).then(() => 'stuck')]);
    expect(reason).toBe('timeout');
  });

  it('removing an open modal right after showing a toast keeps the toast and the region on the page (P4)', async () => {
    document.body.insertAdjacentHTML('beforeend', '<cm-modal heading="Edit"></cm-modal>');
    const m = document.querySelector('cm-modal')!;
    await openModal(m);
    await shown(showToast('Warm-up'));
    const t = showToast('Saved');
    const closed = t.closed;
    // The usual React pattern: show the toast and unmount the modal in the same tick.
    m.remove();
    await tick(50);
    const region = regionIn(document.body)!;
    expect(region).not.toBeNull();
    expect(region.isConnected).toBe(true);
    await shown(t);
    expect(t.parentElement).toBe(region);
    expect(t.open).toBe(true);
    const reason = await Promise.race([closed, tick(10).then(() => 'still open')]);
    expect(reason).toBe('still open');
  });

  it('a page-owned region stays findable and re-renderable while a modal is open (P4)', async () => {
    document.body.insertAdjacentHTML('beforeend', '<div id="app"><cm-toast-region id="r"></cm-toast-region><span id="s"></span></div><cm-modal heading="Edit"></cm-modal>');
    const app = document.getElementById('app')!;
    const region = document.getElementById('r') as CmToastRegion;
    const m = document.querySelector('cm-modal')!;
    await region.updateComplete;
    await openModal(m);
    await shown(showToast('Saved', { root: app }));
    expect(document.querySelector('cm-toast-region')).toBe(region);
    // What a framework does when it re-renders that parent: these threw NotFoundError before.
    const x = document.createElement('i');
    app.insertBefore(x, region);
    expect(x.nextElementSibling).toBe(region);
    app.removeChild(region);
    expect(region.isConnected).toBe(false);
    // The toasts left with the page's region; the modal holds no stray relay.
    await tick();
    expect(dialogOf(m).querySelector('cm-toast-region')).toBeNull();
  });

  it('leaves alone a region the page put inside the modal content', async () => {
    document.body.insertAdjacentHTML('beforeend', '<cm-modal heading="Edit"><cm-toast-region id="own"></cm-toast-region></cm-modal>');
    const m = document.querySelector('cm-modal')!;
    const region = document.getElementById('own')!;
    await openModal(m);
    expect(region.parentElement).toBe(m);
  });

  // P45: the relay copied only max and aria-label, so a region the page placed (class or inline insets) showed its
  // toasts at the default spot while an overlay was open, and two regions landed on the same spot.
  it('a region the page positions keeps its toasts where the page put them while a modal is open (P45)', async () => {
    document.body.insertAdjacentHTML('beforeend', `<style>.top-right { inset-block-start: 10px; inset-block-end: auto; align-items: flex-end; }</style>
      <div id="a"><cm-toast-region class="top-right" id="ra"></cm-toast-region></div>
      <div id="b"><cm-toast-region id="rb" style="inset-block-end: 80px"></cm-toast-region></div><cm-modal heading="Edit"></cm-modal>`);
    const m = document.querySelector('cm-modal')!;
    const ta = await shown(showToast('A', { root: document.getElementById('a')!, duration: 10000 }));
    const tb = await shown(showToast('B', { root: document.getElementById('b')!, duration: 10000 }));
    const before = [ta.getBoundingClientRect(), tb.getBoundingClientRect()].map((r) => [Math.round(r.top), Math.round(r.right)]);
    expect(before[0][0]).toBe(10);
    await openModal(m);
    expect(dialogOf(m).contains(ta)).toBe(true);
    const during = [ta.getBoundingClientRect(), tb.getBoundingClientRect()].map((r) => [Math.round(r.top), Math.round(r.right)]);
    expect(during).toEqual(before);
    await closeModal(m);
    const after = [ta.getBoundingClientRect(), tb.getBoundingClientRect()].map((r) => [Math.round(r.top), Math.round(r.right)]);
    expect(after).toEqual(before);
  });

  it('a bottom-anchored relay grows upward and a top-anchored one downward, as their regions do (P45)', async () => {
    document.body.insertAdjacentHTML('beforeend', `<div id="a"><cm-toast-region id="ra" style="inset-block-start: 10px; inset-block-end: auto"></cm-toast-region></div>
      <div id="b"><cm-toast-region id="rb" style="inset-block-end: 20px"></cm-toast-region></div><cm-modal heading="Edit"></cm-modal>`);
    const m = document.querySelector('cm-modal')!;
    const a = document.getElementById('a')!, b = document.getElementById('b')!;
    const ta = await shown(showToast('A', { root: a, duration: 10000 }));
    const tb = await shown(showToast('B', { root: b, duration: 10000 }));
    await openModal(m);
    const [aTop, bBottom] = [ta.getBoundingClientRect().top, tb.getBoundingClientRect().bottom];
    await shown(showToast('A2', { root: a, duration: 10000 }));
    await shown(showToast('B2', { root: b, duration: 10000 }));
    await tick(20);
    expect(Math.round(ta.getBoundingClientRect().top)).toBe(Math.round(aTop));
    const relayB = [...dialogOf(m).querySelectorAll('cm-toast-region')].find((r) => r.contains(tb)) as HTMLElement;
    expect(relayB.children).toHaveLength(2);
    expect(Math.round(relayB.getBoundingClientRect().bottom)).toBe(Math.round(bBottom));
    expect(Math.round(tb.getBoundingClientRect().bottom)).toBeLessThan(Math.round(bBottom));
    await closeModal(m);
  });

  it('the relay copies the region class and style, so its own look is kept (P45)', async () => {
    document.body.insertAdjacentHTML('beforeend', '<cm-toast-region id="r" class="mine" style="--x: 1; inset-block-start: 12px"></cm-toast-region><cm-modal heading="Edit"></cm-modal>');
    const m = document.querySelector('cm-modal')!;
    await shown(showToast('A', { duration: 10000 }));
    await openModal(m);
    const relay = dialogOf(m).querySelector('cm-toast-region') as HTMLElement;
    expect(relay.classList.contains('mine')).toBe(true);
    expect(relay.style.getPropertyValue('--x').trim()).toBe('1');
  });
  // P62: the relay took the region's width once, when the overlay opened. A corner region that sizes to its toasts
  // (inset-inline: auto 16px) was 24px wide while empty, so a toast shown in the modal collapsed to its narrowest wrap,
  // and a region that held a short toast locked a longer one to that width.
  const corner = '<cm-toast-region id="r" style="inset-inline: auto 16px; inset-block-end: 16px"></cm-toast-region><cm-modal heading="Edit"></cm-modal>';
  const LONG = 'Your changes to the product were saved and published';
  const widthOutside = async (text: string) => {
    const t = await shown(showToast(text, { duration: 10000 }));
    const w = t.getBoundingClientRect().width;
    t.remove(); await tick();
    return w;
  };
  it('a corner region that sizes to its toasts: a toast shown while the modal is open is as wide as outside (P62)', async () => {
    document.body.insertAdjacentHTML('beforeend', corner);
    const m = document.querySelector('cm-modal')!;
    const outside = await widthOutside(LONG);
    expect(outside).toBeGreaterThan(100);
    await openModal(m);
    const t = await shown(showToast(LONG, { duration: 10000 }));
    expect(dialogOf(m).contains(t)).toBe(true);
    expect(Math.round(t.getBoundingClientRect().width)).toBe(Math.round(outside));
    // Still anchored to the region's right edge.
    expect(Math.round(t.getBoundingClientRect().right)).toBe(Math.round(window.innerWidth - 16));
    await closeModal(m);
  });

  it('a corner region that held a short toast when the modal opened does not squeeze a longer one (P62)', async () => {
    document.body.insertAdjacentHTML('beforeend', corner);
    const m = document.querySelector('cm-modal')!;
    const outside = await widthOutside(LONG);
    await shown(showToast('Saved', { duration: 10000 }));
    await openModal(m);
    const t = await shown(showToast(LONG, { duration: 10000 }));
    expect(Math.round(t.getBoundingClientRect().width)).toBe(Math.round(outside));
    await closeModal(m);
  });

  it('a region with a set width keeps that width in the relay, even when empty (P62, guard)', async () => {
    document.body.insertAdjacentHTML('beforeend', '<cm-toast-region id="r" style="inset-inline: auto 16px; width: 420px"></cm-toast-region><cm-modal heading="Edit"></cm-modal>');
    const m = document.querySelector('cm-modal')!;
    await openModal(m);
    await shown(showToast('Saved', { duration: 10000 }));
    const relay = dialogOf(m).querySelector('cm-toast-region') as HTMLElement;
    expect(Math.round(relay.getBoundingClientRect().width)).toBe(420);
    expect(Math.round(relay.getBoundingClientRect().right)).toBe(Math.round(window.innerWidth - 16));
    await closeModal(m);
  });
});
