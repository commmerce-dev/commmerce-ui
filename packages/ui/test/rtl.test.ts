import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '../src/index.js';
import type { CmSidePanel, CmPagination, CmSelect, CmStatusTabs, CmActionMenu, CmIcon, CmNotificationPanel, CmOptionGroup, CmDatePicker, CmDateRangePicker, CmCombobox, CmGlobalSearch, CmHeaderBar, CmMetric, CmBoard, CmCalendar } from '../src/index.js';

const shadow = (el: Element, sel: string) => el.shadowRoot!.querySelector(sel) as HTMLElement;
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
const mountRtl = async <T extends HTMLElement>(markup: string, sel: string): Promise<T> => {
  document.body.innerHTML = `<div dir="rtl">${markup}</div>`;
  const el = document.querySelector(sel) as T;
  await (el as any).updateComplete;
  return el;
};
/** Horizontal scale of an element's computed transform: -1 when mirrored. */
const scaleX = (el: Element) => new DOMMatrixReadOnly(getComputedStyle(el).transform === 'none' ? undefined : getComputedStyle(el).transform).a;

beforeEach(async () => {
  document.body.innerHTML = '';
  await page.viewport(1280, 800);
});
afterAll(async () => { await page.viewport(414, 896); });

describe('right-to-left', () => {
  it('side panel opens at the left edge (the end edge) in RTL, the right edge in LTR', async () => {
    const el = await mountRtl<CmSidePanel>('<cm-side-panel heading="Inquiry"><p>Robinson</p></cm-side-panel>', 'cm-side-panel');
    el.open = true; await el.updateComplete; await nextFrame();
    const r = shadow(el, 'dialog').getBoundingClientRect();
    expect(Math.round(r.left)).toBe(0);
    expect(Math.round(r.width)).toBe(450);
    el.open = false; await el.updateComplete;
    document.body.innerHTML = '<cm-side-panel heading="Inquiry"><p>Robinson</p></cm-side-panel>';
    const ltr = document.querySelector('cm-side-panel') as CmSidePanel;
    ltr.open = true; await ltr.updateComplete; await nextFrame();
    const l = shadow(ltr, 'dialog').getBoundingClientRect();
    expect(Math.round(l.right)).toBe(document.documentElement.clientWidth);
    ltr.open = false; await ltr.updateComplete;
  });

  it('notification panel sits under the top-left corner in RTL', async () => {
    const el = await mountRtl<CmNotificationPanel>('<cm-notification-panel></cm-notification-panel>', 'cm-notification-panel');
    el.open = true; await el.updateComplete; await nextFrame();
    const r = shadow(el, 'dialog').getBoundingClientRect();
    expect(Math.round(r.left)).toBe(20);
    el.open = false; await el.updateComplete;
  });

  it('pagination: previous sits on the right, next on the left, and their chevrons are mirrored', async () => {
    const el = await mountRtl<CmPagination>('<cm-pagination total="100" page="2" page-size="20"></cm-pagination>', 'cm-pagination');
    const prev = shadow(el, '.prev'), next = shadow(el, '.next');
    expect(prev.getBoundingClientRect().left).toBeGreaterThan(next.getBoundingClientRect().left);
    const prevIcon = prev.querySelector('cm-icon') as CmIcon, nextIcon = next.querySelector('cm-icon') as CmIcon;
    await prevIcon.updateComplete;
    // chevron-left in the "previous" button points right in RTL: towards the start, where previous pages are.
    expect(scaleX(prevIcon.shadowRoot!.querySelector('svg')!)).toBe(-1);
    expect(scaleX(nextIcon.shadowRoot!.querySelector('svg')!)).toBe(-1);
    // The rows picker's chevron sits at the inline end (left) of its select.
    const sel = el.shadowRoot!.querySelector('select')!.getBoundingClientRect();
    const chev = el.shadowRoot!.querySelector('.field cm-icon')!.getBoundingClientRect();
    expect(chev.left - sel.left).toBeLessThan(20);
  });

  it('only directional icons are mirrored, and mirror="never" opts out', async () => {
    document.body.innerHTML = `<div dir="rtl"><cm-icon name="chevron-right"></cm-icon><cm-icon name="close"></cm-icon><cm-icon name="search"></cm-icon>
      <cm-icon name="arrow-left" mirror="never"></cm-icon></div><cm-icon name="chevron-right"></cm-icon>`;
    const icons = [...document.querySelectorAll('cm-icon')] as CmIcon[];
    await Promise.all(icons.map((i) => i.updateComplete));
    expect(icons.map((i) => scaleX(i.shadowRoot!.querySelector('svg')!))).toEqual([-1, 1, 1, 1, 1]);
  });

  it('icon-only button: the count sits on the top-end corner (top-left in RTL)', async () => {
    const el = await mountRtl<HTMLElement>('<cm-button icon-only icon="bell" label="Notifications" count="3"></cm-button>', 'cm-button');
    const btn = shadow(el, 'button').getBoundingClientRect(), count = shadow(el, '.count').getBoundingClientRect();
    expect(count.left).toBeLessThan(btn.left);
    expect(count.right).toBeLessThan(btn.right);
    expect(count.top).toBeLessThan(btn.top);
  });

  it('log-out points the other way in RTL; refresh and the other 1.1 icons are drawn as is', async () => {
    document.body.innerHTML = `<div dir="rtl"><cm-icon name="log-out"></cm-icon><cm-icon name="refresh"></cm-icon><cm-icon name="mail"></cm-icon><cm-icon name="tasks"></cm-icon></div>`;
    const icons = [...document.querySelectorAll('cm-icon')] as CmIcon[];
    await Promise.all(icons.map((i) => i.updateComplete));
    expect(icons.map((i) => scaleX(i.shadowRoot!.querySelector('svg')!))).toEqual([-1, 1, 1, 1]);
  });

  it('1.28 icons: arrow-right, undo, refund, list and truck mirror in RTL; trending-up, receipt and sort are drawn as is', async () => {
    const names = ['arrow-right', 'undo', 'refund', 'list', 'truck', 'trending-up', 'receipt', 'sort'];
    document.body.innerHTML = `<div dir="rtl">${names.map((n) => `<cm-icon name="${n}"></cm-icon>`).join('')}</div>`;
    const icons = [...document.querySelectorAll('cm-icon')] as CmIcon[];
    await Promise.all(icons.map((i) => i.updateComplete));
    expect(icons.map((i) => scaleX(i.shadowRoot!.querySelector('svg')!))).toEqual([-1, -1, -1, -1, -1, 1, 1, 1]);
  });

  it('toggle: on moves the thumb to the end, inside the track, in both directions', async () => {
    document.body.innerHTML = '<cm-toggle checked label="Show"></cm-toggle><div dir="rtl"><cm-toggle checked label="Show"></cm-toggle></div>';
    const [ltr, rtl] = [...document.querySelectorAll('cm-toggle')] as any[];
    await ltr.updateComplete; await rtl.updateComplete;
    await new Promise((r) => setTimeout(r, 250)); // the thumb's transition
    for (const [el, end] of [[ltr, 'right'], [rtl, 'left']] as const) {
      const track = shadow(el, '.track').getBoundingClientRect(), thumb = shadow(el, '.thumb').getBoundingClientRect();
      expect(thumb.left).toBeGreaterThanOrEqual(track.left);
      expect(thumb.right).toBeLessThanOrEqual(track.right);
      if (end === 'right') expect(track.right - thumb.right).toBeLessThan(6); else expect(thumb.left - track.left).toBeLessThan(6);
    }
  });

  it('select: the open list lines up with the box on both edges', async () => {
    const el = await mountRtl<CmSelect>('<cm-select label="Status" style="width:300px"><option value="a">Alpha</option><option value="b">Beta</option></cm-select>', 'cm-select');
    shadow(el, '.box').click(); await el.updateComplete;
    const box = shadow(el, '.box').getBoundingClientRect();
    const list = shadow(el, '[role="listbox"]').getBoundingClientRect();
    expect(Math.round(list.right)).toBe(Math.round(box.right));
    expect(Math.round(list.left)).toBe(Math.round(box.left));
    // The chevron is at the inline end: the left side in RTL.
    expect(shadow(el, '.chev').getBoundingClientRect().left - box.left).toBeLessThan(box.width / 2);
  });

  it('action menu aligned to the end lines up with the trigger\'s left edge in RTL', async () => {
    const el = await mountRtl<CmActionMenu>('<div style="padding:0 300px"><cm-action-menu align="end"><cm-menu-item value="a">Archive order</cm-menu-item></cm-action-menu></div>', 'cm-action-menu');
    el.show(); await el.updateComplete;
    const trigger = shadow(el, '.trigger').getBoundingClientRect();
    const menu = shadow(el, '.pop').getBoundingClientRect();
    expect(Math.round(menu.left)).toBe(Math.round(trigger.left));
  });

  it('arrow keys follow the reading direction in status tabs and option groups', async () => {
    const tabs = await mountRtl<CmStatusTabs>('<cm-status-tabs><option value="all">All</option><option value="open">Open</option><option value="done">Done</option></cm-status-tabs>', 'cm-status-tabs');
    (shadow(tabs, '[role="tab"]') as HTMLButtonElement).focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(tabs.value).toBe('open'); // left is forward in RTL
    await userEvent.keyboard('{ArrowRight}');
    expect(tabs.value).toBe('all');
    const og = await mountRtl<CmOptionGroup>('<cm-option-group label="Size"><option value="s">S</option><option value="m">M</option></cm-option-group>', 'cm-option-group');
    og.focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(og.value).toBe('m');
    const seg = await mountRtl<CmOptionGroup>('<cm-segmented-control aria-label="View"><option value="board">Board</option><option value="list">List</option></cm-segmented-control>', 'cm-segmented-control');
    const [first, second] = [...seg.shadowRoot!.querySelectorAll('[role=radio]')].map((r) => r.getBoundingClientRect());
    expect(second.right).toBeLessThanOrEqual(first.left + 1); // the first option sits on the right
    seg.focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect(seg.value).toBe('list');
  });
  it('date picker with time: the time box follows the date box, to its left in RTL', async () => {
    const el = await mountRtl<CmDatePicker>('<cm-date-picker label="تاريخ" locale="en-GB" time value="2026-11-15T15:30" style="width:400px"></cm-date-picker>', 'cm-date-picker');
    const date = shadow(el, '.box:not(.time)').getBoundingClientRect();
    const time = shadow(el, '.box.time').getBoundingClientRect();
    expect(Math.round(time.top)).toBe(Math.round(date.top));
    expect(time.right).toBeLessThanOrEqual(date.left);
    expect(Math.round(date.right)).toBe(Math.round(el.getBoundingClientRect().right));
  });

  it('date picker: Left and Right follow the reading direction in the calendar grid; the popup starts at the right edge', async () => {
    const el = await mountRtl<CmDatePicker>('<cm-date-picker label="تاريخ" locale="en-GB" value="2026-11-15" style="width:320px"></cm-date-picker>', 'cm-date-picker');
    shadow(el, '.trigger').click(); await el.updateComplete; await el.updateComplete;
    const cell = () => el.shadowRoot!.activeElement as HTMLElement;
    expect(cell().dataset.date).toBe('2026-11-15');
    await userEvent.keyboard('{ArrowLeft}');
    await el.updateComplete; await el.updateComplete;
    expect(cell().dataset.date).toBe('2026-11-16'); // left is forward (the next day) in RTL
    await userEvent.keyboard('{ArrowRight}{ArrowRight}');
    await el.updateComplete; await el.updateComplete;
    expect(cell().dataset.date).toBe('2026-11-14');
    // Days run right to left: the 17th is to the left of the 16th.
    const x = (d: string) => shadow(el, `td[data-date="${d}"]`).getBoundingClientRect().left;
    expect(x('2026-11-17')).toBeLessThan(x('2026-11-16'));
    const box = shadow(el, '.box').getBoundingClientRect();
    const pop = shadow(el, '.pop').getBoundingClientRect();
    expect(Math.round(pop.right)).toBe(Math.round(box.right));
    // The calendar button is at the inline end: the left side.
    expect(shadow(el, '.trigger').getBoundingClientRect().left - box.left).toBeLessThan(box.width / 2);
    // "Previous month" chevron is mirrored (points right, towards the start).
    const icon = shadow(el, '.cal-nav').querySelector('cm-icon') as CmIcon;
    await icon.updateComplete;
    expect(scaleX(icon.shadowRoot!.querySelector('svg')!)).toBe(-1);
  });

  it('date range picker: grid arrows follow the reading direction; presets sit on the right', async () => {
    const el = await mountRtl<CmDateRangePicker>('<cm-date-range-picker label="Dates" presets="today" start="2026-11-03" end="2026-11-05"></cm-date-range-picker>', 'cm-date-range-picker');
    shadow(el, '.trigger').click(); await el.updateComplete; await el.updateComplete;
    await userEvent.keyboard('{ArrowLeft}');
    await el.updateComplete; await el.updateComplete;
    expect((el.shadowRoot!.activeElement as HTMLElement).dataset.date).toBe('2026-11-04');
    expect(shadow(el, '.presets').getBoundingClientRect().left).toBeGreaterThan(shadow(el, '.cal').getBoundingClientRect().left);
  });

  it('combobox: the list lines up with the box and tags start at the right', async () => {
    const el = await mountRtl<CmCombobox>('<cm-combobox label="Tags" multiple style="width:300px"><option value="a" selected>Alpha</option><option value="b">Beta</option></cm-combobox>', 'cm-combobox');
    (shadow(el, 'input') as HTMLInputElement).click(); await el.updateComplete;
    const box = shadow(el, '.box').getBoundingClientRect();
    const pop = shadow(el, '.pop').getBoundingClientRect();
    expect(Math.round(pop.left)).toBe(Math.round(box.left));
    expect(Math.round(pop.right)).toBe(Math.round(box.right));
    const tag = shadow(el, 'cm-tag').getBoundingClientRect();
    expect(box.right - tag.right).toBeLessThan(20);
    expect(shadow(el, '.chev').getBoundingClientRect().left - box.left).toBeLessThan(30);
  });

  it('app frame: the side navigation sits on the right and the page to its left; the rail\'s expand chevron is mirrored', async () => {
    const el = await mountRtl<any>(`<cm-app-frame><cm-side-navigation slot="navigation" collapsed collapsible>
      <cm-nav-item label="Orders" icon="bag" href="#o"></cm-nav-item></cm-side-navigation><cm-page>Page</cm-page></cm-app-frame>`, 'cm-app-frame');
    const nav = el.querySelector('cm-side-navigation');
    await nav.updateComplete; await nextFrame();
    // This file loads no tokens, so the frame's space-20 inset is 0 here; the side is what counts.
    expect(Math.round(nav.getBoundingClientRect().right)).toBe(document.documentElement.clientWidth);
    expect(shadow(el, 'main').getBoundingClientRect().right).toBeLessThanOrEqual(nav.getBoundingClientRect().left);
    const icon = shadow(nav, '[part="collapse-button"] cm-icon') as CmIcon;
    await icon.updateComplete;
    expect(scaleX(icon.shadowRoot!.querySelector('svg')!)).toBe(-1);
  });

  it('global search: results line up with the box, the icon sits at the right and the highlighted row has no side bar', async () => {
    const el = await mountRtl<CmGlobalSearch>('<cm-global-search value="ravi" style="width:360px;--cm-border-strong:#000"></cm-global-search>', 'cm-global-search');
    el.results = [{ label: 'Leads', items: [{ title: 'Ravi Stores', href: '#a', icon: 'user' }] }];
    el.open = true; await el.updateComplete;
    const box = shadow(el, '.box').getBoundingClientRect();
    const pop = shadow(el, '.pop').getBoundingClientRect();
    expect(Math.round(pop.left)).toBe(Math.round(box.left));
    expect(Math.round(pop.right)).toBe(Math.round(box.right));
    expect(box.right - shadow(el, '.icon').getBoundingClientRect().right).toBeLessThan(20);
    const opt = shadow(el, '[role="option"]');
    expect(opt.getBoundingClientRect().right - opt.querySelector('cm-icon')!.getBoundingClientRect().right).toBeLessThan(25);
    (shadow(el, 'input') as HTMLInputElement).focus();
    await userEvent.keyboard('{ArrowDown}'); await el.updateComplete;
    expect(opt.classList.contains('active')).toBe(true);
    expect(getComputedStyle(opt).boxShadow).toBe('none');
  });

  it('header bar: the search sits after the store (to its left) and the layer close button at the left end', async () => {
    const el = await mountRtl<CmHeaderBar>('<cm-header-bar store="preprod.commmerce.com" user-name="Asha"><cm-global-search slot="search"></cm-global-search></cm-header-bar>', 'cm-header-bar');
    await nextFrame(); await nextFrame(); await el.updateComplete;
    const gs = el.querySelector('cm-global-search')!;
    expect(gs.getBoundingClientRect().right).toBeLessThanOrEqual(shadow(el, '.store').getBoundingClientRect().left);
    (el.parentElement as HTMLElement).style.width = '600px';
    await nextFrame(); await nextFrame(); await el.updateComplete;
    el.openSearch(); await el.updateComplete;
    const close = shadow(el, '.layer-close').getBoundingClientRect();
    expect(close.left).toBeLessThan(gs.getBoundingClientRect().left);
    el.closeSearch(); await el.updateComplete;
  });

  it('timeline: icons and the line on the right, text to their left, the time at the left end', async () => {
    const t = await mountRtl<HTMLElement>(`<cm-timeline style="width:600px">
      <cm-timeline-item icon="mail" heading="Email sent" datetime="${new Date(Date.now() - 7200_000).toISOString()}">Body</cm-timeline-item>
      <cm-timeline-item icon="edit" heading="Status changed"></cm-timeline-item></cm-timeline>`, 'cm-timeline');
    const item = t.querySelector('cm-timeline-item') as any;
    await item.updateComplete; await nextFrame();
    const box = t.getBoundingClientRect();
    const icon = shadow(item, '.icon').getBoundingClientRect(), title = shadow(item, '.title').getBoundingClientRect();
    const time = shadow(item, 'time').getBoundingClientRect();
    expect(Math.round(box.right - icon.right)).toBe(0);
    expect(title.right).toBeLessThanOrEqual(icon.left); // no tokens in this file, so the gap is 0 here
    expect(time.left - box.left).toBeLessThan(10);
    const li = t.shadowRoot!.querySelector('li')!;
    const line = getComputedStyle(li, '::before');
    expect(li.getBoundingClientRect().right - parseFloat(line.right) - 1).toBeCloseTo(icon.left + icon.width / 2, 0);
  });

  it('metric: text starts on the right; the up arrow points up-left and the down arrow down-left', async () => {
    const el = await mountRtl<CmMetric>('<cm-metric label="Leads" value="1240" change="+1" trend="up" hint="Today" style="width:300px"></cm-metric>', 'cm-metric');
    await nextFrame();
    const tile = shadow(el, '.tile').getBoundingClientRect();
    const range = document.createRange();
    range.selectNodeContents(shadow(el, '.label'));
    expect(tile.right - range.getBoundingClientRect().right).toBeLessThan(25); // starts at the right padding
    const icon = shadow(el, '.change cm-icon') as CmIcon;
    await icon.updateComplete;
    expect(scaleX(icon.shadowRoot!.querySelector('svg')!)).toBe(-1);
    el.trend = 'down';
    await el.updateComplete;
    const m = new DOMMatrixReadOnly(getComputedStyle(shadow(el, '.change cm-icon')).transform);
    expect(Math.round((Math.atan2(m.b, m.a) * 180) / Math.PI)).toBe(-90); // mirrored, then turned a quarter anticlockwise
  });

  it('finance (1.32): aging bar starts at the right; ledger and report table put their label columns on the right', async () => {
    const bar = await mountRtl<HTMLElement & { updateComplete: Promise<unknown> }>(`<div style="width:500px"><cm-aging-bar buckets="[500, 300, 200]"></cm-aging-bar></div>`, 'cm-aging-bar');
    await nextFrame(); await bar.updateComplete;
    const segs = [...bar.shadowRoot!.querySelectorAll('.seg')].map((s) => s.getBoundingClientRect().left);
    expect(segs[0]).toBeGreaterThan(segs[2]);
    const led = await mountRtl<HTMLElement & { updateComplete: Promise<unknown> }>(`<div style="width:900px"><cm-ledger rows='[{"date":"2026-12-01","description":"Rent","out":5000}]'></cm-ledger></div>`, 'cm-ledger');
    const line = led.shadowRoot!.querySelector('tr.line')!;
    expect(line.querySelector('.date')!.getBoundingClientRect().left).toBeGreaterThan(line.querySelector('.c-bal')!.getBoundingClientRect().left);
    const rep = await mountRtl<HTMLElement & { updateComplete: Promise<unknown> }>(`<div style="width:700px"><cm-report-table columns='["FY"]' rows='[{"label":"Cash","values":[10]}]'></cm-report-table></div>`, 'cm-report-table');
    const tr = rep.shadowRoot!.querySelector('tbody tr')!;
    expect(tr.querySelector('th')!.getBoundingClientRect().left).toBeGreaterThan(tr.querySelector('td')!.getBoundingClientRect().left);
  });

  it('cm-totals: the "on ₹…" taxable amount is its own left-to-right run, so a credit note\'s minus stays left of the digits', async () => {
    const tot = await mountRtl<HTMLElement & { updateComplete: Promise<unknown>; lines: unknown }>(`<div style="width:400px" lang="en-IN"><cm-totals supply="inter"></cm-totals></div>`, 'cm-totals');
    tot.lines = [{ quantity: 1, rate: -1000, tax: 18 }, { quantity: 1, rate: -200, tax: 5 }];
    await tot.updateComplete;
    const on = tot.shadowRoot!.querySelector('.on')!;
    const mv = on.querySelector('.mv.ltr') as HTMLElement;
    expect(mv).not.toBeNull();
    expect(mv.textContent).toBe('\u2212₹200.00'); // the 5% line comes first
    expect(getComputedStyle(mv).direction).toBe('ltr');
    expect(getComputedStyle(mv).unicodeBidi).toBe('isolate');
    // What is drawn: "on" and the isolated amount; screen readers get the spoken form with "minus" (review fix3).
    const drawn = [...on.childNodes].filter((n) => n.nodeType === Node.TEXT_NODE || (n instanceof HTMLElement && !n.classList.contains('sr'))).map((n) => n.textContent).join('');
    expect(drawn.replace(/\s+/g, ' ').trim()).toBe('on \u2212₹200.00');
    expect(on.querySelector('.sr')!.textContent).toBe('minus ₹200.00');
  });

  it('finance batch B (1.32): line items, totals, document view and match panel lay out from the right', async () => {
    const li = await mountRtl<HTMLElement & { updateComplete: Promise<unknown> }>(`<div style="width:900px"><cm-line-items value='[{"item":"Support","quantity":2,"rate":100,"tax":18}]'></cm-line-items></div>`, 'cm-line-items');
    const tr = li.shadowRoot!.querySelector('tbody tr')!;
    expect(tr.querySelector('.c-item')!.getBoundingClientRect().left).toBeGreaterThan(tr.querySelector('.c-amt')!.getBoundingClientRect().left);
    // The item field (a growing textarea since 1.32.5) starts its text from the right.
    const item = tr.querySelector('[data-f="item"]') as HTMLTextAreaElement;
    expect(getComputedStyle(item).direction).toBe('rtl');
    expect(['start', 'right']).toContain(getComputedStyle(item).textAlign);
    const tot = await mountRtl<HTMLElement & { updateComplete: Promise<unknown> }>(`<div style="width:400px"><cm-totals subtotal="100" tax-rate="18" supply="inter"></cm-totals></div>`, 'cm-totals');
    const row = tot.shadowRoot!.querySelector('.row')!;
    expect(row.querySelector('dt')!.getBoundingClientRect().left).toBeGreaterThan(row.querySelector('dd')!.getBoundingClientRect().left);
    const dv = await mountRtl<HTMLElement & { updateComplete: Promise<unknown> }>(`<div style="width:1100px"><cm-document-view status="Paid" status-tone="success"><nav slot="list">List</nav><div>Doc</div></cm-document-view></div>`, 'cm-document-view');
    await nextFrame();
    const list = dv.shadowRoot!.querySelector('.list')!.getBoundingClientRect(), sheet = dv.shadowRoot!.querySelector('.page')!.getBoundingClientRect();
    expect(list.left).toBeGreaterThan(sheet.left);
    const rib = dv.shadowRoot!.querySelector('.ribbon')!.getBoundingClientRect();
    expect(rib.left + rib.width / 2).toBeLessThan(sheet.left + sheet.width / 2); // the ribbon moves to the top left corner
    const mp = await mountRtl<HTMLElement & { updateComplete: Promise<unknown> }>(`<div style="width:1000px"><cm-match-panel lines='[{"id":"a","description":"Bank charges","amount":-590}]' candidates='[{"id":"x","title":"Charge","amount":590,"confidence":90}]'></cm-match-panel></div>`, 'cm-match-panel');
    const [lcol, rcol] = [...mp.shadowRoot!.querySelectorAll('.col')].map((c) => c.getBoundingClientRect().left);
    expect(lcol).toBeGreaterThan(rcol);
  });

  it('finance (1.32): signs sit left of the digits in an RTL page; RTL-script languages get the sign where Intl puts it', async () => {
    /** Every drawn text with a sign before or after a digit, in el's shadow root and those nested in it (not the spoken copies). */
    const signed = (root: ShadowRoot): Text[] => {
      const out: Text[] = [];
      const walk = (n: Node) => {
        if (n instanceof Element && n.classList.contains('sr')) return;
        if (n.nodeType === Node.TEXT_NODE && /[−+-]/.test(n.textContent!) && /\p{Nd}/u.test(n.textContent!)) out.push(n as Text);
        if (n instanceof Element && n.shadowRoot) walk(n.shadowRoot);
        n.childNodes.forEach(walk);
      };
      walk(root);
      return out;
    };
    /** Where the sign and the first digit of a text are drawn. */
    const place = (t: Text) => {
      const s = t.textContent!, r = document.createRange();
      const at = (i: number) => { r.setStart(t, i); r.setEnd(t, i + 1); return r.getBoundingClientRect(); };
      return { sign: at(s.search(/[−+-]/)), digit: at(s.search(/\p{Nd}/u)), text: s };
    };
    const cases: [string, string, number][] = [
      ['cm-amount', '<cm-amount value="-124500"></cm-amount>', 1],
      ['cm-amount', '<cm-amount value="-124500" notation="compact"></cm-amount>', 1],
      ['cm-ledger', `<cm-ledger opening='{"balance":100}' rows='[{"date":"2026-12-01","description":"Rent","out":5000}]'></cm-ledger>`, 1],
      ['cm-report-table', `<cm-report-table compare="0,1" columns='["FY27","FY26"]' rows='[{"label":"Loss","values":[-1200,-1000]},{"label":"Sales","values":[1500,1000]}]'></cm-report-table>`, 4],
      ['cm-aging-bar', `<cm-aging-bar buckets='[{"label":"Not due","value":500},{"label":"Advance","value":-300}]'></cm-aging-bar>`, 1],
      ['cm-totals', '<cm-totals subtotal="1000" tax-rate="18" supply="inter" tds-rate="10"></cm-totals>', 1],
      ['cm-money-tile', '<cm-money-tile label="Cash" value="-5000" notation="standard"></cm-money-tile>', 1],
    ];
    for (const lang of ['en-IN', 'he', 'ar-AE', 'fa']) {
      for (const [tag, markup, count] of cases) {
        const el = await mountRtl<HTMLElement & { updateComplete: Promise<unknown> }>(`<div lang="${lang}" style="width:700px">${markup}</div>`, tag);
        await nextFrame(); await el.updateComplete;
        const inner = el.shadowRoot!.querySelector('cm-amount') as (HTMLElement & { updateComplete: Promise<unknown> }) | null;
        if (inner) await inner.updateComplete;
        const texts = signed(el.shadowRoot!);
        expect(texts.length, `${lang} ${tag}`).toBeGreaterThanOrEqual(count);
        if (lang !== 'en-IN' && markup.includes('compact')) {
          // Intl's own compact text in a right-to-left language decides where its sign goes (he puts it after an RLM).
          expect(texts[0].textContent).toBe(new Intl.NumberFormat(lang, { style: 'currency', currency: 'INR', notation: 'compact', minimumFractionDigits: 0, maximumFractionDigits: 1 }).format(-124500));
          continue;
        }
        for (const t of texts) {
          const p = place(t);
          expect(p.sign.left, `${lang} ${tag}: "${p.text}"`).toBeLessThan(p.digit.left);
        }
      }
    }
    // Arabic digits (ar-EG): the sign is where Intl puts it for that language (at the start, so on the right), not a
    // minus prefixed by hand.
    const el = await mountRtl<HTMLElement & { updateComplete: Promise<unknown> }>('<div lang="ar-EG"><cm-amount value="-1200"></cm-amount></div>', 'cm-amount');
    const intl = new Intl.NumberFormat('ar-EG', { style: 'currency', currency: 'INR' }).format(-1200);
    expect(el.shadowRoot!.querySelector('[part="value"]')!.textContent).toBe(intl);
  });

  it('charts: time still runs left to right and the arrows are not mirrored; legend, tooltip text and bar names follow the page', async () => {
    const el = await mountRtl<HTMLElement & { updateComplete: Promise<unknown> }>(`<div style="width:600px"><cm-chart label="Orders" labels="Mon,Tue,Wed"
      series='[{"name":"Online","values":[1,2,3]},{"name":"Shop","values":[3,2,1]}]'></cm-chart></div>`, 'cm-chart');
    await nextFrame(); await nextFrame(); await el.updateComplete;
    const xs = [...el.shadowRoot!.querySelectorAll('text[text-anchor="middle"]')];
    const at = (t: string) => xs.find((x) => x.textContent === t)!.getBoundingClientRect().left;
    expect(at('Mon')).toBeLessThan(at('Wed'));
    const items = [...el.shadowRoot!.querySelectorAll('button.item')].map((b) => b.getBoundingClientRect());
    expect(items[0].left).toBeGreaterThan(items[1].left); // the legend starts at the right
    const plot = shadow(el, '.plot');
    plot.focus();
    await userEvent.keyboard('{Home}'); await el.updateComplete;
    await userEvent.keyboard('{ArrowRight}'); await el.updateComplete;
    expect(shadow(el, '.tip-head').textContent).toBe('Tue');
    expect(getComputedStyle(shadow(el, '.tip')).direction).toBe('rtl');
    const list = await mountRtl<HTMLElement & { updateComplete: Promise<unknown> }>(`<div style="width:400px"><cm-bar-list label="Top" items='[{"label":"A","value":2},{"label":"B","value":1}]'></cm-bar-list></div>`, 'cm-bar-list');
    const track = shadow(list, '.track').getBoundingClientRect(), fill = shadow(list, '.fill').getBoundingClientRect();
    expect(Math.round(fill.right)).toBe(Math.round(track.right)); // bars grow from the right
    expect(shadow(list, '.value').getBoundingClientRect().right).toBeLessThanOrEqual(track.left); // values at the left end (this file loads no tokens, so no gap)
  });

  it('board: columns run right to left, the count sits at the left end, and Left moves a picked-up card to the next column', async () => {
    const b = await mountRtl<CmBoard>(`<cm-board style="width:900px;height:360px">
      <cm-board-column value="a" heading="New"><cm-board-card value="m1" heading="Ravi Stores"></cm-board-card></cm-board-column>
      <cm-board-column value="b" heading="Contacted"><cm-board-card value="m2" heading="Blue Pottery"></cm-board-card></cm-board-column>
    </cm-board>`, 'cm-board');
    await Promise.all(b.columns.map((c) => c.updateComplete));
    await nextFrame();
    const [a, c] = b.columns;
    expect(a.getBoundingClientRect().left).toBeGreaterThanOrEqual(c.getBoundingClientRect().right);
    const head = shadow(a, 'header').getBoundingClientRect(), count = shadow(a, '.count').getBoundingClientRect();
    expect(count.left - head.left).toBeLessThan(head.right - count.right);
    const k = b.card('m1')!;
    k.focusHandle();
    await userEvent.keyboard(' ');
    await userEvent.keyboard('{ArrowLeft}');
    expect(b.announcement).toBe('Column Contacted, position 1 of 2.');
    await userEvent.keyboard('{ArrowRight}');
    expect(b.announcement).toBe('Column New, position 1 of 1.');
    await userEvent.keyboard('{ArrowLeft}{ArrowDown}{Enter}');
    await new Promise((r) => setTimeout(r));
    expect(c.cards.map((x) => x.value)).toEqual(['m2', 'm1']);
  });
});

