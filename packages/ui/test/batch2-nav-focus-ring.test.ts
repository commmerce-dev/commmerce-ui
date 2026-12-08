// Review batch 2, R31: the Smart Tips tour button's focus ring is visible on its black banner.
import { describe, it, expect, beforeAll } from 'vitest';
import { userEvent } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';

beforeAll(async () => {
  const end = Date.now() + 10_000;
  while (!getComputedStyle(document.documentElement).getPropertyValue('--cm-text-on-dark') && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
});

const rgb = (c: string) => (c.match(/\d+(\.\d+)?/g) ?? []).slice(0, 3).map(Number);
const lum = (c: string) => {
  const [r, g, b] = rgb(c).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
const ratio = (a: string, b: string) => { const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };

describe('R31: focus ring on dark grounds', () => {
  for (const theme of ['light', 'dark']) {
    it(`tour button ring has at least 3:1 against the banner (${theme})`, async () => {
      document.documentElement.setAttribute('data-cm-theme', theme);
      document.body.innerHTML = `<button id="b">x</button><cm-smart-tips heading="Tips" tour-heading="Take the tour" tour-action="Start"></cm-smart-tips>`;
      const tips = document.querySelector('cm-smart-tips') as HTMLElement & { updateComplete: Promise<unknown> };
      await tips.updateComplete;
      const btn = tips.shadowRoot!.querySelector('cm-button') as HTMLElement & { updateComplete: Promise<unknown> };
      await btn.updateComplete;
      document.getElementById('b')!.focus();
      await userEvent.tab();
      const inner = btn.shadowRoot!.querySelector('.btn')!;
      expect(inner.matches(':focus-visible')).toBe(true);
      const ring = getComputedStyle(inner).outlineColor;
      const ground = getComputedStyle(tips.shadowRoot!.querySelector('.tour')!).backgroundColor;
      expect(ratio(ring, ground)).toBeGreaterThanOrEqual(3);
      document.documentElement.removeAttribute('data-cm-theme');
    });
  }

  it('a plain cm-button keeps the border-strong ring', async () => {
    document.body.innerHTML = `<cm-button>Save</cm-button>`;
    const btn = document.querySelector('cm-button') as HTMLElement & { updateComplete: Promise<unknown> };
    await btn.updateComplete;
    (btn.shadowRoot!.querySelector('.btn') as HTMLElement).focus();
    const probe = document.createElement('div');
    probe.style.color = 'var(--cm-border-strong)';
    document.body.append(probe);
    expect(getComputedStyle(btn.shadowRoot!.querySelector('.btn')!).outlineColor).toBe(getComputedStyle(probe).color);
  });
});
