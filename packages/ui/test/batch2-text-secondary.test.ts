import { describe, it, expect } from 'vitest';
import '@commmerce/tokens/tokens.css';
import * as ui from '../src/index.js';

// Review R30: --cm-text-secondary is "Disabled text only" (≈2.7:1 in light). Every component rule that uses it must be
// a disabled state; enabled text (the range picker's Start/End labels, a hidden series' legend button) uses
// text-tertiary or stronger.
const flat = (s: unknown): string[] => (Array.isArray(s) ? s.flatMap(flat) : s ? [(s as { cssText?: string }).cssText ?? String(s)] : []);

describe('text-secondary is used only for disabled text', () => {
  it('no enabled rule in any component uses it', () => {
    const offenders: string[] = [];
    let checked = 0;
    for (const ctor of Object.values(ui)) {
      if (typeof ctor !== 'function' || !('elementStyles' in ctor)) continue;
      const tag = customElements.getName(ctor as CustomElementConstructor);
      if (!tag) continue;
      checked++;
      const sheet = new CSSStyleSheet();
      sheet.replaceSync(flat((ctor as unknown as { elementStyles: unknown }).elementStyles).join('\n'));
      const walk = (rules: CSSRuleList) => {
        for (const r of Array.from(rules)) {
          if (r instanceof CSSStyleRule && r.style.cssText.includes('--cm-text-secondary') && !/disabled/.test(r.selectorText)) offenders.push(`${tag}: ${r.selectorText}`);
          if ('cssRules' in r && (r as CSSGroupingRule).cssRules?.length) walk((r as CSSGroupingRule).cssRules);
        }
      };
      walk(sheet.cssRules);
    }
    expect(checked).toBeGreaterThan(50);
    expect(offenders).toEqual([]);
  });
});
