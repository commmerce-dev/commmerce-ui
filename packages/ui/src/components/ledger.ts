import { html, css, nothing, type PropertyValues, type TemplateResult } from 'lit';
import { base, define, focusRing, safeHref } from '../base.js';
import { CmLocalizedElement, defineStrings, formatDate } from '../localize.js';
import { fromJson } from '../chart-shared.js';
import { formatMoney, moneyWords, mvClass, moneyStyles, toAmount, MONEY_STRINGS, type Money } from '../money.js';

const strings = defineStrings('ledger', {
  ...MONEY_STRINGS,
  /** Column heading. */
  date: 'Date',
  /** Column heading of the description column. */
  details: 'Details',
  /** Column heading for money paid out (rename with `out-label`, e.g. "Debit"). */
  out: 'Money out',
  /** Column heading for money received (rename with `in-label`, e.g. "Credit"). */
  in: 'Money in',
  /** Column heading of the running balance. */
  balance: 'Balance',
  /** Column heading of the match column (rename with `status-label`). */
  status: 'Status',
  /** The first, emphasised row. */
  opening: 'Opening balance',
  /** The last, emphasised row. */
  closing: 'Closing balance',
  /** Status text of a matched line. */
  matched: 'Matched',
  /** Status of a line without a match, read before the action button. */
  unmatched: 'Not matched',
  /** The action on a line without a match (rename with `action-label`). */
  findMatch: 'Find match',
  /** Shown when there are no lines. */
  empty: 'No transactions in this period',
});
declare module '../localize.js' { interface CmStrings { ledger: typeof strings } }

/** One line of the register. Amounts are numbers; `date` is ISO (`2026-11-03`) or text shown as given. */
export interface LedgerRow {
  /** The app's own id for the line (a transaction id), kept as given and sent back in `cm-row-action`. */
  id?: string | number;
  date?: string;
  description: string;
  /** A second, quieter line: an invoice number, "TDS 10% held". */
  detail?: string;
  out?: number | null;
  in?: number | null;
  /** The balance after this line; computed from `opening` when left out. */
  balance?: number | null;
  /** `matched`, `unmatched` (shows the action) or any other short status text. */
  status?: string;
  /** Links the description, e.g. to the transaction or the bill. */
  href?: string;
  /** Links the "Find match" action instead of firing `cm-row-action` (for pages without script). */
  actionHref?: string;
}
/** The opening or closing edge of the register. */
export interface LedgerEdge { date?: string; balance?: number | null; label?: string }

const toRows = (v: unknown): LedgerRow[] => (Array.isArray(v) ? v : [])
  .filter((r) => r && typeof r === 'object')
  .map((r: Record<string, unknown>) => ({
    id: typeof r.id === 'string' || typeof r.id === 'number' ? r.id : undefined,
    date: r.date == null ? undefined : String(r.date),
    description: String(r.description ?? ''),
    detail: r.detail == null || r.detail === '' ? undefined : String(r.detail),
    out: toAmount(r.out), in: toAmount(r.in), balance: toAmount(r.balance),
    status: r.status == null || r.status === '' ? undefined : String(r.status),
    href: typeof r.href === 'string' && r.href ? r.href : undefined,
    actionHref: typeof r.actionHref === 'string' && r.actionHref ? r.actionHref : undefined,
  }));
const toEdge = (v: unknown): LedgerEdge | null => (v && typeof v === 'object'
  ? { date: (v as LedgerEdge).date == null ? undefined : String((v as LedgerEdge).date), balance: toAmount((v as LedgerEdge).balance), label: (v as LedgerEdge).label ? String((v as LedgerEdge).label) : undefined }
  : null);

/** An ISO date (2026-11-03, or the date part of a timestamp) as a local date, or null. */
const isoDate = (s?: string) => {
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(s ?? '');
  return m ? new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3])) : null;
};
const round = (n: number) => Math.round(n * 1e4) / 1e4;

