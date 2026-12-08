import { html, svg, css, nothing, type PropertyValues } from 'lit';
import { base, define, focusRing } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import { CHART_SLOTS, slotColor, fromJson, toLabels, num, niceTicks, formatterFor, textWidth, type ChartFormat } from '../chart-shared.js';

const strings = defineStrings('chart', {
  /** The plot's accessible name. {label} is the chart's `label`, {first} and {last} the first and last x labels. */
  summary: '{label}, {first} to {last}. Use the arrow keys to read each point.',
  /** Read when the arrow keys reach a point: {when} is its x label, {values} every series ("Sales ₹4,200, Orders 32"). */
  point: '{when}: {values}',
  /** One series inside `point` and the tooltip's spoken form: {name} and {value}. */
  pointValue: '{name} {value}',
  /** Button under the chart that swaps the plot for a table of every value. */
  showTable: 'Show as table',
  /** The same button while the table shows. */
  showChart: 'Show as chart',
  /** Shown over the empty plot when there are no values. */
  empty: 'No data for this period',
  /** Name of the series that sums everything past the eighth series. */
  other: 'Other',
  /** Default name of the `compare` series. */
  previous: 'Previous period',
  /** Tooltip and table row with the sum of a stacked bar. */
  total: 'Total',
  /** Default header of the table's first column (the x values); set `x-label` for anything that isn't a time period. */
  period: 'Period',
  /** Accessible name of a legend button: pressing it hides or shows that series. */
  toggleSeries: 'Show {name}',
});
declare module '../localize.js' { interface CmStrings { chart: typeof strings } }

/** One line, area or set of bars. `color` pins a series colour slot (1-8) so it stays the same across charts. */
export interface ChartSeries { name: string; values: number[]; color?: number }
export type ChartType = 'line' | 'area' | 'bar';

const toSeries = (v: unknown): ChartSeries[] => (Array.isArray(v) ? v : [])
  .filter((s) => s && typeof s === 'object')
  .map((s: { name?: unknown; values?: unknown; color?: unknown }) => ({
    name: String(s.name ?? ''),
    values: Array.isArray(s.values) ? s.values.map(num) : [],
    color: s.color == null ? undefined : num(s.color),
  }));
const toCompare = (v: unknown): ChartSeries | null => (v && typeof v === 'object' ? toSeries([v])[0] ?? null : null);

interface Drawn extends ChartSeries { slot: number; index: number }

/** A bar with a 4px rounded data end and a square end on the baseline. y0 is the baseline, y1 the value. */
function barPath(x: number, y0: number, y1: number, w: number, rounded: boolean): string {
  const h = Math.abs(y0 - y1);
  if (h < 0.5 || w <= 0) return '';
  const r = rounded ? Math.min(4, w / 2, h) : 0;
  const s = y1 < y0 ? 1 : -1; // up (positive) or down (negative)
  const f = (n: number) => n.toFixed(2);
  if (!r) return `M${f(x)} ${f(y0)}V${f(y1)}H${f(x + w)}V${f(y0)}Z`;
  return `M${f(x)} ${f(y0)}V${f(y1 + s * r)}Q${f(x)} ${f(y1)} ${f(x + r)} ${f(y1)}H${f(x + w - r)}Q${f(x + w)} ${f(y1)} ${f(x + w)} ${f(y1 + s * r)}V${f(y0)}Z`;
}

/**
 * A chart of one or more series across time or categories (since 1.27.0): sales by day, orders by channel. `line`
 * (the default) for a level that moves, `area` for a total over time, `bar` for counts per period or per category,
 * `stacked` bars for parts of a total. Draws round axis ticks, recessive grid lines, a legend for two or more series,
 * a crosshair and tooltip that lists every series at the pointer, and a dashed `compare` line for the previous period.
 * Series take the `--cm-chart-1…8` colours in order (a series keeps its colour when others are hidden; pin one with
 * `color`). A ninth series and beyond fold into one "Other" series. Every chart has a "Show as table" button, and
 * keyboard users read each point with the arrow keys. Time runs left to right in every language.
 * @element cm-chart
 * @fires cm-series-toggle - A legend button hid or showed a series. `detail: { name, index, hidden }`.
 * @cssprop --cm-chart-height - Height of the plot, axes included (default 240px). The width follows the container.
 * @csspart plot - The plot area (axes, marks, tooltip).
 * @csspart legend - The row under the plot with the legend and the table button.
 * @csspart table - The table of values.
 */
