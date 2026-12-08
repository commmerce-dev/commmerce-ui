// P59: comments inside css`` blocks ship in the bundle (minifiers leave template text alone), and several named review
// findings ("review P13", "(R31)"). Comments in shipped CSS say what the rule does, not which review asked for it.
import { describe, it, expect } from 'vitest';

const sources = import.meta.glob('../src/**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const ID = /\breview [PR]\d+|\([PR]\d{1,3}\)|\(review\b|\bR\d{1,3}\b|\bP\d{1,3}\b/;

describe('shipped CSS comments (P59)', () => {
  it('name no review findings', () => {
    const found: string[] = [];
    for (const [file, text] of Object.entries(sources)) {
      for (const block of text.matchAll(/css`([\s\S]*?)(?<!\\)`/g)) {
        for (const c of block[1].matchAll(/\/\*[\s\S]*?\*\//g)) if (ID.test(c[0])) found.push(`${file}: ${c[0].slice(0, 100)}`);
      }
    }
    expect(Object.keys(sources).length).toBeGreaterThan(50);
    expect(found).toEqual([]);
  });
});
