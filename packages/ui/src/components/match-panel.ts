import { html, css, nothing, type PropertyValues } from 'lit';
import { base, define, focusRing } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import { fromJson } from '../chart-shared.js';
import { formatMoney, moneyWords, mvClass, moneyStyles, toAmount, MONEY_STRINGS } from '../money.js';
import './icon.js';

const strings = defineStrings('matchPanel', {
  ...MONEY_STRINGS,
  /** Heading of the start column, the lines (rename with `lines-label`). */
  linesLabel: 'Bank statement',
  /** Heading of the end column, the candidates (rename with `candidates-label`). */
  candidatesLabel: 'Suggested matches in your books',
  /** Under the end column's heading, naming the selected line: {line} is its description. */
  forLine: 'For {line}',
  /** The match button. */
  match: 'Match',
  /** Its accessible name: {title} is the candidate's title. */
  matchLabel: 'Match {title}',
  /** The split button on the best candidate (`split`). */
  split: 'Split across several',
  /** How sure the suggestion is: {percent} is "96%". */
  sure: '{percent} sure',
  /** No lines in the start column. */
  empty: 'Nothing left to match',
  /** The selected line has no candidates. */
  none: 'No suggestions for this line',
  /** `loading`: candidates are on their way. */
  loading: 'Finding matches…',
});
declare module '../localize.js' { interface CmStrings { matchPanel: typeof strings } }

/** A line to match, such as a bank statement line. `amount` is positive for money in, negative for money out. */
export interface MatchLine { id: string; date?: string; description: string; amount: number }
/** A suggested match for the selected line: an invoice, a bill, a payout. `confidence` is 0 to 100. */
export interface MatchCandidate { id: string; title: string; detail?: string; amount?: number; confidence?: number }

const toLines = (v: unknown): MatchLine[] => (Array.isArray(v) ? v : [])
  .filter((l) => l && typeof l === 'object' && l.id !== undefined && l.id !== null)
  .map((l: Record<string, unknown>) => ({ id: String(l.id), date: l.date ? String(l.date) : undefined, description: String(l.description ?? ''), amount: toAmount(l.amount) ?? 0 }));
const toCandidates = (v: unknown): MatchCandidate[] => (Array.isArray(v) ? v : [])
  .filter((c) => c && typeof c === 'object' && c.id !== undefined && c.id !== null)
  .map((c: Record<string, unknown>) => {
    const conf = toAmount(c.confidence);
    return {
      id: String(c.id), title: String(c.title ?? ''), detail: c.detail ? String(c.detail) : undefined,
      amount: toAmount(c.amount) ?? undefined, confidence: conf === null ? undefined : Math.min(100, Math.max(0, Math.round(conf))),
    };
  });

/**
 * Bank reconciliation (since 1.32): the lines to match on the start side (bank statement lines), and the suggested
 * matches in your books for the selected line on the end side, each with how sure the suggestion is ("96% sure") and a
 * Match button; the best one's button is primary. `split` adds "Split across several" to the best match. Slots take a
 * summary for the top (lines left, difference, a progress bar) and the "Not here? Search or create" content.
 *
 * Selecting a line (click, Enter or Space, the arrow keys) fires `cm-line-select` so the app can load its candidates
 * into `candidates`. A server-rendered page can instead give every line's candidates up front in `candidates-by-line`,
 * an object keyed by line id.
 * Lines are a list box: one Tab stop, ↑/↓ (Home/End) move the selection. Narrower than 720px it is one column: the
 * lines, then the matches for the selected line.
 * @element cm-match-panel
 * @slot summary - Above the columns: what is left to match, the difference, a cm-progress-bar.
 * @slot more - Under the candidates: "Not here? Search invoices and bills or create a new entry".
 * @fires cm-line-select - A line was selected. `detail: { id }`: the line's id.
 * @fires cm-match - Match was pressed. `detail: { line, candidate }`: the line's id and the candidate's id.
 * @fires cm-split - "Split across several" was pressed. `detail: { line, candidate }` (the best candidate's id).
 * @csspart line - Each line in the start column.
 * @csspart candidate - Each suggested match.
 */
