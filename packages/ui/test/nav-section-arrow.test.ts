// 1.34.4: a menu section's arrow follows Connect. Closed, it points along the reading direction; open, it turns to point
// down. In right-to-left text the closed arrow points left and still turns down when open.
import { describe, it, expect, afterEach } from 'vitest';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';

type El = HTMLElement & { updateComplete: Promise<unknown> };
const ITEMS = `<cm-nav-item label="Orders" icon="orders" href="/orders"><cm-nav-item label="Drafts" href="/orders/drafts"></cm-nav-item></cm-nav-item>
  <cm-nav-item label="Products" icon="products"><cm-nav-item label="Inventory" href="/inv"></cm-nav-item></cm-nav-item>`;

/** The arrow's rotation in whole degrees (0 when it has none). */
const turn = (el: Element) => {
  const t = getComputedStyle(el).transform;
  if (t === 'none') return 0;
  const m = new DOMMatrixReadOnly(t);
  return Math.round((Math.atan2(m.b, m.a) * 180) / Math.PI);
};
const flipped = (icon: Element) => {
  const t = getComputedStyle(icon.shadowRoot!.querySelector('svg')!).transform;
  return t !== 'none' && new DOMMatrixReadOnly(t).a === -1;
};

async function mount(dir: 'ltr' | 'rtl') {
  document.documentElement.dir = dir;
  // No transition, so the computed transform is the end state.
  document.body.innerHTML = `<cm-side-navigation style="--cm-duration-fast:0s">${ITEMS}</cm-side-navigation>`;
  const el = document.querySelector('cm-side-navigation') as El;
  await el.updateComplete;
  return el;
}
const arrows = (el: El) => [...el.shadowRoot!.querySelectorAll<El>('.chev')];

afterEach(() => { document.documentElement.dir = 'ltr'; });

describe('cm-side-navigation: the section arrow', () => {
  it('points right while closed and turns down when open, on both kinds of section', async () => {
    const el = await mount('ltr');
    const all = arrows(el);
    expect(all).toHaveLength(2);
    for (const a of all) { await a.updateComplete; expect(a.getAttribute('name')).toBe('chevron-right'); expect(turn(a)).toBe(0); expect(flipped(a)).toBe(false); }
    for (const b of el.shadowRoot!.querySelectorAll<HTMLButtonElement>('button[aria-expanded]')) b.click();
    await el.updateComplete;
    for (const a of arrows(el)) expect(turn(a)).toBe(90);
  });

  it('right to left: points left while closed and turns down when open', async () => {
    const el = await mount('rtl');
    for (const a of arrows(el)) { await a.updateComplete; expect(flipped(a)).toBe(true); expect(turn(a)).toBe(0); }
    for (const b of el.shadowRoot!.querySelectorAll<HTMLButtonElement>('button[aria-expanded]')) b.click();
    await el.updateComplete;
    // The icon is mirrored (pointing left), so a quarter turn the other way points it down.
    for (const a of arrows(el)) expect(turn(a)).toBe(-90);
  });
});
