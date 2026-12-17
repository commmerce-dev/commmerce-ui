// 1.32 finance: cm-ledger.
import { describe, it, expect, beforeEach, beforeAll, afterEach, afterAll } from 'vitest';
import { page } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import { resetStrings, setStrings } from '../src/index.js';
import type { CmLedger } from '../src/index.js';

const NB = ' ';
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
const mount = async (markup: string, attrs = 'lang="en-IN"', width = 960): Promise<CmLedger> => {
  document.body.innerHTML = `<div id="box" ${attrs} style="width:${width}px">${markup}</div>`;
  const el = document.querySelector('cm-ledger') as CmLedger;
  await el.updateComplete; await frame();
  return el;
};
const all = (el: Element, sel: string) => [...el.shadowRoot!.querySelectorAll(sel)] as HTMLElement[];
const one = (el: Element, sel: string) => el.shadowRoot!.querySelector(sel) as HTMLElement;
/** Text a screen reader gets: skips aria-hidden subtrees. */
const spoken = (n: Node): string => {
  if (n.nodeType === Node.TEXT_NODE) return n.textContent ?? '';
  if (!(n instanceof Element) || n.getAttribute('aria-hidden') === 'true') return '';
  return [...n.childNodes].map(spoken).join('');
};
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const bal = (tr: HTMLElement) => clean(spoken(tr.querySelector('.c-bal')!));

const ROWS = JSON.stringify([
  { date: '2026-11-03', description: 'NEFT from Bluepeak Foods LLP', detail: 'Invoice MRL/26-27/0141', in: 236000, status: 'matched' },
  { date: '2026-11-05', description: 'Brightline Office Rentals', detail: 'Rent, November · TDS 10% held', out: 108000, status: 'matched', href: '/txn/2' },
  { id: 'txn-3', date: '2026-11-30', description: 'Bank charges', out: 590, status: 'unmatched' },
  { date: '2026-12-02', description: 'NEFT from Northwind Retail Pvt Ltd', in: 212400, status: 'matched' },
  { date: '2026-12-04', description: 'Pixel & Co Design', out: 100000, balance: 1888030, status: 'matched' },
  { date: '2026-12-09', description: 'Razorpay settlement', in: 402300, status: 'unmatched' },
]);
const LEDGER = `<cm-ledger label="ICICI Current, November and December" rows='${ROWS}' opening='{"date":"2026-11-01","balance":1648210}' closing='{"date":"2026-12-15"}'></cm-ledger>`;

