import { describe, it, expect, afterEach } from 'vitest';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import type { CmResourceList } from '../src/index.js';

// R19: the toolbar follows `selected` / `disabled` set on the rows by the app, not only clicks.
async function mount(total = 0) {
  document.body.innerHTML = `<cm-resource-list selectable resource-name="product" ${total ? `total="${total}"` : ''}>
    <cm-resource-item value="a">A</cm-resource-item>
    <cm-resource-item value="b">B</cm-resource-item>
    <cm-resource-item value="c">C</cm-resource-item>
    <button slot="bulk-actions">Bulk</button>
  </cm-resource-list>`;
  const list = document.querySelector('cm-resource-list') as CmResourceList;
  await list.updateComplete;
  await Promise.all(list.items.map((i) => i.updateComplete));
  return list;
}
const settle = async (list: CmResourceList) => {
  for (let k = 0; k < 3; k++) { await Promise.all(list.items.map((i) => i.updateComplete)); await list.updateComplete; }
};
const status = (list: CmResourceList) => list.shadowRoot!.querySelector('.status')!.textContent!.replace(/\s+/g, ' ').trim();
const bulkHidden = (list: CmResourceList) => (list.shadowRoot!.querySelector('.bulk') as HTMLElement).hidden;
const all = (list: CmResourceList) => list.shadowRoot!.querySelector<HTMLInputElement>('.toolbar input[type="checkbox"]')!;

describe('cm-resource-list toolbar follows rows changed from outside (R19)', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('clears the count and hides bulk actions when the app unselects rows', async () => {
    const list = await mount();
    list.items[0].toggle(true); list.items[1].toggle(true);
    await settle(list);
    expect(status(list)).toContain('2');
    expect(bulkHidden(list)).toBe(false);
    for (const i of list.items) i.selected = false;
    await settle(list);
    expect(list.selected).toEqual([]);
    expect(status(list)).toBe('');
    expect(bulkHidden(list)).toBe(true);
    expect(all(list).checked).toBe(false);
    expect(all(list).indeterminate).toBe(false);
  });

  it('counts rows the app selects, and the attribute form too', async () => {
    const list = await mount();
    list.items[2].setAttribute('selected', '');
    await settle(list);
    expect(status(list)).toContain('1');
    expect(all(list).indeterminate).toBe(true);
  });

  it('a row disabled from outside changes what "all" means', async () => {
    const list = await mount();
    list.items[0].selected = true; list.items[1].selected = true;
    await settle(list);
    expect(all(list).checked).toBe(false);
    list.items[2].disabled = true;
    await settle(list);
    expect(all(list).checked).toBe(true);
    list.items[0].disabled = true; list.items[1].disabled = true; list.items[2].disabled = true;
    await settle(list);
    expect(all(list).disabled).toBe(true);
  });

  it('unselecting a row from outside ends "all matching selected"', async () => {
    const list = await mount(40);
    list.selectAll();
    await settle(list);
    expect(list.allSelected).toBe(true);
    list.items[0].selected = false;
    await settle(list);
    expect(list.allSelected).toBe(false);
    expect(status(list)).toContain('2');
  });

  it('does not fire cm-selection-change for a change the app made itself', async () => {
    const list = await mount();
    let fired = 0;
    list.addEventListener('cm-selection-change', () => fired++);
    list.items[0].selected = true;
    await settle(list);
    expect(fired).toBe(0);
  });
});

// P17: every row's first update reported itself and each report re-walked every row: 3000 rows took seconds.
describe('cm-resource-list refreshes once per batch of row changes (P17)', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('1000 rows added at once refresh the toolbar a handful of times, not once per row', async () => {
    document.body.innerHTML = '<cm-resource-list selectable resource-name="product"></cm-resource-list>';
    const list = document.querySelector('cm-resource-list') as CmResourceList;
    await list.updateComplete;
    let refreshes = 0;
    const orig = list.requestUpdate.bind(list);
    list.requestUpdate = ((...a: Parameters<typeof list.requestUpdate>) => { refreshes++; return orig(...a); }) as typeof list.requestUpdate;
    const frag = document.createDocumentFragment();
    for (let i = 0; i < 1000; i++) {
      const row = document.createElement('cm-resource-item');
      row.setAttribute('value', String(i));
      row.textContent = `Row ${i}`;
      frag.append(row);
    }
    list.append(frag);
    await settle(list);
    await new Promise((r) => setTimeout(r, 0));
    expect(refreshes).toBeLessThan(20);
  });

  it('the app selecting many rows in one go is counted correctly after one refresh', async () => {
    const list = await mount();
    list.items.forEach((i) => { i.selected = true; });
    list.items[0].selected = false;
    await settle(list);
    expect(status(list)).toMatch(/^2 products selected/);
  });
});
