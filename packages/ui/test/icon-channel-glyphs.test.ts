// @commmerce/icons: monochrome channel glyphs (instagram, facebook) that label where an item came from.
import { describe, it, expect, beforeEach } from 'vitest';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import source from '../../icons/src/icons.json';

beforeEach(() => { document.body.innerHTML = ''; });

const mount = async (markup: string) => {
  document.body.innerHTML = markup;
  const el = document.querySelector('cm-icon') as any;
  await el.updateComplete;
  return el;
};

const channels = ['instagram', 'facebook'] as const;
const src = source as Record<string, string>;

describe('@commmerce/icons: channel glyphs', () => {
  it('are exported with their path data and listed in iconNames', async () => {
    const { icons, iconNames, dotted } = await import('@commmerce/icons');
    for (const n of channels) {
      expect((icons as Record<string, string>)[n]).toBe(src[n]);
      expect(iconNames).toContain(n);
      expect(dotted).not.toContain(n);
    }
  });

  it('are distinct from each other and from every other icon', () => {
    for (const n of channels) {
      const same = Object.keys(src).filter((k) => k !== n && src[k] === src[n]);
      expect(same).toEqual([]);
    }
  });

  for (const n of channels) {
    it(`${n} draws inside the 24px grid with the standard stroke and currentColor`, async () => {
      const el = await mount(`<cm-icon name="${n}" size="24"></cm-icon>`);
      const svg = el.shadowRoot.querySelector('svg')!;
      expect(svg.getAttribute('stroke-width')).toBe('1.6');
      expect(svg.getAttribute('stroke')).toBe('currentColor');
      expect(svg.getAttribute('fill')).toBe('none');
      const box = (svg.querySelector('path') as SVGPathElement).getBBox();
      expect(box.x).toBeGreaterThanOrEqual(2);
      expect(box.y).toBeGreaterThanOrEqual(2);
      expect(box.x + box.width).toBeLessThanOrEqual(22);
      expect(box.y + box.height).toBeLessThanOrEqual(22);
      expect(box.width * box.height).toBeGreaterThan(150);
    });

    it(`${n} is decorative by default and an image with a name when labelled`, async () => {
      let el = await mount(`<cm-icon name="${n}"></cm-icon>`);
      expect(el.shadowRoot.querySelector('svg').getAttribute('aria-hidden')).toBe('true');
      el = await mount(`<cm-icon name="${n}" label="From Instagram"></cm-icon>`);
      const svg = el.shadowRoot.querySelector('svg');
      expect(svg.getAttribute('role')).toBe('img');
      expect(svg.getAttribute('aria-label')).toBe('From Instagram');
      expect(svg.hasAttribute('aria-hidden')).toBe(false);
    });

    it(`${n} is never mirrored in right-to-left text (a brand mark keeps its drawing)`, async () => {
      const el = await mount(`<div dir="rtl"><cm-icon name="${n}"></cm-icon></div>`);
      expect(getComputedStyle(el.shadowRoot.querySelector('svg')).transform).toBe('none');
    });
  }
});
