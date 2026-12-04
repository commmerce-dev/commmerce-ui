import { describe, it, expect, beforeAll, beforeEach } from 'vitest';
import { userEvent } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import type { CmChart, CmDonutChart, CmBarList } from '../src/index.js';

const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
async function mount<T extends HTMLElement>(markup: string, sel: string, width = 600): Promise<T> {
  document.body.innerHTML = `<div style="width:${width}px">${markup}</div>`;
  const el = document.querySelector(sel) as T & { updateComplete: Promise<unknown> };
  await el.updateComplete; await frames(); await el.updateComplete;
  return el;
}
const $ = (el: Element, sel: string) => el.shadowRoot!.querySelector(sel) as HTMLElement;
const $$ = (el: Element, sel: string) => [...el.shadowRoot!.querySelectorAll(sel)] as HTMLElement[];
const color = (el: Element) => getComputedStyle(el).fill;
const settle = async (el: { updateComplete: Promise<unknown> }) => { await el.updateComplete; await frames(); await el.updateComplete; };

beforeAll(async () => {
  const end = Date.now() + 10_000;
  while (!getComputedStyle(document.documentElement).getPropertyValue('--cm-chart-1') && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
});

const WEEK = `labels='["Mon","Tue","Wed","Thu","Fri","Sat","Sun"]'`;
const TWO = `series='[{"name":"Online store","values":[12,18,9,22,30,26,14]},{"name":"Point of sale","values":[4,6,5,8,7,11,9]}]'`;

describe('cm-chart', () => {
  it('bar: one bar per series per label, 24px at most, rounded at the value end, grown from the zero line', async () => {
    const el = await mount<CmChart>(`<cm-chart type="bar" label="Orders, last 7 days" ${WEEK} ${TWO}></cm-chart>`, 'cm-chart');
    const bars = $$(el, 'path.bar');
    expect(bars.length).toBe(14);
    const r = bars.map((b) => b.getBoundingClientRect());
    expect(Math.max(...r.map((x) => x.width))).toBeLessThanOrEqual(24.1); // Firefox rounds the box up by a hair
    // Same series, bigger value, taller bar; all bars end on the same baseline.
    expect(r[8].height).toBeGreaterThan(r[0].height); // Fri online (30) vs Mon online (12)
    expect(new Set(r.map((x) => Math.round(x.bottom))).size).toBe(1);
    const zero = $(el, 'line.zero').getBoundingClientRect();
    expect(Math.abs(r[0].bottom - zero.top)).toBeLessThan(1.5);
    // Series colours come from the chart tokens, in order.
    const c1 = getComputedStyle(document.documentElement).getPropertyValue('--cm-chart-1').trim();
    expect(color(bars[0])).toBe(hexToRgb(c1));
    expect(color(bars[1])).not.toBe(color(bars[0]));
    expect(bars[0].getAttribute('d')).toContain('Q'); // rounded data end
  });

  it('stacked: one bar per label with the series on top of each other and a 2px gap between parts', async () => {
    const el = await mount<CmChart>(`<cm-chart type="bar" stacked label="Orders" ${WEEK} ${TWO}></cm-chart>`, 'cm-chart');
    const bars = $$(el, 'path.bar');
    expect(bars.length).toBe(14);
    const [low, high] = [bars[0].getBoundingClientRect(), bars[1].getBoundingClientRect()];
    expect(Math.round(low.left)).toBe(Math.round(high.left));
    expect(low.top - high.bottom).toBeGreaterThanOrEqual(1.5);
    expect(low.top - high.bottom).toBeLessThanOrEqual(2.5);
    // Only the top part is rounded.
    expect(bars[0].getAttribute('d')).not.toContain('Q');
    expect(bars[1].getAttribute('d')).toContain('Q');
  });

  it('axis ticks are round numbers from zero, compact from 10,000, and currency follows `currency`', async () => {
    const el = await mount<CmChart>(`<cm-chart label="Sales" format="currency" currency="USD" labels="A,B,C" series='[{"name":"Sales","values":[1200,48000,23000]}]'></cm-chart>`, 'cm-chart');
    const ticks = $$(el, 'text[text-anchor="end"]').map((t) => t.textContent);
    expect(ticks[0]).toBe('$0');
    expect(ticks).toEqual(['$0', '$20K', '$40K', '$60K']);
    expect(ticks.length).toBeGreaterThanOrEqual(3);
  });

  it('line: a legend only for two or more series; hiding a series keeps the others\' colours and fires cm-series-toggle', async () => {
    const one = await mount<CmChart>(`<cm-chart label="Sales" ${WEEK} series='[{"name":"Sales","values":[1,2,3,4,5,6,7]}]'></cm-chart>`, 'cm-chart');
    expect($$(one, '.item').length).toBe(0);
    expect($$(one, 'path.line').length).toBe(1);

    const el = await mount<CmChart>(`<cm-chart label="Orders" ${WEEK} ${TWO}></cm-chart>`, 'cm-chart');
    const items = $$(el, 'button.item');
    expect(items.map((b) => b.textContent!.trim())).toEqual(['Online store', 'Point of sale']);
    const second = getComputedStyle($$(el, 'path.line')[1]).stroke;
    let detail: unknown = null;
    el.addEventListener('cm-series-toggle', (e) => { detail = (e as CustomEvent).detail; });
    items[0].click(); await settle(el);
    expect(detail).toEqual({ name: 'Online store', index: 0, hidden: true });
    expect(items[0].getAttribute('aria-pressed')).toBe('false');
    const lines = $$(el, 'path.line');
    expect(lines.length).toBe(1);
    expect(getComputedStyle(lines[0]).stroke).toBe(second);
    // The last visible series can't be hidden.
    items[1].click(); await settle(el);
    expect($$(el, 'path.line').length).toBe(1);
  });

  it('pointer: a crosshair and a tooltip with every series at the nearest point, values first', async () => {
    const el = await mount<CmChart>(`<cm-chart label="Orders" ${WEEK} ${TWO}></cm-chart>`, 'cm-chart');
    const plot = $(el, '.plot');
    const r = plot.getBoundingClientRect();
    plot.dispatchEvent(new PointerEvent('pointermove', { clientX: r.right - 2, clientY: r.top + 50, bubbles: true }));
    await settle(el);
    expect($(el, 'line.cross')).toBeTruthy();
    const tip = $(el, '.tip');
    expect(tip.querySelector('.tip-head')!.textContent).toBe('Sun');
    expect([...tip.querySelectorAll('.row b')].map((b) => b.textContent)).toEqual(['14', '9']);
    expect(tip.classList.contains('flip')).toBe(true); // near the right edge it opens to the left
    plot.dispatchEvent(new PointerEvent('pointerleave', { bubbles: true }));
    await settle(el);
    expect($(el, '.tip')).toBeNull();
  });

  it('keyboard: the plot is one tab stop; arrows, Home and End read each point aloud', async () => {
    const el = await mount<CmChart>(`<cm-chart label="Orders, last 7 days" ${WEEK} ${TWO}></cm-chart>`, 'cm-chart');
    const plot = $(el, '.plot');
    expect(plot.getAttribute('aria-label')).toBe('Orders, last 7 days, Mon to Sun. Use the arrow keys to read each point.');
    plot.focus();
    await userEvent.keyboard('{Home}'); await settle(el);
    expect($(el, '[aria-live]').textContent).toBe('Mon: Online store 12, Point of sale 4');
    await userEvent.keyboard('{ArrowRight}'); await settle(el);
    expect($(el, '[aria-live]').textContent).toBe('Tue: Online store 18, Point of sale 6');
    await userEvent.keyboard('{End}'); await settle(el);
    expect($(el, '.tip-head').textContent).toBe('Sun');
    await userEvent.keyboard('{Escape}'); await settle(el);
    expect($(el, '.tip')).toBeNull();
  });

  it('table view: the button swaps the plot for a table of every value, and back', async () => {
    const el = await mount<CmChart>(`<cm-chart type="bar" stacked label="Orders" x-label="Day" ${WEEK} ${TWO}></cm-chart>`, 'cm-chart');
    // A hidden copy is always there for screen readers.
    expect($(el, 'table').parentElement!.classList.contains('sr')).toBe(true);
    expect($(el, '.sr').getBoundingClientRect().width).toBeLessThanOrEqual(1); // never widens the page
    const btn = $(el, 'button.view');
    expect(btn.textContent!.trim()).toBe('Show as table');
    btn.click(); await settle(el);
    expect(el.view).toBe('table');
    expect($(el, '.plot')).toBeNull();
    const table = $(el, 'table');
    expect(table.closest('.sr')).toBeNull();
    expect([...table.querySelectorAll('thead th')].map((t) => t.textContent)).toEqual(['Day', 'Online store', 'Point of sale', 'Total']);
    expect([...table.querySelectorAll('tbody tr')[0].children].map((c) => c.textContent)).toEqual(['Mon', '12', '4', '16']);
    $(el, 'button.view').click(); await settle(el);
    expect($(el, '.plot')).toBeTruthy();
    expect($$(el, 'path.bar').length).toBe(14); // re-measured after coming back
  });

  it('compare: a dashed grey previous-period line, in the legend and the tooltip', async () => {
    const el = await mount<CmChart>(`<cm-chart label="Sales" ${WEEK} series='[{"name":"This week","values":[1,2,3,4,5,6,7]}]' compare='{"values":[2,2,2,2,2,2,2]}'></cm-chart>`, 'cm-chart');
    expect($(el, 'path.cmp')).toBeTruthy();
    expect(getComputedStyle($(el, 'path.cmp')).strokeDasharray).toContain('4');
    expect($$(el, '.item').map((i) => i.textContent!.trim())).toEqual(['This week', 'Previous period']);
    expect($$(el, 'button.item').length).toBe(1);
  });

  it('a ninth series folds into Other, in a neutral colour', async () => {
    const s = Array.from({ length: 10 }, (_, i) => ({ name: `S${i + 1}`, values: [i + 1, 1] }));
    const el = await mount<CmChart>(`<cm-chart type="bar" stacked label="Sales" labels="A,B"></cm-chart>`, 'cm-chart');
    el.series = s; await settle(el);
    const names = $$(el, 'button.item').map((b) => b.textContent!.trim());
    expect(names.length).toBe(9);
    expect(names.at(-1)).toBe('Other');
    $(el, 'button.view').click(); await settle(el);
    expect([...$(el, 'tbody tr').children].map((c) => c.textContent).slice(-2)).toEqual(['19', '55']); // Other = 9 + 10; total 1..10
  });

  it('empty and loading', async () => {
    const el = await mount<CmChart>(`<cm-chart label="Sales"></cm-chart>`, 'cm-chart');
    expect($(el, '.empty').textContent).toBe('No data for this period');
    expect($(el, 'button.view')).toBeNull();
    el.loading = true; await settle(el);
    expect($(el, '.plot').classList.contains('placeholder')).toBe(true);
    expect($(el, '.plot').getAttribute('aria-busy')).toBe('true');
    el.series = [{ name: 'Sales', values: [1, 2] }]; el.loading = false; await settle(el);
    expect($$(el, 'path.line').length).toBe(1);
  });

  it('follows the width of its container', async () => {
    const el = await mount<CmChart>(`<cm-chart type="bar" label="Orders" ${WEEK} ${TWO}></cm-chart>`, 'cm-chart', 320);
    const svgW = $(el, 'svg').getBoundingClientRect().width;
    expect(Math.round(svgW)).toBe(320);
    (el.parentElement as HTMLElement).style.width = '480px';
    await new Promise((r) => setTimeout(r, 50)); await settle(el);
    expect(Math.round($(el, 'svg').getBoundingClientRect().width)).toBe(480);
  });

  it('labels are text, never markup', async () => {
    const el = await mount<CmChart>(`<cm-chart label="X" labels="A"></cm-chart>`, 'cm-chart');
    el.series = [{ name: '<img src=x onerror="window.__pwned=1">', values: [1] }, { name: 'B', values: [2] }];
    await settle(el);
    expect(el.shadowRoot!.querySelector('img')).toBeNull();
    expect((window as unknown as { __pwned?: number }).__pwned).toBeUndefined();
  });
});

describe('cm-donut-chart', () => {
  // Park the real pointer away from where the ring mounts: one left over from an earlier test file can sit over an arc,
  // and Firefox then fires pointerenter as the ring renders under it, so a part starts out active.
  beforeEach(async () => {
    document.body.innerHTML = '<div id="park" style="position:fixed;right:0;bottom:0;width:4px;height:4px"></div>';
    await userEvent.hover(document.getElementById('park')!);
  });

  const SEG = `segments='[{"name":"Online store","value":600},{"name":"Point of sale","value":300},{"name":"Marketplace","value":100}]'`;

  it('one arc per part in order, the total in the middle, every part listed with its share', async () => {
    const el = await mount<CmDonutChart>(`<cm-donut-chart label="Sales by channel" center-label="Orders" ${SEG}></cm-donut-chart>`, 'cm-donut-chart');
    expect($$(el, 'circle:not(.track)').length).toBe(3);
    expect($(el, '.center b').textContent).toBe('1,000');
    expect($(el, '.center span').textContent).toBe('Orders');
    expect($$(el, 'li').map((li) => [li.querySelector('.name')!.textContent, li.querySelector('.share')!.textContent])).toEqual([['Online store', '60%'], ['Point of sale', '30%'], ['Marketplace', '10%']]);
    expect($(el, '.ring').getAttribute('aria-label')).toBe('Sales by channel: 1,000 in all. Use the arrow keys to read each part.');
  });

  it('arrow keys move through the parts and say each one; the middle shows it', async () => {
    const el = await mount<CmDonutChart>(`<cm-donut-chart label="Sales" ${SEG}></cm-donut-chart>`, 'cm-donut-chart');
    $(el, '.ring').focus();
    await userEvent.keyboard('{ArrowRight}'); await el.updateComplete;
    expect($(el, '[aria-live]').textContent).toBe('Online store: 600, 60%');
    expect($(el, '.center b').textContent).toBe('600');
    expect($$(el, 'circle.dim').length).toBe(2);
    await userEvent.keyboard('{ArrowLeft}'); await el.updateComplete; // wraps to the last
    expect($(el, '[aria-live]').textContent).toBe('Marketplace: 100, 10%');
  });

  it('past max-segments the tail folds into Other; zero parts are dropped; all zero shows "No data"', async () => {
    const segs = [5, 4, 3, 2, 1, 0].map((v, i) => ({ name: `P${i}`, value: v }));
    const el = await mount<CmDonutChart>(`<cm-donut-chart label="X" max-segments="3"></cm-donut-chart>`, 'cm-donut-chart');
    el.segments = segs; await el.updateComplete;
    expect($$(el, 'li .name').map((n) => n.textContent)).toEqual(['P0', 'P1', 'Other']);
    expect($$(el, 'li .value').map((n) => n.textContent)).toEqual(['5', '4', '6']);
    el.segments = [{ name: 'A', value: 0 }]; await el.updateComplete;
    expect($(el, '.center span').textContent).toBe('No data');
    expect($(el, 'ul')).toBeNull();
  });
});

describe('cm-bar-list', () => {
  const ITEMS = JSON.stringify([
    { label: 'Cotton tee', value: 200, href: '/products/1' },
    { label: 'Linen shirt', value: 100 },
    { label: 'Canvas tote', value: 50, href: 'javascript:alert(1)' },
  ]);

  it('bars scale to the largest value; names link when safe; values are formatted', async () => {
    const el = await mount<CmBarList>(`<cm-bar-list label="Top products" format="currency" currency="INR" items='${ITEMS}'></cm-bar-list>`, 'cm-bar-list', 400);
    const fills = $$(el, '.fill').map((f) => f.getBoundingClientRect().width);
    const tracks = $$(el, '.track').map((t) => Math.round(t.getBoundingClientRect().width));
    expect(new Set(tracks).size).toBe(1); // every row's track is as wide, whatever its value's length
    expect($$(el, '.value')[0].getBoundingClientRect().left - $$(el, '.track')[0].getBoundingClientRect().right).toBeCloseTo(16, 0);
    expect(Math.abs(fills[0] - 2 * fills[1])).toBeLessThan(1);
    expect(Math.abs(fills[1] - 2 * fills[2])).toBeLessThan(1);
    expect($(el, 'ul').getAttribute('aria-label')).toBe('Top products');
    const names = $$(el, '.name');
    expect(names[0].tagName).toBe('A');
    expect(names[0].getAttribute('href')).toBe('/products/1');
    expect(names[1].tagName).toBe('SPAN');
    expect(names[2].tagName).toBe('SPAN'); // javascript: is never a link
    expect($$(el, '.value')[0].textContent).toMatch(/₹\s?200/);
  });

  it('limit shows the first rows and a Show all button that expands and collapses', async () => {
    const el = await mount<CmBarList>(`<cm-bar-list label="Top" limit="2" items='${ITEMS}'></cm-bar-list>`, 'cm-bar-list');
    expect($$(el, 'li').length).toBe(2);
    const btn = $(el, 'button');
    expect(btn.textContent!.trim()).toBe('Show all 3');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    btn.click(); await el.updateComplete;
    expect($$(el, 'li').length).toBe(3);
    expect($(el, 'button').textContent!.trim()).toBe('Show fewer');
  });

  it('empty', async () => {
    const el = await mount<CmBarList>(`<cm-bar-list label="Top"></cm-bar-list>`, 'cm-bar-list');
    expect($(el, '.empty').textContent).toBe('No data for this period');
  });
});

function hexToRgb(h: string) {
  const n = parseInt(h.replace('#', ''), 16);
  return `rgb(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255})`;
}
