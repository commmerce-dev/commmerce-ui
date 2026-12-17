import { html, css, nothing } from 'lit';
import { base, define } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import { fromJson, textWidth } from '../chart-shared.js';
import { finColor, formatMoney, moneyWords, mvClass, moneyStyles, toAmount, MONEY_STRINGS, type FinKind } from '../money.js';

const strings = defineStrings('agingBar', {
  ...MONEY_STRINGS,
  /** Default name of the first bucket. */
  notDue: 'Not due',
  /** Default name of the second bucket. */
  days1to30: '1–30 days',
  /** Default name of the third bucket. */
  days31to60: '31–60 days',
  /** Default name of the fourth bucket. */
  days61to90: '61–90 days',
  /** Default name of the fifth bucket. */
  over90: 'Over 90 days',
  /** The bar's text alternative with a `label`: {label}, {buckets} (each bucket, see `bucket`) and {total}. */
  summary: '{label}: {buckets}. Total {total}',
  /** The same without a `label`. */
  summaryNoLabel: '{buckets}. Total {total}',
  /** One bucket in the text alternative and a segment's tooltip: {name} and {amount} (in full). */
  bucket: '{name} {amount}',
  /** Read and shown when every bucket is zero. */
  empty: 'Nothing outstanding',
});
declare module '../localize.js' { interface CmStrings { agingBar: typeof strings } }

/** One age bucket. Without `label` the first five get Not due, 1–30, 31–60, 61–90 and Over 90 days. */
export interface AgingBucket { label?: string; value: number }

const DEFAULT_KEYS = ['notDue', 'days1to30', 'days31to60', 'days61to90', 'over90'] as const;

const toBuckets = (v: unknown): AgingBucket[] => (Array.isArray(v) ? v : [])
  .map((b) => (typeof b === 'number' || typeof b === 'string' ? { value: b } : b))
  .filter((b) => b && typeof b === 'object')
  .map((b: { label?: unknown; value?: unknown }) => ({ label: b.label == null || b.label === '' ? undefined : String(b.label), value: toAmount(b.value) ?? 0 }));

/** `legend` in HTML: absent = automatic, `legend="false"` = off, any other value = on. */
const tristate = { fromAttribute: (v: string | null) => (v === null ? undefined : v !== 'false') };

/**
 * Money owed to you (receivables) or by you (payables), split by how long it has been due (since 1.32): one bar in
 * shades of the kind's colour, oldest last and in red, with each bucket's amount under it. A segment shows its amount
 * inside when it fits. Use `compact` for a slim bar in a table cell, one per customer or vendor. Screen readers get the
 * bar as one image whose text names every bucket with its full amount and the total.
 * @element cm-aging-bar
 * @csspart bar - The bar.
 * @csspart legend - The amounts under the bar.
 * @cssprop --cm-aging-bar-height - Height of the bar (default 28px; 12px when compact).
 */
export class CmAgingBar extends CmLocalizedElement {
  static properties = {
    buckets: { converter: { fromAttribute: (v: string | null) => toBuckets(fromJson(v, [])) } },
    kind: { reflect: true },
    currency: {},
    label: {},
    compact: { type: Boolean, reflect: true },
    legend: { converter: tristate },
    _w: { state: true },
  };

  /**
   * The buckets, newest first: `[{ "label": "Not due", "value": 783000 }, …]`, or plain numbers (`[783000, 54200, 212000, 118000, 169360]`)
   * for the five standard buckets. In HTML, JSON in the attribute. The last bucket is drawn in red.
   */
  buckets: AgingBucket[] = [];
  /** The kind of money: `customer` for receivables, `vendor` for payables (any `--cm-fin-*` kind). Without it the bar is grey. */
  kind?: FinKind;
  /** ISO 4217 currency code (default `INR`). Amounts are compact under and inside the bar (₹7.83 L), in full for screen readers. */
  currency = 'INR';
  /** What the bar shows, e.g. "Receivables by age". Starts the text alternative. */
  label = '';
  /** A slim bar with no amounts, for a table cell (one row per customer or vendor). */
  compact = false;
  /** Show the amounts under the bar. Default: on, off when `compact`. `legend="false"` turns it off. */
  legend?: boolean;

  private _w = 0;
  private _ro?: ResizeObserver;

