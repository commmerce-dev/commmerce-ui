// P14: a refused link (javascript:, data:, an unknown scheme) rendered an <a> with no href: not focusable as a link,
// Enter did nothing on a menu item, a card or tile looked clickable and wasn't. Components now take their non-link
// branch (a button or text) for a refused link, warn once per scheme in the console, accept a URL object, and message
// attachments accept the blob: addresses the app created.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import '../src/index.js';
import { safeHref } from '../src/base.js';

const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
const settle = async (el: any) => { for (let i = 0; i < 3; i++) { await el.updateComplete; await frame(); } };
/** Every <a> in the element's shadow tree (and nested ones), with or without href. */
const anchors = (root: Element) => {
  const out: HTMLAnchorElement[] = [];
  const walk = (r: ShadowRoot | Element) => {
    for (const el of r.querySelectorAll('*')) {
      if (el instanceof HTMLAnchorElement) out.push(el);
      if (el.shadowRoot) walk(el.shadowRoot);
    }
  };
  if (root.shadowRoot) walk(root.shadowRoot);
  return out;
};
const BAD = 'javascript:alert(1)';
let warn: ReturnType<typeof vi.spyOn>;
beforeEach(() => { document.body.innerHTML = ''; warn = vi.spyOn(console, 'warn').mockImplementation(() => {}); });
afterEach(() => { warn.mockRestore(); });

// [tag, markup, set the refused link]. Each must render no <a> without href (and no unsafe one).
const SITES: [string, string, (el: any, h: string) => void][] = [
  ['cm-action-menu', '<cm-action-menu label="More" open></cm-action-menu>', (el, h) => { el.items = [{ label: 'Open', href: h }]; }],
  ['cm-bottom-navigation', '<cm-bottom-navigation></cm-bottom-navigation>', (el, h) => { el.items = [{ label: 'Orders', icon: 'cart', href: h }]; }],
  ['cm-bottom-sheet', '<cm-bottom-sheet heading="More" open></cm-bottom-sheet>', (el, h) => { el.items = [{ label: 'Open', href: h }]; }],
  ['cm-mobile-menu', '<cm-mobile-menu open></cm-mobile-menu>', (el, h) => { el.items = [{ label: 'Orders', href: h }]; }],
  ['cm-side-navigation', '<cm-side-navigation></cm-side-navigation>', (el, h) => { el.items = [{ label: 'Orders', icon: 'cart', href: h }, { label: 'Products', href: h, items: [{ label: 'All', href: '/p' }] }]; }],
  ['cm-notification-panel', '<cm-notification-panel open></cm-notification-panel>', (el, h) => { el.items = [{ title: 'Order', href: h }]; el.moreHref = h; }],
  ['cm-card', '<cm-card heading="Orders" variant="interactive"></cm-card>', (el, h) => { el.href = h; }],
  ['cm-metric', '<cm-metric label="Orders" value="3"></cm-metric>', (el, h) => { el.href = h; }],
  ['cm-report-tile', '<cm-report-tile heading="Sales"></cm-report-tile>', (el, h) => { el.href = h; }],
  ['cm-empty-state', '<cm-empty-state heading="None" action="Add"></cm-empty-state>', (el, h) => { el.actionHref = h; }],
  ['cm-app-card', '<cm-app-card name="App" rating="4.5" reviews="10"></cm-app-card>', (el, h) => { el.href = h; el.reviewsHref = h; }],
  ['cm-button', '<cm-button>Open</cm-button>', (el, h) => { el.href = h; }],
  ['cm-page-header', '<cm-page-header heading="Edit"></cm-page-header>', (el, h) => { el.backHref = h; el.breadcrumbs = [{ label: 'Orders', href: h }]; }],
  ['cm-message', '<cm-message author="Asha">Hi</cm-message>', (el, h) => { el.attachments = [{ name: 'a.pdf', href: h }]; }],
  ['cm-resource-item', '<cm-resource-list><cm-resource-item value="1" label="One"><span>One</span></cm-resource-item></cm-resource-list>', (el, h) => { el.href = h; }],
  ['cm-board-card', '<cm-board label="B"><cm-board-column heading="To do"><cm-board-card heading="Task"></cm-board-card></cm-board-column></cm-board>', (el, h) => { el.href = h; }],
  ['cm-calendar', '<cm-calendar label="Plan" date="2026-11-18"><cm-calendar-event value="e" heading="Call" start="2026-11-18T10:00" end="2026-11-18T10:30"></cm-calendar-event></cm-calendar>', (el, h) => { el.querySelector('cm-calendar-event').href = h; }],
  ['cm-account-menu', '<cm-account-menu name="Asha" open></cm-account-menu>', (el, h) => { el.items = [{ label: 'Profile', href: h }]; }],
  ['cm-smart-tip', '<cm-smart-tip heading="Add products">Start here</cm-smart-tip>', (el, h) => { el.href = h; }],
];

