// R22: cm-date-range-picker presets with empty or invalid dates no longer throw; both dates empty clears the range.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { page } from 'vitest/browser';
import '../src/index.js';
import type { CmDateRangePicker } from '../src/index.js';

const all = (el: Element, sel: string) => [...el.shadowRoot!.querySelectorAll<HTMLElement>(sel)];
const settle = async (el: CmDateRangePicker) => { await el.updateComplete; await el.updateComplete; };
const mount = async (attrs: string, presets: unknown[]) => {
  document.body.innerHTML = `<cm-date-range-picker label="Period" locale="en-GB" ${attrs}></cm-date-range-picker>`;
  const el = document.querySelector('cm-date-range-picker') as CmDateRangePicker;
  el.presets = presets as never;
  await settle(el);
  return el;
};
const presetButton = (el: CmDateRangePicker, label: string) =>
  all(el, '.preset').find((b) => b.textContent!.includes(label)) as HTMLButtonElement | undefined;

beforeAll(async () => { await page.viewport(1280, 800); });
afterAll(async () => { await page.viewport(414, 896); });

const PRESETS = [
  { label: 'All time', start: '', end: '' },
  { label: 'Half open', start: '2026-01-01', end: '' },
  { label: 'Not a date', start: 'soon', end: '2026-02-01' },
  { label: 'Backwards', start: '2026-03-01', end: '2026-02-01' },
  { label: 'January', start: '2026-01-01', end: '2026-01-31' },
];

describe('R22: presets with empty or invalid dates', () => {
  for (const variant of ['report', 'default']) {
    it(`variant=${variant}: the popup opens; invalid presets are left out; empty dates are listed`, async () => {
      const el = await mount(`${variant === 'report' ? 'variant="report" confirm' : ''} start="2026-01-01" end="2026-01-31"`, PRESETS);
      expect(() => el.show()).not.toThrow();
      await settle(el);
      expect(presetButton(el, 'All time')).toBeTruthy();
      expect(presetButton(el, 'January')).toBeTruthy();
      expect(presetButton(el, 'Half open')).toBeUndefined();
      expect(presetButton(el, 'Not a date')).toBeUndefined();
      expect(presetButton(el, 'Backwards')).toBeUndefined();
    });
  }

  it('choosing "All time" clears the range and fires change', async () => {
    const el = await mount('start="2026-01-01" end="2026-01-31"', PRESETS);
    let changes = 0;
    el.addEventListener('change', () => changes++);
    el.show(); await settle(el);
    presetButton(el, 'All time')!.click();
    await settle(el);
    expect([el.start, el.end]).toEqual(['', '']);
    expect(changes).toBe(1);
  });

  it('report + confirm: "All time" is a draft that Apply makes the range', async () => {
    const el = await mount('variant="report" confirm start="2026-01-01" end="2026-01-31"', PRESETS);
    el.show(); await settle(el);
    const apply = all(el, '.act')[1] as HTMLButtonElement;
    presetButton(el, 'All time')!.click();
    await settle(el);
    expect(el.start).toBe('2026-01-01');
    expect(apply.disabled).toBe(false);
    apply.click();
    await settle(el);
    expect([el.start, el.end]).toEqual(['', '']);
    expect(el.open).toBe(false);
  });

  it('report + confirm: Apply stays disabled on an empty draft that no preset cleared', async () => {
    const el = await mount('variant="report" confirm', PRESETS);
    el.show(); await settle(el);
    expect((all(el, '.act')[1] as HTMLButtonElement).disabled).toBe(true);
  });

  // P16: with plain `confirm` (not variant="report") a clearing preset left Apply disabled.
  it('plain confirm: "All time" is a draft that Apply makes the range', async () => {
    const el = await mount('confirm start="2026-01-01" end="2026-01-31"', PRESETS);
    el.show(); await settle(el);
    presetButton(el, 'All time')!.click();
    await settle(el);
    const apply = all(el, '.act.primary')[0] as HTMLButtonElement;
    expect(el.start).toBe('2026-01-01');
    expect(apply.disabled).toBe(false);
    apply.click();
    await settle(el);
    expect([el.start, el.end]).toEqual(['', '']);
    expect(el.open).toBe(false);
  });

  it('plain confirm: Apply stays disabled on an empty draft that no preset cleared', async () => {
    const el = await mount('confirm', PRESETS);
    el.show(); await settle(el);
    expect((all(el, '.act.primary')[0] as HTMLButtonElement).disabled).toBe(true);
  });
});