  static styles = [
    base,
    moneyStyles,
    css`
      :host { display: block; min-inline-size: 0; container-type: inline-size; --_c: var(--cm-chart-other); }
      .bar {
        display: flex; gap: 2px; block-size: var(--cm-aging-bar-height, 28px); border-radius: var(--cm-radius-sm); overflow: hidden;
        background: var(--cm-bg-inset);
      }
      :host([compact]) .bar { block-size: var(--cm-aging-bar-height, 12px); border-radius: var(--cm-radius-xs); }
      .seg {
        display: grid; place-items: center; min-inline-size: 0; overflow: hidden; white-space: nowrap;
        font-size: var(--cm-font-size-12); line-height: 16px; font-weight: 600; font-variant-numeric: tabular-nums;
        color: var(--cm-text-default);
      }
      .legend { display: grid; grid-template-columns: repeat(var(--_n, 5), minmax(0, 1fr)); gap: var(--cm-space-8); margin: var(--cm-space-12) 0 0; padding: 0; list-style: none; }
      .legend li { display: flex; flex-direction: column; min-inline-size: 0; }
      .name { font-size: var(--cm-font-size-12); line-height: 16px; color: var(--cm-text-tertiary); }
      .amt { font-size: var(--cm-font-size-13); line-height: 18px; font-weight: 600; font-variant-numeric: tabular-nums; overflow-wrap: anywhere; }
      .amt.late { color: var(--cm-text-critical); }
      .key { display: inline-block; inline-size: 8px; block-size: 8px; border-radius: var(--cm-radius-xs); margin-inline-end: var(--cm-space-4); vertical-align: 1px; }
      @container (max-width: 480px) { .legend { grid-template-columns: repeat(min(var(--_n, 5), 3), minmax(0, 1fr)); } }
      @media (forced-colors: active) { .seg, .key { forced-color-adjust: none; } .bar { border: 1px solid CanvasText; } }
      @media print { .bar, .seg, .key { print-color-adjust: exact; -webkit-print-color-adjust: exact; } }
    `,
  ];

  connectedCallback() {
    super.connectedCallback();
    this._ro ??= new ResizeObserver(([e]) => { const w = Math.round(e.contentRect.width); if (w !== this._w) this._w = w; });
    this._ro.observe(this);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._ro?.disconnect();
  }

  /** Every bucket with its name. */
  private get _list() {
    return toBuckets(this.buckets).map((b, i) => ({ ...b, label: b.label ?? (i < DEFAULT_KEYS.length ? this.t(DEFAULT_KEYS[i]) : String(i + 1)) }));
  }

  /** The fill of bucket i of n: tints of the kind colour, 24% to 60% into the surface (text-default stays AA on each), the last red. */
  private _fill(i: number, n: number) {
    if (n > 1 && i === n - 1) return 'color-mix(in srgb, var(--cm-text-critical) 60%, var(--cm-bg-surface))';
    const steps = Math.max(1, n - 2);
    const pct = n <= 1 ? 60 : Math.round(24 + (36 * Math.min(i, steps)) / steps);
    return `color-mix(in srgb, var(--_c) ${pct}%, var(--cm-bg-surface))`;
  }

  render() {
    const list = this._list;
    const words = moneyWords((k, vars) => this.t(k, vars));
    const format = (n: number, o?: Intl.NumberFormatOptions) => this.formatNumber(n, o);
    const money = (v: number, notation: 'standard' | 'compact') => formatMoney(v, { currency: this.currency ?? '', notation, locale: this.locale }, format, words);
    // The spoken total adds the buckets as listed, a net negative one (an advance, a credit note) too; the bar's
    // widths share out only the positive ones.
    const total = Math.round(list.reduce((s, b) => s + b.value, 0) * 1e4) / 1e4;
    const drawn = list.reduce((s, b) => s + Math.max(0, b.value), 0);
    const n = list.length;
    const showLegend = this.legend ?? !this.compact;
    const parts = list.map((b) => this.t('bucket', { name: b.label, amount: money(b.value, 'standard').spoken })).join(', ');
    const alt = list.every((b) => b.value === 0) && n ? (this.label ? `${this.label}: ${this.t('empty')}` : this.t('empty'))
      : this.label ? this.t('summary', { label: this.label, buckets: parts, total: money(total, 'standard').spoken }) : this.t('summaryNoLabel', { buckets: parts, total: money(total, 'standard').spoken });
    const color = finColor(this.kind);
    // Room for a label: the segment's share of the bar (less the 2px gaps), with 8px either side.
    const room = (v: number) => (this._w - 2 * Math.max(0, list.filter((b) => b.value > 0).length - 1)) * (v / drawn) - 16;
    const font = `600 12px ${getComputedStyle(this).fontFamily || 'sans-serif'}`;
    return html`
      <div part="bar" class="bar" role="img" aria-label=${alt} style=${color ? `--_c:${color}` : nothing}>
        ${drawn > 0 ? list.map((b, i) => {
          if (b.value <= 0) return nothing;
          const m = money(b.value, 'compact'), short = m.visual;
          const fits = !this.compact && this._w > 0 && textWidth(short, font) <= room(b.value);
          return html`<span class="seg" style="flex:${b.value} 1 0;background:${this._fill(i, n)}" title=${this.t('bucket', { name: b.label, amount: money(b.value, 'standard').full })}>${fits ? html`<span class=${mvClass(m)}>${short}</span>` : nothing}</span>`;
        }) : nothing}
      </div>
      ${showLegend && n ? html`<ul part="legend" class="legend" aria-hidden="true" style="--_n:${n};${color ? `--_c:${color}` : ''}">
        ${list.map((b, i) => html`<li><span class="name"><i class="key" style="background:${this._fill(i, n)}"></i>${b.label}</span>
          <span class="amt ${n > 1 && i === n - 1 && b.value > 0 ? 'late' : ''}" title=${money(b.value, 'standard').full}><span class=${mvClass(money(b.value, 'compact'))}>${money(b.value, 'compact').visual}</span></span></li>`)}
      </ul>` : nothing}`;
  }
}
define('cm-aging-bar', CmAgingBar);

declare global { interface HTMLElementTagNameMap { 'cm-aging-bar': CmAgingBar } }
