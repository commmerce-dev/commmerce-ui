// 1.22: three layout fixes.
// 1. Chromium reads the old HTML `align` attribute as text alignment on custom elements too, so `align="end"` on
//    cm-stack, cm-button-group or cm-action-menu right-aligned everything inside (field labels at the far edge).
// 2. data-type="controls" table columns: a small form per cell keeps its options on one line (actions columns are
//    1% wide and squeezed an option group to one option per line).
// 3. A long unbroken card heading or description breaks instead of widening the page.
import { describe, it, expect, beforeEach } from 'vitest';
import '../src/index.js';
import type { CmCard, CmDataTable } from '../src/index.js';

const settle = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

describe('align attribute does not leak text alignment (1.22)', () => {
  beforeEach(() => { document.body.innerHTML = ''; });

  for (const tag of ['cm-stack', 'cm-button-group', 'cm-action-menu']) {
    for (const align of ['end', 'center']) {
      it(`${tag} align="${align}" leaves its children's text alignment alone`, async () => {
        document.body.innerHTML = `<div style="text-align:start"><${tag} align="${align}"><span id="kid">Label</span></${tag}></div>`;
        await customElements.whenDefined(tag);
        await settle();
        const host = document.querySelector(tag)!;
        expect(getComputedStyle(host).textAlign).toBe('start');
        expect(getComputedStyle(document.getElementById('kid')!).textAlign).toBe('start');
      });
    }
  }

  it('still inherits the parent alignment (only the attribute hint is ignored)', async () => {
    document.body.innerHTML = '<div style="text-align:center"><cm-stack align="end"><span id="kid">x</span></cm-stack></div>';
    await settle();
    expect(getComputedStyle(document.getElementById('kid')!).textAlign).toBe('center');
  });

  it('an app rule still wins', async () => {
    document.body.innerHTML = '<style>.r{text-align:end}</style><cm-stack class="r" align="center"><span id="kid">x</span></cm-stack>';
    await settle();
    expect(getComputedStyle(document.getElementById('kid')!).textAlign).toBe('end');
  });
});

describe('cm-data-table data-type="controls" (1.22)', () => {
  beforeEach(() => { document.body.innerHTML = ''; });

  const mount = async (width: number) => {
    document.body.innerHTML = `<div style="width:${width}px"><cm-data-table caption="Items" mobile="cards"><table>
      <thead><tr><th>Item</th><th>Notes</th><th data-type="controls">Mark as</th></tr></thead>
      <tbody><tr><td>One</td><td>A long explanation that would happily take every pixel the table gives it, and then some more words.</td>
      <td><form><cm-option-group name="s" aria-label="Status"><option value="a">Paid</option><option value="b">Unpaid</option><option value="">Undecided</option></cm-option-group></form></td></tr></tbody>
    </table></cm-data-table></div>`;
    const t = document.querySelector('cm-data-table') as CmDataTable;
    await t.updateComplete;
    await customElements.whenDefined('cm-option-group');
    await settle();
    return t;
  };

  it('cells pick up the type from the heading and are start-aligned', async () => {
    await mount(1000);
    const td = document.querySelector('tbody td:last-child') as HTMLElement;
    expect(td.dataset.type).toBe('controls');
    expect(getComputedStyle(td).textAlign).toBe('start');
  });

  it('keeps an option group on one line on a wide table', async () => {
    await mount(1000);
    const og = document.querySelector('cm-option-group')!;
    const tops = [...og.shadowRoot!.querySelectorAll('button, label, [part~="option"]')]
      .map((b) => Math.round(b.getBoundingClientRect().top)).filter((t, _, a) => a.length > 0);
    expect(new Set(tops).size).toBe(1);
  });

  it('on a phone-width card the controls fit inside the card', async () => {
    const t = await mount(360);
    const td = document.querySelector('tbody td:last-child') as HTMLElement;
    expect(getComputedStyle(td).display).toBe('block');
    expect(td.getBoundingClientRect().right).toBeLessThanOrEqual(t.getBoundingClientRect().right + 1);
  });
});

describe('cm-card long text (1.22)', () => {
  it('a long unbroken description breaks instead of widening the card', async () => {
    document.body.innerHTML = `<div style="width:320px"><cm-card heading="Line" description="${'REF/ABCD0000000000000000000000/'.repeat(4)}">x</cm-card></div>`;
    const card = document.querySelector('cm-card') as CmCard;
    await card.updateComplete;
    expect(card.getBoundingClientRect().width).toBeLessThanOrEqual(320);
    const section = card.shadowRoot!.querySelector('section')!;
    expect(section.scrollWidth).toBeLessThanOrEqual(section.clientWidth + 1);
  });
});
