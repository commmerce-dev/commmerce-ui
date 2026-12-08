import { html, svg, css, nothing } from 'lit';
import { base, define, focusRing } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import { CHART_SLOTS, slotColor, fromJson, num, formatterFor, type ChartFormat } from '../chart-shared.js';

const strings = defineStrings('donutChart', {
  /** The ring's accessible name: {label} is the chart's `label`, {total} the sum. */
  summary: '{label}: {total} in all. Use the arrow keys to read each part.',
  /** Read when the arrow keys reach a part: {name}, {value} and {share} ("38%"). */
  part: '{name}: {value}, {share}',
  /** Name of the part that sums everything past `max-segments`. */
  other: 'Other',
  /** Shown in the ring when every value is 0. */
  empty: 'No data',
});
declare module '../localize.js' { interface CmStrings { donutChart: typeof strings } }

/** One part of the whole. `color` pins a colour slot (1-8) so it matches the same thing in other charts. */
export interface DonutSegment { name: string; value: number; color?: number }

const toSegments = (v: unknown): DonutSegment[] => (Array.isArray(v) ? v : [])
  .filter((s) => s && typeof s === 'object')
  .map((s: { name?: unknown; value?: unknown; color?: unknown }) => ({ name: String(s.name ?? ''), value: Math.max(0, num(s.value)), color: s.color == null ? undefined : num(s.color) }));

/**
 * Parts of one whole, as a ring with the total in the middle and a list of every part with its value and share
 * (since 1.27.0): sales by channel, orders by payment method. Up to 6 parts by default (`max-segments`); the rest
 * fold into "Other". Pass the parts largest first. Pointing at a part, or reaching it with the arrow keys, shows its
 * value in the middle. For change over time use `cm-chart`; for a long ranked list use `cm-bar-list`.
 * @element cm-donut-chart
 * @cssprop --cm-donut-size - Diameter of the ring (default 160px).
 * @csspart ring - The ring and the figure in its middle.
 * @csspart legend - The list of parts.
 */
export class CmDonutChart extends CmLocalizedElement {
  static properties = {
    segments: { converter: { fromAttribute: (v: string | null) => toSegments(fromJson(v, [])) } },
    label: {},
    centerLabel: { attribute: 'center-label' },
    format: {},
    currency: {},
    maxSegments: { type: Number, attribute: 'max-segments' },
    _active: { state: true },
    _say: { state: true },
  };

  /** The parts, largest first: `[{ "name": "Online store", "value": 42000 }]`. In HTML, JSON in the attribute. */
  segments: DonutSegment[] = [];
  /** What the whole is, e.g. "Sales by channel, this month". Names the ring for screen readers. */
  label = '';
  /** Short caption under the total in the middle, e.g. "Orders". */
  centerLabel = '';
  /** How values read: `number` (default), `currency` (set `currency`) or `percent` (percentage points). */
  format: ChartFormat = 'number';
  /** ISO currency code for `format="currency"`, e.g. "INR". */
  currency = '';
  /** Most parts drawn (default 6, at most 8); the rest sum into "Other". */
  maxSegments = 6;

  private _active = -1;
  private _say = '';

  static styles = [
    base,
    css`
      :host { display: block; }
      .wrap { display: flex; flex-wrap: wrap; align-items: center; gap: var(--cm-space-24); }
      .ring { position: relative; flex: none; width: var(--cm-donut-size, 160px); height: var(--cm-donut-size, 160px); border-radius: var(--cm-radius-full); outline: none; }
      .ring:focus-visible { ${focusRing} }
      svg { display: block; width: 100%; height: 100%; transform: rotate(-90deg); }
      circle { fill: none; stroke-width: 12; transition: opacity var(--cm-duration-fast) var(--cm-easing-standard); }
      .track { stroke: var(--cm-border-subtle); }
      .dim { opacity: 0.3; }
      .center { position: absolute; inset: 0; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center; padding: var(--cm-space-24); pointer-events: none; }
      .center b { font-size: var(--cm-font-size-20); line-height: var(--cm-line-height-20, 28px); font-weight: 600; overflow-wrap: anywhere; }
      .center span { font-size: var(--cm-font-size-12); line-height: 16px; color: var(--cm-text-tertiary); overflow: hidden; text-overflow: ellipsis; max-width: 100%; white-space: nowrap; }
      ul { flex: 1 1 200px; min-width: 0; list-style: none; margin: 0; padding: 0; display: grid; gap: var(--cm-space-4); }
      li {
        display: grid; grid-template-columns: 12px minmax(0, 1fr) auto auto; align-items: center; gap: var(--cm-space-8);
        min-height: 32px; padding-inline: var(--cm-space-8); border-radius: var(--cm-radius-sm);
        font-size: var(--cm-font-size-13); line-height: 18px;
      }
      li.on { background: var(--cm-bg-hover); }
      .key { width: 12px; height: 12px; border-radius: var(--cm-radius-xs); }
      .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .value { font-variant-numeric: tabular-nums; font-weight: 500; text-align: end; }
      .share { font-variant-numeric: tabular-nums; color: var(--cm-text-tertiary); font-size: var(--cm-font-size-12); min-width: 40px; text-align: end; }
      .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
      @media (prefers-reduced-motion: reduce) { circle { transition: none; } }
      @media (forced-colors: active) { .key { forced-color-adjust: none; } }
    `,
  ];

