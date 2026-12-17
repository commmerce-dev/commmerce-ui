// 1.32 finance: cm-amount and the shared money formatter (src/money.ts).
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import { resetStrings, setStrings } from '../src/index.js';
import type { CmAmount } from '../src/index.js';

const NB = ' ';
const mount = async (markup: string, lang = 'en-IN'): Promise<CmAmount> => {
  document.body.innerHTML = `<p id="box" lang="${lang}">${markup}</p>`;
  const el = document.querySelector('cm-amount') as CmAmount;
  await el.updateComplete;
  return el;
};
const drawn = (el: CmAmount) => el.shadowRoot!.querySelector('[part="value"]') as HTMLElement | null;
/** The colour class of the drawn amount (its other classes, `mv ltr`, keep it in its own LTR run). */
const tone = (el: CmAmount) => [...drawn(el)!.classList].filter((c) => c !== 'mv' && c !== 'ltr').join(' ');
const said = (el: CmAmount) => el.shadowRoot!.querySelector('.sr')?.textContent ?? '';

beforeEach(() => { document.body.innerHTML = ''; resetStrings(); });
afterEach(() => resetStrings());

describe('cm-amount: formatting', () => {
  it('writes rupees with Indian digit grouping in en-IN, and the drawn text is hidden from screen readers', async () => {
    const el = await mount('<cm-amount value="1245000"></cm-amount>');
    expect(drawn(el)!.textContent).toBe('₹12,45,000.00');
    expect(drawn(el)!.getAttribute('aria-hidden')).toBe('true');
    expect(said(el)).toBe('₹12,45,000.00');
    expect(el.text).toBe('₹12,45,000.00');
    expect(getComputedStyle(el).fontVariantNumeric).toContain('tabular-nums');
    expect(drawn(el)!.hasAttribute('title')).toBe(false); // full already
  });

  it('uses the language of the page: en-US groups in thousands', async () => {
    const el = await mount('<cm-amount value="1245000"></cm-amount>', 'en-US');
    expect(el.text).toBe('₹1,245,000.00');
  });

  it('compact in en-IN: lakh and crore with two decimals, below a lakh in full without paise', async () => {
    const el = await mount('<cm-amount value="1245000" notation="compact"></cm-amount>');
    expect(el.text).toBe(`₹12.45${NB}L`);
    el.value = 12000000; await el.updateComplete;
    expect(el.text).toBe(`₹1.20${NB}Cr`);
    el.value = 9999999; await el.updateComplete; // 99.99999 L rounds to 100.00 L: that is a crore
    expect(el.text).toBe(`₹1.00${NB}Cr`);
    el.value = 54200; await el.updateComplete;
    expect(el.text).toBe('₹54,200');
    el.decimals = 1; el.value = 4030000; await el.updateComplete;
    expect(el.text).toBe(`₹40.3${NB}L`);
  });

  it('compact reads and shows the full amount: screen readers never hear "L"', async () => {
    const el = await mount('<cm-amount value="1245000" notation="compact"></cm-amount>');
    expect(said(el)).toBe('₹12,45,000.00');
    expect(drawn(el)!.title).toBe('₹12,45,000.00');
  });

  it('compact in en-US uses the language\'s own short form', async () => {
    const el = await mount('<cm-amount value="1245000" notation="compact" currency="USD"></cm-amount>', 'en-US');
    expect(el.text).toBe('$1.2M');
    expect(said(el)).toBe('$1,245,000.00');
    el.value = 12000; await el.updateComplete;
    expect(el.text).toBe('$12K');
  });

  it('a negative amount is drawn with U+2212, in red, and read as "minus"', async () => {
    const el = await mount('<cm-amount value="-4184000" notation="compact"></cm-amount>');
    expect(el.text).toBe(`\u2212₹41.84${NB}L`);
    expect(el.text.startsWith('−₹')).toBe(true);
    expect(said(el)).toBe('minus ₹41,84,000.00');
    expect(tone(el)).toBe('critical');
    expect(getComputedStyle(drawn(el)!).color).not.toBe(getComputedStyle(document.getElementById('box')!).color);
  });

  it('an amount that rounds to zero has no sign', async () => {
    const el = await mount('<cm-amount value="-0.001"></cm-amount>');
    expect(el.text).toBe('₹0.00');
    expect(tone(el)).toBe('');
  });

  it('sign="always" adds + and "plus"; sign="never" drops the minus', async () => {
    const el = await mount('<cm-amount value="2500" sign="always"></cm-amount>');
    expect(el.text).toBe('+₹2,500.00');
    expect(said(el)).toBe('plus ₹2,500.00');
    el.value = -2500; await el.updateComplete;
    expect(el.text).toBe('−₹2,500.00');
    el.sign = 'never'; await el.updateComplete;
    expect(el.text).toBe('₹2,500.00');
    expect(said(el)).toBe('₹2,500.00');
  });

  it('sign="drcr": Dr after a positive balance, Cr after a negative one, read as debit and credit', async () => {
    const el = await mount('<cm-amount value="1200" sign="drcr"></cm-amount>');
    expect(el.text).toBe(`₹1,200.00${NB}Dr`);
    expect(said(el)).toBe('₹1,200.00 debit');
    el.value = -1200; await el.updateComplete;
    expect(el.text).toBe(`₹1,200.00${NB}Cr`);
    expect(said(el)).toBe('₹1,200.00 credit');
    expect(tone(el)).toBe(''); // a credit balance is not "bad"
    el.currency = ''; await el.updateComplete;
    expect(el.text).toBe(`1,200${NB}Cr`);
    el.decimals = 2; await el.updateComplete;
    expect(el.text).toBe(`1,200.00${NB}Cr`);
  });

  it('compact with sign="drcr" writes the full amount, so "Cr" only ever means credit, never crore', async () => {
    const el = await mount('<cm-amount value="-12000000" notation="compact" sign="drcr"></cm-amount>');
    expect(el.text).toBe(`₹1,20,00,000.00${NB}Cr`);
    expect(said(el)).toBe('₹1,20,00,000.00 credit');
    expect(drawn(el)!.hasAttribute('title')).toBe(false);
    el.value = 1245000; await el.updateComplete;
    expect(el.text).toBe(`₹12,45,000.00${NB}Dr`);
    el.sign = 'auto'; await el.updateComplete; // compact again without Dr/Cr
    expect(el.text).toBe(`₹12.45${NB}L`);
  });

  it('tone: in is green, out is red, none keeps the text colour', async () => {
    const el = await mount('<cm-amount value="2500" tone="in"></cm-amount>');
    expect(tone(el)).toBe('success');
    el.tone = 'out'; await el.updateComplete;
    expect(tone(el)).toBe('critical');
    el.tone = 'none'; el.value = -5; await el.updateComplete;
    expect(tone(el)).toBe('');
  });

  it('a foreign amount comes first, then its value in the book currency', async () => {
    const el = await mount('<cm-amount value="100320" original-value="1200" original-currency="USD" decimals="0"></cm-amount>');
    expect(el.text).toBe('$1,200.00 · ₹1,00,320');
    expect(said(el)).toBe('$1,200.00, ₹1,00,320');
  });

  it('empty, text or an unknown currency never throws', async () => {
    const el = await mount('<cm-amount></cm-amount>');
    expect(drawn(el)).toBeNull();
    el.setAttribute('value', '12,500'); await el.updateComplete;
    expect(el.value).toBe(12500);
    el.setAttribute('value', 'abc'); await el.updateComplete;
    expect(el.value).toBeNull();
    el.value = 10; el.currency = 'NOPE1'; await el.updateComplete;
    expect(el.text).toBe('10');
  });
});

