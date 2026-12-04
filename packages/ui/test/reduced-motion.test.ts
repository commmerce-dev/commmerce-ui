import { describe, it, expect } from 'vitest';
import '@commmerce/tokens/tokens.css';

// Reduced motion (since 1.27) is set by the tokens: under prefers-reduced-motion: reduce every --cm-duration-* token
// is 0ms. The test browser can't be switched to reduced motion, so the rule is read from the stylesheet itself.
const rules = () => [...document.styleSheets].flatMap((s) => { try { return [...s.cssRules]; } catch { return []; } });

describe('reduced motion in the tokens', () => {
  it('every duration token is 0ms under prefers-reduced-motion: reduce, on the root, themes and looks', () => {
    const root = getComputedStyle(document.documentElement);
    const names = [...new Set(rules().flatMap((r) => (r instanceof CSSStyleRule ? [...r.style] : [])))].filter((p) => p.startsWith('--cm-duration-'));
    expect(names.sort()).toEqual(['--cm-duration-base', '--cm-duration-fast']);
    expect(root.getPropertyValue('--cm-duration-fast').trim()).toBe('120ms');
    const media = rules().filter((r): r is CSSMediaRule => r instanceof CSSMediaRule && /prefers-reduced-motion:\s*reduce/.test(r.conditionText));
    const inner = media.flatMap((m) => [...m.cssRules]).filter((r): r is CSSStyleRule => r instanceof CSSStyleRule && /--cm-duration-/.test(r.cssText));
    expect(inner).toHaveLength(1);
    const rule = inner[0];
    for (const sel of [':root', '[data-cm-theme]', '[data-cm-look]']) expect(rule.selectorText).toContain(sel);
    for (const n of names) expect(rule.style.getPropertyValue(n).trim(), n).toBe('0ms');
    // It comes after every theme and look block, so none of them can put a duration back.
    const all = rules();
    const last = Math.max(...all.map((r, i) => (r instanceof CSSStyleRule && /data-cm-(theme|look)/.test(r.selectorText) ? i : -1)));
    expect(all.indexOf(media.find((m) => [...m.cssRules].includes(rule))!)).toBeGreaterThan(last);
  });
});
