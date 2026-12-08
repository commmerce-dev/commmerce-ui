// R46 (forms): cm-toggle label text added later shows; cm-segmented-control's message is styled; cm-color-field's check
// mark contrasts with non-hex swatches.
import { describe, it, expect, beforeAll } from 'vitest';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import { checkColor } from '../src/components/color-field.js';

const settle = async (el: any) => { await el.updateComplete; await new Promise((r) => setTimeout(r, 0)); await el.updateComplete; };

beforeAll(async () => {
  const end = Date.now() + 10_000;
  while (!getComputedStyle(document.documentElement).getPropertyValue('--cm-text-critical') && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
});

describe('R46: cm-toggle text added after the first render', () => {
  it('shows and names the switch', async () => {
    document.body.innerHTML = '<cm-toggle aria-label="Fallback"></cm-toggle>';
    const el = document.querySelector('cm-toggle') as any;
    await settle(el);
    const input = el.shadowRoot.querySelector('input') as HTMLInputElement;
    expect(input.getAttribute('aria-label')).toBe('Fallback');
    el.append('Email alerts');
    await settle(el);
    const text = el.shadowRoot.querySelector('.text') as HTMLElement;
    expect(text.hidden).toBe(false);
    expect(text.getBoundingClientRect().width).toBeGreaterThan(0);
    expect(input.hasAttribute('aria-label')).toBe(false); // the visible text names it now
    expect((el.shadowRoot.querySelector('slot') as HTMLSlotElement).assignedNodes().map((n) => n.textContent).join('')).toBe('Email alerts');
  });
});

describe('R46: cm-segmented-control validation message', () => {
  it('is drawn like the other fields: critical colour, small type, outline marked', async () => {
    document.body.innerHTML = '<cm-segmented-control label="Plan" required><cm-option value="a">A</cm-option><cm-option value="b">B</cm-option></cm-segmented-control>';
    const el = document.querySelector('cm-segmented-control') as any;
    await settle(el);
    el.reportValidity();
    await settle(el);
    const msg = el.shadowRoot.querySelector('.error') as HTMLElement;
    expect(msg).toBeTruthy();
    const probe = document.createElement('span');
    probe.style.color = 'var(--cm-text-critical)';
    document.body.append(probe);
    expect(getComputedStyle(msg).color).toBe(getComputedStyle(probe).color);
    expect(getComputedStyle(msg).fontSize).toBe('12px');
    const options = el.shadowRoot.querySelector('.options') as HTMLElement;
    probe.style.color = 'var(--cm-border-critical)';
    expect(getComputedStyle(options).borderTopColor).toBe(getComputedStyle(probe).color);
  });
});

describe('R46: cm-color-field check-mark colour', () => {
  it('reads rgb(), hsl(), see-through colours and gradients, not just hex', () => {
    expect(checkColor('#000000')).toBe('#ffffff');
    expect(checkColor('#ffffff')).toBe('#000000');
    expect(checkColor('rgb(10, 10, 10)')).toBe('#ffffff');
    expect(checkColor('hsl(0, 0%, 5%)')).toBe('#ffffff');
    expect(checkColor('hsl(60, 100%, 90%)')).toBe('#000000');
    expect(checkColor('rgba(0, 0, 0, 0.1)')).toBe('#000000'); // nearly clear over white
    expect(checkColor('linear-gradient(90deg, #000000 0%, #111111 100%)')).toBe('#ffffff');
    expect(checkColor('linear-gradient(90deg, #ffffff 0%, #eeeeee 100%)')).toBe('#000000');
    expect(checkColor('not a colour')).toBe('#000000');
  });

  it('a gradient swatch is drawn (background, not background-color)', async () => {
    document.body.innerHTML = '<cm-color-field label="Fill" gradient></cm-color-field>';
    const el = document.querySelector('cm-color-field') as any;
    el.swatches = [{ name: 'Night', value: 'linear-gradient(90deg, #000000 0%, #222222 100%)' }];
    await settle(el);
    const sw = el.shadowRoot.querySelector('.swatch') as HTMLElement;
    expect(getComputedStyle(sw).backgroundImage).toContain('linear-gradient');
    expect(getComputedStyle(sw).color).toBe('rgb(255, 255, 255)');
  });
});
