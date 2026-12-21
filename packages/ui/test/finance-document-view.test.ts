// 1.32 finance: cm-document-view (split view, paper, ribbon, layout by its own width).
import { describe, it, expect, beforeEach, afterEach, beforeAll, afterAll } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import { resetStrings, setStrings } from '../src/index.js';
import type { CmDocumentView } from '../src/index.js';

const VIEW = `<cm-document-view status="Sent" status-tone="attention" paper list-label="Invoices">
  <nav slot="list"><a href="#a">Northwind Retail · ₹2,70,200</a><a href="#b">Sunrise Diagnostics · ₹1,00,000</a></nav>
  <h2 slot="toolbar">MRL/26-27/0158</h2>
  <div id="sheet" style="height: 600px">Tax invoice</div>
  <div slot="aside" id="pay" style="height: 120px">Payment</div>
</cm-document-view>`;
async function mount(width: number, markup = VIEW, attrs = '') {
  document.body.innerHTML = `<div id="wrap" style="width:${width}px" ${attrs}>${markup}</div>`;
  const el = document.querySelector('cm-document-view') as CmDocumentView;
  await el.updateComplete;
  await new Promise((r) => requestAnimationFrame(r));
  await el.updateComplete;
  return el;
}
const part = (el: CmDocumentView, sel: string) => el.shadowRoot!.querySelector(sel) as HTMLElement;
const shown = (e: Element) => getComputedStyle(e).display !== 'none';
const box = (e: Element) => e.getBoundingClientRect();

beforeAll(async () => { await page.viewport(1600, 900); });
afterAll(async () => { await page.viewport(414, 896); });
beforeEach(() => { document.body.innerHTML = ''; resetStrings(); });
afterEach(() => resetStrings());

