// P32: the 1.29 tint variables had no fallback, so 1.29 components with a 1.28 tokens.css (pinned separately) drew
// unfilled badges, calendar events, success hovers and option-group tints. They now fall back to the soft colours.
import { describe, it, expect } from 'vitest';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';

const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
// What a 1.28 tokens.css gives: no tint variables, the soft ones only.
const OLD = '--cm-bg-information-tint: initial; --cm-bg-success-tint: initial; --cm-bg-information-soft: rgb(1, 2, 3); --cm-bg-success-soft: rgb(4, 5, 6);';

describe('tints fall back to the soft colours (P32)', () => {
  for (const [tone, rgb] of [['information', 'rgb(1, 2, 3)'], ['success', 'rgb(4, 5, 6)']] as const) {
    it(`cm-badge tone=${tone}`, async () => {
      document.body.innerHTML = `<div style="${OLD}"><cm-badge tone="${tone}">Paid</cm-badge></div>`;
      const b = document.querySelector('cm-badge') as any;
      await b.updateComplete; await frame();
      expect(getComputedStyle(b.shadowRoot.querySelector('span')).backgroundColor).toBe(rgb);
    });
  }

  it('every use of a tint variable in the components has a fallback', async () => {
    const files = import.meta.glob('../src/**/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
    const bare = Object.entries(files).flatMap(([f, src]) => [...src.matchAll(/var\(--cm-bg-(information|success)-tint\)/g)].map(() => f));
    expect(bare).toEqual([]);
  });
});