describe('a refused link takes the non-link branch (P14)', () => {
  for (const [tag, markup, set] of SITES) {
    it(tag, async () => {
      for (const bad of [BAD, 'data:text/html,x', 'ftp://x.example/a']) {
        document.body.innerHTML = markup;
        const el = document.querySelector(tag) as any;
        await settle(el);
        set(el, bad);
        el.requestUpdate?.();
        await settle(el);
        if (tag === 'cm-calendar') await settle(el.querySelector('cm-calendar-event'));
        const bare = anchors(el).filter((a) => !a.hasAttribute('href'));
        expect(bare.map((a) => a.outerHTML.slice(0, 80)), `${tag} ${bad}`).toEqual([]);
      }
    });
  }

  it('Enter on a menu item with a refused link chooses it (cm-select), like any action', async () => {
    document.body.innerHTML = '<button id="t">t</button><cm-action-menu label="More"></cm-action-menu>';
    const menu = document.querySelector('cm-action-menu') as any;
    menu.items = [{ label: 'Open', value: 'open', href: BAD }];
    await settle(menu);
    const chosen: string[] = [];
    menu.addEventListener('cm-select', (e: CustomEvent) => chosen.push(e.detail.value));
    menu.open = true;
    await settle(menu);
    const item = menu.shadowRoot.querySelector('[part="item"]') as HTMLElement;
    expect(item.localName).toBe('button');
    item.focus();
    await userEvent.keyboard('{Enter}');
    expect(chosen).toEqual(['open']);
  });

  it('a card with a refused link fires cm-action when clicked, as a button card does', async () => {
    document.body.innerHTML = '<cm-card heading="Orders" variant="interactive"></cm-card>';
    const card = document.querySelector('cm-card') as any;
    card.href = BAD;
    await settle(card);
    const acted = vi.fn();
    card.addEventListener('cm-action', acted);
    (card.shadowRoot.querySelector('[part="control"]') as HTMLElement).click();
    expect(acted).toHaveBeenCalledTimes(1);
  });
});

describe('safeHref extras (P14)', () => {
  it('warns once per refused scheme, and not for allowed links', () => {
    safeHref('vbscript:x'); safeHref('vbscript:y'); safeHref('/ok'); safeHref('https://ok.example');
    const calls = warn.mock.calls.filter((c) => String(c[0]).includes('vbscript:'));
    expect(calls).toHaveLength(1);
    expect(String(calls[0][0])).toMatch(/refused/);
    expect(warn.mock.calls.some((c) => /https:|\/ok/.test(String(c[0])))).toBe(false);
  });

  it('a URL object is read as its address: cm-button href = new URL(...) is a link', async () => {
    expect(safeHref(new URL('https://example.com/a?b=1'))).toBe('https://example.com/a?b=1');
    expect(safeHref(new URL('javascript:alert(1)'))).toBeUndefined();
    document.body.innerHTML = '<cm-button>Docs</cm-button>';
    const b = document.querySelector('cm-button') as any;
    b.href = new URL('https://example.com/docs');
    await settle(b);
    expect(b.shadowRoot.querySelector('a')!.getAttribute('href')).toBe('https://example.com/docs');
  });

  it('message attachments accept a blob: address the app made; data: is still refused', async () => {
    const blob = URL.createObjectURL(new Blob(['x'], { type: 'text/plain' }));
    document.body.innerHTML = '<cm-message author="Asha">Hi</cm-message>';
    const m = document.querySelector('cm-message') as any;
    m.attachments = [{ name: 'a.txt', href: blob }, { name: 'b.txt', href: 'data:text/plain,b' }];
    await settle(m);
    const files = [...m.shadowRoot.querySelectorAll('.file')] as HTMLElement[];
    expect(files.map((f) => f.localName)).toEqual(['a', 'span']);
    expect(files[0].getAttribute('href')).toBe(blob);
    expect(safeHref(blob)).toBeUndefined();
    expect(safeHref(blob, { blob: true })).toBe(blob);
  });

  // P50: edges of the P14 fix.
  it('a long scheme is cut in its warning, and hundreds of schemes give at most 21 warnings (P50)', () => {
    warn.mockClear();
    safeHref(`x${'y'.repeat(100_000)}:z`);
    expect(warn.mock.calls.length).toBeLessThanOrEqual(1);
    for (const [msg] of warn.mock.calls) expect(String(msg).length).toBeLessThan(400);
    for (let i = 0; i < 300; i++) safeHref(`s${i}x:z`);
    expect(warn.mock.calls.length).toBeLessThanOrEqual(21);
  });

  it('a URL object from another frame is read as its address (P50)', async () => {
    const f = document.createElement('iframe');
    document.body.append(f);
    const OtherURL = (f.contentWindow as unknown as { URL: typeof URL }).URL;
    const u = new OtherURL('https://example.com/orders');
    expect(u instanceof URL).toBe(false);
    expect(safeHref(u)).toBe('https://example.com/orders');
    expect(safeHref(new OtherURL('javascript:alert(1)'))).toBeUndefined();
  });

  it('an account menu row with a refused link has no chevron; a mobile menu page with one has no Overview link (P50)', async () => {
    document.body.innerHTML = '<cm-account-menu name="Asha" open profile-href="javascript:alert(1)" org-name="Shop" org-href="/switch"></cm-account-menu>';
    const am = document.querySelector('cm-account-menu') as any;
    await settle(am);
    const rows = [...am.shadowRoot.querySelectorAll('.row')] as HTMLElement[];
    const profile = rows.find((r) => r.getAttribute('part') === 'profile')!;
    expect(profile.querySelector('.chev')).toBeNull();
    expect(profile.localName).toBe('div');
    const org = rows.find((r) => r !== profile)!;
    expect(org.querySelector('.chev')).not.toBeNull();
    document.body.innerHTML = '<cm-mobile-menu open></cm-mobile-menu>';
    const mm = document.querySelector('cm-mobile-menu') as any;
    mm.items = [{ label: 'Store', items: [{ label: 'Products', href: 'javascript:alert(1)', items: [{ label: 'Inventory', href: '/inventory' }] }] }];
    await settle(mm);
    mm._page = [0, 0];
    await settle(mm);
    const sub = mm.shadowRoot.querySelector('nav.sub');
    expect(sub).not.toBeNull();
    expect([...sub.querySelectorAll('li')].map((l: Element) => l.textContent!.trim())).toEqual(['Inventory']);
    expect(anchors(mm).filter((a) => !a.hasAttribute('href'))).toHaveLength(0);
  });
});
