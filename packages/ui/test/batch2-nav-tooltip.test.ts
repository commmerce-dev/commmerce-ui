// Review batch 2, R32: cm-tooltip draws in the top layer and only keyboard focus shows it.
import { describe, it, expect, beforeEach } from 'vitest';
import { userEvent } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import type { CmTooltip } from '../src/index.js';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
const tipOf = (t: CmTooltip) => t.shadowRoot!.querySelector('.tip') as HTMLElement;

beforeEach(() => { document.body.innerHTML = ''; });

describe('R32: cm-tooltip', () => {
  it('is in the top layer while open, and leaves it on hide', async () => {
    document.body.innerHTML = '<button id="a">a</button><cm-tooltip content="Archive"><button id="b">B</button></cm-tooltip>';
    const t = document.querySelector('cm-tooltip') as CmTooltip;
    await t.updateComplete;
    document.getElementById('a')!.focus();
    await userEvent.tab();
    await t.updateComplete; await frames();
    expect(t.open).toBe(true);
    expect(tipOf(t).matches(':popover-open')).toBe(true);
    t.hide();
    expect(tipOf(t).matches(':popover-open')).toBe(false);
  });

  it('sits beside its control inside a transformed ancestor', async () => {
    document.body.innerHTML = `<button id="a">a</button><div style="transform: translate(120px, 200px); width: 300px">
      <cm-tooltip content="Archive the order"><button id="b">Archive</button></cm-tooltip></div>`;
    const t = document.querySelector('cm-tooltip') as CmTooltip;
    await t.updateComplete;
    document.getElementById('a')!.focus();
    await userEvent.tab();
    await t.updateComplete; await frames();
    const b = document.getElementById('b')!.getBoundingClientRect(), r = tipOf(t).getBoundingClientRect();
    expect(Math.abs(r.bottom + 8 - b.top)).toBeLessThanOrEqual(1);
    expect(Math.abs(r.left + r.width / 2 - (b.left + b.width / 2))).toBeLessThanOrEqual(1);
  });

  it('a mouse click on the control does not leave the tooltip showing', async () => {
    document.body.innerHTML = '<cm-tooltip content="Archive" delay="0"><button id="b">Archive</button></cm-tooltip><p id="away" style="margin-top:120px">away</p>';
    const t = document.querySelector('cm-tooltip') as CmTooltip;
    await t.updateComplete;
    await userEvent.click(document.getElementById('b')!);
    await wait(50);
    expect(t.open).toBe(false);
    await userEvent.hover(document.getElementById('away')!);
    await wait(50);
    expect(t.open).toBe(false);
  });

  it('keyboard focus still shows it at once, and Esc still hides it (R14)', async () => {
    document.body.innerHTML = '<button id="a">a</button><cm-tooltip content="Archive"><button id="b">Archive</button></cm-tooltip>';
    const t = document.querySelector('cm-tooltip') as CmTooltip;
    await t.updateComplete;
    document.getElementById('a')!.focus();
    await userEvent.tab();
    expect(t.open).toBe(true);
    await userEvent.keyboard('{Escape}');
    expect(t.open).toBe(false);
  });
});

// P21: Enter on a tooltip-wrapped menu trigger left the tooltip up over the menu, and Esc had to be pressed twice.
describe('P21: pressing the control from the keyboard hides the tooltip', () => {
  it('Enter opens the menu, hides the tooltip, and one Esc closes the menu', async () => {
    document.body.innerHTML = '<button id="a">a</button><cm-tooltip content="More actions"><cm-action-menu label="More"><cm-menu-item>Archive</cm-menu-item></cm-action-menu></cm-tooltip>';
    const t = document.querySelector('cm-tooltip') as CmTooltip;
    const menu = document.querySelector('cm-action-menu') as any;
    await t.updateComplete; await menu.updateComplete;
    document.getElementById('a')!.focus();
    await userEvent.tab();
    await t.updateComplete; await frames();
    expect(t.open).toBe(true);
    await userEvent.keyboard('{Enter}');
    await menu.updateComplete; await frames();
    expect(menu.open).toBe(true);
    expect(t.open).toBe(false);
    await userEvent.keyboard('{Escape}');
    await menu.updateComplete; await frames();
    expect(menu.open).toBe(false);
  });

  it('Space on a tooltip-wrapped button hides it; Enter elsewhere does not', async () => {
    document.body.innerHTML = '<input id="f" aria-label="f"><cm-tooltip content="Archive"><button id="b">B</button></cm-tooltip>';
    const t = document.querySelector('cm-tooltip') as CmTooltip;
    await t.updateComplete;
    t.show(); await t.updateComplete;
    document.getElementById('f')!.focus();
    await userEvent.keyboard('{Enter}');
    expect(t.open).toBe(true);
    document.getElementById('b')!.focus();
    await userEvent.keyboard(' ');
    expect(t.open).toBe(false);
  });
});
