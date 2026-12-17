// 1.32 finance: cm-report-table.
import { describe, it, expect, beforeEach, afterEach, beforeAll, afterAll } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import { resetStrings, setStrings } from '../src/index.js';
import type { CmReportTable } from '../src/index.js';

const PL = JSON.stringify([
  { label: 'Income', type: 'group' },
  { label: 'Sales of services', level: 2, values: [4826400, 3912800], href: '/ledger/4000' },
  { label: 'Northwind Retail Pvt Ltd', level: 3, values: [1384200, 1022000] },
  { label: 'Interest on deposits', level: 2, values: [38420, 41200] },
  { label: 'Total income', type: 'subtotal', values: [4864820, 3954000] },
  { label: 'Expenses', type: 'group', good: 'down' },
  { label: 'Salaries and PF', level: 2, values: [3624800, 3018400] },
  { label: 'Travel', level: 2, values: [96400, 118200] },
  { label: 'Depreciation', level: 2, values: [84000, 84000] },
  { label: 'New line', level: 2, values: [1000, 0] },
  { label: 'Total expenses', type: 'subtotal', values: [3806200, 3220600] },
  { label: 'Net profit', type: 'total', values: [1058620, -733400] },
]);
const COLS = '[{"label":"This year"},{"label":"Last year"}]';
const REPORT = `<cm-report-table label="Profit and loss" decimals="0" compare="0,1" columns='${COLS}' rows='${PL}'></cm-report-table>`;

const mount = async (markup: string, attrs = 'lang="en-IN"', width = 900): Promise<CmReportTable> => {
  document.body.innerHTML = `<div id="box" ${attrs} style="width:${width}px">${markup}</div>`;
  const el = document.querySelector('cm-report-table') as CmReportTable;
  await el.updateComplete;
  return el;
};
const all = (el: Element, sel: string) => [...el.shadowRoot!.querySelectorAll(sel)] as HTMLElement[];
const one = (el: Element, sel: string) => el.shadowRoot!.querySelector(sel) as HTMLElement;
const spoken = (n: Node): string => {
  if (n.nodeType === Node.TEXT_NODE) return n.textContent ?? '';
  if (!(n instanceof Element) || n.getAttribute('aria-hidden') === 'true') return '';
  return [...n.childNodes].map(spoken).join('');
};
const drawn = (n: Element) => [...n.querySelectorAll('[aria-hidden="true"]')].map((x) => x.textContent).join('') || n.textContent!.trim();
const row = (el: CmReportTable, label: string) => all(el, 'tbody tr').find((tr) => tr.querySelector('th')!.textContent!.trim() === label)!;

beforeAll(async () => { await page.viewport(1280, 800); });
afterAll(async () => { await page.viewport(414, 896); });
beforeEach(() => { document.body.innerHTML = ''; resetStrings(); });
afterEach(() => resetStrings());

describe('cm-report-table: structure', () => {
  it('a named table with column headings, a row heading per line and right-aligned tabular numbers', async () => {
    const el = await mount(REPORT);
    expect(one(el, 'table').getAttribute('aria-label')).toBe('Profit and loss');
    expect(all(el, 'thead th').map((t) => t.textContent!.trim())).toEqual(['Account', 'This year', 'Last year', 'Change']);
    expect(all(el, 'tbody th').every((t) => t.getAttribute('scope') === 'row')).toBe(true);
    const sales = row(el, 'Sales of services');
    const cell = sales.querySelectorAll('td')[0];
    expect(cell.textContent).toBe('₹48,26,400');
    expect(getComputedStyle(cell).textAlign).toBe('end');
    expect(getComputedStyle(one(el, 'table')).fontVariantNumeric).toContain('tabular-nums');
    expect(sales.querySelector('a')!.getAttribute('href')).toBe('/ledger/4000');
  });

  it('indents by level; subtotals have a rule above, the total a double rule below', async () => {
    const el = await mount(REPORT);
    const pad = (label: string) => parseFloat(getComputedStyle(row(el, label).querySelector('th')!).paddingInlineStart);
    expect(pad('Sales of services') - pad('Total income')).toBe(16);
    expect(pad('Northwind Retail Pvt Ltd') - pad('Total income')).toBe(32);
    const sub = getComputedStyle(row(el, 'Total income').querySelector('td')!);
    expect(sub.borderTopStyle).toBe('solid');
    expect(sub.fontWeight).toBe('600');
    const total = getComputedStyle(row(el, 'Net profit').querySelector('td')!);
    expect(total.borderBottomStyle).toBe('double');
    expect(total.borderBottomWidth).toBe('3px');
  });

  it('a negative value is drawn with U+2212 and read as "minus"', async () => {
    const el = await mount(REPORT);
    const cell = row(el, 'Net profit').querySelectorAll('td')[1];
    expect(drawn(cell)).toBe('−₹7,33,400');
    expect(spoken(cell)).toBe('minus ₹7,33,400');
  });
});

