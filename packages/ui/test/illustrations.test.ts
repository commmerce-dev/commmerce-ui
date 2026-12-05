// 1.28: built-in empty-state illustrations (`illustration` on cm-empty-state, '@commmerce/icons/illustrations') and the
// icons added with them.
import { describe, it, expect, beforeEach, beforeAll, afterAll } from 'vitest';
import { page } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import { illustrationNames } from '@commmerce/icons';
import type { CmEmptyState, CmIcon } from '../src/index.js';

const frames = (n = 2) => new Promise((r) => { const f = () => (--n ? requestAnimationFrame(f) : r(null)); requestAnimationFrame(f); });
const shadow = (el: Element, sel: string) => el.shadowRoot!.querySelector(sel) as HTMLElement;
const rect = (el: Element) => el.getBoundingClientRect();
const mount = async (markup: string, attrs = '', width = 800): Promise<CmEmptyState> => {
  document.body.innerHTML = `<div id="box" ${attrs} style="width:${width}px;background:var(--cm-bg-surface)">${markup}</div>`;
  const el = document.querySelector('cm-empty-state') as CmEmptyState;
  await el.updateComplete;
  return el;
};
/** Waits until the drawing has loaded and been drawn (the first one loads the module). */
const drawn = async (el: CmEmptyState) => {
  const end = Date.now() + 5000;
  while (!el.shadowRoot!.querySelector('svg[part="illustration"] path') && Date.now() < end) {
    await new Promise((r) => setTimeout(r, 20));
    await el.updateComplete;
  }
  await frames();
  return el.shadowRoot!.querySelector('svg[part="illustration"]') as SVGSVGElement;
};

beforeAll(async () => {
  const end = Date.now() + 10_000;
  while (!getComputedStyle(document.documentElement).getPropertyValue('--cm-space-24') && Date.now() < end) {
    await new Promise((r) => setTimeout(r, 20));
  }
  await page.viewport(1280, 800);
});
beforeEach(() => { document.body.innerHTML = ''; });
afterAll(async () => { await page.viewport(414, 896); });