export class CmMatchPanel extends CmLocalizedElement {
  static properties = {
    lines: { converter: { fromAttribute: (v: string | null) => fromJson<unknown>(v, []) } },
    candidates: { converter: { fromAttribute: (v: string | null) => fromJson<unknown>(v, []) } },
    candidatesByLine: { attribute: 'candidates-by-line', converter: { fromAttribute: (v: string | null) => fromJson<unknown>(v, null) } },
    selected: { reflect: true },
    split: { type: Boolean, reflect: true },
    loading: { type: Boolean, reflect: true },
    currency: {},
    linesLabel: { attribute: 'lines-label', string: 'linesLabel' },
    candidatesLabel: { attribute: 'candidates-label', string: 'candidatesLabel' },
  };

  /** Lines to match: `[{ "id": "b1", "date": "15 Dec", "description": "IMPS from Harbour Logistics", "amount": 110900 }]` (negative = money out). */
  lines: MatchLine[] = [];
  /** Suggested matches for the selected line, loaded on `cm-line-select`: `[{ "id": "inv156", "title": "Invoice MRL/26-27/0156", "detail": "Harbour Logistics · 10 Dec", "amount": 110900, "confidence": 96 }]`. */
  candidates: MatchCandidate[] = [];
  /** Every line's suggested matches up front (a server-rendered page), keyed by line id: `{ "b1": [...], "b2": [...] }`. A line with an entry here shows it instead of `candidates`. */
  candidatesByLine: Record<string, MatchCandidate[]> | null = null;
  /** Id of the selected line. Default: the first line. */
  selected = '';
  /** Adds "Split across several" to the best match (fires `cm-split`). */
  split = false;
  /** Candidates are loading: the end column says so and is busy. */
  loading = false;
  /** ISO 4217 currency code (default `INR`). */
  currency = 'INR';
  /** Heading of the start column. Default: the built-in string `linesLabel` ("Bank statement"). */
  linesLabel!: string;
  /** Heading of the end column. Default: the built-in string `candidatesLabel` ("Suggested matches in your books"). */
  candidatesLabel!: string;

  #focusAfter = false;

