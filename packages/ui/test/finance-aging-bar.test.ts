// 1.32 finance: cm-aging-bar.
import { describe, it, expect, beforeEach, beforeAll, afterEach } from 'vitest';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import { resetStrings, setStrings } from '../src/index.js';
import type { CmAgingBar } from '../src/index.js';

const NB = ' ';
const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
const mount = async (markup: string, attrs = 'lang="en-IN"', width = 560): Promise<CmAgingBar> => {
  document.body.innerHTML = `<div id="box" ${attrs} style="width:${width}px">${markup}</div>`;
  const el = document.querySelector('cm-aging-bar') as CmAgingBar;
  await el.updateComplete; await frame(); await el.updateComplete;
  return el;
};
const shadow = (el: Element, sel: string) => el.shadowRoot!.querySelector(sel) as HTMLElement;
const all = (el: Element, sel: string) => [...el.shadowRoot!.querySelectorAll(sel)] as HTMLElement[];
const RECV = '[783000, 54200, 212000, 118000, 169360]';

beforeAll(async () => {
  const end = Date.now() + 10_000;
  while (!getComputedStyle(document.documentElement).getPropertyValue('--cm-fin-customer') && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
});
beforeEach(() => { document.body.innerHTML = ''; resetStrings(); });
afterEach(() => resetStrings());

describe('cm-aging-bar', () => {
  it('is one image whose text names every bucket in full and the total', async () => {
    const el = await mount(`<cm-aging-bar label="Owed to you" kind="customer" buckets='${RECV}'></cm-aging-bar>`);
    const bar = shadow(el, '.bar');
    expect(bar.getAttribute('role')).toBe('img');
    expect(bar.getAttribute('aria-label')).toBe('Owed to you: Not due ₹7,83,000.00, 1–30 days ₹54,200.00, 31–60 days ₹2,12,000.00, 61–90 days ₹1,18,000.00, Over 90 days ₹1,69,360.00. Total ₹13,36,560.00');
  });

  it('segments are as wide as their share, in order, the last in red', async () => {
    const el = await mount(`<cm-aging-bar kind="customer" buckets='${RECV}'></cm-aging-bar>`);
    const segs = all(el, '.seg');
    expect(segs).toHaveLength(5);
    const w = segs.map((s) => s.getBoundingClientRect().width);
    expect(w[0] / w[1]).toBeCloseTo(783000 / 54200, 0);
    expect(segs[4].style.background).toContain('--cm-text-critical');
    expect(segs[0].style.background).toContain('24%');
    expect(segs[3].style.background).toContain('60%');
    // ordered start to end in LTR
    expect(segs[0].getBoundingClientRect().left).toBeLessThan(segs[4].getBoundingClientRect().left);
  });

  it('a segment shows its compact amount only when it fits', async () => {
    const el = await mount(`<cm-aging-bar kind="customer" buckets='${RECV}'></cm-aging-bar>`);
    const segs = all(el, '.seg');
    expect(segs[0].textContent).toBe(`₹7.83${NB}L`);
    expect(segs[1].textContent).toBe(''); // ₹54,200 in a ~22px segment
    for (const s of segs) if (s.textContent) expect(s.scrollWidth).toBeLessThanOrEqual(s.clientWidth + 1);
    expect(segs[1].title).toBe('1–30 days ₹54,200.00');
  });

  it('the legend lists every bucket compact, the late one in red; it is hidden from screen readers (the image says it all)', async () => {
    const el = await mount(`<cm-aging-bar kind="vendor" buckets='[{"label":"Not due","value":460000},{"label":"1–30","value":42000},{"label":"31–60","value":18420},{"label":"61–90","value":0},{"label":"90+ days","value":0}]'></cm-aging-bar>`);
    const legend = shadow(el, '.legend');
    expect(legend.getAttribute('aria-hidden')).toBe('true');
    expect(all(el, '.legend .name').map((n) => n.textContent!.trim())).toEqual(['Not due', '1–30', '31–60', '61–90', '90+ days']);
    expect(all(el, '.legend .amt').map((n) => n.textContent)).toEqual([`₹4.60${NB}L`, '₹42,000', '₹18,420', '₹0', '₹0']);
    expect(all(el, '.amt.late')).toHaveLength(0); // nothing over 90 days
    expect(all(el, '.seg')).toHaveLength(3); // zero buckets draw no segment
  });

  it('compact: a slim bar, no labels, no legend; legend="false" hides it otherwise', async () => {
    const el = await mount(`<cm-aging-bar compact kind="customer" buckets='${RECV}'></cm-aging-bar>`);
    expect(Math.round(shadow(el, '.bar').getBoundingClientRect().height)).toBe(12);
    expect(shadow(el, '.legend')).toBeNull();
    expect(all(el, '.seg').every((s) => s.textContent === '')).toBe(true);
    el.compact = false; el.setAttribute('legend', 'false'); await el.updateComplete;
    expect(shadow(el, '.legend')).toBeNull();
    el.removeAttribute('legend'); await el.updateComplete;
    expect(shadow(el, '.legend')).not.toBeNull();
  });

  it('a net negative bucket (an advance) counts in the spoken total, as it is listed; widths ignore it', async () => {
    const el = await mount(`<cm-aging-bar label="Owed to you" buckets='[{"label":"Not due","value":5000},{"label":"1–30 days","value":-1200},{"label":"Over 30 days","value":2000}]'></cm-aging-bar>`);
    expect(shadow(el, '.bar').getAttribute('aria-label')).toBe('Owed to you: Not due ₹5,000.00, 1–30 days minus ₹1,200.00, Over 30 days ₹2,000.00. Total ₹5,800.00');
    const segs = all(el, '.seg');
    expect(segs).toHaveLength(2);
    const [a, b] = segs.map((s) => s.getBoundingClientRect().width);
    expect(a / b).toBeCloseTo(5000 / 2000, 0);
    // Only credits: nothing to draw, but the text still says what is there.
    const credit = await mount('<cm-aging-bar label="Owed to you" buckets="[0, -300]"></cm-aging-bar>');
    expect(shadow(credit, '.bar').getAttribute('aria-label')).toBe('Owed to you: Not due ₹0.00, 1–30 days minus ₹300.00. Total minus ₹300.00');
    expect(all(credit, '.seg')).toHaveLength(0);
  });

  it('all zero reads "Nothing outstanding"', async () => {
    const el = await mount('<cm-aging-bar label="You owe" buckets="[0,0,0,0,0]"></cm-aging-bar>');
    expect(shadow(el, '.bar').getAttribute('aria-label')).toBe('You owe: Nothing outstanding');
    expect(all(el, '.seg')).toHaveLength(0);
  });

  it('en-US amounts use the US short form', async () => {
    const el = await mount(`<cm-aging-bar currency="USD" buckets='[12000, 3400]'></cm-aging-bar>`, 'lang="en-US"');
    expect(all(el, '.legend .amt').map((n) => n.textContent)).toEqual(['$12K', '$3.4K']);
    expect(shadow(el, '.bar').getAttribute('aria-label')).toBe('Not due $12,000.00, 1–30 days $3,400.00. Total $15,400.00');
  });

  it('bucket names are strings', async () => {
    setStrings({ agingBar: { notDue: 'देय नहीं', summaryNoLabel: '{buckets}; कुल {total}' } });
    const el = await mount('<cm-aging-bar buckets="[100, 50]"></cm-aging-bar>');
    expect(shadow(el, '.bar').getAttribute('aria-label')).toBe('देय नहीं ₹100.00, 1–30 days ₹50.00; कुल ₹150.00');
  });

  it('RTL: the first bucket starts at the right', async () => {
    const el = await mount(`<cm-aging-bar kind="customer" buckets='${RECV}'></cm-aging-bar>`, 'lang="en-IN" dir="rtl"');
    const segs = all(el, '.seg');
    expect(segs[0].getBoundingClientRect().left).toBeGreaterThan(segs[4].getBoundingClientRect().left);
    const names = all(el, '.legend li');
    expect(names[0].getBoundingClientRect().left).toBeGreaterThan(names[1].getBoundingClientRect().left);
  });
});