describe('cm-amount: built-in text', () => {
  it('minus, Dr/Cr, lakh and crore are strings', async () => {
    setStrings({ amount: { minus: 'ऋण {amount}', debit: 'नाम', lakh: 'लाख' } });
    const el = await mount('<cm-amount value="-150000" notation="compact"></cm-amount>');
    expect(el.text).toBe(`−₹1.50${NB}लाख`);
    expect(said(el)).toBe('ऋण ₹1,50,000.00');
    el.sign = 'drcr'; el.value = 10; el.notation = 'standard'; await el.updateComplete;
    expect(el.text).toBe(`₹10.00${NB}नाम`);
    el.strings = { debit: 'D' }; await el.updateComplete;
    expect(el.text).toBe(`₹10.00${NB}D`);
  });
});

describe('finance: copying', () => {
  /** What selecting everything in el's shadow root (as a drag across it does) would copy. */
  const copied = (el: Element) => {
    const root = el.shadowRoot!;
    const first = root.firstElementChild!, last = root.lastElementChild!;
    const sel = getSelection()!;
    sel.setBaseAndExtent(first, 0, last, last.childNodes.length);
    const s = sel.toString();
    sel.removeAllRanges();
    return s.replace(/\s+/g, ' ').trim();
  };
  it('selecting an amount copies what is drawn, not the spoken copy as well', async () => {
    document.body.innerHTML = `<div lang="en-IN">
      <cm-amount value="-124500"></cm-amount>
      <cm-ledger opening='{"balance":-10}' rows='[{"date":"2026-12-01","description":"Rent","out":-5000}]'></cm-ledger>
      <cm-report-table compare="0,1" columns='["FY27","FY26"]' rows='[{"label":"Loss","values":[-1200,-1000]}]'></cm-report-table>
      <cm-money-tile label="Cash" value="5000" change="12%" trend="up"></cm-money-tile></div>`;
    const els = [...document.querySelectorAll('cm-amount, cm-ledger, cm-report-table, cm-money-tile')] as (HTMLElement & { updateComplete: Promise<unknown> })[];
    await Promise.all(els.map((e) => e.updateComplete));
    const [amount, ledger, report, tile] = els;
    expect(copied(amount)).toBe('−₹1,24,500.00');
    expect(copied(ledger)).not.toMatch(/minus/);
    expect(copied(ledger)).toContain('−₹5,000.00');
    expect(copied(report)).not.toMatch(/minus|Down/);
    expect(copied(report)).toContain('−₹1,200.00');
    expect(copied(tile)).not.toMatch(/Up 12%/);
  });
});
