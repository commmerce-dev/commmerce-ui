// Review batch 1 (R4): cm-date-picker's saved form state (used for back/forward and session restore) was the display
// text, and formStateRestoreCallback wrote it straight into `value`: "15/11/2026" became the value, the field showed a
// badInput error and the form submitted the non-ISO string. The browser's restore can't be driven from a test, so
// these read what the field saves (setFormValue's state) and call formStateRestoreCallback with it.
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import '../src/index.js';
import type { CmDatePicker } from '../src/index.js';

const mount = async (attrs: string) => {
  document.body.innerHTML = `<form><cm-date-picker name="ship" label="Ship by" locale="en-GB" ${attrs}></cm-date-picker></form>`;
  const el = document.querySelector('cm-date-picker') as CmDatePicker;
  await el.updateComplete;
  return { el, form: document.querySelector('form')!, input: () => el.shadowRoot!.querySelector('input') as HTMLInputElement };
};
/** The state last handed to setFormValue. The field is the only form control on the page, so it is the field's. */
const spy = () => vi.spyOn(ElementInternals.prototype, 'setFormValue');
const savedState = (s: ReturnType<typeof spy>) => s.mock.calls.at(-1)![1];

beforeEach(() => { document.body.innerHTML = ''; });
afterEach(() => { vi.restoreAllMocks(); });

describe('cm-date-picker form state restore (R4)', () => {
  it('saves the ISO value as its state, not the display text', async () => {
    const s = spy();
    const { el } = await mount('value="2026-11-15"');
    expect(el.shadowRoot!.querySelector('input')!.value).toBe('15/11/2026');
    expect(savedState(s)).toBe('2026-11-15');
  });

  it('restoring the saved ISO state gives back a valid value that submits as ISO', async () => {
    const { el, form, input } = await mount('');
    el.formStateRestoreCallback('2026-11-15');
    await el.updateComplete;
    expect(el.value).toBe('2026-11-15');
    expect(input().value).toBe('15/11/2026');
    expect(el.validity.valid).toBe(true);
    expect(new FormData(form).get('ship')).toBe('2026-11-15');
  });

  it('a state saved by 1.28.0 (display text in the locale format) is read as a date, not written to value', async () => {
    const { el, form } = await mount('');
    el.formStateRestoreCallback('15/11/2026');
    await el.updateComplete;
    expect(el.value).toBe('2026-11-15');
    expect(el.validity.badInput).toBe(false);
    expect(new FormData(form).get('ship')).toBe('2026-11-15');
  });

  it('text that is not a date comes back as typed and invalid, and submits nothing', async () => {
    const { el, form, input } = await mount('');
    el.formStateRestoreCallback('31/02/2026');
    await el.updateComplete;
    expect(el.value).toBe('');
    expect(input().value).toBe('31/02/2026');
    expect(el.validity.badInput).toBe(true);
    expect(new FormData(form).has('ship')).toBe(false);
  });

  it('half-typed text is saved as the state while no date is chosen', async () => {
    const s = spy();
    const { el, input } = await mount('');
    input().value = '15/11';
    input().dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    await el.updateComplete;
    expect(savedState(s)).toBe('15/11');
  });

  it('empty and non-string states clear the field', async () => {
    const { el } = await mount('value="2026-11-15"');
    el.formStateRestoreCallback('');
    await el.updateComplete;
    expect(el.value).toBe('');
    el.value = '2026-11-15'; await el.updateComplete;
    el.formStateRestoreCallback(null as unknown as string);
    await el.updateComplete;
    expect(el.value).toBe('');
  });

  it('with time, the ISO date-time state restores as is', async () => {
    const { el, form } = await mount('time');
    el.formStateRestoreCallback('2026-11-15T08:30');
    await el.updateComplete;
    expect(el.value).toBe('2026-11-15T08:30');
    expect(new FormData(form).get('ship')).toBe('2026-11-15T08:30');
  });
});