describe('right-to-left: 1.3 additions', () => {
  it('select option groups: headings and options start at the right edge of the list', async () => {
    const el = await mountRtl<CmSelect>('<cm-select label="Field" style="width:300px"><optgroup label="Lead"><option value="a">Company</option></optgroup></cm-select>', 'cm-select');
    shadow(el, '.box').click(); await el.updateComplete;
    const list = shadow(el, '[role="listbox"]').getBoundingClientRect();
    for (const sel of ['.gh', '[role="option"]']) {
      const range = document.createRange();
      range.selectNodeContents(shadow(el, sel));
      const text = range.getBoundingClientRect();
      expect(list.right - text.right, sel).toBeLessThan(40);
      expect(text.left - list.left, sel).toBeGreaterThan(list.width / 2);
    }
  });
  it('option group tones keep their colours in RTL and arrows follow the reading direction', async () => {
    const el = await mountRtl<CmOptionGroup>('<cm-option-group label="Outcome"><option value="a" selected>Pitched</option><option value="b" tone="success">Signed up</option></cm-option-group>', 'cm-option-group');
    const [first, second] = [...el.shadowRoot!.querySelectorAll('button')];
    expect(second.getBoundingClientRect().right).toBeLessThan(first.getBoundingClientRect().left + 1);
    first.focus();
    await userEvent.keyboard('{ArrowLeft}');
    await el.updateComplete;
    expect(el.value).toBe('b');
    expect(second.className).toBe('tone-success');
  });

  it('colour field: swatches start on the right and ArrowLeft moves to the next one', async () => {
    const el = await mountRtl<any>('<cm-color-field label="Colour" value="#000000" style="width:400px"></cm-color-field>', 'cm-color-field');
    const s = [...el.shadowRoot.querySelectorAll('.swatch')] as HTMLElement[];
    expect(s[0].getBoundingClientRect().left).toBeGreaterThan(s[1].getBoundingClientRect().left);
    s[0].focus();
    await userEvent.keyboard('{ArrowLeft}');
    await el.updateComplete;
    expect(el.value).toBe('#707070');
    await userEvent.keyboard('{ArrowRight}');
    await el.updateComplete;
    expect(el.value).toBe('#000000');
  });
  it('signature field: tabs and the Sign here hint start on the right, Undo and Clear sit on the left; ArrowLeft moves to Type', async () => {
    const el = await mountRtl<any>('<cm-signature-field label="التوقيع" style="width:480px"></cm-signature-field>', 'cm-signature-field');
    await nextFrame(); await nextFrame();
    const pad = shadow(el, '.panel-draw .pad').getBoundingClientRect();
    const here = shadow(el, '.here').getBoundingClientRect();
    expect(pad.right - here.right).toBeLessThan(30);
    expect(here.left - pad.left).toBeGreaterThan(pad.width / 2);
    const [draw, type] = [...el.shadowRoot.querySelectorAll('[role="tab"]')] as HTMLElement[];
    expect(draw.getBoundingClientRect().left).toBeGreaterThan(type.getBoundingClientRect().left);
    const clear = shadow(el, 'button.act[part="clear"]').getBoundingClientRect();
    expect(clear.left).toBeLessThan(type.getBoundingClientRect().left);
    draw.focus();
    await userEvent.keyboard('{ArrowLeft}');
    await el.updateComplete; await el.updateComplete;
    expect(el.mode).toBe('type');
    expect(getComputedStyle(shadow(el, 'input.typed')).direction).toBe('rtl');
    // Strokes are not mirrored: a stroke drawn on the left stays on the left.
    await userEvent.keyboard('{ArrowLeft}');
    await el.updateComplete; await el.updateComplete; await nextFrame();
    expect(el.mode).toBe('draw');
    const canvas = shadow(el, 'canvas') as HTMLCanvasElement;
    const r = canvas.getBoundingClientRect();
    const fire = (kind: string, x: number) => canvas.dispatchEvent(new PointerEvent(kind, { pointerId: 3, pointerType: 'mouse', isPrimary: true, button: 0, clientX: r.left + x * r.width, clientY: r.top + r.height / 2, bubbles: true, cancelable: true }));
    fire('pointerdown', 0.1); fire('pointermove', 0.15); fire('pointermove', 0.2); fire('pointerup', 0.2);
    await nextFrame(); await nextFrame();
    const d = canvas.getContext('2d')!.getImageData(0, 0, canvas.width / 2, canvas.height).data;
    expect(d.some((v, i) => i % 4 === 3 && v > 0)).toBe(true);
  });
  it('photo tile: Retake comes first, on the right', async () => {
    const el = await mountRtl<any>('<cm-file-upload variant="photo" label="Shop front photo" style="width:360px"></cm-file-upload>', 'cm-file-upload');
    el.addFiles([new File([new Uint8Array(10)], 'a.jpg', { type: 'image/jpeg' })]);
    await el.updateComplete; await el.updateComplete;
    const [retake, remove] = [...el.shadowRoot.querySelectorAll('.actions button')] as HTMLElement[];
    expect(retake.getBoundingClientRect().left).toBeGreaterThan(remove.getBoundingClientRect().left);
  });
});

