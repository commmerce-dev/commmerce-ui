import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import { parseDate, dateFormat } from '../src/calendar.js';
import type { CmCalendar, CmDonutChart } from '../src/index.js';

// R46 (data): calendar max-events="1" during a move, parseDate's year check, the donut's first ArrowLeft.
const frames = (n = 2) => new Promise<void>((r) => { const s = (k: number) => (k <= 0 ? r() : requestAnimationFrame(() => s(k - 1))); s(n); });

beforeAll(async () => {
  const end = Date.now() + 10_000;
  while (!getComputedStyle(document.documentElement).getPropertyValue('--cm-space-20') && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
  await page.viewport(1280, 900);
});
afterAll(async () => { await page.viewport(414, 896); });

describe('parseDate: years are two or four digits', () => {
  const en = dateFormat('en-GB');
  it('refuses a three-digit or five-digit year and a three-digit day', () => {
    expect(parseDate('15 Nov 202', en)).toBeNull();
    expect(parseDate('Nov 15 202', en)).toBeNull();
    expect(parseDate('15 Nov 20266', en)).toBeNull();
    expect(parseDate('150 Nov 2026', en)).toBeNull();
  });
  it('still reads the forms it documents', () => {
    expect(parseDate('15 Nov 2026', en)).toBe('2026-11-15');
    expect(parseDate('November 15 2026', en)).toBe('2026-11-15');
    expect(parseDate('15 Nov 26', en)).toBe('2026-11-15');
    expect(parseDate('2026 Nov 5', en)).toBe('2026-11-05');
  });
});

describe('cm-calendar month view, max-events="1", while an event is moved', () => {
  beforeEach(() => { document.body.innerHTML = ''; });
  it('shows only the moving event and the "more" button in its day, not the whole list', async () => {
    const evs = [9, 10, 11, 12].map((h, i) =>
      `<cm-calendar-event value="e${i}" heading="Call ${i}" start="2026-11-18T${h}:00" end="2026-11-18T${h}:30"></cm-calendar-event>`).join('');
    document.body.innerHTML = `<cm-calendar label="P" locale="en-GB" first-day-of-week="1" date="2026-11-18" today="2026-11-16" max-events="1" style="width:1100px">${evs}</cm-calendar>`;
    const c = document.querySelector('cm-calendar') as CmCalendar;
    await c.updateComplete; await frames(); await c.updateComplete;
    const cell = () => c.shadowRoot!.querySelector('td[data-day="2026-11-18"]')!;
    expect(cell().querySelectorAll('.chip').length).toBe(0);
    expect(c.pickUp('e3')).toBe(true);
    await c.updateComplete; await frames(); await c.updateComplete;
    const chips = [...cell().querySelectorAll<HTMLElement>('.chip')].map((x) => x.dataset.ev);
    expect(chips).toEqual(['e3']);
    c.cancelMove();
  });
});

describe('cm-donut-chart: the first ArrowLeft goes to the last part', () => {
  beforeEach(async () => {
    document.body.innerHTML = '<div id="park" style="position:fixed;right:0;bottom:0;width:4px;height:4px"></div>';
    await userEvent.hover(document.getElementById('park')!);
  });
  for (const key of ['ArrowLeft', 'ArrowUp']) {
    it(key, async () => {
      document.body.innerHTML = `<div style="width:600px"><cm-donut-chart label="Sales" segments='[{"name":"A","value":6},{"name":"B","value":3},{"name":"C","value":1}]'></cm-donut-chart></div>`;
      const el = document.querySelector('cm-donut-chart') as CmDonutChart;
      await el.updateComplete; await frames();
      (el.shadowRoot!.querySelector('.ring') as HTMLElement).focus();
      await userEvent.keyboard(`{${key}}`); await el.updateComplete;
      expect(el.shadowRoot!.querySelector('[aria-live]')!.textContent).toBe('C: 1, 10%');
    });
  }
});
