import { html, css, nothing, type PropertyValues } from 'lit';
import { base, define, focusRing, safeHref } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import { fromJson } from '../chart-shared.js';
import { formatMoney, moneyWords, mvClass, moneyStyles, isRtlScript, toAmount, MONEY_STRINGS, MINUS } from '../money.js';
import './icon.js';

const strings = defineStrings('reportTable', {
  ...MONEY_STRINGS,
  /** Heading of the first column (rename with `label-heading`). */
  account: 'Account',
  /** Heading of the change column (rename with `change-label`). */
  change: 'Change',
  /** Read for a rise: {change} is the percentage, e.g. "24.1%". */
  up: 'Up {change}',
  /** Read for a fall. */
  down: 'Down {change}',
  /** Read when the two columns are equal. */
  flat: 'No change',
  /** Added when the change is good news for the row (`good`). */
  good: '{trend}, good',
  /** Added when it is bad news. */
  bad: '{trend}, bad',
  /** Read in the change column when the earlier value is 0, so there is no percentage. */
  noBase: 'No comparison',
  /** Shown when there are no rows. */
  empty: 'No data for this period',
  /** Name of the sideways scroller (a region with a Tab stop) when the table is too wide and has no `label`. */
  region: 'Report',
});
declare module '../localize.js' { interface CmStrings { reportTable: typeof strings } }

export type ReportRowType = 'group' | 'row' | 'subtotal' | 'total';
/** One line of a statement. */
export interface ReportRow {
  label: string;
  /** Indent level, 1 (default) to 3. A group owns the lines after it with a deeper level, up to its subtotal. */
  level?: number;
  /** `row` (default), `group` (a heading, collapsible), `subtotal` (a rule above) or `total` (the grand total, a double rule). */
  type?: ReportRowType;
  /** One number per value column; `null` leaves a cell empty. */
  values?: (number | null)[];
  /** Drill down: links the label, e.g. to the account's ledger. */
  href?: string;
  /** Which direction is good news for the change column: `up` (default; income, profit) or `down` (expenses). Lines inherit it from their group. */
  good?: 'up' | 'down';
  /** A group that starts collapsed. */
  collapsed?: boolean;
}
export interface ReportColumn { label: string }

const TYPES = new Set(['group', 'row', 'subtotal', 'total']);
const toRows = (v: unknown): ReportRow[] => (Array.isArray(v) ? v : [])
  .filter((r) => r && typeof r === 'object')
  .map((r: Record<string, unknown>) => ({
    label: String(r.label ?? ''),
    level: Math.min(3, Math.max(1, Math.round(Number(r.level) || 1))),
    type: (TYPES.has(r.type as string) ? r.type : 'row') as ReportRowType,
    values: Array.isArray(r.values) ? r.values.map((x) => toAmount(x)) : [],
    href: typeof r.href === 'string' && r.href ? r.href : undefined,
    good: r.good === 'down' ? 'down' : r.good === 'up' ? 'up' : undefined,
    collapsed: r.collapsed === true,
  }));
const toColumns = (v: unknown): ReportColumn[] => (Array.isArray(v) ? v : [])
  .map((c) => (typeof c === 'string' ? { label: c } : { label: String((c as ReportColumn)?.label ?? '') }));
/** "0,1" → [0, 1]; anything else → null. */
const toPair = (v: unknown): [number, number] | null => {
  const p = String(v ?? '').split(',').map((s) => Number(s.trim()));
  return p.length === 2 && p.every((n) => Number.isInteger(n) && n >= 0) ? [p[0], p[1]] : null;
};