describe('right-to-left: 1.4 additions', () => {
  it('calendar: the week runs right to left, the hour axis is on the right, and Left moves focus to the next day', async () => {
    const el = await mountRtl<CmCalendar>('<cm-calendar locale="en-GB" date="2026-11-18" today="2026-11-16" first-day-of-week="1" style="width:900px"></cm-calendar>', 'cm-calendar');
    await el.updateComplete;
    const first = shadow(el, 'td[data-day="2026-11-16"]').getBoundingClientRect();
    const second = shadow(el, 'td[data-day="2026-11-17"]').getBoundingClientRect();
    expect(second.right).toBeLessThanOrEqual(first.left + 1);
    (shadow(el, '[data-k="add:2026-11-18"]')).focus();
    await userEvent.keyboard('{ArrowLeft}');
    expect((el.shadowRoot!.activeElement as HTMLElement).dataset.k).toBe('add:2026-11-19');
    el.view = 'week'; await el.updateComplete; await nextFrame();
    const grid = shadow(el, '.tg').getBoundingClientRect();
    const axis = shadow(el, '.hr .axis').getBoundingClientRect();
    expect(grid.right - axis.right).toBeLessThan(4);
  });
  it('data table: numbers and actions at the left end, the resize handle on the left edge of each heading, the first column sticks on the right', async () => {
    const el = await mountRtl<any>('<div style="width:360px"><cm-data-table caption="Accounts" resizable sticky-first-column></cm-data-table></div>', 'cm-data-table');
    el.columns = [{ key: 'name', label: 'Account' }, { key: 'owner', label: 'Owner' }, { key: 'city', label: 'City' }, { key: 'value', label: 'Value', type: 'money' }, { key: 'a', label: 'Actions', type: 'actions', actions: [{ label: 'Open' }] }];
    el.rows = [{ name: 'Ravi Stores', owner: 'Asha Rao', city: 'Bengaluru', value: 'Rs. 48,000' }];
    await el.updateComplete; await nextFrame();
    const th = shadow(el, 'thead th');
    const handle = shadow(el, '.rz');
    expect(Math.abs(handle.getBoundingClientRect().left + handle.getBoundingClientRect().width / 2 - th.getBoundingClientRect().left)).toBeLessThanOrEqual(1);
    const scroll = shadow(el, '.scroll');
    const first = shadow(el, 'tbody th');
    const right = first.getBoundingClientRect().right;
    scroll.scrollLeft = -200;
    await nextFrame();
    expect(first.getBoundingClientRect().right).toBeCloseTo(right, 0);
    const cells = [...el.shadowRoot.querySelectorAll('tbody tr > *')] as HTMLElement[];
    expect(cells[4].getBoundingClientRect().left).toBeLessThan(cells[3].getBoundingClientRect().left);
  });
  it('data table column-panel-fit: the column panel lines up with the button\'s left (end) edge, just under it', async () => {
    const el = await mountRtl<any>('<div style="width:600px;margin-inline-start:200px"><cm-data-table caption="Accounts" column-picker column-panel-fit></cm-data-table></div>', 'cm-data-table');
    el.columns = [{ key: 'name', label: 'Account' }, { key: 'owner', label: 'Owner' }, { key: 'city', label: 'City' }];
    el.rows = [{ name: 'Ravi Stores', owner: 'Asha Rao', city: 'Bengaluru' }];
    await el.updateComplete;
    const button = shadow(el, '.pick');
    button.click();
    await el.updateComplete; await nextFrame(); await nextFrame();
    const p = shadow(el, '.panel').getBoundingClientRect(), b = button.getBoundingClientRect();
    expect(Math.abs(p.left - b.left)).toBeLessThanOrEqual(1);
    expect(p.top - b.bottom).toBeGreaterThanOrEqual(0);
    expect(p.top - b.bottom).toBeLessThanOrEqual(8);
  });
});

