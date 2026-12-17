import { html, css, nothing } from 'lit';
import { base, define, safeHref } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import { finColor, toAmount, type FinKind, type MoneyNotation, type MoneyTone } from '../money.js';
import type { IconName } from '@commmerce/icons';
import './icon.js';
import './amount.js';

const strings = defineStrings('moneyTile', {
  /** Read for a rising change. `{change}` is the `change` text, e.g. "+₹6.84 L". */
  up: 'Up {change}',
  /** Read for a falling change. */
  down: 'Down {change}',
  /** Read for a change that is level. */
  flat: 'No change {change}',
  /** Added when the change is good news (`trend-sentiment`). `{trend}` is the text above. */
  good: '{trend}, good',
  /** Added when the change is bad news. */
  bad: '{trend}, bad',
});
declare module '../localize.js' { interface CmStrings { moneyTile: typeof strings } }

export type MoneyTileTrend = 'up' | 'down' | 'flat';
export type MoneyTileSentiment = 'auto' | 'positive' | 'negative' | 'neutral';

/**
 * A dashboard headline for one kind of money (since 1.32): "Cash in banks ₹40.30 L", with the kind's colour on its top
 * edge and icon chip, an optional change ("+₹6.84 L" with an arrow) and a hint ("5 accounts · updated 9:40"). The amount
 * is a compact `cm-amount` (₹12.45 L, ₹1.20 Cr in `en-IN`); screen readers hear it in full. With `href` the whole tile
 * is one link, to the page behind the number. Put a row of them in `cm-grid min-column-width="160px"`.
 * @element cm-money-tile
 * @slot hint - A hint with markup, used instead of `hint`. No links or buttons: with `href` the whole tile is already one link.
 * @csspart tile - The tile (a link with `href`).
 * @csspart chip - The coloured square behind the icon.
 * @csspart value - The amount.
 */
export class CmMoneyTile extends CmLocalizedElement {
  static properties = {
    label: {},
    value: { converter: { fromAttribute: (v: string | null) => toAmount(v) } },
    currency: {},
    notation: {},
    decimals: { type: Number },
    tone: {},
    kind: { reflect: true },
    icon: {},
    hint: {},
    href: {},
    change: {},
    trend: { reflect: true },
    trendSentiment: { attribute: 'trend-sentiment', reflect: true },
    _hasHint: { state: true },
  };

  /** What the amount is, in two to four words: "Cash in banks", "Owed to you". */
  label = '';
  /** The amount, a number (`value="4030000"`). */
  value: number | null = null;
  /** ISO 4217 currency code (default `INR`). */
  currency = 'INR';
  /** `compact` (default: ₹40.30 L) or `standard` (₹40,30,000.00). */
  notation: MoneyNotation = 'compact';
  /** Digits after the decimal point; default as in `cm-amount` (2 for lakh and crore). */
  decimals?: number;
  /** Colour of the amount, as in `cm-amount`: `auto` (default; negatives red), `in`, `out` or `none`. Use `out` for an overdue total. */
  tone: MoneyTone = 'auto';
  /** The kind of money (`bank`, `card`, `loan`, `invest`, `customer`, `vendor`, `tax`, `people`): colours the top edge and the icon chip with `--cm-fin-<kind>`. */
  kind?: FinKind;
  /** System icon in the chip before the label, e.g. `building` for banks, `credit-card` for cards. */
  icon?: IconName;
  /** One quieter line under the amount, e.g. "5 accounts · updated 9:40" or "₹5.54 L overdue". */
  hint = '';
  /** Makes the whole tile one link, named by the label and the amount. */
  href = '';
  /** The change to show, written as it should read, e.g. "+₹6.84 L" or "-3%". */
  change = '';
  /** Direction of `change`: `up`, `down` or `flat`. Adds an arrow and says the direction to screen readers. */
  trend?: MoneyTileTrend;
  /** Whether the change is good news. `auto` (default): up is positive, down negative. Set `negative` when up is bad (card dues, money you owe). */
  trendSentiment: MoneyTileSentiment = 'auto';

  private _hasHint = false;

