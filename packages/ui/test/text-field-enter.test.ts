// Review batch 1 (R13): Enter in a cm-text-field did not submit its form. The inner <input> is in a shadow root, so
// the browser's implicit submission never saw it (not even the README's own form sample). It now follows the HTML
// standard's implicit submission: click the default button, or submit a form with a single text-like field.
import { describe, it, expect, beforeEach } from 'vitest';
import { userEvent } from 'vitest/browser';
import '../src/index.js';
import type { CmTextField } from '../src/index.js';

const tick = () => new Promise((r) => setTimeout(r, 10));
const setup = async (inner: string) => {
  document.body.innerHTML = `<form>${inner}</form>`;
  const form = document.querySelector('form')!;
  const fields = [...document.querySelectorAll('cm-text-field')] as CmTextField[];
  for (const el of document.querySelectorAll<any>('cm-text-field, cm-button, cm-checkbox')) await el.updateComplete;
  const submits: (HTMLElement | null)[] = [];
  form.addEventListener('submit', (e) => { e.preventDefault(); submits.push((e as SubmitEvent).submitter); });
  const field = fields[0];
  const input = () => field.shadowRoot!.querySelector('input, textarea') as HTMLInputElement;
  const enter = (init: KeyboardEventInit = {}) => {
    const e = new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true, cancelable: true, ...init });
    input().dispatchEvent(e);
    return e;
  };
  return { form, field, fields, input, enter, submits };
};

beforeEach(() => { document.body.innerHTML = ''; });

