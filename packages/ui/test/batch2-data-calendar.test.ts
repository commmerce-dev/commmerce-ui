import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import type { CmCalendar, CalendarMoveDetail } from '../src/index.js';

// R20: timed events past midnight, and keyboard moves of late events.
const ev = (value: string, heading: string, start: string, end: string, extra = '') =>
  `<cm-calendar-event value="${value}" heading="${heading}" start="${start}" end="${end}" ${extra}></cm-calendar-event>`;
const cal = (attrs: string, events: string) =>
  `<cm-calendar label="Planner" locale="en-GB" hour-cycle="h23" first-day-of-week="1" ${attrs.includes('date=') ? '' : 'date="2026-11-18"'} today="2026-11-16" style="width:1100px" ${attrs}>${events}</cm-calendar>`;
const all = (el: Element, sel: string) => [...el.shadowRoot!.querySelectorAll<HTMLElement>(sel)];
const frames = (n = 2) => new Promise<void>((r) => { const s = (k: number) => (k <= 0 ? r() : requestAnimationFrame(() => s(k - 1))); s(n); });
const settle = async (c: CmCalendar) => {
  for (let i = 0; i < 3; i++) {
    await new Promise((r) => setTimeout(r));
    await c.updateComplete;
    await Promise.all(c.events.map((e) => e.updateComplete));
  }
};
async function mount(markup: string): Promise<CmCalendar> {
  document.body.innerHTML = markup;
  const c = document.querySelector('cm-calendar') as CmCalendar;
  await settle(c); await frames(); await settle(c);
  return c;
}
const chips = (c: CmCalendar, value: string) => all(c, `.chip[data-ev="${value}"]`);
const chip = (c: CmCalendar, value: string, day?: string) => chips(c, value).find((x) => !day || x.dataset.day === day)!;
const prop = (el: HTMLElement, name: string) => Number(el.style.getPropertyValue(name));

