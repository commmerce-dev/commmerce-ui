// Review batch 2, R42: a nav section that has its own page (href + sub-items) keeps its link, and the mobile menu
// shows every level instead of dropping the third.
import { describe, it, expect } from 'vitest';
import { userEvent } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';

type El = HTMLElement & { updateComplete: Promise<unknown> };
const deep = () => { let a: Element | null = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };
const ITEMS = `<cm-nav-item label="Home" href="/"></cm-nav-item>
  <cm-nav-item label="Orders" icon="orders" href="/orders">
    <cm-nav-item label="Drafts" href="/orders/drafts"></cm-nav-item>
    <cm-nav-item label="Returns" href="/orders/returns"><cm-nav-item label="Refunds" href="/orders/returns/refunds"></cm-nav-item></cm-nav-item>
  </cm-nav-item>
  <cm-nav-item label="Products" icon="products"><cm-nav-item label="Inventory" href="/inv"></cm-nav-item></cm-nav-item>`;

describe('R42: cm-side-navigation parent with href', () => {
  async function mount() {
    document.body.innerHTML = `<cm-side-navigation>${ITEMS}</cm-side-navigation>`;
    const el = document.querySelector('cm-side-navigation') as El;
    await el.updateComplete;
    return el;
  }

  it('renders the parent as a link plus a separate show/hide button', async () => {
    const el = await mount();
    const link = el.shadowRoot!.querySelector('a.parent') as HTMLAnchorElement;
    expect(link.getAttribute('href')).toBe('/orders');
    expect(link.hasAttribute('aria-expanded')).toBe(false);
    const btn = el.shadowRoot!.querySelector('.expander') as HTMLButtonElement;
    expect(btn.getAttribute('aria-label')).toBe('Orders: sub-items');
    expect(btn.getAttribute('aria-expanded')).toBe('false');
    btn.click(); await el.updateComplete;
    expect(btn.getAttribute('aria-expanded')).toBe('true');
    expect((el.shadowRoot!.getElementById(btn.getAttribute('aria-controls')!) as HTMLElement).hidden).toBe(false);
  });

  it('a parent without href stays a single toggle button', async () => {
    const el = await mount();
    const products = [...el.shadowRoot!.querySelectorAll<HTMLElement>('button.parent')].find((b) => b.textContent!.includes('Products'))!;
    expect(products).toBeTruthy();
    expect(products.getAttribute('aria-expanded')).toBe('false');
  });

  it('clicking the link fires cm-navigate with the parent item and does not toggle', async () => {
    const el = await mount();
    let detail: any;
    el.addEventListener('cm-navigate', (e) => { detail = (e as CustomEvent).detail; e.preventDefault(); });
    (el.shadowRoot!.querySelector('a.parent') as HTMLElement).click();
    await el.updateComplete;
    expect(detail.href).toBe('/orders');
    expect(el.shadowRoot!.querySelector('.expander')!.getAttribute('aria-expanded')).toBe('false');
  });

  it('→ on the link opens the section and ← from a sub-item returns to the link', async () => {
    const el = await mount();
    const link = el.shadowRoot!.querySelector('a.parent') as HTMLElement;
    link.focus();
    await userEvent.keyboard('{ArrowRight}');
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('.expander')!.getAttribute('aria-expanded')).toBe('true');
    await userEvent.keyboard('{ArrowDown}');
    expect(deep()?.textContent).toContain('Drafts');
    await userEvent.keyboard('{ArrowLeft}');
    expect(deep()).toBe(link);
  });

  it('in the collapsed rail the section stays a button that opens the menu', async () => {
    const el = await mount();
    el.setAttribute('collapsed', '');
    await el.updateComplete;
    expect(el.shadowRoot!.querySelector('.expander')).toBeNull();
    expect(el.shadowRoot!.querySelectorAll('button.parent').length).toBe(2);
  });
});

describe('R42: cm-mobile-menu', () => {
  async function mount() {
    document.body.innerHTML = `<cm-mobile-menu><cm-nav-item label="Store">${ITEMS}</cm-nav-item></cm-mobile-menu>`;
    const el = document.querySelector('cm-mobile-menu') as El;
    await el.updateComplete;
    return el;
  }
  const rows = (el: El) => [...el.shadowRoot!.querySelectorAll<HTMLElement>('.card .row')];

  it('a row with href and sub-items opens a sub-page that starts with an Overview link to it', async () => {
    const el = await mount();
    rows(el).find((r) => r.textContent!.includes('Orders'))!.click();
    await el.updateComplete;
    const sub = rows(el);
    expect(sub[0].textContent!.trim()).toBe('Overview');
    expect(sub[0].getAttribute('href')).toBe('/orders');
  });

  it('lists the third level, indented, instead of dropping it', async () => {
    const el = await mount();
    rows(el).find((r) => r.textContent!.includes('Orders'))!.click();
    await el.updateComplete;
    const sub = rows(el);
    expect(sub.map((r) => r.textContent!.trim())).toEqual(['Overview', 'Drafts', 'Returns', 'Refunds']);
    const refunds = sub[3];
    expect(refunds.classList.contains('deep')).toBe(true);
    expect(refunds.getAttribute('href')).toBe('/orders/returns/refunds');
    expect(parseFloat(getComputedStyle(refunds).paddingInlineStart)).toBeGreaterThan(parseFloat(getComputedStyle(sub[1]).paddingInlineStart));
  });

  it('a row without href opens a sub-page without Overview', async () => {
    const el = await mount();
    rows(el).find((r) => r.textContent!.includes('Products'))!.click();
    await el.updateComplete;
    expect(rows(el).map((r) => r.textContent!.trim())).toEqual(['Inventory']);
  });
});
