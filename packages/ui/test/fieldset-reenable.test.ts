// Review batch 1 (R1, R12): a disabled <fieldset> must disable every form-associated control, and re-enabling the
// fieldset must re-enable it. Before 1.29.0, formDisabledCallback wrote the fieldset state into the reflected
// `disabled` property, so the host kept a `disabled` attribute and stayed disabled (and out of FormData) for good.
import { describe, it, expect, beforeEach } from 'vitest';
import '../src/index.js';

const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
const settle = async (el: Element) => { await (el as any).updateComplete; await frame(); await (el as any).updateComplete; };
// Inner nodes that are disabled, natively or for assistive tech. Some are disabled at rest (an empty signature's Undo),
// so the test compares against the count before the fieldset was disabled.
const disabledInside = (el: Element) => el.shadowRoot!.querySelectorAll('[disabled], [aria-disabled="true"]').length;

// [tag, markup, field name that submits a value at rest (or null when the control has no value at rest)]
const CASES: [string, string, string | null][] = [
  ['cm-text-field', '<cm-text-field name="f" label="F" value="a"></cm-text-field>', 'f'],
  ['cm-select', '<cm-select name="f" label="F"><option value="a" selected>A</option><option value="b">B</option></cm-select>', 'f'],
  ['cm-combobox', '<cm-combobox name="f" label="F"><option selected>A</option></cm-combobox>', 'f'],
  ['cm-checkbox', '<cm-checkbox name="f" value="yes" checked>F</cm-checkbox>', 'f'],
  ['cm-radio-group', '<cm-radio-group name="f" label="F"><cm-radio value="a" checked>A</cm-radio><cm-radio value="b">B</cm-radio></cm-radio-group>', 'f'],
  ['cm-toggle', '<cm-toggle name="f" value="yes" checked>F</cm-toggle>', 'f'],
  ['cm-slider', '<cm-slider name="f" label="F" value="10"></cm-slider>', 'f'],
  ['cm-code-field', '<cm-code-field name="f" length="4" label="Code"></cm-code-field>', null],
  ['cm-option-group', '<cm-option-group name="f" label="F" value="a"><option value="a">A</option><option value="b">B</option></cm-option-group>', 'f'],
  ['cm-search', '<cm-search name="f" value="saree"></cm-search>', 'f'],
  ['cm-file-upload', '<cm-file-upload name="f" label="F"></cm-file-upload>', null],
  ['cm-signature-field', '<cm-signature-field name="f" label="F"></cm-signature-field>', null],
  ['cm-color-field', '<cm-color-field name="f" label="F" value="#2e6faf" picker></cm-color-field>', 'f'],
  ['cm-date-picker', '<cm-date-picker name="f" label="F" value="2026-11-15"></cm-date-picker>', 'f'],
  ['cm-date-range-picker', '<cm-date-range-picker name="f" label="F" start="2026-11-03" end="2026-11-05"></cm-date-range-picker>', 'f-start'],
  ['cm-time-picker', '<cm-time-picker name="f" label="F" value="08:30"></cm-time-picker>', 'f'],
  ['cm-button', '<cm-button type="submit">Save</cm-button>', null],
];

beforeEach(() => { document.body.innerHTML = ''; });

