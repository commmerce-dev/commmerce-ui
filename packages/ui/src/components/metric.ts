import { html, css, nothing } from 'lit';
import { base, define, safeHref } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import './icon.js';
import './skeleton.js';

const strings = defineStrings('metric', {
  /** Read for a rising change. `{change}` is the `change` text, e.g. "+12%". */
  up: 'Up {change}',
  /** Read for a falling change. */
  down: 'Down {change}',
  /** Read for a change that is level. */
  flat: 'No change {change}',
  /** Added when the change is good news (`trend-sentiment`). `{trend}` is the text above. */
  good: '{trend}, good',
  /** Added when the change is bad news. */
  bad: '{trend}, bad',
  /** Announced (politely) while the figure loads. */
  loadingValue: 'Loading {label}',
});
declare module '../localize.js' { interface CmStrings { metric: typeof strings } }

export type MetricTrend = 'up' | 'down' | 'flat';
export type MetricSentiment = 'auto' | 'positive' | 'negative' | 'neutral';
export type MetricEmphasis = 'accent' | 'inverse';

/** A plain number written as text ("1240", "-3.5"): formatted like a number. Anything else is shown as given. */
const PLAIN_NUMBER = /^\s*-?\d+(\.\d+)?\s*$/;

/**
 * One number with its name, for totals and KPIs: "SMB leads 1,240". A large figure in tabular numerals, an optional
 * hint line ("2 past demos need a result") and an optional change ("+12%" with an arrow, coloured by whether it is
 * good news). With `href` the whole tile is one link, e.g. to the list behind the number. Put a row of them in
 * `cm-grid`.
 *
 * A metric draws its own bordered tile. Inside a `cm-card` it sits flush instead (no border, background or padding), so
 * the card is the only box; set `flush` for the same look anywhere else. A tile has 16px padding, like a `compact` card
 * (the card dashboards use) and every card on a phone, so a row of metrics lines up with the cards around it. The figure
 * is 24px, 20px on phones and in a tile 200px wide or less.
 * @element cm-metric
 * @slot hint - A hint with markup (e.g. a bold count), used instead of `hint`. No links or buttons: with `href` the whole tile is already one link.
 */
export class CmMetric extends CmLocalizedElement {
  static properties = {
    label: {},
    value: {
      converter: {
        fromAttribute: (v: string | null) => (v !== null && PLAIN_NUMBER.test(v) ? Number(v) : v ?? ''),
        toAttribute: (v: unknown) => (v === null || v === undefined ? v : String(v)),
      },
    },
    hint: {},
    change: {},
    trend: { reflect: true },
    trendSentiment: { attribute: 'trend-sentiment', reflect: true },
    href: {},
    loading: { type: Boolean, reflect: true },
    flush: { type: Boolean, reflect: true },
    emphasis: { reflect: true },
    _inCard: { state: true },
    _hasHint: { state: true },
  };

  /** What is counted, e.g. "SMB leads". Two to four words. */
  label = '';
  /**
   * The figure. A number (or a plain number in the attribute, `value="1240"`) is formatted for the locale:
   * "1,240", and lakh grouping "12,40,000" in `en-IN`. Any other text ("Rs. 2.4 L", "3 of 5") is shown as given.
   */
  value: number | string = '';
  /** One line under the figure in a quieter colour, e.g. "2 past demos need a result". */
  hint = '';
  /** The change to show, written as you want it read, e.g. "+12%" or "-3 vs last week". */
  change = '';
  /** Direction of `change`: `up`, `down` or `flat`. Adds an arrow and says the direction to screen readers. */
  trend?: MetricTrend;
  /**
   * Whether the change is good news. `auto` (default): up is positive (green), down is negative (red), flat is
   * neutral. Set `negative` when up is bad (more refunds, more overdue tasks), `positive` when down is good.
   */
  trendSentiment: MetricSentiment = 'auto';
  /** Makes the whole tile one link, named by the label and figure, e.g. to the list behind the number. */
  href = '';
  /** Shows a placeholder instead of the figure and announces "Loading <label>" politely. */
  loading = false;
  /**
   * Draws the figure without its own tile (no border, background or padding), to sit inside another box. Metrics inside a
   * `cm-card` are always flush, so a card never holds a card. Since 1.26.
   */
  flush = false;
  /**
   * Makes the tile the one that stands out on a dashboard, with a larger figure. `accent` fills it with the accent colour:
   * the one number the person must act on now, at most one per page. `inverse` fills it black: at most one per page.
   * The change keeps its arrow but not its green or red, so it stays readable on the fill. Ignored when flush. Since 1.33.
   */
  emphasis?: MetricEmphasis;

