// cm-menu-item `detail` (1.27): short trailing text at the end of a menu row, apart from the label (a count, a status).
// Opt-in: without it, rows render exactly as before.
import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import { userEvent } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import type { CmActionMenu, CmMenuItem } from '../src/index.js';

const frames = (n = 2) => new Promise((r) => { const f = () => (--n ? requestAnimationFrame(f) : r(null)); requestAnimationFrame(f); });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const all = (el: Element, sel: string) => [...el.shadowRoot!.querySelectorAll(sel)] as HTMLElement[];
const px = (el: Element, prop: string) => parseFloat(getComputedStyle(el).getPropertyValue(prop));
const mount = async <T extends HTMLElement>(markup: string, dir = 'ltr'): Promise<T> => {
  document.body.innerHTML = `<div id="box" dir="${dir}" style="width:480px">${markup}</div>`;
  const root = document.getElementById('box')!;
  const done = () => Promise.all([...root.querySelectorAll('*')].map((c) => (c as any).updateComplete));
  await done(); await frames(); await done();
  return root.firstElementChild as T;
};
const deepActive = () => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };

beforeAll(async () => {
  const end = Date.now() + 10_000;
  while (!getComputedStyle(document.documentElement).getPropertyValue('--cm-space-24') && Date.now() < end) await wait(20);
});
beforeEach(() => { document.body.innerHTML = ''; });

const menu = `<cm-action-menu trigger-label="Assign to">
  <cm-menu-item value="asha" detail="3 open">Asha Rao</cm-menu-item>
  <cm-menu-item value="ben" detail="Away" shortcut="B">Ben Ortiz</cm-menu-item>
  <cm-menu-item value="chen">Chen Li</cm-menu-item>
</cm-action-menu>`;

describe('cm-menu-item detail', () => {
  it('is off by default: no detail element, and toItem() / items have no detail key', async () => {
    const el = await mount<CmActionMenu>('<cm-action-menu trigger-label="Order"><cm-menu-item value="a">Archive</cm-menu-item></cm-action-menu>');
    el.show(); await el.updateComplete;
    expect(all(el, '.detail').length).toBe(0);
    const mi = el.querySelector('cm-menu-item') as CmMenuItem;
    expect(mi.detail).toBe('');
    expect('detail' in mi.toItem()).toBe(false);
    expect('detail' in el.menuItems[0]).toBe(false);
  });

  it('reads the attribute, reflects the property and renders 12px text after the label, before the shortcut', async () => {
    const el = await mount<CmActionMenu>(menu);
    el.show(); await el.updateComplete;
    const [a, b, c] = all(el, '.item');
    const d = a.querySelector('.detail') as HTMLElement;
    expect(d.textContent).toBe('3 open');
    expect(d.getAttribute('part')).toBe('detail');
    expect(px(d, 'font-size')).toBe(12);
    expect(d.getBoundingClientRect().left).toBeGreaterThanOrEqual(a.querySelector('.label')!.getBoundingClientRect().right - 1);
    const bd = b.querySelector('.detail')!.getBoundingClientRect(), bs = b.querySelector('.shortcut')!.getBoundingClientRect();
    expect(bs.left).toBeGreaterThanOrEqual(bd.right - 1);
    expect(c.querySelector('.detail')).toBeNull();
    const mi = el.querySelector('cm-menu-item') as CmMenuItem;
    expect(mi.toItem().detail).toBe('3 open');
    mi.detail = '4 open'; await mi.updateComplete; await frames(); await el.updateComplete;
    expect(mi.getAttribute('detail')).toBe('4 open');
    expect(all(el, '.item')[0].querySelector('.detail')!.textContent).toBe('4 open');
  });

  it('is read out with the choice (not aria-hidden), unlike the shortcut; items data works too', async () => {
    const el = await mount<CmActionMenu>('<cm-action-menu trigger-label="Assign to"></cm-action-menu>');
    el.items = [{ label: 'Asha Rao', value: 'asha', detail: '3 open' }, { label: 'Ben Ortiz', shortcut: 'B' }];
    el.show(); await el.updateComplete;
    const [a, b] = all(el, '.item');
    expect(a.getAttribute('role')).toBe('menuitem');
    expect(a.querySelector('.detail')!.hasAttribute('aria-hidden')).toBe(false);
    expect(a.textContent).toContain('Asha Rao');
    expect(a.textContent).toContain('3 open');
    expect(b.querySelector('.shortcut')!.getAttribute('aria-hidden')).toBe('true');
  });

  it('keyboard: first-letter search matches the label, not the detail; choosing fires cm-select with the detail in item', async () => {
    const el = await mount<CmActionMenu>(menu);
    el.show(); await el.updateComplete; await frames();
    await userEvent.keyboard('c'); await frames();
    expect((deepActive() as HTMLElement).textContent).toContain('Chen Li');
    await userEvent.keyboard('{Home}'); await frames();
    let got: any;
    el.addEventListener('cm-select', (e) => { got = (e as CustomEvent).detail; });
    await userEvent.keyboard('{Enter}'); await frames();
    expect(got.value).toBe('asha');
    expect(got.item.detail).toBe('3 open');
  });

  it('right-to-left: the detail sits to the left of the label', async () => {
    const el = await mount<CmActionMenu>(menu, 'rtl');
    el.show(); await el.updateComplete;
    const item = all(el, '.item')[0];
    expect(item.querySelector('.detail')!.getBoundingClientRect().right).toBeLessThanOrEqual(item.querySelector('.label')!.getBoundingClientRect().left + 1);
  });
});