describe('cm-document-view: layout by its own width', () => {
  it('820px or wider: the list beside the document, no Back to list; the aside below the document while the document pane is under 860px', async () => {
    const el = await mount(1100);
    expect(shown(part(el, '.list'))).toBe(true);
    expect(shown(part(el, '.back'))).toBe(false);
    expect(box(part(el, '.list')).right).toBeLessThanOrEqual(box(part(el, '.page')).left + 1);
    expect(box(part(el, '.aside')).top).toBeGreaterThanOrEqual(box(part(el, '.page')).bottom - 1);
  });

  it('below the document, the aside cards sit side by side when they fit (280px each or more)', async () => {
    const two = VIEW.replace('</cm-document-view>', '<div slot="aside" id="hist" style="height: 80px">History</div></cm-document-view>');
    await mount(1100, two);
    const pay = box(document.getElementById('pay')!), hist = box(document.getElementById('hist')!);
    expect(Math.abs(pay.top - hist.top)).toBeLessThan(2);
    expect(hist.left).toBeGreaterThanOrEqual(pay.right - 1);
    const narrow = await mount(500, two);
    expect(box(document.getElementById('hist')!).top).toBeGreaterThanOrEqual(box(document.getElementById('pay')!).bottom - 1);
    expect(narrow.view).toBe('document');
  });

  it('a document pane of 860px or wider: the aside sits to the end side of the paper, 280px or --cm-document-view-aside-width', async () => {
    const el = await mount(1200);
    expect(box(part(el, '.doc')).width).toBeGreaterThanOrEqual(860);
    const sheet = box(part(el, '.page')), aside = box(part(el, '.aside'));
    expect(aside.left).toBeGreaterThanOrEqual(sheet.right - 1);
    expect(Math.abs(aside.top - sheet.top)).toBeLessThan(2);
    expect(aside.width).toBeCloseTo(280, 0);
    el.style.setProperty('--cm-document-view-aside-width', '320px');
    await new Promise((r) => requestAnimationFrame(r));
    expect(box(part(el, '.aside')).width).toBeCloseTo(320, 0);
  });

  it('just under: a document pane of 859px keeps the aside below', async () => {
    const el = await mount(1100);
    el.style.setProperty('--cm-document-view-list-width', '240px');
    await new Promise((r) => requestAnimationFrame(r));
    expect(box(part(el, '.doc')).width).toBeLessThan(860);
    expect(box(part(el, '.aside')).top).toBeGreaterThanOrEqual(box(part(el, '.page')).bottom - 1);
  });

  it('both panes shown: the list and the toolbar stick at --cm-document-view-sticky-top (0 by default); one pane: the toolbar scrolls', async () => {
    const el = await mount(1100);
    expect(getComputedStyle(part(el, '.list')).position).toBe('sticky');
    expect(getComputedStyle(part(el, '.bar')).position).toBe('sticky');
    expect(getComputedStyle(part(el, '.bar')).top).toBe('0px');
    expect(getComputedStyle(part(el, '.frame')).overflow).toBe('clip'); // hidden would make the frame the scroller and stop sticking
    el.style.setProperty('--cm-document-view-sticky-top', '64px');
    expect(getComputedStyle(part(el, '.bar')).top).toBe('64px');
    expect(getComputedStyle(part(el, '.list')).top).toBe('64px');
    const narrow = await mount(600);
    expect(getComputedStyle(part(narrow, '.bar')).position).toBe('static');
  });

  it('scrolled: the toolbar stays at the top and paints over document content with its own z-index', async () => {
    const tall = VIEW.replace('<div id="sheet" style="height: 600px">Tax invoice</div>', '<div id="sheet" style="height: 2400px; position: relative; z-index: 5; background: red">Tax invoice</div>');
    const el = await mount(1100, tall);
    window.scrollTo(0, 600);
    await new Promise((r) => requestAnimationFrame(r));
    const bar = box(part(el, '.bar'));
    expect(Math.abs(bar.top)).toBeLessThan(2);
    const sheet = box(document.getElementById('sheet')!);
    const x = sheet.left + sheet.width / 2, y = bar.top + bar.height / 2;
    expect(sheet.top).toBeLessThan(y); // the document has scrolled under the toolbar
    expect(document.elementFromPoint(x, y)).toBe(el); // the toolbar (in the shadow root) is on top, not the sheet
    expect(el.shadowRoot!.elementFromPoint(x, y)?.closest('.bar')).toBe(part(el, '.bar'));
    window.scrollTo(0, 0);
  });

  it('inside a cm-app-frame, it sticks below the frame header', async () => {
    document.body.innerHTML = `<cm-app-frame><div slot="header" style="height: 56px">Header</div><div style="width: 1100px">${VIEW}</div></cm-app-frame>`;
    const frame = document.querySelector('cm-app-frame') as HTMLElement & { updateComplete: Promise<unknown> };
    await frame.updateComplete;
    const el = document.querySelector('cm-document-view') as CmDocumentView;
    await el.updateComplete;
    await new Promise((r) => setTimeout(r, 50));
    const header = frame.shadowRoot!.querySelector('.header')!.getBoundingClientRect().height;
    expect(header).toBeGreaterThan(0);
    expect(parseFloat(getComputedStyle(part(el, '.bar')).top)).toBeCloseTo(header, 0);
  });

  it('below 820px: the list hides behind Back to list, which shows it, fires cm-view-change and moves focus', async () => {
    const el = await mount(600);
    expect(shown(part(el, '.list'))).toBe(false);
    const back = part(el, '.back');
    expect(shown(back)).toBe(true);
    expect(back.textContent!.trim()).toBe('Back to list');
    let view = '';
    el.addEventListener('cm-view-change', (e) => { view = (e as CustomEvent).detail.view; });
    back.click();
    await el.updateComplete;
    expect(view).toBe('list');
    expect(el.getAttribute('view')).toBe('list');
    expect(shown(part(el, '.list'))).toBe(true);
    expect(shown(part(el, '.doc'))).toBe(false);
    await new Promise((r) => requestAnimationFrame(r));
    expect(el.shadowRoot!.activeElement).toBe(part(el, '.list'));
    el.showDocument();
    await el.updateComplete;
    expect(shown(part(el, '.doc'))).toBe(true);
    expect(view).toBe('document');
  });

  it('follows its container, not the window: a narrow column of a wide page gets the narrow layout', async () => {
    const el = await mount(700);
    expect(window.innerWidth).toBeGreaterThan(700);
    expect(shown(part(el, '.back'))).toBe(true);
  });

  it('nothing scrolls sideways at 360px', async () => {
    const el = await mount(360);
    expect(el.scrollWidth).toBeLessThanOrEqual(360);
    expect(part(el, '.frame').scrollWidth).toBeLessThanOrEqual(part(el, '.frame').clientWidth);
  });

  it('the list pane scrolls on its own, without a scrollbar', async () => {
    const many = Array.from({ length: 60 }, (_, i) => `<a href="#${i}" style="display:block;padding:12px">Invoice ${i}</a>`).join('');
    const el = await mount(1100, `<cm-document-view style="--cm-document-view-height: 400px"><nav slot="list">${many}</nav><div>Doc</div></cm-document-view>`);
    const list = part(el, '.list');
    expect(list.clientHeight).toBeLessThanOrEqual(400);
    expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
    expect(getComputedStyle(list).overflowY).toBe('auto');
    expect(getComputedStyle(list).scrollbarWidth).toBe('none');
  });
});

