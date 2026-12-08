import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { page } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import type { CmDataTable, DataTableColumn } from '../src/index.js';

// R45: resize click without drag, numeric sort of U+2212 and locale-grouped numbers, light-DOM styles inside a
// shadow root.
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
const settle = async (el: { updateComplete: Promise<unknown> }) => { await el.updateComplete; await frame(); await frame(); await el.updateComplete; };
const $$ = (el: Element, sel: string) => [...el.shadowRoot!.querySelectorAll(sel)] as HTMLElement[];

async function table(rows: Array<Record<string, string>>, attrs = '', sorted = true) {
  document.body.innerHTML = `<cm-data-table caption="Amounts" ${attrs}></cm-data-table>`;
  const el = document.querySelector('cm-data-table') as CmDataTable;
  const columns: DataTableColumn[] = [{ key: 'name', label: 'Name' }, { key: 'v', label: 'Value', type: 'numeric', sortable: true }];
  Object.assign(el, { columns, rows }, sorted ? { sort: 'v', direction: 'ascending' } : {});
  await settle(el);
  return el;
}
const order = (el: CmDataTable) => el.sortedRows.map((r) => r.name);

beforeAll(async () => {
  const end = Date.now() + 10_000;
  while (!getComputedStyle(document.documentElement).getPropertyValue('--cm-space-12') && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
});
beforeEach(async () => { document.body.innerHTML = ''; await page.viewport(1280, 800); });
afterAll(async () => { await page.viewport(414, 896); });

describe('numeric sort (R45)', () => {
  it('reads U+2212 minus as negative, with and without a currency', async () => {
    const el = await table([
      { name: 'a', v: '−500' }, { name: 'b', v: '200' }, { name: 'c', v: '-100' }, { name: 'd', v: 'Rs. −1,000' }, { name: 'e', v: '(50)' },
    ]);
    expect(order(el)).toEqual(['d', 'a', 'c', 'e', 'b']);
  });

  it('German table (lang="de"): 1.200,50 and 1.000 are thousands, 999,99 and 1,5 are decimals', async () => {
    const el = await table([
      { name: 'a', v: '1.200,50' }, { name: 'b', v: '999,99' }, { name: 'c', v: '1.000' }, { name: 'd', v: '1,5' }, { name: 'e', v: '1 300,25 €' },
    ], 'lang="de"');
    expect(order(el)).toEqual(['d', 'b', 'c', 'a', 'e']);
  });

  it('English table: 1,200.50, 1,000 and Indian 1,20,000 group; 1,5 is fifteen', async () => {
    const el = await table([
      { name: 'a', v: '1,200.50' }, { name: 'b', v: '999.99' }, { name: 'c', v: '1,000' }, { name: 'd', v: '1,5' }, { name: 'e', v: 'Rs. 1,20,000' },
    ], 'lang="en"');
    expect(order(el)).toEqual(['d', 'b', 'c', 'a', 'e']);
  });

  it('with both separators the last one is the decimal point, whatever the locale', async () => {
    const el = await table([{ name: 'a', v: '1.200,50' }, { name: 'b', v: '1,199.75' }], 'lang="en"');
    expect(order(el)).toEqual(['b', 'a']);
  });
});

describe('resize handle (R45)', () => {
  it('a click without a drag changes nothing and fires no cm-column-resize; a drag still resizes', async () => {
    const el = await table([{ name: 'a', v: '1' }], 'resizable', false);
    const handle = $$(el, '.rz')[0];
    const th = handle.closest('th')!;
    const styleBefore = th.getAttribute('style');
    const seen: unknown[] = [];
    el.addEventListener('cm-column-resize', (e) => seen.push((e as CustomEvent).detail));
    const r = handle.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const fire = (type: string, cx: number) => handle.dispatchEvent(new PointerEvent(type, { clientX: cx, clientY: y, button: 0, pointerId: 1, bubbles: true, composed: true }));
    fire('pointerdown', x);
    fire('pointermove', x);
    fire('pointerup', x);
    await settle(el);
    expect(seen).toEqual([]);
    expect(th.getAttribute('style')).toBe(styleBefore);
    expect(el.columns[0].width).toBeUndefined();
    fire('pointerdown', x);
    fire('pointermove', x + 40);
    fire('pointerup', x + 40);
    await settle(el);
    expect(seen).toHaveLength(1);
  });
});

describe('server-rendered table inside another shadow root (R45)', () => {
  it('gets the light-DOM table styles in that shadow root, added once', async () => {
    document.body.innerHTML = '<div id="host"></div>';
    const root = document.getElementById('host')!.attachShadow({ mode: 'open' });
    root.innerHTML = '<cm-data-table><table><thead><tr><th>Name</th></tr></thead><tbody><tr><td>Ravi</td></tr></tbody></table></cm-data-table>';
    const el = root.querySelector('cm-data-table') as CmDataTable;
    await settle(el);
    const th = root.querySelector('th')!;
    expect(getComputedStyle(th).fontWeight).toBe('600');
    expect(Math.round(th.getBoundingClientRect().height)).toBe(40);
    const n = root.adoptedStyleSheets.length;
    const second = document.createElement('cm-data-table') as CmDataTable;
    second.innerHTML = '<table><tbody><tr><td>x</td></tr></tbody></table>';
    root.append(second);
    await settle(second);
    expect(root.adoptedStyleSheets.length).toBe(n);
  });
});