describe('cm-empty-state illustration', () => {
  it('draws the named illustration at 120px in place of the icon tile, hidden from assistive technology', async () => {
    const el = await mount('<cm-empty-state illustration="no-orders" heading="No orders yet">Orders appear here when customers check out.</cm-empty-state>');
    const art = await drawn(el);
    expect(art.dataset.illustration).toBe('no-orders');
    expect(art.getAttribute('aria-hidden')).toBe('true');
    expect(shadow(el, '.circle').getAttribute('aria-hidden')).toBe('true');
    expect(el.shadowRoot!.querySelector('cm-icon')).toBeNull();
    expect(Math.round(rect(shadow(el, '.circle')).width)).toBe(120);
    expect(Math.round(rect(art).height)).toBe(120);
    expect(getComputedStyle(shadow(el, '.circle')).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    const roles = [...art.querySelectorAll('path')].map((p) => p.getAttribute('class'));
    expect(roles).toContain('line');
    expect(roles.filter((r) => r === 'accent').length).toBeLessThanOrEqual(1);
    // The heading is still the only thing announced.
    expect(shadow(el, '[role="heading"]').textContent).toBe('No orders yet');
  });

  it('every built-in name draws inside its 120px box', async () => {
    document.body.innerHTML = illustrationNames.map((n) => `<cm-empty-state illustration="${n}" heading="${n}"></cm-empty-state>`).join('');
    const els = [...document.querySelectorAll('cm-empty-state')] as CmEmptyState[];
    for (const el of els) {
      await el.updateComplete;
      const art = await drawn(el);
      expect(art.dataset.illustration).toBe(el.illustration);
      const box = art.getBBox();
      expect(box.x, el.illustration).toBeGreaterThanOrEqual(0);
      expect(box.y, el.illustration).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width, el.illustration).toBeLessThanOrEqual(120);
      expect(box.y + box.height, el.illustration).toBeLessThanOrEqual(120);
    }
  });

  it('size="large" draws it at 160px, and 120px when the state is 640px wide or less', async () => {
    let el = await mount('<cm-empty-state size="large" illustration="getting-started" heading="Set up your store"></cm-empty-state>');
    await drawn(el);
    expect(Math.round(rect(shadow(el, '.circle')).width)).toBe(160);
    el = await mount('<cm-empty-state size="large" illustration="getting-started" heading="Set up your store"></cm-empty-state>', '', 400);
    await drawn(el);
    expect(Math.round(rect(shadow(el, '.circle')).width)).toBe(120);
  });

  it('an unknown name falls back to the icon tile without loading anything', async () => {
    const el = await mount('<cm-empty-state illustration="no-such-thing" icon="cart" heading="No orders yet"></cm-empty-state>');
    await frames();
    expect(el.shadowRoot!.querySelector('svg[part="illustration"]')).toBeNull();
    expect(shadow(el, '.circle').classList.contains('art')).toBe(false);
    expect(Math.round(rect(shadow(el, '.circle')).width)).toBe(48);
    expect(shadow(el, 'cm-icon').getAttribute('name')).toBe('cart');
  });

  it('an image (attribute or slot) wins over the illustration; inline ignores it', async () => {
    let el = await mount('<cm-empty-state illustration="no-orders" image="data:image/gif;base64,R0lGODlhAQABAAAAACw=" heading="x"></cm-empty-state>');
    expect(el.shadowRoot!.querySelector('svg[part="illustration"]')).toBeNull();
    expect(el.shadowRoot!.querySelector('img')).not.toBeNull();
    el = await mount('<cm-empty-state illustration="no-orders" heading="x"><img slot="image" alt="" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="></cm-empty-state>');
    await frames(); await el.updateComplete;
    expect(shadow(el, '.circle').classList.contains('art')).toBe(false);
    expect(shadow(el, '.circle').hasAttribute('aria-hidden')).toBe(false);
    el = await mount('<cm-empty-state size="inline" illustration="no-orders" icon="tasks" heading="Nothing due today."></cm-empty-state>');
    expect(el.shadowRoot!.querySelector('svg[part="illustration"]')).toBeNull();
    expect(shadow(el, 'cm-icon').getAttribute('name')).toBe('tasks');
  });

  it('changing or clearing the name redraws it', async () => {
    const el = await mount('<cm-empty-state illustration="offline" heading="You are offline"></cm-empty-state>');
    await drawn(el);
    el.illustration = 'error'; await el.updateComplete;
    expect((await drawn(el)).dataset.illustration).toBe('error');
    el.illustration = ''; await el.updateComplete;
    expect(el.shadowRoot!.querySelector('svg[part="illustration"]')).toBeNull();
    expect(shadow(el, 'cm-icon')).not.toBeNull();
  });

  it('follows the theme: lines, details, fill and accent come from the tokens in light and dark', async () => {
    const colours = async (theme: string) => {
      const el = await mount('<cm-empty-state illustration="all-done" heading="All caught up"></cm-empty-state>', `data-cm-theme="${theme}"`);
      const art = await drawn(el);
      const s = (role: string) => getComputedStyle(art.querySelector(`.${role}`)!);
      const box = document.getElementById('box')!;
      const token = (name: string) => {
        const probe = document.createElement('span');
        probe.style.color = `var(${name})`;
        box.append(probe);
        const c = getComputedStyle(probe).color; probe.remove(); return c;
      };
      expect(s('line').stroke).toBe(token('--cm-icon-selected'));
      expect(s('detail').stroke).toBe(token('--cm-icon-default'));
      expect(s('fill').fill).toBe(token('--cm-bg-tag'));
      expect(s('accent').stroke).toBe(token('--cm-nav-badge'));
      expect(parseFloat(s('line').strokeWidth)).toBe(2);
      expect(parseFloat(s('detail').strokeWidth)).toBe(1.5);
      return s('line').stroke + s('fill').fill;
    };
    const light = await colours('light');
    const dark = await colours('dark');
    expect(dark).not.toBe(light);
  });

  it('apps can recolour the drawing with --cm-illustration-* properties', async () => {
    const el = await mount('<cm-empty-state illustration="upload" heading="Import products" style="--cm-illustration-accent: rgb(1, 2, 3)"></cm-empty-state>');
    const art = await drawn(el);
    expect(getComputedStyle(art.querySelector('.accent')!).stroke).toBe('rgb(1, 2, 3)');
  });
});

describe('@commmerce/icons/illustrations', () => {
  it('exports the drawings, the names and an SVG string helper', async () => {
    const m = await import('@commmerce/icons/illustrations');
    expect(m.illustrationNames).toEqual(illustrationNames);
    const svg = m.illustrationSvg('nothing-found', 160);
    expect(svg).toContain('width="160"');
    expect(svg).toContain('aria-hidden="true"');
    expect(svg).toContain('var(--cm-nav-badge');
    expect(m.illustrationSvg('nope')).toBe('');
  });
});

describe('@commmerce/icons 1.28 additions', () => {
  const added = ['truck', 'receipt', 'credit-card', 'rupee', 'refund', 'barcode', 'qr-code', 'printer', 'heart', 'archive', 'attach',
    'board', 'list', 'sort', 'minus', 'arrow-right', 'info', 'shield', 'key', 'undo', 'trending-up', 'trending-down', 'folder'];
  it('every new icon exists and draws inside the 24px grid with the standard stroke', async () => {
    const { icons } = await import('@commmerce/icons');
    document.body.innerHTML = added.map((n) => `<cm-icon name="${n}" size="24"></cm-icon>`).join('');
    const els = [...document.querySelectorAll('cm-icon')] as CmIcon[];
    await Promise.all(els.map((e) => e.updateComplete));
    for (const [i, el] of els.entries()) {
      expect((icons as Record<string, string>)[added[i]], added[i]).toBeTruthy();
      const svg = el.shadowRoot!.querySelector('svg')!;
      expect(svg.getAttribute('stroke-width')).toBe('1.6');
      const box = (svg.querySelector('path') as SVGPathElement).getBBox();
      expect(box.x, added[i]).toBeGreaterThanOrEqual(2);
      expect(box.y, added[i]).toBeGreaterThanOrEqual(2);
      expect(box.x + box.width, added[i]).toBeLessThanOrEqual(22);
      expect(box.y + box.height, added[i]).toBeLessThanOrEqual(22);
    }
  });
});
