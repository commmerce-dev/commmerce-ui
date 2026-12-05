// @commmerce/icons: sparkle, the icon for an AI assistant and AI-generated content (distinct from star).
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

describe('@commmerce/icons: sparkle', () => {
  it('is exported with its path data and listed in iconNames', async () => {
    const { icons, iconNames, dotted } = await import('@commmerce/icons');
    const d = (icons as Record<string, string>).sparkle;
    expect(d).toBe((source as Record<string, string>).sparkle);
    expect(iconNames).toContain('sparkle');
    expect(dotted).not.toContain('sparkle');
  });

  it('is not the star: a large and a small closed four-point sparkle', () => {
    const d = (source as Record<string, string>).sparkle;
    expect(d).not.toBe((source as Record<string, string>).star);
    const parts = d.split(/(?=M)/);
    expect(parts).toHaveLength(2);
    for (const p of parts) expect(p.trim().toLowerCase().endsWith('z')).toBe(true);
  });

  it('draws inside the 24px grid with the standard stroke', async () => {
    const el = await mount('<cm-icon name="sparkle" size="24"></cm-icon>');
    const svg = el.shadowRoot.querySelector('svg')!;
    expect(svg.getAttribute('stroke-width')).toBe('1.6');
    const box = (svg.querySelector('path') as SVGPathElement).getBBox();
    expect(box.x).toBeGreaterThanOrEqual(2);
    expect(box.y).toBeGreaterThanOrEqual(2);
    expect(box.x + box.width).toBeLessThanOrEqual(22);
    expect(box.y + box.height).toBeLessThanOrEqual(22);
    expect(box.width * box.height).toBeGreaterThan(150);
  });

  it('is decorative by default and an image with a name when labelled', async () => {
    let el = await mount('<cm-icon name="sparkle"></cm-icon>');
    expect(el.shadowRoot.querySelector('svg').getAttribute('aria-hidden')).toBe('true');
    el = await mount('<cm-icon name="sparkle" label="AI assistant"></cm-icon>');
    const svg = el.shadowRoot.querySelector('svg');
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('AI assistant');
  });

  it('is not mirrored in right-to-left text', async () => {
    const el = await mount('<div dir="rtl"><cm-icon name="sparkle"></cm-icon></div>');
    expect(getComputedStyle(el.shadowRoot.querySelector('svg')).transform).toBe('none');
  });
});
