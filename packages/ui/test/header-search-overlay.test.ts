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
});