describe('cm-report-table: negative="parentheses"', () => {
  it('draws a negative value in brackets without the minus, still read as "minus"; the change column keeps its sign', async () => {
    const el = await mount(REPORT);
    el.negative = 'parentheses'; await el.updateComplete;
    expect(el.getAttribute('negative')).toBe('parentheses');
    const cell = row(el, 'Net profit').querySelectorAll('td')[1];
    expect(drawn(cell)).toBe('(₹7,33,400)');
    expect(spoken(cell)).toBe('minus ₹7,33,400');
    expect(row(el, 'Sales of services').querySelectorAll('td')[0].textContent).toBe('₹48,26,400');
    const change = row(el, 'Travel').querySelector('.chg [aria-hidden]')!.textContent!;
    expect(change.startsWith('−') || change.startsWith('+')).toBe(true);
  });
});

describe('cm-report-table: change column', () => {
  it('computes column 0 against column 1 and colours by the row\'s sentiment', async () => {
    const el = await mount(REPORT);
    const chg = (label: string) => row(el, label).querySelector('td.chg') as HTMLElement;
    expect(drawn(chg('Sales of services'))).toBe('+23.3%');
    expect(chg('Sales of services').classList.contains('good')).toBe(true);
    expect(spoken(chg('Sales of services'))).toBe('Up 23.3%, good');
    expect(drawn(chg('Interest on deposits'))).toBe('−6.7%');
    expect(chg('Interest on deposits').classList.contains('bad')).toBe(true);
    // Expenses: good is down, inherited from the group, and the subtotal reads like its group.
    expect(chg('Salaries and PF').classList.contains('bad')).toBe(true);
    expect(spoken(chg('Salaries and PF'))).toBe('Up 20.1%, bad');
    expect(chg('Travel').classList.contains('good')).toBe(true);
    expect(chg('Total expenses').classList.contains('bad')).toBe(true);
    expect(chg('Depreciation').classList.contains('flat')).toBe(true);
    expect(spoken(chg('Depreciation'))).toBe('No change');
    expect(spoken(chg('New line'))).toBe('No comparison');
    expect(chg('Income').textContent!.trim()).toBe('');
    expect(chg('Net profit').classList.contains('good')).toBe(true); // up from a loss
  });

  it('no compare, or an invalid one, adds no column', async () => {
    const el = await mount(REPORT.replace('compare="0,1"', 'compare="0,5"'));
    expect(all(el, 'thead th')).toHaveLength(3);
  });
});

describe('cm-report-table: collapsible groups', () => {
  it('a group heading is a button with aria-expanded and aria-controls; Enter and Space collapse and expand', async () => {
    const el = await mount(REPORT);
    const btn = row(el, 'Income').querySelector('button')!;
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect(btn.getAttribute('aria-controls')).toBe('r1 r2 r3'); // every line it hides
    const events: any[] = [];
    el.addEventListener('cm-toggle', (e) => events.push((e as CustomEvent).detail));
    btn.focus();
    await userEvent.keyboard('{Enter}');
    await el.updateComplete;
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    expect(row(el, 'Sales of services').hidden).toBe(true);
    expect(row(el, 'Northwind Retail Pvt Ltd').hidden).toBe(true);
    expect(row(el, 'Total income').hidden).toBe(false); // the subtotal stays
    expect(row(el, 'Salaries and PF').hidden).toBe(false);
    // The detail has `open`, like every other cm-toggle (accordion, action menu, nested list, setup guide).
    expect(events).toEqual([{ open: false, index: 0, row: expect.objectContaining({ label: 'Income', type: 'group' }) }]);
    await userEvent.keyboard(' ');
    await el.updateComplete;
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect(row(el, 'Sales of services').hidden).toBe(false);
  });

  it('collapsed: true starts a group closed; toggleGroup() opens it', async () => {
    const rows = JSON.parse(PL); rows[5].collapsed = true;
    const el = await mount(`<cm-report-table columns='${COLS}' rows='${JSON.stringify(rows)}'></cm-report-table>`);
    expect(row(el, 'Travel').hidden).toBe(true);
    el.toggleGroup(5); await el.updateComplete;
    expect(row(el, 'Travel').hidden).toBe(false);
  });
});

