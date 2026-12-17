// 1.32 finance: cm-match-panel (bank reconciliation).
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { userEvent } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import { resetStrings, setStrings } from '../src/index.js';
import type { CmMatchPanel } from '../src/index.js';

const LEFT = JSON.stringify([
  { id: 'b1', date: '15 Dec', description: 'IMPS from Harbour Logistics', amount: 110900 },
  { id: 'b2', date: '09 Dec', description: 'Payment gateway settlement', amount: 402300 },
  { id: 'b3', date: '30 Nov', description: 'Bank charges', amount: -590 },
]);
const RIGHT = JSON.stringify({
  b1: [
    { id: 'inv150', title: 'Invoice MRL/26-27/0150', detail: 'Harbour Logistics · 2 Nov', amount: 94400, confidence: 31 },
    { id: 'inv156', title: 'Invoice MRL/26-27/0156', detail: 'Harbour Logistics · 10 Dec', amount: 110900, confidence: 96 },
  ],
  b2: [{ id: 'po81', title: 'Payout #pout_Q81', detail: '51 payments, fees ₹2,412', amount: 402300, confidence: 99 }],
});
const esc = (s: string) => s.replace(/'/g, '&#39;');
async function mount(attrs = '', inner = '', lang = 'en-IN', width = 1000) {
  document.body.innerHTML = `<div lang="${lang}" style="width:${width}px"><button id="before">before</button><cm-match-panel lines='${esc(LEFT)}' candidates-by-line='${esc(RIGHT)}' ${attrs}>${inner}</cm-match-panel></div>`;
  const el = document.querySelector('cm-match-panel') as CmMatchPanel;
  await el.updateComplete;
  return el;
}
const sr = (el: CmMatchPanel) => el.shadowRoot!;
const options = (el: CmMatchPanel) => [...sr(el).querySelectorAll('[role="option"]')] as HTMLElement[];
const cands = (el: CmMatchPanel) => [...sr(el).querySelectorAll('.cand')] as HTMLElement[];
const active = (el: CmMatchPanel) => sr(el).activeElement as HTMLElement | null;

beforeEach(() => { document.body.innerHTML = ''; resetStrings(); });
afterEach(() => resetStrings());

describe('cm-match-panel', () => {
  it('a list box of lines, the first selected, with signed amounts read in words', async () => {
    const el = await mount();
    const lb = sr(el).querySelector('[role="listbox"]')!;
    expect(sr(el).getElementById(lb.getAttribute('aria-labelledby')!)!.textContent).toBe('Bank statement');
    expect(options(el).map((o) => o.getAttribute('aria-selected'))).toEqual(['true', 'false', 'false']);
    expect(options(el).map((o) => o.tabIndex)).toEqual([0, -1, -1]);
    expect(options(el)[0].querySelector('.amt [aria-hidden]')!.textContent).toBe('+₹1,10,900.00');
    expect(options(el)[0].querySelector('.amt .sr')!.textContent).toBe('plus ₹1,10,900.00');
    expect(options(el)[2].querySelector('.amt [aria-hidden]')!.textContent).toBe('−₹590.00');
    expect(options(el)[2].querySelector('.amt .sr')!.textContent).toBe('minus ₹590.00');
  });

  it('candidates for the selected line, best first: its Match is primary, with how sure in a bar and words', async () => {
    const el = await mount('split');
    expect(cands(el).map((c) => c.querySelector('.title')!.textContent)).toEqual(['Invoice MRL/26-27/0156', 'Invoice MRL/26-27/0150']);
    expect(cands(el)[0].querySelector('.conf')!.textContent!.trim()).toBe('96% sure');
    expect((cands(el)[0].querySelector('.bar i') as HTMLElement).style.getPropertyValue('--_w')).toBe('96%');
    const [match, split] = [...cands(el)[0].querySelectorAll('button')];
    expect(match.className).toBe('primary');
    expect(match.getAttribute('aria-label')).toBe('Match Invoice MRL/26-27/0156');
    expect(split.textContent).toBe('Split across several');
    expect(cands(el)[1].querySelector('button')!.className).toBe('');
    expect(cands(el)[1].querySelectorAll('button')).toHaveLength(1);
    expect(sr(el).querySelector('.for')!.textContent).toBe('For IMPS from Harbour Logistics');
  });

  it('Match fires cm-match { line, candidate }; Split fires cm-split', async () => {
    const el = await mount('split');
    const got: [string, unknown][] = [];
    el.addEventListener('cm-match', (e) => got.push(['match', (e as CustomEvent).detail]));
    el.addEventListener('cm-split', (e) => got.push(['split', (e as CustomEvent).detail]));
    (cands(el)[1].querySelector('button') as HTMLButtonElement).click();
    (cands(el)[0].querySelectorAll('button')[1] as HTMLButtonElement).click();
    expect(got).toEqual([['match', { line: 'b1', candidate: 'inv150' }], ['split', { line: 'b1', candidate: 'inv156' }]]);
  });

  it('roving focus: one Tab stop; arrows, Home and End move the selection and fire cm-line-select', async () => {
    const el = await mount();
    const selected: string[] = [];
    el.addEventListener('cm-line-select', (e) => selected.push((e as CustomEvent).detail.id));
    (document.getElementById('before') as HTMLButtonElement).focus();
    await userEvent.tab();
    expect(active(el)).toBe(options(el)[0]);
    await userEvent.keyboard('{ArrowDown}');
    await el.updateComplete;
    expect(active(el)).toBe(options(el)[1]);
    expect(options(el)[1].getAttribute('aria-selected')).toBe('true');
    expect(options(el).map((o) => o.tabIndex)).toEqual([-1, 0, -1]);
    expect(cands(el).map((c) => c.querySelector('.title')!.textContent)).toEqual(['Payout #pout_Q81']);
    await userEvent.keyboard('{End}');
    await el.updateComplete;
    expect(active(el)).toBe(options(el)[2]);
    expect(sr(el).querySelector('.note')!.textContent).toBe('No suggestions for this line');
    await userEvent.keyboard('{ArrowDown}'); // already last: nothing
    await userEvent.keyboard('{Home}');
    await el.updateComplete;
    expect(active(el)).toBe(options(el)[0]);
    expect(selected).toEqual(['b2', 'b3', 'b1']);
    // Tab leaves the list for the first Match button
    await userEvent.tab();
    expect(active(el)).toBe(cands(el)[0].querySelector('button'));
  });

  it('its events have their own names: a cm-select from a select in the more slot is not a line selection', async () => {
    const el = await mount('', '<cm-select slot="more" label="Search in" options=\'[{"label":"Invoices","value":"inv"},{"label":"Bills","value":"bill"}]\'></cm-select>');
    const seen: string[] = [];
    for (const type of ['cm-select', 'cm-line-select']) el.addEventListener(type, (e) => seen.push(`${type}:${(e.target as Element).localName}`));
    options(el)[1].click();
    el.querySelector('cm-select')!.dispatchEvent(new CustomEvent('cm-select', { detail: { value: 'bill' }, bubbles: true, composed: true }));
    expect(seen).toEqual(['cm-line-select:cm-match-panel', 'cm-select:cm-select']);
    // candidates-by-line answers for the lines it has; candidates for the rest.
    el.candidates = [{ id: 'z', title: 'Loaded' }]; await el.updateComplete;
    expect(el.shownCandidates.map((c) => c.id)).toEqual(['po81']);
    el.select('b3'); await el.updateComplete;
    expect(el.shownCandidates.map((c) => c.id)).toEqual(['z']);
  });

  it('click, Enter and Space select a line', async () => {
    const el = await mount();
    const selected: string[] = [];
    el.addEventListener('cm-line-select', (e) => selected.push((e as CustomEvent).detail.id));
    options(el)[2].click();
    await el.updateComplete;
    expect(el.selected).toBe('b3');
    options(el)[1].focus();
    await userEvent.keyboard('{Enter}');
    await el.updateComplete;
    options(el)[0].focus();
    await userEvent.keyboard(' ');
    await el.updateComplete;
    expect(selected).toEqual(['b3', 'b2', 'b1']);
  });

  it('candidates loaded by the app on cm-line-select show for a line without a keyed entry; loading shows a busy note', async () => {
    const el = await mount();
    el.addEventListener('cm-line-select', () => { el.loading = true; setTimeout(() => { el.candidates = [{ id: 'x', title: 'Bill MC-7731', amount: -590, confidence: 88 }]; el.loading = false; }, 20); });
    options(el)[2].click();
    await el.updateComplete;
    expect(sr(el).querySelector('section')!.getAttribute('aria-busy')).toBe('true');
    expect(sr(el).querySelector('.note')!.textContent).toBe('Finding matches…');
    await new Promise((r) => setTimeout(r, 50));
    await el.updateComplete;
    expect(cands(el)[0].querySelector('.amt [aria-hidden]')!.textContent).toBe('₹590.00');
  });

  it('summary and more slots', async () => {
    const el = await mount('', '<div slot="summary">14 lines to match</div><p slot="more">Not here? <a href="#s">Search invoices and bills</a></p>');
    const slots = [...sr(el).querySelectorAll('slot')].map((s) => [s.name, s.assignedElements().length]);
    expect(slots).toEqual([['summary', 1], ['more', 1]]);
  });

  it('a 50–79% confidence bar is drawn like the others (4px), and still shows on a phone', async () => {
    for (const width of [1000, 360]) {
      const el = await mount('', '', 'en-IN', width);
      el.candidatesByLine = null; el.candidates = [{ id: 'x', title: 'Bill MC-7731', amount: 590, confidence: 60 }]; await el.updateComplete;
      const bar = cands(el)[0].querySelector('.bar') as HTMLElement;
      expect(getComputedStyle(bar).display, `${width}px`).not.toBe('none');
      expect(bar.getBoundingClientRect().height, `${width}px`).toBe(4);
    }
  });

  it('phone: one column, the lines then the candidates; nothing scrolls sideways at 360px', async () => {
    const el = await mount('', '', 'en-IN', 360);
    const list = sr(el).querySelector('[role="listbox"]')!.getBoundingClientRect();
    const right = sr(el).querySelector('section')!.getBoundingClientRect();
    expect(right.top).toBeGreaterThanOrEqual(list.bottom);
    expect(getComputedStyle(sr(el).querySelector('.arrow')!).display).toBe('none');
    expect(el.scrollWidth).toBeLessThanOrEqual(360);
  });

  it('localised text and an empty list', async () => {
    setStrings({ matchPanel: { sure: '{percent} sicher', match: 'Zuordnen', linesLabel: 'Kontoauszug', empty: 'Alles zugeordnet' } });
    const el = await mount('', '', 'de-DE');
    expect(sr(el).querySelector('#lh')!.textContent).toBe('Kontoauszug');
    expect(cands(el)[0].querySelector('.conf')!.textContent!.replace(/\s/g, ' ').trim()).toBe('96 % sicher');
    expect(cands(el)[0].querySelector('button')!.textContent!.trim()).toBe('Zuordnen');
    el.lines = []; await el.updateComplete;
    expect(sr(el).querySelector('.note')!.textContent).toBe('Alles zugeordnet');
  });
});