describe('right-to-left: 1.6 other components (#33)', () => {
  it('combobox tags run right to left with "+N more" last, on the left', async () => {
    const el = await mountRtl<any>('<cm-combobox label="What they sell" multiple style="width:420px"></cm-combobox>', 'cm-combobox');
    el.options = ['Dairy', 'Bakery', 'Snacks', 'Beverages', 'Household']; el.values = ['Dairy', 'Bakery', 'Snacks', 'Beverages', 'Household'];
    await el.updateComplete;
    const tags = [...el.shadowRoot.querySelectorAll('cm-tag')] as HTMLElement[];
    const xs = tags.map((t) => t.getBoundingClientRect().left);
    expect(xs).toEqual([...xs].sort((a, b) => b - a));
    expect(tags[tags.length - 1].classList.contains('more')).toBe(true);
  });
  it('upload: the icon tile is on the right; the menu shortcut hint on the left', async () => {
    const up = await mountRtl<any>('<cm-file-upload hint="CSV" style="width:420px"></cm-file-upload>', 'cm-file-upload');
    expect(shadow(up, '.ico').getBoundingClientRect().left).toBeGreaterThan(shadow(up, '.words').getBoundingClientRect().left);
    const m = await mountRtl<any>('<cm-action-menu label="Actions"><cm-menu-item shortcut="E">Edit</cm-menu-item></cm-action-menu>', 'cm-action-menu');
    m.show(); await m.updateComplete;
    expect(shadow(m, '.shortcut').getBoundingClientRect().left).toBeLessThan(shadow(m, '.label').getBoundingClientRect().left);
  });
  it('menu item detail (1.27): the trailing detail sits left of the label, and the shortcut left of the detail', async () => {
    const m = await mountRtl<any>('<cm-action-menu label="Assign to"><cm-menu-item detail="3 open" shortcut="A">Asha Rao</cm-menu-item></cm-action-menu>', 'cm-action-menu');
    m.show(); await m.updateComplete;
    const label = shadow(m, '.label').getBoundingClientRect(), d = shadow(m, '.detail').getBoundingClientRect(), sc = shadow(m, '.shortcut').getBoundingClientRect();
    expect(d.right).toBeLessThanOrEqual(label.left + 1);
    expect(sc.right).toBeLessThanOrEqual(d.left + 1);
  });
  it('command palette: search icon at the right of the box, black highlighted row without a bar, keycaps at the left end', async () => {
    const el = await mountRtl<any>('<cm-command-palette style="--cm-border-strong:#000"></cm-command-palette>', 'cm-command-palette');
    el.actions = [{ label: 'Actions', items: [{ title: 'New lead', icon: 'plus', shortcut: 'mod+shift+l' }] }];
    el.show(); await el.updateComplete; await nextFrame();
    const box = shadow(el, '.box').getBoundingClientRect();
    expect(box.right - shadow(el, '.box > cm-icon').getBoundingClientRect().right).toBeLessThan(20);
    const opt = shadow(el, '[role="option"]');
    expect(getComputedStyle(opt).boxShadow).toBe('none');
    expect(opt.querySelector('.keys')!.getBoundingClientRect().left).toBeLessThan(opt.querySelector('.title')!.getBoundingClientRect().left);
    el.close(); await el.updateComplete;
  });
  it('button group: More sits at the end (left) of the row, after the buttons that fit', async () => {
    const g = await mountRtl<any>('<cm-button-group overflow="menu" style="width:260px"><cm-button id="a">Spoke to them</cm-button><cm-button id="b">No answer, reschedule</cm-button></cm-button-group>', 'cm-button-group');
    for (let i = 0; i < 4; i++) { await nextFrame(); await g.updateComplete; }
    const more = shadow(g, '.more');
    expect(more.hidden).toBe(false);
    expect(more.getBoundingClientRect().right).toBeLessThanOrEqual(document.getElementById('a')!.getBoundingClientRect().left + 0.5); // sub-pixel rounding (Firefox)
    expect(Math.round(document.getElementById('a')!.getBoundingClientRect().right)).toBe(Math.round(g.getBoundingClientRect().right));
  });
  it('setup guide and stepper: steps run from the right; the stepper starts at the right end', async () => {
    const guide = await mountRtl<HTMLElement & { updateComplete: Promise<unknown> }>(`<div style="width:600px"><cm-setup-guide heading="إعداد المتجر" dismissible>
      <cm-setup-step heading="أضف منتجًا">نص</cm-setup-step></cm-setup-guide></div>`, 'cm-setup-guide');
    await nextFrame(); await guide.updateComplete;
    const step = guide.querySelector('cm-setup-step') as HTMLElement & { updateComplete: Promise<unknown> };
    await step.updateComplete;
    const mark = shadow(step, '.mark').getBoundingClientRect(), title = shadow(step, '.title').getBoundingClientRect();
    expect(mark.left).toBeGreaterThan(title.left); // the circle is at the right, the title to its left
    const head = shadow(guide, '.head').getBoundingClientRect(), tools = shadow(guide, '.tools').getBoundingClientRect();
    expect(tools.right).toBeLessThanOrEqual(head.left + 0.5); // buttons at the left end
    const stepper = await mountRtl<HTMLElement & { updateComplete: Promise<unknown> }>(`<div style="width:600px"><cm-stepper current="1"
      steps='[{"label":"واحد"},{"label":"اثنان"},{"label":"ثلاثة"}]'></cm-stepper></div>`, 'cm-stepper');
    const markers = [...stepper.shadowRoot!.querySelectorAll('.marker')].map((m) => m.getBoundingClientRect().left);
    expect(markers[0]).toBeGreaterThan(markers[1]);
    expect(markers[1]).toBeGreaterThan(markers[2]);
  });
  it('nested item description starts at the right edge of its label in RTL, under the label', async () => {
    const list = await mountRtl<HTMLElement>(`<cm-nested-list heading="قواعد" style="width:800px">
      <cm-nested-item label="شحن مجاني" description="الطلبات فوق 500"></cm-nested-item></cm-nested-list>`, 'cm-nested-list');
    const row = list.querySelector('cm-nested-item') as HTMLElement & { updateComplete: Promise<unknown> };
    await row.updateComplete; await nextFrame();
    const label = shadow(row, '.label').getBoundingClientRect(), desc = shadow(row, '.desc').getBoundingClientRect();
    expect(Math.round(desc.right)).toBe(Math.round(label.right));
    expect(desc.top).toBeGreaterThan(label.top);
  });
});

