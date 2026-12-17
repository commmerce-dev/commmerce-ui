import { html, css, nothing, type PropertyValues } from 'lit';
import { base, define } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import { fromJson } from '../chart-shared.js';
import { formatMoney, moneyWords, mvClass, moneyStyles, toAmount, MONEY_STRINGS } from '../money.js';
import { computeTotals, countedLines, splitMode, toNumber, warnUnknownSplit, type InvoiceLine, type InvoiceTotals } from '../invoice.js';

const strings = defineStrings('totals', {
  ...MONEY_STRINGS,
  /** Accessible name of the block (rename with `label`). */
  label: 'Totals',
  subtotal: 'Sub total',
  /** A line's tax with no supply set, or with `tax-label`: {name} is "Tax" or the label, {rate} "18%". */
  taxLine: '{name} {rate}',
  /** The word for tax when neither `supply` nor `tax-label` is set. */
  tax: 'Tax',
  /** Intra-state supply (India): central GST, half the rate. */
  cgst: 'CGST {rate}',
  /** Intra-state supply: state GST, the other half. */
  sgst: 'SGST {rate}',
  /** Inter-state supply: integrated GST. */
  igst: 'IGST {rate}',
  /** With several tax rates, under each tax line: what it is worked out on. */
  on: 'on {amount}',
  roundOff: 'Round off',
  total: 'Total',
  /** `tds-rate` on an invoice: {rate} "10%", {section} the `tds-label` in brackets (" (194J)") or "". */
  tdsCustomer: 'Customer will hold TDS {rate}{section}',
  /** `tds-by="you"`, on a bill: you hold the TDS. */
  tdsYou: 'You will hold TDS {rate}{section}',
  /** The bracketed TDS section. */
  section: ' ({label})',
  /** After TDS on an invoice. */
  receive: 'You will receive',
  /** After TDS on a bill. */
  pay: 'You will pay',
  /** Announced (politely, once the numbers settle) when the total changes. */
  announce: 'Total {amount}',
});
declare module '../localize.js' { interface CmStrings { totals: typeof strings } }

/**
 * The totals of an invoice or bill (since 1.32): sub total, tax, round off, total, and what the customer holds back as
 * TDS. Indian GST is split by place of supply: `supply="intra"` shows CGST and SGST (half the rate each),
 * `supply="inter"` IGST, one line per rate, with the amount it is worked out on when there are several rates.
 * Elsewhere, set `tax-label` ("VAT") for one tax line per rate.
 *
 * Point it at a [cm-line-items](#/components/line-items) with `for="<its id>"` and it follows every edit; or give it
 * `lines` (JSON, the same shape), or a `subtotal` and `tax-rate` (a server-rendered page that has the numbers).
 * With `for` it updates on the line items' `cm-change`, which follows the person's edits only: setting the line
 * items' `lines` or `value` from code fires nothing, so dispatch the event after doing so:
 * ```js
 * lineItems.lines = saved;
 * lineItems.dispatchEvent(new CustomEvent('cm-change', { bubbles: true, detail: { lines: lineItems.lines, totals: lineItems.totals } }));
 * ```
 * or leave `for` off and set this element's `lines` (while `for` is set, the followed lines win over `lines`).
 *
 * Every amount is worked out in whole paise, never floating point: tax per rate on the sum of the lines at that rate,
 * rounded to the paisa (half away from zero); CGST and SGST each half the rate, rounded on their own, so they are equal
 * (or, with `split="remainder"`, CGST half the per-line tax, SGST the rest);
 * TDS on the sub total (before GST); `round` rounds the total to the rupee and shows the difference as Round off,
 * drawn in the text colour even when it is negative (it is routine; screen readers still hear "minus").
 * Screen readers hear a changed total once the typing stops (one polite live region, inside the component).
 * @element cm-totals
 * @csspart total - The total row.
 */