/**
 * A financial statement (since 1.32): profit and loss, balance sheet, GST summary, trial balance. Lines are indented by
 * level under group headings that collapse, subtotals have a rule above, the grand total a double rule, and labels can
 * link to the account behind them. Numbers are right-aligned in tabular numerals. `compare="0,1"` adds a change
 * column (column 0 against column 1, as a percentage) coloured by whether the change is good news for that line:
 * set `good: "down"` on expense groups, where a rise is bad. On a narrow screen the table scrolls sideways inside
 * itself with the first column pinned; printed, it drops colours and draws black rules.
 *
 * Give `rows` and `columns` as JSON attributes, or in a child `<script type="application/json">` holding
 * `{ "columns": […], "rows": […] }`.
 * @element cm-report-table
 * @fires cm-toggle - A group was collapsed or expanded. `detail: { open, row, index }` (`open` as in every cm-toggle: true when expanded). It bubbles, and cm-accordion, cm-action-menu, cm-nested-list and cm-setup-guide fire `cm-toggle` too: a listener on an ancestor should check `event.target` (a table inside an accordion section reaches the accordion's listener).
 * @csspart table - The `<table>`.
 */
export class CmReportTable extends CmLocalizedElement {
  static properties = {
    rows: { converter: { fromAttribute: (v: string | null) => toRows(fromJson(v, [])) } },
    columns: { converter: { fromAttribute: (v: string | null) => toColumns(fromJson(v, [])) } },
    compare: {},
    label: {},
    currency: {},
    decimals: { type: Number },
    negative: { reflect: true },
    labelHeading: { attribute: 'label-heading', string: 'account' },
    changeLabel: { attribute: 'change-label', string: 'change' },
    _collapsed: { state: true },
    _fromScript: { state: true },
    _overflows: { state: true },
  };

  /** The lines, top to bottom: `[{ "label": "Income", "type": "group" }, { "label": "Sales", "level": 2, "values": [4826400, 3912800], "href": "/ledger/4000" }]`. In HTML, JSON in the attribute. */
  rows: ReportRow[] = [];
  /** The value columns: `[{ "label": "This year" }, { "label": "Last year" }]` (or plain strings). */
  columns: ReportColumn[] = [];
  /** Two value columns to compare, `"0,1"`: adds a Change column, (column 0 − column 1) ÷ column 1 as a percentage. */
  compare = '';
  /** What the statement is, e.g. "Profit and loss, Meridian Labs, 1 Apr to 15 Dec 2026". Names the table for screen readers (and its sideways scroller, which is otherwise named by the built-in string `region`, "Report"). */
  label = '';
  /** ISO 4217 currency code (default `INR`); `currency=""` for plain numbers. */
  currency = 'INR';
  /** Digits after the decimal point (default: the currency's own, 2 for INR). Statements usually use `decimals="0"`. */
  decimals?: number;
  /** How negative amounts are drawn: `minus` (default, −₹1,34,840) or `parentheses` ((₹1,34,840), common in Indian statements). The change column keeps its sign. Screen readers hear "minus" either way. */
  negative: 'minus' | 'parentheses' = 'minus';
  /** Heading of the first column. Default: the built-in string `account` ("Account"). */
  labelHeading!: string;
  /** Heading of the change column. Default: the built-in string `change` ("Change"). */
  changeLabel!: string;

  private _collapsed: ReadonlySet<number> | null = null;
  private _fromScript: { rows: ReportRow[]; columns: ReportColumn[] } | null = null;
  /** The table is wider than its space: the scroller gets a Tab stop so the keyboard can scroll it. */
  private _overflows = false;
  private _mo?: MutationObserver;
  private _ro?: ResizeObserver;

