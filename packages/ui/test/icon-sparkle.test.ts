// The `sparkle` icon: AI assistant launchers and AI-generated content. It must be its own glyph (not `star`, which
// means rating or favourite), draw inside the 24px grid with the standard stroke, and never mirror in RTL.
import { describe, it, expect, beforeEach } from 'vitest';
import { icons, iconNames, dotted } from '@commmerce/icons';
import '../src/index.js';
import { directionalIcons } from '../src/components/icon.js';

const settle = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

describe('sparkle icon', () => {
  beforeEach(() => { document.body.innerHTML = ''; });

  it('is in the set, distinct from star, and not a dotted or directional icon', () => {
    expect(iconNames).toContain('sparkle');
    expect(iconNames).toContain('star');
    expect(icons.sparkle).toBeTruthy();
    expect(icons.sparkle).not.toBe(icons.star);
    expect(dotted).not.toContain('sparkle');
    expect(directionalIcons).not.toContain('sparkle');
  });

  it('draws inside the 24px grid with the standard 1.6px stroke', async () => {
    document.body.innerHTML = '<cm-icon name="sparkle" size="24"></cm-icon>';
    await customElements.whenDefined('cm-icon');
    await settle();
    const svg = document.querySelector('cm-icon')!.shadowRoot!.querySelector('svg')!;
    expect(svg.getAttribute('stroke-width')).toBe('1.6');
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    const path = svg.querySelector('path') as SVGPathElement;
    expect(path.getAttribute('d')).toBe(icons.sparkle);
    const box = path.getBBox();
    expect(box.x).toBeGreaterThanOrEqual(2);
    expect(box.y).toBeGreaterThanOrEqual(2);
    expect(box.x + box.width).toBeLessThanOrEqual(22);
    expect(box.y + box.height).toBeLessThanOrEqual(22);
    expect(box.width * box.height).toBeGreaterThan(150);
  });

  it('with a label it is an image named for its meaning', async () => {
    document.body.innerHTML = '<cm-icon name="sparkle" label="AI-generated"></cm-icon>';
    await customElements.whenDefined('cm-icon');
    await settle();
    const svg = document.querySelector('cm-icon')!.shadowRoot!.querySelector('svg')!;
    expect(svg.getAttribute('role')).toBe('img');
    expect(svg.getAttribute('aria-label')).toBe('AI-generated');
    expect(svg.hasAttribute('aria-hidden')).toBe(false);
  });

  it('is not mirrored in right-to-left text', async () => {
    document.body.innerHTML = '<div dir="rtl"><cm-icon name="sparkle"></cm-icon></div>';
    await customElements.whenDefined('cm-icon');
    await settle();
    const svg = document.querySelector('cm-icon')!.shadowRoot!.querySelector('svg')!;
    expect(getComputedStyle(svg).transform).toBe('none');
  });
});
