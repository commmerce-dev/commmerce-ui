import { describe, it, expect, beforeAll } from 'vitest';
import { userEvent } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import type { CmCodeField } from '../src/index.js';

const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
async function mount<T extends HTMLElement>(markup: string, sel: string, width = 400): Promise<T> {
  document.body.innerHTML = `<div style="width:${width}px">${markup}</div>`;
  const el = document.querySelector(sel) as T & { updateComplete: Promise<unknown> };
  await el.updateComplete; await frames(); await el.updateComplete;
  return el;
}
const $ = (el: Element, sel: string) => el.shadowRoot!.querySelector(sel) as HTMLElement;
const boxes = (el: Element) => [...el.shadowRoot!.querySelectorAll('.box')] as HTMLInputElement[];
const settle = async (el: { updateComplete: Promise<unknown> }) => { for (let i = 0; i < 2; i++) { await el.updateComplete; await frames(); } };
/** Types into a box the way the browser does: the new text lands in the box, then `input` fires. */
const type = (box: HTMLInputElement, text: string) => { box.value = text; box.dispatchEvent(new InputEvent('input', { bubbles: true, composed: true, data: text })); };
const key = (box: HTMLElement, k: string) => { const e = new KeyboardEvent('keydown', { key: k, bubbles: true, composed: true, cancelable: true }); box.dispatchEvent(e); return e; };
/** A paste event with text. The clipboard is attached directly: Firefox's ClipboardEvent constructor drops it. */
function paste(box: HTMLElement, text: string) {
  const dt = new DataTransfer();
  dt.setData('text/plain', text);
  const e = new Event('paste', { bubbles: true, composed: true, cancelable: true });
  Object.defineProperty(e, 'clipboardData', { value: dt });
  box.dispatchEvent(e);
  return e;
}

