import { html, css, nothing } from 'lit';
import { base, define } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import { formatMoney, moneyWords, mvClass, moneyStyles, toAmount, toneClass, MONEY_STRINGS, type MoneyNotation, type MoneySign, type MoneyTone } from '../money.js';

const strings = defineStrings('amount', {
  ...MONEY_STRINGS,
  /** A foreign amount and its value in the book's currency, as drawn: "$1,200.00 · ₹1,00,320.00". */
  converted: '{original} · {amount}',
  /** The same, read by screen readers. */
  convertedSpoken: '{original}, {amount}',
});
declare module '../localize.js' { interface CmStrings { amount: typeof strings } }

const numberOrNull = { fromAttribute: (v: string | null) => toAmount(v) };

/**
 * An amount of money, formatted for the page language (since 1.32): "₹1,24,500.00" with Indian digit grouping in
 * `en-IN`, "₹12.45 L" or "₹1.20 Cr" in compact notation (other languages get their own short form, "$1.2M"). Tabular
 * numerals, a real minus sign (U+2212) that screen readers hear as "minus", Dr / Cr for ledger balances, and an
 * optional foreign amount before its value in the book's currency ("$1,200.00 · ₹1,00,320.00"). Screen readers always
 * hear the full amount, never "L"; a compact amount shows the full one on hover. It is inline text: put it in a
 * sentence, a table cell or a heading. In a right-to-left page the amount is its own left-to-right run, so the sign
 * stays left of the digits; in a right-to-left language (Arabic, Hebrew, Persian, Urdu) the sign is placed by `Intl`.
 * @element cm-amount
 * @csspart value - The drawn amount.
 */
export class CmAmount extends CmLocalizedElement {
  static properties = {
    value: { converter: numberOrNull },
    currency: {},
    notation: { reflect: true },
    decimals: { converter: numberOrNull },
    sign: {},
    tone: { reflect: true },
    originalValue: { attribute: 'original-value', converter: numberOrNull },
    originalCurrency: { attribute: 'original-currency' },
  };

  /** The amount, a number (`value="-124500.5"`). Commas and spaces in the attribute are ignored. Empty draws nothing. */
  value: number | null = null;
  /** ISO 4217 currency code (default `INR`). Set `currency=""` for a plain number. */
  currency = 'INR';
  /**
   * `standard` (default) writes every digit; `compact` is short: ₹12.45 L and ₹1.20 Cr in `en-IN`, the language's own
   * short form elsewhere ($1.2M). With `sign="drcr"` the amount is always written in full, so "Cr" only ever means credit.
   */
  notation: MoneyNotation = 'standard';
  /** Digits after the decimal point. Default: the currency's own (2 for INR) in full; 2 for lakh and crore, none below a lakh, in compact. */
  decimals: number | null = null;
  /**
   * `auto` (default) draws − before a negative amount; `always` also draws + before a positive one (changes);
   * `never` drops the sign (a column already headed "Money out"); `drcr` writes "Dr" after a positive amount and "Cr"
   * after a negative one, for ledger and party balances (debit-positive, as in accounting). Dr/Cr amounts are always
   * written in full, even with `notation="compact"` (crore is also written Cr).
   */
  sign: MoneySign = 'auto';
  /** Colour: `auto` (default) draws negative amounts in red; `in` green (money received), `out` red (money paid), `none` the text colour. */
  tone: MoneyTone = 'auto';
  /** A foreign amount this value was converted from, e.g. a USD bill. Drawn first: "$1,200.00 · ₹1,00,320.00". Set `original-currency` too. */
  originalValue: number | null = null;
  /** ISO 4217 code of `original-value`, e.g. `USD`. */
  originalCurrency = '';

  static styles = [
    base,
    moneyStyles,
    css`
      :host { display: inline; font-variant-numeric: tabular-nums; white-space: nowrap; }
      .critical { color: var(--cm-text-critical); }
      .success { color: var(--cm-text-success); }
      .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; }
      @media (forced-colors: active) { .critical, .success { color: CanvasText; } }
    `,
  ];

  /** The amount as drawn ("−₹12.45 L"), or '' when there is no value. */
  get text(): string { return this._money()?.visual ?? ''; }

  private _money() {
    const v = toAmount(this.value);
    if (v === null) return null;
    const words = moneyWords((k, vars) => this.t(k, vars));
    const format = (n: number, o?: Intl.NumberFormatOptions) => this.formatNumber(n, o);
    const m = formatMoney(v, { currency: this.currency ?? '', notation: this.notation, decimals: this.decimals, sign: this.sign, locale: this.locale }, format, words);
    const ov = toAmount(this.originalValue);
    if (ov === null || !this.originalCurrency) return m;
    const o = formatMoney(ov, { currency: this.originalCurrency, sign: this.sign === 'drcr' ? 'auto' : this.sign, locale: this.locale }, format, words);
    return {
      ...m,
      visual: this.t('converted', { original: o.visual, amount: m.visual }),
      full: this.t('converted', { original: o.full, amount: m.full }),
      spoken: this.t('convertedSpoken', { original: o.spoken, amount: m.spoken }),
    };
  }

  render() {
    const m = this._money();
    if (!m) return nothing;
    const tip = m.full !== m.visual ? m.full : nothing;
    // The drawn text is hidden from screen readers, which read the full amount with the sign in words instead.
    return html`<span part="value" class="${mvClass(m)} ${toneClass(this.tone, m)}" title=${tip} aria-hidden="true">${m.visual}</span><span class="sr">${m.spoken}</span>`;
  }
}
define('cm-amount', CmAmount);

declare global { interface HTMLElementTagNameMap { 'cm-amount': CmAmount } }