  static styles = [
    base,
    css`
      /* Stretched in a grid row, so tiles with and without a two-line hint are the same height. */
      :host { display: block; align-self: stretch; min-inline-size: 0; container-type: inline-size; }
      .tile {
        --_c: var(--cm-border-subtle);
        display: flex; flex-direction: column; gap: var(--cm-space-4); block-size: 100%; min-inline-size: 0;
        padding: var(--cm-space-16); color: var(--cm-text-default); text-decoration: none; text-align: start;
        background: var(--cm-bg-surface); border: var(--cm-border-1) solid var(--cm-border-subtle); border-radius: var(--cm-radius-md);
        border-block-start: 3px solid var(--_c);
      }
      a.tile { cursor: pointer; }
      @media (hover: hover) { a.tile:hover { border-color: var(--cm-border-strong); border-block-start-color: var(--_c); } }
      a.tile:focus-visible { outline: 2px solid var(--cm-border-strong); outline-offset: 2px; }
      .lab { display: flex; align-items: center; gap: var(--cm-space-8); min-inline-size: 0; color: var(--cm-text-tertiary); font-size: var(--cm-font-size-13); line-height: 18px; }
      .label { overflow-wrap: anywhere; }
      .chip {
        flex: none; display: inline-grid; place-items: center; inline-size: 24px; block-size: 24px; border-radius: var(--cm-radius-sm);
        color: var(--_c); background: color-mix(in srgb, var(--_c) 14%, transparent);
      }
      .value {
        font-size: var(--cm-type-heading-lg-size); font-weight: var(--cm-type-heading-lg-weight); line-height: var(--cm-type-heading-lg-line-height);
        font-variant-numeric: tabular-nums; overflow-wrap: anywhere;
      }
      .foot { display: flex; flex-wrap: wrap; align-items: baseline; column-gap: var(--cm-space-8); row-gap: 2px; }
      .foot:not(.on) { display: none; }
      .change {
        display: inline-flex; align-items: baseline; gap: 2px; font-size: var(--cm-font-size-12); line-height: 16px; font-weight: 500;
        font-variant-numeric: tabular-nums; color: var(--cm-text-tertiary);
      }
      .change.positive { color: var(--cm-text-success); }
      .change.negative { color: var(--cm-text-critical); }
      .change cm-icon { align-self: center; }
      .change.down cm-icon { transform: rotate(90deg); }
      :host(:dir(rtl)) .change.down cm-icon { transform: rotate(-90deg); }
      .change.flat cm-icon { transform: rotate(180deg); }
      .hint { font-size: var(--cm-font-size-12); line-height: 16px; color: var(--cm-text-tertiary); overflow-wrap: anywhere; }
      .hint:not(.on) { display: none; }
      .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; user-select: none; }
      @container (max-width: 200px) { .value { font-size: var(--cm-type-heading-lg-resp-size); } }
      @media (max-width: 640px) { .value { font-size: var(--cm-type-heading-lg-resp-size); } }
      @media (forced-colors: active) { .tile { border-block-start-color: CanvasText; } .change { color: CanvasText; } }
      @media print { .tile { break-inside: avoid; } }
    `,
  ];

  connectedCallback() {
    super.connectedCallback();
    this._hasHint = !!this.querySelector(':scope > [slot="hint"]');
  }

  private _sentiment(): 'positive' | 'negative' | 'neutral' {
    const s = this.trendSentiment;
    if (s === 'positive' || s === 'negative' || s === 'neutral') return s;
    return this.trend === 'up' ? 'positive' : this.trend === 'down' ? 'negative' : 'neutral';
  }

  private _change() {
    const trend = this.trend && ['up', 'down', 'flat'].includes(this.trend) ? this.trend : undefined;
    if (!this.change && !trend) return nothing;
    if (!trend) return html`<span class="change neutral" part="change">${this.change}</span>`;
    const sentiment = this._sentiment();
    const said = this.t(trend, { change: this.change }).trim();
    const spoken = sentiment === 'positive' ? this.t('good', { trend: said }) : sentiment === 'negative' ? this.t('bad', { trend: said }) : said;
    // As in cm-metric: up is the arrow drawn up-and-forward, down that arrow turned a quarter, flat arrow-left turned half round.
    return html`<span class="change ${trend} ${sentiment}" part="change">
      <cm-icon name=${trend === 'flat' ? 'arrow-left' : 'arrow-up-right'} size="16"></cm-icon><span aria-hidden="true">${this.change}</span><span class="sr">${spoken}</span>
    </span>`;
  }

  private _onHintSlot = (e: Event) => {
    this._hasHint = (e.target as HTMLSlotElement).assignedNodes({ flatten: false }).some((n) => n.nodeType === 1 || n.textContent?.trim());
  };

  render() {
    const color = finColor(this.kind);
    const showHint = this._hasHint || !!this.hint;
    const change = this._change();
    const hasFoot = change !== nothing || showHint;
    const amount = toAmount(this.value);
    const body = html`
      <span class="lab">
        ${this.icon ? html`<span class="chip" part="chip" aria-hidden="true"><cm-icon name=${this.icon} size="16"></cm-icon></span>` : nothing}
        <span class="label" id="label" part="label">${this.label}</span>
      </span>
      <span class="value" id="value" part="value">${amount === null ? nothing : html`<cm-amount .value=${amount} currency=${this.currency ?? ''} notation=${this.notation} .decimals=${this.decimals ?? null} tone=${this.tone}></cm-amount>`}</span>
      <span class="foot ${hasFoot ? 'on' : ''}" id="foot" part="footer">
        ${change}
        <span class="hint ${showHint ? 'on' : ''}" part="hint"><slot name="hint" @slotchange=${this._onHintSlot}>${this.hint}</slot></span>
      </span>`;
    const style = color ? `--_c:${color}` : nothing;
    const href = safeHref(this.href);
    return href
      ? html`<a class="tile" part="tile" style=${style} href=${href} aria-labelledby="label value" aria-describedby=${hasFoot ? 'foot' : nothing}>${body}</a>`
      : html`<div class="tile" part="tile" style=${style}>${body}</div>`;
  }
}
define('cm-money-tile', CmMoneyTile);

declare global { interface HTMLElementTagNameMap { 'cm-money-tile': CmMoneyTile } }
