// R47: gradient stops in cm-color-picker can be added without a pointer (Add stop button, Insert or + on a stop).
import { describe, it, expect } from 'vitest';
import { userEvent } from 'vitest/browser';
import '../src/index.js';

const settle = async (el: any) => { await el.updateComplete; await new Promise((r) => setTimeout(r, 0)); await el.updateComplete; };
const mount = async () => {
  document.body.innerHTML = '<cm-color-picker gradient value="linear-gradient(90deg, #000000 0%, #ffffff 100%)"></cm-color-picker>';
  const el = document.querySelector('cm-color-picker') as any;
  await settle(el);
  return el;
};
const handles = (el: any) => [...el.shadowRoot.querySelectorAll('.handle')] as HTMLElement[];

describe('R47: adding gradient stops by keyboard', () => {
  it('the Add stop button adds a stop halfway to the next one, selects and focuses it', async () => {
    const el = await mount();
    expect(handles(el)).toHaveLength(2);
    const add = el.shadowRoot.querySelector('button[aria-label="Add stop"]') as HTMLButtonElement;
    expect(add).toBeTruthy();
    add.focus();
    await userEvent.keyboard('{Enter}');
    await settle(el);
    const hs = handles(el);
    expect(hs).toHaveLength(3);
    expect(hs[2].getAttribute('aria-valuenow')).toBe('50');
    expect(hs[2].getAttribute('aria-current')).toBe('true');
    expect(el.shadowRoot.activeElement).toBe(hs[2]);
    expect(el.value).toContain('50%');
  });

  it('Insert (or +) on a focused stop adds one next to it; the last stop adds toward the previous one', async () => {
    const el = await mount();
    handles(el)[1].focus(); // the 100% stop
    await userEvent.keyboard('{Insert}');
    await settle(el);
    expect(handles(el).map((h) => h.getAttribute('aria-valuenow')).sort()).toEqual(['0', '100', '50']);
    handles(el)[0].focus(); // 0%: next one along is 50%
    await userEvent.keyboard('+');
    await settle(el);
    expect(handles(el).map((h) => h.getAttribute('aria-valuenow')).sort()).toEqual(['0', '100', '25', '50']);
  });

  it('disabled: the Add stop button cannot be reached', async () => {
    const el = await mount();
    el.disabled = true;
    await settle(el);
    const add = el.shadowRoot.querySelector('button[aria-label="Add stop"]') as HTMLButtonElement;
    add.focus();
    expect(el.shadowRoot.activeElement).toBeNull();
  });
});