  static styles = [
    base,
    moneyStyles,
    css`
      :host { display: block; min-inline-size: 0; font-size: var(--cm-font-size-13); line-height: 18px; }
      /* Wider than its space (a phone): the table scrolls inside itself; the first column stays put. */
      /* position: relative contains the visually hidden texts, which would otherwise widen the page. */
      .scroll { position: relative; overflow-x: auto; border-radius: var(--cm-radius-xs); }
      .scroll:focus-visible { ${focusRing} }
      table { inline-size: 100%; border-collapse: separate; border-spacing: 0; font-variant-numeric: tabular-nums; color: var(--cm-text-default); }
      caption { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; }
      th, td { padding: var(--cm-space-8) var(--cm-space-12); text-align: start; border-block-end: var(--cm-border-1) solid var(--cm-border-subtle); background: var(--cm-bg-surface); }
      thead th { font-size: var(--cm-font-size-12); line-height: 16px; font-weight: 600; color: var(--cm-text-tertiary); white-space: nowrap; border-block-end-color: var(--cm-border-input); }
      .num { text-align: end; white-space: nowrap; }
      .first { position: sticky; inset-inline-start: 0; z-index: 1; min-inline-size: 160px; font-weight: 400; }
      tbody .first { padding-inline-start: calc(var(--cm-space-12) + var(--_indent, 0px)); }
      tr.l2 { --_indent: 16px; }
      tr.l3 { --_indent: 32px; }
      tr.l3 > .first { color: var(--cm-text-tertiary); }
      tr.group > * { font-weight: 600; padding-block-start: var(--cm-space-16); border-block-end: 0; }
      tr.subtotal > * { font-weight: 600; border-block-start: var(--cm-border-1) solid var(--cm-border-input); }
      tr.total > * {
        font-weight: 600; font-size: var(--cm-font-size-14); background: var(--cm-bg-inset);
        border-block-start: 2px solid var(--cm-border-strong); border-block-end: 3px double var(--cm-border-strong);
      }
      .toggle {
        display: inline-flex; align-items: center; gap: var(--cm-space-4); margin-inline-start: calc(-1 * var(--cm-space-4)); padding: 0 var(--cm-space-4);
        border: 0; background: none; font: inherit; color: inherit; cursor: pointer; min-block-size: 24px; border-radius: var(--cm-radius-xs); text-align: start;
      }
      .toggle cm-icon { transition: transform var(--cm-duration-fast) var(--cm-easing-standard); }
      .toggle[aria-expanded='false'] cm-icon { transform: rotate(-90deg); }
      :host(:dir(rtl)) .toggle[aria-expanded='false'] cm-icon { transform: rotate(90deg); }
      .toggle:focus-visible, a:focus-visible { ${focusRing} }
      a { color: inherit; text-decoration: underline dotted; text-decoration-color: var(--cm-border-input); text-underline-offset: 3px; border-radius: var(--cm-radius-xs); }
      @media (hover: hover) { a:hover { text-decoration-style: solid; text-decoration-color: currentColor; } }
      .chg { font-size: var(--cm-font-size-12); }
      .chg.good { color: var(--cm-text-success); }
      .chg.bad { color: var(--cm-text-critical); }
      .chg.flat { color: var(--cm-text-tertiary); }
      .neg { color: var(--cm-text-critical); }
      .empty { color: var(--cm-text-tertiary); text-align: center; padding-block: var(--cm-space-24); }
      .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; }
      @media (prefers-reduced-motion: reduce) { .toggle cm-icon { transition: none; } }
      @media (forced-colors: active) { .chg { color: CanvasText; } }
      @media print {
        .scroll { overflow: visible; }
        th, td { background: none; box-shadow: none; border-color: CanvasText; color: CanvasText; }
        thead th { color: CanvasText; }
        tr.total > * { border-block-start-color: CanvasText; border-block-end-color: CanvasText; background: none; }
        a { text-decoration: none; }
        .toggle cm-icon { display: none; }
        tr[hidden] { display: table-row; }
      }
    `,
  ];

  connectedCallback() {
    super.connectedCallback();
    this._readScript();
    this._mo ??= new MutationObserver(() => this._readScript());
    this._mo.observe(this, { childList: true, subtree: true, characterData: true });
    if (this.hasUpdated) this.requestUpdate(); // moved: updated() watches the sizes again
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._mo?.disconnect();
    this._ro?.disconnect();
  }

  protected updated() {
    // As cm-data-table: measure after each render and on resize (the scroller and the table), so a table that
    // overflows on a narrow screen can be scrolled with the keyboard.
    const scroll = this.renderRoot.querySelector<HTMLElement>('.scroll');
    const table = scroll?.querySelector('table');
    if (!scroll || !table) return;
    if (!this._ro) this._ro = new ResizeObserver(() => this._measure());
    this._ro.disconnect();
    this._ro.observe(scroll); this._ro.observe(table);
    this._measure();
  }