export class CmTotals extends CmLocalizedElement {
  static properties = {
    for: { reflect: true },
    lines: { converter: { fromAttribute: (v: string | null) => fromJson<unknown>(v, null) } },
    subtotal: { converter: { fromAttribute: (v: string | null) => toAmount(v) } },
    taxRate: { attribute: 'tax-rate', converter: { fromAttribute: (v: string | null) => toAmount(v) } },
    supply: { reflect: true },
    split: {},
    taxLabel: { attribute: 'tax-label' },
    tdsRate: { attribute: 'tds-rate', converter: { fromAttribute: (v: string | null) => toAmount(v) } },
    tdsLabel: { attribute: 'tds-label' },
    tdsBy: { attribute: 'tds-by' },
    round: { type: Boolean, reflect: true },
    currency: {},
    label: { string: 'label' },
    _followed: { state: true },
    _said: { state: true },
  };

  /** Id of a cm-line-items (in the same document or shadow root) to follow. Its lines win over `lines` and `subtotal`. */
  for = '';
  /** The lines, as cm-line-items gives them: `[{ "quantity": 3, "rate": 33.33, "tax": 18 }]` (`discount` optional). */
  lines: Pick<InvoiceLine, 'quantity' | 'rate' | 'tax' | 'discount'>[] | null = null;
  /** Without lines: the sub total (before tax). */
  subtotal: number | null = null;
  /** Without lines: the tax rate on `subtotal`, in percent. */
  taxRate: number | null = null;
  /** Place of supply, for Indian GST: `intra` (same state: CGST + SGST) or `inter` (another state, or export: IGST). Empty: one "Tax" line per rate. */
  supply: '' | 'intra' | 'inter' = '';
  /**
   * How intra-state tax is split into CGST and SGST. `equal` (default): each is half the rate on the sum of the lines at
   * that rate, rounded on its own, so they are equal. `remainder`: tax is rounded per line and summed per rate; CGST is
   * half that sum, rounded, and SGST the rest, so the two can differ by a paisa. IGST and TDS are not affected. A
   * `for`-linked cm-totals uses its own `split`, not the cm-line-items'; it warns in the console when the two differ.
   * Any other value works as `equal`, with a console warning.
   */
  split: 'equal' | 'remainder' = 'equal';
  /** Name of the tax for one line per rate, e.g. "VAT" or "Sales tax"; overrides `supply`. */
  taxLabel = '';
  /** TDS rate in percent, held on the sub total: adds "Customer will hold TDS 10%" and "You will receive". */
  tdsRate: number | null = null;
  /** The TDS section, shown in brackets: `194J`. */
  tdsLabel = '';
  /** Who holds the TDS: `customer` (default; an invoice) or `you` (a bill: "You will hold TDS", "You will pay"). */
  tdsBy: 'customer' | 'you' = 'customer';
  /** Rounds the total to the nearest rupee and shows a Round off line. */
  round = false;
  /** ISO 4217 currency code (default `INR`). */
  currency = 'INR';
  /** Accessible name of the block. Default: the built-in string `label` ("Totals"). */
  label!: string;

  private _followed: InvoiceLine[] | null = null;
  private _said = '';
  #target: Element | null = null;
  #timer?: ReturnType<typeof setTimeout>;
  #lastTotal: number | null = null;
  // A followed cm-line-items' lines are numbers, except a readonly line it couldn't read (its text kept): left out.
  #onChange = (e: Event) => { this.#setFollowed((e as CustomEvent<{ lines: InvoiceLine[] }>).detail?.lines); };
  #setFollowed(lines: InvoiceLine[] | undefined | null) { this._followed = Array.isArray(lines) ? countedLines(lines) : null; }