type Entry =
  | { kind: 'edge'; which: 'opening' | 'closing'; edge: LedgerEdge; balance: number | null; when: Date | null }
  | { kind: 'row'; row: LedgerRow; index: number; balance: number | null; when: Date | null };

/**
 * An account register or party statement (since 1.32): dated lines with money out, money in and the running balance,
 * between an emphasised opening and closing balance, with a heading row whenever the month changes. The balance is
 * computed from `opening` for lines that don't carry one. An optional status column shows whether each line is matched
 * to a document, with a "Find match" action on the rest. A real table, with column and row headings for screen
 * readers; the heading row sticks while the page scrolls. In a space 640px wide or less each line becomes two lines:
 * date and details, then the amounts, so nothing scrolls sideways.
 *
 * Give the lines as JSON in `rows`, or in a child `<script type="application/json">` (Django's `json_script`), which can
 * also hold `opening` and `closing`: `{ "opening": {…}, "rows": […], "closing": {…} }`.
 * @element cm-ledger
 * @fires cm-row-action - "Find match" was pressed on a line. `detail: { action: 'match', row, id, index }`: `id` is the line's
 *   own `id` (undefined without one), `index` its place in `rows`. The same event and keys as cm-data-table's row actions.
 * @csspart table - The `<table>`.
 * @cssprop --cm-ledger-sticky-top - How far from the top the heading row sticks, e.g. under a sticky app header (default 0px).
 */
export class CmLedger extends CmLocalizedElement {
  static properties = {
    rows: { converter: { fromAttribute: (v: string | null) => toRows(fromJson(v, [])) } },
    opening: { converter: { fromAttribute: (v: string | null) => toEdge(fromJson(v, null)) } },
    closing: { converter: { fromAttribute: (v: string | null) => toEdge(fromJson(v, null)) } },
    label: {},
    currency: {},
    decimals: { type: Number },
    groupBy: { attribute: 'group-by' },
    increases: {},
    normalBalance: { attribute: 'normal-balance' },
    balanceSign: { attribute: 'balance-sign' },
    amountTone: { attribute: 'amount-tone', reflect: true },
    outLabel: { attribute: 'out-label', string: 'out' },
    inLabel: { attribute: 'in-label', string: 'in' },
    statusLabel: { attribute: 'status-label', string: 'status' },
    actionLabel: { attribute: 'action-label', string: 'findMatch' },
    _fromScript: { state: true },
  };

  /** The lines, oldest first: `[{ "date": "2026-11-03", "description": "NEFT from Bluepeak Foods LLP", "in": 236000 }]`. In HTML, JSON in the attribute or a child `<script type="application/json">`. */
  rows: LedgerRow[] = [];
  /** The opening balance, drawn as the first, emphasised row: `{ "date": "2026-11-01", "balance": 1648210 }`. Lines without `balance` count on from it. */
  opening: LedgerEdge | null = null;
  /** The closing balance, drawn as the last row: `{ "date": "2026-11-30" }`; without `balance` it is the running balance after the last line. */
  closing: LedgerEdge | null = null;
  /** What the register is, e.g. "ICICI Current, 1 Nov to 15 Dec 2026". Names the table for screen readers. */
  label = '';
  /** ISO 4217 currency code (default `INR`). */
  currency = 'INR';
  /** Digits after the decimal point (default: the currency's own, 2 for INR). */
  decimals?: number;
  /** `month` (default) puts a heading row before each month; `none` lists the lines without breaks (dates then show the year). */
  groupBy: 'month' | 'none' = 'month';
  /** Which column raises the balance: `in` (default; a bank account) or `out` (a card, a loan, or a customer's statement where invoices raise what is owed). */
  increases: 'in' | 'out' = 'in';
  /**
   * Which side a positive balance is on, with `balance-sign="drcr"`: `debit` (default; a bank account, cash, a
   * customer who owes you) reads it Dr, `credit` (a card, a loan, a vendor you owe) reads it Cr. Separate from
   * `increases`, which only says which column raises the balance: a card is `increases="out" normal-balance="credit"`.
   */
  normalBalance: 'debit' | 'credit' = 'debit';
  /** How balances read: `auto` (default; a minus below zero) or `drcr` ("₹1,200.00 Dr" / "Cr", for party statements; the side follows `normal-balance`). */
  balanceSign: 'auto' | 'drcr' = 'auto';
  /**
   * Colour of the money-out and money-in amounts (since 1.32.1): `auto` (default) draws money out in the critical
   * colour and money in in the success colour, which suits a bank account or a card. `none` draws both in the text
   * colour, for a party statement where neither column is money lost or gained (a customer's invoices and receipts, a
   * vendor's bills and payments). With `balance-sign="auto"` a balance below zero keeps the critical colour either
   * way; Dr / Cr balances (`balance-sign="drcr"`) say their side in text and use the text colour.
   */
  amountTone: 'auto' | 'none' = 'auto';
  /** Heading of the money-out column, e.g. "Debit" or "Withdrawals". Default: the built-in string `out` ("Money out"). */
  outLabel!: string;
  /** Heading of the money-in column, e.g. "Credit" or "Deposits". Default: the built-in string `in` ("Money in"). */
  inLabel!: string;
  /** Heading of the status column, which shows when any line has a `status`, e.g. "Match". Default: the built-in string `status` ("Status"). */
  statusLabel!: string;
  /** Text of the action on unmatched lines. Default: the built-in string `findMatch` ("Find match"). */
  actionLabel!: string;

