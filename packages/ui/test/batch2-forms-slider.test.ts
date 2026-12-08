// R38: range thumbs that sit together move both ways; number boxes read the page locale's decimal separator.
import { describe, it, expect } from 'vitest';
import '../src/index.js';
import type { CmSlider } from '../src/index.js';

const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
const mount = async (markup: string, lang = 'en') => {
  document.body.innerHTML = `<div lang="${lang}" style="width:400px">${markup}</div>`;
  const el = document.querySelector('cm-slider') as CmSlider;
  await el.updateComplete; await frames(); await el.updateComplete;
  return el;
};
const $ = (el: Element, sel: string) => el.shadowRoot!.querySelector(sel) as HTMLElement;
const settle = async (el: CmSlider) => { await el.updateComplete; await frames(); await el.updateComplete; };
const key = (t: HTMLElement, k: string) => t.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, composed: true, cancelable: true }));
const pointer = (target: HTMLElement, type: string, clientX: number, clientY: number) =>
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true, cancelable: true, pointerId: 7, isPrimary: true, pointerType: 'mouse', button: 0, clientX, clientY }));

describe('R38: thumbs that sit together', () => {
  it('keyboard: Left on the end thumb moves the start thumb (and focuses it); Right on the start thumb moves the end', async () => {
    const el = await mount('<cm-slider label="Price" range min="0" max="100" start="50" end="50"></cm-slider>');
    const end = $(el, '[data-thumb="end"]');
    end.focus();
    key(end, 'ArrowLeft'); await settle(el);
    expect([el.start, el.end]).toEqual([49, 50]);
    expect(el.shadowRoot!.activeElement?.getAttribute('data-thumb')).toBe('start');
    el.start = 50; await settle(el);
    const start = $(el, '[data-thumb="start"]');
    key(start, 'ArrowRight'); await settle(el);
    expect([el.start, el.end]).toEqual([50, 51]);
    expect(el.shadowRoot!.activeElement?.getAttribute('data-thumb')).toBe('end');
  });

  it('keyboard: Home on the end thumb and End on the start thumb reach the track ends', async () => {
    const el = await mount('<cm-slider label="Price" range min="0" max="100" start="50" end="50"></cm-slider>');
    key($(el, '[data-thumb="end"]'), 'Home'); await settle(el);
    expect([el.start, el.end]).toEqual([0, 50]);
    el.start = 50; await settle(el);
    key($(el, '[data-thumb="start"]'), 'End'); await settle(el);
    expect([el.start, el.end]).toEqual([50, 100]);
  });

  it('keyboard: once a thumb reaches the other, the next key in that direction moves the other thumb', async () => {
    const el = await mount('<cm-slider label="Price" range min="0" max="100" start="49" end="50"></cm-slider>');
    const start = $(el, '[data-thumb="start"]');
    key(start, 'ArrowRight'); await settle(el);
    key(start, 'ArrowRight'); await settle(el);
    expect([el.start, el.end]).toEqual([50, 51]);
  });

  for (const [dir, expected] of [['left', [30, 50]], ['right', [50, 70]]] as const) {
    it(`pointer: dragging ${dir} from the thumbs moves the matching thumb`, async () => {
      const el = await mount('<cm-slider label="Price" range min="0" max="100" start="50" end="50"></cm-slider>');
      const rail = $(el, '.rail').getBoundingClientRect();
      const y = rail.top + rail.height / 2;
      const top = $(el, '[data-thumb="end"]');
      const r = top.getBoundingClientRect();
      pointer(top, 'pointerdown', r.left + r.width / 2, y);
      const x = rail.left + rail.width * (dir === 'left' ? 0.3 : 0.7);
      pointer(top, 'pointermove', x, y);
      pointer(top, 'pointerup', x, y);
      await settle(el);
      expect([el.start, el.end]).toEqual(expected);
    });
  }
});

describe('R38: number boxes read the locale', () => {
  const box = async (lang: string, text: string) => {
    const el = await mount('<cm-slider label="Weight" min="0" max="5000" step="0.1" value="1" inputs></cm-slider>', lang);
    const input = $(el, '.boxes input') as HTMLInputElement;
    input.value = text;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    await settle(el);
    return el.value;
  };
  it('German: "1,5" is 1.5, "1.500" is 1500, "1.500,5" is 1500.5, "1.5" is 1.5', async () => {
    expect(await box('de', '1,5')).toBe(1.5);
    expect(await box('de', '1.500')).toBe(1500);
    expect(await box('de', '1.500,5')).toBe(1500.5);
    expect(await box('de', '1.5')).toBe(1.5);
  });
  it('English: "1,500" is 1500 and "1.5" is 1.5', async () => {
    expect(await box('en', '1,500')).toBe(1500);
    expect(await box('en', '1.5')).toBe(1.5);
  });
  it('French: narrow no-break space groups, comma decimals', async () => {
    expect(await box('fr', '1 234,5')).toBe(1234.5);
  });
  it('refuses text that is not a number', async () => {
    expect(await box('de', '1,5,5')).toBe(1);
    expect(await box('en', 'abc')).toBe(1);
  });
});