describe('a disabled <fieldset> disables form controls and re-enabling it re-enables them (R1, R12)', () => {
  for (const [tag, markup, name] of CASES) {
    it(`${tag}: disable, then re-enable, the fieldset`, async () => {
      document.body.innerHTML = `<form><fieldset>${markup}</fieldset></form>`;
      const form = document.querySelector('form')!;
      const fieldset = form.querySelector('fieldset')!;
      const el = form.querySelector(tag)! as HTMLElement & { disabled: boolean };
      await settle(el);
      const baseline = disabledInside(el);
      if (name) expect(new FormData(form).has(name)).toBe(true);

      fieldset.disabled = true; await settle(el);
      expect(el.matches(':disabled')).toBe(true);
      // The author's property and attribute are left alone, as on a native <input> in a disabled fieldset.
      expect(el.disabled).toBe(false);
      expect(el.hasAttribute('disabled')).toBe(false);
      expect(disabledInside(el)).toBeGreaterThan(baseline);
      if (name) expect(new FormData(form).has(name)).toBe(false);

      fieldset.disabled = false; await settle(el);
      expect(el.matches(':disabled')).toBe(false);
      expect(disabledInside(el)).toBe(baseline);
      if (name) expect(new FormData(form).has(name)).toBe(true);
    });
  }

  // The browser also calls formDisabledCallback when the element's own `disabled` attribute changes, and Lit reflects
  // that attribute after render(): an update requested from the callback right then was dropped, so the inner control
  // stayed disabled after `el.disabled = false` (found by the docs feedback form test).
  for (const [tag, markup, name] of CASES) {
    it(`${tag}: its own disabled, set and cleared, re-enables the control`, async () => {
      document.body.innerHTML = `<form>${markup}</form>`;
      const form = document.querySelector('form')!;
      const el = form.querySelector(tag)! as HTMLElement & { disabled: boolean };
      await settle(el);
      const baseline = disabledInside(el);
      el.disabled = true; await settle(el);
      expect(disabledInside(el)).toBeGreaterThan(baseline);
      if (name) expect(new FormData(form).has(name)).toBe(false);
      el.disabled = false; await settle(el);
      expect(el.matches(':disabled')).toBe(false);
      expect(disabledInside(el)).toBe(baseline);
      if (name) expect(new FormData(form).has(name)).toBe(true);
    });
  }

  it('after a fieldset change, one await of updateComplete is enough to see it', async () => {
    document.body.innerHTML = '<form><fieldset><cm-text-field name="f" label="F"></cm-text-field><cm-select name="s" label="S"><option>A</option></cm-select></fieldset></form>';
    const fs = document.querySelector('fieldset')!;
    const [tf, sel] = [document.querySelector('cm-text-field')!, document.querySelector('cm-select')!] as any[];
    await tf.updateComplete; await sel.updateComplete;
    fs.disabled = true;
    await tf.updateComplete; await sel.updateComplete;
    expect(tf.shadowRoot!.querySelector('input')!.disabled).toBe(true);
    expect(sel.shadowRoot!.querySelector('[role=combobox]')!.getAttribute('aria-disabled')).toBe('true');
    fs.disabled = false;
    await tf.updateComplete;
    expect(tf.shadowRoot!.querySelector('input')!.disabled).toBe(false);
  });

  it('setting disabled on an open select closes its list (the select closes on a change of `open`)', async () => {
    document.body.innerHTML = '<cm-select label="S"><option>A</option><option>B</option></cm-select>';
    const el = document.querySelector('cm-select')! as any;
    await settle(el);
    el.open = true; await settle(el);
    const list = el.shadowRoot!.querySelector('[role=listbox]') as HTMLElement;
    expect(list.matches(':popover-open')).toBe(true);
    el.disabled = true; await settle(el);
    expect(el.open).toBe(false);
    expect(list.matches(':popover-open')).toBe(false);
  });

  it('setting disabled on an open picker closes it', async () => {
    document.body.innerHTML = '<cm-date-picker label="Ship by" value="2026-11-15"></cm-date-picker>';
    const el = document.querySelector('cm-date-picker')! as any;
    await settle(el);
    el.show(); await settle(el);
    expect(el.open).toBe(true);
    el.disabled = true; await settle(el);
    expect(el.open).toBe(false);
    expect((el.shadowRoot!.querySelector('.pop') as HTMLElement).matches(':popover-open')).toBe(false);
  });

  it("the author's own `disabled` survives a fieldset being disabled and re-enabled", async () => {
    document.body.innerHTML = '<form><fieldset><cm-text-field name="f" label="F" value="a" disabled></cm-text-field></fieldset></form>';
    const form = document.querySelector('form')!;
    const el = form.querySelector('cm-text-field')!;
    await settle(el);
    form.querySelector('fieldset')!.disabled = true; await settle(el);
    form.querySelector('fieldset')!.disabled = false; await settle(el);
    expect(el.disabled).toBe(true);
    expect(el.matches(':disabled')).toBe(true);
    expect((el.shadowRoot!.querySelector('input') as HTMLInputElement).disabled).toBe(true);
    expect(new FormData(form).has('f')).toBe(false);
  });

  it('a disabled field looks disabled when only its fieldset disables it (styles key off :disabled)', async () => {
    document.body.innerHTML = '<form><fieldset disabled><cm-checkbox name="a" label="A"></cm-checkbox></fieldset><cm-checkbox name="b" label="B" disabled></cm-checkbox><cm-checkbox name="c" label="C"></cm-checkbox></form>';
    const [a, b, c] = [...document.querySelectorAll('cm-checkbox')];
    await settle(a); await settle(b); await settle(c);
    // Colour tokens aren't loaded in tests, so compare the literal cursor from the same :host(:disabled) rules.
    const label = (el: Element) => getComputedStyle(el.shadowRoot!.querySelector('label')!).cursor;
    expect(label(a)).toBe(label(b));
    expect(label(a)).not.toBe(label(c));
  });

  it('cm-button type="submit" does not submit from a disabled fieldset, and does again once it is re-enabled (R12)', async () => {
    document.body.innerHTML = '<form><fieldset disabled><cm-button type="submit">Save</cm-button></fieldset></form>';
    const form = document.querySelector('form')!;
    const btn = form.querySelector('cm-button')!;
    await settle(btn);
    let submits = 0;
    form.addEventListener('submit', (e) => { e.preventDefault(); submits++; });
    btn.click();
    expect(submits).toBe(0);
    expect((btn.shadowRoot!.querySelector('button') as HTMLButtonElement).disabled).toBe(true);
    form.querySelector('fieldset')!.disabled = false; await settle(btn);
    btn.click();
    expect(submits).toBe(1);
  });

  it('cm-button with href renders a disabled button, not a link, inside a disabled fieldset (R12)', async () => {
    document.body.innerHTML = '<form><fieldset disabled><cm-button href="/orders">Orders</cm-button></fieldset></form>';
    const btn = document.querySelector('cm-button')!;
    await settle(btn);
    expect(btn.shadowRoot!.querySelector('a')).toBeNull();
    document.querySelector('fieldset')!.disabled = false; await settle(btn);
    expect(btn.shadowRoot!.querySelector('a')!.getAttribute('href')).toBe('/orders');
  });
});
