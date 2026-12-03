// By-eye review of the docs examples (Dec 2026): colours and edges that need the real tokens.
import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import { userEvent } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import type { CmRadio, CmRadioGroup, CmSelect } from '../src/index.js';

const mount = async <T extends HTMLElement>(markup: string, width = 640): Promise<T> => {
  document.body.innerHTML = `<div id="box" style="width:${width}px">${markup}</div>`;
  const el = document.getElementById('box')!.firstElementChild as T;
  await (el as any).updateComplete;
  await Promise.all([...el.querySelectorAll('*')].map((c) => (c as any).updateComplete));
  await new Promise((r) => requestAnimationFrame(() => r(null)));
  return el;
};
const part = (el: Element, sel: string) => el.shadowRoot!.querySelector(sel) as HTMLElement;
/** A token resolved to the rgb() string getComputedStyle returns. */
const colour = (token: string, scope: Element = document.body) => {
  const probe = document.createElement('div');
  probe.style.color = `var(--cm-${token})`;
  scope.append(probe);
  const c = getComputedStyle(probe).color;
  probe.remove();
  return c;
};

beforeAll(async () => {
  const end = Date.now() + 10_000;
  while (!getComputedStyle(document.documentElement).getPropertyValue('--cm-space-20') && Date.now() < end) {
    await new Promise((r) => setTimeout(r, 20));
  }
});
beforeEach(() => { document.body.innerHTML = ''; });

describe('cm-radio-group', () => {
  const markup = `<cm-radio-group name="status" label="Status of the product">
    <cm-radio value="active" label="Active"></cm-radio>
    <cm-radio value="draft" label="Draft" disabled></cm-radio>
    <cm-radio value="inactive" label="Inactive" checked></cm-radio>
  </cm-radio-group>`;
  const radios = (g: Element) => [...g.querySelectorAll('cm-radio')] as CmRadio[];
  const settle = async (g: CmRadioGroup) => { await g.updateComplete; await Promise.all(radios(g).map((r) => r.updateComplete)); };
  const ring = (r: Element) => getComputedStyle(part(r, '.dot')).borderTopColor;

  it('shows the error under the options and marks the enabled rings red, like cm-select', async () => {
    const g = await mount<CmRadioGroup>(markup); await settle(g);
    g.error = 'Choose a status.'; await settle(g);
    const err = part(g, '.error');
    expect(err.textContent).toBe('Choose a status.');
    expect(err.getBoundingClientRect().top).toBeGreaterThanOrEqual(part(g, '.options').getBoundingClientRect().bottom);
    const red = colour('border-critical');
    expect(ring(radios(g)[0])).toBe(red);
    expect(ring(radios(g)[2])).toBe(red);
    expect(ring(radios(g)[1])).not.toBe(red); // disabled stays grey
    g.error = ''; await settle(g);
    expect(ring(radios(g)[0])).not.toBe(red);
  });
  it('a disabled ring is drawn in text-secondary, visible on the page (border-subtle was ~1.15:1)', async () => {
    const g = await mount<CmRadioGroup>(markup); await settle(g);
    expect(ring(radios(g)[1])).toBe(colour('text-secondary'));
  });
});

describe('cm-select', () => {
  it('greys the chevron with the value when disabled', async () => {
    const el = await mount<CmSelect>('<cm-select label="Customer" value="r" disabled><option value="r">Robinson</option></cm-select>');
    const grey = colour('text-secondary');
    expect(getComputedStyle(part(el, '.chev')).color).toBe(grey);
    el.disabled = false; await el.updateComplete;
    expect(getComputedStyle(part(el, '.chev')).color).not.toBe(grey);
  });
});