  private _measure() {
    const scroll = this.renderRoot.querySelector<HTMLElement>('.scroll');
    const overflows = !!scroll && scroll.scrollWidth > scroll.clientWidth + 1;
    if (overflows !== this._overflows) this._overflows = overflows;
  }

  private _readScript() {
    const s = this.querySelector(':scope > script[type="application/json"]');
    const data = s ? fromJson<unknown>(s.textContent, null) : null;
    if (Array.isArray(data)) this._fromScript = { rows: toRows(data), columns: [] };
    else if (data && typeof data === 'object') this._fromScript = { rows: toRows((data as { rows?: unknown }).rows), columns: toColumns((data as { columns?: unknown }).columns) };
    else this._fromScript = null;
  }

  protected willUpdate(changed: PropertyValues) {
    if (changed.has('rows')) this._collapsed = null;
  }

  private get _rows() { const r = toRows(this.rows); return r.length ? r : this._fromScript?.rows ?? []; }
  private get _columns() { const c = toColumns(this.columns); return c.length ? c : this._fromScript?.columns ?? []; }

  /** Collapsed groups by row index: the rows' `collapsed` until someone toggles. */
  private get _closed(): ReadonlySet<number> {
    return this._collapsed ?? new Set(this._rows.flatMap((r, i) => (r.type === 'group' && r.collapsed ? [i] : [])));
  }

  /** Expands or collapses the group at `index` (in `rows`). */
  toggleGroup(index: number, expanded?: boolean) {
    const rows = this._rows;
    if (rows[index]?.type !== 'group') return;
    const closed = new Set(this._closed);
    const open = expanded ?? closed.has(index);
    if (open) closed.delete(index); else closed.add(index);
    this._collapsed = closed;
    this.dispatchEvent(new CustomEvent('cm-toggle', { detail: { open, row: rows[index], index }, bubbles: true, composed: true }));
  }

  private _money(v: number, sign: 'auto' | 'never' = 'auto') {
    return formatMoney(v, { currency: this.currency ?? '', decimals: this.decimals ?? null, sign, locale: this.locale }, (n, o) => this.formatNumber(n, o), moneyWords((k, vars) => this.t(k, vars)));
  }

  private _value(v: number | null | undefined) {
    if (v === null || v === undefined) return nothing;
    const m = this._money(v);
    // Parentheses: the amount without its sign, in brackets: (₹1,34,840). The spoken text still says "minus".
    const visual = m.negative && this.negative === 'parentheses' ? `(${this._money(v, 'never').visual})` : m.visual;
    return m.spoken === visual ? html`<span class=${mvClass(m)}>${visual}</span>`
      : html`<span class="${mvClass(m)} ${m.negative ? 'neg' : ''}" aria-hidden="true">${visual}</span><span class="sr">${m.spoken}</span>`;
  }

  private _change(row: ReportRow, good: 'up' | 'down', pair: [number, number]) {
    const a = row.values?.[pair[0]], b = row.values?.[pair[1]];
    if (a == null || b == null || row.type === 'group' && !row.values?.length) return html`<td class="num chg"></td>`;
    if (b === 0) return html`<td class="num chg flat"><span aria-hidden="true">—</span><span class="sr">${this.t('noBase')}</span></td>`;
    const pct = ((a - b) / Math.abs(b)) * 100;
    const shown = Math.round(pct * 10) / 10;
    const pct1 = { style: 'percent', minimumFractionDigits: 1, maximumFractionDigits: 1 } as const;
    const text = this.formatNumber(Math.abs(shown) / 100, pct1);
    if (shown === 0) return html`<td class="num chg flat"><span aria-hidden="true">${text}</span><span class="sr">${this.t('flat')}</span></td>`;
    // The sign stays left of the digits in a right-to-left page; a right-to-left language gets Intl's sign and marks.
    const rtl = isRtlScript(this.locale);
    const drawn = rtl ? this.formatNumber(shown / 100, { ...pct1, signDisplay: 'exceptZero' }) : `${shown > 0 ? '+' : MINUS}${text}`;
    const dir = shown > 0 ? 'up' : 'down';
    const isGood = dir === good;
    const trend = this.t(dir, { change: text });
    return html`<td class="num chg ${isGood ? 'good' : 'bad'}"><span class=${mvClass({ ltr: !rtl })} aria-hidden="true">${drawn}</span><span class="sr">${this.t(isGood ? 'good' : 'bad', { trend })}</span></td>`;
  }

