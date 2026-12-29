import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import { userEvent } from 'vitest/browser';

// 1.33: the opt-in v2 look (data-cm-look="v2"). The default and refined looks must not change.
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
const root = document.documentElement;
const rgb = (hex: string) => { const n = parseInt(hex.slice(1), 16); return `rgb(${n >> 16}, ${(n >> 8) & 255}, ${n & 255})`; };

async function mount(markup: string) {
  document.body.innerHTML = `${markup}<p id="away" style="margin-top: 200px">away</p>`;
  const els = [...document.body.querySelectorAll('*')].filter((e) => e.localName.startsWith('cm-')) as (HTMLElement & { updateComplete?: Promise<unknown> })[];
  for (const e of els) await e.updateComplete;
  // Earlier test files leave the real pointer wherever they last moved it; park it so :hover can't apply.
  await userEvent.hover(document.getElementById('away')!);
  await nextFrame();
}
const shadow = (sel: string, inner: string) => document.querySelector(sel)!.shadowRoot!.querySelector(inner) as HTMLElement;

beforeAll(async () => {
  const end = Date.now() + 10_000;
  while (!getComputedStyle(root).getPropertyValue('--cm-space-20') && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
});
afterEach(() => { root.removeAttribute('data-cm-look'); root.removeAttribute('data-cm-theme'); });

const MARKUP = `
  <cm-page-header heading="Merchants"></cm-page-header>
  <cm-badge tone="success">Open</cm-badge><cm-badge>Customer</cm-badge>
  <cm-button variant="primary">Save</cm-button>
  <cm-button icon="bell" icon-only label="Notifications" count="12"></cm-button>
  <cm-card heading="Brief">Text</cm-card>
  <cm-header-bar store-name="Urban Loom"></cm-header-bar>
  <cm-side-navigation label="Main"><cm-nav-item label="Home" icon="home" href="#home" current></cm-nav-item><cm-nav-item label="Orders" icon="bag" href="#orders"></cm-nav-item></cm-side-navigation>`;

describe('v2 look (1.33)', () => {
  it('the default look is unchanged by the switches the v2 look reads', async () => {
    await mount(MARKUP);
    expect(getComputedStyle(shadow('cm-page-header', 'h1')).fontFamily).toMatch(/^"?Poppins/);
    expect(getComputedStyle(shadow('cm-card', 'section')).boxShadow).toBe('none');
    expect(getComputedStyle(shadow('cm-card', 'section')).borderTopLeftRadius).toBe('8px');
    const badge = getComputedStyle(shadow("cm-badge[tone='success']", 'span'));
    expect(badge.borderTopWidth).toBe('0px');
    expect(badge.color).toBe(rgb('#387300'));
    expect(getComputedStyle(document.querySelector('cm-header-bar')!).backgroundColor).toBe(rgb('#ffffff'));
    const current = shadow('cm-side-navigation', ".item[aria-current='page']");
    expect(getComputedStyle(current).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(current, '::before').width).toBe('0px');
  });

  it('refined is unchanged too: tinted badge with a round dot, blue counts', async () => {
    root.setAttribute('data-cm-look', 'refined');
    await mount(MARKUP);
    const span = shadow("cm-badge[tone='success']", 'span');
    expect(getComputedStyle(span).borderTopWidth).toBe('0px');
    expect(getComputedStyle(span, '::before').width).toBe('6px');
    expect(getComputedStyle(span, '::before').borderTopLeftRadius).not.toBe('1.5px');
    expect(getComputedStyle(shadow('cm-button[count]', '.count')).backgroundColor).toBe(rgb('#446beb'));
  });

  it('v2: Inter, near-black action, black counts, 9px controls, 12px card with a hairline shadow', async () => {
    root.setAttribute('data-cm-look', 'v2');
    await mount(MARKUP);
    expect(getComputedStyle(shadow('cm-page-header', 'h1')).fontFamily).toMatch(/^"?Inter"?, "?Poppins/);
    const btn = getComputedStyle(shadow("cm-button[variant='primary']", '.btn'));
    expect(btn.backgroundColor).toBe(rgb('#111113'));
    expect(btn.borderTopLeftRadius).toBe('9px');
    expect(btn.height).toBe('34px');
    const count = getComputedStyle(shadow('cm-button[count]', '.count'));
    expect(count.backgroundColor).toBe(rgb('#111113'));
    expect(count.color).toBe(rgb('#ffffff'));
    const card = getComputedStyle(shadow('cm-card', 'section'));
    expect(card.borderTopLeftRadius).toBe('12px');
    expect(card.boxShadow).not.toBe('none');
    expect(getComputedStyle(root).getPropertyValue('--cm-bg-page').trim()).toBe('#f6f6f7');
    expect(getComputedStyle(root).getPropertyValue('--cm-accent').trim()).toBe('#d4f542');
  });

  it('v2: badges are white outlined chips with a square dot in the tone colour and default text', async () => {
    root.setAttribute('data-cm-look', 'v2');
    await mount(MARKUP);
    const span = shadow("cm-badge[tone='success']", 'span');
    const cs = getComputedStyle(span);
    expect(cs.backgroundColor).toBe(rgb('#ffffff'));
    expect(cs.color).toBe(rgb('#111113'));
    expect(cs.borderTopWidth).toBe('1px');
    expect(cs.borderTopLeftRadius).toBe('6px');
    const dot = getComputedStyle(span, '::before');
    expect(dot.width).toBe('6px');
    expect(dot.borderTopLeftRadius).toBe('1.5px');
    expect(dot.backgroundColor).toBe(rgb('#15803d'));
    expect(getComputedStyle(shadow("cm-badge[tone='neutral']", 'span'), '::before').content).toMatch(/^(none|normal)$/);
  });

  it('v2: the header sits on the page and the current navigation row is filled with an accent marker', async () => {
    root.setAttribute('data-cm-look', 'v2');
    await mount(MARKUP);
    expect(getComputedStyle(document.querySelector('cm-header-bar')!).backgroundColor).toBe(rgb('#f6f6f7'));
    const current = shadow('cm-side-navigation', ".item[aria-current='page']");
    expect(getComputedStyle(current).backgroundColor).toBe(rgb('#1c1c1f'));
    const marker = getComputedStyle(current, '::before');
    expect(marker.width).toBe('3px');
    expect(marker.backgroundColor).toBe(rgb('#d4f542'));
  });

  it('v2: tabs are a segmented switch on a track, board columns are a darker well, banners are outlined surfaces', async () => {
    const extra = `<cm-status-tabs><option value="a" selected>Tickets</option><option value="b">Inbox</option></cm-status-tabs>
      <cm-board label="Leads"><cm-board-column heading="New"></cm-board-column></cm-board>
      <cm-banner tone="success" heading="Product saved."></cm-banner>`;
    await mount(extra);
    // Default look first: underline, page-coloured column, filled banner.
    const tabs = () => shadow('cm-status-tabs', '.tabs');
    const chosen = () => shadow('cm-status-tabs', "button[aria-selected='true']");
    expect(getComputedStyle(tabs()).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(chosen(), '::after').height).toBe('2px');
    expect(getComputedStyle(shadow('cm-board-column', 'section')).backgroundColor).toBe(rgb('#f6f6f6'));
    expect(getComputedStyle(shadow('cm-banner', '.banner')).backgroundColor).toBe(rgb('#81bb47'));
    root.setAttribute('data-cm-look', 'v2');
    await nextFrame();
    expect(getComputedStyle(tabs()).backgroundColor).toBe(rgb('#ebebef'));
    expect(getComputedStyle(chosen()).backgroundColor).toBe(rgb('#ffffff'));
    expect(getComputedStyle(chosen(), '::after').height).toBe('0px');
    expect(getComputedStyle(shadow('cm-board-column', 'section')).backgroundColor).toBe(rgb('#f1f1f3'));
    const banner = getComputedStyle(shadow('cm-banner', '.banner'));
    expect(banner.backgroundColor).toBe(rgb('#ffffff'));
    expect(banner.borderTopWidth).toBe('1px');
  });

  it('metric emphasis (any look): accent and inverse fill the tile and use the fill\'s own text colours', async () => {
    await mount(`<cm-metric emphasis="accent" label="Waiting on you" value="4" hint="decisions"></cm-metric>
      <cm-metric emphasis="inverse" label="Agents" value="64" hint="booked" change="+2" trend="up"></cm-metric>
      <cm-card><cm-metric emphasis="accent" label="In a card" value="1"></cm-metric></cm-card>`);
    const [a, b, c] = [...document.querySelectorAll('cm-metric')].map((m) => m.shadowRoot!.querySelector('.tile') as HTMLElement);
    expect(getComputedStyle(a).backgroundColor).toBe(rgb('#1ec81a'));
    expect(getComputedStyle(a).color).toBe(rgb('#0a0b0a'));
    expect(getComputedStyle(b).backgroundColor).toBe(rgb('#000000'));
    expect(getComputedStyle(b.querySelector('.change')!).color).toBe(rgb('#b5b5b5'));
    expect(getComputedStyle(c).backgroundColor).toBe('rgba(0, 0, 0, 0)'); // flush inside a card: emphasis is ignored
    root.setAttribute('data-cm-look', 'v2');
    await nextFrame();
    expect(getComputedStyle(a).backgroundColor).toBe(rgb('#d4f542'));
  });

  it('v2 + dark theme uses the dark values, and the primary action inverts', async () => {
    root.setAttribute('data-cm-look', 'v2');
    root.setAttribute('data-cm-theme', 'dark');
    await mount(MARKUP);
    const cs = getComputedStyle(root);
    expect(cs.getPropertyValue('--cm-bg-page').trim()).toBe('#0b0b0c');
    expect(cs.getPropertyValue('--cm-bg-surface').trim()).toBe('#141416');
    expect(cs.getPropertyValue('--cm-text-default').trim()).toBe('#ededf0');
    expect(getComputedStyle(shadow("cm-button[variant='primary']", '.btn')).backgroundColor).toBe(rgb('#f4f4f5'));
    expect(getComputedStyle(shadow("cm-badge[tone='success']", 'span')).backgroundColor).toBe(rgb('#141416'));
  });
});

describe('1.33.1: the v2 header gets an edge once the page has scrolled', () => {
  it('no rule at the top, a hairline after scrolling; the default look never draws one', async () => {
    document.body.innerHTML = '<cm-app-frame><cm-header-bar slot="header" store-name="Urban Loom"></cm-header-bar><div style="height: 3000px">Tall page</div></cm-app-frame>';
    const frame = document.querySelector('cm-app-frame') as HTMLElement & { updateComplete: Promise<unknown> };
    await frame.updateComplete; await nextFrame();
    const header = frame.shadowRoot!.querySelector('.header') as HTMLElement;
    const settle = async (y: number) => { window.scrollTo(0, y); window.dispatchEvent(new Event('scroll')); await nextFrame(); };
    try {
      await settle(0);
      expect(header.classList.contains('scrolled')).toBe(false);
      await settle(200);
      expect(header.classList.contains('scrolled')).toBe(true);
      expect(getComputedStyle(header).boxShadow).toMatch(/0px 0px 0px 0px|none/); // default look: a 0px rule
      root.setAttribute('data-cm-look', 'v2');
      await nextFrame();
      expect(getComputedStyle(header).boxShadow).toContain('0px 1px 0px 0px');
      await settle(0);
      expect(getComputedStyle(header).boxShadow).toBe('none');
    } finally { window.scrollTo(0, 0); root.removeAttribute('data-cm-look'); }
  });
});

describe('1.33.1: in the v2 look a panel frame holds its shape while the page scrolls', () => {
  it('the caps that redraw the panel edge show only in v2, only with panel, and stick under the header', async () => {
    document.body.innerHTML = '<cm-app-frame panel><cm-header-bar slot="header" store-name="Urban Loom"></cm-header-bar><div style="height: 3000px">Tall page</div></cm-app-frame>';
    const frame = document.querySelector('cm-app-frame') as HTMLElement & { updateComplete: Promise<unknown> };
    await frame.updateComplete; await nextFrame();
    if (!frame.shadowRoot!.querySelector('.frame')!.classList.contains('wide')) return; // a narrow test window: the panel is edge to edge
    const cap = frame.shadowRoot!.querySelector('.hold.cap-a') as HTMLElement;
    const header = frame.shadowRoot!.querySelector('.header') as HTMLElement;
    expect(getComputedStyle(cap).opacity).toBe('0'); // default look: invisible
    root.setAttribute('data-cm-look', 'v2');
    try {
      await nextFrame();
      expect(getComputedStyle(cap).opacity).toBe('1');
      window.scrollTo(0, 600); window.dispatchEvent(new Event('scroll')); await nextFrame();
      // v2: a 4px gap + the 1px border below the header, wherever the page has scrolled to.
      expect(Math.round(cap.getBoundingClientRect().top - header.getBoundingClientRect().bottom)).toBe(5);
      expect(getComputedStyle(header).boxShadow).toMatch(/none|0px 0px 0px 0px/); // the held panel is the edge; no header rule
    } finally { window.scrollTo(0, 0); root.removeAttribute('data-cm-look'); }
  });
});

describe('1.33: cm-bottom-sheet pulls down to close on touch', () => {
  const touch = (el: Element, type: string, y: number) => {
    // Desktop Firefox and WebKit have no Touch constructor, so the event is a plain one that carries `touches`,
    // which is all the sheet reads.
    const ev = new Event(type, { bubbles: true, composed: true, cancelable: true });
    Object.defineProperty(ev, 'touches', { value: type === 'touchend' ? [] : [{ identifier: 1, target: el, clientX: 100, clientY: y }] });
    el.dispatchEvent(ev);
  };
  async function sheet() {
    document.body.innerHTML = '<cm-bottom-sheet heading="Order actions" open><cm-menu-item label="Mark as paid"></cm-menu-item></cm-bottom-sheet>';
    const el = document.querySelector('cm-bottom-sheet') as HTMLElement & { open: boolean; updateComplete: Promise<unknown> };
    await el.updateComplete; await nextFrame();
    return { el, panel: el.shadowRoot!.querySelector('.panel') as HTMLElement };
  }
  it('a short pull springs back and the sheet stays open', async () => {
    const { el, panel } = await sheet();
    touch(panel, 'touchstart', 400); touch(panel, 'touchmove', 430);
    expect(panel.style.transform).toBe('translateY(30px)');
    touch(panel, 'touchend', 430);
    expect(el.open).toBe(true);
    expect(panel.style.transform).toBe('');
  });
  it('a pull past 70px asks to close with reason swipe; cancelling keeps it open', async () => {
    const { el, panel } = await sheet();
    const reasons: string[] = [];
    const keep = (e: Event) => { reasons.push((e as CustomEvent).detail.reason); e.preventDefault(); };
    el.addEventListener('cm-close', keep);
    touch(panel, 'touchstart', 300); touch(panel, 'touchmove', 420); touch(panel, 'touchend', 420);
    expect(reasons).toEqual(['swipe']);
    expect(el.open).toBe(true);
    el.removeEventListener('cm-close', keep);
    touch(panel, 'touchstart', 300); touch(panel, 'touchmove', 420); touch(panel, 'touchend', 420);
    expect(el.open).toBe(false);
  });
});

describe('v2 look: secondary buttons (1.33.2)', () => {
  const M = '<cm-button id="s">See all</cm-button><cm-button id="p" variant="primary">Save</cm-button><cm-button id="t" variant="tertiary">More</cm-button><cm-button id="d" disabled>Off</cm-button>';
  it('default look: the field outline and no shadow, as before', async () => {
    await mount(M);
    const b = getComputedStyle(shadow('#s', '.btn'));
    expect(b.borderTopColor).toBe(rgb('#8b8b8b'));
    expect(b.boxShadow).toBe('none');
  });
  it('v2: a light border on secondary only; secondary and primary have a hairline shadow, tertiary and disabled none', async () => {
    root.setAttribute('data-cm-look', 'v2');
    await mount(M);
    const b = getComputedStyle(shadow('#s', '.btn'));
    expect(b.borderTopColor).toBe(rgb('#dcdce1'));
    expect(b.boxShadow).not.toBe('none');
    expect(getComputedStyle(shadow('#p', '.btn')).boxShadow).not.toBe('none');
    for (const id of ['#t', '#d']) expect(getComputedStyle(shadow(id, '.btn')).boxShadow, id).toBe('none');
    // Fields keep the darker outline: a field has no label inside it to mark its edge.
    document.body.insertAdjacentHTML('beforeend', '<cm-text-field id="f" label="Name"></cm-text-field>');
    await (document.querySelector('#f') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
    expect(getComputedStyle(document.documentElement).getPropertyValue('--cm-border-input').trim()).toBe('#8c8c96');
  });
});

describe('v2 look: the account button in the header (1.33.3)', () => {
  const M = '<cm-account-menu id="a" name="Mayank Kumar"></cm-account-menu>';
  it('default look: the strong ring, no shadow and the tinted avatar disc, as before', async () => {
    await mount(M);
    const b = getComputedStyle(shadow('#a', '.trigger.account'));
    expect(b.boxShadow).toBe('none');
    const av = (document.querySelector('#a') as HTMLElement).shadowRoot!.querySelector('cm-avatar') as HTMLElement;
    await (av as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
    expect(getComputedStyle(av.shadowRoot!.querySelector('.avatar')!).backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
  });
  it('v2: one white disc with the light button border and hairline shadow', async () => {
    root.setAttribute('data-cm-look', 'v2');
    await mount(M);
    const b = getComputedStyle(shadow('#a', '.trigger.account'));
    expect(b.borderTopColor).toBe(rgb('#dcdce1'));
    expect(b.boxShadow).not.toBe('none');
    const av = (document.querySelector('#a') as HTMLElement).shadowRoot!.querySelector('cm-avatar') as HTMLElement;
    await (av as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
    expect(getComputedStyle(av.shadowRoot!.querySelector('.avatar')!).backgroundColor).toBe('rgba(0, 0, 0, 0)');
  });
});

describe('v2 look: sub-items in the side menu (1.34)', () => {
  const M = `<cm-side-navigation id="n" label="Main" style="width: 220px">
    <cm-nav-item label="Home" icon="home" href="#home"></cm-nav-item>
    <cm-nav-item label="Customers" icon="users" expanded>
      <cm-nav-item label="Merchants" href="#m" current></cm-nav-item><cm-nav-item label="Brands" href="#b"></cm-nav-item>
    </cm-nav-item></cm-side-navigation>`;
  const rows = () => [...document.querySelector('#n')!.shadowRoot!.querySelectorAll<HTMLElement>('.sub .item')];
  it('default look: no guide line, and sub-items sit where they did', async () => {
    await mount(M);
    const [cur] = rows();
    expect(parseFloat(getComputedStyle(cur, '::after').width) || 0).toBe(0);
    expect(getComputedStyle(cur).marginInlineStart).toBe('8px');
    expect(getComputedStyle(cur).paddingInlineStart).toBe('40px');
  });
  it('v2: a hairline guide, rows start to the right of it, and the current row marks the guide', async () => {
    root.setAttribute('data-cm-look', 'v2');
    await mount(M);
    const [cur, other] = rows();
    const guide = getComputedStyle(other, '::after');
    expect(guide.width).toBe('1px');
    // The label has not moved: what the row gained in margin it lost in padding.
    const cs = getComputedStyle(cur);
    expect(parseFloat(cs.marginInlineStart) + parseFloat(cs.paddingInlineStart)).toBe(50);
    expect(parseFloat(cs.marginInlineStart)).toBeGreaterThan(10);
    // The guide sits outside the row's fill, and the accent marker lies on it.
    expect(parseFloat(guide.left)).toBeLessThan(0);
    const mark = getComputedStyle(cur, '::before');
    expect(mark.width).toBe('3px');
    expect(parseFloat(mark.left)).toBeLessThan(parseFloat(guide.left));
    expect(parseFloat(mark.left) + 3).toBeGreaterThan(parseFloat(guide.left) + 1);
  });
  it('v2: a folded section that holds the current page takes the fill and the marker', async () => {
    root.setAttribute('data-cm-look', 'v2');
    await mount(M);
    const parent = shadow('#n', '.parent');
    parent.click();
    await (document.querySelector('#n') as HTMLElement & { updateComplete: Promise<unknown> }).updateComplete;
    expect(parent.getAttribute('aria-expanded')).toBe('false');
    expect(getComputedStyle(parent, '::before').width).toBe('3px');
    expect(getComputedStyle(parent).backgroundColor).not.toBe('rgba(0, 0, 0, 0)');
  });
});

describe('the assistant tab in the bottom navigation (1.34)', () => {
  it('icon "assistant" draws the agent face, hidden from screen readers, and the label names the tab', async () => {
    await mount('<cm-bottom-navigation id="b" label="Main"><cm-nav-item label="Home" icon="home" href="#h" current></cm-nav-item><cm-nav-item label="Ask M" icon="assistant" value="ai"></cm-nav-item></cm-bottom-navigation>');
    const sr = document.querySelector('#b')!.shadowRoot!;
    const face = sr.querySelector('cm-agent')!;
    expect(face.getAttribute('aria-hidden')).toBe('true');
    expect(face.hasAttribute('follow')).toBe(true);
    expect(face.closest('.item')!.textContent).toContain('Ask M');
    expect(sr.querySelectorAll('cm-icon').length).toBe(1);
    await customElements.whenDefined('cm-agent');
  });
});

describe('count on an icon button, and the segmented control in v2 (1.34.1)', () => {
  it('a wide count stays within 6px of the button and sits above the icon', async () => {
    await mount('<cm-button id="b" icon="bell" icon-only label="Notifications" count="250"></cm-button>');
    const btn = shadow('#b', '.btn').getBoundingClientRect(), c = shadow('#b', '.count').getBoundingClientRect();
    const icon = shadow('#b', 'cm-icon').getBoundingClientRect();
    // 6px past the padding edge: 5 or 6 past the border box, by the button's border.
    expect(c.right - btn.right).toBeGreaterThanOrEqual(4);
    expect(c.right - btn.right).toBeLessThanOrEqual(6);
    expect(c.bottom).toBeLessThanOrEqual(icon.top + 1);
  });
  it('in the header the ring takes the header colour', async () => {
    root.setAttribute('data-cm-look', 'v2');
    await mount('<cm-header-bar store-name="Urban Loom"><cm-button slot="end" id="b" icon="bell" icon-only label="Notifications" count="3"></cm-button></cm-header-bar>');
    expect(getComputedStyle(shadow('#b', '.count')).boxShadow).toContain(rgb('#f6f6f7'));
  });
  const S = '<cm-segmented-control id="s" aria-label="View" value="a"><option value="a" selected>Board</option><option value="b">List</option></cm-segmented-control>';
  it('default look: the selected segment keeps its outline and has no shadow', async () => {
    await mount(S);
    const b = getComputedStyle(shadow('#s', 'button[aria-checked="true"]'));
    expect(b.borderTopColor).toBe(rgb('#8b8b8b'));
    expect(b.boxShadow).toBe('none');
  });
  it('v2: a white segment with a hairline shadow and no outline, like the tabs', async () => {
    root.setAttribute('data-cm-look', 'v2');
    await mount(S);
    const b = getComputedStyle(shadow('#s', 'button[aria-checked="true"]'));
    expect(b.borderTopColor).toBe('rgba(0, 0, 0, 0)');
    expect(b.boxShadow).not.toBe('none');
    expect(b.backgroundColor).toBe(rgb('#ffffff'));
  });
});

describe('v2: the header search button on narrow bars is a white tile (1.34.1)', () => {
  const M = '<div style="width: 390px"><cm-header-bar id="h"><cm-global-search slot="search" label="Search"></cm-global-search></cm-header-bar></div>';
  const btn = async () => { const h = document.querySelector('#h') as HTMLElement & { updateComplete: Promise<unknown> }; await nextFrame(); await h.updateComplete; return h.shadowRoot!.querySelector('.search-btn') as HTMLElement; };
  it('default look: no fill, as before', async () => {
    await mount(M);
    const b = await btn();
    expect(getComputedStyle(b).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    expect(getComputedStyle(b).boxShadow).toBe('none');
  });
  it('v2: white with the light border and hairline shadow', async () => {
    root.setAttribute('data-cm-look', 'v2');
    await mount(M);
    const cs = getComputedStyle(await btn());
    expect(cs.backgroundColor).toBe(rgb('#ffffff'));
    expect(cs.borderTopColor).toBe(rgb('#dcdce1'));
    expect(cs.boxShadow).not.toBe('none');
  });
});

describe('v2: menu weights (1.34.1)', () => {
  const M = `<cm-side-navigation id="n" label="Main" style="width: 220px"><cm-nav-item label="Home" icon="home" href="#home"></cm-nav-item>
    <cm-nav-item label="Customers" icon="users" expanded><cm-nav-item label="Merchants" href="#m" current></cm-nav-item><cm-nav-item label="Brands" href="#b"></cm-nav-item></cm-nav-item></cm-side-navigation>`;
  const w = (sel: string) => getComputedStyle(document.querySelector('#n')!.shadowRoot!.querySelector(sel)!).fontWeight;
  it('default look: regular rows, bold current row', async () => {
    await mount(M);
    expect(w('.item')).toBe('400');
    expect(w('.sub .item[aria-current]')).toBe('600');
  });
  it('v2: medium rows, regular sub-items, medium current sub-item', async () => {
    root.setAttribute('data-cm-look', 'v2');
    await mount(M);
    expect(w('.item')).toBe('500');
    expect(w('.sub .item[aria-current]')).toBe('500');
    expect(w('.sub .item:not([aria-current])')).toBe('400');
  });
});

describe('v2: menu row geometry', () => {
  const M = `<cm-side-navigation id="n" label="Main" style="width: 220px"><cm-nav-item label="Home" icon="home" href="#home" current></cm-nav-item>
    <cm-nav-item label="Tasks" icon="tasks" href="#t"></cm-nav-item>
    <cm-nav-item label="Customers" icon="users" expanded><cm-nav-item label="Merchants" href="#m"></cm-nav-item><cm-nav-item label="Brands" href="#b"></cm-nav-item></cm-nav-item></cm-side-navigation>`;
  const sr = () => document.querySelector('#n')!.shadowRoot!;
  it('default look: rows as before (8px in, 12px padding, 8px gap, no space between rows)', async () => {
    await mount(M);
    const [a, b] = [...sr().querySelectorAll<HTMLElement>('.item')];
    const cs = getComputedStyle(a);
    expect([cs.marginInlineStart, cs.paddingInlineStart, cs.columnGap, cs.borderTopLeftRadius]).toEqual(['8px', '12px', '8px', '6px']);
    expect(Math.round(b.getBoundingClientRect().top - a.getBoundingClientRect().bottom)).toBe(0);
  });
  it('v2: 34px rows 10px in, 10px padding, 10px gap, 8px corner, 2px apart; a short square-ended marker', async () => {
    root.setAttribute('data-cm-look', 'v2');
    await mount(M);
    const [a, b] = [...sr().querySelectorAll<HTMLElement>('.item')];
    const cs = getComputedStyle(a);
    expect([cs.minHeight, cs.marginInlineStart, cs.paddingInlineStart, cs.columnGap, cs.borderTopLeftRadius]).toEqual(['34px', '10px', '10px', '10px', '8px']);
    expect(Math.round(b.getBoundingClientRect().top - a.getBoundingClientRect().bottom)).toBe(2);
    const m = getComputedStyle(a, '::before');
    expect([m.top, m.bottom, m.left, m.width, m.borderTopRightRadius]).toEqual(['9px', '9px', '-10px', '3px', '2px']);
  });
  it('v2: the guide beside sub-items bridges the space between rows', async () => {
    root.setAttribute('data-cm-look', 'v2');
    await mount(M);
    const g = getComputedStyle(sr().querySelector('.sub .item')!, '::after');
    expect([g.top, g.bottom]).toEqual(['-1px', '-1px']);
  });
});

describe('v2: the parts take the prototype\'s values, the default look keeps its own', () => {
  const M = `
    <cm-button id="btn" variant="primary">Save</cm-button><cm-button id="off" variant="primary" disabled>Save</cm-button>
    <cm-tag id="tag">Winter launch</cm-tag><cm-badge id="wait" tone="information">Waiting</cm-badge>
    <cm-text-field id="tf" label="Name"></cm-text-field><cm-search id="se" label="Search"></cm-search>
    <cm-checkbox id="cb" label="Email me"></cm-checkbox><cm-toggle id="tg" label="On" checked></cm-toggle>
    <cm-card id="card" heading="Today">Text</cm-card><cm-avatar id="av" name="Meera"></cm-avatar><cm-avatar id="as" size="small" name="Meera"></cm-avatar>
    <cm-progress-bar id="pb" label="Done" value="60"></cm-progress-bar>
    <cm-segmented-control id="sc" aria-label="View" value="a"><option value="a" selected>Board</option><option value="b">List</option></cm-segmented-control>
    <cm-data-table id="dt"><table><thead><tr><th>Item</th></tr></thead><tbody><tr><td>Image</td></tr></tbody></table></cm-data-table>
    <cm-side-navigation id="nav" label="Main"><cm-nav-item label="Tasks" href="#t" badge="3"></cm-nav-item></cm-side-navigation>`;
  const css = (sel: string, inner: string) => getComputedStyle(shadow(sel, inner));
  const read = () => ({
    button: [css('#btn', '.btn').paddingInlineStart, css('#btn', '.btn').boxShadow === 'none', css('#off', '.btn').boxShadow === 'none'],
    tag: [css('#tag', '.tag').height, css('#tag', '.tag').borderTopWidth, css('#tag', '.tag').borderTopLeftRadius, css('#tag', '.tag').fontWeight],
    label: [css('#tf', '.label').fontSize, css('#tf', '.label').color],
    field: [css('#tf', '.input').paddingInlineStart, css('#tf', '.input').boxShadow === 'none'],
    search: [css('#se', '.box').height, css('#se', '.icon').display === 'none'],
    box: [css('#cb', '.box').borderTopLeftRadius, css('#tg', '.track').width],
    card: [css('#card', 'section').paddingInlineStart, css('#card', '.title').fontSize, css('#card', 'header').marginBottom],
    avatar: [css('#av', '.avatar').width, css('#av', '.avatar').fontWeight, css('#as', '.avatar').width],
    progress: css('#pb', '.track').height,
    segment: [css('#sc', '.options').borderTopWidth, css('#sc', '.options').borderTopLeftRadius],
    count: [css('#nav', '.badge').borderTopLeftRadius, css('#nav', '.badge').backgroundColor],
    row: css('#nav', '.item').minHeight,
    th: getComputedStyle(document.querySelector('#dt th')!).backgroundColor,
    td: getComputedStyle(document.querySelector('#dt td')!).height,
  });
  it('default look: as before', async () => {
    await mount(M);
    expect(read()).toEqual({
      button: ['16px', true, true], tag: ['24px', '1px', '9999px', '400'], label: ['13px', rgb('#000000')], field: ['12px', true],
      search: ['40px', false], box: ['4px', '36px'], card: ['16px', '16px', '16px'], avatar: ['36px', '500', '24px'], progress: '8px',
      segment: ['1px', '6px'], count: ['9999px', rgb('#446beb')], row: '36px', th: rgb('#f7f7f7'), td: '48px',
    });
  });
  it('v2: the prototype\'s sizes and weights', async () => {
    root.setAttribute('data-cm-look', 'v2');
    await mount(M);
    expect(read()).toEqual({
      button: ['14px', false, true], tag: ['22px', '0px', '6px', '500'], label: ['12px', rgb('#66666f')], field: ['11px', false],
      search: ['34px', true], box: ['4px', '32px'], card: ['18px', '15px', '8px'], avatar: ['34px', '600', '24px'], progress: '6px',
      segment: ['0px', '10px'], count: ['6px', rgb('#2a2a2e')], row: '34px', th: rgb('#ffffff'), td: '45px',
    });
    expect(getComputedStyle(shadow('#wait', 'span'), '::before').backgroundColor).toBe(rgb('#e9a23b'));
  });
  it('v2 keeps the outlines that must be seen: fields, empty tick boxes, switches', async () => {
    root.setAttribute('data-cm-look', 'v2');
    await mount(M);
    expect(css('#tf', '.input').borderTopColor).toBe(rgb('#8c8c96'));
    expect(css('#cb', '.box').borderTopColor).toBe(rgb('#111113'));
    expect(css('#tg', '.track').borderTopColor).toBe(rgb('#8c8c96'));
  });
});

describe('v2: side sheets float and menus highlight in grey', () => {
  const sheet = async () => {
    await mount('<cm-side-panel id="p" heading="New task">Text</cm-side-panel>');
    const p = document.querySelector('#p') as HTMLElement & { open: boolean; updateComplete: Promise<unknown> };
    p.open = true; await p.updateComplete; await nextFrame();
    await Promise.all(p.shadowRoot!.querySelector('.panel')!.getAnimations().map((a) => a.finished));
    const r = p.shadowRoot!.querySelector('.panel')!.getBoundingClientRect(), h = getComputedStyle(p.shadowRoot!.querySelector('.head')!), t = getComputedStyle(p.shadowRoot!.querySelector('h2')!);
    const out = { top: r.top, end: Math.round(document.documentElement.clientWidth - r.right), radius: getComputedStyle(p.shadowRoot!.querySelector('.panel')!).borderTopLeftRadius, head: h.height, bg: h.backgroundColor, title: [t.fontSize, t.fontWeight] };
    p.open = false; await p.updateComplete;
    return out;
  };
  it('the panel touches the edges in the default look and sits 12px in, rounded, in v2', async () => {
    if (window.innerWidth < 600) return; // a narrow test window uses the phone layout in every look
    const before = await sheet();
    expect([before.top, before.end, before.radius]).toEqual([0, 0, '0px']);
    expect(before.title).toEqual(['14px', '500']);
    root.setAttribute('data-cm-look', 'v2');
    const after = await sheet();
    expect([after.top, after.end, after.radius]).toEqual([12, 12, '16px']);
    expect([after.head, after.bg]).toEqual(['62px', rgb('#000000')]);
    expect(after.title).toEqual(['16px', '600']);
  });
  it('the highlighted menu row is black in the default look and light grey with dark text in v2', async () => {
    const row = async () => {
      await mount('<cm-action-menu id="m" label="Menu"><cm-menu-item label="Rename"></cm-menu-item><cm-menu-item label="Copy"></cm-menu-item></cm-action-menu>');
      const m = document.querySelector('#m') as HTMLElement & { updateComplete: Promise<unknown> };
      shadow('#m', '.trigger').focus();
      await userEvent.keyboard('{ArrowDown}'); await m.updateComplete; await nextFrame();
      const cs = getComputedStyle(shadow('#m', '.item.active'));
      const out = [cs.backgroundColor, cs.color, cs.fontWeight];
      await userEvent.keyboard('{Escape}');
      return out;
    };
    const before = await row();
    expect(before.slice(1)).toEqual([rgb('#ffffff'), '400']);
    root.setAttribute('data-cm-look', 'v2');
    expect(await row()).toEqual([rgb('#f1f1f3'), rgb('#111113'), '500']);
  });
});

describe('v2: a plain toast hides its close button with a mouse, but never from the keyboard', () => {
  const close = async (attrs: string) => {
    await mount(`<cm-toast-region id="r"><cm-toast message="Saved" ${attrs}></cm-toast></cm-toast-region>`);
    return document.querySelector('cm-toast')!.shadowRoot!.querySelector('.close') as HTMLElement;
  };
  it('hidden when plain, shown when it takes focus; a failure and a toast with an action keep it', async () => {
    if (!matchMedia('(pointer: fine)').matches) return;
    expect(getComputedStyle(await close('')).position).not.toBe('absolute');
    root.setAttribute('data-cm-look', 'v2');
    const plain = await close('');
    expect(getComputedStyle(plain).position).toBe('absolute');
    plain.focus();
    expect(getComputedStyle(plain).position).not.toBe('absolute');
    expect(getComputedStyle(await close('tone="critical"')).position).not.toBe('absolute');
    expect(getComputedStyle(await close('action-label="Undo"')).position).not.toBe('absolute');
  });
});

describe('cm-side-navigation variant="list": the light list of a section\'s own pages', () => {
  const M = `<cm-side-navigation id="n" variant="list" label="Tasks" collapsed collapsible>
    <cm-nav-item label="My tasks" icon="tasks" href="#mine" current badge="3"></cm-nav-item>
    <cm-nav-item label="Projects"><cm-nav-item label="Website" icon="folder" href="#w"></cm-nav-item><cm-nav-item label="Stores" href="#s"></cm-nav-item></cm-nav-item></cm-side-navigation>`;
  const sr = () => document.querySelector('#n')!.shadowRoot!;
  for (const look of ['', 'v2']) it(`${look || 'default'} look: a light card, dark text, a marked current row`, async () => {
    if (look) root.setAttribute('data-cm-look', look);
    await mount(M);
    expect(getComputedStyle(sr().querySelector('nav')!).backgroundColor).toBe(rgb('#ffffff'));
    const cur = sr().querySelector('.item[aria-current]')!;
    expect(getComputedStyle(cur).fontWeight).toBe('600');
    expect(getComputedStyle(cur).color).toBe(getComputedStyle(document.querySelector('#away')!).color === '' ? '' : look ? rgb('#111113') : rgb('#000000'));
    expect(getComputedStyle(cur, '::before').width).toBe('3px');
    expect(getComputedStyle(sr().querySelector('.badge')!).backgroundColor).toBe('rgba(0, 0, 0, 0)');
  });
  it('groups are headings over rows that are always open, and it never collapses to a rail', async () => {
    await mount(M);
    const group = sr().querySelector('.group ul')!;
    expect(document.querySelector('#n')!.shadowRoot!.getElementById(group.getAttribute('aria-labelledby')!)!.textContent).toBe('Projects');
    expect([...group.querySelectorAll('.item')].map((e) => e.textContent!.trim())).toEqual(['Website', 'Stores']);
    expect(sr().querySelector('.toggle')).toBe(null);
    expect(sr().querySelector('cm-tooltip')).toBe(null);
    expect(getComputedStyle(sr().querySelector('.item')!).display).toBe('flex');
  });
  it('the arrow keys move through every row, and a choice fires cm-navigate', async () => {
    await mount(M);
    const rows = [...sr().querySelectorAll<HTMLElement>('.item')];
    rows[0].focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(sr().activeElement).toBe(rows[1]);
    await userEvent.keyboard('{End}');
    expect(sr().activeElement).toBe(rows[2]);
    const seen: string[] = [];
    document.querySelector('#n')!.addEventListener('cm-navigate', (e) => { e.preventDefault(); seen.push((e as CustomEvent).detail.value); });
    rows[1].click();
    expect(seen).toEqual(['#w']);
  });
});
