// Review batch 1 (R14): Esc on a tooltip inside a modal also closed the modal: the tooltip hid itself without
// preventDefault(), and the overlay closes on any Escape that isn't defaultPrevented.
import { describe, it, expect, beforeEach } from 'vitest';
import '../src/index.js';
import type { CmTooltip } from '../src/index.js';

const tick = () => new Promise((r) => setTimeout(r, 10));
const esc = (target: Element) => {
  const e = new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, composed: true, cancelable: true });
  target.dispatchEvent(e);
  return e;
};

beforeEach(() => { document.body.innerHTML = ''; });

describe('Esc on a tooltip inside a modal (R14)', () => {
  it('the first Esc hides the tooltip only; the next one closes the modal', async () => {
    document.body.innerHTML = `<cm-modal heading="Edit product"><input id="name" aria-label="Name" value="Tee">
      <cm-tooltip content="Duplicate"><button id="dup" aria-label="Duplicate">D</button></cm-tooltip></cm-modal>`;
    const modal = document.querySelector('cm-modal')! as any;
    const tip = document.querySelector('cm-tooltip') as CmTooltip;
    await modal.updateComplete;
    modal.open = true; await modal.updateComplete; await tick();
    let closes = 0;
    modal.addEventListener('cm-close', () => closes++);
    const dup = document.getElementById('dup')!;
    dup.focus();
    await tip.updateComplete;
    expect(tip.open).toBe(true);

    const first = esc(dup);
    await tick();
    expect(first.defaultPrevented).toBe(true);
    expect(tip.open).toBe(false);
    expect(modal.open).toBe(true);
    expect(closes).toBe(0);

    esc(dup);
    await tick();
    expect(closes).toBe(1);
    expect(modal.open).toBe(false);
  });

  it('Esc with no tooltip showing is left alone', async () => {
    document.body.innerHTML = '<cm-tooltip content="Duplicate"><button id="dup">D</button></cm-tooltip><input id="other">';
    const tip = document.querySelector('cm-tooltip') as CmTooltip;
    await tip.updateComplete;
    const e = esc(document.getElementById('other')!);
    expect(e.defaultPrevented).toBe(false);
    expect(tip.open).toBe(false);
  });
});
