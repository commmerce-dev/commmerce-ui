// R46 (forms): the reset default is not taken again when a field is moved; text field, checkbox and slider restore
// their state after back/forward.
import { describe, it, expect } from 'vitest';
import '../src/index.js';

const settle = async (el: any) => { await el.updateComplete; await new Promise((r) => setTimeout(r, 0)); await el.updateComplete; };

describe('R46: reset after the field is moved restores the original default', () => {
  const cases: Array<[string, string, (el: any) => void, (el: any) => unknown, unknown]> = [
    ['cm-text-field', 'value="Alpha" label="Name"', (el) => { el.value = 'Edited'; }, (el) => el.value, 'Alpha'],
    ['cm-search', 'value="shoes" label="Search"', (el) => { el.value = 'boots'; }, (el) => el.value, 'shoes'],
    ['cm-checkbox', 'checked label="Agree"', (el) => { el.checked = false; }, (el) => el.checked, true],
    ['cm-toggle', 'label="On"', (el) => { el.checked = true; }, (el) => el.checked, false],
    ['cm-color-field', 'value="#336699" label="Colour"', (el) => { el.value = '#ff0000'; }, (el) => el.value, '#336699'],
  ];
  for (const [tag, attrs, edit, read, expected] of cases) {
    it(tag, async () => {
      document.body.innerHTML = `<form><div id="a"><${tag} name="f" ${attrs}></${tag}></div><div id="b"></div></form>`;
      const el = document.querySelector(tag) as any;
      await settle(el);
      edit(el);
      await settle(el);
      document.getElementById('b')!.append(el); // a keyed reorder or a portal moves it
      await settle(el);
      document.querySelector('form')!.reset();
      await settle(el);
      expect(read(el)).toEqual(expected);
    });
  }
});

describe('R46: form state restore', () => {
  it('cm-text-field restores its value', async () => {
    document.body.innerHTML = '<form><cm-text-field name="n" label="Name"></cm-text-field></form>';
    const el = document.querySelector('cm-text-field') as any;
    await settle(el);
    el.formStateRestoreCallback('Restored', 'restore');
    await settle(el);
    expect(el.value).toBe('Restored');
    expect(new FormData(document.querySelector('form')!).get('n')).toBe('Restored');
    el.formStateRestoreCallback(null, 'restore');
    expect(el.value).toBe('Restored'); // a non-string state is ignored
  });

  it('cm-checkbox restores checked and unchecked', async () => {
    document.body.innerHTML = '<form><cm-checkbox name="c" value="yes" label="Agree" checked></cm-checkbox></form>';
    const el = document.querySelector('cm-checkbox') as any;
    await settle(el);
    el.formStateRestoreCallback('unchecked', 'restore');
    await settle(el);
    expect(el.checked).toBe(false);
    el.formStateRestoreCallback('checked', 'restore');
    await settle(el);
    expect(el.checked).toBe(true);
    expect(new FormData(document.querySelector('form')!).get('c')).toBe('yes');
  });

  it('cm-slider restores one value, and start/end with range; refuses junk', async () => {
    document.body.innerHTML = '<cm-slider label="A" min="0" max="100" value="10"></cm-slider><cm-slider label="B" range min="0" max="100" start="10" end="20"></cm-slider>';
    const [one, two] = [...document.querySelectorAll('cm-slider')] as any[];
    await settle(one); await settle(two);
    one.formStateRestoreCallback('42', 'restore');
    two.formStateRestoreCallback('30/70', 'restore');
    await settle(one); await settle(two);
    expect(one.value).toBe(42);
    expect([two.start, two.end]).toEqual([30, 70]);
    one.formStateRestoreCallback('abc', 'restore');
    two.formStateRestoreCallback('x/y', 'restore');
    await settle(one); await settle(two);
    expect(one.value).toBe(42);
    expect([two.start, two.end]).toEqual([30, 70]);
  });
});