describe('cm-report-table: input, text, layout', () => {
  it('reads columns and rows from a child script', async () => {
    const el = await mount(`<cm-report-table decimals="0"><script type="application/json">{"columns":["FY 2026-27"],"rows":[{"label":"Cash","values":[4030000]}]}</script></cm-report-table>`);
    expect(all(el, 'thead th').map((t) => t.textContent!.trim())).toEqual(['Account', 'FY 2026-27']);
    expect(row(el, 'Cash').querySelector('td')!.textContent).toBe('₹40,30,000');
  });

  it('built-in text is strings; label-heading renames the first column', async () => {
    setStrings({ reportTable: { change: 'Variación', up: 'Sube {change}', good: '{trend}, bien' } });
    const el = await mount(REPORT.replace('<cm-report-table ', '<cm-report-table label-heading="Ledger" '));
    expect(all(el, 'thead th').map((t) => t.textContent!.trim())).toEqual(['Ledger', 'This year', 'Last year', 'Variación']);
    expect(spoken(row(el, 'Sales of services').querySelector('td.chg')!)).toBe('Sube 23.3%, bien');
  });

  it('en-US groups in thousands', async () => {
    const el = await mount(REPORT, 'lang="en-US"');
    expect(row(el, 'Sales of services').querySelector('td')!.textContent).toBe('₹4,826,400');
  });

  it('on a narrow screen it scrolls inside itself with the first column pinned; the page does not scroll sideways', async () => {
    await page.viewport(360, 740);
    const el = await mount(REPORT, 'lang="en-IN"', 328);
    const scroller = one(el, '.scroll');
    expect(scroller.scrollWidth).toBeGreaterThan(scroller.clientWidth);
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(360);
    const first = row(el, 'Travel').querySelector('th')!;
    expect(getComputedStyle(first).position).toBe('sticky');
    const before = first.getBoundingClientRect().left;
    scroller.scrollLeft = 120;
    await new Promise((r) => requestAnimationFrame(r));
    expect(Math.round(first.getBoundingClientRect().left)).toBe(Math.round(before));
    await page.viewport(1280, 800);
  });

  it('RTL: the label column is at the right, the chevron of a closed group points left', async () => {
    const el = await mount(REPORT, 'lang="en-IN" dir="rtl"');
    const tr = row(el, 'Travel');
    expect(tr.querySelector('th')!.getBoundingClientRect().left).toBeGreaterThan(tr.querySelector('td')!.getBoundingClientRect().left);
    el.toggleGroup(0); await el.updateComplete;
    const icon = row(el, 'Income').querySelector('cm-icon')!;
    icon.getAnimations().forEach((a) => a.finish());
    expect(getComputedStyle(icon).transform).not.toBe('none');
    const m = new DOMMatrixReadOnly(getComputedStyle(icon).transform);
    expect(Math.round(m.b)).toBe(1); // rotate(90deg)
  });
});

describe('cm-report-table: keyboard scrolling', () => {
  const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
  it('when the table is wider than its space, the scroller is a named region with a Tab stop, and the arrow keys scroll it', async () => {
    const el = await mount(`<cm-report-table label="Profit and loss" columns='["FY27","FY26","FY25","FY24"]'
      rows='[{"label":"A very long account name for a narrow screen","values":[123456789,123456789,123456789,123456789]}]'></cm-report-table>`, 'lang="en-IN"', 320);
    await frames(); await el.updateComplete;
    const scroll = el.shadowRoot!.querySelector('.scroll') as HTMLElement;
    expect(scroll.scrollWidth).toBeGreaterThan(scroll.clientWidth);
    expect(scroll.getAttribute('tabindex')).toBe('0');
    expect(scroll.getAttribute('role')).toBe('region');
    expect(scroll.getAttribute('aria-label')).toBe('Profit and loss');
    scroll.focus();
    expect(el.shadowRoot!.activeElement).toBe(scroll);
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}');
    await frames();
    expect(scroll.scrollLeft).toBeGreaterThan(0);
    // Wide enough again: no Tab stop, no region.
    (document.getElementById('box') as HTMLElement).style.width = '1200px';
    await frames(); await el.updateComplete;
    expect(scroll.hasAttribute('tabindex')).toBe(false);
    expect(scroll.hasAttribute('role')).toBe(false);
  });

  it('without a label, an overflowing scroller is still named: the built-in string region ("Report"), translatable', async () => {
    const wide = `<cm-report-table columns='["FY27","FY26","FY25","FY24"]'
      rows='[{"label":"A very long account name for a narrow screen","values":[123456789,123456789,123456789,123456789]}]'></cm-report-table>`;
    let el = await mount(wide, 'lang="en-IN"', 320);
    await frames(); await el.updateComplete;
    let scroll = el.shadowRoot!.querySelector('.scroll') as HTMLElement;
    expect(scroll.getAttribute('role')).toBe('region');
    expect(scroll.getAttribute('aria-label')).toBe('Report');
    expect(el.shadowRoot!.querySelector('table')!.hasAttribute('aria-label')).toBe(false); // the table itself stays as it was
    setStrings({ reportTable: { region: 'Informe' } }, 'es');
    el = await mount(wide, 'lang="es"', 320);
    await frames(); await el.updateComplete;
    scroll = el.shadowRoot!.querySelector('.scroll') as HTMLElement;
    expect(scroll.getAttribute('aria-label')).toBe('Informe');
  });
});