export class CmChart extends CmLocalizedElement {
  static properties = {
    type: { reflect: true },
    series: { converter: { fromAttribute: (v: string | null) => toSeries(fromJson(v, [])) } },
    labels: { converter: { fromAttribute: toLabels } },
    compare: { converter: { fromAttribute: (v: string | null) => toCompare(fromJson(v, null)) } },
    label: {},
    xLabel: { attribute: 'x-label', string: 'period' },
    stacked: { type: Boolean, reflect: true },
    format: {},
    currency: {},
    loading: { type: Boolean, reflect: true },
    view: { reflect: true },
    _w: { state: true },
    _h: { state: true },
    _active: { state: true },
    _hidden: { state: true },
    _say: { state: true },
  };

  /** `line` (default) for a level that moves, `area` for a total over time, `bar` for counts per period or category. */
  type: ChartType = 'line';
  /** The series, in legend order: `[{ "name": "Sales", "values": [12, 18, 9] }]`. In HTML, JSON in the attribute. Add `"color": 3` to pin a colour slot. */
  series: ChartSeries[] = [];
  /** The x labels, oldest first ("12 Nov") or the categories ("Online store"). In HTML: JSON or comma-separated. */
  labels: string[] = [];
  /** Optional previous period to compare against, drawn as a dashed grey line (line and area only): `{ "name": "Last month", "values": [...] }`. */
  compare: ChartSeries | null = null;
  /** What the chart shows, e.g. "Sales, last 30 days". Names the plot and the table for screen readers; put the visible title in the card around it. */
  label = '';
  /** Header of the table's first column, e.g. "Channel". Default: the built-in string `period` ("Period"). */
  xLabel!: string;
  /** Stack the series into one bar per label (bar only). Negative values count as 0 when stacked. */
  stacked = false;
  /** How values read: `number` (default), `currency` (set `currency`) or `percent` (values are percentage points: 12.5 is 12.5%). */
  format: ChartFormat = 'number';
  /** ISO currency code for `format="currency"`, e.g. "INR". */
  currency = '';
  /** Data is loading: the last chart stays, faded, so nothing jumps; with no data yet, a placeholder block shows. */
  loading = false;
  /** `chart` (default) or `table`: the table shows every value as text. The button under the chart switches it. */
  view: 'chart' | 'table' = 'chart';

  private _w = 0;
  private _h = 0;
  private _active = -1;
  private _hidden: ReadonlySet<number> = new Set();
  private _say = '';
  private _ro?: ResizeObserver;
  private _font = '12px sans-serif';

