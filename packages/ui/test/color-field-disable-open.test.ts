// P18: a colour field disabled (itself or by its fieldset) while its picker popup was open kept the popup open and
// the picker in it usable from the keyboard. It now closes, and the inner picker is disabled with the field.
import { describe, it, expect, beforeEach } from 'vitest';
import '../src/index.js';

const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
const settle = async (el: any) => { for (let i = 0; i < 3; i++) { await el.updateComplete; await frame(); } };
beforeEach(() => { document.body.innerHTML = ''; });

describe('cm-color-field disabled while its popup is open (P18)', () => {
  for (const how of ['own disabled', 'fieldset']) {
    it(`${how}: the popup closes and the picker can no longer change the value`, async () => {
      document.body.innerHTML = '<form><fieldset><cm-color-field label="Brand" name="c" value="#2e6faf" picker></cm-color-field></fieldset></form>';
      const el = document.querySelector('cm-color-field') as any;
      await settle(el);
      el.show();
      await settle(el);
      expect(el._open).toBe(true);
      const picker = el.shadowRoot.querySelector('cm-color-picker');
      expect(picker).not.toBeNull();
      if (how === 'fieldset') document.querySelector('fieldset')!.disabled = true;
      else el.disabled = true;
      await settle(el);
      expect(el._open).toBe(false);
      const pop = el.shadowRoot.querySelector('.pop') as HTMLElement;
      expect(pop.matches(':popover-open') || pop.hasAttribute('data-open')).toBe(false);
      const inner = el.shadowRoot.querySelector('cm-color-picker');
      if (inner) expect(inner.disabled).toBe(true);
      el.show();
      await settle(el);
      expect(el._open).toBe(false);
    });
  }
});
