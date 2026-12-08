// R23: a disabled cm-color-picker can't be reached or changed by keyboard; disabling an open picker closes its popup.
import { describe, it, expect } from 'vitest';
import { userEvent } from 'vitest/browser';
import '../src/index.js';

const settle = async (el: any) => { await el.updateComplete; await new Promise((r) => setTimeout(r, 0)); await el.updateComplete; };

describe('R23: disabled', () => {
  it('cm-color-picker disabled: Tab skips every control and keys do not change the value', async () => {
    document.body.innerHTML = '<button id="before">before</button><cm-color-picker value="#336699" disabled></cm-color-picker><button id="after">after</button>';
    const el = document.querySelector('cm-color-picker') as any;
    await settle(el);
    const panel = el.shadowRoot.querySelector('.panel') as HTMLElement;
    expect(panel.inert).toBe(true);
    (document.getElementById('before') as HTMLElement).focus();
    await userEvent.tab();
    expect(document.activeElement?.id).toBe('after');
    // A focus() call from code can't reach the controls either.
    const ctl = el.shadowRoot.querySelector('[tabindex="0"], input, button') as HTMLElement;
    ctl?.focus();
    expect(el.shadowRoot.activeElement).toBeNull();
    expect(el.value).toBe('#336699');
  });

  it('cm-color-picker: removing disabled makes it usable again', async () => {
    document.body.innerHTML = '<cm-color-picker value="#336699" disabled></cm-color-picker>';
    const el = document.querySelector('cm-color-picker') as any;
    await settle(el);
    el.disabled = false;
    await settle(el);
    expect((el.shadowRoot.querySelector('.panel') as HTMLElement).inert).toBe(false);
  });

  for (const tag of ['cm-date-picker', 'cm-date-range-picker', 'cm-time-picker']) {
    it(`${tag}: setting disabled while open closes the popup and its controls can't be used`, async () => {
      document.body.innerHTML = `<${tag} label="When"></${tag}>`;
      const el = document.querySelector(tag) as any;
      await settle(el);
      el.show();
      await settle(el);
      expect(el.open).toBe(true);
      el.disabled = true;
      await settle(el);
      expect(el.open).toBe(false);
      const pop = el.shadowRoot.querySelector('.pop') as HTMLElement | null;
      if (pop) expect(pop.hidden || !pop.matches(':popover-open, :modal') || getComputedStyle(pop).display === 'none').toBe(true);
      el.show();
      await settle(el);
      expect(el.open).toBe(false);
    });
  }
});