  static styles = [
    base,
    css`
      :host { display: block; position: relative; min-width: 0; }
      .plot { position: relative; height: var(--cm-chart-height, 240px); direction: ltr; outline: none; border-radius: var(--cm-radius-sm); touch-action: pan-y; }
      .plot:focus-visible { ${focusRing} }
      :host([loading]) .plot { opacity: 0.5; }
      .plot.placeholder { background: var(--cm-bg-inset); }
      svg { position: absolute; inset: 0; display: block; overflow: visible; }
      text { font-family: inherit; font-size: var(--cm-font-size-12); fill: var(--cm-text-tertiary); font-variant-numeric: tabular-nums; }
      .grid { stroke: var(--cm-border-subtle); stroke-width: 1; shape-rendering: crispEdges; }
      .zero { stroke: var(--cm-border-input); stroke-width: 1; shape-rendering: crispEdges; }
      .line { fill: none; stroke-width: 2; stroke-linejoin: round; stroke-linecap: round; }
      .cmp { fill: none; stroke: var(--cm-chart-other); stroke-width: 1.5; stroke-dasharray: 4 4; stroke-linecap: round; }
      .area { opacity: 0.1; stroke: none; }
      .band { fill: var(--cm-bg-hover); }
      .cross { stroke: var(--cm-border-input); stroke-width: 1; shape-rendering: crispEdges; }
      .dot { stroke: var(--cm-bg-surface); stroke-width: 2; }
      .empty {
        position: absolute; inset: 0; display: flex; align-items: center; justify-content: center;
        color: var(--cm-text-tertiary); font-size: var(--cm-font-size-13); line-height: var(--cm-line-height-13, 18px);
      }
      .tip {
        position: absolute; top: 0; z-index: 1; box-sizing: border-box; pointer-events: none;
        min-width: 120px; max-width: 240px; padding: var(--cm-space-8) var(--cm-space-12);
        background: var(--cm-bg-surface); border: 1px solid var(--cm-border-subtle); border-radius: var(--cm-radius-md);
        box-shadow: var(--cm-shadow-md); font-size: var(--cm-font-size-12); line-height: 16px;
        transform: translateX(12px); transition: opacity var(--cm-duration-fast) var(--cm-easing-standard);
      }
      /* The plot is always left to right (time runs that way); the tooltip's own text follows the page. */
      :host(:dir(rtl)) .tip { direction: rtl; }
      .tip.flip { transform: translateX(calc(-100% - 12px)); }
      .tip-head { color: var(--cm-text-tertiary); margin-block-end: var(--cm-space-4); white-space: nowrap; }
      .row { display: flex; align-items: center; gap: var(--cm-space-8); white-space: nowrap; }
      .row + .row { margin-block-start: var(--cm-space-4); }
      .row b { font-weight: 600; font-size: var(--cm-font-size-13); color: var(--cm-text-default); font-variant-numeric: tabular-nums; }
      .row span:last-child { color: var(--cm-text-tertiary); overflow: hidden; text-overflow: ellipsis; }
      .row.total { border-block-start: 1px solid var(--cm-border-subtle); padding-block-start: var(--cm-space-4); }
      .key { flex: none; display: inline-block; width: 12px; height: 2px; background: currentColor; }
      .key.box { height: 12px; width: 12px; border-radius: var(--cm-radius-xs); }
      .key.dash { background: repeating-linear-gradient(90deg, currentColor 0 4px, transparent 4px 7px); }
      .foot { display: flex; flex-wrap: wrap; align-items: center; gap: var(--cm-space-8) var(--cm-space-16); margin-block-start: var(--cm-space-12); }
      .legend { display: contents; }
      .item {
        display: inline-flex; align-items: center; gap: var(--cm-space-8); padding: 0; border: 0; background: none;
        font: inherit; font-size: var(--cm-font-size-12); line-height: 16px; color: var(--cm-text-tertiary); cursor: pointer;
        border-radius: var(--cm-radius-xs); min-height: 24px;
      }
      span.item { cursor: default; }
      @media (hover: hover) { .item:hover { color: var(--cm-text-default); } }
      .item[aria-pressed='false'] { color: var(--cm-text-secondary); }
      .item[aria-pressed='false'] .key { opacity: 0.3; }
      .item:focus-visible, .view:focus-visible { ${focusRing} }
      .view {
        margin-inline-start: auto; padding: 0; border: 0; background: none; font: inherit; min-height: 24px;
        font-size: var(--cm-font-size-12); line-height: 16px; color: var(--cm-text-tertiary); cursor: pointer;
        text-decoration: underline; text-underline-offset: 2px; border-radius: var(--cm-radius-xs);
      }
      @media (hover: hover) { .view:hover { color: var(--cm-text-default); } }
      table { width: 100%; border-collapse: collapse; font-size: var(--cm-font-size-13); line-height: 18px; }
      caption { text-align: start; font-weight: 600; padding-block-end: var(--cm-space-8); }
      th, td { padding: var(--cm-space-8) var(--cm-space-12); border-block-end: 1px solid var(--cm-border-subtle); text-align: end; font-variant-numeric: tabular-nums; white-space: nowrap; }
      th:first-child, td:first-child { text-align: start; padding-inline-start: 0; }
      thead th { font-weight: 500; color: var(--cm-text-tertiary); font-size: var(--cm-font-size-12); }
      tbody th { font-weight: 400; }
      .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
      @media (prefers-reduced-motion: reduce) { .tip { transition: none; } }
      @media (forced-colors: active) { .line, .cmp { stroke: CanvasText; } .key { background: CanvasText; } }
    `,
  ];

  connectedCallback() {
    super.connectedCallback();
    this._ro ??= new ResizeObserver(([e]) => {
      const w = Math.round(e.contentRect.width), h = Math.round(e.contentRect.height);
      if (w !== this._w || h !== this._h) { this._w = w; this._h = h; }
    });
    this._observed = null;
    // Moved: disconnectedCallback stopped watching the plot; updated() watches it again (1.28.1).
    if (this.hasUpdated) this.requestUpdate();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._ro?.disconnect();
  }