beforeAll(async () => {
  const end = Date.now() + 10_000; // tokens.css waits for its font import in Firefox and WebKit
  while (!getComputedStyle(document.documentElement).getPropertyValue('--cm-action-primary') && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
});

describe('cm-code-field', () => {
  it('six boxes in a named group; each box says its place; SMS autofill and the number keyboard', async () => {
    const el = await mount<CmCodeField>('<cm-code-field help-text="Sent to +91 98xxx xx210. It expires in 10 minutes."></cm-code-field>', 'cm-code-field');
    const group = $(el, '[role="group"]');
    expect(group.getAttribute('aria-labelledby')).toBe($(el, '.label').id);
    expect($(el, '.label').textContent).toBe('Verification code');
    expect(group.getAttribute('aria-describedby')).toBe($(el, '.help').id);
    const b = boxes(el);
    expect(b.length).toBe(6);
    expect(b.map((x) => x.getAttribute('aria-label'))).toEqual(['Digit 1 of 6', 'Digit 2 of 6', 'Digit 3 of 6', 'Digit 4 of 6', 'Digit 5 of 6', 'Digit 6 of 6']);
    for (const x of b) {
      expect(x.getAttribute('autocomplete')).toBe('one-time-code');
      expect(x.getAttribute('inputmode')).toBe('numeric');
      expect(x.type).toBe('text');
    }
    // One tab stop: the first empty box.
    expect(b.map((x) => x.tabIndex)).toEqual([0, -1, -1, -1, -1, -1]);
  });

  it('length is clamped to 4–8; alphanumeric names boxes "Character" and opens the text keyboard', async () => {
    const four = await mount<CmCodeField>('<cm-code-field length="2"></cm-code-field>', 'cm-code-field');
    expect(boxes(four).length).toBe(4);
    four.length = 12; await settle(four);
    expect(boxes(four).length).toBe(8);
    four.length = Number.NaN; await settle(four);
    expect(boxes(four).length).toBe(6);
    const alpha = await mount<CmCodeField>('<cm-code-field length="5" alphanumeric></cm-code-field>', 'cm-code-field');
    expect(boxes(alpha)[0].getAttribute('aria-label')).toBe('Character 1 of 5');
    expect(boxes(alpha)[0].getAttribute('inputmode')).toBe('text');
    type(boxes(alpha)[0], 'a'); await settle(alpha);
    expect(alpha.value).toBe('A');
  });

  it('typing fills box by box; cm-complete fires once with the value when the last box is filled', async () => {
    const el = await mount<CmCodeField>('<cm-code-field length="4"></cm-code-field>', 'cm-code-field');
    const done: string[] = [];
    let inputs = 0;
    el.addEventListener('cm-complete', (e) => done.push((e as CustomEvent).detail.value));
    el.addEventListener('input', () => inputs++);
    for (const [i, d] of ['4', '8', '1', '5'].entries()) { type(boxes(el)[i], d); await settle(el); }
    expect(el.value).toBe('4815');
    expect(inputs).toBe(4);
    expect(done).toEqual(['4815']);
    expect(boxes(el).map((b) => b.value)).toEqual(['4', '8', '1', '5']);
    // Retyping the last box doesn't complete it again.
    type(boxes(el)[3], '5'); await settle(el);
    expect(done).toEqual(['4815']);
  });

  it('refuses characters a code can\'t have: letters and symbols, typed or keyed', async () => {
    const el = await mount<CmCodeField>('<cm-code-field></cm-code-field>', 'cm-code-field');
    let inputs = 0;
    el.addEventListener('input', () => inputs++);
    type(boxes(el)[0], 'a'); await settle(el);
    expect(el.value).toBe('');
    expect(boxes(el)[0].value).toBe('');
    type(boxes(el)[0], '%'); await settle(el);
    expect(el.value).toBe('');
    expect(key(boxes(el)[0], 'x').defaultPrevented).toBe(true);
    expect(key(boxes(el)[0], '7').defaultPrevented).toBe(false);
    expect(inputs).toBe(0);
    el.value = '12ab34!5678'; await settle(el); // set by code: only digits, up to the length
    expect(el.value).toBe('123456');
  });

  it('paste: a whole code fills every box (spaces and dashes dropped); a long paste is cut to the length; other characters refuse it', async () => {
    const el = await mount<CmCodeField>('<cm-code-field></cm-code-field>', 'cm-code-field');
    const done: string[] = [];
    el.addEventListener('cm-complete', (e) => done.push((e as CustomEvent).detail.value));
    expect(paste(boxes(el)[3], ' 123-456 ').defaultPrevented).toBe(true);
    await settle(el);
    expect(el.value).toBe('123456');
    expect(done).toEqual(['123456']);
    el.clear(); await settle(el);
    paste(boxes(el)[0], '98765432109'); await settle(el);
    expect(el.value).toBe('987654');
    el.clear(); await settle(el);
    paste(boxes(el)[0], 'Code: 123456'); await settle(el);
    expect(el.value).toBe('');
    expect($(el, '[role="status"]').textContent).toBe('That isn\'t a 6-digit code. Nothing was pasted.');
    // A short paste fills from the box it lands in.
    paste(boxes(el)[0], '12'); await settle(el);
    expect(el.value).toBe('12');
    expect($(el, '[role="status"]').textContent).toBe('');
  });

  it('SMS autofill: the whole code arriving in one box fills them all', async () => {
    const el = await mount<CmCodeField>('<cm-code-field></cm-code-field>', 'cm-code-field');
    type(boxes(el)[0], '246810'); await settle(el);
    expect(el.value).toBe('246810');
    expect(boxes(el).map((b) => b.value).join('')).toBe('246810');
  });

  it('Backspace clears and moves back; arrows move; a later empty box sends focus to the first empty one', async () => {
    const el = await mount<CmCodeField>('<cm-code-field length="4"></cm-code-field>', 'cm-code-field');
    // A real click first: it gives this test's frame window focus in Firefox (issue #2).
    await userEvent.click(boxes(el)[0]);
    await userEvent.keyboard('12');
    await settle(el);
    expect(el.value).toBe('12');
    expect(el.shadowRoot!.activeElement).toBe(boxes(el)[2]);
    await userEvent.keyboard('{Backspace}'); await settle(el); // box 3 is empty: clears box 2 and moves there
    expect(el.value).toBe('1');
    expect(el.shadowRoot!.activeElement).toBe(boxes(el)[1]);
    await userEvent.keyboard('{ArrowLeft}');
    expect(el.shadowRoot!.activeElement).toBe(boxes(el)[0]);
    await userEvent.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}'); // can't go past the first empty box
    expect(el.shadowRoot!.activeElement).toBe(boxes(el)[1]);
    boxes(el)[3].focus(); await settle(el);
    expect(el.shadowRoot!.activeElement).toBe(boxes(el)[1]);
  });

  it('form: one value under name; required and partial codes are invalid; reset clears; error and disabled', async () => {
    document.body.innerHTML = '<form><cm-code-field name="otp" length="4" required></cm-code-field></form>';
    const form = document.querySelector('form')!;
    const el = form.querySelector('cm-code-field') as CmCodeField;
    await settle(el);
    expect(el.checkValidity()).toBe(false);
    expect(el.validity.valueMissing).toBe(true);
    el.value = '12'; await settle(el);
    expect(el.validity.tooShort).toBe(true);
    expect(el.validationMessage).toBe('Enter all 4 digits.');
    el.value = '1234'; await settle(el);
    expect(el.checkValidity()).toBe(true);
    expect(new FormData(form).get('otp')).toBe('1234');
    form.reset(); await settle(el);
    expect(el.value).toBe('');
    el.error = 'Too many tries, try again in 10 minutes.'; await settle(el);
    expect($(el, '.error').textContent).toBe('Too many tries, try again in 10 minutes.');
    expect($(el, '.error').getAttribute('role')).toBe('alert');
    expect(boxes(el)[0].getAttribute('aria-invalid')).toBe('true');
    expect($(el, '[role="group"]').getAttribute('aria-describedby')).toContain($(el, '.error').id);
    el.disabled = true; await settle(el);
    expect(boxes(el).every((b) => b.disabled)).toBe(true);
  });

  it('never writes the code to an attribute; masked boxes hide it', async () => {
    const el = await mount<CmCodeField>('<cm-code-field masked></cm-code-field>', 'cm-code-field');
    paste(boxes(el)[0], '135790'); await settle(el);
    expect(el.value).toBe('135790');
    expect(el.outerHTML).not.toContain('135790');
    expect(el.shadowRoot!.innerHTML).not.toContain('135790');
    expect(boxes(el).every((b) => b.type === 'password')).toBe(true);
  });

  it('boxes fit a 320px phone column with 8 boxes, without sideways scroll', async () => {
    const el = await mount<CmCodeField>('<cm-code-field length="8"></cm-code-field>', 'cm-code-field', 288);
    const host = el.getBoundingClientRect();
    const last = boxes(el)[7].getBoundingClientRect();
    expect(last.right).toBeLessThanOrEqual(host.right + 0.5);
  });
});