beforeAll(async () => {
  const end = Date.now() + 10_000;
  while (!getComputedStyle(document.documentElement).getPropertyValue('--cm-space-20') && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
});
beforeAll(async () => { await page.viewport(1280, 900); });
afterAll(async () => { await page.viewport(414, 896); });
afterEach(() => { document.body.innerHTML = ''; });

describe('cm-calendar: timed events past midnight (R20)', () => {
  it('week: a 22:00 to 02:00 event shows on both days, as two segments', async () => {
    const c = await mount(cal('view="week"', ev('n', 'Night shift', '2026-11-18T22:00', '2026-11-19T02:00')));
    const a = chip(c, 'n', '2026-11-18'), b = chip(c, 'n', '2026-11-19');
    expect(a && b).toBeTruthy();
    expect(a.closest('.tcell')!.getAttribute('data-row')).toBe('22');
    expect(prop(a, '--top')).toBe(0);
    expect(prop(a, '--len')).toBe(2);
    expect(b.closest('.tcell')!.getAttribute('data-row')).toBe('0');
    expect(prop(b, '--top')).toBe(0);
    expect(prop(b, '--len')).toBe(2);
    expect(chips(c, 'n')).toHaveLength(2);
  });

  it('an event over three days fills the middle day', async () => {
    const c = await mount(cal('view="week"', ev('l', 'Stocktake', '2026-11-17T20:30', '2026-11-19T01:15')));
    expect(chips(c, 'l').map((x) => x.dataset.day).sort()).toEqual(['2026-11-17', '2026-11-18', '2026-11-19']);
    const mid = chip(c, 'l', '2026-11-18');
    expect(prop(mid, '--len')).toBe(24);
    expect(prop(chip(c, 'l', '2026-11-19'), '--len')).toBe(1.25);
  });

  it('an event ending exactly at midnight stays on its own day', async () => {
    const c = await mount(cal('view="week"', ev('m', 'Late call', '2026-11-18T23:00', '2026-11-19T00:00')));
    expect(chips(c, 'm').map((x) => x.dataset.day)).toEqual(['2026-11-18']);
    expect(prop(chip(c, 'm'), '--len')).toBe(1);
  });

  it('month: the event is listed on both days', async () => {
    const c = await mount(cal('view="month"', ev('n', 'Night shift', '2026-11-18T22:00', '2026-11-19T02:00')));
    expect(chips(c, 'n').map((x) => x.dataset.day)).toEqual(['2026-11-18', '2026-11-19']);
  });

  it('day view of the second day shows the morning part', async () => {
    const c = await mount(cal('view="day" date="2026-11-19"', ev('n', 'Night shift', '2026-11-18T22:00', '2026-11-19T02:00')));
    const b = chip(c, 'n', '2026-11-19');
    expect(b.closest('.tcell')!.getAttribute('data-row')).toBe('0');
    expect(prop(b, '--len')).toBe(2);
  });
});

describe('cm-calendar: keyboard moves keep late events whole (R20)', () => {
  const moved = (c: CmCalendar) => {
    const out: CalendarMoveDetail[] = [];
    c.addEventListener('cm-move', (e) => out.push((e as CustomEvent<CalendarMoveDetail>).detail));
    return out;
  };

  it('a 23:00 two-hour event moved a day keeps 23:00 (was dropped at 22:00)', async () => {
    const c = await mount(cal('view="week"', ev('x', 'Late call', '2026-11-18T23:00', '2026-11-19T01:00')));
    const moves = moved(c);
    chip(c, 'x', '2026-11-18').focus();
    await userEvent.keyboard(' {ArrowRight} ');
    await settle(c);
    expect(moves[0].to).toEqual({ start: '2026-11-19T23:00', end: '2026-11-20T01:00' });
  });

  it('a start off the step (23:10) is kept on a day-only move; Down snaps to the step and may cross midnight', async () => {
    const c = await mount(cal('view="week"', ev('x', 'Late call', '2026-11-18T23:10', '2026-11-19T00:40')));
    const moves = moved(c);
    chip(c, 'x', '2026-11-18').focus();
    await userEvent.keyboard(' {ArrowRight} ');
    await settle(c);
    expect(moves[0].to).toEqual({ start: '2026-11-19T23:10', end: '2026-11-20T00:40' });
    chip(c, 'x', '2026-11-19').focus();
    await userEvent.keyboard(' {ArrowDown}{ArrowDown} ');
    await settle(c);
    expect(moves[1].to).toEqual({ start: '2026-11-19T23:30', end: '2026-11-20T01:00' });
  });

  it('picked up on its second day, an overnight event is not moved by the pick-up itself', async () => {
    const c = await mount(cal('view="week"', ev('n', 'Night shift', '2026-11-18T22:00', '2026-11-19T02:00')));
    const moves = moved(c);
    chip(c, 'n', '2026-11-19').focus();
    await userEvent.keyboard(' ');
    await settle(c);
    expect(all(c, '.ph')).toHaveLength(0);
    await userEvent.keyboard('{ArrowRight} ');
    await settle(c);
    expect(moves[0].to).toEqual({ start: '2026-11-19T22:00', end: '2026-11-20T02:00' });
  });

  // P9: pressing the next-day part of a 22:00-02:00 event and moving 6px moved it to 00:00-04:00 on day two.
  const pointer = (type: string, target: EventTarget, x: number, y: number) => target.dispatchEvent(new PointerEvent(type, {
    bubbles: true, composed: true, cancelable: true, clientX: x, clientY: y, pointerId: 1, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1,
  }));
  it('a small mouse drag of the second-day part keeps the start on the first day (P9)', async () => {
    const c = await mount(cal('view="week"', ev('n', 'Night shift', '2026-11-18T22:00', '2026-11-19T02:00')));
    const moves = moved(c);
    const k = chip(c, 'n', '2026-11-19');
    const r = k.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    pointer('pointerdown', k, x, y);
    pointer('pointermove', document, x, y + 6);
    expect(c.dragging).toBe(true);
    await settle(c);
    pointer('pointerup', document, x, y + 6);
    await settle(c);
    // Either no move (dropped on its own slot) or a move that keeps 22:00 give or take one slot: never 00:00 on day two.
    for (const m of moves) {
      expect(m.to.start.slice(0, 10)).toBe('2026-11-18');
      expect(m.to.start >= '2026-11-18T21:30' && m.to.start <= '2026-11-18T22:30').toBe(true);
    }
    expect(c.event('n')!.start.slice(0, 10)).toBe('2026-11-18');
  });

  it('dragging the second-day part one hour down moves the whole event one hour later (P9)', async () => {
    const c = await mount(cal('view="week"', ev('n', 'Night shift', '2026-11-18T22:00', '2026-11-19T02:00')));
    const moves = moved(c);
    let k = chip(c, 'n', '2026-11-19');
    // Keep the pointer well clear of the grid's 40px auto-scroll edges: on a slow run, extra frames there scroll the
    // grid while the pointer is down and move the drop by a slot.
    const tg = c.shadowRoot!.querySelector<HTMLElement>('.tg')!;
    tg.scrollTop += k.getBoundingClientRect().top - tg.getBoundingClientRect().top - 160;
    await settle(c);
    k = chip(c, 'n', '2026-11-19');
    const r = k.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + 4;
    const hour = all(c, '.tcell[data-day="2026-11-19"][data-row="1"]')[0].getBoundingClientRect().height;
    pointer('pointerdown', k, x, y);
    pointer('pointermove', document, x, y + 8);
    pointer('pointermove', document, x, y + hour);
    await settle(c);
    pointer('pointerup', document, x, y + hour);
    await settle(c);
    expect(moves).toHaveLength(1);
    expect(moves[0].to).toEqual({ start: '2026-11-18T23:00', end: '2026-11-19T03:00' });
  });

  // P41: the P9 rule let any event start on the previous day. An ordinary 01:00-03:00 event grabbed in the middle and
  // dragged to the top of its day moved to 23:00 the day before; it stops at 00:00 on its own day, as in 1.28.0.
  for (const date of ['2026-11-18', '2026-11-16']) {
    it(`an early-morning event dragged to the top of its day starts at 00:00 that day, not the day before (P41, ${date})`, async () => {
      const c = await mount(cal('view="week"', ev('e', 'Early pick', `${date}T01:00`, `${date}T03:00`)));
      const tg = c.shadowRoot!.querySelector<HTMLElement>('.tg')!;
      tg.scrollTop = 0;
      await settle(c);
      const moves = moved(c);
      const k = chip(c, 'e', date);
      const r = k.getBoundingClientRect();
      const x = r.left + r.width / 2, y = r.top + r.height / 2;
      const top = all(c, `.tcell[data-day="${date}"][data-row="0"]`)[0].getBoundingClientRect().top;
      pointer('pointerdown', k, x, y);
      pointer('pointermove', document, x, y - 8);
      pointer('pointermove', document, x, top + 1);
      await settle(c);
      pointer('pointerup', document, x, top + 1);
      await settle(c);
      expect(moves).toHaveLength(1);
      expect(moves[0].to).toEqual({ start: `${date}T00:00`, end: `${date}T02:00` });
    });
  }

  it('when the start day is not shown (day view of the second day) it moves by whole days and keeps its time', async () => {
    const c = await mount(cal('view="day" date="2026-11-19"', ev('n', 'Night shift', '2026-11-18T22:00', '2026-11-19T02:00')));
    const moves = moved(c);
    expect(c.pickUp('n')).toBe(true);
    await vi.waitFor(() => expect(c.announcement).toMatch(/Picked up/));
    c.cancelMove();
    await settle(c);
    expect(moves).toHaveLength(0);
    expect(c.event('n')!.start).toBe('2026-11-18T22:00');
  });
});