  private _observed: Element | null = null;

  /** Watches the plot's size; the plot element is re-created when the chart gains data or leaves the table view. */
  private _observe() {
    const plot = this.renderRoot.querySelector('.plot');
    if (!plot || !this._ro || plot === this._observed) return;
    this._observed = plot;
    this._ro.disconnect();
    this._ro.observe(plot);
    const cs = getComputedStyle(this);
    this._font = `${cs.getPropertyValue('--cm-font-size-12').trim() || '12px'} ${cs.fontFamily}`;
  }

  protected willUpdate(changed: PropertyValues) {
    if (changed.has('series') && !Array.isArray(this.series)) this.series = [];
    if (changed.has('series') && changed.get('series') !== undefined) this._hidden = new Set();
    if (this._active >= this._count) this._active = -1;
  }

  protected updated() {
    this._observe();
  }

  /** Every series as drawn: normalised, with its colour slot; past 8, the rest sum into "Other". */
  private get _all(): Drawn[] {
    const list = toSeries(this.series);
    const kept = list.slice(0, CHART_SLOTS).map((s, i) => ({ ...s, slot: s.color && s.color >= 1 && s.color <= CHART_SLOTS ? s.color : i + 1, index: i }));
    if (list.length > CHART_SLOTS) {
      const rest = list.slice(CHART_SLOTS), len = Math.max(...rest.map((s) => s.values.length));
      kept.push({ name: this.t('other'), values: Array.from({ length: len }, (_, i) => rest.reduce((a, s) => a + (s.values[i] ?? 0), 0)), slot: 0, index: CHART_SLOTS });
    }
    return kept;
  }

  private get _cmp(): Drawn | null {
    if (this.type === 'bar') return null;
    const c = toCompare(this.compare);
    return c && c.values.length ? { ...c, name: c.name || this.t('previous'), slot: 0, index: -1 } : null;
  }

  private get _count() {
    return Math.max(this.labels?.length ?? 0, 0, ...this._all.map((s) => s.values.length));
  }

  private _when(i: number) { return this.labels?.[i] ?? String(i + 1); }

  private get _fmt() { return formatterFor((n, o) => this.formatNumber(n, o), this.format, this.currency); }

  /** Rows of the tooltip and the spoken point: name, formatted value, colour, kind. */
  private _rows(i: number) {
    const fmt = this._fmt;
    const vis = this._all.filter((s) => !this._hidden.has(s.index));
    const rows = vis.map((s) => ({ name: s.name, value: fmt(s.values[i] ?? 0), color: slotColor(s.slot), dash: false }));
    const c = this._cmp;
    if (c) rows.push({ name: c.name, value: fmt(c.values[i] ?? 0), color: slotColor(0), dash: true });
    const total = this.type === 'bar' && this.stacked && vis.length > 1 ? fmt(vis.reduce((a, s) => a + Math.max(0, s.values[i] ?? 0), 0)) : '';
    return { rows, total };
  }

  private _sayPoint(i: number) {
    const { rows, total } = this._rows(i);
    const values = rows.map((r) => this.t('pointValue', { name: r.name, value: r.value }));
    if (total) values.push(this.t('pointValue', { name: this.t('total'), value: total }));
    this._say = this.t('point', { when: this._when(i), values: values.join(', ') });
  }

  /** The plot geometry for the current size and data. */
  private _layout() {
    const n = this._count;
    const all = this._all, vis = all.filter((s) => !this._hidden.has(s.index)), cmp = this._cmp;
    const stacked = this.type === 'bar' && this.stacked;
    let lo = 0, hi = 0;
    for (let i = 0; i < n; i++) {
      if (stacked) hi = Math.max(hi, vis.reduce((a, s) => a + Math.max(0, s.values[i] ?? 0), 0));
      else for (const s of cmp ? [...vis, cmp] : vis) { const v = s.values[i] ?? 0; lo = Math.min(lo, v); hi = Math.max(hi, v); }
    }
    const W = this._w, H = this._h || 240;
    const ticks = niceTicks(lo, hi, H < 160 ? 3 : 4);
    const tlo = ticks[0], thi = ticks[ticks.length - 1];
    const compact = Math.max(Math.abs(tlo), Math.abs(thi)) >= 10000;
    const tickText = ticks.map((t) => this._fmt(t, compact));
    const L = Math.ceil(Math.max(...tickText.map((t) => textWidth(t, this._font)))) + 8;
    const R = this.type === 'bar' ? 0 : 6, T = 8, B = 24;
    const pw = Math.max(1, W - L - R), ph = Math.max(1, H - T - B);
    const y = (v: number) => T + ((thi - v) / (thi - tlo || 1)) * ph;
    const step = n > 1 ? pw / (n - 1) : 0, slot = pw / Math.max(1, n);
    const x = (i: number) => (this.type === 'bar' ? L + slot * (i + 0.5) : L + (n > 1 ? i * step : pw / 2));
    return { n, all, vis, cmp, stacked, ticks, tickText, L, R, T, B, W, H, pw, ph, y, x, step, slot };
  }