beforeAll(async () => {
  await page.viewport(1280, 800);
  const end = Date.now() + 10_000;
  while (!getComputedStyle(document.documentElement).getPropertyValue('--cm-fin-tax') && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
});
afterAll(async () => { await page.viewport(414, 896); });
beforeEach(() => { document.body.innerHTML = ''; resetStrings(); });
afterEach(() => resetStrings());

describe('cm-ledger: table semantics', () => {
  it('is a table named by its label, with column headings and a row heading per line', async () => {
    const el = await mount(LEDGER);
    const table = one(el, 'table');
    expect(table.getAttribute('aria-label')).toBe('ICICI Current, November and December');
    expect(one(el, 'caption').textContent).toBe('ICICI Current, November and December');
    expect(all(el, 'thead th').map((th) => th.textContent!.trim())).toEqual(['Date', 'Details', 'Money out', 'Money in', 'Balance', 'Status']);
    expect(all(el, 'thead th').every((th) => th.getAttribute('scope') === 'col')).toBe(true);
    const line = all(el, 'tr.line')[0];
    expect(line.querySelector('th')!.getAttribute('scope')).toBe('row');
    expect(line.querySelector('th')!.textContent).toBe('NEFT from Bluepeak Foods LLPInvoice MRL/26-27/0141');
    expect(getComputedStyle(line.querySelector('.detail')!).display).toBe('block');
    expect(line.querySelector('time')!.getAttribute('datetime')).toBe('2026-11-03');
    expect(line.querySelector('time')!.textContent).toBe('03 Nov');
  });

  it('opening and closing are emphasised edge rows; a month heading starts each month', async () => {
    const el = await mount(LEDGER);
    const bodies = all(el, 'tbody');
    expect(bodies).toHaveLength(2);
    expect(bodies.map((b) => b.querySelector('tr.month th')!.textContent)).toEqual(['November 2026', 'December 2026']);
    expect(bodies[0].querySelector('tr.month th')!.getAttribute('scope')).toBe('rowgroup');
    expect(bodies[0].querySelector('tr.month th')!.getAttribute('colspan')).toBe('6');
    const rows = all(el, 'tbody tr').map((tr) => tr.className.split(' ')[0]);
    expect(rows).toEqual(['month', 'edge', 'line', 'line', 'line', 'month', 'line', 'line', 'line', 'edge']);
    const opening = one(el, 'tr.edge.opening');
    expect(opening.querySelector('th')!.textContent).toBe('Opening balance');
    expect(getComputedStyle(opening.querySelector('th')!).fontWeight).toBe('600');
    expect(one(el, 'tr.edge.closing th').textContent).toBe('Closing balance');
  });

  it('group-by="none": one group, dates with the year', async () => {
    const el = await mount(LEDGER.replace('<cm-ledger ', '<cm-ledger group-by="none" '));
    expect(all(el, 'tbody')).toHaveLength(1);
    expect(all(el, 'tr.month')).toHaveLength(0);
    expect(all(el, 'tr.line')[0].querySelector('time')!.textContent).toBe('03 Nov 2026');
  });
});

describe('cm-ledger: balances', () => {
  it('computes the running balance from the opening; a line with its own balance resets it; closing follows', async () => {
    const el = await mount(LEDGER);
    const lines = all(el, 'tr.line');
    expect(lines.map(bal)).toEqual([
      '₹18,84,210.00', '₹17,76,210.00', '₹17,75,620.00', '₹19,88,020.00', '₹18,88,030.00', '₹22,90,330.00',
    ]);
    expect(bal(one(el, 'tr.edge.opening'))).toBe('₹16,48,210.00');
    expect(bal(one(el, 'tr.edge.closing'))).toBe('₹22,90,330.00');
  });

  it('money out and in sit in their columns, coloured, without a sign', async () => {
    const el = await mount(LEDGER);
    const [first, second] = all(el, 'tr.line');
    expect(clean(spoken(first.querySelector('.c-in')!))).toBe('₹2,36,000.00');
    expect(first.querySelector('.c-in')!.classList.contains('in')).toBe(true);
    expect(first.querySelector('.c-out')!.textContent!.trim()).toBe('');
    expect(clean(spoken(second.querySelector('.c-out')!))).toBe('₹1,08,000.00');
    expect(second.querySelector('.c-out')!.classList.contains('out')).toBe(true);
    expect(second.querySelector('th a')!.getAttribute('href')).toBe('/txn/2');
  });

  it('a negative balance reads "minus"; balance-sign="drcr" writes Dr / Cr; increases="out" counts the other way', async () => {
    const el = await mount(`<cm-ledger rows='[{"date":"2026-12-01","description":"Card spend","out":5000},{"date":"2026-12-05","description":"Payment","in":8000}]' opening='{"balance":0}'></cm-ledger>`);
    let lines = all(el, 'tr.line');
    expect(lines.map(bal)).toEqual(['minus ₹5,000.00', '₹3,000.00']);
    expect(lines[0].querySelector('.c-bal [aria-hidden="true"]:not(.lab)')!.textContent).toBe('−₹5,000.00');
    expect(lines[0].querySelector('.c-bal .neg')).not.toBeNull();
    el.increases = 'out'; await el.updateComplete;
    lines = all(el, 'tr.line');
    expect(lines.map(bal)).toEqual(['₹5,000.00', 'minus ₹3,000.00']);
  });

  it('amount-tone="none" draws money out and in in the text colour; a negative balance stays critical', async () => {
    const rows = `[{"date":"2026-12-01","description":"Invoice 101","out":5000},{"date":"2026-12-05","description":"Receipt","in":8000}]`;
    const toned = await mount(`<cm-ledger increases="out" rows='${rows}' opening='{"balance":0}'></cm-ledger>`);
    expect(toned.amountTone).toBe('auto');
    expect(toned.shadowRoot!.querySelector('tr.line .c-out')!.classList.contains('out')).toBe(true);
    expect(toned.shadowRoot!.querySelector('tr.line .c-in')!.classList.contains('in')).toBe(true);
    const plain = await mount(`<cm-ledger increases="out" amount-tone="none" rows='${rows}' opening='{"balance":0}'></cm-ledger>`);
    expect(plain.amountTone).toBe('none');
    const outCell = plain.shadowRoot!.querySelector('tr.line .c-out')!;
    const inCell = plain.shadowRoot!.querySelector('tr.line .c-in')!;
    expect(outCell.classList.contains('out')).toBe(false);
    expect(inCell.classList.contains('in')).toBe(false);
    const ink = getComputedStyle(plain.shadowRoot!.querySelector('tr.line th.desc')!).color;
    expect(getComputedStyle(outCell).color).toBe(ink);
    expect(getComputedStyle(inCell).color).toBe(ink);
    // The receipt takes the balance below zero (5,000 owed, 8,000 received): that balance keeps the critical colour.
    const lines = all(plain, 'tr.line');
    const neg = lines[1].querySelector('.c-bal .neg')!;
    expect(neg).not.toBeNull();
    expect(getComputedStyle(neg).color).not.toBe(ink);
    // The documented party statement: Dr / Cr balances and plain amounts together.
    const stmt = await mount(`<cm-ledger increases="out" balance-sign="drcr" amount-tone="none" rows='${rows}' opening='{"balance":0}'></cm-ledger>`);
    const sl = all(stmt, 'tr.line');
    expect(sl.map(bal)).toEqual(['₹5,000.00 debit', '₹3,000.00 credit']);
    expect(stmt.shadowRoot!.querySelector('tr.line .out, tr.line .in')).toBeNull();
  });

  it('normal-balance: a debit account (bank, customer) reads a positive balance Dr; a credit account (card, loan, vendor) reads what is owed Cr', async () => {
    // A card: spending raises what is owed (increases="out"), and what is owed is a credit balance.
    const card = await mount(`<cm-ledger increases="out" normal-balance="credit" balance-sign="drcr" rows='[{"date":"2026-12-01","description":"Card spend","out":5000},{"date":"2026-12-05","description":"Payment","in":8000}]' opening='{"balance":0}'></cm-ledger>`);
    let lines = all(card, 'tr.line');
    expect(lines.map(bal)).toEqual(['₹5,000.00 credit', '₹3,000.00 debit']);
    expect(lines[0].querySelector('.c-bal [aria-hidden="true"]:not(.lab)')!.textContent).toBe(`₹5,000.00${NB}Cr`);
    expect(lines[0].querySelector('.c-bal .neg')).toBeNull();
    // A vendor: bills (here in the "in" column, renamed "Billed") raise what you owe, which reads Cr.
    const vendor = await mount(`<cm-ledger in-label="Billed" out-label="Paid" normal-balance="credit" balance-sign="drcr" rows='[{"date":"2026-12-01","description":"Bill 7781","in":20000},{"date":"2026-12-05","description":"Payment","out":5000}]' opening='{"balance":0}'></cm-ledger>`);
    expect(all(vendor, 'tr.line').map(bal)).toEqual(['₹20,000.00 credit', '₹15,000.00 credit']);
    expect(vendor.normalBalance).toBe('credit');
    // A bank account or a customer: debit-normal (the default), so a positive balance is Dr.
    const bank = await mount(`<cm-ledger balance-sign="drcr" rows='[{"date":"2026-12-01","description":"Deposit","in":5000},{"date":"2026-12-05","description":"Rent","out":8000}]' opening='{"balance":0}'></cm-ledger>`);
    expect(bank.normalBalance).toBe('debit');
    lines = all(bank, 'tr.line');
    expect(lines.map(bal)).toEqual(['₹5,000.00 debit', '₹3,000.00 credit']);
    // The opening and closing edges read the same way.
    expect(bal(one(card, 'tr.edge.opening'))).toBe('₹0.00');
    card.closing = { balance: 1200 }; await card.updateComplete;
    expect(bal(one(card, 'tr.edge.closing'))).toBe('₹1,200.00 credit');
    // Without balance-sign="drcr", normal-balance changes nothing: the balance keeps its sign.
    card.balanceSign = 'auto'; await card.updateComplete;
    expect(all(card, 'tr.line').map(bal)).toEqual(['₹5,000.00', 'minus ₹3,000.00']);
  });

  it('a negative line amount (a reversal) keeps its minus, so the line agrees with its balance', async () => {
    const el = await mount(`<cm-ledger rows='[{"date":"2026-12-01","description":"Reversal of bank charges","out":-500},{"date":"2026-12-02","description":"Refund to customer","in":-200}]' opening='{"balance":1000}'></cm-ledger>`);
    const [rev, refund] = all(el, 'tr.line');
    expect(clean(spoken(rev.querySelector('.c-out')!))).toBe('minus ₹500.00');
    expect(rev.querySelector('.c-out [aria-hidden="true"]:not(.lab)')!.textContent).toBe('−₹500.00');
    expect(bal(rev)).toBe('₹1,500.00');
    expect(clean(spoken(refund.querySelector('.c-in')!))).toBe('minus ₹200.00');
    expect(bal(refund)).toBe('₹1,300.00');
  });

  it('without an opening, lines without a balance show none', async () => {
    const el = await mount(`<cm-ledger rows='[{"date":"2026-12-01","description":"A","out":5},{"date":"2026-12-02","description":"B","in":5,"balance":100},{"date":"2026-12-03","description":"C","in":5}]'></cm-ledger>`);
    expect(all(el, 'tr.line').map(bal)).toEqual(['', '₹100.00', '₹105.00']);
  });
});

describe('cm-ledger: status and action', () => {
  it('matched shows a dot and text; unmatched a "Find match" button that fires cm-row-action with the row and its id', async () => {
    const el = await mount(LEDGER);
    const lines = all(el, 'tr.line');
    expect(clean(spoken(lines[0].querySelector('.status')!))).toBe('Matched');
    expect(clean(spoken(lines[2].querySelector('.status')!))).toBe('Not matched, Find match');
    let detail: any = null;
    el.addEventListener('cm-row-action', (e) => { detail = (e as CustomEvent).detail; });
    const btn = lines[2].querySelector('button') as HTMLButtonElement;
    btn.focus();
    expect(el.shadowRoot!.activeElement).toBe(btn);
    btn.click();
    expect(detail.index).toBe(2);
    expect(detail.row.description).toBe('Bank charges');
    // The app's own id, as given (cm-data-table's cm-row-action has the same action, row and index).
    expect(detail.id).toBe('txn-3');
    expect(detail.row.id).toBe('txn-3');
    expect(detail.action).toBe('match');
    // Ids are kept as given: numbers stay numbers; a line without one has none.
    el.rows = [{ id: 42, description: 'A', out: 5, status: 'unmatched' }, { description: 'B', out: 5, status: 'unmatched' }] as any; await el.updateComplete;
    const [b42, bNone] = all(el, 'tr.line button') as HTMLButtonElement[];
    b42.click();
    expect(detail.id).toBe(42);
    bNone.click();
    expect(detail.id).toBeUndefined();
    expect(detail.index).toBe(1);
  });

  it('status-label and action-label rename; actionHref makes the action a link; no statuses, no column', async () => {
    const el = await mount(`<cm-ledger status-label="Match" action-label="Match it" rows='[{"date":"2026-12-01","description":"A","out":5,"status":"unmatched","actionHref":"/reconcile?line=1"}]'></cm-ledger>`);
    expect(all(el, 'thead th').at(-1)!.textContent).toBe('Match');
    const a = one(el, '.status a');
    expect(a.getAttribute('href')).toBe('/reconcile?line=1');
    expect(a.textContent).toBe('Match it');
    el.rows = [{ description: 'B', in: 5 }]; await el.updateComplete;
    expect(all(el, 'thead th')).toHaveLength(5);
  });
});

describe('cm-ledger: input, text, layout', () => {
  it('reads lines, opening and closing from a child <script type="application/json">', async () => {
    const el = await mount(`<cm-ledger><script type="application/json">{"opening":{"date":"2026-11-01","balance":1000},"rows":[{"date":"2026-11-02","description":"Deposit","in":500}],"closing":{"date":"2026-11-30"}}</script></cm-ledger>`);
    expect(all(el, 'tr.line')).toHaveLength(1);
    expect(bal(one(el, 'tr.edge.closing'))).toBe('₹1,500.00');
  });

  it('out-label / in-label rename the columns, e.g. Debit and Credit; built-in text is strings', async () => {
    setStrings({ ledger: { opening: 'Saldo inicial', date: 'Fecha', empty: 'Sin movimientos' } });
    const el = await mount(LEDGER.replace('<cm-ledger ', '<cm-ledger out-label="Debit" in-label="Credit" '));
    expect(all(el, 'thead th').map((th) => th.textContent!.trim()).slice(0, 4)).toEqual(['Fecha', 'Details', 'Debit', 'Credit']);
    expect(one(el, 'tr.edge.opening th').textContent).toBe('Saldo inicial');
    el.rows = []; el.opening = null; el.closing = null; await el.updateComplete;
    expect(one(el, '.empty').textContent).toBe('Sin movimientos');
  });

  it('the heading row sticks', async () => {
    const el = await mount(LEDGER);
    expect(getComputedStyle(one(el, 'thead th')).position).toBe('sticky');
  });

  it('at 360px: date and details on one line, amounts under them, nothing wider than the screen', async () => {
    await page.viewport(360, 740);
    const el = await mount(LEDGER, 'lang="en-IN"', 328);
    const line = all(el, 'tr.line')[1];
    const date = line.querySelector('.date')!.getBoundingClientRect(), desc = line.querySelector('.desc')!.getBoundingClientRect();
    const out = line.querySelector('.c-out')!.getBoundingClientRect(), b = line.querySelector('.c-bal')!.getBoundingClientRect();
    expect(Math.abs(date.top - desc.top)).toBeLessThan(2);
    expect(desc.left).toBeGreaterThan(date.left);
    expect(out.top).toBeGreaterThanOrEqual(desc.bottom - 1);
    expect(b.top).toBeGreaterThanOrEqual(out.bottom - 1); // the balance on its own line, so long amounts never collide
    expect(line.querySelector('.c-in')!.getBoundingClientRect().height).toBe(0); // the empty column is hidden
    expect(el.getBoundingClientRect().width).toBeLessThanOrEqual(328);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
    expect(one(el, 'table').getAttribute('role')).toBe('table');
    expect(line.getAttribute('role')).toBe('row');
    expect(clean(line.querySelector('.c-out .lab')!.textContent!)).toBe('Money out');
    await page.viewport(1280, 800);
  });

  it('RTL: the date column is at the right and amounts end at the left edge of their cells', async () => {
    const el = await mount(LEDGER, 'lang="en-IN" dir="rtl"');
    const line = all(el, 'tr.line')[0];
    expect(line.querySelector('.date')!.getBoundingClientRect().left).toBeGreaterThan(line.querySelector('.desc')!.getBoundingClientRect().left);
    expect(getComputedStyle(line.querySelector('.c-in')!).textAlign).toBe('end');
  });
});

describe('cm-ledger: narrow layout', () => {
  it('640px or less: a line with both amounts (a journal line) draws them one under the other, not on top of each other', async () => {
    const el = await mount(`<cm-ledger opening='{"balance":1000}' rows='[{"date":"2026-12-01","description":"Contra entry","out":300,"in":200},{"date":"2026-12-02","description":"Rent","out":100}]'></cm-ledger>`, 'lang="en-IN"', 360);
    const [both, one_] = all(el, 'tr.line');
    const o = both.querySelector('.c-out')!.getBoundingClientRect(), i = both.querySelector('.c-in')!.getBoundingClientRect();
    const b = both.querySelector('.c-bal')!.getBoundingClientRect();
    expect(o.height).toBeGreaterThan(0);
    expect(i.height).toBeGreaterThan(0);
    expect(i.top).toBeGreaterThanOrEqual(o.bottom);
    expect(b.top).toBeGreaterThanOrEqual(i.bottom);
    // A line with one amount is no taller than before: the empty cell takes no row or gap.
    const date = one_.querySelector('.date')!.getBoundingClientRect(), bal1 = one_.querySelector('.c-bal')!.getBoundingClientRect();
    const out1 = one_.querySelector('.c-out')!.getBoundingClientRect();
    expect(Math.round(bal1.top - out1.bottom)).toBe(2);
    expect(Math.round(out1.top - date.bottom)).toBe(2);
  });
});
