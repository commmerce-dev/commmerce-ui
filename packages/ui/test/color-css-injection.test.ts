// Review batch 1 (R5): CSS injection through radial-gradient(...) colour values. topLevel() let the bracket depth go
// negative and the radial shape segment was dropped unchecked, so a stored swatch such as PAYLOAD passed parseGradient
// and was written raw into style="background:...". Values reach these sinks from a Colour API (brand and recent
// colours), localStorage recents, `swatches` and `value`.
import { describe, it, expect, beforeEach } from 'vitest';
import '../src/index.js';
import { parseGradient, isColorValue, type CmColorPicker, type CmColorField, type ColorSource } from '../src/index.js';
import { cssColor } from '../src/color.js';

const PAYLOAD = 'radial-gradient(circle) ; position:fixed ; inset:0 ; background-image:url(https://evil.example/x) ; --x:(, #fff, #000)';
const settle = async (el: any) => { await el.updateComplete; await new Promise((r) => requestAnimationFrame(() => r(null))); await el.updateComplete; };
/** Every inline style in el's shadow root, joined. */
const styles = (el: Element) => [...el.shadowRoot!.querySelectorAll('[style]')].map((n) => n.getAttribute('style')).join('\n');

beforeEach(() => { document.body.innerHTML = ''; });

describe('gradient parsing refuses smuggled CSS (R5)', () => {
  it("the reviewer's payload is not a gradient", () => {
    expect(parseGradient(PAYLOAD)).toBeNull();
    expect(isColorValue(PAYLOAD)).toBe(false);
  });

  it('unbalanced brackets are refused', () => {
    expect(parseGradient('linear-gradient(#fff, #000))')).toBeNull();
    expect(parseGradient('linear-gradient(#fff) , (#000)')).toBeNull();
    expect(parseGradient('linear-gradient((#fff, #000)')).toBeNull();
    expect(parseGradient('radial-gradient(circle), x:(, #fff, #000)')).toBeNull();
  });

  it('a radial shape may only hold shape, size and position words', () => {
    expect(parseGradient('radial-gradient(circle url(x), #fff, #000)')).toBeNull();
    expect(parseGradient('radial-gradient(circle;color:red, #fff, #000)')).toBeNull();
    expect(parseGradient('radial-gradient(at 1px 2px;x, #fff, #000)')).toBeNull();
    // Real shapes still parse.
    expect(parseGradient('radial-gradient(circle, #fff, #000)')).not.toBeNull();
    expect(parseGradient('radial-gradient(ellipse farthest-corner at 30% 40%, #fff 0%, #000 100%)')).not.toBeNull();
    expect(parseGradient('radial-gradient(circle at center, #fff, #000)')).not.toBeNull();
    expect(parseGradient('radial-gradient(#fff, #000)')).not.toBeNull();
    expect(parseGradient('linear-gradient(90deg, rgb(1, 2, 3) 0%, hsl(0, 100%, 50%) 100%)')).not.toBeNull();
  });

  it('cssColor writes the parsed value out again and never passes the text through', () => {
    expect(cssColor('#FFF')).toBe('#ffffff');
    expect(cssColor('  #2E6FAF ')).toBe('#2e6faf');
    expect(cssColor('rgba(0,0,0,.5)')).toBe('rgba(0, 0, 0, 0.5)');
    expect(cssColor('radial-gradient(ellipse at top, #fff, #000)')).toBe('radial-gradient(circle, rgb(255, 255, 255) 0%, rgb(0, 0, 0) 100%)');
    expect(cssColor(PAYLOAD)).toBeNull();
    expect(cssColor('red;position:fixed')).toBeNull();
    expect(cssColor('')).toBeNull();
  });
});