  private _fromScript: { rows: LedgerRow[]; opening: LedgerEdge | null; closing: LedgerEdge | null } | null = null;
  private _mo?: MutationObserver;

  static styles = [
    base,
    moneyStyles,
    css`
      :host { display: block; min-inline-size: 0; container-type: inline-size; font-size: var(--cm-font-size-13); line-height: 18px; }
      table { inline-size: 100%; border-collapse: separate; border-spacing: 0; font-variant-numeric: tabular-nums; color: var(--cm-text-default); }
      caption { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; }
      th, td { padding: var(--cm-space-8) var(--cm-space-12); text-align: start; vertical-align: top; border-block-end: var(--cm-border-1) solid var(--cm-border-subtle); }
      thead th {
        position: sticky; top: var(--cm-ledger-sticky-top, 0px); z-index: 1; block-size: 40px; vertical-align: middle;
        font-size: var(--cm-font-size-12); line-height: 16px; font-weight: 600; color: var(--cm-text-tertiary); white-space: nowrap;
        background: var(--cm-bg-surface); border-block-end-color: var(--cm-border-input);
      }
      .num { text-align: end; white-space: nowrap; }
      .date { inline-size: 88px; white-space: nowrap; color: var(--cm-text-tertiary); }
      tbody th { font-weight: 400; }
      .desc a { color: inherit; text-decoration: none; border-radius: var(--cm-radius-xs); }
      @media (hover: hover) { .desc a:hover { text-decoration: underline; text-underline-offset: 2px; } }
      .desc a:focus-visible, .act:focus-visible { ${focusRing} }
      .detail { display: block; font-size: var(--cm-font-size-12); line-height: 16px; color: var(--cm-text-tertiary); }
      .out { color: var(--cm-text-critical); }
      .in { color: var(--cm-text-success); }
      .bal { font-weight: 600; }
      .neg { color: var(--cm-text-critical); }
      tr.edge > * { background: var(--cm-bg-inset); font-weight: 600; }
      tr.edge .date { color: var(--cm-text-default); }
      tr.month > th { padding-block: var(--cm-space-16) var(--cm-space-8); font-size: var(--cm-font-size-12); line-height: 16px; font-weight: 600; color: var(--cm-text-tertiary); }
      @media (hover: hover) { tr.line:hover > * { background: var(--cm-bg-hover); } }
      .status { inline-size: 128px; white-space: nowrap; }
      .dot { display: inline-block; inline-size: 8px; block-size: 8px; border-radius: 50%; margin-inline-end: var(--cm-space-8); background: var(--cm-icon-default); vertical-align: 1px; }
      .dot.matched { background: var(--cm-icon-success); }
      .dot.unmatched { background: var(--cm-fin-tax); }
      .act {
        padding: 0; border: 0; background: none; font: inherit; color: var(--cm-text-default); cursor: pointer; min-block-size: 24px;
        text-decoration: underline; text-underline-offset: 2px; border-radius: var(--cm-radius-xs);
      }
      .empty { color: var(--cm-text-tertiary); text-align: center; padding-block: var(--cm-space-24); }
      .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; }
      .lab { display: none; }
      /* Phones and narrow cards: each line is a small grid, date and details on the first line, the amounts under them.
         The table keeps its roles (set in the markup), so screen readers still get rows, cells and headings. */
      @container (max-width: 640px) {
        table, thead, tbody, tr, th, td { display: block; }
        thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); }
        tr { display: grid; grid-template-columns: max-content minmax(0, 1fr); grid-template-areas: 'd t' '. o' '. i' '. b' '. s'; column-gap: var(--cm-space-12); row-gap: 0; padding: var(--cm-space-8) var(--cm-space-12); border-block-end: var(--cm-border-1) solid var(--cm-border-subtle); }
        th, td { padding: 0; border: 0; }
        .date { grid-area: d; inline-size: auto; }
        .desc { grid-area: t; }
        /* Money out and in have a row each (a journal line has both); the 2px above each cell is a margin, not a row gap,
           so an empty cell's row takes no space. */
        .c-out { grid-area: o; text-align: start; }
        .c-in { grid-area: i; text-align: start; }
        .c-out, .c-in, .c-bal { margin-block-start: 2px; }
        .c-out:empty, .c-in:empty, .status:empty { display: none; }
        .c-bal { grid-area: b; text-align: start; }
        .status { grid-area: s; inline-size: auto; margin-block-start: 2px; padding-block-start: var(--cm-space-4); }
        .lab { display: inline; font-size: var(--cm-font-size-12); color: var(--cm-text-tertiary); font-weight: 400; margin-inline-end: var(--cm-space-4); }
        tr.edge { background: var(--cm-bg-inset); }
        tr.edge > * { background: none; }
        tr.month { display: block; padding: var(--cm-space-16) var(--cm-space-12) var(--cm-space-4); }
        tr.empty-row { display: block; }
      }
      @media (forced-colors: active) { .dot { forced-color-adjust: none; border: 1px solid CanvasText; } }
      @media print {
        thead th { position: static; }
        th, td { border-color: CanvasText; }
        tr.edge > *, tr.line > * { background: none; }
        .out, .in, .neg { color: inherit; }
        .act { text-decoration: none; }
      }
    `,
  ];