  private _inCard = false;
  private _hasHint = false;

  static styles = [
    base,
    css`
      /* The host is a size container: a very narrow tile gets the smaller figure, not only a narrow window. */
      :host { display: block; align-self: stretch; min-inline-size: 0; container-type: inline-size; }
      .tile {
        display: flex; flex-direction: column; gap: 4px; block-size: 100%; min-inline-size: 0;
        padding: var(--cm-space-16); color: var(--cm-text-default); text-decoration: none; text-align: start;
        background: var(--cm-bg-surface); border: var(--cm-border-1) solid var(--cm-border-subtle); border-radius: var(--cm-radius-md);
        box-shadow: var(--cm-card-shadow, none); /* set in the v2 look only (1.33) */
      }
      /* Emphasis (1.33): a filled tile with a larger figure. Every text colour on it is the fill's own pair. */
      :host([emphasis='accent']) .tile:not(.flush) { background: var(--cm-accent); border-color: var(--cm-accent); color: var(--cm-text-on-accent); box-shadow: none; --_quiet: var(--cm-text-on-accent); }
      :host([emphasis='inverse']) .tile:not(.flush) { background: var(--cm-bg-dashboard); border-color: var(--cm-bg-dashboard); color: var(--cm-text-on-dark); box-shadow: none; --_quiet: var(--cm-text-on-dark-secondary); }
      :host([emphasis]) .tile:not(.flush) .value { font-size: var(--cm-type-display-size); font-weight: var(--cm-type-display-weight); line-height: var(--cm-type-display-line-height); min-block-size: var(--cm-type-display-line-height); }
      :host([emphasis]) .tile:not(.flush) :is(.hint, .change, .change.positive, .change.negative) { color: var(--_quiet); }
      @media (hover: hover) { :host([emphasis='inverse']) a.tile:not(.flush):hover { border-color: var(--cm-text-on-dark-secondary); } }
      a.tile { cursor: pointer; }
      @media (hover: hover) { a.tile:hover { border-color: var(--cm-border-strong); } }
      /* Flush (inside a card): the card is the box. A linked flush tile underlines its label on hover instead. */
      .tile.flush { padding: 0; background: none; border: 0; border-radius: 0; }
      @media (hover: hover) { a.tile.flush:hover .label { text-decoration: underline; text-underline-offset: 3px; } }
      a.tile:focus-visible { outline: 2px solid var(--cm-border-strong); outline-offset: 2px; }
      .label { font-size: var(--cm-type-body-md-size); font-weight: 500; line-height: var(--cm-type-body-md-line-height); overflow-wrap: anywhere; }
      .value {
        font-size: var(--cm-type-heading-lg-size); font-weight: var(--cm-type-heading-lg-weight); line-height: var(--cm-type-heading-lg-line-height);
        font-variant-numeric: tabular-nums; overflow-wrap: anywhere; min-block-size: var(--cm-type-heading-lg-line-height);
      }
      /* The placeholder sits inside the figure's line box (inline, centred), so the tile is exactly as tall loading as loaded. */
      .value cm-skeleton { display: inline-block; vertical-align: middle; inline-size: 6ch; max-inline-size: 100%; --cm-skeleton-height: 0.9em; }
      .foot { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: var(--cm-space-8); row-gap: 2px; }
      .foot:not(.on) { display: none; }
      /* Baseline-aligned, with the arrow centred out of baseline alignment, so the change text (not the arrow's bottom
         edge) is the box's baseline and lines up with the hint. */
      .change {
        display: inline-flex; align-items: baseline; gap: 2px; font-size: var(--cm-type-body-sm-size); line-height: var(--cm-type-body-sm-line-height); font-weight: 500;
        font-variant-numeric: tabular-nums; color: var(--cm-text-tertiary);
      }
      .change.positive { color: var(--cm-text-success); }
      .change.negative { color: var(--cm-text-critical); }
      .change cm-icon { align-self: center; }
      .change.down cm-icon { transform: rotate(90deg); }
      :host(:dir(rtl)) .change.down cm-icon { transform: rotate(-90deg); }
      .change.flat cm-icon { transform: rotate(180deg); }
      .hint { font-size: var(--cm-type-body-sm-size); line-height: var(--cm-type-body-sm-line-height); color: var(--cm-text-tertiary); overflow-wrap: anywhere; }
      .hint:not(.on) { display: none; }
      .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; }
      /* Every tile in a grid is 640px wide or less, so a 640px container query gave dashboard tiles phone padding (12px)
         beside 24px cards. The padding is now one value; only the figure shrinks, on phones and in very
         narrow tiles. */
      @container (max-width: 200px) { .value { font-size: var(--cm-type-heading-lg-resp-size); } }
      @media (max-width: 640px) { .value { font-size: var(--cm-type-heading-lg-resp-size); } }
      @media (forced-colors: active) { .change { color: CanvasText; } }
    `,
  ];

