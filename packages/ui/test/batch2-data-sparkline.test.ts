import { describe, it, expect, beforeAll } from 'vitest';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import type { CmSparkline } from '../src/index.js';

// R44: the scale is no longer floored at 1, and negative values are drawn below the baseline.
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
async function mount(markup: string) {
  document.body.innerHTML = `<div style="width:200px">${markup}</div>`;
  const el = document.querySelector('cm-sparkline') as CmSparkline;
  await el.updateComplete; await nextFrame();
  return el;
}
const rects = (el: CmSparkline) => [...el.shadowRoot!.querySelectorAll('rect.bar')].map((b) => b.getBoundingClientRect());
const base = (el: CmSparkline) => el.shadowRoot!.querySelector('line.base')!.getBoundingClientRect().top;

beforeAll(async () => {
  const end = Date.now() + 10_000;
  while (!getComputedStyle(document.documentElement).getPropertyValue('--cm-space-20') && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
});

describe('cm-sparkline scale (R44)', () => {
  it('small values fill the height in proportion', async () => {
    const el = await mount(`<cm-sparkline label="Rate" values="[0.012,0.02,0.031]"></cm-sparkline>`);
    const hs = rects(el).map((r) => r.height);
    expect(hs[2]).toBeGreaterThan(25);
    expect(Math.abs(hs[0] / hs[2] - 0.012 / 0.031)).toBeLessThan(0.05);
  });

  it('a small line is not flat', async () => {
    const el = await mount(`<cm-sparkline type="line" label="Rate" values="[0.012,0.02,0.031]"></cm-sparkline>`);
    const ys = el.shadowRoot!.querySelector('polyline')!.getAttribute('points')!.split(' ').map((p) => Number(p.split(',')[1]));
    expect(ys[0] - ys[2]).toBeGreaterThan(10);
  });

  it('negative values go below the baseline, positive above', async () => {
    const el = await mount(`<cm-sparkline label="Balance" values="[-500,200,-100,400]"></cm-sparkline>`);
    const b = base(el);
    const r = rects(el);
    expect(Math.abs(r[0].top - b)).toBeLessThan(1);
    expect(r[0].bottom).toBeGreaterThan(b + 5);
    expect(Math.abs(r[1].bottom - b)).toBeLessThan(1);
    expect(r[1].top).toBeLessThan(b - 3);
    expect(r[0].height).toBeGreaterThan(r[2].height * 4);
    const box = el.getBoundingClientRect();
    for (const x of r) { expect(x.top).toBeGreaterThanOrEqual(box.top - 0.5); expect(x.bottom).toBeLessThanOrEqual(box.bottom + 0.5); }
  });

  it('all negative: baseline at the top, bars hang down', async () => {
    const el = await mount(`<cm-sparkline label="Loss" values="[-1,-2]"></cm-sparkline>`);
    const b = base(el), r = rects(el);
    expect(b - el.getBoundingClientRect().top).toBeLessThan(4);
    expect(r[1].height).toBeGreaterThan(r[0].height * 1.8);
  });

  it('all zeros draw no bars and keep the baseline at the bottom', async () => {
    const el = await mount(`<cm-sparkline label="Visits" values="[0,0,0]"></cm-sparkline>`);
    expect(rects(el).every((r) => r.height === 0)).toBe(true);
    expect(Math.abs(base(el) - el.getBoundingClientRect().bottom)).toBeLessThan(1.5);
  });
});