  connectedCallback() {
    super.connectedCallback();
    this._readScript();
    this._mo ??= new MutationObserver(() => this._readScript());
    this._mo.observe(this, { childList: true, subtree: true, characterData: true });
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._mo?.disconnect();
  }

  /** Lines from a child `<script type="application/json">`: an array of lines, or `{ opening, rows, closing }`. */
  private _readScript() {
    const s = this.querySelector(':scope > script[type="application/json"]');
    if (!s) { this._fromScript = null; return; }
    const data = fromJson<unknown>(s.textContent, null);
    if (Array.isArray(data)) this._fromScript = { rows: toRows(data), opening: null, closing: null };
    else if (data && typeof data === 'object') {
      const d = data as { rows?: unknown; opening?: unknown; closing?: unknown };
      this._fromScript = { rows: toRows(d.rows), opening: toEdge(d.opening), closing: toEdge(d.closing) };
    } else this._fromScript = null;
  }

  protected willUpdate(changed: PropertyValues) {
    if (changed.has('rows') && !Array.isArray(this.rows)) this.rows = [];
  }

  /** The lines, edges and balances as drawn: the property wins over the script child. */
  private _entries(): { entries: Entry[]; hasStatus: boolean } {
    const fromProp = toRows(this.rows);
    const rows = fromProp.length ? fromProp : this._fromScript?.rows ?? [];
    const opening = toEdge(this.opening) ?? this._fromScript?.opening ?? null;
    const closing = toEdge(this.closing) ?? this._fromScript?.closing ?? null;
    const sign = this.increases === 'out' ? -1 : 1;
    const entries: Entry[] = [];
    let run: number | null = opening?.balance ?? null;
    if (opening) entries.push({ kind: 'edge', which: 'opening', edge: opening, balance: run, when: isoDate(opening.date) });
    rows.forEach((row, index) => {
      if (row.balance != null) run = row.balance;
      else if (run !== null) run = round(run + sign * ((row.in ?? 0) - (row.out ?? 0)));
      entries.push({ kind: 'row', row, index, balance: row.balance ?? run, when: isoDate(row.date) });
    });
    if (closing) entries.push({ kind: 'edge', which: 'closing', edge: closing, balance: closing.balance ?? run, when: isoDate(closing.date) });
    return { entries, hasStatus: rows.some((r) => r.status) };
  }