  private _indexAt(clientX: number) {
    const plot = this.renderRoot.querySelector('.plot');
    if (!plot || !this._count) return -1;
    const g = this._layout(), px = clientX - plot.getBoundingClientRect().left;
    const i = this.type === 'bar' ? Math.floor((px - g.L) / g.slot) : g.n > 1 ? Math.round((px - g.L) / g.step) : 0;
    return Math.min(g.n - 1, Math.max(0, i));
  }

  private _onPointer = (e: PointerEvent) => { this._active = this._indexAt(e.clientX); };
  private _onLeave = () => { if (!this.renderRoot.querySelector('.plot:focus-visible')) this._active = -1; };
  private _onFocus = () => { if (this._active < 0 && this._count) this._active = this._count - 1; };
  private _onBlur = () => { this._active = -1; this._say = ''; };
  private _onKey = (e: KeyboardEvent) => {
    const n = this._count;
    if (!n) return;
    const a = this._active < 0 ? n - 1 : this._active;
    // Time runs left to right in every language, so the arrows are not mirrored in RTL.
    const next = { ArrowRight: a + 1, ArrowDown: a + 1, ArrowLeft: a - 1, ArrowUp: a - 1, Home: 0, End: n - 1 }[e.key];
    if (e.key === 'Escape') { if (this._active >= 0) { this._active = -1; e.stopPropagation(); } return; }
    if (next === undefined) return;
    e.preventDefault();
    this._active = Math.min(n - 1, Math.max(0, next));
    this._sayPoint(this._active);
  };

  private _toggle(s: Drawn) {
    const hidden = new Set(this._hidden);
    if (hidden.has(s.index)) hidden.delete(s.index);
    else if (this._all.length - hidden.size > 1) hidden.add(s.index);
    else return; // the last visible series stays
    this._hidden = hidden;
    this.dispatchEvent(new CustomEvent('cm-series-toggle', { detail: { name: s.name, index: s.index, hidden: hidden.has(s.index) }, bubbles: true, composed: true }));
  }

  private _marks(g: ReturnType<CmChart['_layout']>) {
    const { n, vis, cmp, y, x, slot, stacked, ticks } = g;
    const zero = y(Math.min(Math.max(0, ticks[0]), ticks[ticks.length - 1]));
    const f = (v: number) => v.toFixed(2);
    if (this.type === 'bar') {
      const out: unknown[] = [];
      if (stacked) {
        const bw = Math.min(24, slot * 0.72);
        for (let i = 0; i < n; i++) {
          const parts = vis.map((s) => ({ s, v: Math.max(0, s.values[i] ?? 0) })).filter((p) => p.v > 0);
          let cum = 0;
          parts.forEach((p, k) => {
            let y0 = y(cum);
            const y1 = y(cum + p.v);
            // A 2px gap in the surface colour between stacked parts (not a stroke).
            if (k > 0 && y0 - y1 > 2) y0 -= 2;
            out.push(svg`<path class="bar" style="fill:${slotColor(p.s.slot)}" d=${barPath(x(i) - bw / 2, y0, y1, bw, k === parts.length - 1)}></path>`);
            cum += p.v;
          });
        }
      } else {
        const k = vis.length, gap = 2;
        const bw = Math.max(1, Math.min(24, (slot * 0.72 - gap * (k - 1)) / k));
        const gw = bw * k + gap * (k - 1);
        for (let i = 0; i < n; i++) {
          vis.forEach((s, j) => {
            const bx = x(i) - gw / 2 + j * (bw + gap);
            out.push(svg`<path class="bar" style="fill:${slotColor(s.slot)}" d=${barPath(bx, zero, y(s.values[i] ?? 0), bw, true)}></path>`);
          });
        }
      }
      return out;
    }
    const pts = (s: ChartSeries) => Array.from({ length: n }, (_, i) => `${f(x(i))} ${f(y(s.values[i] ?? 0))}`);
    const out: unknown[] = [];
    if (cmp) out.push(svg`<path class="cmp" d=${'M' + pts(cmp).join('L')}></path>`);
    for (const s of vis) {
      const p = pts(s);
      if (this.type === 'area') out.push(svg`<path class="area" style="fill:${slotColor(s.slot)}" d=${`M${f(x(0))} ${f(zero)}L${p.join('L')}L${f(x(n - 1))} ${f(zero)}Z`}></path>`);
      out.push(svg`<path class="line" style="stroke:${slotColor(s.slot)}" d=${'M' + p.join('L')}></path>`);
      // One point draws no line: show it as a dot.
      if (n === 1) out.push(svg`<circle class="dot" r="4" cx=${f(x(0))} cy=${f(y(s.values[0] ?? 0))} style="fill:${slotColor(s.slot)}"></circle>`);
    }
    return out;
  }

