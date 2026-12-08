// P13: defects the page templates shipped (every app copies them). The library fixes, checked on the templates' own
// markup: the list's Export button (0x0 beside a slotted table header), the page header lined up with a detail-width
// page, links in info items, metric tiles beside compact cards.
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { page } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
// @ts-expect-error: plain JS module
import { templates } from '../../../docs/templates.js';

const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
const settle = async () => {
  for (let i = 0; i < 4; i++) {
    await Promise.all([...document.querySelectorAll('*')].filter((e) => e.localName.startsWith('cm-')).map((e) => (e as any).updateComplete));
    await frame();
  }
};
const tpl = (slug: string) => (templates as Array<{ slug: string; html: string }>).find((t) => t.slug === slug)!.html;

beforeAll(async () => {
  const end = Date.now() + 10_000;
  while (!getComputedStyle(document.documentElement).getPropertyValue('--cm-space-24') && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
});
beforeEach(async () => { document.body.innerHTML = ''; document.body.style.margin = '0'; await page.viewport(1280, 900); });
afterAll(async () => { await page.viewport(414, 896); });

describe('templates (P13)', () => {
  it('list: the Export button in the actions slot is visible beside a slotted table header', async () => {
    document.body.innerHTML = tpl('list');
    await settle();
    const r = document.querySelector('cm-resource-list > cm-button[slot="actions"]')!.getBoundingClientRect();
    expect(r.width).toBeGreaterThan(40);
    expect(r.height).toBeGreaterThan(20);
  });

  it('list: actions added after the header still show', async () => {
    document.body.innerHTML = '<cm-resource-list selectable label="X"><cm-table-header slot="header"><option>A</option></cm-table-header><cm-resource-item value="1" columns><span>a</span></cm-resource-item></cm-resource-list>';
    await settle();
    const b = Object.assign(document.createElement('cm-button'), { slot: 'actions', textContent: 'Export' });
    document.querySelector('cm-resource-list')!.append(b);
    await settle();
    expect(b.getBoundingClientRect().width).toBeGreaterThan(40);
    b.remove();
    await settle();
    expect((document.querySelector('cm-resource-list') as any)._hasActions).toBe(false);
  });

  for (const [slug, width] of [['form', 1280], ['detail', 1280], ['form', 390], ['list', 1920]] as const) {
    it(`${slug} at ${width}px: the page header starts and ends where the content does`, async () => {
      await page.viewport(width, 900);
      document.body.innerHTML = tpl(slug);
      await settle();
      const header = document.querySelector('cm-page-header')!.shadowRoot!.querySelector('header')!;
      const content = document.querySelector('cm-page')!.shadowRoot!.querySelector('.content')!;
      const hs = getComputedStyle(header), cs = getComputedStyle(content);
      const hr = header.getBoundingClientRect(), cr = content.getBoundingClientRect();
      expect(Math.round(hr.left + parseFloat(hs.paddingLeft))).toBe(Math.round(cr.left + parseFloat(cs.paddingLeft)));
      expect(Math.round(hr.right - parseFloat(hs.paddingRight))).toBe(Math.round(cr.right - parseFloat(cs.paddingRight)));
      // The header's background still runs edge to edge.
      expect(Math.round(hr.width)).toBe(width - (document.documentElement.scrollHeight > innerHeight ? innerWidth - document.documentElement.clientWidth : 0));
    });
  }

  it('a page header inside the page content keeps its own padding', async () => {
    document.body.innerHTML = '<cm-page width="detail"><div style="width:1100px"><cm-page-header heading="Inner"></cm-page-header></div></cm-page>';
    await settle();
    const header = document.querySelector('cm-page-header')!.shadowRoot!.querySelector('header')!;
    expect(getComputedStyle(header).paddingLeft).toBe('24px');
  });

  it('form: a create page shows its Save action before anything is typed', async () => {
    document.body.innerHTML = tpl('form');
    await settle();
    const bar = document.querySelector('cm-save-bar')!;
    expect(getComputedStyle(bar).display).not.toBe('none');
    expect(bar.getBoundingClientRect().height).toBeGreaterThan(0);
  });

  it('detail: links in info items use the link colour, not the browser blue, with a 24px target', async () => {
    document.body.innerHTML = tpl('detail');
    await settle();
    const a = document.querySelector('cm-info-item a')!;
    const probe = document.createElement('span');
    probe.style.color = 'var(--cm-text-attention)';
    document.body.append(probe);
    expect(getComputedStyle(a).color).toBe(getComputedStyle(probe).color);
    expect(getComputedStyle(a).color).not.toBe('rgb(0, 0, 238)');
    expect(a.getBoundingClientRect().height).toBeGreaterThanOrEqual(24);
  });

  it('dashboard: metric tiles and cards have the same padding, and the cards are one variant', async () => {
    document.body.innerHTML = tpl('dashboard');
    await settle();
    const tile = getComputedStyle(document.querySelector('cm-metric')!.shadowRoot!.querySelector('.tile')!).paddingTop;
    const cards = [...document.querySelectorAll('cm-layout cm-card')];
    const pads = cards.map((c) => getComputedStyle(c.shadowRoot!.querySelector('section')!).paddingTop);
    expect(new Set(cards.map((c) => c.getAttribute('variant'))).size).toBe(1);
    expect(new Set([tile, ...pads])).toEqual(new Set(['16px']));
  });
});
