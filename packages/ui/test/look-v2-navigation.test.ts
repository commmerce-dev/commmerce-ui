import { describe, it, expect, beforeAll, beforeEach, afterEach, afterAll, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import type { CmAppFrame, CmBottomNavigation, CmMobileMenu } from '../src/index.js';

// 1.35: the v2 look's navigation language. Every describe checks the default and refined looks too: they must not change.
const root = document.documentElement;
const frames = (n = 3) => new Promise((r) => { const f = () => (--n ? requestAnimationFrame(f) : r(null)); requestAnimationFrame(f); });
const rgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`; };
const NONE = 'rgba(0, 0, 0, 0)', ACCENT = rgb('#d4f542'), CHIP = rgb('#1c1c1f'), BLACK = rgb('#000000'), WHITE = rgb('#ffffff');
const inner = (sel: string, s: string) => document.querySelector(sel)!.shadowRoot!.querySelector(s) as HTMLElement;
const all = (sel: string, s: string) => [...document.querySelector(sel)!.shadowRoot!.querySelectorAll<HTMLElement>(s)];
const rect = (el: Element) => el.getBoundingClientRect();
const css = (el: Element, pseudo?: string) => getComputedStyle(el, pseudo);
const look = async (v: string) => { if (v) root.setAttribute('data-cm-look', v); else root.removeAttribute('data-cm-look'); await frames(); };

async function mount(markup: string, v = '') {
  if (v) root.setAttribute('data-cm-look', v);
  document.body.innerHTML = markup;
  for (const e of document.body.querySelectorAll('*')) await (e as HTMLElement & { updateComplete?: Promise<unknown> }).updateComplete;
  await frames();
}

beforeAll(async () => {
  const end = Date.now() + 10_000;
  while (!css(root).getPropertyValue('--cm-space-20') && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
  document.body.style.margin = '0';
});
beforeEach(() => { scrollTo(0, 0); });
afterEach(() => { root.removeAttribute('data-cm-look'); root.removeAttribute('data-cm-theme'); document.body.innerHTML = ''; });
afterAll(async () => { document.body.style.margin = ''; await page.viewport(414, 896); });

describe('bottom navigation: counts', () => {
  const NAV = `<cm-bottom-navigation>
    <cm-nav-item label="Home" icon="home" href="#home" current badge="3"></cm-nav-item>
    <cm-nav-item label="Orders" icon="bag" href="#orders" badge="250"></cm-nav-item>
    <cm-nav-item label="Apps" icon="apps" href="#apps" badge="New"></cm-nav-item>
    <cm-nav-item label="Chat" icon="chat" href="#chat"></cm-nav-item></cm-bottom-navigation>`;
  it('default and refined: a badge is not drawn, as before', async () => {
    await mount(NAV);
    for (const v of ['', 'refined']) {
      await look(v);
      for (const c of all('cm-bottom-navigation', '.count')) expect(css(c).display).toBe('none');
    }
  });
  it('v2, light and dark: white with black text, 99+ at most, a dot for words, never the accent', async () => {
    await mount(NAV, 'v2');
    for (const theme of ['light', 'dark']) {
      root.setAttribute('data-cm-theme', theme); await frames();
      const counts = all('cm-bottom-navigation', '.count');
      expect(counts.map((c) => c.textContent)).toEqual(['3', '99+', 'New']);
      for (const c of counts) { expect(css(c).backgroundColor).toBe(WHITE); expect(css(c).color).toBe(BLACK); }
      expect(rect(counts[2]).width).toBe(8);
      const bar = rect(inner('cm-bottom-navigation', 'nav'));
      for (const c of counts) { expect(rect(c).top).toBeGreaterThanOrEqual(bar.top); expect(rect(c).right).toBeLessThanOrEqual(bar.right); }
    }
  });
});

const SHELL = (o: { inMenu?: boolean; onBar?: boolean; menuItem?: boolean; extra?: number } = {}) => `<cm-app-frame ${o.menuItem === false ? '' : 'menu-item="more"'}>
  <cm-header-bar slot="header" store-name="Urban Loom"></cm-header-bar>
  <cm-side-navigation slot="navigation"><cm-nav-item label="Home" icon="home" href="#home" current></cm-nav-item>
    ${Array.from({ length: o.extra ?? 0 }, (_, i) => `<cm-nav-item label="Extra ${i}" icon="box" href="#x${i}"></cm-nav-item>`).join('')}</cm-side-navigation>
  <div id="content" style="height: 2400px">Page</div>
  <cm-bottom-navigation slot="bottom-navigation">
    <cm-nav-item label="Home" icon="home" href="#home" ${o.onBar ? 'current' : ''}></cm-nav-item>
    <cm-nav-item label="Orders" icon="bag" href="#orders"></cm-nav-item>
    <cm-nav-item label="More" icon="more" value="more"></cm-nav-item></cm-bottom-navigation>
  <cm-mobile-menu slot="mobile-menu" store="Urban Loom" user-name="Asha Rao">
    <cm-nav-item label="Panels">
      <cm-nav-item label="Customers" icon="users" href="#customers" ${o.inMenu ? 'current' : ''} badge="4"></cm-nav-item>
      <cm-nav-item label="Reports" icon="chart" href="#reports"></cm-nav-item>
      <cm-nav-item label="Settings" icon="settings"><cm-nav-item label="Tax" href="#tax"></cm-nav-item><cm-nav-item label="Staff" href="#staff"></cm-nav-item></cm-nav-item>
    </cm-nav-item></cm-mobile-menu></cm-app-frame>`;
const frame = () => document.querySelector('cm-app-frame') as CmAppFrame;
const tabs = () => all('cm-bottom-navigation', '.item');
const row = (label: string) => all('cm-mobile-menu', '.row').find((r) => r.textContent!.includes(label))!;

describe('"More" is the current tab while the page lives in the menu', () => {
  beforeEach(async () => { await page.viewport(390, 844); });
  it('v2: More takes the chip and the marker; a tab of the bar that is the page wins', async () => {
    await mount(SHELL({ inMenu: true }), 'v2');
    const more = tabs()[2];
    expect(css(more).backgroundColor).toBe(CHIP);
    expect(css(more, '::before').height).toBe('3px');
    expect(css(more, '::before').backgroundColor).toBe(ACCENT);
    expect(more.getAttribute('aria-current')).toBe('true');
    await mount(SHELL({ inMenu: true, onBar: true }), 'v2');
    expect(css(tabs()[2]).backgroundColor).toBe(NONE);
    expect(css(tabs()[0]).backgroundColor).toBe(CHIP);
  });
  it('default and refined: More looks like any other tab, as before', async () => {
    await mount(SHELL({ inMenu: true }));
    for (const v of ['', 'refined']) {
      await look(v);
      const [, other, more] = tabs();
      for (const p of ['color', 'backgroundColor', 'fontWeight'] as const) expect(css(more)[p]).toBe(css(other)[p]);
      expect(css(more, '::before').height).toBe('0px');
    }
  });
  it('follows the page as it moves into and out of the menu, from markup and from data', async () => {
    await mount(SHELL(), 'v2');
    const bar = document.querySelector('cm-bottom-navigation') as CmBottomNavigation, menu = document.querySelector('cm-mobile-menu') as CmMobileMenu;
    expect(bar.menuCurrent).toBe(false);
    const tax = menu.querySelector('[label="Tax"]')!;
    tax.setAttribute('current', ''); await frames(5);
    expect(menu.hasCurrentPage).toBe(true);
    expect(bar.menuCurrent).toBe(true);
    tax.removeAttribute('current'); await frames(5);
    expect(bar.menuCurrent).toBe(false);
    menu.items = [{ label: 'Panels', items: [{ label: 'Customers', href: '#c', current: true }] }]; await frames(5);
    expect(bar.menuCurrent).toBe(true);
  });
});

describe('mobile menu in the app frame', () => {
  beforeEach(async () => { await page.viewport(390, 844); });
  const open = async () => { frame().openMenu(); await frames(5); };
  it('default and refined: a full window of white cards, with nothing dimmed', async () => {
    await mount(SHELL({ inMenu: true })); await open();
    for (const v of ['', 'refined']) {
      await look(v);
      const box = rect(inner('cm-app-frame', '.menu'));
      expect([box.top, box.left, box.width, box.height].map(Math.round)).toEqual([0, 0, 390, 844]);
      expect(css(inner('cm-app-frame', '.scrim')).backgroundColor).toBe(NONE);
      expect(css(inner('cm-app-frame', '.menu')).borderTopWidth).toBe('0px');
      expect(css(inner('cm-mobile-menu', 'nav')).padding).toBe('20px');
      expect(css(inner('cm-mobile-menu', '.card')).display).toBe('block');
      expect(css(row('Reports')).paddingInlineStart).toBe('4px');
      expect(css(row('Customers')).paddingInlineStart).toBe('16px');
      expect(css(row('Customers'), '::before').width).toBe('0px');
      expect(css(row('Reports').querySelector('.go')!).display).not.toBe('none');
    }
  });
  it('v2: a black panel just above the bar, two columns of 48px rows with 20px icons', async () => {
    await mount(SHELL({ inMenu: true }), 'v2'); await open();
    const box = rect(inner('cm-app-frame', '.menu')), bar = rect(inner('cm-bottom-navigation', 'nav'));
    expect(css(inner('cm-app-frame', '.menu')).backgroundColor).toBe(BLACK);
    expect(Math.round(bar.top - box.bottom)).toBe(8);
    expect(Math.round(box.left)).toBe(8);
    expect(Math.round(box.right)).toBe(382);
    expect(box.top).toBeGreaterThan(rect(document.querySelector('cm-header-bar')!).bottom);
    const [a, b] = [rect(row('Customers')), rect(row('Reports'))];
    expect(Math.round(a.top)).toBe(Math.round(b.top));
    expect(b.left).toBeGreaterThan(a.right);
    expect(Math.round(a.height)).toBe(48);
    expect(rect(row('Reports').querySelector('.icon')!).width).toBe(20);
  });
  it('v2: a count stays on the label\'s line at 360px; one column at 320px, no word broken, and a fade where it scrolls', async () => {
    await page.viewport(360, 740);
    await mount(SHELL({ inMenu: true }), 'v2'); await open();
    const mid = (e: Element) => rect(e).top + rect(e).height / 2;
    const c = row('Customers'), badge = c.querySelector('.badge')!;
    expect(Math.abs(mid(badge) - mid(c.querySelector('.label')!))).toBeLessThan(3);
    expect(Math.round(rect(row('Reports')).top)).toBe(Math.round(rect(c).top));
    await page.viewport(320, 480); await frames(5);
    expect(rect(row('Reports')).top).toBeGreaterThan(rect(c).bottom);
    const menu = inner('cm-app-frame', '.menu');
    expect(menu.scrollHeight > menu.clientHeight + 1).toBe(menu.hasAttribute('data-cm-more-below'));
    expect(document.documentElement.scrollWidth).toBeLessThanOrEqual(320);
  });
  it('v2: the current row has the chip, white text, the accent marker at its start edge, and a white count', async () => {
    await mount(SHELL({ inMenu: true }), 'v2'); await open();
    const cur = row('Customers');
    expect(css(cur).backgroundColor).toBe(CHIP);
    expect(css(cur).color).toBe(WHITE);
    const mark = css(cur, '::before');
    expect([mark.width, mark.left, mark.backgroundColor]).toEqual(['3px', '0px', ACCENT]);
    expect(css(cur.querySelector('.badge')!).backgroundColor).toBe(WHITE);
    expect(css(row('Reports'), '::before').content).toBe('none');
  });
  it('v2: a row whose second screen holds the page is marked too', async () => {
    await mount(SHELL(), 'v2');
    document.querySelector('[label="Tax"]')!.setAttribute('current', ''); await frames();
    await open();
    expect(css(row('Settings')).backgroundColor).toBe(CHIP);
    expect(css(row('Settings'), '::before').width).toBe('3px');
  });
  it('v2: a long menu stays under the header and scrolls inside the panel', async () => {
    await mount(SHELL(), 'v2');
    (document.querySelector('cm-mobile-menu') as CmMobileMenu).items = [{ label: 'All', items: Array.from({ length: 60 }, (_, i) => ({ label: `Row ${i}`, href: `#r${i}` })) }];
    await open();
    const m = inner('cm-app-frame', '.menu');
    expect(m.scrollHeight).toBeGreaterThan(m.clientHeight);
    expect(rect(m).top).toBeGreaterThanOrEqual(rect(document.querySelector('cm-header-bar')!).bottom);
  });
  it('v2: a tap outside closes the menu and gives focus back; without menu-item the app stays in charge', async () => {
    await mount(SHELL(), 'v2');
    await userEvent.click(tabs()[2]); await frames(5);
    expect(frame().menuOpen).toBe(true);
    inner('cm-app-frame', '.scrim').click(); await frames(5);
    expect(frame().menuOpen).toBe(false);
    expect(document.querySelector('cm-bottom-navigation')!.shadowRoot!.activeElement).toBe(tabs()[2]);
    await mount(SHELL({ menuItem: false }), 'v2');
    frame().menuOpen = true; await frames(5);
    inner('cm-app-frame', '.scrim').click(); await frames(5);
    expect(frame().menuOpen).toBe(true);
  });
});

