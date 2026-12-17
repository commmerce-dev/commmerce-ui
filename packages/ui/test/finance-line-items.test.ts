// 1.32 finance: cm-line-items (form control), cm-totals and the paise arithmetic (src/invoice.ts).
import { describe, it, expect, beforeEach, afterEach, beforeAll, afterAll, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import { resetStrings, setStrings } from '../src/index.js';
import type { CmActionMenu, CmLineItems, CmTotals } from '../src/index.js';
import { computeTotals, lineAmount, toNumber } from '../src/invoice.js';

const LINES = JSON.stringify([
  { id: 7, item: 'Retail analytics platform, December', code: '998314', quantity: 1, rate: 150000, tax: 18 },
  { item: 'Store dashboard set-up', code: '998313', quantity: 4, rate: 18500, tax: 18 },
  { item: 'Support hours', code: '998316', quantity: 12, rate: 1800, tax: 18 },
]);
const esc = (s: string) => s.replace(/'/g, '&#39;');
async function mount(markup: string, lang = 'en-IN') {
  document.body.innerHTML = `<div lang="${lang}">${markup}</div>`;
  const li = document.querySelector('cm-line-items') as CmLineItems | null;
  const tot = document.querySelector('cm-totals') as CmTotals | null;
  await li?.updateComplete; await tot?.updateComplete;
  await new Promise((r) => requestAnimationFrame(r));
  await tot?.updateComplete;
  return { li: li!, tot: tot! };
}
const sr = (el: Element) => el.shadowRoot!;
const rows = (li: CmLineItems) => [...sr(li).querySelectorAll('tbody tr')];
const field = (li: CmLineItems, row: number, f: string) => sr(li).querySelector(`tbody tr:nth-child(${row + 1}) [data-f="${f}"]`) as HTMLInputElement;
const active = (li: CmLineItems) => sr(li).activeElement as HTMLElement | null;
// The saved-items menu of a line (item-options), its button, and choosing an item from it with the pointer.
const saved = (li: CmLineItems, row: number) => sr(li).querySelector(`tbody tr:nth-child(${row + 1}) cm-action-menu`) as CmActionMenu;
const savedButton = (li: CmLineItems, row: number) => sr(saved(li, row)).querySelector('.trigger') as HTMLButtonElement;
const choices = (m: CmActionMenu) => [...sr(m).querySelectorAll<HTMLElement>('[role="menuitem"]')];
async function choose(li: CmLineItems, row: number, label: string) {
  const m = saved(li, row);
  await userEvent.click(savedButton(li, row)); await m.updateComplete;
  await userEvent.click(choices(m).find((c) => c.querySelector('.label')!.textContent === label)!);
  await li.updateComplete;
}
// Spaces inside numbers (no-break, narrow no-break) differ between ICU versions: read them all as a plain space.
const totalsText = (t: CmTotals) => [...sr(t).querySelectorAll('.row')].map((r) => `${r.querySelector('dt')!.textContent!.trim()}=${(r.querySelector('dd [aria-hidden]') ?? r.querySelector('dd'))!.textContent}`.replace(/[\s\u00a0\u202f]+/g, ' '));

beforeAll(async () => { await page.viewport(1280, 800); });
afterAll(async () => { await page.viewport(414, 896); });
beforeEach(() => { document.body.innerHTML = ''; resetStrings(); });
afterEach(() => { resetStrings(); document.querySelectorAll('cm-toast-region').forEach((r) => r.remove()); });

describe('invoice arithmetic: whole paise, no float drift', () => {
  it('3 × ₹33.33 at 18% is ₹99.99 + ₹18.00, IGST and CGST/SGST', () => {
    const lines = [{ quantity: 3, rate: 33.33, tax: 18 }];
    expect(lineAmount(lines[0])).toBe(99.99);
    const inter = computeTotals(lines, { supply: 'inter' });
    expect(inter).toMatchObject({ subtotal: 99.99, tax: 18, total: 117.99 });
    expect(inter.taxes).toEqual([{ rate: 18, taxable: 99.99, tax: 18 }]);
    const intra = computeTotals(lines, { supply: 'intra' });
    expect(intra.taxes[0]).toMatchObject({ cgst: 9, sgst: 9, tax: 18 });
    expect(intra.total).toBe(117.99);
  });

  it('sums that drift in floating point come out exact: 0.1 + 0.2, ten lines of ₹0.10', () => {
    expect(computeTotals([{ quantity: 1, rate: 0.1, tax: 0 }, { quantity: 1, rate: 0.2, tax: 0 }]).subtotal).toBe(0.3);
    expect(computeTotals(Array.from({ length: 10 }, () => ({ quantity: 1, rate: 0.1, tax: 0 }))).subtotal).toBe(1);
    expect(lineAmount({ quantity: 1.005, rate: 100 })).toBe(100.5);
    expect(lineAmount({ quantity: 3, rate: 1.005 })).toBe(3.03); // rate is read to the paisa (1.01), half away from zero
  });

  it('tax per rate on the sum at that rate; CGST and SGST are each half rounded on their own', () => {
    const t = computeTotals([{ quantity: 1, rate: 10.05, tax: 5 }, { quantity: 1, rate: 100, tax: 18 }, { quantity: 1, rate: 50, tax: 0 }], { supply: 'intra' });
    expect(t.taxes.map((x) => x.rate)).toEqual([0, 5, 18]);
    // 5% of 10.05 = 0.5025: CGST 2.5% = 0.25125 → 0.25 each, 0.50 in all
    expect(t.taxes[1]).toMatchObject({ taxable: 10.05, cgst: 0.25, sgst: 0.25, tax: 0.5 });
    expect(t.taxes[2]).toMatchObject({ cgst: 9, sgst: 9 });
    expect(t.tax).toBe(18.5);
  });

  it('discounts, round off (50 paise rounds up) and TDS on the sub total', () => {
    const t = computeTotals([{ quantity: 2, rate: 1000, tax: 18, discount: 10 }], { round: true, tdsRate: 10 });
    expect(t).toMatchObject({ subtotal: 1800, discount: 200, tax: 324, roundOff: 0, total: 2124, tds: 180, net: 1944 });
    const r = computeTotals([{ quantity: 1, rate: 100.5, tax: 0 }], { round: true });
    expect(r).toMatchObject({ roundOff: 0.5, total: 101 });
    const d = computeTotals([{ quantity: 1, rate: 100.49, tax: 0 }], { round: true });
    expect(d).toMatchObject({ roundOff: -0.49, total: 100 });
  });

  it('reads numbers typed with grouping, a decimal comma or a minus sign', () => {
    expect(toNumber('1,50,000')).toBe(150000);
    expect(toNumber('1.234,5', true)).toBe(1234.5);
    expect(toNumber('−5')).toBe(-5);
    expect(toNumber('12abc')).toBeNull();
    expect(toNumber('')).toBeNull();
  });

  it('reads direction marks and other scripts\' digits and decimal signs: "\u200e-5", "١٢٫٥", "१२.५", "۱٬۲۰۰"', () => {
    expect(toNumber('\u200e-5')).toBe(-5);
    expect(toNumber('\u061c-5')).toBe(-5);
    expect(toNumber('\u200f\u22125')).toBe(-5);
    expect(toNumber('\u200e\u22125')).toBe(-5);
    expect(toNumber('١٢٫٥')).toBe(12.5);
    expect(toNumber('१२.५')).toBe(12.5);
    expect(toNumber('১২০০.৫')).toBe(1200.5);
    expect(toNumber('۱٬۲۰۰٫۵')).toBe(1200.5);
    expect(toNumber('١٢٫٥', true)).toBe(12.5);
  });

  it('refuses numbers too big to work out in paise (toFixed writes 1e21 and up as "1e+21", which BigInt can\'t read)', () => {
    expect(toNumber('1'.repeat(22))).toBeNull();
    expect(toNumber(1e21)).toBeNull();
    expect(toNumber(-1e21)).toBeNull();
    expect(toNumber(1e13)).toBeNull(); // ₹10 lakh crore and up: past exact paise in a number
    expect(toNumber('9999999999999.99')).toBe(9999999999999.99);
    // The arithmetic itself never throws, whatever it is given.
    expect(() => lineAmount({ quantity: 1, rate: 1e21 })).not.toThrow();
    expect(() => computeTotals([{ quantity: 1e25, rate: 1, tax: 18 }])).not.toThrow();
  });
});

describe('cm-line-items: tax list', () => {
  it('the list shows the line\'s tax after a saved item changes it, even on an option picked before', async () => {
    const { li } = await mount(`<cm-line-items item-options='[{"label":"Support hours","rate":1800,"tax":18}]' value='[{"item":"Old","quantity":1,"rate":100,"tax":12}]'></cm-line-items>`);
    const tax = field(li, 0, 'tax') as unknown as HTMLSelectElement;
    const pick = async (v: string) => { tax.value = v; tax.dispatchEvent(new Event('change', { bubbles: true })); await li.updateComplete; };
    await pick('18');
    await pick('5');
    expect(li.lines[0].tax).toBe(5);
    const item = field(li, 0, 'item');
    item.value = 'Support hours'; item.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await li.updateComplete;
    expect(li.lines[0].tax).toBe(18);
    expect(tax.value).toBe('18');
    expect(tax.selectedOptions[0].textContent).toBe('GST 18%');
  });
});

describe('cm-line-items: supply', () => {
  it('supply="intra": cm-change\'s totals are worked out as CGST + SGST, the same as a cm-totals with supply="intra"', async () => {
    // 5% of ₹10.10: IGST 0.505 → ₹0.51; CGST and SGST 0.2525 → ₹0.25 each, ₹0.50 in all.
    const { li, tot } = await mount(`<cm-line-items id="li" supply="intra" value='[{"item":"A","quantity":1,"rate":10.10,"tax":5}]'></cm-line-items><cm-totals for="li" supply="intra"></cm-totals>`);
    expect(li.supply).toBe('intra');
    expect(li.totals.tax).toBe(0.5);
    expect(li.totals.taxes[0]).toMatchObject({ cgst: 0.25, sgst: 0.25 });
    expect(li.totals.tax).toBe(tot.totals.tax);
    let detail: any = null;
    li.addEventListener('cm-change', (e) => { detail = (e as CustomEvent).detail; });
    const q = field(li, 0, 'quantity');
    q.value = '1'; q.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    expect(detail.totals.tax).toBe(0.5);
    expect(detail.totals.total).toBe(tot.totals.total);
    // Without supply (or supply="inter"): one tax per rate, IGST.
    li.supply = ''; await li.updateComplete;
    expect(li.totals.tax).toBe(0.51);
  });
});

describe('cm-totals: rates', () => {
  it('the 0.25% slab: CGST and SGST each read 0.125%, not a rounded 0.13%', async () => {
    const { tot } = await mount('<cm-totals subtotal="100000" tax-rate="0.25" supply="intra"></cm-totals>');
    const text = totalsText(tot);
    expect(text).toContain('CGST 0.125%=₹125.00');
    expect(text).toContain('SGST 0.125%=₹125.00');
    tot.taxRate = 18 as any; await tot.updateComplete;
    expect(totalsText(tot)).toContain('CGST 9%=₹9,000.00');
    tot.supply = 'inter'; tot.taxRate = 0.25 as any; await tot.updateComplete;
    expect(totalsText(tot)).toContain('IGST 0.25%=₹250.00');
  });
});

describe('cm-line-items: huge numbers', () => {
  it('22 digits typed into Rate, or 1e21 from the server, show "Rate must be a number" and the component keeps working', async () => {
    const { li } = await mount(`<cm-line-items value='[{"item":"A","quantity":1,"rate":1e21,"tax":18}]'></cm-line-items>`);
    expect(li.lines[0].rate).toBe(0);
    expect(li.checkValidity()).toBe(false);
    expect(li.validationMessage).toBe('Rate must be a number');
    const rate = field(li, 0, 'rate');
    rate.value = '1'.repeat(22); rate.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await li.updateComplete;
    expect(li.validationMessage).toBe('Rate must be a number');
    rate.value = '250'; rate.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await li.updateComplete;
    expect(li.lines[0]).toMatchObject({ rate: 250, amount: 250 });
    expect(li.checkValidity()).toBe(true);
  });
});

describe('cm-line-items: readonly', () => {
  it('a readonly control never blocks its form, as a native read-only input doesn\'t', async () => {
    const { li } = await mount(`<form><cm-line-items name="lines" readonly required value='[{"item":"Old line","quantity":0,"rate":10,"tax":18}]'></cm-line-items></form>`);
    expect(li.checkValidity()).toBe(true);
    expect(li.validity.valid).toBe(true);
    li.value = '[]'; await li.updateComplete;
    expect(li.checkValidity()).toBe(true); // required, no lines
    expect(li.closest('form')!.checkValidity()).toBe(true);
    li.readonly = false; await li.updateComplete;
    expect(li.checkValidity()).toBe(false); // editable again: required applies
  });

  // Server text that isn't a plain dot decimal (review-fix4 low 1): never drawn as ₹0.00 or 0%.
  const REJECTED = [
    { item: 'Good', quantity: 2, rate: 100, tax: 18 },
    { item: 'Bad rate', quantity: 1, rate: '1.200,50', tax: 18 },
    { item: 'Bad discount', quantity: 1, rate: 50, tax: 18, discount: '1,5' },
    { item: 'Bad quantity', quantity: 'zwei', rate: 10, tax: 18 },
  ];
  for (const lang of ['en-IN', 'de']) {
    it(`lang="${lang}": readonly shows a rejected rate, discount or quantity as given, an em dash for its amount, and a note that it is left out of the totals`, async () => {
      const { li, tot } = await mount(`<form><cm-line-items id="li" name="lines" readonly discount value='${esc(JSON.stringify(REJECTED))}'></cm-line-items></form>
        <cm-totals for="li"></cm-totals>`, lang);
      const cell = (row: number, c: string) => rows(li)[row].querySelector(`td.${c} .text, td.${c}.amt`)!.textContent!.replace(/[\s  ]+/g, ' ').trim();
      expect(cell(1, 'c-rate')).toBe('1.200,50');
      expect(cell(2, 'c-disc')).toBe('1,5');
      expect(cell(3, 'c-qty')).toBe('zwei');
      // The good line is still drawn as numbers in the page language.
      expect(cell(0, 'c-rate')).toMatch(lang === 'de' ? /100,00/ : /100\.00/);
      for (const r of [1, 2, 3]) {
        const amt = rows(li)[r].querySelector('td.c-amt')!;
        expect(amt.querySelector('[aria-hidden="true"]:not(.lab)')!.textContent).toBe('—');
        expect(amt.querySelector('.sr')!.textContent).toBe('Amount unavailable');
        expect(amt.textContent).not.toMatch(/0[.,]00/);
      }
      for (const r of rows(li).slice(1)) expect(r.textContent).not.toMatch(/₹\s?0[.,]00|(^|[^\d.,])0[.,]00\s?₹|(^|[^\d.,])0\s?%/);
      const note = sr(li).querySelector('.note')!;
      expect(note.textContent!.trim()).toBe('3 lines have a value that isn’t a number and are left out of the totals.');
      expect(sr(li).querySelector('table')!.getAttribute('aria-describedby')).toBe(note.id);
      // Still in the lines (owner decision), left out only of the totals and a following cm-totals.
      expect(li.lines.map((l) => l.item)).toEqual(['Good', 'Bad rate', 'Bad discount', 'Bad quantity']);
      expect(li.totals.subtotal).toBe(200);
      expect(tot.totals.subtotal).toBe(200);
      // Still outside constraint validation.
      expect(li.checkValidity()).toBe(true);
      expect(li.closest('form')!.checkValidity()).toBe(true);
    });
  }

  // Owner decision (fix6): the line stays in the submitted value with its text exactly as received, so a server
  // that syncs lines by id never loses it; only the totals leave it out.
  it('readonly keeps a rejected line in the form value, value and lines, with its original strings and id; totals leave it out', async () => {
    const given = [
      { id: 7, item: 'Good', quantity: 2, rate: 100, tax: 18 },
      { id: 'inv-8', item: 'Bad rate', code: '998316', quantity: 1, rate: '1.200,50', tax: 18 },
      { id: 9, item: 'Bad discount', quantity: 3, rate: 50, tax: 5, discount: '1,5' },
      { id: 10, item: 'Bad quantity', quantity: 'zwei', rate: 10, tax: 18 },
    ];
    const { li, tot } = await mount(`<form><cm-line-items id="li" name="lines" code-label="SAC" readonly value='${esc(JSON.stringify(given))}'></cm-line-items></form>
      <cm-totals for="li"></cm-totals>`);
    const posted = JSON.parse(new FormData(li.closest('form')!).get('lines') as string);
    expect(posted.map((l: { id: unknown }) => l.id)).toEqual([7, 'inv-8', 9, 10]);
    expect(posted[1]).toMatchObject({ id: 'inv-8', item: 'Bad rate', code: '998316', quantity: 1, rate: '1.200,50', tax: 18 });
    expect(posted[2]).toMatchObject({ id: 9, item: 'Bad discount', quantity: 3, rate: 50, tax: 5, discount: '1,5' });
    expect(posted[3]).toMatchObject({ id: 10, item: 'Bad quantity', quantity: 'zwei', rate: 10, tax: 18 });
    // No amount is made up for a line that can't be worked out.
    for (const l of posted.slice(1)) expect(l).not.toHaveProperty('amount');
    expect(posted[0]).toMatchObject({ id: 7, quantity: 2, rate: 100, amount: 200 });
    expect(JSON.parse(li.value)).toEqual(posted);
    expect(li.lines).toEqual(posted);
    // Round trip: setting the value back changes nothing.
    const json = li.value; li.value = json; await li.updateComplete;
    expect(JSON.parse(li.value)).toEqual(posted);
    // Totals: only the good line (₹200 at 18%), in the component and in a following cm-totals.
    expect(li.totals.subtotal).toBe(200);
    expect(li.totals.tax).toBe(36);
    expect(li.totals.total).toBe(236);
    await new Promise((r) => requestAnimationFrame(r)); await tot.updateComplete;
    expect(tot.totals.subtotal).toBe(200);
    expect(tot.totals.total).toBe(236);
    expect(li.totals.taxes.map((t) => t.rate)).toEqual([18]); // the 5% line is not counted
    expect(tot.totals.taxes.map((t) => t.rate)).toEqual([18]);
  });

  // Review fix5 low 3: without the discount column, a rejected discount had no cell, so the bad value couldn't be seen.
  it('readonly without `discount` shows the discount column when a line has rejected discount text, and only then', async () => {
    const { li } = await mount(`<cm-line-items readonly value='${esc(JSON.stringify(REJECTED))}'></cm-line-items>`);
    const heads = () => [...sr(li).querySelectorAll('thead th')].map((th) => th.textContent!.trim());
    expect(heads()).toContain('Discount');
    expect(rows(li)[2].querySelector('td.c-disc .text')!.textContent).toBe('1,5');
    // Every line has the cell, so the columns line up; lines without a discount leave it empty.
    for (const r of rows(li)) expect(r.querySelectorAll('td').length).toBe(heads().length);
    expect(rows(li)[0].querySelector('td.c-disc .text')!.textContent).toBe('');
    // Only rejected discount text brings the column: a rejected rate doesn't, nor a valid discount.
    li.value = JSON.stringify([REJECTED[0], REJECTED[1], { item: 'Valid discount', quantity: 1, rate: 50, tax: 18, discount: 10 }]); await li.updateComplete;
    expect(heads()).not.toContain('Discount');
    expect(sr(li).querySelector('td.c-disc')).toBeNull();
    // Editable mode follows `discount` only, as before.
    li.value = JSON.stringify(REJECTED); li.readonly = false; await li.updateComplete;
    expect(heads()).not.toContain('Discount');
  });

  it('the note is plural-aware: 1 line, 2 lines; none without rejected text', async () => {
    const { li } = await mount(`<cm-line-items readonly value='${esc(JSON.stringify(REJECTED.slice(0, 2)))}'></cm-line-items>`);
    expect(sr(li).querySelector('.note')!.textContent!.trim()).toBe('1 line has a value that isn’t a number and is left out of the totals.');
    li.value = JSON.stringify([REJECTED[1], REJECTED[3]]); await li.updateComplete;
    expect(sr(li).querySelector('.note')!.textContent!.trim()).toBe('2 lines have a value that isn’t a number and are left out of the totals.');
    li.value = JSON.stringify([REJECTED[0]]); await li.updateComplete;
    expect(sr(li).querySelector('.note')).toBeNull();
    expect(sr(li).querySelector('table')!.hasAttribute('aria-describedby')).toBe(false);
    // Localised through setStrings, like every other built-in string.
    setStrings({ lineItems: { amountUnavailable: 'Betrag nicht verfügbar', excluded: { one: '{count} Zeile ausgelassen.', other: '{count} Zeilen ausgelassen.' } } });
    li.value = JSON.stringify(REJECTED); await li.updateComplete;
    expect(sr(li).querySelector('.note')!.textContent!.trim()).toBe('3 Zeilen ausgelassen.');
    expect(rows(li)[1].querySelector('td.c-amt .sr')!.textContent).toBe('Betrag nicht verfügbar');
  });

  it('readonly with rejected text dispatches nothing', async () => {
    document.body.innerHTML = '<div lang="en-IN"></div>';
    const events: Event[] = [];
    const log = (e: Event) => events.push(e);
    document.addEventListener('cm-change', log);
    document.addEventListener('invalid', log, true);
    try {
      const { li } = await mount(`<form><cm-line-items name="lines" readonly discount value='${esc(JSON.stringify(REJECTED))}'></cm-line-items></form>`);
      li.reportValidity(); await li.updateComplete;
      expect(events).toEqual([]);
    } finally { document.removeEventListener('cm-change', log); document.removeEventListener('invalid', log, true); }
  });

  it('editable mode is unchanged: rejected text stays in its field, the line is in the lines and the form is invalid; no note', async () => {
    const { li } = await mount(`<form><cm-line-items name="lines" discount value='${esc(JSON.stringify(REJECTED))}'></cm-line-items></form>`);
    expect(field(li, 1, 'rate').value).toBe('1.200,50');
    expect(field(li, 2, 'discount').value).toBe('1,5');
    expect(field(li, 3, 'quantity').value).toBe('zwei');
    expect(li.lines.map((l) => l.item)).toEqual(['Good', 'Bad rate', 'Bad discount', 'Bad quantity']);
    expect(li.checkValidity()).toBe(false);
    expect(sr(li).querySelector('.note')).toBeNull();
    expect(sr(li).querySelector('td.c-amt .sr')).toBeNull();
  });
});

describe('cm-line-items: decimal-comma languages', () => {
  it('lang="de": numbers from the server keep their value, are shown with a decimal comma, and submit unchanged', async () => {
    const { li } = await mount(`<form><cm-line-items name="lines" discount value='[{"item":"Beratung","quantity":1.5,"rate":1200.5,"tax":18,"discount":2.5}]'></cm-line-items></form>`, 'de');
    expect(li.lines[0]).toMatchObject({ quantity: 1.5, rate: 1200.5, discount: 2.5 });
    expect(field(li, 0, 'quantity').value).toBe('1,5');
    expect(field(li, 0, 'rate').value).toBe('1200,5');
    expect(field(li, 0, 'discount').value).toBe('2,5');
    expect(li.lines[0].amount).toBe(1755.73); // 1.5 × 1200.5 = 1800.75, less 2.5%
    expect(JSON.parse(new FormData(li.closest('form')!).get('lines') as string)[0]).toMatchObject({ quantity: 1.5, rate: 1200.5 });
    expect(li.checkValidity()).toBe(true);
    // Typed in the field, the German way.
    const q = field(li, 0, 'quantity');
    q.value = '2,25'; q.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await li.updateComplete;
    expect(li.lines[0].quantity).toBe(2.25);
    expect(li.lines[0].rate).toBe(1200.5);
  });

  it('lang="de": numeric strings from the server (Django writes a Decimal as "1200.50") are read with a dot decimal', async () => {
    const { li } = await mount(`<form><cm-line-items name="lines" discount value='[{"item":"Beratung","quantity":"1.5","rate":"1200.50","tax":"18","discount":"2.5"}]'></cm-line-items></form>`, 'de');
    expect(li.lines[0]).toMatchObject({ quantity: 1.5, rate: 1200.5, discount: 2.5, tax: 18 });
    expect(field(li, 0, 'quantity').value).toBe('1,5');
    expect(field(li, 0, 'rate').value).toBe('1200,5');
    expect(li.lines[0].amount).toBe(1755.73);
    expect(JSON.parse(new FormData(li.closest('form')!).get('lines') as string)[0]).toMatchObject({ quantity: 1.5, rate: 1200.5 });
    // The lines property and a saved item, the same.
    li.lines = [{ item: 'Stunde', quantity: '2' as unknown as number, rate: '99.50' as unknown as number, tax: 19 }];
    await li.updateComplete;
    expect(li.lines[0]).toMatchObject({ quantity: 2, rate: 99.5 });
    li.itemOptions = [{ label: 'Lizenz', rate: '1200.50' as unknown as number, tax: '19' as unknown as number }];
    li.addLine(); await li.updateComplete;
    const item = field(li, 1, 'item');
    item.value = 'Lizenz'; item.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await li.updateComplete;
    expect(li.lines[1]).toMatchObject({ rate: 1200.5, tax: 19 });
    expect(field(li, 1, 'rate').value).toBe('1200,5');
    // Text that isn't a dot-decimal number stays text, and is shown as given.
    li.value = '[{"item":"X","quantity":1,"rate":"abc"}]';
    await li.updateComplete;
    expect(field(li, 0, 'rate').value).toBe('abc');
    expect(li.checkValidity()).toBe(false);
  });

  for (const lang of ['de', 'en-IN']) {
    it(`lang="${lang}": server strings are read only as plain dot decimals; "1.200,50" and "1,5" stay text and show the error`, async () => {
      const { li } = await mount(`<form><cm-line-items name="lines" value='[{"item":"A","quantity":1,"rate":" 1200.50 "},{"item":"B","quantity":1,"rate":"1.200,50"},{"item":"C","quantity":"1,5","rate":10}]'></cm-line-items></form>`, lang);
      expect(li.lines[0].rate).toBe(1200.5);
      expect(field(li, 1, 'rate').value).toBe('1.200,50');
      expect(field(li, 2, 'quantity').value).toBe('1,5');
      expect(li.checkValidity()).toBe(false);
      li.reportValidity(); await li.updateComplete;
      const msgs = [...sr(li).querySelectorAll('.msg')].map((m) => m.textContent);
      expect(msgs).toEqual(['Rate must be a number', expect.stringMatching(/quantity/i)]);
      // The lines property and a saved item: the same strict reading.
      li.lines = [{ item: 'D', quantity: 1, rate: '1,5' as unknown as number, tax: 18 }];
      await li.updateComplete;
      expect(field(li, 0, 'rate').value).toBe('1,5');
      expect(li.checkValidity()).toBe(false);
      li.itemOptions = [{ label: 'Lizenz', rate: '1.200,50' as unknown as number, tax: 18 }];
      const item = field(li, 0, 'item');
      item.value = 'Lizenz'; item.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      await li.updateComplete;
      expect(field(li, 0, 'rate').value).toBe('1,5'); // a saved rate that isn't a number doesn't fill the field
      // Typed input keeps the lenient reading of the page language.
      const rate = field(li, 0, 'rate');
      rate.value = lang === 'de' ? '1.200,50' : '1,200.50'; rate.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      await li.updateComplete;
      expect(li.lines[0].rate).toBe(1200.5);
      expect(li.checkValidity()).toBe(true);
    });
  }

  it('lang="de": a saved item\'s rate fills the field with a decimal comma and keeps its value', async () => {
    const { li } = await mount(`<cm-line-items item-options='[{"label":"Stunde","rate":99.5,"tax":19}]'></cm-line-items>`, 'de');
    const item = field(li, 0, 'item');
    item.value = 'Stunde'; item.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await li.updateComplete;
    expect(li.lines[0].rate).toBe(99.5);
    expect(field(li, 0, 'rate').value).toBe('99,5');
  });

  for (const lang of ['mr', 'ar-EG']) {
    it(`lang="${lang}": a server number is shown in Latin digits and stays editable; the language's own digits are read when typed`, async () => {
      const { li } = await mount(`<form><cm-line-items name="lines" value='[{"item":"Seva","quantity":2,"rate":1200.5,"tax":18},{"item":"Credit","quantity":1,"rate":-5,"tax":0}]'></cm-line-items></form>`, lang);
      const rate = field(li, 0, 'rate');
      expect(rate.value).toBe('1200.5');
      expect(field(li, 1, 'rate').value).toMatch(/^[\u200e\u200f\u061c]?-5$/); // Intl may put a direction mark before the minus
      // The person appends a digit to the rate as shown.
      rate.value += '5'; rate.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      await li.updateComplete;
      expect(li.lines[0].rate).toBe(1200.55);
      expect(li.checkValidity()).toBe(true);
      // Typing into the negative rate as shown (direction mark and all) keeps it a number.
      const neg = field(li, 1, 'rate');
      neg.value = `${neg.value}0`; neg.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      await li.updateComplete;
      expect(li.lines[1].rate).toBe(-50);
      // The language's own digits, typed.
      const digits = lang === 'mr' ? '१२.५' : '١٢٫٥';
      const q = field(li, 0, 'quantity');
      q.value = digits; q.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
      await li.updateComplete;
      expect(li.lines[0].quantity).toBe(12.5);
      expect(li.checkValidity()).toBe(true);
    });
  }

  for (const [lang, qty] of [['mr', '१२'], ['ar-EG', '١٢']]) {
    it(`readonly in lang="${lang}": the quantity is drawn in the language's own digits, like the rate and amount`, async () => {
      const { li } = await mount(`<cm-line-items readonly value='[{"item":"Seva","quantity":12,"rate":10,"tax":18}]'></cm-line-items>`, lang);
      const text = (sel: string) => sr(li).querySelector(sel)!.textContent!;
      expect(text('.c-qty .text')).toBe(qty);
      // Rate and amount use the same digits.
      expect(text('td.c-rate .text')).toContain(qty[0]);
      expect(text('td.c-amt')).toContain(qty[0]);
    });
  }

  it('readonly in lang="de" shows the quantity in German', async () => {
    const { li } = await mount(`<cm-line-items readonly value='[{"item":"Beratung","quantity":1.5,"rate":10,"tax":19}]'></cm-line-items>`, 'de');
    expect(sr(li).querySelector('.c-qty .text')!.textContent).toBe('1,5');
  });
});

describe('cm-line-items', () => {
  it('starts from the value attribute and works out each amount', async () => {
    const { li } = await mount(`<cm-line-items code-label="SAC" value='${esc(LINES)}'></cm-line-items>`);
    expect(rows(li)).toHaveLength(3);
    expect(field(li, 0, 'item').value).toBe('Retail analytics platform, December');
    expect(field(li, 0, 'code').value).toBe('998314');
    expect(rows(li).map((r) => r.querySelector('.c-amt span:last-child')!.textContent)).toEqual(['₹1,50,000.00', '₹74,000.00', '₹21,600.00']);
    expect(li.lines[0]).toMatchObject({ id: 7, item: 'Retail analytics platform, December', code: '998314', quantity: 1, rate: 150000, tax: 18, amount: 150000 });
    expect(li.totals.subtotal).toBe(245600);
  });

  it('submits the lines as one JSON value under its name, and form.reset() brings back the start', async () => {
    document.body.innerHTML = `<form lang="en-IN"><cm-line-items name="lines" value='${esc(LINES)}'></cm-line-items></form>`;
    const li = document.querySelector('cm-line-items') as CmLineItems;
    await li.updateComplete;
    const form = document.querySelector('form')!;
    const sent = JSON.parse(new FormData(form).get('lines') as string);
    expect(sent).toHaveLength(3);
    expect(sent[1]).toEqual({ item: 'Store dashboard set-up', quantity: 4, rate: 18500, tax: 18, code: '998313', amount: 74000 });
    field(li, 1, 'quantity').focus();
    await userEvent.keyboard('{Backspace}5');
    await li.updateComplete;
    expect(JSON.parse(new FormData(form).get('lines') as string)[1].quantity).toBe(5);
    form.reset();
    await li.updateComplete;
    expect(JSON.parse(new FormData(form).get('lines') as string)[1].quantity).toBe(4);
  });

  it('fires cm-change with the lines and totals as you type; a blank line is left out', async () => {
    const { li } = await mount('<cm-line-items></cm-line-items>');
    expect(rows(li)).toHaveLength(1);
    expect(li.value).toBe('[]');
    let detail: { lines: unknown[]; totals: { subtotal: number } } | null = null;
    li.addEventListener('cm-change', (e) => { detail = (e as CustomEvent).detail; });
    field(li, 0, 'item').focus();
    await userEvent.keyboard('Support hours');
    await userEvent.tab();
    await userEvent.keyboard('{Control>}a{/Control}3');
    await userEvent.tab();
    await userEvent.keyboard('1,800');
    await li.updateComplete;
    expect(detail!.lines).toEqual([{ item: 'Support hours', quantity: 3, rate: 1800, tax: 18, amount: 5400 }]);
    expect(detail!.totals.subtotal).toBe(5400);
  });

  it('Tab goes through each line\'s fields in order; Enter in the last field of the last line adds a line', async () => {
    const { li } = await mount(`<cm-line-items code-label="SAC" discount value='${esc(LINES)}'></cm-line-items>`);
    field(li, 0, 'item').focus();
    const order: string[] = [];
    for (let i = 0; i < 7; i++) { order.push(active(li)!.dataset.f ?? active(li)!.className); await userEvent.tab(); }
    expect(order).toEqual(['item', 'code', 'quantity', 'rate', 'tax', 'discount', 'del']);
    expect(active(li)!.dataset.f).toBe('item');
    expect(active(li)!.getAttribute('aria-label')).toBe('Item and description, line 2');
    field(li, 2, 'discount').focus();
    await userEvent.keyboard('{Enter}');
    await li.updateComplete;
    expect(rows(li)).toHaveLength(4);
    expect(active(li)).toBe(field(li, 3, 'item'));
    // Enter elsewhere adds nothing
    field(li, 1, 'discount').focus();
    await userEvent.keyboard('{Enter}');
    expect(rows(li)).toHaveLength(4);
  });

  it('removing a line moves focus to the next line\'s remove button, and Undo in the toast puts it back', async () => {
    const { li } = await mount(`<cm-line-items value='${esc(LINES)}'></cm-line-items>`);
    const del = sr(li).querySelector('tbody tr:nth-child(2) .del') as HTMLButtonElement;
    expect(del.getAttribute('aria-label')).toBe('Remove line 2');
    del.click();
    await li.updateComplete; await li.updateComplete;
    expect(rows(li)).toHaveLength(2);
    expect(active(li)).toBe(sr(li).querySelector('tbody tr:nth-child(2) .del'));
    expect(li.lines.map((l) => l.item)).toEqual(['Retail analytics platform, December', 'Support hours']);
    await new Promise((r) => setTimeout(r, 400)); // a new toast region waits before it shows its first toast
    const toast = document.querySelector('cm-toast') as HTMLElement & { message: string };
    expect(toast.message).toBe('Line 2 removed');
    const undo = toast.shadowRoot!.querySelector('button, cm-button') as HTMLElement;
    undo.click();
    await new Promise((r) => setTimeout(r, 50));
    await li.updateComplete;
    expect(li.lines.map((l) => l.item)).toEqual(['Retail analytics platform, December', 'Store dashboard set-up', 'Support hours']);
    expect(active(li)).toBe(field(li, 1, 'item'));
  });

  it('the last line removed sends focus to Add line; undo="off" removes without a toast', async () => {
    const { li } = await mount(`<cm-line-items undo="off" value='${esc(JSON.stringify([{ item: 'Courier', quantity: 1, rate: 420, tax: 18 }]))}'></cm-line-items>`);
    (sr(li).querySelector('.del') as HTMLButtonElement).click();
    await li.updateComplete; await li.updateComplete;
    expect(rows(li)).toHaveLength(0);
    expect(active(li)).toBe(sr(li).querySelector('.add'));
    expect(document.querySelector('cm-toast')).toBeNull();
  });

  it('shows localised messages for a quantity of 0 and a rate that is not a number, and blocks the submit', async () => {
    document.body.innerHTML = `<form lang="en-IN"><cm-line-items name="l"></cm-line-items><button>Save</button></form>`;
    const li = document.querySelector('cm-line-items') as CmLineItems;
    await li.updateComplete;
    field(li, 0, 'item').focus();
    await userEvent.keyboard('Courier');
    await userEvent.tab();
    await userEvent.keyboard('{Control>}a{/Control}0');
    await userEvent.tab();
    await userEvent.keyboard('abc');
    await userEvent.tab();
    await li.updateComplete;
    expect(li.checkValidity()).toBe(false);
    expect(li.validationMessage).toBe('Quantity must be more than 0');
    const msgs = [...sr(li).querySelectorAll('.msg')].map((m) => m.textContent);
    expect(msgs).toEqual(['Quantity must be more than 0', 'Rate must be a number']);
    expect(field(li, 0, 'rate').getAttribute('aria-invalid')).toBe('true');
    expect(field(li, 0, 'rate').getAttribute('aria-describedby')).toBe(sr(li).querySelectorAll('.msg')[1].id);
    let submitted = false;
    document.querySelector('form')!.addEventListener('submit', (e) => { submitted = true; e.preventDefault(); });
    (document.querySelector('form button') as HTMLButtonElement).click();
    expect(submitted).toBe(false);
    setStrings({ lineItems: { quantityPositive: 'La cantidad debe ser mayor que 0' } });
    await li.updateComplete;
    expect(sr(li).querySelector('.msg')!.textContent).toBe('La cantidad debe ser mayor que 0');
  });

  it('picking a saved item from its menu fills code, rate and tax', async () => {
    const opts = esc(JSON.stringify([{ label: 'Support hours', code: '998316', rate: 1800, tax: 18 }, { label: 'Printed brochure', code: '4911', rate: 85, tax: 12 }]));
    const { li } = await mount(`<cm-line-items code-label="HSN/SAC" item-options='${opts}'></cm-line-items>`);
    expect(sr(li).querySelector('datalist')).toBeNull();
    const menu = saved(li, 0);
    expect(menu.menuItems.map((m) => [m.label, m.detail])).toEqual([['Support hours', '998316'], ['Printed brochure', '4911']]);
    await choose(li, 0, 'Printed brochure');
    expect(li.lines).toEqual([{ item: 'Printed brochure', code: '4911', quantity: 1, rate: 85, tax: 12, amount: 85 }]);
    expect((field(li, 0, 'tax') as unknown as HTMLSelectElement).value).toBe('12');
  });

  it('tax rates come from tax-rates, named by tax-label', async () => {
    const { li } = await mount('<cm-line-items tax-rates="[0, 7.5, 20]" tax-label="VAT"></cm-line-items>', 'en-GB');
    const opts = [...sr(li).querySelectorAll('select option')].map((o) => o.textContent);
    expect(opts).toEqual(['VAT 0%', 'VAT 7.5%', 'VAT 20%']);
  });

  it('readonly shows the lines as text with no fields or buttons', async () => {
    const { li } = await mount(`<cm-line-items readonly code-label="SAC" value='${esc(LINES)}'></cm-line-items>`);
    expect(sr(li).querySelector('input, select, button')).toBeNull();
    expect(rows(li)[0].textContent).toContain('SAC 998314');
    expect(rows(li)[0].textContent).toContain('GST 18%');
  });

  it('a11y: a named table with column headings, each field named by column and line', async () => {
    const { li } = await mount(`<cm-line-items label="Invoice lines" value='${esc(LINES)}'></cm-line-items>`);
    const table = sr(li).querySelector('table')!;
    expect(table.getAttribute('aria-label')).toBe('Invoice lines');
    expect([...table.querySelectorAll('thead th')].map((t) => t.textContent!.trim())).toEqual(['Item and description', 'Qty', 'Rate', 'Tax', 'Amount', 'Actions']);
    expect(field(li, 2, 'rate').getAttribute('aria-label')).toBe('Rate, line 3');
    expect(field(li, 2, 'tax').getAttribute('aria-label')).toBe('Tax, line 3');
  });

  it('phone: each line is a stacked block with labels, inputs 16px on touch, and nothing scrolls sideways at 360px', async () => {
    await page.viewport(360, 740);
    try {
      const { li } = await mount(`<cm-line-items code-label="SAC" discount value='${esc(LINES)}'></cm-line-items>`);
      expect(getComputedStyle(rows(li)[0]).display).toBe('grid');
      expect(getComputedStyle(sr(li).querySelector('.lab')!).display).toBe('block');
      expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
      expect(li.getBoundingClientRect().width).toBeLessThanOrEqual(360);
      for (const r of rows(li)) expect(r.scrollWidth).toBeLessThanOrEqual(r.clientWidth + 1);
      const fontSize = getComputedStyle(field(li, 0, 'rate')).fontSize;
      expect(['14px', '16px']).toContain(fontSize);
      if (matchMedia('(pointer: coarse)').matches) expect(fontSize).toBe('16px');
    } finally { await page.viewport(1280, 800); }
  });

  it('numbers are right-aligned in tabular figures', async () => {
    const { li } = await mount(`<cm-line-items value='${esc(LINES)}'></cm-line-items>`);
    expect(getComputedStyle(field(li, 0, 'rate')).textAlign).toBe('end');
    expect(getComputedStyle(sr(li).querySelector('table')!).fontVariantNumeric).toContain('tabular-nums');
  });
});

describe('long item text (retainer lines)', () => {
  const LONG = 'Monthly retainer for December: store analytics, dashboard upkeep, two strategy calls, and priority support for the finance and operations teams';
  const LONG_LINES = JSON.stringify([{ item: LONG, quantity: 1, rate: 150000, tax: 18 }, { item: 'Support hours', quantity: 12, rate: 1800, tax: 18 }]);
  const widths = (li: CmLineItems) => ['c-qty', 'c-rate', 'c-tax', 'c-amt'].map((c) => Math.round(sr(li).querySelector(`th.${c}`)!.getBoundingClientRect().width));
  const noScrollbar = (el: HTMLElement) => {
    const cs = getComputedStyle(el), bw = parseFloat(cs.borderInlineStartWidth) + parseFloat(cs.borderInlineEndWidth);
    expect(el.offsetWidth - el.clientWidth - bw).toBe(0);
  };

  it('editable: the item field grows to show 140 characters in full, from one line, and number columns keep their widths', async () => {
    expect(LONG.length).toBeGreaterThanOrEqual(140);
    const { li } = await mount('<div style="width:900px"><cm-line-items value=\'[{"item":"Support hours","quantity":12,"rate":1800,"tax":18}]\'></cm-line-items></div>');
    const short = field(li, 0, 'item');
    expect(short.localName).toBe('textarea');
    const oneLine = short.getBoundingClientRect().height;
    expect(oneLine).toBe(field(li, 0, 'rate').getBoundingClientRect().height); // starts at one line, as tall as the other fields
    const before = widths(li);
    li.value = LONG_LINES; await li.updateComplete; await new Promise((r) => requestAnimationFrame(r));
    const ta = field(li, 0, 'item');
    expect(ta.value).toBe(LONG);
    expect(ta.scrollWidth).toBeLessThanOrEqual(ta.clientWidth);
    expect(ta.scrollHeight).toBeLessThanOrEqual(ta.clientHeight + 1); // nothing hidden below
    expect(ta.getBoundingClientRect().height).toBeGreaterThan(oneLine * 1.5);
    expect(getComputedStyle(ta).whiteSpace).toBe('pre-wrap');
    noScrollbar(ta);
    expect(widths(li)).toEqual(before);
    // The short line below stays one line.
    expect(field(li, 1, 'item').getBoundingClientRect().height).toBe(oneLine);
    // The item column takes the rest of the width.
    const table = sr(li).querySelector('table')!.getBoundingClientRect().width;
    expect(sr(li).querySelector('th.c-item')!.getBoundingClientRect().width).toBeGreaterThan(table / 3);
  });

  it('editable: typing grows the field; Enter in the item is a new line, submitted as typed', async () => {
    const { li } = await mount('<div style="width:900px"><form><cm-line-items name="lines"></cm-line-items></form></div>');
    const ta = field(li, 0, 'item');
    const oneLine = ta.getBoundingClientRect().height;
    ta.focus();
    await userEvent.keyboard('Retainer, December{Enter}Analytics and support');
    await li.updateComplete;
    expect(li.lines[0].item).toBe('Retainer, December\nAnalytics and support');
    expect(rows(li)).toHaveLength(1); // Enter added no line
    expect(new FormData(li.closest('form')!).get('lines')).toContain('Retainer, December\\nAnalytics and support');
    expect(ta.getBoundingClientRect().height).toBeGreaterThan(oneLine * 1.5);
    expect(ta.scrollHeight).toBeLessThanOrEqual(ta.clientHeight + 1);
    noScrollbar(ta);
  });

  it('with item-options the item is still the growing field, with a saved-items button at its end', async () => {
    const { li } = await mount(`<div style="width:900px"><cm-line-items item-options='[{"label":"Support hours","rate":1800}]' value='${esc(LONG_LINES)}'></cm-line-items></div>`);
    const ta = field(li, 0, 'item');
    expect(ta.localName).toBe('textarea');
    expect(ta.hasAttribute('list')).toBe(false);
    expect(sr(li).querySelector('datalist')).toBeNull();
    expect(ta.scrollHeight).toBeLessThanOrEqual(ta.clientHeight + 1);
    expect(ta.getBoundingClientRect().height).toBeGreaterThan(field(li, 0, 'rate').getBoundingClientRect().height * 1.5);
    // The button sits at the inline end of the item cell, beside the field, inside the cell.
    const b = savedButton(li, 0).getBoundingClientRect(), t = ta.getBoundingClientRect(), td = ta.closest('td')!.getBoundingClientRect();
    expect(b.left).toBeGreaterThanOrEqual(t.right - 1);
    expect(b.right).toBeLessThanOrEqual(td.right + 1);
    noScrollbar(ta);
  });

  // Without field-sizing (WebKit 18) the component sets each item field's height itself. The browsers here have
  // field-sizing, so these tests hide it (before the element is made: it checks once, when created).
  const withoutFieldSizing = () => {
    const supports = CSS.supports.bind(CSS) as (a: string, b?: string) => boolean;
    return vi.spyOn(CSS, 'supports').mockImplementation(((a: string, b?: string) => (a === 'field-sizing' ? false : b === undefined ? supports(a) : supports(a, b))) as typeof CSS.supports);
  };
  afterEach(() => { vi.restoreAllMocks(); });
  // Which item fields (by line, as they are when asked) had their height written since this was called.
  const styleWrites = (li: CmLineItems) => {
    const hit = new Set<Node>();
    const mo = new MutationObserver((recs) => recs.forEach((r) => hit.add(r.target)));
    mo.observe(sr(li), { subtree: true, attributes: true, attributeFilter: ['style'] });
    return () => {
      mo.takeRecords().forEach((r) => hit.add(r.target)); mo.disconnect();
      return [...sr(li).querySelectorAll('textarea')].map((t, i) => (hit.has(t) ? i : -1)).filter((i) => i >= 0);
    };
  };

  it('fallback: typing fits only the edited field; setting lines from code fits them all', async () => {
    withoutFieldSizing();
    const many = JSON.stringify([...Array(30)].map((_, i) => ({ item: i % 3 ? `Item ${i}` : LONG, quantity: 1, rate: 10, tax: 18 })));
    const { li } = await mount(`<div style="width:900px"><cm-line-items value='${esc(many)}'></cm-line-items></div>`);
    let done = styleWrites(li);
    field(li, 4, 'item').focus();
    await userEvent.keyboard(' more');
    await li.updateComplete; await new Promise((r) => requestAnimationFrame(r));
    expect(done()).toEqual([4]);
    const ta = field(li, 0, 'item');
    expect(ta.scrollHeight).toBeLessThanOrEqual(ta.clientHeight + 1); // the others still fit
    // From code: every field is fitted again (here the first becomes short, the second long).
    done = styleWrites(li);
    li.lines = li.lines.map((l, i) => ({ ...l, item: i === 1 ? LONG : i === 0 ? 'Short' : l.item }));
    await li.updateComplete; await new Promise((r) => requestAnimationFrame(r));
    expect(done().length).toBe(30);
    expect(field(li, 0, 'item').getBoundingClientRect().height).toBe(field(li, 0, 'rate').getBoundingClientRect().height);
    const second = field(li, 1, 'item');
    expect(second.scrollHeight).toBeLessThanOrEqual(second.clientHeight + 1);
    // A saved item chosen from the menu fits its own field.
    li.itemOptions = [{ label: LONG, rate: 5 }];
    await li.updateComplete;
    await choose(li, 2, LONG);
    await new Promise((r) => requestAnimationFrame(r));
    const third = field(li, 2, 'item');
    expect(third.value).toBe(LONG);
    expect(third.scrollHeight).toBeLessThanOrEqual(third.clientHeight + 1);
  });

  it('fallback: moved to another place in the page, it still refits when its width changes', async () => {
    withoutFieldSizing();
    const { li } = await mount(`<div id="a" style="width:900px"><cm-line-items value='${esc(LONG_LINES)}'></cm-line-items></div><div id="b" style="width:900px"></div>`);
    const frames = async () => { for (let i = 0; i < 3; i++) await new Promise((r) => requestAnimationFrame(r)); };
    await frames();
    // A move: disconnected and connected again, with no new render (fonts long loaded, so nothing else refits).
    vi.spyOn(document.fonts, 'ready', 'get').mockReturnValue(new Promise<FontFaceSet>(() => {}));
    document.getElementById('b')!.append(li);
    await frames();
    document.getElementById('b')!.style.width = '620px';
    await frames();
    const ta = field(li, 0, 'item');
    expect(ta.scrollHeight).toBeLessThanOrEqual(ta.clientHeight + 1); // no text hidden under the cut
    document.getElementById('b')!.style.width = '900px';
    await frames();
    expect(ta.scrollHeight).toBeLessThanOrEqual(ta.clientHeight + 1);
    expect(ta.clientHeight - ta.scrollHeight).toBeLessThan(4); // and no empty lines left from the narrow width
  });

  it('readonly: the item text wraps instead of being cut', async () => {
    const { li } = await mount(`<div style="width:900px"><cm-line-items readonly value='${esc(LONG_LINES)}'></cm-line-items></div>`);
    const text = sr(li).querySelector('tbody tr .c-item .text') as HTMLElement;
    expect(text.textContent).toBe(LONG);
    expect(text.scrollWidth).toBeLessThanOrEqual(text.clientWidth);
    const lineHeight = parseFloat(getComputedStyle(text).lineHeight);
    expect(text.clientHeight).toBeGreaterThan(lineHeight * 1.5);
    const td = text.closest('td')!;
    expect(td.scrollWidth).toBeLessThanOrEqual(td.clientWidth);
    expect(sr(li).querySelector('table')!.getBoundingClientRect().width).toBeLessThanOrEqual(900);
  });
});

describe('saved items (item-options): a menu beside the item field', () => {
  const OPTS = esc(JSON.stringify([
    { label: 'Support hours', code: '998316', rate: 1800, tax: 18 },
    { label: 'Printed brochure', code: '4911', rate: 85, tax: 12 },
    { label: 'Pen drive', rate: 450, tax: 18, description: '64 GB' },
  ]));
  const opened = (m: CmActionMenu) => m.open && !sr(m).querySelector<HTMLElement>('.pop')!.hidden;
  const focused = (m: CmActionMenu) => sr(m).activeElement as HTMLElement | null;

  it('names: one button per line, "Choose a saved item, line N", a menu button with named choices', async () => {
    const { li } = await mount(`<cm-line-items item-options='${OPTS}' value='[{"item":"A","quantity":1,"rate":5,"tax":0},{"item":"B","quantity":1,"rate":5,"tax":0}]'></cm-line-items>`);
    expect([0, 1].map((i) => savedButton(li, i).getAttribute('aria-label'))).toEqual(['Choose a saved item, line 1', 'Choose a saved item, line 2']);
    const b = savedButton(li, 0);
    expect(b.getAttribute('aria-haspopup')).toBe('menu');
    expect(b.getAttribute('aria-expanded')).toBe('false');
    expect(b.type).toBe('button');
    const m = saved(li, 0);
    expect(sr(m).querySelector('[role="menu"]')!.getAttribute('aria-label')).toBe('Choose a saved item, line 1');
    expect(choices(m).map((c) => c.textContent!.trim())).toEqual(['Support hours998316', 'Printed brochure4911', 'Pen drive']);
    // Translated through line items' strings.
    setStrings({ lineItems: { chooseSaved: 'Elegir un artículo guardado' } }, 'es');
    const { li: es } = await mount(`<cm-line-items item-options='${OPTS}'></cm-line-items>`, 'es');
    expect(savedButton(es, 0).getAttribute('aria-label')).toBe('Elegir un artículo guardado, line 1');
  });

  it('no button without item-options, in readonly, and a disabled one when disabled', async () => {
    let { li } = await mount('<cm-line-items></cm-line-items>');
    expect(sr(li).querySelector('cm-action-menu')).toBeNull();
    ({ li } = await mount(`<cm-line-items readonly item-options='${OPTS}' value='[{"item":"A","quantity":1,"rate":5,"tax":0}]'></cm-line-items>`));
    expect(sr(li).querySelector('cm-action-menu')).toBeNull();
    ({ li } = await mount(`<cm-line-items disabled item-options='${OPTS}'></cm-line-items>`));
    expect(savedButton(li, 0).disabled).toBe(true);
  });

  it('keyboard: Tab from the item reaches the button; arrows, Home/End and type-ahead move; Enter fills the line; focus returns to the button', async () => {
    const { li } = await mount(`<cm-line-items code-label="HSN/SAC" item-options='${OPTS}'></cm-line-items>`);
    const seen: string[] = [];
    document.addEventListener('cm-select', () => seen.push('cm-select'));
    li.addEventListener('cm-change', () => seen.push('cm-change'));
    field(li, 0, 'item').focus();
    await userEvent.keyboard('{Tab}');
    const m = saved(li, 0);
    expect(active(li)).toBe(m);
    expect(focused(m)).toBe(savedButton(li, 0));
    await userEvent.keyboard('{ArrowDown}'); await m.updateComplete;
    expect(opened(m)).toBe(true);
    expect(savedButton(li, 0).getAttribute('aria-expanded')).toBe('true');
    const label = () => focused(m)?.querySelector('.label')?.textContent;
    await new Promise((r) => requestAnimationFrame(r));
    expect(label()).toBe('Support hours');
    await userEvent.keyboard('{ArrowDown}'); await m.updateComplete;
    expect(label()).toBe('Printed brochure');
    await userEvent.keyboard('{End}'); await m.updateComplete;
    expect(label()).toBe('Pen drive');
    await userEvent.keyboard('{Home}'); await m.updateComplete;
    expect(label()).toBe('Support hours');
    await userEvent.keyboard('pr'); await m.updateComplete;
    expect(label()).toBe('Printed brochure');
    await userEvent.keyboard('{Enter}'); await li.updateComplete; await m.updateComplete;
    expect(opened(m)).toBe(false);
    expect(focused(m)).toBe(savedButton(li, 0));
    expect(li.lines).toEqual([{ item: 'Printed brochure', code: '4911', quantity: 1, rate: 85, tax: 12, amount: 85 }]);
    expect(field(li, 0, 'item').value).toBe('Printed brochure');
    expect(field(li, 0, 'rate').value).toBe('85');
    // The menu's own cm-select stays inside: the page hears cm-change, as it did for a datalist pick.
    expect(seen).toEqual(['cm-change']);
  });

  it('Escape closes the menu without changing the line, and focus returns to the button', async () => {
    const { li } = await mount(`<cm-line-items item-options='${OPTS}' value='[{"item":"Old","quantity":1,"rate":100,"tax":12}]'></cm-line-items>`);
    const m = saved(li, 0);
    savedButton(li, 0).focus();
    await userEvent.keyboard('{Enter}'); await m.updateComplete;
    expect(opened(m)).toBe(true);
    await userEvent.keyboard('{Escape}'); await m.updateComplete;
    expect(opened(m)).toBe(false);
    expect(focused(m)).toBe(savedButton(li, 0));
    expect(li.lines[0]).toMatchObject({ item: 'Old', rate: 100, tax: 12 });
  });

  it('pointer: a click opens it and a click on a choice fills the line (description too); a click outside closes it', async () => {
    // Outside: above the line items, so the open menu (below its button) can't cover it.
    const { li } = await mount(`<p id="out">Outside</p><cm-line-items item-options='${OPTS}'></cm-line-items>`);
    await choose(li, 0, 'Pen drive');
    expect(li.lines).toEqual([{ item: 'Pen drive', description: '64 GB', quantity: 1, rate: 450, tax: 18, amount: 450 }]);
    expect(focused(saved(li, 0))).toBe(savedButton(li, 0));
    const m = saved(li, 0);
    await userEvent.click(savedButton(li, 0)); await m.updateComplete;
    expect(opened(m)).toBe(true);
    await userEvent.click(document.getElementById('out')!); await m.updateComplete;
    expect(opened(m)).toBe(false);
    expect(li.lines[0].item).toBe('Pen drive');
  });

  it('line breaks survive editing and submitting with item-options set', async () => {
    const { li } = await mount(`<form><cm-line-items name="lines" item-options='${OPTS}' value='[{"item":"Retainer, December\\nAnalytics","quantity":1,"rate":100,"tax":18}]'></cm-line-items></form>`);
    const ta = field(li, 0, 'item');
    expect(ta.value).toBe('Retainer, December\nAnalytics');
    ta.focus(); ta.setSelectionRange(ta.value.length, ta.value.length);
    await userEvent.keyboard(' and support{Enter}Two calls');
    await li.updateComplete;
    expect(li.lines[0].item).toBe('Retainer, December\nAnalytics and support\nTwo calls');
    expect(JSON.parse(new FormData(li.closest('form')!).get('lines') as string)[0].item).toBe('Retainer, December\nAnalytics and support\nTwo calls');
    expect(rows(li)).toHaveLength(1);
  });

  it('a long list fits the window and draws no scrollbar', async () => {
    const many = esc(JSON.stringify([...Array(60)].map((_, i) => ({ label: `Saved item ${i + 1}`, rate: i + 1, tax: 18 }))));
    const { li } = await mount(`<cm-line-items item-options='${many}'></cm-line-items>`);
    const m = saved(li, 0);
    await userEvent.click(savedButton(li, 0)); await m.updateComplete;
    await new Promise((r) => requestAnimationFrame(r));
    const pop = sr(m).querySelector<HTMLElement>('.pop')!;
    const r = pop.getBoundingClientRect();
    expect(r.top).toBeGreaterThanOrEqual(0);
    expect(r.bottom).toBeLessThanOrEqual(innerHeight);
    expect(pop.scrollHeight).toBeGreaterThan(pop.clientHeight); // it scrolls ...
    const cs = getComputedStyle(pop);
    expect(pop.offsetWidth - pop.clientWidth - parseFloat(cs.borderInlineStartWidth) - parseFloat(cs.borderInlineEndWidth)).toBe(0); // ... with no scrollbar drawn
    await userEvent.keyboard('{End}'); await m.updateComplete;
    expect(focused(m)?.querySelector('.label')?.textContent).toBe('Saved item 60');
    await userEvent.keyboard('{Enter}'); await li.updateComplete;
    expect(li.lines[0]).toMatchObject({ item: 'Saved item 60', rate: 60 });
  });
});

describe('split: CGST and SGST', () => {
  const ONE = '[{"item":"Retainer","quantity":1,"rate":3001,"tax":5}]';
  it('5% on ₹3,001 intra-state: equal gives 75.03 / 75.03, remainder 75.03 / 75.02 and a total of ₹3,151.05', () => {
    const lines = [{ quantity: 1, rate: 3001, tax: 5 }];
    expect(computeTotals(lines, { supply: 'intra' }).taxes[0]).toMatchObject({ cgst: 75.03, sgst: 75.03, tax: 150.06 });
    expect(computeTotals(lines, { supply: 'intra', split: 'equal' }).total).toBe(3151.06);
    const r = computeTotals(lines, { supply: 'intra', split: 'remainder' });
    expect(r.taxes[0]).toMatchObject({ taxable: 3001, cgst: 75.03, sgst: 75.02, tax: 150.05 });
    expect(r).toMatchObject({ tax: 150.05, total: 3151.05 });
  });

  it('remainder rounds tax per line, sums it per rate, then splits', () => {
    // Three lines of ₹10.10 at 5%: 0.505 each → 0.51 per line, 1.53 at 5%: CGST 0.765 → 0.77, SGST 0.76.
    // Equal works on the sum (30.30 × 2.5% = 0.7575 → 0.76 each, 1.52).
    const lines = [...Array(3)].map(() => ({ quantity: 1, rate: 10.1, tax: 5 })).concat([{ quantity: 2, rate: 99.99, tax: 18 }]);
    const r = computeTotals(lines, { supply: 'intra', split: 'remainder' });
    expect(r.taxes[0]).toMatchObject({ rate: 5, taxable: 30.3, tax: 1.53, cgst: 0.77, sgst: 0.76 });
    // 199.98 × 18% = 35.9964 → 36.00 on the one line: CGST 18.00, SGST 18.00.
    expect(r.taxes[1]).toMatchObject({ rate: 18, taxable: 199.98, tax: 36, cgst: 18, sgst: 18 });
    expect(r).toMatchObject({ subtotal: 230.28, tax: 37.53, total: 267.81 });
    expect(computeTotals(lines, { supply: 'intra' }).taxes[0]).toMatchObject({ tax: 1.52, cgst: 0.76, sgst: 0.76 });
  });

  it('inter-state supply ignores split, and TDS is unchanged', () => {
    const lines = [...Array(3)].map(() => ({ quantity: 1, rate: 10.1, tax: 5 }));
    const eq = computeTotals(lines, { supply: 'inter', tdsRate: 10 });
    expect(computeTotals(lines, { supply: 'inter', split: 'remainder', tdsRate: 10 })).toEqual(eq);
    expect(eq.taxes[0]).toEqual({ rate: 5, taxable: 30.3, tax: 1.52 });
  });

  it('cm-totals and cm-line-items take split; a for-linked cm-totals uses its own', async () => {
    const { li, tot } = await mount(`<cm-line-items id="li" supply="intra" value='${ONE}'></cm-line-items>
      <cm-totals for="li" supply="intra" split="remainder"></cm-totals>`);
    expect(totalsText(tot)).toEqual(['Sub total=₹3,001.00', 'CGST 2.5%=₹75.03', 'SGST 2.5%=₹75.02', 'Total=₹3,151.05']);
    expect(li.totals.taxes[0]).toMatchObject({ cgst: 75.03, sgst: 75.03 }); // the line items' own split: equal
    li.setAttribute('split', 'remainder'); await li.updateComplete;
    expect(li.totals).toMatchObject({ tax: 150.05, total: 3151.05 });
    expect(li.totals.taxes[0]).toMatchObject({ cgst: 75.03, sgst: 75.02 });
    tot.split = 'equal'; await tot.updateComplete;
    expect(totalsText(tot)).toEqual(['Sub total=₹3,001.00', 'CGST 2.5%=₹75.03', 'SGST 2.5%=₹75.03', 'Total=₹3,151.06']);
    tot.supply = 'inter'; tot.split = 'remainder'; await tot.updateComplete;
    expect(totalsText(tot)).toEqual(['Sub total=₹3,001.00', 'IGST 5%=₹150.05', 'Total=₹3,151.05']);
  });
});

describe('split: console warnings', () => {
  const ONE = '[{"item":"Retainer","quantity":1,"rate":3001,"tax":5}]';
  afterEach(() => { vi.restoreAllMocks(); });
  const warns = () => {
    const spy = vi.spyOn(console, 'warn').mockImplementation(() => {});
    return () => spy.mock.calls.map((c) => String(c[0])).filter((m) => /split/.test(m));
  };

  it('a for-linked cm-totals and its cm-line-items with different split: one warning, none once they agree', async () => {
    const seen = warns();
    const { li, tot } = await mount(`<cm-line-items id="li" supply="intra" value='${ONE}'></cm-line-items>
      <cm-totals for="li" supply="intra" split="remainder"></cm-totals>`);
    expect(seen()).toEqual(['cm-totals: split="remainder" differs from split="equal" on the cm-line-items it follows (#li), so the totals in the line items\u2019 cm-change and `totals` can differ from the ones shown by a paisa. Set the same split on both.']);
    // Another edit with the same difference says nothing more.
    field(li, 0, 'quantity').focus();
    await userEvent.keyboard('{Control>}a{/Control}2');
    await li.updateComplete; await tot.updateComplete;
    expect(seen()).toHaveLength(1);
    // Made the same: nothing more.
    li.split = 'remainder'; await li.updateComplete;
    li.dispatchEvent(new CustomEvent('cm-change', { bubbles: true, detail: { lines: li.lines, totals: li.totals } }));
    await tot.updateComplete;
    expect(seen()).toHaveLength(1);
  });

  it('the same split on both (or neither): no warning', async () => {
    const seen = warns();
    await mount(`<cm-line-items id="li" split="remainder" value='${ONE}'></cm-line-items><cm-totals for="li" split="remainder"></cm-totals>`);
    await mount(`<cm-line-items id="li" value='${ONE}'></cm-line-items><cm-totals for="li" split="equal"></cm-totals>`);
    expect(seen()).toEqual([]);
  });

  it('an unknown split warns and works as equal, on both elements', async () => {
    const seen = warns();
    const { li, tot } = await mount(`<cm-line-items id="li" supply="intra" split="remaindr" value='${ONE}'></cm-line-items>
      <cm-totals for="li" supply="intra" split="Remainder"></cm-totals>`);
    expect(seen()).toEqual([
      'cm-line-items: split="remaindr" is not "equal" or "remainder"; it works as "equal".',
      'cm-totals: split="Remainder" is not "equal" or "remainder"; it works as "equal".',
    ]);
    expect(li.totals.taxes[0]).toMatchObject({ cgst: 75.03, sgst: 75.03 });
    expect(totalsText(tot)).toEqual(['Sub total=₹3,001.00', 'CGST 2.5%=₹75.03', 'SGST 2.5%=₹75.03', 'Total=₹3,151.06']);
  });
});

describe('cm-totals', () => {
  it('follows a cm-line-items with for=, IGST for inter-state supply, TDS and what you will receive', async () => {
    const { li, tot } = await mount(`<cm-line-items id="li" value='${esc(LINES)}'></cm-line-items>
      <cm-totals for="li" supply="inter" tds-rate="10" tds-label="194J" round></cm-totals>`);
    expect(totalsText(tot)).toEqual([
      'Sub total=₹2,45,600.00', 'IGST 18%=₹44,208.00', 'Round off=₹0.00', 'Total=₹2,89,808.00',
      'Customer will hold TDS 10% (194J)=−₹24,560.00', 'You will receive=₹2,65,248.00',
    ]);
    field(li, 2, 'quantity').focus();
    await userEvent.keyboard('{Control>}a{/Control}13');
    await li.updateComplete; await tot.updateComplete;
    expect(tot.totals.subtotal).toBe(247400);
  });

  it('intra-state supply splits each rate into CGST and SGST at half the rate', async () => {
    const { tot } = await mount(`<cm-totals supply="intra" lines='[{"quantity":3,"rate":33.33,"tax":18}]'></cm-totals>`);
    expect(totalsText(tot)).toEqual(['Sub total=₹99.99', 'CGST 9%=₹9.00', 'SGST 9%=₹9.00', 'Total=₹117.99']);
  });

  it('several rates: one line per rate with the amount it is worked out on; 0% has no tax line', async () => {
    const { tot } = await mount(`<cm-totals supply="inter" lines='[{"quantity":1,"rate":1000,"tax":5},{"quantity":2,"rate":500,"tax":18},{"quantity":1,"rate":200,"tax":0}]'></cm-totals>`);
    // "on ₹1,000.00" is a second line under the label
    expect(totalsText(tot)).toEqual(['Sub total=₹2,200.00', 'IGST 5%on ₹1,000.00=₹50.00', 'IGST 18%on ₹1,000.00=₹180.00', 'Total=₹2,430.00']);
  });

  it('a credit note: "on −₹1,000.00" is drawn like every other amount (isolated, neg) and heard with "minus"', async () => {
    const { tot } = await mount(`<cm-totals supply="inter" lines='[{"quantity":1,"rate":-1000,"tax":5},{"quantity":-2,"rate":500,"tax":18}]'></cm-totals>`);
    const ons = [...sr(tot).querySelectorAll('.on')];
    expect(ons).toHaveLength(2);
    for (const on of ons) {
      const shown = on.querySelector('[aria-hidden="true"]')!;
      expect(shown.classList.contains('mv')).toBe(true);
      expect(shown.classList.contains('neg')).toBe(true);
      expect(shown.textContent!.replace(/[\s  ]+/g, ' ')).toBe('−₹1,000.00');
      expect(on.querySelector('.sr')!.textContent).toMatch(/^minus /);
      expect(on.textContent!.startsWith('on ')).toBe(true);
    }
    // The amount it isolates is the same span the tax amount uses.
    expect(getComputedStyle(ons[0].querySelector('.mv')!).unicodeBidi).toBe(getComputedStyle(sr(tot).querySelector('dd .mv')!).unicodeBidi);
  });

  it('round off: rounds the total to the rupee; tax-label for other countries; subtotal and tax-rate without lines', async () => {
    const { tot } = await mount('<cm-totals subtotal="1000.4" tax-rate="20" tax-label="VAT" currency="GBP" round></cm-totals>', 'en-GB');
    expect(totalsText(tot)).toEqual(['Sub total=£1,000.40', 'VAT 20%=£200.08', 'Round off=−£0.48', 'Total=£1,200.00']);
    tot.taxLabel = ''; tot.supply = ''; await tot.updateComplete;
    expect(totalsText(tot)[1]).toBe('Tax 20%=£200.08');
  });

  it('round off is routine: never drawn in the critical tone, negative or not, but still heard with "minus"', async () => {
    const { tot } = await mount('<cm-totals subtotal="1000.4" tax-rate="20" tax-label="VAT" currency="GBP" round></cm-totals>', 'en-GB');
    const round = [...sr(tot).querySelectorAll('.row')].find((r) => r.querySelector('dt')!.textContent!.trim() === 'Round off')!;
    const shown = round.querySelector('dd [aria-hidden="true"]')!;
    expect(shown.textContent!.replace(/[\s\u00a0\u202f]+/g, ' ')).toBe('−£0.48');
    expect(shown.classList.contains('neg')).toBe(false);
    expect(getComputedStyle(shown).color).toBe(getComputedStyle(round.querySelector('dd')!).color);
    expect(round.querySelector('.sr')!.textContent).toMatch(/^minus /);
    // A credit note's negative amounts keep the critical tone.
    tot.subtotal = -1000.4; await tot.updateComplete;
    const all = [...sr(tot).querySelectorAll('.row')];
    const byLabel = (l: string) => all.find((r) => r.querySelector('dt')!.textContent!.trim().startsWith(l))!.querySelector('dd .mv')!;
    expect(byLabel('Sub total').classList.contains('neg')).toBe(true);
    expect(byLabel('Total').classList.contains('neg')).toBe(true);
    expect(byLabel('Round off').classList.contains('neg')).toBe(false); // +£0.48 on −£1,200.48
  });

  it('lines set from code fire no cm-change; the documented dispatch brings a for-linked cm-totals up to date', async () => {
    const { li, tot } = await mount(`<cm-line-items id="li" value='${esc(LINES)}'></cm-line-items><cm-totals for="li" supply="inter"></cm-totals>`);
    let fired = 0;
    li.addEventListener('cm-change', () => fired++);
    li.lines = [{ item: 'Support hours', quantity: 2, rate: 1000, tax: 18 }];
    li.value = JSON.stringify([{ item: 'Support hours', quantity: 1, rate: 1000, tax: 18 }]);
    await li.updateComplete; await tot.updateComplete;
    expect(fired).toBe(0);
    expect(tot.totals.subtotal).toBe(245600); // still the old lines
    // cm-totals' own lines don't count while `for` is set: the followed lines win.
    tot.lines = [{ quantity: 1, rate: 1000, tax: 18 }]; await tot.updateComplete;
    expect(tot.totals.subtotal).toBe(245600);
    // The snippet in the docs:
    li.dispatchEvent(new CustomEvent('cm-change', { bubbles: true, detail: { lines: li.lines, totals: li.totals } }));
    await tot.updateComplete;
    expect(tot.totals.subtotal).toBe(1000);
    // Without `for`, cm-totals' own lines are used.
    tot.for = ''; tot.lines = [{ quantity: 3, rate: 1000, tax: 18 }]; await tot.updateComplete;
    expect(tot.totals.subtotal).toBe(3000);
  });

  it('a bill: you hold the TDS and pay the rest', async () => {
    const { tot } = await mount('<cm-totals subtotal="108000" tax-rate="18" supply="intra" tds-rate="10" tds-label="194I" tds-by="you"></cm-totals>');
    expect(totalsText(tot).slice(-2)).toEqual(['You will hold TDS 10% (194I)=−₹10,800.00', 'You will pay=₹1,16,640.00']);
  });

  it('announces a changed total once, politely, after the typing stops', async () => {
    const { li, tot } = await mount(`<cm-line-items id="li" value='${esc(LINES)}'></cm-line-items><cm-totals for="li" supply="inter"></cm-totals>`);
    const live = sr(tot).querySelector('[role="status"]')!;
    expect(live.getAttribute('aria-live')).toBe('polite');
    expect(sr(tot).querySelectorAll('[aria-live]')).toHaveLength(1);
    expect(live.textContent).toBe('');
    field(li, 2, 'quantity').focus();
    await userEvent.keyboard('{Control>}a{/Control}1');
    await userEvent.keyboard('4');
    await tot.updateComplete;
    expect(live.textContent).toBe('');
    await new Promise((r) => setTimeout(r, 1200));
    await tot.updateComplete;
    expect(live.textContent).toBe('Total ₹2,94,056.00'); // 14 support hours: 2,49,200 + 18% IGST
  });

  it('localised labels, and the group is named', async () => {
    setStrings({ totals: { subtotal: 'Zwischensumme', total: 'Gesamt' } });
    const { tot } = await mount('<cm-totals subtotal="100" tax-rate="19" tax-label="MwSt." currency="EUR"></cm-totals>', 'de-DE');
    expect(totalsText(tot)).toEqual(['Zwischensumme=100,00 €', 'MwSt. 19 %=19,00 €', 'Gesamt=119,00 €']);
    expect(sr(tot).querySelector('[role="group"]')!.getAttribute('aria-label')).toBe('Totals');
  });
});