describe('cm-side-navigation', () => {
  it('collapsed rail: hovering another item uses a quieter fill than the current item', async () => {
    const el = await mount<HTMLElement>(`<cm-side-navigation collapsed>
      <cm-nav-item label="Home" icon="home" current></cm-nav-item><cm-nav-item label="Orders" icon="orders"></cm-nav-item></cm-side-navigation>`, 300);
    const items = [...el.shadowRoot!.querySelectorAll('.item')] as HTMLElement[];
    const active = colour('nav-active');
    await userEvent.hover(items[1]);
    const hover = getComputedStyle(items[1]).backgroundColor;
    expect(hover).not.toBe(active);
    expect(hover).not.toBe('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(items[0]).backgroundColor).toBe(active);
    await userEvent.unhover(items[1]);
  });
  it('the menu card has a hairline border-subtle edge (visible on the dark page)', async () => {
    const el = await mount<HTMLElement>('<cm-side-navigation><cm-nav-item label="Home" icon="home"></cm-nav-item></cm-side-navigation>', 300);
    const nav = part(el, 'nav');
    expect(getComputedStyle(nav).borderTopWidth).toBe('1px');
    expect(getComputedStyle(nav).borderTopColor).toBe(colour('border-subtle'));
  });
});

describe('cm-report-tiles', () => {
  const tiles = `<cm-report-tiles heading="Sales">
    <cm-report-tile label="Hourly sales" icon="clock"></cm-report-tile>
    <cm-report-tile label="Sales by product variant and channel" icon="chart"></cm-report-tile>
    <cm-report-tile label="Payments" icon="chart"></cm-report-tile>
    <cm-report-tile label="Refunds" icon="chart"></cm-report-tile>
  </cm-report-tiles>`;
  const icons = (el: Element) => [...el.querySelectorAll('cm-report-tile')].map((t) => part(t, '.icon').getBoundingClientRect());
  it('the grid fills the card: no empty band at the end of a row', async () => {
    const el = await mount<HTMLElement>(tiles, 900);
    const grid = part(el, '.grid');
    const tracks = getComputedStyle(grid).gridTemplateColumns.split(' ').map(parseFloat);
    // The tracks (146px or more) and their 12px gaps use the whole row: a full row of tiles reaches the end.
    const used = tracks.reduce((a, b) => a + b, 0) + 12 * (tracks.length - 1);
    expect(Math.abs(used - grid.getBoundingClientRect().width)).toBeLessThan(1);
    expect(Math.min(...tracks)).toBeGreaterThanOrEqual(146);
  });
  it('icons line up when one name wraps onto two lines', async () => {
    const el = await mount<HTMLElement>(tiles, 700);
    const tops = icons(el).map((r) => Math.round(r.top));
    expect(new Set(tops.slice(0, 2)).size).toBe(1);
  });
  it('three across with compact tiles in a 360px group, whatever the window width', async () => {
    const el = await mount<HTMLElement>(tiles, 360);
    const [a, b, c, d] = [...el.querySelectorAll('cm-report-tile')].map((t) => t.getBoundingClientRect());
    expect(Math.round(a.top)).toBe(Math.round(c.top));
    expect(d.top).toBeGreaterThan(a.bottom);
    expect(Math.round(part(el.querySelector('cm-report-tile')!, '.tile').getBoundingClientRect().height)).toBe(104);
    expect(Math.round(a.left - el.getBoundingClientRect().left)).toBe(8);
    void b;
  });
});

describe('cm-progress-bar', () => {
  const lum = (c: string) => {
    const [r, g, b] = c.match(/\d+/g)!.slice(0, 3).map((n) => { const x = +n / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
    return 0.2126 * r + 0.7152 * g + 0.0722 * b;
  };
  const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
  it('the unfilled track shows on the page and on cards, in light and dark', async () => {
    for (const theme of ['light', 'dark']) {
      document.body.innerHTML = `<div data-cm-theme="${theme}"><cm-progress-bar label="Importing" value="30" size="small"></cm-progress-bar></div>`;
      const scope = document.body.firstElementChild!;
      const el = scope.firstElementChild as HTMLElement;
      await (el as any).updateComplete;
      const track = getComputedStyle(part(el, '.track')).backgroundColor;
      expect(track, theme).toBe(colour('toggle-off', scope));
      expect(ratio(track, colour('bg-page', scope)), `${theme} page`).toBeGreaterThanOrEqual(1.3);
      expect(ratio(track, colour('bg-surface', scope)), `${theme} surface`).toBeGreaterThanOrEqual(1.3);
    }
  });
});