describe('app frame: a side navigation taller than the window', () => {
  beforeEach(async () => { await page.viewport(1440, 700); });
  it('v2: the header and the card keep their place while the page scrolls, and the card scrolls inside itself', async () => {
    await mount(SHELL({ extra: 40 }), 'v2');
    const card = inner('cm-side-navigation', 'nav'), header = document.querySelector('cm-header-bar')!;
    const before = [rect(header).top, rect(card).top, rect(card).bottom].map(Math.round);
    expect(before[2]).toBeLessThanOrEqual(700);
    scrollTo(0, 900); await frames();
    expect(scrollY).toBe(900);
    expect([rect(header).top, rect(card).top, rect(card).bottom].map(Math.round)).toEqual(before);
    expect(card.scrollHeight).toBeGreaterThan(card.clientHeight);
    const outer = inner('cm-app-frame', '.nav');
    expect(outer.scrollHeight - outer.clientHeight).toBeLessThanOrEqual(1);
    // No scrollbar is drawn (owner decision); the edge with more past it fades.
    expect(css(card).scrollbarWidth || 'none').toBe('none');
    // 24px plus the card's 10px padding: sticky stops at the padding, so the fade reaches past it to the edge.
    expect([css(card, '::after').height, css(card, '::after').bottom]).toEqual(['34px', '-10px']);
    card.scrollTop = card.scrollHeight; await frames();
    expect(card.hasAttribute('data-cm-more-below')).toBe(false);
    expect(card.hasAttribute('data-cm-more-above')).toBe(true);
  });
  it('v2: a menu that fits has no fade and is as tall as its rows', async () => {
    await mount(SHELL({ extra: 2 }), 'v2');
    const card = inner('cm-side-navigation', 'nav');
    expect(card.scrollHeight).toBeLessThanOrEqual(card.clientHeight);
    expect(card.hasAttribute('data-cm-more-below')).toBe(false);
  });
  it('default and refined: the card keeps its full height and scrolls in the frame, as before', async () => {
    await mount(SHELL({ extra: 40 }));
    for (const v of ['', 'refined']) {
      await look(v);
      const card = inner('cm-side-navigation', 'nav'), outer = inner('cm-app-frame', '.nav');
      expect(css(card).overflowY).toBe('visible');
      expect(rect(card).height).toBeGreaterThan(1400);
      expect(outer.scrollHeight).toBeGreaterThan(outer.clientHeight);
    }
  });
});

