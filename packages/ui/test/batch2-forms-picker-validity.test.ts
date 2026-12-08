// R46 (forms): range and time pickers answer checkValidity() for a value set just before; the range picker's end preview
// follows the keyboard and the pointer leaving the calendar.
import { describe, it, expect } from 'vitest';
import '../src/index.js';

const settle = async (el: any) => { await el.updateComplete; await el.updateComplete; };

describe('R46: checkValidity() right after a change', () => {
  it('cm-time-picker', async () => {
    document.body.innerHTML = '<cm-time-picker label="At" required min="09:00" max="17:00"></cm-time-picker>';
    const el = document.querySelector('cm-time-picker') as any;
    await settle(el);
    expect(el.checkValidity()).toBe(false);
    el.value = '10:00';
    expect(el.checkValidity()).toBe(true);
    el.value = '20:00';
    expect(el.checkValidity()).toBe(false);
    expect(el.validity.rangeOverflow).toBe(true);
    el.value = '';
    expect(el.validity.valueMissing).toBe(true);
  });

  it('cm-date-range-picker', async () => {
    document.body.innerHTML = '<cm-date-range-picker label="Period" required min="2026-01-01"></cm-date-range-picker>';
    const el = document.querySelector('cm-date-range-picker') as any;
    await settle(el);
    expect(el.checkValidity()).toBe(false);
    el.start = '2026-02-01'; el.end = '2026-02-10';
    expect(el.checkValidity()).toBe(true);
    el.start = '2025-12-01';
    expect(el.validity.rangeUnderflow).toBe(true);
    el.start = ''; el.end = '';
    expect(el.reportValidity()).toBe(false);
    expect(el.validity.valueMissing).toBe(true);
  });
});

describe('R46: range picker end-date preview', () => {
  const cell = (el: any, iso: string) => el.shadowRoot.querySelector(`td[data-date="${iso}"]`) as HTMLElement;
  const marked = (el: any) => [...el.shadowRoot.querySelectorAll('td')].filter((td: Element) => /in-range|end/.test(td.className)).map((td: Element) => (td as HTMLElement).dataset.date);
  it('pointer leaving the calendar or a key press drops the hovered end date', async () => {
    document.body.innerHTML = '<cm-date-range-picker label="Period" locale="en-GB" start="2026-03-02" end="2026-03-03"></cm-date-range-picker>';
    const el = document.querySelector('cm-date-range-picker') as any;
    await settle(el);
    el.show(); await settle(el);
    cell(el, '2026-03-05').click(); await settle(el); // start picked; now choosing the end
    cell(el, '2026-03-20').dispatchEvent(new PointerEvent('pointerenter'));
    await settle(el);
    expect(marked(el)).toContain('2026-03-20');
    el.shadowRoot.querySelector('.cals').dispatchEvent(new PointerEvent('pointerleave'));
    await settle(el);
    expect(marked(el)).not.toContain('2026-03-20');
    cell(el, '2026-03-20').dispatchEvent(new PointerEvent('pointerenter'));
    await settle(el);
    const focused = el.shadowRoot.querySelector('td[tabindex="0"]') as HTMLElement;
    focused.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowRight', bubbles: true, composed: true, cancelable: true }));
    await settle(el);
    expect(marked(el)).not.toContain('2026-03-20');
  });
});
