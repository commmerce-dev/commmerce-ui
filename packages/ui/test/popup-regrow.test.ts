// Review batch 1 (R17): an open menu was placed once and never again when its content grew. A cm-action-menu near the
// bottom of the window that opened with `loading` (one row) and then got ten items kept its position, with no flip and
// no max-height, and ran off the bottom. TopLayer only watched the anchor; it now watches the list too. Same family:
// cm-select tested `changed.has('items')`, but `items` is a getter, so that branch never ran.
import { describe, it, expect, beforeEach } from 'vitest';
import '../src/index.js';

const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
const settle = async (el: any) => { for (let i = 0; i < 4; i++) { await frame(); await el.updateComplete; } };
const inWindow = (pop: HTMLElement) => {
  const r = pop.getBoundingClientRect();
  return r.top >= -1 && r.bottom <= document.documentElement.clientHeight + 1;
};
const ITEMS = Array.from({ length: 14 }, (_, i) => ({ label: `Action number ${i + 1}`, value: `a${i}` }));

beforeEach(() => { document.body.innerHTML = ''; window.scrollTo(0, 0); });

describe('an open list is placed again when its content grows (R17)', () => {
  it('cm-action-menu near the bottom: loading, then many items, stays inside the window', async () => {
    document.body.innerHTML = `<div style="height: calc(100vh - 70px)"></div><cm-action-menu label="Actions" loading></cm-action-menu>`;
    const menu = document.querySelector('cm-action-menu')! as any;
    await menu.updateComplete;
    menu.open = true;
    await settle(menu);
    const pop = menu.shadowRoot!.querySelector('.pop') as HTMLElement;
    expect(pop.matches(':popover-open')).toBe(true);
    const small = pop.getBoundingClientRect().height;

    menu.items = ITEMS;
    menu.loading = false;
    await settle(menu);
    expect(pop.getBoundingClientRect().height).toBeGreaterThan(small);
    expect(inWindow(pop), `menu at ${JSON.stringify(pop.getBoundingClientRect())}`).toBe(true);

    // Settled: no further moves once placed.
    const at = pop.style.top + pop.style.maxHeight;
    await settle(menu);
    expect(pop.style.top + pop.style.maxHeight).toBe(at);
  });

  it('cm-select near the bottom: options added while open stay inside the window', async () => {
    document.body.innerHTML = `<div style="height: calc(100vh - 70px)"></div><cm-select label="Status"><option value="a">A</option></cm-select>`;
    const sel = document.querySelector('cm-select')! as any;
    await sel.updateComplete;
    sel.open = true;
    await settle(sel);
    const list = sel.shadowRoot!.querySelector('[role=listbox]') as HTMLElement;
    expect(list.matches(':popover-open')).toBe(true);
    sel.options = Array.from({ length: 30 }, (_, i) => `Option ${i + 1}`);
    await settle(sel);
    expect(inWindow(list), `list at ${JSON.stringify(list.getBoundingClientRect())}`).toBe(true);
  });
});