  private _xLabels(g: ReturnType<CmChart['_layout']>) {
    const { n, x, step, slot, W, H, L } = g;
    if (!n) return nothing;
    const texts = Array.from({ length: n }, (_, i) => this._when(i));
    const widths = texts.map((t) => textWidth(t, this._font));
    const gapPx = this.type === 'bar' ? slot : n > 1 ? step : W;
    const every = Math.max(1, Math.ceil((Math.max(...widths) + 12) / Math.max(1, gapPx)));
    const out: unknown[] = [];
    // Count back from the newest label, so the latest period is always named. A label kept inside the edges can move
    // into its neighbour's space; then the neighbour is skipped rather than drawn touching it.
    let leftEdge = Infinity;
    for (let i = n - 1; i >= 0; i -= every) {
      const half = widths[i] / 2;
      const cx = Math.min(W - half, Math.max(L + half - 8, x(i)));
      if (cx + half > leftEdge - 12) continue;
      leftEdge = cx - half;
      out.push(svg`<text x=${cx.toFixed(2)} y=${H - 6} text-anchor="middle">${texts[i]}</text>`);
    }
    return out;
  }

  private _tip(g: ReturnType<CmChart['_layout']>) {
    const a = this._active;
    if (a < 0 || a >= g.n) return nothing;
    const { rows, total } = this._rows(a);
    const box = this.type === 'bar';
    const px = g.x(a);
    // Positions are in the plot's own left-to-right coordinates.
    return html`<div class="tip ${px > g.W / 2 ? 'flip' : ''}" style="left:${px}px;top:${g.T}px" aria-hidden="true">
      <div class="tip-head">${this._when(a)}</div>
      ${rows.map((r) => html`<div class="row"><i class="key ${box ? 'box' : ''} ${r.dash ? 'dash' : ''}" style="color:${r.color}"></i><b>${r.value}</b><span>${r.name}</span></div>`)}
      ${total ? html`<div class="row total"><i class="key" style="visibility:hidden"></i><b>${total}</b><span>${this.t('total')}</span></div>` : nothing}
    </div>`;
  }

  private _active_layer(g: ReturnType<CmChart['_layout']>) {
    const a = this._active;
    if (a < 0 || a >= g.n) return { under: nothing, over: nothing };
    if (this.type === 'bar') {
      return { under: svg`<rect class="band" x=${(g.L + g.slot * a).toFixed(2)} y=${g.T} width=${g.slot.toFixed(2)} height=${g.ph} rx="4"></rect>`, over: nothing };
    }
    const px = g.x(a).toFixed(2);
    const dots = [...(g.cmp ? [g.cmp] : []), ...g.vis].map((s) => svg`<circle class="dot" r="4" cx=${px} cy=${g.y(s.values[a] ?? 0).toFixed(2)} style="fill:${slotColor(s.slot)}"></circle>`);
    return { under: svg`<line class="cross" x1=${px} x2=${px} y1=${g.T} y2=${g.T + g.ph}></line>`, over: dots };
  }