  private _money(v: number, sign: 'auto' | 'drcr') {
    return formatMoney(v, { currency: this.currency ?? '', decimals: this.decimals ?? null, sign, locale: this.locale }, (n, o) => this.formatNumber(n, o), moneyWords((k, vars) => this.t(k, vars)));
  }

  /** An amount: the drawn text, and the spoken one when they differ (a minus, Dr / Cr). */
  private _amount(m: Money): TemplateResult {
    return m.spoken === m.visual ? html`<span class=${mvClass(m)}>${m.visual}</span>` : html`<span class=${mvClass(m)} aria-hidden="true">${m.visual}</span><span class="sr">${m.spoken}</span>`;
  }

  private _date(d: Date | null, raw?: string) {
    if (!d) return raw ?? '';
    const opts: Intl.DateTimeFormatOptions = this.groupBy === 'none' ? { day: '2-digit', month: 'short', year: 'numeric' } : { day: '2-digit', month: 'short' };
    return html`<time datetime=${raw!.slice(0, 10)}>${formatDate(d, opts, this.locale)}</time>`;
  }

  private _action(row: LedgerRow, index: number) {
    const href = safeHref(row.actionHref);
    if (href) return html`<a class="act" href=${href}>${this.actionLabel}</a>`;
    return html`<button class="act" type="button" @click=${() => this.dispatchEvent(new CustomEvent('cm-row-action', { detail: { action: 'match', row, id: row.id, index }, bubbles: true, composed: true }))}>${this.actionLabel}</button>`;
  }

  private _status(row: LedgerRow, index: number) {
    const s = row.status;
    if (!s) return nothing;
    if (s === 'matched') return html`<span class="dot matched" aria-hidden="true"></span>${this.t('matched')}`;
    if (s === 'unmatched') return html`<span class="dot unmatched" aria-hidden="true"></span><span class="sr">${this.t('unmatched')}, </span>${this._action(row, index)}`;
    return html`<span class="dot" aria-hidden="true"></span>${s}`;
  }

  private _balance(v: number | null) {
    if (v === null) return nothing;
    const drcr = this.balanceSign === 'drcr';
    // formatMoney writes a positive amount Dr: on a credit-normal account a positive balance is a credit, so flip it.
    const m = this._money(drcr && this.normalBalance === 'credit' ? -v : v, drcr ? 'drcr' : 'auto');
    return html`<span class="lab" aria-hidden="true">${this.t('balance')}</span><span class=${m.negative && !m.side ? 'neg' : ''}>${this._amount(m)}</span>`;
  }

