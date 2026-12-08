import { describe, it, expect } from 'vitest';
import '@commmerce/tokens/tokens.css';

// Review R50: an element with data-cm-theme="auto" inside a look keeps the look in OS-light (the test browser is light).
describe('looks and a nested auto theme', () => {
  it('a nested data-cm-theme="auto" keeps the refined look', () => {
    document.body.innerHTML = `<div data-cm-look="refined" data-cm-theme="light">
      <div id="light" data-cm-theme="light"></div><div id="auto" data-cm-theme="auto"></div></div>
      <div id="plain" data-cm-theme="light"></div>`;
    expect(matchMedia('(prefers-color-scheme: dark)').matches).toBe(false);
    const page = (id: string) => getComputedStyle(document.getElementById(id)!).getPropertyValue('--cm-bg-page').trim();
    expect(page('light')).toBe('#f5f5f5'); // the refined look's light bg-page (default look: #f6f6f6)
    expect(page('auto')).toBe(page('light'));
    expect(page('plain')).toBe('#f6f6f6'); // the default look outside
  });
});
