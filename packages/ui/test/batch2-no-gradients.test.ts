import { describe, it, expect } from 'vitest';
import '@commmerce/tokens/tokens.css';
import * as ui from '../src/index.js';

// Review R48, owner rule: no visible gradients or glows. A gradient used as a flat tint (the same colour twice) is a
// solid token instead; the only gradients left are scroll fades/masks, which must be drawn from --cm-* tokens, never a
// raw colour such as #000. The chart legend's dashed key is a stripe pattern, not a gradient fill.
const flat = (s: unknown): string[] => (Array.isArray(s) ? s.flatMap(flat) : s ? [(s as { cssText?: string }).cssText ?? String(s)] : []);
const ALLOWED_PATTERN = /repeating-linear-gradient\(90deg, currentColor 0 4px, transparent 4px 7px\)/;

describe('no gradient tints; fades and masks use tokens', () => {
  it('holds for every component', () => {
    const problems: string[] = [];
    let checked = 0;
    for (const ctor of Object.values(ui)) {
      if (typeof ctor !== 'function' || !('elementStyles' in ctor)) continue;
      const tag = customElements.getName(ctor as CustomElementConstructor);
      if (!tag) continue;
      checked++;
      const css = flat((ctor as unknown as { elementStyles: unknown }).elementStyles).join('\n').replace(ALLOWED_PATTERN, '');
      for (const m of css.matchAll(/(?:linear|radial|conic)-gradient\(([^;{}]*?)\)\s*[;,}]/g)) {
        const args = m[1].split(/,(?![^(]*\))/).map((a) => a.trim());
        if (args.length === 2 && args[0] === args[1]) problems.push(`${tag}: flat tint ${m[0]}`);
      }
      for (const m of css.matchAll(/(?:mask-image|background)\s*:[^;}]*gradient\([^;}]*/g)) {
        if (/#[0-9a-f]{3,8}\b|\bblack\b|\bwhite\b|rgba?\(/i.test(m[0])) problems.push(`${tag}: raw colour in ${m[0]}`);
      }
    }
    expect(checked).toBeGreaterThan(50);
    expect(problems).toEqual([]);
  });
});