  private _line(e: Entry, hasStatus: boolean) {
    if (e.kind === 'edge') {
      const label = e.edge.label || this.t(e.which);
      return html`<tr class="edge ${e.which}" role="row">
        <td class="date" role="cell">${this._date(e.when, e.edge.date)}</td>
        <th class="desc" scope="row" role="rowheader">${label}</th>
        <td class="num c-out" role="cell"></td><td class="num c-in" role="cell"></td>
        <td class="num c-bal bal" role="cell">${this._balance(e.balance)}</td>
        ${hasStatus ? html`<td class="status" role="cell"></td>` : nothing}
      </tr>`;
    }
    const { row, index } = e;
    const href = safeHref(row.href);
    // The column says which way money moved, so a plain amount has no sign; a negative one (a reversal) keeps its
    // minus, as the running balance counts it.
    const out = row.out ? this._money(row.out, 'auto') : null;
    const inn = row.in ? this._money(row.in, 'auto') : null;
    return html`<tr class="line" role="row">
      <td class="date" role="cell">${this._date(e.when, row.date)}</td>
      <th class="desc" scope="row" role="rowheader">${href ? html`<a href=${href}>${row.description}</a>` : row.description}${row.detail ? html`<span class="detail">${row.detail}</span>` : nothing}</th>
      <td class="num c-out ${out && this.amountTone !== 'none' ? 'out' : ''}" role="cell">${out ? html`<span class="lab" aria-hidden="true">${this.outLabel}</span>${this._amount(out)}` : nothing}</td>
      <td class="num c-in ${inn && this.amountTone !== 'none' ? 'in' : ''}" role="cell">${inn ? html`<span class="lab" aria-hidden="true">${this.inLabel}</span>${this._amount(inn)}` : nothing}</td>
      <td class="num c-bal bal" role="cell">${this._balance(e.balance)}</td>
      ${hasStatus ? html`<td class="status" role="cell">${this._status(row, index)}</td>` : nothing}
    </tr>`;
  }

  render() {
    const { entries, hasStatus } = this._entries();
    const cols = hasStatus ? 6 : 5;
    // One tbody per month, headed by a row that names it; with group-by="none", one tbody.
    const groups: { title: string; items: Entry[] }[] = [];
    let key = '';
    for (const e of entries) {
      const k = this.groupBy === 'none' || !e.when ? key : `${e.when.getFullYear()}-${e.when.getMonth()}`;
      if (!groups.length || k !== key) {
        groups.push({ title: this.groupBy === 'none' || !e.when ? '' : formatDate(e.when, { month: 'long', year: 'numeric' }, this.locale), items: [] });
        key = k;
      }
      groups[groups.length - 1].items.push(e);
    }
    const lines = entries.filter((e) => e.kind === 'row').length;
    return html`<table part="table" role="table" aria-label=${this.label || nothing}>
      ${this.label ? html`<caption>${this.label}</caption>` : nothing}
      <thead role="rowgroup"><tr role="row">
        <th scope="col" role="columnheader" class="date">${this.t('date')}</th>
        <th scope="col" role="columnheader">${this.t('details')}</th>
        <th scope="col" role="columnheader" class="num">${this.outLabel}</th>
        <th scope="col" role="columnheader" class="num">${this.inLabel}</th>
        <th scope="col" role="columnheader" class="num">${this.t('balance')}</th>
        ${hasStatus ? html`<th scope="col" role="columnheader" class="status">${this.statusLabel}</th>` : nothing}
      </tr></thead>
      ${groups.map((g) => html`<tbody role="rowgroup">
        ${g.title ? html`<tr class="month" role="row"><th colspan=${cols} scope="rowgroup" role="rowheader">${g.title}</th></tr>` : nothing}
        ${g.items.map((e) => this._line(e, hasStatus))}
      </tbody>`)}
      ${!lines ? html`<tbody role="rowgroup"><tr class="empty-row" role="row"><td class="empty" colspan=${cols} role="cell">${this.t('empty')}</td></tr></tbody>` : nothing}
    </table>`;
  }
}
define('cm-ledger', CmLedger);

declare global { interface HTMLElementTagNameMap { 'cm-ledger': CmLedger } }