  connectedCallback() {
    super.connectedCallback();
    this._hasHint = !!this.querySelector(':scope > [slot="hint"]');
    this._inCard = !!this.parentElement?.closest('cm-card');
  }

  /** The figure as shown: a number formatted for the locale, any other text as given. */
  private figure(): string {
    const v = this.value;
    if (v === '' || v === null || v === undefined) return '';
    const n = typeof v === 'number' ? v : PLAIN_NUMBER.test(String(v)) ? Number(v) : NaN;
    return Number.isNaN(n) ? String(v) : this.formatNumber(n);
  }

  private sentiment(): 'positive' | 'negative' | 'neutral' {
    const s = this.trendSentiment;
    if (s === 'positive' || s === 'negative' || s === 'neutral') return s;
    return this.trend === 'up' ? 'positive' : this.trend === 'down' ? 'negative' : 'neutral';
  }

  private renderChange() {
    const trend = this.trend && ['up', 'down', 'flat'].includes(this.trend) ? this.trend : undefined;
    if (!this.change && !trend) return nothing;
    if (!trend) return html`<span class="change neutral" part="change">${this.change}</span>`;
    const sentiment = this.sentiment();
    const said = this.t(trend, { change: this.change }).trim();
    const spoken = sentiment === 'positive' ? this.t('good', { trend: said }) : sentiment === 'negative' ? this.t('bad', { trend: said }) : said;
    // up: the arrow drawn up-and-forward; down: turned a quarter clockwise (mirrored first in RTL, so turned the other way);
    // flat: arrow-left turned half round, which points forward in either direction.
    const icon = trend === 'flat' ? 'arrow-left' : 'arrow-up-right';
    return html`<span class="change ${trend} ${sentiment}" part="change">
      <cm-icon name=${icon} size="16"></cm-icon><span aria-hidden="true">${this.change}</span><span class="sr">${spoken}</span>
    </span>`;
  }

  render() {
    const showHint = this._hasHint || !!this.hint;
    const value = this.loading ? html`<cm-skeleton variant="block"></cm-skeleton>` : this.figure();
    const change = this.renderChange();
    const hasFoot = change !== nothing || showHint;
    const body = html`
      <span class="label" id="label" part="label">${this.label}</span>
      <span class="value" id="value" part="value">${value}</span>
      <span class="foot ${hasFoot ? 'on' : ''}" id="foot" part="footer">
        ${change}
        <span class="hint ${showHint ? 'on' : ''}" part="hint"><slot name="hint" @slotchange=${this.onHintSlot}>${this.hint}</slot></span>
      </span>
    `;
    const status = html`<span class="sr" role="status">${this.loading ? this.t('loadingValue', { label: this.label }) : ''}</span>`;
    const busy = this.loading ? 'true' : nothing;
    const flat = this.flush || this._inCard ? 'flush' : '';
    return safeHref(this.href)
      ? html`<a class="tile ${flat}" part="tile" href=${safeHref(this.href) ?? nothing} aria-labelledby="label value" aria-describedby=${hasFoot ? 'foot' : nothing} aria-busy=${busy}>${body}</a>${status}`
      : html`<div class="tile ${flat}" part="tile" aria-busy=${busy}>${body}</div>${status}`;
  }

  private onHintSlot = (e: Event) => {
    this._hasHint = (e.target as HTMLSlotElement).assignedNodes({ flatten: false }).some((n) => n.nodeType === 1 || n.textContent?.trim());
  };
}
define('cm-metric', CmMetric);

declare global { interface HTMLElementTagNameMap { 'cm-metric': CmMetric } }