describe('Enter in cm-text-field submits the form (R13)', () => {
  it("the README's sample: a real Enter key press submits once, through the Save button", async () => {
    const { input, submits } = await setup(`<cm-text-field name="title" label="Title" required value="Tee"></cm-text-field>
      <cm-checkbox name="track" label="Track quantity" checked></cm-checkbox><cm-button type="submit" variant="primary">Save</cm-button>`);
    input().focus();
    await userEvent.keyboard('{Enter}');
    await tick();
    expect(submits.length).toBe(1);
  });

  it('Enter clicks the default (first) submit button, so its click handlers run, and preventDefault there stops it', async () => {
    const { enter, submits } = await setup('<cm-text-field name="a" label="A"></cm-text-field><cm-button type="submit" id="save">Save</cm-button><cm-button type="submit" id="other">Other</cm-button>');
    const save = document.getElementById('save')!;
    const clicks: string[] = [];
    let allow = false;
    save.addEventListener('click', (e) => { clicks.push('save'); if (!allow) e.preventDefault(); });
    document.getElementById('other')!.addEventListener('click', () => clicks.push('other'));
    enter(); await tick();
    expect(clicks).toEqual(['save']);
    expect(submits.length).toBe(0);
    allow = true;
    enter(); await tick();
    expect(submits.length).toBe(1);
  });

  it('a native submit button is the default button too', async () => {
    const { enter, submits } = await setup('<cm-text-field name="a" label="A"></cm-text-field><button id="go">Go</button>');
    enter(); await tick();
    expect(submits).toEqual([document.getElementById('go')]);
  });

  it('a disabled default button means Enter does nothing (no fallback submit)', async () => {
    const { enter, submits } = await setup('<cm-text-field name="a" label="A"></cm-text-field><cm-button type="submit" disabled>Save</cm-button><button>Later</button>');
    enter(); await tick();
    expect(submits.length).toBe(0);
  });

  it('with no submit button, a form with one text field submits; with two it does not', async () => {
    let s = await setup('<cm-text-field name="a" label="A"></cm-text-field><cm-checkbox name="c" label="C"></cm-checkbox>');
    s.enter(); await tick();
    expect(s.submits.length).toBe(1);
    s = await setup('<cm-text-field name="a" label="A"></cm-text-field><cm-text-field name="b" label="B"></cm-text-field>');
    s.enter(); await tick();
    expect(s.submits.length).toBe(0);
    s = await setup('<cm-text-field name="a" label="A"></cm-text-field><input name="b" aria-label="B">');
    s.enter(); await tick();
    expect(s.submits.length).toBe(0);
  });

  it('does not submit for a multi-line field, while composing, with a modifier, or when a keydown handler prevents it', async () => {
    let s = await setup('<cm-text-field name="a" label="A" multiline></cm-text-field><cm-button type="submit">Save</cm-button>');
    s.enter(); await tick();
    expect(s.submits.length).toBe(0);
    s = await setup('<cm-text-field name="a" label="A"></cm-text-field><cm-button type="submit">Save</cm-button>');
    s.enter({ isComposing: true }); await tick();
    s.enter({ ctrlKey: true }); await tick();
    s.enter({ shiftKey: true }); await tick();
    expect(s.submits.length).toBe(0);
    s.field.addEventListener('keydown', (e) => e.preventDefault());
    s.enter(); await tick();
    expect(s.submits.length).toBe(0);
  });

  it('a disabled field (or one in a disabled fieldset) and a field outside a form do nothing', async () => {
    let s = await setup('<fieldset disabled><cm-text-field name="a" label="A"></cm-text-field></fieldset>');
    s.enter(); await tick();
    expect(s.submits.length).toBe(0);
    document.body.innerHTML = '<cm-text-field name="a" label="A"></cm-text-field>';
    const f = document.querySelector('cm-text-field')!;
    await f.updateComplete;
    f.shadowRoot!.querySelector('input')!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true }));
    await tick();
  });

  it('a typed value fires change before the submit, once, as a native input does (P5)', async () => {
    const { input, form } = await setup('<cm-text-field name="title" label="Title"></cm-text-field><button>Save</button>');
    const field = document.querySelector('cm-text-field')!;
    const log: string[] = [];
    let state = '';
    field.addEventListener('change', () => { state = (field as CmTextField).value; log.push(`change:${state}`); });
    form.addEventListener('submit', () => log.push(`submit:${state}`));
    input().focus();
    await userEvent.keyboard('hello');
    await userEvent.keyboard('{Enter}');
    await tick();
    expect(log).toEqual(['change:hello', 'submit:hello']);
    // Leaving the field afterwards does not fire a second change; editing again does.
    input().blur(); await tick();
    expect(log.filter((l) => l.startsWith('change'))).toHaveLength(1);
    input().focus();
    await userEvent.keyboard('!');
    input().blur(); await tick();
    expect(log.at(-1)).toBe('change:hello!');
  });

  it('Enter with an unchanged value fires no change, and a prevented Enter commits nothing (P5)', async () => {
    const { input, form, enter } = await setup('<cm-text-field name="title" label="Title" value="Tee"></cm-text-field><button>Save</button>');
    const field = document.querySelector('cm-text-field')!;
    const log: string[] = [];
    field.addEventListener('change', () => log.push('change'));
    form.addEventListener('submit', () => log.push('submit'));
    input().focus();
    enter(); await tick();
    expect(log).toEqual(['submit']);
    input().value = 'Mug'; input().dispatchEvent(new Event('input', { bubbles: true }));
    field.addEventListener('keydown', (e) => e.preventDefault(), { once: true });
    enter(); await tick();
    expect(log).toEqual(['submit']);
  });

  // Review P39: an add-item form keeps state on change and clears the field on submit. Typing the same text again must
  // fire change again, as a native input does (and 1.28.0 did), with value='' and with form.reset().
  for (const clear of ['value', 'reset'] as const) {
    it(`a field the app clears (${clear}) fires change when the same text is typed again, and submit sees it (P39)`, async () => {
      const { input, form } = await setup('<cm-text-field name="item" label="Item"></cm-text-field><button>Add</button>');
      const field = document.querySelector('cm-text-field')! as CmTextField;
      const log: string[] = [];
      let state = '';
      field.addEventListener('change', () => { state = field.value; log.push(`change:${state}`); });
      form.addEventListener('submit', () => { log.push(`submit:${state}`); if (clear === 'value') field.value = ''; else form.reset(); });
      input().focus();
      for (let i = 0; i < 2; i++) {
        await userEvent.keyboard('abc');
        await userEvent.keyboard('{Enter}');
        await tick();
        await field.updateComplete;
      }
      expect(log).toEqual(['change:abc', 'submit:abc', 'change:abc', 'submit:abc']);
    });
  }

  it('after an Enter commit and the app clearing the field, the same text typed again fires change on blur (P39)', async () => {
    const { input, form } = await setup('<cm-text-field name="item" label="Item"></cm-text-field><button>Add</button>');
    const field = document.querySelector('cm-text-field')! as CmTextField;
    const log: string[] = [];
    field.addEventListener('change', () => log.push(field.value));
    form.addEventListener('submit', () => { field.value = ''; });
    input().focus();
    await userEvent.keyboard('abc');
    await userEvent.keyboard('{Enter}');
    await tick(); await field.updateComplete;
    await userEvent.keyboard('abc');
    input().blur(); await tick();
    expect(log).toEqual(['abc', 'abc']);
  });

  it('multiline: a field the app clears fires change for the same text again (P39, guard)', async () => {
    document.body.innerHTML = '<cm-text-field multiline label="Note"></cm-text-field>';
    const field = document.querySelector('cm-text-field')! as CmTextField;
    await field.updateComplete;
    const ta = field.shadowRoot!.querySelector('textarea')!;
    const log: string[] = [];
    field.addEventListener('change', () => { log.push(field.value); });
    ta.focus();
    await userEvent.keyboard('abc');
    ta.blur(); await tick();
    field.value = ''; await field.updateComplete;
    ta.focus();
    await userEvent.keyboard('abc');
    ta.blur(); await tick();
    expect(log).toEqual(['abc', 'abc']);
  });

  it('a change listener that trims the value gets one change, not a second one after submit (P39)', async () => {
    const { input, form } = await setup('<cm-text-field name="item" label="Item"></cm-text-field><button>Add</button>');
    const field = document.querySelector('cm-text-field')! as CmTextField;
    const log: string[] = [];
    field.addEventListener('change', () => { log.push(field.value); field.value = field.value.trim(); });
    form.addEventListener('submit', () => log.push('submit'));
    input().focus();
    await userEvent.keyboard('abc ');
    await userEvent.keyboard('{Enter}');
    await tick(); await field.updateComplete;
    input().blur(); await tick();
    expect(log).toEqual(['abc ', 'submit']);
  });

  // Review P61: an `input` listener that reformats as the person types (coupon upper-casing, digit grouping) set the
  // baseline to the formatted value, so Enter and blur fired no change at all. A native input fires it.
  for (const how of ['Enter', 'blur'] as const) {
    it(`a field the app reformats on input still fires one change on ${how}, with the formatted value (P61)`, async () => {
      const { input, form } = await setup('<cm-text-field name="coupon" label="Coupon"></cm-text-field><button>Apply</button>');
      const field = document.querySelector('cm-text-field')! as CmTextField;
      const log: string[] = [];
      field.addEventListener('input', () => { field.value = field.value.toUpperCase(); });
      field.addEventListener('change', () => log.push(`change:${field.value}`));
      form.addEventListener('submit', () => log.push('submit'));
      input().focus();
      await userEvent.keyboard('abc');
      await field.updateComplete;
      if (how === 'Enter') await userEvent.keyboard('{Enter}');
      else input().blur();
      await tick(); await field.updateComplete;
      input().blur(); await tick();
      expect(log).toEqual(how === 'Enter' ? ['change:ABC', 'submit'] : ['change:ABC']);
    });
  }

  it('a reformatting field: the formatted text typed again after a commit fires no change; new text does (P61, edge)', async () => {
    const { input } = await setup('<cm-text-field name="coupon" label="Coupon"></cm-text-field>');
    const field = document.querySelector('cm-text-field')! as CmTextField;
    const log: string[] = [];
    field.addEventListener('input', () => { field.value = field.value.replace(/\s+/g, ''); });
    field.addEventListener('change', () => log.push(field.value));
    input().focus();
    await userEvent.keyboard('a b');
    input().blur(); await tick();
    // Same value after the formatter: no change, as with a native input.
    input().focus();
    await userEvent.keyboard('{Backspace}b');
    input().blur(); await tick();
    input().focus();
    await userEvent.keyboard(' c');
    input().blur(); await tick();
    expect(log).toEqual(['ab', 'abc']);
  });

  it('multiline: a field the app reformats on input fires change on blur (P61)', async () => {
    document.body.innerHTML = '<cm-text-field multiline label="Note"></cm-text-field>';
    const field = document.querySelector('cm-text-field')! as CmTextField;
    await field.updateComplete;
    const ta = field.shadowRoot!.querySelector('textarea')!;
    const log: string[] = [];
    field.addEventListener('input', () => { field.value = field.value.toUpperCase(); });
    field.addEventListener('change', () => log.push(field.value));
    ta.focus();
    await userEvent.keyboard('abc');
    ta.blur(); await tick();
    expect(log).toEqual(['ABC']);
  });

  it('typed and deleted back, Enter, the app clears it: typing the old text again fires change (P61, edge)', async () => {
    const { input, form } = await setup('<cm-text-field name="item" label="Item" value="abc"></cm-text-field><button>Add</button>');
    const field = document.querySelector('cm-text-field')! as CmTextField;
    const log: string[] = [];
    field.addEventListener('change', () => log.push(field.value));
    form.addEventListener('submit', () => { field.value = ''; });
    input().focus();
    await userEvent.keyboard('{End}x{Backspace}{Enter}');
    await tick(); await field.updateComplete;
    await userEvent.keyboard('abc');
    input().blur(); await tick();
    expect(log).toEqual(['abc']);
  });

  it('a value the app sets while the field is focused but untouched is still the baseline (P39 kept, P61 edge)', async () => {
    const { input } = await setup('<cm-text-field name="item" label="Item"></cm-text-field>');
    const field = document.querySelector('cm-text-field')! as CmTextField;
    const log: string[] = [];
    field.addEventListener('change', () => log.push(field.value));
    input().focus();
    field.value = 'prefilled'; await field.updateComplete;
    input().blur(); await tick();
    expect(log).toEqual([]);
  });

  it('an <input type="image"> placed first is the default button (it is not in form.elements) (P24)', async () => {
    const { enter, submits } = await setup('<cm-text-field name="a" label="A"></cm-text-field><cm-text-field name="b" label="B"></cm-text-field><input type="image" id="img" alt="Go" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="><button id="save">Save</button>');
    enter(); await new Promise((r) => setTimeout(r, 30));
    expect(submits.map((s) => s?.id)).toEqual(['img']);
  });

  it('an <input type="image"> in a form inside a shadow root is the default button there too (P57)', async () => {
    document.body.innerHTML = '<div id="host"></div>';
    const root = document.getElementById('host')!.attachShadow({ mode: 'open' });
    root.innerHTML = '<form><cm-text-field name="a" label="A"></cm-text-field><cm-text-field name="b" label="B"></cm-text-field><input type="image" id="img" alt="Go" src="data:image/gif;base64,R0lGODlhAQABAAAAACw="><button id="save">Save</button></form>';
    const form = root.querySelector('form')!;
    const submits: (string | undefined)[] = [];
    form.addEventListener('submit', (e) => { e.preventDefault(); submits.push((e as SubmitEvent).submitter?.id); });
    const field = root.querySelector('cm-text-field') as CmTextField;
    await field.updateComplete;
    const input = field.shadowRoot!.querySelector('input')!;
    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true, composed: true, cancelable: true }));
    await new Promise((r) => setTimeout(r, 30));
    expect(submits).toEqual(['img']);
  });

  it('a cm-button type="submit" with href (a link) is skipped; the next submit button is the default (P24)', async () => {
    const { enter, submits } = await setup('<cm-text-field name="a" label="A"></cm-text-field><cm-button type="submit" href="#help" id="help">Help</cm-button><cm-button type="submit" id="save">Save</cm-button>');
    const clicks: string[] = [];
    for (const id of ['help', 'save']) document.getElementById(id)!.addEventListener('click', (e) => { clicks.push(id); if (id === 'help') e.preventDefault(); });
    enter(); await tick();
    expect(clicks).toEqual(['save']);
    expect(submits).toHaveLength(1);
  });
});
