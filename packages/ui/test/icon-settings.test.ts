// The settings icon must read as a gear (closed toothed outline round a hub), not a sun with loose rays.
import { describe, it, expect } from 'vitest';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';

describe('@commmerce/icons: settings', () => {
  it('draws a closed cog outline and a hub, inside the 24px grid', async () => {
    document.body.innerHTML = '<cm-icon name="settings" size="24"></cm-icon>';
    const el = document.querySelector('cm-icon') as any;
    await el.updateComplete;
    const path = el.shadowRoot.querySelector('svg path') as SVGPathElement;
    const d = path.getAttribute('d')!;
    expect(d).not.toContain('M4 12h2');
    const subpaths = d.split(/(?=M)/i).map((s) => s.trim());
    expect(subpaths.length).toBe(2);
    for (const s of subpaths) expect(s.toLowerCase().endsWith('z'), s).toBe(true);
    const box = path.getBBox();
    expect(box.x).toBeGreaterThanOrEqual(2);
    expect(box.y).toBeGreaterThanOrEqual(2);
    expect(box.x + box.width).toBeLessThanOrEqual(22);
    expect(box.y + box.height).toBeLessThanOrEqual(22);
    expect(box.width).toBeGreaterThan(16);
  });
});