  /** The parts as drawn: zero parts dropped, the tail past `max-segments` summed into "Other". */
  private get _parts() {
    const list = toSegments(this.segments).filter((s) => s.value > 0);
    const max = Math.min(CHART_SLOTS, Math.max(2, Math.floor(this.maxSegments) || 6));
    const parts = list.map((s, i) => ({ ...s, slot: s.color && s.color >= 1 && s.color <= CHART_SLOTS ? s.color : i + 1 }));
    if (parts.length <= max) return parts;
    const kept = parts.slice(0, max - 1);
    kept.push({ name: this.t('other'), value: parts.slice(max - 1).reduce((a, s) => a + s.value, 0), slot: 0 });
    return kept;
  }

  private get _fmt() { return formatterFor((n, o) => this.formatNumber(n, o), this.format, this.currency); }
  private _share(v: number, total: number) { return this.formatNumber(total ? v / total : 0, { style: 'percent', maximumFractionDigits: 1 }); }

  private _onKey = (e: KeyboardEvent) => {
    const n = this._parts.length;
    if (!n) return;
    const a = this._active;
    // Nothing active yet (-1): forward keys start at the first part, back keys at the last.
    const next = { ArrowRight: a + 1, ArrowDown: a + 1, ArrowLeft: a < 0 ? n - 1 : a - 1, ArrowUp: a < 0 ? n - 1 : a - 1, Home: 0, End: n - 1 }[e.key];
    if (e.key === 'Escape') { if (a >= 0) { this._active = -1; e.stopPropagation(); } return; }
    if (next === undefined) return;
    e.preventDefault();
    this._active = (next + n) % n;
    const p = this._parts[this._active], total = this._parts.reduce((s, x) => s + x.value, 0);
    this._say = this.t('part', { name: p.name, value: this._fmt(p.value), share: this._share(p.value, total) });
  };

  render() {
    const parts = this._parts, fmt = this._fmt;
    const total = parts.reduce((a, s) => a + s.value, 0);
    const R = 42, C = 2 * Math.PI * R;
    // A 2px surface gap between parts at the default size (viewBox units are 100 across).
    const gap = parts.length > 1 ? 1.25 : 0;
    let at = 0;
    const arcs = parts.map((p, i) => {
      const len = (p.value / total) * C;
      const dash = Math.max(0.01, len - gap);
      const c = svg`<circle cx="50" cy="50" r=${R} class=${this._active >= 0 && this._active !== i ? 'dim' : ''}
        style="stroke:${slotColor(p.slot)}" stroke-dasharray="${dash.toFixed(3)} ${C.toFixed(3)}" stroke-dashoffset=${(-at).toFixed(3)}
        @pointerenter=${() => { this._active = i; }}></circle>`;
      at += len;
      return c;
    });
    const a = parts[this._active];
    return html`<div class="wrap">
      <div part="ring" class="ring" tabindex=${total ? '0' : '-1'} role="group"
          aria-label=${this.t('summary', { label: this.label, total: fmt(total) })}
          @keydown=${this._onKey} @blur=${() => { this._active = -1; this._say = ''; }}
          @pointerleave=${() => { this._active = -1; }}>
        <svg viewBox="0 0 100 100" aria-hidden="true"><circle class="track" cx="50" cy="50" r=${R}></circle>${total ? arcs : nothing}</svg>
        <div class="center" aria-hidden="true">
          ${total ? html`<b>${fmt(a ? a.value : total)}</b><span>${a ? a.name : this.centerLabel}</span>` : html`<span>${this.t('empty')}</span>`}
        </div>
      </div>
      ${total ? html`<ul part="legend" aria-label=${this.label}>
        ${parts.map((p, i) => html`<li class=${this._active === i ? 'on' : ''} @pointerenter=${() => { this._active = i; }} @pointerleave=${() => { this._active = -1; }}>
          <i class="key" style="background:${slotColor(p.slot)}" aria-hidden="true"></i>
          <span class="name">${p.name}</span><span class="value">${fmt(p.value)}</span><span class="share">${this._share(p.value, total)}</span>
        </li>`)}
      </ul>` : nothing}
      <div class="sr" aria-live="polite">${this._say}</div>
    </div>`;
  }
}
define('cm-donut-chart', CmDonutChart);

declare global { interface HTMLElementTagNameMap { 'cm-donut-chart': CmDonutChart } }