  static styles = [
    base,
    moneyStyles,
    css`
      :host { display: block; font-size: var(--cm-font-size-13); line-height: 18px; color: var(--cm-text-default); }
      :host([hidden]) { display: none; }
      dl { margin: 0; display: flex; flex-direction: column; font-variant-numeric: tabular-nums; }
      .row { display: flex; justify-content: space-between; align-items: baseline; gap: var(--cm-space-16); padding-block: var(--cm-space-4); }
      dt { color: var(--cm-text-tertiary); min-inline-size: 0; }
      dd { margin: 0; text-align: end; white-space: nowrap; }
      .on { display: block; font-size: var(--cm-font-size-12); line-height: 16px; }
      .sub dt, .net dt { color: var(--cm-text-default); }
      .net dd { font-weight: 600; }
      .total { margin-block-start: var(--cm-space-8); padding-block-start: var(--cm-space-12); border-block-start: var(--cm-border-1) solid var(--cm-border-input); font-size: var(--cm-font-size-18); line-height: 26px; font-weight: 600; }
      .total dt { color: var(--cm-text-default); }
      .neg { color: var(--cm-text-critical); }
      .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; user-select: none; }
      @media (forced-colors: active) { .neg { color: CanvasText; } }
    `,
  ];

  connectedCallback() {
    super.connectedCallback();
    this.#follow();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#unfollow();
    clearTimeout(this.#timer);
  }

  protected willUpdate(changed: PropertyValues) {
    if (changed.has('for') && this.isConnected) this.#follow();
    if (changed.has('split')) warnUnknownSplit(this, this.split);
  }

  /** The split the warning was last given for ("mine/theirs"), so each difference is said once. */
  #splitWarned = '';
  /**
   * A followed cm-line-items with another `split` stores totals in its cm-change and `totals` that differ from the
   * ones shown (by a paisa of CGST/SGST): say so in the console.
   */
  #checkSplit() {
    const t = this.#target as (Element & { split?: unknown }) | null;
    if (!t || t.localName !== 'cm-line-items' || !('split' in t)) return;
    const mine = splitMode(this.split), theirs = splitMode(t.split);
    const pair = mine === theirs ? '' : `${mine}/${theirs}`;
    if (pair === this.#splitWarned) return;
    this.#splitWarned = pair;
    if (pair) console.warn(`cm-totals: split="${mine}" differs from split="${theirs}" on the cm-line-items it follows (#${this.for}), so the totals in the line items\u2019 cm-change and \`totals\` can differ from the ones shown by a paisa. Set the same split on both.`, this);
  }

  #unfollow() {
    this.#target?.removeEventListener('cm-change', this.#onChange);
    this.#target = null;
  }

