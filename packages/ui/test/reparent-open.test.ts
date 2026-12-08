// Review batch 1 (R15): an open overlay moved in the DOM (a framework portal, body.append(modal)) came back non-modal:
// taking the <dialog> out of the document takes it out of the top layer, so the backdrop, inertness and scroll lock
// were gone while `open` stayed true. Same for the header bar's search layer and the date, range and time pickers.
import { describe, it, expect, beforeEach } from 'vitest';
import '../src/index.js';
import type { CmHeaderBar, CmDatePicker, CmTimePicker, CmDateRangePicker } from '../src/index.js';

const tick = (ms = 20) => new Promise((r) => setTimeout(r, ms));
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
const dialogOf = (el: Element) => el.shadowRoot!.querySelector('dialog')!;
const deepActive = () => {
  let a = document.activeElement as Element | null;
  while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement;
  return a;
};
const scrollLocked = () => document.documentElement.style.overflow === 'hidden';

beforeEach(() => { document.body.innerHTML = ''; document.documentElement.style.overflow = ''; });

describe('an open overlay moved in the DOM stays modal (R15)', () => {
  for (const tag of ['cm-modal', 'cm-side-panel', 'cm-bottom-sheet']) {
    it(`${tag}: modal, scroll-locked and focused after a move; closes cleanly afterwards`, async () => {
      document.body.innerHTML = `<button id="opener">Open</button><div id="a"><${tag} heading="Edit"><input id="name" aria-label="Name"></${tag}></div><div id="portal"></div>`;
      const el = document.querySelector(tag)! as any;
      await el.updateComplete;
      const opener = document.getElementById('opener')!;
      opener.focus();
      el.open = true; await el.updateComplete;
      document.getElementById('name')!.focus();
      expect(dialogOf(el).matches(':modal')).toBe(true);

      document.getElementById('portal')!.append(el);
      await tick();
      expect(el.open).toBe(true);
      expect(dialogOf(el).matches(':modal'), 'modal again').toBe(true);
      expect(scrollLocked()).toBe(true);
      expect(deepActive()!.id).toBe('name');
      await tick(60); // the close event from re-showing must not close it
      expect(el.open).toBe(true);

      el.open = false; await el.updateComplete; await tick();
      expect(dialogOf(el).open).toBe(false);
      expect(scrollLocked(), 'the lock count is back to zero').toBe(false);
      expect(document.activeElement).toBe(opener);
    });
  }

  it('a closed overlay that is moved stays closed', async () => {
    document.body.innerHTML = '<cm-modal heading="Edit"></cm-modal><div id="portal"></div>';
    const el = document.querySelector('cm-modal')! as any;
    await el.updateComplete;
    document.getElementById('portal')!.append(el);
    await tick();
    expect(dialogOf(el).open).toBe(false);
    expect(scrollLocked()).toBe(false);
  });

  it('cm-header-bar: the open search layer stays modal after a move', async () => {
    document.body.innerHTML = `<div id="a" style="width:800px"><cm-header-bar user-name="Asha" store="preprod.commmerce.com">
      <cm-global-search slot="search" label="Search the CRM"></cm-global-search></cm-header-bar></div><div id="b" style="width:800px"></div>`;
    const el = document.querySelector('cm-header-bar') as CmHeaderBar;
    await el.updateComplete; await frame(); await el.updateComplete;
    for (let i = 0; i < 20 && !el.shadowRoot!.querySelector('.search-btn'); i++) { await frame(); await el.updateComplete; }
    (el.shadowRoot!.querySelector('.search-btn') as HTMLButtonElement).click(); await el.updateComplete;
    const layer = el.shadowRoot!.querySelector('dialog.layer') as HTMLDialogElement;
    expect(layer.matches(':modal')).toBe(true);
    document.getElementById('b')!.append(el);
    await tick(60);
    expect(el.searchOpen).toBe(true);
    expect(layer.matches(':modal')).toBe(true);
    expect(scrollLocked()).toBe(true);
    el.closeSearch(); await el.updateComplete;
    expect(scrollLocked()).toBe(false);
  });

  for (const [tag, attrs] of [['cm-date-picker', 'value="2026-11-15"'], ['cm-time-picker', 'value="08:30"'], ['cm-date-range-picker', 'start="2026-11-03" end="2026-11-05"']] as const) {
    it(`${tag}: an open popup is shown again after a move`, async () => {
      document.body.innerHTML = `<div id="a"><${tag} label="When" ${attrs}></${tag}></div><div id="b"></div>`;
      const el = document.querySelector(tag)! as CmDatePicker | CmTimePicker | CmDateRangePicker;
      await el.updateComplete;
      el.show(); await el.updateComplete; await frame();
      const pop = () => el.shadowRoot!.querySelector('.pop') as HTMLElement;
      expect(pop().matches(':popover-open')).toBe(true);
      document.getElementById('b')!.append(el);
      await el.updateComplete; await frame();
      expect(el.open).toBe(true);
      expect(pop().matches(':popover-open')).toBe(true);
    });
  }
});
