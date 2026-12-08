// Review batch 2, R43: the physical-key fallback of matchesShortcut() applies only when the key typed no Latin
// letter or digit (Alt/Option, non-Latin layouts), not when the layout put another letter there.
import { describe, it, expect } from 'vitest';
import { matchesShortcut } from '../src/index.js';

const k = (init: KeyboardEventInit) => new KeyboardEvent('keydown', init);

describe('R43: matchesShortcut physical-key fallback', () => {
  it('Colemak Ctrl+E (physical K) does not fire mod+k', () => {
    expect(matchesShortcut(k({ key: 'e', code: 'KeyK', ctrlKey: true }), 'mod+k', false)).toBe(false);
  });
  it('Colemak Ctrl+K (physical N) fires mod+k by the letter typed', () => {
    expect(matchesShortcut(k({ key: 'k', code: 'KeyN', ctrlKey: true }), 'mod+k', false)).toBe(true);
  });
  it('a Cyrillic layout still fires mod+k from the K key', () => {
    expect(matchesShortcut(k({ key: 'л', code: 'KeyK', ctrlKey: true }), 'mod+k', false)).toBe(true);
  });
  it('Option+K on a Mac (types ˚) still fires alt+k', () => {
    expect(matchesShortcut(k({ key: '˚', code: 'KeyK', altKey: true }), 'alt+k', true)).toBe(true);
  });
  it('a digit shortcut: AZERTY Ctrl+1 types & and falls back to Digit1; another digit does not', () => {
    expect(matchesShortcut(k({ key: '&', code: 'Digit1', ctrlKey: true }), 'mod+1', false)).toBe(true);
    expect(matchesShortcut(k({ key: '2', code: 'Digit1', ctrlKey: true }), 'mod+1', false)).toBe(false);
  });
  it('wrong modifiers are still refused on the fallback path', () => {
    expect(matchesShortcut(k({ key: 'л', code: 'KeyK' }), 'mod+k', false)).toBe(false);
  });
});
