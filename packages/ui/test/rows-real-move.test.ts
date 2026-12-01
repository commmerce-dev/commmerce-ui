import { describe, it, expect } from 'vitest';
import '../src/index.js';
import { onRealMove } from '../src/popover.js';
import type { CmSelect, CmGlobalSearch, CmActionMenu, GlobalSearchGroup } from '../src/index.js';

// A list that opens (or scrolls) under a resting pointer must not let the row under it take the highlight from
// the keyboard: rows follow the pointer only when it really moves.
const move = (row: Element, dx: number) =>
  row.dispatchEvent(new PointerEvent('pointermove', { bubbles: true, composed: true, movementX: dx, movementY: 0 }));
const enter = (row: Element) => row.dispatchEvent(new PointerEvent('pointerenter', { bubbles: false }));
const sr = (el: Element) => el.shadowRoot!;

describe('rows follow the pointer only when it really moves', () => {
  it('onRealMove ignores moves with no movement', () => {
    let n = 0;
    const h = onRealMove(() => { n++; });
    h(new PointerEvent('pointermove', { movementX: 0, movementY: 0 }));
    expect(n).toBe(0);
    h(new PointerEvent('pointermove', { movementX: 0, movementY: -2 }));
    expect(n).toBe(1);
  });

  it('cm-select', async () => {
    document.body.innerHTML = `<cm-select label="Customer"><option value="a">Asha</option><option value="b">Bala</option><option value="c">Chitra</option></cm-select>`;
    const el = document.querySelector('cm-select') as CmSelect;
    await el.updateComplete;
    (sr(el).querySelector('[role=combobox]') as HTMLElement).click(); await el.updateComplete;
    const opts = [...sr(el).querySelectorAll('[role=option]')];
    const active = () => sr(el).querySelector('[role=combobox]')!.getAttribute('aria-activedescendant');
    expect(active()).toBe(opts[0].id);
    enter(opts[2]); move(opts[2], 0); await el.updateComplete;
    expect(active()).toBe(opts[0].id);
    move(opts[2], 3); await el.updateComplete;
    expect(active()).toBe(opts[2].id);
  });

  it('cm-global-search', async () => {
    const results: GlobalSearchGroup[] = [{ label: 'Leads', items: [{ title: 'Ravi Stores', href: '#a' }, { title: 'Ravi Traders', href: '#b' }] }];
    document.body.innerHTML = `<cm-global-search label="Search" value="ravi"></cm-global-search>`;
    const el = document.querySelector('cm-global-search') as CmGlobalSearch;
    el.results = results;
    await el.updateComplete;
    const input = sr(el).querySelector('input')!;
    input.focus();
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, composed: true, cancelable: true }));
    await el.updateComplete;
    const opts = [...sr(el).querySelectorAll('[role=option]')];
    const active = () => input.getAttribute('aria-activedescendant');
    expect(active()).toBe(opts[0].id);
    move(opts[1], 0); await el.updateComplete;
    expect(active()).toBe(opts[0].id);
    move(opts[1], 4); await el.updateComplete;
    expect(active()).toBe(opts[1].id);
  });

  it('cm-action-menu', async () => {
    document.body.innerHTML = `<cm-action-menu label="Actions"><cm-menu-item value="e">Edit</cm-menu-item><cm-menu-item value="d">Duplicate</cm-menu-item></cm-action-menu>`;
    const el = document.querySelector('cm-action-menu') as CmActionMenu;
    await el.updateComplete;
    (sr(el).querySelector('.trigger') as HTMLElement).click(); await el.updateComplete;
    const items = [...sr(el).querySelectorAll('[role=menuitem]')];
    const activeIdx = () => items.findIndex((i) => i.classList.contains('active'));
    const before = activeIdx();
    move(items[1], 0); await el.updateComplete;
    expect(activeIdx()).toBe(before);
    move(items[1], 2); await el.updateComplete;
    expect(activeIdx()).toBe(1);
  });
});