// P6: like a native input, a password or autocomplete="off" field keeps no state for Back or session restore.
describe('P6: private fields are not restored', () => {
  const states: unknown[][] = [];
  const spy = () => {
    states.length = 0;
    const orig = ElementInternals.prototype.setFormValue;
    ElementInternals.prototype.setFormValue = function (this: ElementInternals, ...args: unknown[]) {
      states.push(args);
      return (orig as (...a: unknown[]) => void).apply(this, args);
    };
    return () => { ElementInternals.prototype.setFormValue = orig; };
  };
  for (const [what, html] of [
    ['type="password"', '<form><cm-text-field name="p" label="Password" type="password"></cm-text-field></form>'],
    ['autocomplete="off"', '<form><cm-text-field name="p" label="Code" autocomplete="off"></cm-text-field></form>'],
    ['a form with autocomplete="off"', '<form autocomplete="off"><cm-text-field name="p" label="Code"></cm-text-field></form>'],
  ]) {
    it(`${what}: no state is saved and a restore is ignored`, async () => {
      const undo = spy();
      try {
        document.body.innerHTML = html;
        const el = document.querySelector('cm-text-field') as any;
        el.value = 'hunter2';
        await el.updateComplete;
        const last = states.at(-1)!;
        expect(last[0]).toBe('hunter2');
        expect(last.length).toBe(2);
        expect(last[1]).toBeNull();
        el.value = '';
        await el.updateComplete;
        el.formStateRestoreCallback('hunter2', 'restore');
        await el.updateComplete;
        expect(el.value).toBe('');
      } finally { undo(); }
    });
  }

  // P57: the form's autocomplete was read only when the value changed.
  it('a form whose autocomplete="off" is removed (or added) after typing updates the kept state at once (P57)', async () => {
    const undo = spy();
    try {
      document.body.innerHTML = '<form autocomplete="off"><cm-text-field name="p" label="Code"></cm-text-field></form>';
      const el = document.querySelector('cm-text-field') as any;
      el.value = 'abc';
      await el.updateComplete;
      expect(states.at(-1)).toEqual(['abc', null]);
      document.querySelector('form')!.removeAttribute('autocomplete');
      await new Promise((r) => setTimeout(r, 0));
      expect(states.at(-1)).toEqual(['abc']);
      document.querySelector('form')!.setAttribute('autocomplete', 'off');
      await new Promise((r) => setTimeout(r, 0));
      expect(states.at(-1)).toEqual(['abc', null]);
    } finally { undo(); }
  });

  it('an ordinary field and one with autocomplete="on" in an off form still restore', async () => {
    document.body.innerHTML = '<form autocomplete="off"><cm-text-field name="a" label="A" autocomplete="on"></cm-text-field></form><form><cm-text-field name="b" label="B"></cm-text-field></form>';
    const [a, b] = [...document.querySelectorAll('cm-text-field')] as any[];
    await a.updateComplete; await b.updateComplete;
    a.formStateRestoreCallback('x', 'restore');
    b.formStateRestoreCallback('y', 'restore');
    expect([a.value, b.value]).toEqual(['x', 'y']);
  });
});

// P19: an unchecked toggle saved no state (its form value is null), so Back brought back its default (on).
describe('P19: cm-toggle restores on and off', () => {
  it('saves checked/unchecked as its state and restores both', async () => {
    document.body.innerHTML = '<form><cm-toggle name="t" value="yes" label="On" checked></cm-toggle></form>';
    const el = document.querySelector('cm-toggle') as any;
    await el.updateComplete;
    const states: unknown[][] = [];
    const orig = ElementInternals.prototype.setFormValue;
    ElementInternals.prototype.setFormValue = function (this: ElementInternals, ...a: unknown[]) { states.push(a); return (orig as any).apply(this, a); };
    try {
      el.checked = false; await el.updateComplete;
      expect(states.at(-1)).toEqual([null, 'unchecked']);
      el.checked = true; await el.updateComplete;
      expect(states.at(-1)).toEqual(['yes', 'checked']);
    } finally { ElementInternals.prototype.setFormValue = orig; }
    el.formStateRestoreCallback('unchecked', 'restore');
    expect(el.checked).toBe(false);
    el.formStateRestoreCallback('checked', 'restore');
    expect(el.checked).toBe(true);
    el.formStateRestoreCallback(null, 'restore');
    expect(el.checked).toBe(true);
    expect(new FormData(document.querySelector('form')!).get('t')).toBe('yes');
  });
});
