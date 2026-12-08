// Review batch 2, R29: a locked cm-board-card can be reached by keyboard and doesn't swallow arrow keys.
import { describe, it, expect } from 'vitest';
import { userEvent } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import type { CmBoard, CmBoardCard } from '../src/index.js';

const deep = () => { let a: Element | null = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };
async function mount(cards: string) {
  document.body.innerHTML = `<cm-board label="Read-only"><cm-board-column value="a" heading="A">${cards}</cm-board-column><cm-board-column value="b" heading="B"><cm-board-card value="z" heading="Zed"></cm-board-card></cm-board-column></cm-board>`;
  const b = document.querySelector('cm-board') as CmBoard;
  await new Promise((r) => setTimeout(r));
  await b.updateComplete;
  await Promise.all(b.columns.flatMap((c) => [c.updateComplete, ...c.cards.map((k) => k.updateComplete)]));
  return b;
}
const card = (b: CmBoard, v: string) => b.card(v) as CmBoardCard;
const link = (c: CmBoardCard) => c.shadowRoot!.querySelector('.title a') as HTMLAnchorElement;
const handle = (c: CmBoardCard) => c.shadowRoot!.querySelector('.handle') as HTMLElement;

describe('R29: locked board cards and the keyboard', () => {
  it('a locked card with href is a Tab stop through its title link', async () => {
    const b = await mount(`<cm-board-card value="x" heading="Ravi" href="/m/x" locked></cm-board-card>`);
    expect(link(card(b, 'x')).tabIndex).toBe(0);
    document.body.insertAdjacentHTML('afterbegin', '<button id="before">before</button>');
    document.getElementById('before')!.focus();
    await userEvent.tab();
    // Firefox also stops on a scroll container that overflows, even one holding focusable content, so a keyboard user
    // can scroll it: at the test frame's 414px the board's row of columns does. That stop is the board's own scroller,
    // and the next Tab must reach the link; Chromium and WebKit go straight to it.
    if (deep() === b.shadowRoot!.querySelector('[part="columns"]')) await userEvent.tab();
    expect(deep()).toBe(link(card(b, 'x')));
  });

  it('an unlocked card keeps its handle as the only stop (title link stays out of Tab order)', async () => {
    const b = await mount(`<cm-board-card value="x" heading="Ravi" href="/m/x"></cm-board-card>`);
    expect(link(card(b, 'x')).tabIndex).toBe(-1);
  });

  it('arrows move from a locked card link to its neighbours', async () => {
    const b = await mount(`<cm-board-card value="x" heading="Ravi" href="/m/x" locked></cm-board-card><cm-board-card value="y" heading="Asha"></cm-board-card>`);
    link(card(b, 'x')).focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(deep()).toBe(handle(card(b, 'y')));
    await userEvent.keyboard('{ArrowUp}');
    expect(deep()).toBe(link(card(b, 'x')));
    await userEvent.keyboard('{ArrowRight}');
    expect(deep()).toBe(handle(card(b, 'z')));
  });

  it('skips a locked card with nothing to open instead of swallowing the key', async () => {
    const b = await mount(`<cm-board-card value="x" heading="Ravi"></cm-board-card><cm-board-card value="l" heading="Locked" locked></cm-board-card><cm-board-card value="y" heading="Asha"></cm-board-card>`);
    handle(card(b, 'x')).focus();
    await userEvent.keyboard('{ArrowDown}');
    expect(deep()).toBe(handle(card(b, 'y')));
  });

  it('does not prevent the key when every card below is unfocusable', async () => {
    const b = await mount(`<cm-board-card value="x" heading="Ravi"></cm-board-card><cm-board-card value="l" heading="Locked" locked></cm-board-card>`);
    const ev = new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, composed: true, cancelable: true });
    handle(card(b, 'x')).focus();
    handle(card(b, 'x')).dispatchEvent(ev);
    expect(ev.defaultPrevented).toBe(false);
    expect(deep()).toBe(handle(card(b, 'x')));
  });

  it('Space on a locked card link does not pick it up', async () => {
    const b = await mount(`<cm-board-card value="x" heading="Ravi" href="#x" locked></cm-board-card>`);
    link(card(b, 'x')).focus();
    await userEvent.keyboard(' ');
    expect(b.shadowRoot!.querySelector('[aria-live]')?.textContent ?? '').not.toMatch(/picked/i);
  });
});