describe('right-to-left: message thread and composer', () => {
  type El = HTMLElement & { updateComplete: Promise<unknown> };
  it('incoming messages start at the right with the avatar outside; outgoing at the left; Send at the left end', async () => {
    const thread = await mountRtl<El & { messages: El[] }>(`<div style="width:600px"><cm-message-thread>
      <cm-message author="أحمد">مرحبا</cm-message><cm-message variant="outgoing">أهلا</cm-message></cm-message-thread></div>`, 'cm-message-thread');
    const [inc, out] = thread.messages;
    await inc.updateComplete; await out.updateComplete; await nextFrame();
    const av = shadow(inc, '.avatar').getBoundingClientRect(), bubble = shadow(inc, '.bubble').getBoundingClientRect();
    expect(av.left).toBeGreaterThan(bubble.left); // the avatar is at the right, the bubble to its left
    expect(Math.round(shadow(out, '.bubble').getBoundingClientRect().left)).toBe(Math.round(out.getBoundingClientRect().left));
    const composer = await mountRtl<El>(`<div style="width:600px"><cm-message-composer attachable></cm-message-composer></div>`, 'cm-message-composer');
    await nextFrame();
    const attach = shadow(composer, '[part="attach"]').getBoundingClientRect(), send = shadow(composer, '[part="send"]').getBoundingClientRect();
    expect(attach.left).toBeGreaterThan(send.left);
    const icon = shadow(composer, '[part="send"] cm-icon') as El;
    await icon.updateComplete;
    expect(scaleX(icon.shadowRoot!.querySelector('svg')!)).toBe(-1); // the send arrow points the reading way
  });
});

