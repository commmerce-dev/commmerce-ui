// P7: the date, time and date-range pickers, and the segmented control looked enabled inside a disabled
// <fieldset> (black text, white box, pointer cursor) because their styles keyed off the `disabled` attribute. They now
// key off :disabled, which a disabled fieldset sets too.
import { describe, it, expect, beforeAll } from 'vitest';
import { userEvent } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';

const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
const settle = async (el: Element) => { await (el as any).updateComplete; await frame(); await (el as any).updateComplete; };

beforeAll(async () => {
  const end = Date.now() + 10_000;
  while (!getComputedStyle(document.documentElement).getPropertyValue('--cm-bg-input-filled') && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
});

// [tag, markup with ATTRS where `disabled` goes, inner selector, CSS properties that show the disabled state]
const CASES: [string, string, string, string[]][] = [
  ['cm-date-picker', '<cm-date-picker label="Ship on" value="2026-12-08" ATTRS></cm-date-picker>', 'input', ['color', 'cursor']],
  ['cm-date-picker (box)', '<cm-date-picker label="Ship on" ATTRS></cm-date-picker>', '.box', ['background-color', 'border-color']],
  ['cm-time-picker', '<cm-time-picker label="At" value="09:30" ATTRS></cm-time-picker>', 'input', ['color', 'cursor']],
  ['cm-date-range-picker', '<cm-date-range-picker label="Dates" ATTRS></cm-date-range-picker>', '.box', ['background-color', 'border-color']],
  ['cm-date-range-picker (trigger)', '<cm-date-range-picker label="Dates" ATTRS></cm-date-range-picker>', '.box .trigger', ['color', 'cursor']],
  ['cm-segmented-control', '<cm-segmented-control name="s" aria-label="S" value="a" ATTRS><option value="a">A</option><option value="b">B</option></cm-segmented-control>', '.options', ['background-color']],
];

describe('controls in a disabled fieldset look disabled (P7)', () => {
  for (const [name, markup, inner, props] of CASES) {
    it(name, async () => {
      document.body.innerHTML = `<form><fieldset disabled>${markup.replace('ATTRS', '')}</fieldset>${markup.replace('ATTRS', 'disabled')}${markup.replace('ATTRS', '')}</form>`;
      const tag = name.split(' ')[0];
      const [inFieldset, own, enabled] = [...document.querySelectorAll(tag)];
      for (const el of [inFieldset, own, enabled]) await settle(el);
      expect(inFieldset.matches(':disabled')).toBe(true);
      const style = (el: Element) => {
        const node = el.shadowRoot!.querySelector(inner);
        expect(node, `${tag} ${inner}`).not.toBeNull();
        const cs = getComputedStyle(node!);
        return props.map((p) => cs.getPropertyValue(p));
      };
      expect(style(inFieldset)).toEqual(style(own));
      expect(style(inFieldset)).not.toEqual(style(enabled));
    });
  }

  // The hover border also keyed off the attribute (:host(:not([disabled]))): a fieldset-disabled box still darkened
  // under the pointer.
  for (const tag of ['cm-date-picker', 'cm-time-picker', 'cm-date-range-picker']) {
    it(`${tag}: no hover border while disabled by its fieldset`, async () => {
      document.body.innerHTML = `<form><fieldset disabled><${tag} label="When"></${tag}></fieldset><${tag} label="Own" disabled></${tag}></form>`;
      const [inFieldset, own] = [...document.querySelectorAll(tag)];
      await settle(inFieldset); await settle(own);
      const border = async (el: Element) => {
        const box = el.shadowRoot!.querySelector('.box') as HTMLElement;
        await userEvent.hover(box);
        await new Promise((r) => setTimeout(r, 250));
        return getComputedStyle(box).borderTopColor;
      };
      expect(await border(inFieldset)).toBe(await border(own));
    });
  }
});
