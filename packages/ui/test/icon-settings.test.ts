import { describe, it, expect } from 'vitest';
import icons from '../../icons/src/icons.json';

describe('settings icon', () => {
  const d = (icons as Record<string, string>).settings;

  it('is a gear, not a sun with rays', () => {
    // The old glyph was a centre circle with eight loose rays (it read as "brightness").
    expect(d).not.toContain('M4 12h2M18 12h2');
    // A gear has a closed toothed outline plus the centre hole: two closed subpaths.
    const subpaths = d.split(/(?=M)/);
    expect(subpaths.length).toBe(2);
    for (const s of subpaths) expect(s.trim().endsWith('z')).toBe(true);
  });
});