describe('right-to-left: agent lines and confirmations', () => {
  type El = HTMLElement & { updateComplete: Promise<unknown> };
  it('an agent line is indented from the right and its chevron points the reading way; Allow is at the right', async () => {
    const act = await mountRtl<El>(`<div style="width:600px"><cm-message-activity label="بحث" style="--cm-space-32:32px"><p>تفاصيل</p></cm-message-activity></div>`, 'cm-message-activity');
    await act.updateComplete; await nextFrame();
    const row = shadow(act, '[part="row"]').getBoundingClientRect();
    expect(Math.round(act.getBoundingClientRect().right - row.right)).toBe(32);
    (act as El & { expanded: boolean }).expanded = true; await act.updateComplete;
    const chev = new DOMMatrixReadOnly(getComputedStyle(shadow(act, '.chev')).transform);
    expect(Math.round(chev.b)).toBe(-1); // rotated a quarter turn back: the mirrored chevron points down
    const conf = await mountRtl<El>(`<div style="width:600px"><cm-confirmation heading="استرداد"></cm-confirmation></div>`, 'cm-confirmation');
    await conf.updateComplete; await nextFrame();
    const [allow, deny] = [...conf.shadowRoot!.querySelectorAll('cm-button')].map((b) => b.getBoundingClientRect());
    expect(allow.left).toBeGreaterThan(deny.left);
  });
});