  private _table(g: ReturnType<CmChart['_layout']>, visible: boolean) {
    const fmt = this._fmt;
    const cols = [...g.all, ...(g.cmp ? [g.cmp] : [])];
    const stackedTotal = g.stacked && g.all.length > 1;
    const table = html`<table part="table">
      <caption>${this.label}</caption>
      <thead><tr><th scope="col">${this.xLabel}</th>${cols.map((s) => html`<th scope="col">${s.name}</th>`)}${stackedTotal ? html`<th scope="col">${this.t('total')}</th>` : nothing}</tr></thead>
      <tbody>${Array.from({ length: g.n }, (_, i) => html`<tr><th scope="row">${this._when(i)}</th>${cols.map((s) => html`<td>${fmt(s.values[i] ?? 0)}</td>`)}${stackedTotal ? html`<td>${fmt(g.all.reduce((a, s) => a + Math.max(0, s.values[i] ?? 0), 0))}</td>` : nothing}</tr>`)}</tbody>
    </table>`;
    // A table box ignores width and overflow, so the screen-reader copy sits in a clipped block.
    return visible ? table : html`<div class="sr">${table}</div>`;
  }

  render() {
    const g = this._layout();
    const hasData = g.n > 0 && g.all.some((s) => s.values.length);
    if (!hasData) {
      // A named group, not role="img": an image's content is never read, and the "no data" text must be.
      return html`<div part="plot" class="plot ${this.loading ? 'placeholder' : ''}" role="group" aria-label=${this.label} aria-busy=${this.loading ? 'true' : 'false'}>
        ${this.loading ? nothing : html`<svg width=${g.W} height=${g.H} aria-hidden="true"><line class="zero" x1="0" x2=${g.W} y1=${g.H - g.B + 0.5} y2=${g.H - g.B + 0.5}></line></svg><div class="empty">${this.t('empty')}</div>`}
      </div>`;
    }
    const table = this.view === 'table';
    const legend = g.all.length > 1 || g.cmp;
    const box = this.type !== 'line';
    const act = this._active_layer(g);
    return html`
      ${table ? this._table(g, true) : html`<div part="plot" class="plot" tabindex="0" role="group"
          aria-label=${this.t('summary', { label: this.label, first: this._when(0), last: this._when(g.n - 1) })}
          aria-busy=${this.loading ? 'true' : 'false'}
          @pointermove=${this._onPointer} @pointerdown=${this._onPointer} @pointerleave=${this._onLeave}
          @focus=${this._onFocus} @blur=${this._onBlur} @keydown=${this._onKey}>
        ${g.W ? html`<svg width=${g.W} height=${g.H} aria-hidden="true">
          ${g.ticks.map((t, i) => svg`<line class=${t === 0 ? 'zero' : 'grid'} x1=${g.L} x2=${g.W - g.R} y1=${Math.round(g.y(t)) + 0.5} y2=${Math.round(g.y(t)) + 0.5}></line>
            <text x=${g.L - 8} y=${g.y(t).toFixed(2)} text-anchor="end" dominant-baseline="middle">${g.tickText[i]}</text>`)}
          ${act.under}${this._marks(g)}${act.over}${this._xLabels(g)}
        </svg>` : nothing}
        ${this._tip(g)}
      </div>
      ${this._table(g, false)}`}
      <div part="legend" class="foot">
        ${legend ? html`<div class="legend">
          ${g.all.map((s) => html`<button class="item" type="button" aria-pressed=${this._hidden.has(s.index) ? 'false' : 'true'}
              aria-label=${this.t('toggleSeries', { name: s.name })} @click=${() => this._toggle(s)}>
            <i class="key ${box ? 'box' : ''}" style="color:${slotColor(s.slot)}"></i>${s.name}</button>`)}
          ${g.cmp ? html`<span class="item"><i class="key dash" style="color:${slotColor(0)}"></i>${g.cmp.name}</span>` : nothing}
        </div>` : nothing}
        <button class="view" type="button" @click=${() => { this.view = table ? 'chart' : 'table'; }}>${this.t(table ? 'showChart' : 'showTable')}</button>
      </div>
      <div class="sr" aria-live="polite">${this._say}</div>`;
  }
}
define('cm-chart', CmChart);

declare global { interface HTMLElementTagNameMap { 'cm-chart': CmChart } }