describe('colour components never put a raw value in style= (R5)', () => {
  it('cm-color-picker: a hostile brand colour from the Colour API does not reach a style attribute', async () => {
    const source: ColorSource = {
      brandColors: async () => [{ value: PAYLOAD, name: 'Brand' }, 'radial-gradient(circle, #fff, #000)', '#0a7cff'],
      recentColors: async () => [PAYLOAD],
    };
    document.body.innerHTML = '<cm-color-picker value="#2e6faf" gradient></cm-color-picker>';
    const el = document.querySelector('cm-color-picker') as CmColorPicker;
    el.source = source;
    await settle(el);
    await new Promise((r) => setTimeout(r, 0));
    await settle(el);
    const css = styles(el);
    expect(css).not.toMatch(/position|url\(|evil|inset:0/);
    // The real swatches are still drawn, from the normalised value.
    expect(css).toContain('background:#0a7cff');
    expect(css).toContain('background:radial-gradient(circle, rgb(255, 255, 255) 0%, rgb(0, 0, 0) 100%)');
  });

  it('cm-color-field: hostile swatches and value do not reach a style attribute', async () => {
    document.body.innerHTML = '<cm-color-field label="Colour" gradient alpha></cm-color-field>';
    const el = document.querySelector('cm-color-field') as CmColorField;
    el.swatches = [PAYLOAD, { value: 'radial-gradient(circle, #fff, #000)', name: 'Fade' }, '#2e6faf'];
    el.value = PAYLOAD;
    await settle(el);
    expect(styles(el)).not.toMatch(/position|url\(|evil/);
    expect(el.items.map((s) => s.value)).not.toContain(PAYLOAD);
    el.value = 'radial-gradient(circle, #fff, #000)';
    await settle(el);
    expect(styles(el)).toContain('background:radial-gradient(circle, rgb(255, 255, 255) 0%, rgb(0, 0, 0) 100%)');
  });
});

// P23: a 32,000-character swatch value blocked a render for seconds (a lazy regex backtracked over the spaces).
describe('long colour values are refused at once (P23)', () => {
  const LONG = ['linear-gradient(red' + ' '.repeat(32000) + 'x, blue)', 'linear-gradient(red ' + '1'.repeat(32000) + '%x, blue)', '#' + 'a'.repeat(32000), 'rgb(' + '1 '.repeat(16000) + ')'];
  it('parseGradient, parseColor and isColorValue answer in milliseconds', () => {
    for (const v of LONG) {
      const t = performance.now();
      expect(isColorValue(v)).toBe(false);
      expect(cssColor(v)).toBeNull();
      expect(performance.now() - t).toBeLessThan(50);
    }
  });
  it('a 40-stop rgba() gradient (over 1,000 characters) parses, and 8,000 characters parse in milliseconds (P49)', () => {
    const stops = (n: number) => Array.from({ length: n }, (_, i) => `rgba(${i % 256}, ${(i * 7) % 256}, ${(i * 13) % 256}, 0.${(i % 9) + 1}) ${Math.round((i / (n - 1)) * 100)}%`).join(', ');
    const forty = `linear-gradient(90deg, ${stops(40)})`;
    expect(forty.length).toBeGreaterThan(1000);
    expect(parseGradient(forty)?.stops).toHaveLength(40);
    expect(isColorValue(forty)).toBe(true);
    let big = `linear-gradient(90deg, ${stops(240)})`;
    expect(big.length).toBeLessThanOrEqual(8000);
    const t = performance.now();
    expect(parseGradient(big)?.stops).toHaveLength(240);
    expect(performance.now() - t).toBeLessThan(50);
    big = `linear-gradient(90deg, ${stops(400)})`;
    expect(big.length).toBeGreaterThan(8000);
    expect(parseGradient(big)).toBeNull();
  });

  it('a gradient with many stops under the limit still parses, positions and all', () => {
    const g = parseGradient(`linear-gradient(90deg, ${Array.from({ length: 12 }, (_, i) => `rgb(${i}, ${i}, ${i}) ${Math.round((i / 11) * 100)}%`).join(', ')})`);
    expect(g?.stops).toHaveLength(12);
    expect(g!.stops[11].position).toBe(100);
    expect(parseGradient('linear-gradient(#fff 10%, #000\t90%)')!.stops.map((s) => s.position)).toEqual([10, 90]);
    expect(parseGradient('linear-gradient(#fff, #000 x%)')).toBeNull();
  });
  it('a colour picker with a huge swatch renders at once', async () => {
    document.body.innerHTML = '<cm-color-picker></cm-color-picker>';
    const el = document.querySelector('cm-color-picker') as CmColorPicker;
    const t = performance.now();
    (el as any).swatches = [LONG[0], '#2e6faf'];
    await settle(el);
    expect(performance.now() - t).toBeLessThan(500);
    expect(styles(el)).not.toContain('x, blue');
  });
});