  #follow() {
    this.#unfollow();
    this._followed = null;
    if (!this.for) return;
    const root = this.getRootNode() as Document | ShadowRoot;
    const el = root.getElementById?.(this.for) ?? null;
    if (!el) {
      // Rendered after this element (later in the page, or by a framework): look again once the page has it.
      requestAnimationFrame(() => { if (this.isConnected && !this.#target && this.for) this.#follow(); });
      return;
    }
    this.#target = el;
    el.addEventListener('cm-change', this.#onChange);
    const read = () => { if (this.#target === el) this.#setFollowed((el as unknown as { lines?: InvoiceLine[] }).lines); };
    if ('lines' in el) read();
    else customElements.whenDefined(el.localName).then(read, () => {});
  }

  /** The totals shown, worked out from the lines (or `subtotal` and `tax-rate`). */
  get totals(): InvoiceTotals {
    const supply = this.taxLabel ? '' : this.supply;
    const opts = { supply, split: this.split, round: this.round, tdsRate: toNumber(this.tdsRate) };
    const given = this._followed ?? (Array.isArray(this.lines) ? this.lines : null);
    if (given) {
      const lines = given.filter((l) => l && typeof l === 'object').map((l) => ({
        quantity: toNumber(l.quantity) ?? 0, rate: toNumber(l.rate) ?? 0, tax: toNumber(l.tax) ?? 0, discount: toNumber(l.discount) ?? 0,
      }));
      return computeTotals(lines, opts);
    }
    const sub = toAmount(this.subtotal);
    return computeTotals(sub === null ? [] : [{ quantity: 1, rate: sub, tax: toAmount(this.taxRate) ?? 0 }], opts);
  }

  #money(v: number) {
    return formatMoney(v, { currency: this.currency ?? '', locale: this.locale }, (n, o) => this.formatNumber(n, o), moneyWords((k, vars) => this.t(k, vars)));
  }

  /** An amount; negative ones are drawn in the critical tone unless `tone` is false (Round off is routine, never red). */
  #amount(v: number, tone = true) {
    const m = this.#money(v);
    return m.spoken === m.visual ? html`<span class=${mvClass(m)}>${m.visual}</span>`
      : html`<span class="${mvClass(m)} ${m.negative && tone ? 'neg' : ''}" aria-hidden="true">${m.visual}</span><span class="sr">${m.spoken}</span>`;
  }

  /** A rate as a percentage; rates have 2 decimals, so half of one (CGST, SGST) can have 3 (0.125% of the 0.25% slab). */
  #pct(rate: number, digits = 2) { return this.formatNumber(rate / 100, { style: 'percent', maximumFractionDigits: digits }); }

  /** "on ₹1,000.00": the translated string around the amount, which is #amount's (isolated run, spoken form, `neg`). */
  #on(taxable: number) {
    const [before, after = ''] = this.t('on', { amount: '\uE000' }).split('\uE000');
    return html`<span class="on">${before}${this.#amount(taxable)}${after}</span>`;
  }

  updated() {
    this.#checkSplit();
    // One polite message per pause: typing a quantity digit by digit is announced once, with the final total.
    const total = this.totals.total;
    if (this.#lastTotal === null) { this.#lastTotal = total; return; }
    if (total === this.#lastTotal) return;
    this.#lastTotal = total;
    clearTimeout(this.#timer);
    this.#timer = setTimeout(() => { this._said = this.t('announce', { amount: this.#money(total).spoken }); }, 1000);
  }

  render() {
    const t = this.totals;
    const several = t.taxes.filter((x) => x.rate).length > 1;
    const generic = this.taxLabel || (this.supply !== 'intra' && this.supply !== 'inter') ? (this.taxLabel || this.t('tax')) : '';
    const row = (label: unknown, value: unknown, cls = '') => html`<div class="row ${cls}" part=${cls === 'total' ? 'total' : nothing}><dt>${label}</dt><dd>${value}</dd></div>`;
    const taxRows = t.taxes.filter((x) => x.rate).flatMap((x) => {
      const on = several ? this.#on(x.taxable) : nothing;
      if (generic) return [row(html`${this.t('taxLine', { name: generic, rate: this.#pct(x.rate) })}${on}`, this.#amount(x.tax))];
      if (this.supply === 'intra') {
        const half = this.#pct(x.rate / 2, 3);
        return [row(html`${this.t('cgst', { rate: half })}${on}`, this.#amount(x.cgst ?? 0)), row(html`${this.t('sgst', { rate: half })}${on}`, this.#amount(x.sgst ?? 0))];
      }
      return [row(html`${this.t('igst', { rate: this.#pct(x.rate) })}${on}`, this.#amount(x.tax))];
    });
    const tdsRate = toNumber(this.tdsRate);
    const you = this.tdsBy === 'you';
    const section = this.tdsLabel ? this.t('section', { label: this.tdsLabel }) : '';
    return html`<div role="group" aria-label=${this.label}><dl>
        ${row(this.t('subtotal'), this.#amount(t.subtotal), 'sub')}
        ${taxRows}
        ${this.round ? row(this.t('roundOff'), this.#amount(t.roundOff, false), 'round') : nothing}
        ${row(this.t('total'), this.#amount(t.total), 'total')}
        ${tdsRate ? html`${row(this.t(you ? 'tdsYou' : 'tdsCustomer', { rate: this.#pct(tdsRate), section }), this.#amount(-t.tds))}${row(this.t(you ? 'pay' : 'receive'), this.#amount(t.net), 'net')}` : nothing}
      </dl></div>
      <div class="sr" role="status" aria-live="polite">${this._said}</div>`;
  }
}
define('cm-totals', CmTotals);

declare global { interface HTMLElementTagNameMap { 'cm-totals': CmTotals } }