describe('cm-document-view: paper and ribbon', () => {
  it('paper is white with dark ink, also in the dark theme', async () => {
    const el = await mount(1100, VIEW, 'data-cm-theme="dark"');
    const sheetEl = part(el, '.page');
    expect(getComputedStyle(sheetEl).backgroundColor).toBe('rgb(255, 255, 255)');
    expect(getComputedStyle(sheetEl).color).toBe('rgb(10, 11, 10)');
    expect(getComputedStyle(sheetEl).boxShadow).not.toBe('none');
    expect(getComputedStyle(part(el, '.frame')).backgroundColor).not.toBe('rgb(255, 255, 255)');
  });

  it('status draws a ribbon in the tone\'s colour, read as "Status: Sent"; none without status', async () => {
    const el = await mount(1100);
    const ribbon = part(el, '.ribbon');
    expect(ribbon.textContent).toBe('Status: SentSent');
    expect(ribbon.querySelector('[aria-hidden]')!.textContent).toBe('Sent');
    const attention = getComputedStyle(document.documentElement).getPropertyValue('--cm-text-attention').trim();
    const probe = document.createElement('div'); probe.style.color = attention; document.body.append(probe);
    expect(getComputedStyle(ribbon).backgroundColor).toBe(getComputedStyle(probe).color);
    el.status = ''; await el.updateComplete;
    expect(part(el, '.ribbon')).toBeNull();
  });

  it('the ribbon sits in the end corner and mirrors in RTL', async () => {
    let el = await mount(1100);
    let sheet = box(part(el, '.page')), r = box(part(el, '.ribbon'));
    expect(r.left + r.width / 2).toBeGreaterThan(sheet.left + sheet.width / 2);
    el = await mount(1100, VIEW, 'dir="rtl"');
    sheet = box(part(el, '.page')); r = box(part(el, '.ribbon'));
    expect(r.left + r.width / 2).toBeLessThan(sheet.left + sheet.width / 2);
    expect(getComputedStyle(part(el, '.ribbon')).transform).not.toBe(getComputedStyle(document.body).transform);
  });
});

describe('cm-document-view: names and text', () => {
  it('names its panes; list-label renames the list', async () => {
    const el = await mount(1100);
    expect(part(el, '.list').getAttribute('aria-label')).toBe('Invoices');
    expect(part(el, '.page').getAttribute('aria-label')).toBe('Document');
    expect(part(el, '.aside').getAttribute('aria-label')).toBe('Details');
    expect(part(el, '.page').localName).toBe('article');
  });

  it('built-in text is localised', async () => {
    setStrings({ documentView: { back: 'Retour à la liste', listLabel: 'Factures', status: 'Statut : {status}' } });
    const el = await mount(600, '<cm-document-view status="Payée"><div>Facture</div></cm-document-view>');
    expect(part(el, '.back').textContent!.trim()).toBe('Retour à la liste');
    expect(part(el, '.list').getAttribute('aria-label')).toBe('Factures');
    expect(part(el, '.ribbon .sr').textContent).toBe('Statut : Payée');
  });

  it('Back to list is a real button reached with Tab', async () => {
    const el = await mount(600, '<button id="before">x</button>' + VIEW);
    (document.getElementById('before') as HTMLButtonElement).focus();
    await userEvent.tab();
    expect(el.shadowRoot!.activeElement).toBe(part(el, '.back'));
  });
});
