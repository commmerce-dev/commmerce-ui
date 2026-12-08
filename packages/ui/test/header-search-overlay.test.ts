// P15: the header bar's phone search layer is a modal <dialog>, but it wasn't on the overlay stack, so toasts and
// announce() stayed under <body>, inert behind it. It now joins the stack while open.
import { describe, it, expect, beforeEach } from 'vitest';
import '../src/index.js';
import { showToast, announce, type CmHeaderBar, type CmToast } from '../src/index.js';
import { topOverlayDialog } from '../src/overlay-stack.js';

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const shown = async (t: CmToast) => { for (let i = 0; i < 50 && !t.isConnected; i++) await tick(); await t.updateComplete; return t; };

beforeEach(() => { document.body.innerHTML = ''; document.documentElement.style.overflow = ''; });

describe('header bar search layer and the overlay stack (P15)', () => {
  it('while the search layer is open, toasts and announcements live inside it; afterwards they come back', async () => {
    document.body.innerHTML = `<div style="width:600px"><cm-header-bar user-name="Asha" store="x.example">
      <cm-global-search slot="search" label="Search"></cm-global-search></cm-header-bar></div>`;
    const bar = document.querySelector('cm-header-bar') as CmHeaderBar;
    await bar.updateComplete; await tick(60);
    bar.openSearch();
    await bar.updateComplete; await tick();
    const layer = bar.shadowRoot!.querySelector('dialog.layer') as HTMLDialogElement;
    expect(layer.open).toBe(true);
    expect(topOverlayDialog()).toBe(layer);

    const t = await shown(showToast('Saved', { action: { label: 'Undo', onAction: () => {} } }));
    expect(layer.contains(t)).toBe(true);
    const action = t.shadowRoot!.querySelector('.action') as HTMLButtonElement;
    action.focus();
    expect(t.shadowRoot!.activeElement).toBe(action);

    announce('3 results');
    await tick(200);
    expect([...layer.querySelectorAll('.cm-announcer')].some((a) => a.textContent!.includes('3 results'))).toBe(true);

    bar.closeSearch();
    await bar.updateComplete; await tick();
    expect(topOverlayDialog()).toBeNull();
    expect(layer.contains(t)).toBe(false);
    expect(t.isConnected).toBe(true);
  });

  it('removing the header bar while its search is open takes the layer off the stack', async () => {
    document.body.innerHTML = `<div style="width:600px"><cm-header-bar user-name="Asha"><cm-global-search slot="search" label="Search"></cm-global-search></cm-header-bar></div>`;
    const bar = document.querySelector('cm-header-bar') as CmHeaderBar;
    await bar.updateComplete; await tick(60);
    bar.openSearch(); await bar.updateComplete; await tick();
    expect(topOverlayDialog()).not.toBeNull();
    bar.remove();
    expect(topOverlayDialog()).toBeNull();
  });

  // P43: widening the bar past the breakpoint while the layer is open dropped the layer's <dialog> from the render
  // without popping it, so the toast region kept relaying into a detached dialog: the open toast closed as `removed`
  // and later toasts were never shown.
  it('widening the bar while the search layer is open hands toasts back to the page, and later toasts show', async () => {
    document.body.innerHTML = `<div id="w" style="width:390px"><cm-header-bar user-name="Asha"><cm-global-search slot="search" label="Search"></cm-global-search></cm-header-bar></div>`;
    const bar = document.querySelector('cm-header-bar') as CmHeaderBar;
    await bar.updateComplete; await tick(60);
    bar.openSearch(); await bar.updateComplete; await tick();
    const t = await shown(showToast('Saved', { duration: 10000 }));
    let reason: string | null = null;
    t.closed.then((r) => { reason = r; });
    (document.getElementById('w') as HTMLElement).style.width = '1200px';
    await tick(100); await bar.updateComplete; await tick();
    expect(bar.shadowRoot!.querySelector('dialog.layer')).toBeNull();
    expect(topOverlayDialog()).toBeNull();
    expect(t.isConnected).toBe(true);
    expect(reason).toBeNull();
    const region = document.querySelector('cm-toast-region')!;
    expect(region.contains(t)).toBe(true);
    const later = await shown(showToast('Later'));
    expect(later.isConnected).toBe(true);
    expect(region.contains(later)).toBe(true);
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('a toast added while the relay sits in a detached dialog goes to a connected region (P43)', async () => {
    document.body.innerHTML = '<cm-modal heading="M" id="m"><p>x</p></cm-modal>';
    const m = document.getElementById('m') as any;
    await m.updateComplete;
    showToast('first');
    await tick(200);
    m.open = true; await m.updateComplete; await tick();
    // Pull the modal's dialog out of the document without closing it or telling the stack (a re-render that drops it).
    const dialog = m.shadowRoot.querySelector('dialog') as HTMLDialogElement;
    const parent = dialog.parentNode!;
    dialog.remove();
    const later = await shown(showToast('second'));
    expect(later.isConnected).toBe(true);
    parent.appendChild(dialog);
    m.open = false; await m.updateComplete; await tick();
  });
});
