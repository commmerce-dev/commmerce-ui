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

  it('English table: 1,200.50, 1,000 and Indian 1,20,000 group; 1,5 is a decimal', async () => {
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

// P3: a lone separator is a decimal unless it is grouping-shaped (1-3 digits, separator, exactly 3 digits); only then
// does `lang` decide. data-value is a raw number. The visitor's browser locale never decides.
async function lightTable(cells: Array<[string, string | null]>, attrs = '') {
  document.body.innerHTML = `<div ${attrs}><cm-data-table><table><thead><tr><th>Name</th><th data-sort="money">Total</th></tr></thead><tbody>${
    cells.map(([name, v], i) => `<tr><td>${name}</td><td${v === null ? '' : ` data-value="${v}"`}>t${i}</td></tr>`).join('')}</tbody></table></cm-data-table></div>`;
  const el = document.querySelector('cm-data-table') as CmDataTable;
  await settle(el);
  (el.querySelector('th[data-sort] button') as HTMLButtonElement).click();
  await settle(el);
  return [...el.querySelectorAll('tbody tr')].map((r) => (r as HTMLTableRowElement).cells[0].textContent);
}

describe('numeric sort: raw values and the browser locale (P3)', () => {
  it('data-value with a dot decimal sorts as a number in a German table', async () => {
    expect(await lightTable([['a', '1234.5'], ['b', '5000'], ['c', '20000.25'], ['d', '0.5']], 'lang="de"')).toEqual(['d', 'a', 'b', 'c']);
  });

  it('data-value 1.234 is one point two three four in German too (a raw number, not text)', async () => {
    expect(await lightTable([['a', '1.234'], ['b', '2']], 'lang="de"')).toEqual(['a', 'b']);
  });

  it('string rows 12.5 and 9.75 in a German table are decimals', async () => {
    const el = await table([{ name: 'a', v: '12.5' }, { name: 'b', v: '9.75' }, { name: 'c', v: '10' }], 'lang="de"');
    expect(order(el)).toEqual(['b', 'c', 'a']);
  });

  it('the ambiguous 1.234 follows lang: thousands in de, a decimal in en', async () => {
    const de = await table([{ name: 'a', v: '1.234' }, { name: 'b', v: '999' }], 'lang="de"');
    expect(order(de)).toEqual(['b', 'a']);
    const en = await table([{ name: 'a', v: '1.234' }, { name: 'b', v: '999' }], 'lang="en"');
    expect(order(en)).toEqual(['a', 'b']);
  });

  it('0.500 and 1234.567 are never grouping, whatever the lang', async () => {
    const el = await table([{ name: 'a', v: '0.500' }, { name: 'b', v: '1234.567' }, { name: 'c', v: '2' }], 'lang="de"');
    expect(order(el)).toEqual(['a', 'c', 'b']);
  });

  it('with no lang anywhere, the browser locale does not decide: 1,234 groups thousands', async () => {
    const saved = document.documentElement.getAttribute('lang');
    document.documentElement.removeAttribute('lang');
    const orig = Intl.NumberFormat;
    // Stand in for a German browser: any Intl.NumberFormat with no locale formats like de-DE.
    (Intl as unknown as { NumberFormat: unknown }).NumberFormat = function (loc?: string | string[], o?: Intl.NumberFormatOptions) {
      return new orig(loc ?? 'de-DE', o);
    } as unknown as typeof Intl.NumberFormat;
    try {
      const el = await table([{ name: 'a', v: '1,234' }, { name: 'b', v: '999' }, { name: 'c', v: '12,345' }, { name: 'd', v: '50' }]);
      expect(order(el)).toEqual(['d', 'b', 'a', 'c']);
    } finally {
      (Intl as unknown as { NumberFormat: unknown }).NumberFormat = orig;
      if (saved !== null) document.documentElement.setAttribute('lang', saved);
    }
  });
});

// P44: the ambiguous "1,234" / "1.250" was read cell by cell by `lang`, so in de or fr a column that also shows
// "1,234,567" (comma grouping) or "0.500" (a decimal point) sorted wrong. The column's own unambiguous values decide.
async function textTable(values: string[], attrs = '') {
  document.body.innerHTML = `<div ${attrs}><cm-data-table><table><thead><tr><th>Name</th><th data-sort="numeric">N</th></tr></thead><tbody>${
    values.map((v, i) => `<tr><td>${String.fromCharCode(97 + i)}</td><td>${v}</td></tr>`).join('')}</tbody></table></cm-data-table></div>`;
  const el = document.querySelector('cm-data-table') as CmDataTable;
  await settle(el);
  (el.querySelector('th[data-sort] button') as HTMLButtonElement).click();
  await settle(el);
  return [...el.querySelectorAll('tbody tr')].map((r) => (r as HTMLTableRowElement).cells[1].textContent);
}

describe('numeric sort reads ambiguous values the way their column does (P44)', () => {
  const grouped = ['1,234', '999', '12,345', '50', '1,234,567'];
  const groupedSorted = ['50', '999', '1,234', '12,345', '1,234,567'];
  const decimals = ['1.250', '0.500', '12.000', '0.075', '999'];
  const decimalsSorted = ['0.075', '0.500', '1.250', '12.000', '999'];
  for (const lang of ['de', 'fr']) {
    it(`${lang}: comma-grouped values with 1,234,567 in the column (rows and cell text)`, async () => {
      const el = await table(grouped.map((v, i) => ({ name: String(i), v })), `lang="${lang}"`);
      expect(order(el).map((n) => grouped[Number(n)])).toEqual(groupedSorted);
      expect(await textTable(grouped, `lang="${lang}"`)).toEqual(groupedSorted);
    });
  }
  it('de: three-decimal API strings with 0.500 in the column (rows and cell text)', async () => {
    const el = await table(decimals.map((v, i) => ({ name: String(i), v })), 'lang="de"');
    expect(order(el).map((n) => decimals[Number(n)])).toEqual(decimalsSorted);
    expect(await textTable(decimals, 'lang="de"')).toEqual(decimalsSorted);
  });
  it('a column with nothing unambiguous, or with both readings, still follows lang', async () => {
    expect(await textTable(['1.234', '999'], 'lang="de"')).toEqual(['999', '1.234']);
    expect(await textTable(['1.234', '999'], 'lang="en"')).toEqual(['1.234', '999']);
    // "1.200,50" says comma-decimal, "12.5" says dot-decimal: they disagree, so de reads 1.234 as 1234.
    expect(await textTable(['1.234', '1.200,50', '12.5'], 'lang="de"')).toEqual(['12.5', '1.200,50', '1.234']);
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