describe('link tabs as a section panel', () => {
  const PANEL = (attr = 'panel') => `<div style="width: 220px"><cm-link-tabs ${attr} label="Report sections">
    <cm-nav-item label="Sales" href="#sales" current></cm-nav-item><cm-nav-item label="Stock" href="#stock" badge="12"></cm-nav-item>
    <cm-nav-item label="Staff" href="#staff"></cm-nav-item><cm-nav-item label="Tax" href="#tax"></cm-nav-item></cm-link-tabs></div>`;
  const links = () => all('cm-link-tabs', 'a');
  // Mounts, then waits for the layout of that width: WebKit applies a resize of the test's frame to the styles later (a
  // real window is at once).
  const at = async (width: number, ...what: Parameters<typeof mount>) => {
    await page.viewport(width === 1000 ? 1200 : 1000, 800); await mount(...what); await frames(); await page.viewport(width, 800);
    await vi.waitFor(() => { const [a, b] = links(); expect(Math.round(rect(a).top) === Math.round(rect(b).top)).toBe(width === 1000); }, 5000);
  };
  it('v2, wide: a column; the current item has a chip, 600 weight and a 3px line in the text colour on the panel\'s start edge', async () => {
    await at(1200, PANEL(), 'v2');
    for (const [theme, ink, chip] of [['light', '#111113', '#e6e6ea'], ['dark', '#ededf0', '#18181b']]) {
      root.setAttribute('data-cm-theme', theme); await frames();
      const [cur, next] = links();
      expect(rect(next).top).toBeGreaterThan(rect(cur).bottom);
      expect(css(cur).backgroundColor).toBe(rgb(chip));
      expect(css(cur).fontWeight).toBe('600');
      const line = css(cur, '::after');
      expect(line.width).toBe('3px');
      expect(line.backgroundColor).toBe(rgb(ink));
      // The line lies on the panel's own start edge.
      expect(Math.round(rect(cur).left + parseFloat(line.left))).toBe(Math.round(rect(document.querySelector('cm-link-tabs')!).left));
      expect(css(next, '::after').backgroundColor).toBe(NONE);
    }
  });
  it('v2, rtl: the line is on the right edge', async () => {
    await at(1200, `<div dir="rtl">${PANEL()}</div>`, 'v2');
    const [cur] = links();
    expect(Math.round(rect(cur).right - parseFloat(css(cur, '::after').right))).toBe(Math.round(rect(document.querySelector('cm-link-tabs')!).right));
  });
  it('v2, 1000px and below: one row of chips with the line under the current one, not clipped', async () => {
    await at(1000, PANEL(), 'v2');
    const [cur, next] = links(), line = css(cur, '::after'), ul = rect(inner('cm-link-tabs', 'ul'));
    expect(Math.round(rect(cur).top)).toBe(Math.round(rect(next).top));
    expect(line.height).toBe('3px');
    const bottom = rect(cur).bottom - parseFloat(line.bottom);
    expect(bottom).toBeGreaterThan(rect(cur).bottom);
    expect(bottom).toBeLessThanOrEqual(ul.bottom + 0.5);
  });
  it('default and refined: the current item is the selected-row fill, with no line', async () => {
    await at(1200, PANEL());
    for (const v of ['', 'refined']) {
      await look(v);
      expect(css(links()[0], '::after').width).toBe('0px');
      expect(css(links()[0]).backgroundColor).not.toBe(NONE);
    }
  });
  it('without panel nothing changes in any look: one row, no chip margin', async () => {
    await page.viewport(1200, 800);
    await mount(PANEL(''));
    for (const v of ['', 'refined', 'v2']) {
      await look(v);
      const [cur, next] = links();
      expect(Math.round(rect(cur).top)).toBe(Math.round(rect(next).top));
      expect(css(cur).marginInlineStart).toBe('0px');
    }
  });
});

describe('select in v2: one chevron, 34px beside tabs and buttons', () => {
  const M = `<cm-select size="medium" accessible-label="Status"><option value="a" selected>Any status</option></cm-select>
    <cm-status-tabs><option value="a" selected>All</option><option value="b">Open</option></cm-status-tabs><cm-button>Export</cm-button>`;
  it('size="medium" is as tall as the tabs and the button, with one chevron and the field outline', async () => {
    await mount(M, 'v2');
    if (matchMedia('(pointer: coarse)').matches) return; // 44px there, see standard-1-6-phone
    const box = inner('cm-select', '.box');
    expect(rect(box).height).toBe(34);
    expect(rect(inner('cm-status-tabs', '.tabs')).height).toBe(34);
    expect(rect(inner('cm-button', '.btn')).height).toBe(34);
    expect(all('cm-select', 'cm-icon').length).toBe(1);
    expect(all('cm-select', 'select').length).toBe(0);
    expect(css(box).borderTopColor).toBe(rgb('#8c8c96'));
  });
  it('default look: medium stays 36px', async () => {
    await mount(M);
    if (matchMedia('(pointer: coarse)').matches) return;
    expect(rect(inner('cm-select', '.box')).height).toBe(36);
  });
});
