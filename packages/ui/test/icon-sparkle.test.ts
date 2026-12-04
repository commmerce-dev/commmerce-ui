// @commmerce/icons `sparkle`: the AI assistant icon (launchers, AI-written content), distinct from `star` (ratings,
// favourites). A large four-point sparkle and a small one, closed outlines, on the 24px grid with the standard stroke.
import { describe, it, expect, beforeEach } from 'vitest';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import { icons, iconNames } from '@commmerce/icons';
import source from '../../icons/src/icons.json';

const settle = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
const subpaths = (d: string) => d.split(/(?=M)/i).map((s) => s.trim()).filter(Boolean);
const render = async (markup: string) => {
  document.body.innerHTML = markup;
  await customElements.whenDefined('cm-icon');
  const els = [...document.querySelectorAll('cm-icon')] as any[];
  await Promise.all(els.map((e) => e.updateComplete));
  await settle();
  return els;
};

describe('sparkle icon', () => {
  beforeEach(() => { document.body.innerHTML = ''; });

  it('is published in the icon set and differs from star', () => {
    const d = (source as Record<string, string>).sparkle;
    expect(d).toBeTruthy();
    expect(iconNames).toContain('sparkle');
    expect((icons as Record<string, string>).sparkle).toBe(d);
    expect(d).not.toBe((source as Record<string, string>).star);
    // Two sparkles, each a closed outline.
    const parts = subpaths(d);
    expect(parts).toHaveLength(2);
    for (const p of parts) expect(p).toMatch(/z$/i);
  });

  it('cm-icon draws it inside the 24px grid with the 1.6 stroke, decorative by default', async () => {
    const [el] = await render('<cm-icon name="sparkle" size="24"></cm-icon>');
    const svg = el.shadowRoot.querySelector('svg')!;
    const path = svg.querySelector('path') as SVGPathElement;
    expect(path.getAttribute('d')).toBe((source as Record<string, string>).sparkle);
    expect(svg.getAttribute('stroke-width')).toBe('1.6');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    const box = path.getBBox();
    expect(box.x).toBeGreaterThanOrEqual(2);
    expect(box.y).toBeGreaterThanOrEqual(2);
    expect(box.x + box.width).toBeLessThanOrEqual(22);
    expect(box.y + box.height).toBeLessThanOrEqual(22);
    expect(box.width * box.height).toBeGreaterThan(150);
  });

  it('with a label it is an image with that name', async () => {
    const [el] = await render('<cm-icon name="sparkle" label="Written by the AI assistant"></cm-icon>');
    const svg = el.shadowRoot.querySelector('svg')!;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('Written by the AI assistant');
    expect(svg.hasAttribute('aria-hidden')).toBe(false);
  });

  it('is not mirrored in right-to-left text', async () => {
    const [el] = await render('<div dir="rtl"><cm-icon name="sparkle"></cm-icon></div>');
    expect(getComputedStyle(el.shadowRoot.querySelector('svg')).transform).toBe('none');
  });
});
