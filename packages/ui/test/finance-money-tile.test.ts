// 1.32 finance: cm-money-tile.
import { describe, it, expect, beforeEach, beforeAll, afterEach } from 'vitest';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import { resetStrings, setStrings } from '../src/index.js';
import type { CmMoneyTile } from '../src/index.js';

const NB = ' ';
const settle = async (root: ParentNode) => {
  for (let i = 0; i < 3; i++) {
    const all = [...root.querySelectorAll('*')] as any[];
    await Promise.all(all.map((e) => e.updateComplete));
    for (const e of all) if (e.shadowRoot) await Promise.all([...e.shadowRoot.querySelectorAll('*')].map((c: any) => c.updateComplete));
  }
};
const mount = async (markup: string, attrs = 'lang="en-IN"'): Promise<CmMoneyTile> => {
  document.body.innerHTML = `<div id="box" ${attrs} style="width:320px">${markup}</div>`;
  await settle(document.getElementById('box')!);
  return document.querySelector('cm-money-tile') as CmMoneyTile;
};
const shadow = (el: Element, sel: string) => el.shadowRoot!.querySelector(sel) as HTMLElement;
/** Text a screen reader gets from a node: skips aria-hidden subtrees, follows slots and shadow roots. */
const spoken = (n: Node): string => {
  if (n.nodeType === Node.TEXT_NODE) return n.textContent ?? '';
  if (!(n instanceof Element)) return '';
  if (n.getAttribute('aria-hidden') === 'true') return '';
  if (n instanceof HTMLSlotElement) { const a = n.assignedNodes(); return (a.length ? a : [...n.childNodes]).map(spoken).join(''); }
  return [...(n.shadowRoot ? n.shadowRoot.childNodes : n.childNodes)].map(spoken).join(' ');
};
const clean = (s: string) => s.replace(/\s+/g, ' ').trim();
const colour = (v: string) => { const p = document.createElement('i'); p.style.color = v; document.body.append(p); const c = getComputedStyle(p).color; p.remove(); return c; };

beforeAll(async () => {
  const end = Date.now() + 10_000;
  while (!getComputedStyle(document.documentElement).getPropertyValue('--cm-fin-bank') && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
});
beforeEach(() => { document.body.innerHTML = ''; resetStrings(); });
afterEach(() => resetStrings());

describe('cm-money-tile', () => {
  it('shows the label and a compact amount; screen readers hear the full amount', async () => {
    const el = await mount('<cm-money-tile label="Cash in banks" value="4030000" kind="bank" icon="building" hint="5 accounts · updated 9:40"></cm-money-tile>');
    const amount = shadow(el, '.value cm-amount') as any;
    expect(amount.text).toBe(`₹40.30${NB}L`);
    expect(clean(spoken(shadow(el, '.tile')))).toBe('Cash in banks ₹40,30,000.00 5 accounts · updated 9:40');
    expect(shadow(el, '.chip').getAttribute('aria-hidden')).toBe('true');
    expect(shadow(el, '.tile').tagName).toBe('DIV');
  });

  it('the kind colours the top edge and the chip', async () => {
    const el = await mount('<cm-money-tile label="Card dues" value="397000" kind="card" icon="credit-card"></cm-money-tile>');
    const tile = shadow(el, '.tile');
    expect(getComputedStyle(tile).borderTopColor).toBe(colour('var(--cm-fin-card)'));
    expect(getComputedStyle(tile).borderTopWidth).toBe('3px');
    expect(getComputedStyle(shadow(el, '.chip')).color).toBe(colour('var(--cm-chart-7)'));
    el.kind = 'nonsense' as any; await el.updateComplete;
    expect(getComputedStyle(tile).borderTopColor).toBe(colour('var(--cm-border-subtle)'));
  });

  it('with href the whole tile is one link named by the label and the amount', async () => {
    const el = await mount('<cm-money-tile label="Owed to you" value="1337000" kind="customer" href="/customers" hint="₹5.54 L overdue"></cm-money-tile>');
    const a = shadow(el, 'a.tile');
    expect(a.getAttribute('href')).toBe('/customers');
    expect(a.getAttribute('aria-labelledby')).toBe('label value');
    expect(a.getAttribute('aria-describedby')).toBe('foot');
    expect(clean(spoken(shadow(el, '#value')))).toBe('₹13,37,000.00');
    a.focus();
    expect(el.shadowRoot!.activeElement).toBe(a);
    el.href = 'javascript:alert(1)'; await el.updateComplete;
    expect(shadow(el, 'a')).toBeNull();
  });

  it('change and trend read like cm-metric, with sentiment', async () => {
    const el = await mount('<cm-money-tile label="Card dues" value="397000" change="+₹42,000" trend="up" trend-sentiment="negative"></cm-money-tile>');
    const ch = shadow(el, '.change');
    expect(ch.classList.contains('negative')).toBe(true);
    expect(clean(spoken(ch))).toBe('Up +₹42,000, bad');
    el.trend = 'down'; el.trendSentiment = 'auto'; await el.updateComplete;
    expect(clean(spoken(shadow(el, '.change')))).toBe('Down +₹42,000, bad');
    setStrings({ moneyTile: { down: 'Baisse {change}', bad: '{trend}, mauvais' } });
    el.requestUpdate(); await el.updateComplete;
    expect(clean(spoken(shadow(el, '.change')))).toBe('Baisse +₹42,000, mauvais');
  });

  it('tone and standard notation pass to the amount; a hint slot replaces the hint', async () => {
    const el = await mount('<cm-money-tile label="Overdue" value="-60420" tone="out" notation="standard"><span slot="hint"><b>3</b> bills</span></cm-money-tile>');
    await settle(el.shadowRoot!);
    const amount = shadow(el, 'cm-amount') as any;
    expect(amount.text).toBe('−₹60,420.00');
    expect(amount.tone).toBe('out');
    expect(shadow(el, '.hint').classList.contains('on')).toBe(true);
  });

  it('in en-US the amount uses the US short form', async () => {
    const el = await mount('<cm-money-tile label="Cash" value="4030000" currency="USD"></cm-money-tile>', 'lang="en-US"');
    expect((shadow(el, 'cm-amount') as any).text).toBe('$4M');
  });

  it('RTL: the chip sits at the right, before the label', async () => {
    const el = await mount('<cm-money-tile label="Loans left" value="4184000" kind="loan" icon="key"></cm-money-tile>', 'lang="en-IN" dir="rtl"');
    const chip = shadow(el, '.chip').getBoundingClientRect(), label = shadow(el, '.label').getBoundingClientRect();
    expect(chip.left).toBeGreaterThan(label.left);
    expect(getComputedStyle(shadow(el, '.tile')).textAlign).toBe('start');
  });
});