describe('right-to-left: slider, code field and media gallery', () => {
  type El = HTMLElement & { updateComplete: Promise<unknown> };
  it('the slider runs from the right and ArrowLeft raises the value; code boxes keep their left-to-right order at the right edge; the main image is at the right', async () => {
    const slider = await mountRtl<El & { start: number; end: number }>(`<div style="width:400px"><cm-slider label="السعر" range min="0" max="100" start="20" end="80"></cm-slider></div>`, 'cm-slider');
    await nextFrame();
    const [a, b] = [...slider.shadowRoot!.querySelectorAll('[role="slider"]')] as HTMLElement[];
    expect(a.getBoundingClientRect().left).toBeGreaterThan(b.getBoundingClientRect().left); // the low thumb is at the right
    a.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowLeft', bubbles: true, cancelable: true }));
    await slider.updateComplete;
    expect(slider.start).toBe(21);
    const code = await mountRtl<El>(`<div style="width:400px"><cm-code-field label="رمز التحقق" length="4"></cm-code-field></div>`, 'cm-code-field');
    await nextFrame();
    const boxes = [...code.shadowRoot!.querySelectorAll('.box')].map((x) => x.getBoundingClientRect());
    expect(boxes[0].left).toBeLessThan(boxes[1].left); // digits read left to right in every language
    expect(Math.round(boxes[3].right)).toBe(Math.round(code.getBoundingClientRect().right)); // the row sits at the start (right) edge
    const label = shadow(code, '.label').getBoundingClientRect();
    expect(Math.round(label.right)).toBe(Math.round(code.getBoundingClientRect().right));
    const gallery = await mountRtl<El & { items: unknown[] }>(`<div style="width:600px"><cm-media-gallery label="الصور"></cm-media-gallery></div>`, 'cm-media-gallery');
    gallery.items = [{ id: 'a' }, { id: 'b' }];
    await gallery.updateComplete; await nextFrame();
    const [f1, f2] = [...gallery.shadowRoot!.querySelectorAll('.frame')].map((x) => x.getBoundingClientRect());
    expect(f1.left).toBeGreaterThan(f2.left);
    const badge = shadow(gallery, '.badge').getBoundingClientRect(), menu = shadow(gallery, 'cm-action-menu').getBoundingClientRect();
    expect(badge.left).toBeGreaterThan(menu.left); // badge at the start (right) corner, menu at the end (left)
  });
});