  render() {
    const rows = this._rows, columns = this._columns;
    const nCols = Math.max(columns.length, ...rows.map((r) => r.values?.length ?? 0));
    const pair = toPair(this.compare);
    const compare = pair && pair[0] < nCols && pair[1] < nCols && pair[0] !== pair[1] ? pair : null;
    const closed = this._closed;
    // Each row's owning groups (for hiding and aria-controls) and its sentiment (inherited from the nearest group).
    const stack: { index: number; level: number; good?: 'up' | 'down' }[] = [];
    const meta = rows.map((r, i) => {
      const level = r.level ?? 1;
      let closedGroup: (typeof stack)[number] | undefined;
      while (stack.length && stack[stack.length - 1].level >= level) closedGroup = stack.pop();
      const hidden = stack.some((g) => closed.has(g.index));
      // A subtotal reads like the group it closes ("Total expenses" after "Expenses").
      const fromClosed = r.type === 'subtotal' && closedGroup?.level === level ? closedGroup.good : undefined;
      const good = r.good ?? fromClosed ?? stack[stack.length - 1]?.good ?? 'up';
      const owner = stack.length ? stack[stack.length - 1].index : -1;
      if (r.type === 'group') stack.push({ index: i, level, good: r.good ?? good });
      return { hidden, good, owner };
    });
    const ownedBy = (g: number) => meta.map((m, i) => (m.owner === g ? `r${i}` : '')).filter(Boolean).join(' ');
    const total = nCols + 1 + (compare ? 1 : 0);
    const o = this._overflows;
    return html`<div class="scroll" tabindex=${o ? '0' : nothing} role=${o ? 'region' : nothing} aria-label=${o ? this.label || this.t('region') : nothing}><table part="table" aria-label=${this.label || nothing}>
      ${this.label ? html`<caption>${this.label}</caption>` : nothing}
      <thead><tr>
        <th scope="col" class="first">${this.labelHeading}</th>
        ${Array.from({ length: nCols }, (_, i) => html`<th scope="col" class="num">${columns[i]?.label ?? ''}</th>`)}
        ${compare ? html`<th scope="col" class="num">${this.changeLabel}</th>` : nothing}
      </tr></thead>
      <tbody>
        ${rows.length ? rows.map((r, i) => {
          const href = safeHref(r.href);
          const label = href ? html`<a href=${href}>${r.label}</a>` : r.label;
          const isGroup = r.type === 'group';
          const open = !closed.has(i);
          const first = isGroup
            ? html`<button class="toggle" type="button" aria-expanded=${open ? 'true' : 'false'} aria-controls=${ownedBy(i) || nothing} @click=${() => this.toggleGroup(i)}><cm-icon name="chevron-down" size="16"></cm-icon>${r.label}</button>`
            : label;
          return html`<tr id="r${i}" class="${r.type} l${r.level}" ?hidden=${meta[i].hidden}>
            <th scope="row" class="first">${first}</th>
            ${Array.from({ length: nCols }, (_, c) => html`<td class="num">${this._value(r.values?.[c])}</td>`)}
            ${compare ? this._change(r, meta[i].good, compare) : nothing}
          </tr>`;
        }) : html`<tr><td class="empty" colspan=${total}>${this.t('empty')}</td></tr>`}
      </tbody>
    </table></div>`;
  }
}
define('cm-report-table', CmReportTable);

declare global { interface HTMLElementTagNameMap { 'cm-report-table': CmReportTable } }
