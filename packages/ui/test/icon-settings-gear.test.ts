// The `settings` icon was drawn as a circle with eight loose rays, which reads as a sun or brightness icon.
// It is a gear: a centre hole plus one closed outline with teeth, and no free-standing rays.
import { describe, it, expect, beforeEach } from 'vitest';
import '../src/index.js';
import source from '../../icons/src/icons.json';

const settle = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
const subpaths = (d: string) => d.split(/(?=M)/i).map((s) => s.trim()).filter(Boolean);

describe('settings icon is a gear', () => {
  beforeEach(() => { document.body.innerHTML = ''; });

  it('has no free-standing rays, only closed outlines (hole and toothed rim)', () => {
    const d = (source as Record<string, string>).settings;
    expect(d).not.toContain('M4 12h2M18 12h2');
    const parts = subpaths(d);
    expect(parts.length).toBe(2);
    for (const p of parts) expect(p).toMatch(/z$/i);
    // The rim has teeth: many more segments than a plain circle.
    const rim = parts.find((p) => !p.startsWith('M12 15'))!;
    expect((rim.match(/[lLaAhHvV]/g) ?? []).length).toBeGreaterThanOrEqual(16);
  });

  it('cm-icon renders the same path as the source', async () => {
    document.body.innerHTML = '<cm-icon name="settings"></cm-icon>';
    await customElements.whenDefined('cm-icon');
    await settle();
    const path = document.querySelector('cm-icon')!.shadowRoot!.querySelector('path')!;
    expect(path.getAttribute('d')).toBe((source as Record<string, string>).settings);
  });
});