  get #lineList() { return toLines(this.lines); }
  get #current(): MatchLine | undefined {
    const lines = this.#lineList;
    return lines.find((l) => l.id === String(this.selected)) ?? lines[0];
  }
  /** The candidates shown for the selected line, best first: its entry in `candidates-by-line`, else `candidates`. */
  get shownCandidates(): MatchCandidate[] {
    const by = this.candidatesByLine as unknown;
    const cur = this.#current;
    const keyed = by && typeof by === 'object' && !Array.isArray(by) && cur ? (by as Record<string, unknown>)[cur.id] : undefined;
    return toCandidates(Array.isArray(keyed) ? keyed : this.candidates).sort((a, b) => (b.confidence ?? -1) - (a.confidence ?? -1));
  }

  /** Selects the line with this id and fires `cm-line-select` (as a click does). */
  select(id: string) {
    const line = this.#lineList.find((l) => l.id === String(id));
    if (!line || line.id === this.#current?.id && this.selected) return;
    this.selected = line.id;
    this.dispatchEvent(new CustomEvent('cm-line-select', { detail: { id: line.id }, bubbles: true, composed: true }));
  }

  static styles = [
    base,
    moneyStyles,
    css`
      :host { display: block; container-type: inline-size; font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14); color: var(--cm-text-default); }
      .summary:not(.empty) { margin-block-end: var(--cm-space-16); }
      .cols { display: grid; grid-template-columns: minmax(0, 1fr) 48px minmax(0, 1fr); align-items: start; }
      .arrow { display: flex; justify-content: center; padding-block-start: var(--cm-space-32); color: var(--cm-icon-default); }
      h3 { margin: 0 0 var(--cm-space-8); font-size: var(--cm-font-size-13); line-height: 18px; font-weight: 600; color: var(--cm-text-tertiary); }
      .for { margin: calc(-1 * var(--cm-space-4)) 0 var(--cm-space-8); font-size: var(--cm-font-size-12); line-height: 16px; color: var(--cm-text-tertiary); overflow-wrap: anywhere; }
      [role='listbox'] { display: flex; flex-direction: column; gap: var(--cm-space-8); border-radius: var(--cm-radius-md); }
      .item, .cand {
        display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: 2px var(--cm-space-12); padding: var(--cm-space-12) var(--cm-space-16);
        background: var(--cm-bg-surface); border: var(--cm-border-1) solid var(--cm-border-subtle); border-radius: var(--cm-radius-md);
      }
      .item { cursor: pointer; }
      @media (hover: hover) { .item:hover { background: var(--cm-bg-hover); } }
      .item[aria-selected='true'] { border-color: var(--cm-border-strong); box-shadow: inset 0 0 0 1px var(--cm-border-strong); }
      .item:focus-visible { ${focusRing} }
      .desc, .title { min-inline-size: 0; overflow-wrap: anywhere; }
      .title { font-weight: 600; }
      .amt { font-weight: 600; font-variant-numeric: tabular-nums; text-align: end; white-space: nowrap; }
      .in { color: var(--cm-text-success); }
      .out { color: var(--cm-text-critical); }
      .meta { font-size: var(--cm-font-size-12); line-height: 16px; color: var(--cm-text-tertiary); min-inline-size: 0; overflow-wrap: anywhere; }
      ul { list-style: none; margin: 0; padding: 0; display: flex; flex-direction: column; gap: var(--cm-space-8); }
      .cand:not(.best) { border-style: dashed; }
      .conf { display: inline-flex; align-items: center; justify-self: end; gap: var(--cm-space-8); font-size: var(--cm-font-size-12); line-height: 16px; white-space: nowrap; }
      .bar { inline-size: 36px; block-size: 4px; border-radius: var(--cm-radius-xs); background: var(--cm-bg-inset); box-shadow: inset 0 0 0 1px var(--cm-border-subtle); overflow: hidden; }
      .bar > i { display: block; block-size: 100%; inline-size: var(--_w); background: var(--cm-icon-default); }
      .bar.hi > i { background: var(--cm-text-success); }
      .bar.mid > i { background: var(--cm-text-information); }
      .acts { grid-column: 1 / -1; display: flex; flex-wrap: wrap; gap: var(--cm-space-8); margin-block-start: var(--cm-space-8); }
      button {
        display: inline-flex; align-items: center; gap: var(--cm-space-8); min-block-size: var(--cm-control-height-sm); padding: 0 var(--cm-space-12);
        font: inherit; font-size: var(--cm-font-size-13); font-weight: 500; border-radius: var(--cm-radius-sm); cursor: pointer;
        border: var(--cm-border-1) solid var(--cm-border-input); background: var(--cm-bg-surface); color: var(--cm-text-default);
      }
      button.primary { background: var(--cm-action-primary); border-color: var(--cm-action-primary); color: var(--cm-action-primary-text); }
      button.plain { border-color: transparent; background: none; }
      @media (hover: hover) {
        button:hover { background: var(--cm-bg-hover); }
        button.primary:hover { background: var(--cm-action-primary-hover); border-color: var(--cm-action-primary-hover); }
      }
      button:focus-visible { ${focusRing} }
      @media (pointer: coarse) { button { min-block-size: var(--cm-control-height-touch); } }
      .note { padding: var(--cm-space-12) var(--cm-space-16); color: var(--cm-text-tertiary); font-size: var(--cm-font-size-13); border: var(--cm-border-1) dashed var(--cm-border-subtle); border-radius: var(--cm-radius-md); }
      .more:not(.empty) { margin-block-start: var(--cm-space-8); }
      .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; user-select: none; }
      @container (max-width: 719.98px) {
        .cols { grid-template-columns: minmax(0, 1fr); gap: var(--cm-space-16); }
        .arrow { display: none; }
      }
      @media (forced-colors: active) { .item[aria-selected='true'] { outline: 2px solid Highlight; } .bar > i { background: CanvasText; } }
    `,
  ];

  #filled = { summary: false, more: false };
  #onSlot(e: Event) {
    const slot = e.target as HTMLSlotElement;
    const name = slot.name as 'summary' | 'more';
    const filled = slot.assignedNodes({ flatten: true }).some((n) => n.nodeType === Node.ELEMENT_NODE || n.textContent!.trim());
    if (this.#filled[name] !== filled) { this.#filled[name] = filled; this.requestUpdate(); }
  }

  #onKey(e: KeyboardEvent, index: number) {
    const lines = this.#lineList;
    let next = -1;
    if (e.key === 'ArrowDown') next = Math.min(lines.length - 1, index + 1);
    else if (e.key === 'ArrowUp') next = Math.max(0, index - 1);
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = lines.length - 1;
    else if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.select(lines[index].id); return; }
    if (next < 0) return;
    e.preventDefault();
    if (lines[next].id === this.#current?.id) return;
    this.#focusAfter = true;
    this.select(lines[next].id);
  }

  protected updated(changed: PropertyValues) {
    if (changed.has('selected') && this.#focusAfter) {
      this.#focusAfter = false;
      this.renderRoot.querySelector<HTMLElement>('.item[aria-selected="true"]')?.focus();
    }
  }

  #money(v: number, sign: 'always' | 'never') {
    const m = formatMoney(v, { currency: this.currency ?? '', sign, locale: this.locale }, (n, o) => this.formatNumber(n, o), moneyWords((k, vars) => this.t(k, vars)));
    // A line's sign is drawn (+ in, − out) and read ("plus", "minus").
    return html`<span class=${mvClass(m)} aria-hidden="true">${m.visual}</span><span class="sr">${sign === 'never' ? m.full : m.spoken}</span>`;
  }

  #emit(type: 'cm-match' | 'cm-split', candidate: string) {
    const line = this.#current?.id;
    if (line === undefined) return;
    this.dispatchEvent(new CustomEvent(type, { detail: { line, candidate }, bubbles: true, composed: true }));
  }

  render() {
    const lines = this.#lineList;
    const cur = this.#current;
    const cands = cur ? this.shownCandidates : [];
    return html`
      <div class="summary ${this.#filled.summary ? '' : 'empty'}"><slot name="summary" @slotchange=${this.#onSlot}></slot></div>
      <div class="cols">
        <div class="col">
          <h3 id="lh">${this.linesLabel}</h3>
          ${lines.length ? html`<div role="listbox" aria-labelledby="lh">
            ${lines.map((l, i) => {
              const on = l.id === cur?.id;
              return html`<div class="item" part="line" role="option" id="l-${i}" aria-selected=${on ? 'true' : 'false'} tabindex=${on ? '0' : '-1'}
                  @click=${() => this.select(l.id)} @keydown=${(e: KeyboardEvent) => this.#onKey(e, i)}>
                <span class="desc">${l.description}</span>
                <span class="amt ${l.amount < 0 ? 'out' : 'in'}">${this.#money(l.amount, 'always')}</span>
                ${l.date ? html`<span class="meta">${l.date}</span>` : nothing}
              </div>`;
            })}
          </div>` : html`<p class="note">${this.t('empty')}</p>`}
        </div>
        <div class="arrow" aria-hidden="true"><cm-icon name="arrow-right" size="20"></cm-icon></div>
        <section class="col" aria-labelledby="rh" aria-busy=${this.loading ? 'true' : 'false'}>
          <h3 id="rh">${this.candidatesLabel}</h3>
          ${cur ? html`<p class="for">${this.t('forLine', { line: cur.description })}</p>` : nothing}
          ${this.loading ? html`<p class="note">${this.t('loading')}</p>`
            : cur && !cands.length ? html`<p class="note">${this.t('none')}</p>`
            : cands.length ? html`<ul>${cands.map((c, i) => {
              const best = i === 0;
              const conf = c.confidence;
              return html`<li class="cand ${best ? 'best' : ''}" part="candidate">
                <span class="title">${c.title}</span>
                ${c.amount !== undefined ? html`<span class="amt">${this.#money(Math.abs(c.amount), 'never')}</span>` : html`<span></span>`}
                <span class="meta">${c.detail ?? ''}</span>
                ${conf !== undefined ? html`<span class="conf"><span class="bar ${conf >= 80 ? 'hi' : conf >= 50 ? 'mid' : ''}" aria-hidden="true"><i style="--_w:${conf}%"></i></span>${this.t('sure', { percent: this.formatNumber(conf / 100, { style: 'percent' }) })}</span>` : nothing}
                <div class="acts">
                  <button type="button" class=${best ? 'primary' : ''} aria-label=${this.t('matchLabel', { title: c.title })} @click=${() => this.#emit('cm-match', c.id)}><cm-icon name="check" size="16"></cm-icon>${this.t('match')}</button>
                  ${best && this.split ? html`<button type="button" class="plain" @click=${() => this.#emit('cm-split', c.id)}>${this.t('split')}</button>` : nothing}
                </div>
              </li>`;
            })}</ul>` : nothing}
          <div class="more ${this.#filled.more ? '' : 'empty'}"><slot name="more" @slotchange=${this.#onSlot}></slot></div>
        </section>
      </div>`;
  }
}
define('cm-match-panel', CmMatchPanel);

declare global { interface HTMLElementTagNameMap { 'cm-match-panel': CmMatchPanel } }
