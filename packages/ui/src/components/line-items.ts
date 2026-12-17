import { html, css, nothing, type PropertyValues } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { base, define, focusRing } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import { fromJson } from '../chart-shared.js';
import { formatMoney, moneyWords, mvClass, moneyStyles, MONEY_STRINGS } from '../money.js';
import { computeTotals, countedLines, lineAmount, toNumber, warnUnknownSplit, type InvoiceLine, type InvoiceTotals } from '../invoice.js';
import './icon.js';
// cm-action-menu is in the loader's core, so the saved-items menu adds nothing to a page's first load.
import './action-menu.js';

const strings = defineStrings('lineItems', {
  ...MONEY_STRINGS,
  /** Accessible name of the whole set of lines (rename with `label`). */
  label: 'Line items',
  /** Column heading. */
  item: 'Item and description',
  quantity: 'Qty',
  rate: 'Rate',
  tax: 'Tax',
  discount: 'Discount',
  amount: 'Amount',
  /** Heading of the column of remove buttons (read by screen readers only). */
  actions: 'Actions',
  /** Accessible name of a field: {column} is the column heading, {line} the line number. */
  cell: '{column}, line {line}',
  /** Placeholder of an empty item field. */
  itemPlaceholder: 'Type or pick an item',
  /** Name of the button at the end of the item field (`item-options`) that opens the saved items, and of their menu; read as "{column}, line {line}" (`cell`). */
  chooseSaved: 'Choose a saved item',
  /** Placeholder of the code field (`code-label`, e.g. "HSN/SAC"). */
  codePlaceholder: '{code}',
  /** An option of the tax list: {name} is `tax-label` ("GST"), {rate} the rate ("18%"). */
  taxOption: '{name} {rate}',
  /** What the tax list calls tax (rename with `tax-label`: "VAT", "Tax"). */
  taxName: 'GST',
  /** The add button. */
  add: 'Add line',
  /** Accessible name of a line's remove button. */
  remove: 'Remove line {line}',
  /** The undo toast after a line is removed. */
  removed: 'Line {line} removed',
  /** Validation: quantity empty, not a number, or 0 or less. */
  quantityPositive: 'Quantity must be more than 0',
  /** Validation: rate empty or not a number. */
  rateNumber: 'Rate must be a number',
  /** Validation: discount outside 0 to 100%. */
  discountRange: 'Discount must be between 0 and 100',
  /** Validation: a line with a rate but no item. */
  itemMissing: 'Enter an item',
  /** Validation (`required`): no lines. */
  required: 'Add at least one line',
  /** `readonly`: accessible name of the em dash drawn for the amount of a line whose numbers aren't numbers. */
  amountUnavailable: 'Amount unavailable',
  /** `readonly`: the note under the lines when some hold server text that isn't a number. */
  excluded: {
    one: '{count} line has a value that isn\u2019t a number and is left out of the totals.',
    other: '{count} lines have a value that isn\u2019t a number and are left out of the totals.',
  },
});
declare module '../localize.js' { interface CmStrings { lineItems: typeof strings } }

/** A saved item offered in the item field (`item-options`): picking it fills the line. */
export interface LineItemOption {
  label: string;
  code?: string;
  /** A number, or a string read with a dot decimal ("1200.50"). */
  rate?: number | string;
  /** Tax rate in percent (a number, or a string read with a dot decimal). */
  tax?: number | string;
  description?: string;
}

/** Detail of `cm-change`. */
export interface LineItemsChangeDetail { lines: InvoiceLine[]; totals: InvoiceTotals }

/**
 * One line as edited: the fields keep the text typed, so "1." or "1,50,000" is not rewritten while typing. A number
 * given by the app (in `value`, `lines` or a saved item, also as a dot-decimal string) stays a number until its field
 * is edited: it is shown with the page language's decimal sign ("1,5" in German) and never read back from that text.
 * Other text from the app stays text and is invalid (`text`) until its field is edited.
 */
interface Row {
  key: number;
  id?: string | number;
  item: string;
  description?: string;
  code: string;
  quantity: string | number;
  rate: string | number;
  tax: number;
  discount: string | number;
  /** Number fields holding server text that is not a plain dot decimal ("1.200,50"): invalid until edited. */
  text?: NumField[];
}
type NumField = 'quantity' | 'rate' | 'discount';
type Field = 'item' | 'code' | 'quantity' | 'rate' | 'tax' | 'discount';
type Errors = Partial<Record<Field, 'quantityPositive' | 'rateNumber' | 'discountRange' | 'itemMissing'>>;

type Undoable = (doIt: () => unknown, undoIt: () => unknown, options: { message: string }) => Promise<unknown>;
const DEFAULT_RATES = [0, 5, 12, 18, 28];
let keys = 0;

/** The browser sizes a textarea to its content itself (Chromium 123+, Safari 26+, Firefox); else CmLineItems#fit does. */
const fieldSizing = () => typeof CSS !== 'undefined' && CSS.supports('field-sizing', 'content');
const str = (v: unknown) => (v === null || v === undefined ? '' : String(v));
/**
 * A number from the app (`value`, `lines`, a saved item): a number as given; a string is server data, read only as a
 * plain dot decimal ("1200.50" → 1200.5: Django's JSON encoder writes a Decimal so), whatever the page language.
 * Anything else ("1.200,50", "1,5") stays text, shown as given, so the field says it must be a number instead of
 * guessing at grouping. Typed text is read leniently, in the page language (#num).
 */
const numOrText = (v: unknown): string | number => {
  if (typeof v === 'number' && Number.isFinite(v)) return v;
  const s = typeof v === 'string' ? v.trim() : '';
  return (/^[-+]?\d+(\.\d+)?$/.test(s) ? toNumber(s) : null) ?? str(v);
};
/** A number field has something in it. */
const filled = (v: string | number) => typeof v === 'number' || v.trim() !== '';
/** Lines from JSON or objects, lenient about names (qty, price, hsn). */
function toRows(v: unknown, fallbackTax: number): Row[] {
  const list = typeof v === 'string' ? fromJson<unknown>(v, []) : v;
  return (Array.isArray(list) ? list : []).filter((l) => l && typeof l === 'object').map((l: Record<string, unknown>) => {
    const tax = toNumber(l.tax ?? l.taxRate ?? l.gst);
    const quantity = numOrText(l.quantity ?? l.qty ?? 1), rate = numOrText(l.rate ?? l.price), discount = numOrText(l.discount);
    const nums = { quantity, rate, discount };
    const text = (Object.keys(nums) as NumField[]).filter((f) => typeof nums[f] === 'string' && (nums[f] as string).trim());
    return {
      key: ++keys,
      id: typeof l.id === 'string' || typeof l.id === 'number' ? l.id : undefined,
      item: str(l.item ?? l.label ?? l.name),
      description: typeof l.description === 'string' && l.description ? l.description : undefined,
      code: str(l.code ?? l.hsn ?? l.sac),
      quantity, rate,
      tax: tax ?? fallbackTax,
      discount,
      ...(text.length ? { text } : {}),
    };
  });
}

/**
 * The lines of an invoice or bill, edited in place (since 1.32): item and description (with an HSN/SAC code line when
 * `code-label` is set), quantity, rate, tax rate, an optional discount, and the amount worked out as you type. Add a
 * line with the button or Enter in the last field of the last line; remove one with its bin button (an undo toast
 * brings it back, when cm-toast is registered).
 * With `item-options`, a button at the end of each item field ("Choose a saved item") opens a menu of the saved items
 * (a cm-action-menu: arrows, Home/End, type-ahead, Enter, Esc, focus back on the button); choosing one fills the line
 * (item, code, rate, tax, description). Typing a saved item's exact name fills it too.
 * The item field grows to fit long text (one line to start, words wrapped, never a scrollbar; Enter in it is a new
 * line, submitted as typed), and takes the width the number columns leave, also with `item-options`. In `readonly`
 * the item text wraps.
 *
 * It is a form control: inside a `<form>` it submits the lines as one JSON value under `name`, so a server-rendered
 * page (Django, Rails, PHP) gets them with the rest of the form. Give the starting lines as JSON in `value`. Every
 * change fires `cm-change` with the lines and their totals; point a [cm-totals](#/components/totals) at it with `for`.
 * Events follow the person's edits: setting `lines` or `value` from code does not fire `cm-change`, so a cm-totals
 * following it with `for` keeps the old totals. After setting lines from code, fire the event yourself:
 * ```js
 * lineItems.lines = saved;
 * lineItems.dispatchEvent(new CustomEvent('cm-change', { bubbles: true, detail: { lines: lineItems.lines, totals: lineItems.totals } }));
 * ```
 * or remove `for` from the cm-totals and set its own `lines`.
 * Lines with neither an item nor a rate are left out of the value. `readonly` shows the lines without fields, and,
 * as on a native read-only input, is never invalid (`required` and the line checks apply only while editable).
 * A `readonly` line whose quantity, rate or discount came from the app as text that isn't a plain dot decimal
 * (`"1.200,50"`, `"1,5"`) shows that text as given, an em dash for its amount ("Amount unavailable" to screen
 * readers) and a note under the table, and is left out of the totals: `totals`, and a cm-totals following it. It is
 * still submitted as received: it stays in `lines` and `value` (the form value) with its id and that text unchanged
 * (no `amount`), so a server that syncs lines by id keeps it. A rejected discount shows the Discount column even
 * without `discount`. Nothing is fired for it and the form is still valid:
 * fix the data on the server.
 *
 * Amounts are worked out in whole paise, never floating point (see cm-totals for the rounding rule).
 * @element cm-line-items
 * @fires cm-change - The lines changed (typed, picked, added, removed, undone). `detail: { lines, totals }` (totals on the `supply` basis).
 * @csspart table - The table of lines.
 * @csspart add - The "Add line" button.
 */
export class CmLineItems extends CmLocalizedElement {
  static formAssociated = true;
  static shadowRootOptions = { ...CmLocalizedElement.shadowRootOptions, delegatesFocus: true };

  static properties = {
    name: { reflect: true },
    value: { noAccessor: true },
    taxRates: { attribute: 'tax-rates', converter: { fromAttribute: (v: string | null) => fromJson<unknown>(v, null) } },
    taxLabel: { attribute: 'tax-label', string: 'taxName' },
    codeLabel: { attribute: 'code-label' },
    discount: { type: Boolean, reflect: true },
    itemOptions: { attribute: 'item-options', converter: { fromAttribute: (v: string | null) => fromJson<unknown>(v, []) } },
    currency: {},
    supply: { reflect: true },
    split: {},
    readonly: { type: Boolean, reflect: true },
    disabled: { type: Boolean, reflect: true },
    required: { type: Boolean, reflect: true },
    undo: {},
    label: { string: 'label' },
    _rows: { state: true },
    _touched: { state: true },
    _showAll: { state: true },
  };

  /** Name of the form value: the lines as one JSON string. */
  name = '';
  /** Tax rates offered, in percent (default `[0, 5, 12, 18, 28]`, the GST slabs). A line whose rate isn't listed keeps it. */
  taxRates: number[] | null = null;
  /** What the tax list calls tax: "GST 18%". Default: the built-in string `taxName` ("GST"); set "VAT" or "Tax" elsewhere. */
  taxLabel!: string;
  /** Shows a code field under each item, named and labelled with this text: "HSN/SAC", "SAC", "Item code". Empty: no code. */
  codeLabel = '';
  /** Adds a Discount column: a percentage off quantity × rate. */
  discount = false;
  /** Saved items, offered in a menu at the end of each item field: `[{ "label": "Support hours", "code": "998316", "rate": 1800, "tax": 18 }]`. Choosing one fills the line. */
  itemOptions: LineItemOption[] = [];
  /** ISO 4217 currency code of the rates and amounts (default `INR`). */
  currency = 'INR';
  /**
   * Place of supply for the totals in `cm-change` and `totals`, as on cm-totals: `intra` works tax out as CGST + SGST
   * (each half rounded on its own), `inter` or empty (default) as one tax per rate. Set it to what the page's
   * cm-totals shows, so the totals your app stores are the ones on screen to the paisa.
   */
  supply = '';
  /**
   * How intra-state tax in `cm-change` and `totals` is split into CGST and SGST, as on cm-totals: `equal` (default,
   * each half rounded on its own) or `remainder` (tax rounded per line and summed per rate; CGST half that, rounded,
   * SGST the rest). Set it to the page's cm-totals `split` so the totals your app stores match the ones on screen
   * (a cm-totals following this element with `for` says in the console when they differ). Any other value works as
   * `equal`, with a console warning.
   */
  split: 'equal' | 'remainder' = 'equal';
  /** Shows the lines as text, without fields or buttons (an invoice that was sent). */
  readonly = false;
  /** Disables every field; the lines are not submitted. */
  disabled = false;
  /** The form can't be submitted without at least one line. */
  required = false;
  /** `off` removes a line without the undo toast. Default: a toast with Undo (when cm-toast is registered, as it is with the hosted loader, cdn.js or `@commmerce/ui`). */
  undo = '';
  /** Accessible name of the table. Default: the built-in string `label` ("Line items"). */
  label!: string;

  private _rows: Row[] = [];
  private _touched: ReadonlySet<string> = new Set();
  private _showAll = false;
  #internals = this.attachInternals();
  #default = '';
  #valueSet = false;
  #formDisabled = false;

  /** The lines as JSON (the form value). Set it to replace every line (no `cm-change` is fired; see the class notes). */
  get value(): string { return JSON.stringify(this.lines); }
  set value(v: string) {
    const old = this.value;
    this.#valueSet = true;
    this.#fitAll = true;
    this._rows = toRows(v, this.#defaultTax);
    if (!this._rows.length && !this.readonly) this._rows = [this.#blank()];
    this.requestUpdate('value', old);
  }

  /**
   * The lines, as numbers (lines with neither an item nor a rate are left out). Set it to replace every line (this
   * fires no `cm-change`: dispatch one for a cm-totals that follows with `for`).
   * A `readonly` line whose quantity, rate or discount came as text that isn't a plain dot decimal keeps that field's
   * text exactly as received (a string, so not a number despite the type) and has no `amount`; it is left out of `totals`.
   */
  get lines(): InvoiceLine[] {
    return this._rows.filter((r) => !this.#isBlank(r)).map((r) => {
      // Server text a readonly line can't read stays as received, so it goes back to the server unchanged.
      const keep = this.#excluded(r);
      const num = (f: NumField) => (keep && r.text!.includes(f) ? r[f] as number : this.#val(r, f) ?? 0);
      const line: InvoiceLine = { item: r.item.trim(), quantity: num('quantity'), rate: num('rate'), tax: r.tax };
      if (r.id !== undefined) line.id = r.id;
      if (r.description) line.description = r.description;
      if (this.codeLabel || r.code) line.code = r.code.trim();
      if (this.discount || this.#val(r, 'discount') || (keep && r.text!.includes('discount'))) line.discount = num('discount');
      if (!keep) line.amount = lineAmount(line);
      return line;
    });
  }
  set lines(v: InvoiceLine[]) { this.value = v as unknown as string; }

  /** Totals of the lines: CGST + SGST with `supply="intra"` (split by `split`), else one tax per rate. No round off or TDS (cm-totals adds them). */
  get totals(): InvoiceTotals { return computeTotals(countedLines(this.lines), { supply: this.supply, split: this.split }); }

  get form() { return this.#internals.form; }
  get validity() { return this.#internals.validity; }
  get validationMessage() { return this.#internals.validationMessage; }
  checkValidity() { return this.#internals.checkValidity(); }
  reportValidity() { this._showAll = true; return this.#internals.reportValidity(); }

  formResetCallback() { this.value = this.#default; this._touched = new Set(); this._showAll = false; this.#emit(); }
  formStateRestoreCallback(state: string) { this.value = state; }
  formDisabledCallback(d: boolean) { this.#formDisabled = d; this.requestUpdate(); }

  /** Adds an empty line at the end and puts focus in its item field. */
  addLine() {
    if (this.readonly || this.#isDisabled) return;
    this._rows = [...this._rows, this.#blank()];
    this.#emit();
    this.updateComplete.then(() => this.#focus(this._rows.length - 1, 'item'));
  }

  /** Removes the line at `index` (0-based), with an undo toast unless `undo="off"`. */
  removeLine(index: number) {
    const row = this._rows[index];
    if (!row || this.readonly || this.#isDisabled) return;
    const take = () => {
      this._rows = this._rows.filter((r) => r !== row);
      this.#emit();
      // Focus goes to the remove button of the line that moved up, or the line above, or Add line.
      this.updateComplete.then(() => {
        const n = this._rows.length;
        if (n) this.#focusRemove(Math.min(index, n - 1));
        else this.renderRoot.querySelector<HTMLElement>('.add')?.focus();
      });
    };
    const put = () => {
      if (this._rows.includes(row)) return;
      const rows = [...this._rows];
      rows.splice(Math.min(index, rows.length), 0, row);
      this._rows = rows;
      this.#emit();
      this.updateComplete.then(() => this.#focus(this._rows.indexOf(row), 'item'));
    };
    // undoable() comes from cm-toast (the core registers it): importing toast.js here would cost the loader's first load.
    const undoable = (customElements.get('cm-toast') as unknown as { undoable?: Undoable } | undefined)?.undoable;
    if (this.undo === 'off' || this.#isBlank(row) || !undoable) { take(); return; }
    void undoable(take, put, { message: this.t('removed', { line: index + 1 }) }).catch(() => {});
  }

  static styles = [
    base,
    moneyStyles,
    css`
      :host { display: block; container-type: inline-size; font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14); color: var(--cm-text-default); }
      :host([hidden]) { display: none; }
      table { inline-size: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; }
      th {
        padding: var(--cm-space-8); font-size: var(--cm-font-size-12); line-height: 16px; font-weight: 600; color: var(--cm-text-tertiary);
        text-align: start; white-space: nowrap; border-block-end: var(--cm-border-1) solid var(--cm-border-input);
      }
      td { padding: var(--cm-space-4); vertical-align: top; border-block-end: var(--cm-border-1) solid var(--cm-border-subtle); }
      .num { text-align: end; }
      th.c-qty { inline-size: 88px; }
      th.c-rate { inline-size: 128px; }
      th.c-tax { inline-size: 112px; }
      th.c-disc { inline-size: 96px; }
      th.c-amt { inline-size: 136px; }
      th.c-act { inline-size: 44px; }
      .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; user-select: none; }
      input, select, textarea {
        inline-size: 100%; min-inline-size: 0; block-size: var(--cm-control-height-md); padding: 0 var(--cm-space-8);
        font: inherit; font-size: var(--cm-font-size-14); color: inherit; background: transparent;
        border: var(--cm-border-1) solid transparent; border-radius: var(--cm-radius-sm);
      }
      select { padding-inline-end: var(--cm-space-4); cursor: pointer; }
      /* The item field grows to fit its text, one line to start, words wrapped, never a scrollbar (field-sizing where
         supported, else #fit sets the height). */
      textarea {
        display: block; block-size: auto; min-block-size: var(--cm-control-height-md); resize: none; overflow: hidden;
        field-sizing: content; line-height: var(--cm-line-height-14); white-space: pre-wrap; overflow-wrap: anywhere;
        padding-block: calc((var(--cm-control-height-md) - var(--cm-line-height-14) - 2px) / 2);
      }
      input.num { text-align: end; }
      input::placeholder, textarea::placeholder { color: var(--cm-text-tertiary); }
      @media (hover: hover) { input:hover, select:hover, textarea:hover { border-color: var(--cm-border-subtle); } }
      input:focus-visible, select:focus-visible, textarea:focus-visible { outline: none; border-color: var(--cm-border-strong); background: var(--cm-bg-surface); box-shadow: 0 0 0 1px var(--cm-border-strong); }
      input[aria-invalid='true'], select[aria-invalid='true'], textarea[aria-invalid='true'] { border-color: var(--cm-border-critical); }
      .code { block-size: 32px; font-size: var(--cm-font-size-12); color: var(--cm-text-tertiary); }
      .msg { margin: 0; padding: var(--cm-space-4) var(--cm-space-8) 0; font-size: var(--cm-type-body-xs-size); line-height: var(--cm-type-body-xs-line-height); color: var(--cm-text-critical); }
      .amt { padding-block-start: var(--cm-space-12); padding-inline-end: var(--cm-space-8); font-weight: 600; white-space: nowrap; }
      .text { display: block; padding: var(--cm-space-8); }
      /* Long item text (a retainer line) wraps, and keeps the line breaks it was typed with. */
      .c-item .text { white-space: pre-line; overflow-wrap: anywhere; }
      /* With item-options: the field, then the saved-items menu button at its inline end, on the first line. */
      .item { display: flex; align-items: flex-start; gap: var(--cm-space-4); }
      .item textarea { flex: 1; min-inline-size: 0; }
      .saved { flex: none; }
      .text.sub { padding-block-start: 0; font-size: var(--cm-font-size-12); color: var(--cm-text-tertiary); }
      .lab { display: none; }
      .note { margin: var(--cm-space-8) 0 0; padding-inline: var(--cm-space-8); font-size: var(--cm-type-body-xs-size); line-height: var(--cm-type-body-xs-line-height); color: var(--cm-text-critical); }
      button {
        display: inline-flex; align-items: center; justify-content: center; gap: var(--cm-space-8); font: inherit; color: inherit; cursor: pointer;
        border-radius: var(--cm-radius-sm); background: transparent; border: var(--cm-border-1) solid transparent;
      }
      button:focus-visible { ${focusRing} }
      button:disabled { cursor: default; color: var(--cm-action-disabled-text); }
      .del { inline-size: var(--cm-control-height-md); block-size: var(--cm-control-height-md); color: var(--cm-icon-default); }
      @media (hover: hover) { .del:hover:not(:disabled) { background: var(--cm-bg-hover); color: var(--cm-text-default); } }
      .add {
        margin-block-start: var(--cm-space-12); block-size: var(--cm-control-height-sm); padding: 0 var(--cm-space-12);
        font-size: var(--cm-font-size-13); font-weight: 500; background: var(--cm-bg-surface); border-color: var(--cm-border-input);
      }
      @media (hover: hover) { .add:hover:not(:disabled) { background: var(--cm-bg-hover); } }
      @media (pointer: coarse) {
        input, select, .del { block-size: var(--cm-control-height-touch); font-size: var(--cm-font-size-16); }
        textarea { min-block-size: var(--cm-control-height-touch); font-size: var(--cm-font-size-16); padding-block: calc((var(--cm-control-height-touch) - var(--cm-line-height-14) - 2px) / 2); }
        .del { inline-size: var(--cm-control-height-touch); }
        .add { block-size: var(--cm-control-height-touch); }
      }
      /* Phone (the component 560px wide or less): each line is a block; labels show beside the fields. */
      @container (max-width: 560px) {
        table, tbody { display: block; }
        thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); }
        tr {
          position: relative; display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: var(--cm-space-4) var(--cm-space-8);
          padding-block: var(--cm-space-12); border-block-end: var(--cm-border-1) solid var(--cm-border-subtle);
        }
        td { display: block; padding: 0; border: 0; min-inline-size: 0; }
        /* The item spans the line, leaving room for the remove button in its end corner. */
        td.c-item { grid-column: 1 / -1; padding-inline-end: var(--cm-space-40); }
        td.c-amt { grid-column: 1 / -1; display: flex; align-items: center; justify-content: space-between; gap: var(--cm-space-8); padding-block-start: var(--cm-space-4); padding-inline: var(--cm-space-8); }
        td.c-act { position: absolute; inset-block-start: var(--cm-space-12); inset-inline-end: 0; }
        .lab { display: block; padding-inline: var(--cm-space-8); font-size: var(--cm-font-size-12); line-height: 16px; color: var(--cm-text-tertiary); }
        td.c-amt .lab { padding: 0; }
      }
      @media (forced-colors: active) { input, select, textarea { border-color: CanvasText; } }
    `,
  ];

  connectedCallback() {
    super.connectedCallback();
    if (!this.#valueSet && !this._rows.length) this._rows = this.readonly ? [] : [this.#blank()];
    if (!this.#native) {
      // Watched from every connection, so an element moved in the page (no new render) keeps fitting its width.
      let width = -1;
      this.#resize ??= new ResizeObserver(([e]) => { const w = e.contentRect.width; if (w !== width) { width = w; this.#fit(); } });
      this.#resize.observe(this);
      // A web font that arrives after the first fit wraps the text differently.
      document.fonts?.ready.then(() => { if (this.isConnected) this.#fit(); }, () => {});
    }
  }

  attributeChangedCallback(name: string, old: string | null, value: string | null) {
    super.attributeChangedCallback(name, old, value);
    // The value attribute replaces the lines, and is what form.reset() goes back to (as on <input>).
    if (name === 'value') this.#default = value ?? '';
  }

  firstUpdated() { this.#default ||= this.value; }

  protected willUpdate(changed: PropertyValues) {
    if (changed.has('readonly') && !this.readonly && !this._rows.length) this._rows = [this.#blank()];
    // Columns that come or go change the item fields' width.
    if (['readonly', 'discount', 'codeLabel', 'itemOptions'].some((k) => changed.has(k))) this.#fitAll = true;
    if (changed.has('split')) warnUnknownSplit(this, this.split);
  }

  updated() {
    this.#fitChanged();
    const v = this.value;
    this.#internals.setFormValue(this.#isDisabled ? null : v, v);
    // Read-only lines can't be fixed here, so, as on a native read-only input, they never block the form.
    if (this.readonly) { this.#internals.setValidity({}); return; }
    const errs = this._rows.map((r) => this.#errors(r));
    const first = errs.findIndex((e) => Object.keys(e).length);
    if (first >= 0) {
      const [field, key] = Object.entries(errs[first])[0] as [Field, string];
      this.#internals.setValidity({ customError: true }, this.t(key), this.#field(first, field) ?? undefined);
    } else if (this.required && !this.lines.length) {
      this.#internals.setValidity({ valueMissing: true }, this.t('required'), this.#field(0, 'item') ?? undefined);
    } else this.#internals.setValidity({});
  }

  constructor() {
    super();
    // A failed submit (or reportValidity) shows every message, not only those of fields left after a change.
    this.addEventListener('invalid', () => { this._showAll = true; });
  }

  /**
   * Without `field-sizing: content` (WebKit before 26): sets item fields' heights from their scrollHeight, so each fits
   * its text with no scrollbar. Each write and read is a layout, so only what changed is fitted: the field being typed
   * in (on input); after a render, new fields and those whose text changed (a saved item, an undo); and every field on
   * the first render, when lines are set from code, when columns come or go, when the width changes and when web
   * fonts have loaded (the text wraps differently).
   */
  #fit(list: HTMLTextAreaElement[] = [...this.renderRoot.querySelectorAll('textarea')]) {
    if (this.#native) return;
    for (const t of list) {
      t.style.blockSize = 'auto';
      t.style.blockSize = `${t.scrollHeight + t.offsetHeight - t.clientHeight}px`;
      this.#fitted.set(t, t.value);
    }
  }
  #resize?: ResizeObserver;
  /** Each item field's text when it was last fitted. */
  #fitted = new WeakMap<HTMLTextAreaElement, string>();
  /** Fit every item field after the next render. */
  #fitAll = true;
  #fitChanged() {
    if (this.#native) return;
    const all = [...this.renderRoot.querySelectorAll('textarea')];
    this.#fit(this.#fitAll ? all : all.filter((t) => this.#fitted.get(t) !== t.value));
    this.#fitAll = false;
  }
  /** Checked once per element (tests turn it off to try the fallback). */
  #native = fieldSizing();

  disconnectedCallback() { super.disconnectedCallback(); this.#resize?.disconnect(); }

  get #isDisabled() { return this.disabled || this.#formDisabled; }
  get #rates(): number[] {
    const r = Array.isArray(this.taxRates) ? this.taxRates.map((x) => toNumber(x)).filter((x): x is number => x !== null) : [];
    return r.length ? r : DEFAULT_RATES;
  }
  get #defaultTax() {
    const r = this.#rates;
    return r.includes(18) ? 18 : r[r.length - 1] ?? 0;
  }
  get #decimalComma() { return this.formatNumber(1.5, { numberingSystem: 'latn' }).includes(','); }
  /** A number field's value: a number as given, or the text typed read in the page language (its own digits too). */
  #num(v: string | number) { return typeof v === 'number' ? toNumber(v) : toNumber(v, this.#decimalComma); }
  /** A row's number field: as #num, but server text that wasn't a plain dot decimal is no number until edited. */
  #val(r: Row, f: NumField) { return r.text?.includes(f) ? null : this.#num(r[f]); }
  /**
   * A number field's text: a number as given is written with the page language's decimal sign, without grouping, in
   * Latin digits ("1200,5" in German, "1200.5" in Marathi or Egyptian Arabic), so it can be edited and read back.
   */
  #text(v: string | number) {
    return typeof v === 'number' ? this.formatNumber(v, { useGrouping: false, maximumFractionDigits: 10, numberingSystem: 'latn' }) : v;
  }
  /** A readonly number: in the page language's own digits, as rate and amount are; text that isn't a number as given. */
  #shown(r: Row, f: NumField) {
    const n = this.#val(r, f);
    return n === null ? String(r[f]) : this.formatNumber(n, { maximumFractionDigits: 10 });
  }
  #blank(): Row { return { key: ++keys, item: '', code: '', quantity: '1', rate: '', tax: this.#defaultTax, discount: '' }; }
  #isBlank(r: Row) { return !r.item.trim() && !filled(r.rate); }
  /** A readonly line holding server text that isn't a number: shown and submitted as given, left out of the totals. */
  #excluded(r: Row) { return this.readonly && !!r.text?.length; }

  #errors(r: Row): Errors {
    if (this.#isBlank(r)) return {};
    const e: Errors = {};
    if (!r.item.trim()) e.item = 'itemMissing';
    const q = this.#val(r, 'quantity');
    if (q === null || q <= 0) e.quantity = 'quantityPositive';
    if (this.#val(r, 'rate') === null) e.rate = 'rateNumber';
    if (this.discount && filled(r.discount)) {
      const d = this.#val(r, 'discount');
      if (d === null || d < 0 || d > 100) e.discount = 'discountRange';
    }
    return e;
  }

  #field(index: number, field: Field) {
    return this.renderRoot.querySelector<HTMLElement>(`tbody tr:nth-child(${index + 1}) [data-f="${field}"]`);
  }
  #focus(index: number, field: Field) { this.#field(index, field)?.focus(); }
  #focusRemove(index: number) { this.renderRoot.querySelector<HTMLElement>(`tbody tr:nth-child(${index + 1}) .del`)?.focus(); }

  #emit() {
    this.dispatchEvent(new CustomEvent<LineItemsChangeDetail>('cm-change', { detail: { lines: this.lines, totals: this.totals }, bubbles: true, composed: true }));
  }

  /** Sets a field as typed; an item typed as a saved item's exact name fills the line from it. */
  #set(row: Row, field: Field, value: string, opt?: LineItemOption) {
    const next = { ...row, [field]: field === 'tax' ? (toNumber(value) ?? 0) : value } as Row;
    if (row.text) next.text = row.text.filter((f) => f !== field);
    if (field === 'item') {
      opt ??= this.#options.find((o) => o.label === value);
      if (opt) {
        if (opt.code !== undefined) next.code = String(opt.code);
        const rate = numOrText(opt.rate), tax = toNumber(opt.tax);
        if (typeof rate === 'number') { next.rate = rate; next.text = next.text?.filter((f) => f !== 'rate'); }
        if (tax !== null) next.tax = tax;
        if (opt.description) next.description = opt.description;
      }
    }
    this._rows = this._rows.map((r) => (r === row ? next : r));
    this.#emit();
  }

  get #options(): LineItemOption[] { return Array.isArray(this.itemOptions) ? this.itemOptions.filter((o) => o && o.label) : []; }

  /**
   * The saved-items menu at the end of a line's item field. Its choices are the options by index (labels may repeat);
   * its own cm-select and cm-toggle stay inside: the page hears the line's cm-change, as for typing.
   */
  #saved(row: Row, index: number, options: LineItemOption[]) {
    const name = this.t('cell', { column: this.t('chooseSaved'), line: index + 1 });
    return html`<cm-action-menu class="saved" icon-only icon="chevron-down" align="end" label=${name} ?disabled=${this.#isDisabled}
      .items=${options.map((o, i) => ({ label: o.label, value: String(i), ...(o.code ? { detail: String(o.code) } : {}) }))}
      @cm-toggle=${(e: Event) => e.stopPropagation()}
      @cm-select=${(e: CustomEvent<{ value: string }>) => {
        e.stopPropagation();
        const opt = options[Number(e.detail.value)];
        const now = this._rows.find((r) => r.key === row.key);
        if (opt && now) this.#set(now, 'item', String(opt.label), opt);
      }}></cm-action-menu>`;
  }

  #onKey(e: KeyboardEvent, index: number, field: Field) {
    if (e.key !== 'Enter' || e.isComposing || e.shiftKey || e.altKey || e.ctrlKey || e.metaKey) return;
    const last = this.discount ? 'discount' : 'tax';
    if (index === this._rows.length - 1 && field === last) { e.preventDefault(); this.addLine(); }
  }

  #money(v: number) {
    const m = formatMoney(v, { currency: this.currency ?? '', locale: this.locale }, (n, o) => this.formatNumber(n, o), moneyWords((k, vars) => this.t(k, vars)));
    return html`<span class=${mvClass(m)}>${m.visual}</span>`;
  }

  #rateText(rate: number) { return this.formatNumber(rate / 100, { style: 'percent', maximumFractionDigits: 2 }); }

  #touch(key: number, field: Field) {
    const id = `${key}:${field}`;
    if (!this._touched.has(id)) this._touched = new Set([...this._touched, id]);
  }

  #input(row: Row, index: number, field: Field, column: string, errs: Errors, extra: { num?: boolean; placeholder?: string; mode?: string; options?: LineItemOption[] } = {}) {
    const err = errs[field];
    const shown = err && (this._showAll || this._touched.has(`${row.key}:${field}`));
    const id = `e${row.key}-${field}`;
    const value = row[field] as string | number;
    const msg = shown ? html`<p class="msg" id=${id}>${this.t(err!)}</p>` : nothing;
    // The item grows to fit long text (retainer lines run 120+ characters), also with saved items, which have their
    // own menu button at the field's end. Enter in it is a new line.
    if (field === 'item') {
      const options = extra.options ?? [];
      return html`<div class="item">${this.#textarea(row, index, column, shown, id, value, extra.placeholder)}${options.length ? this.#saved(row, index, options) : nothing}</div>${msg}`;
    }
    return html`<input data-f=${field} class=${extra.num ? 'num' : field === 'code' ? 'code' : ''} .value=${this.#text(value)}
        aria-label=${this.t('cell', { column, line: index + 1 })} placeholder=${extra.placeholder ?? nothing}
        inputmode=${extra.mode ?? nothing} autocomplete="off" ?disabled=${this.#isDisabled}
        aria-invalid=${shown ? 'true' : nothing} aria-describedby=${shown ? id : nothing}
        @input=${(e: Event) => this.#set(row, field, (e.target as HTMLInputElement).value)}
        @blur=${() => this.#touch(row.key, field)}
        @keydown=${(e: KeyboardEvent) => this.#onKey(e, index, field)}>${msg}`;
  }

  /** The item field: a textarea that grows to fit its text. */
  #textarea(row: Row, index: number, column: string, shown: unknown, id: string, value: string | number, placeholder?: string) {
    return html`<textarea data-f="item" rows="1" .value=${str(value)}
      aria-label=${this.t('cell', { column, line: index + 1 })} placeholder=${placeholder ?? nothing}
      autocomplete="off" ?disabled=${this.#isDisabled}
      aria-invalid=${shown ? 'true' : nothing} aria-describedby=${shown ? id : nothing}
      @input=${(e: Event) => { this.#fit([e.target as HTMLTextAreaElement]); this.#set(row, 'item', (e.target as HTMLTextAreaElement).value); }}
      @blur=${() => this.#touch(row.key, 'item')}></textarea>`;
  }

  render() {
    const rows = this._rows;
    const ro = this.readonly;
    const t = { item: this.t('item'), qty: this.t('quantity'), rate: this.t('rate'), tax: this.t('tax'), disc: this.t('discount'), amt: this.t('amount') };
    const rates = this.#rates;
    const options = this.#options;
    const lab = (s: string) => html`<span class="lab" aria-hidden="true">${s}</span>`;
    const excluded = ro ? rows.filter((r) => !this.#isBlank(r) && this.#excluded(r)).length : 0;
    // A rejected discount needs a cell to be seen, so readonly shows the column for it even without `discount`.
    const disc = this.discount || (ro && rows.some((r) => !this.#isBlank(r) && !!r.text?.includes('discount')));
    // Server text in a readonly line is shown as given, never as ₹0.00 or 0%.
    const given = (r: Row, f: NumField, n: (v: number) => unknown) => (r.text?.includes(f) ? String(r[f]) : n(this.#val(r, f) ?? 0));
    return html`
      <table part="table" role="table" aria-label=${this.label} aria-describedby=${excluded ? 'note' : nothing}>
        <thead role="rowgroup"><tr role="row">
          <th role="columnheader" class="c-item">${t.item}</th>
          <th role="columnheader" class="c-qty num">${t.qty}</th>
          <th role="columnheader" class="c-rate num">${t.rate}</th>
          <th role="columnheader" class="c-tax">${t.tax}</th>
          ${disc ? html`<th role="columnheader" class="c-disc num">${t.disc}</th>` : nothing}
          <th role="columnheader" class="c-amt num">${t.amt}</th>
          ${ro ? nothing : html`<th role="columnheader" class="c-act"><span class="sr">${this.t('actions')}</span></th>`}
        </tr></thead>
        <tbody role="rowgroup">
          ${repeat(rows, (r) => r.key, (r, i) => {
            const errs = this.#errors(r);
            const amount = this.#money(lineAmount({ quantity: this.#val(r, 'quantity') ?? 0, rate: this.#val(r, 'rate') ?? 0, discount: this.#val(r, 'discount') ?? 0 }));
            const taxText = this.t('taxOption', { name: this.taxLabel, rate: this.#rateText(r.tax) });
            if (ro) {
              return html`<tr role="row">
                <td role="cell" class="c-item"><span class="text">${r.item}</span>${r.description ? html`<span class="text sub">${r.description}</span>` : nothing}${this.codeLabel && r.code ? html`<span class="text sub">${this.codeLabel} ${r.code}</span>` : nothing}</td>
                <td role="cell" class="c-qty num">${lab(t.qty)}<span class="text">${this.#shown(r, 'quantity')}</span></td>
                <td role="cell" class="c-rate num">${lab(t.rate)}<span class="text">${given(r, 'rate', (n) => this.#money(n))}</span></td>
                <td role="cell" class="c-tax">${lab(t.tax)}<span class="text">${taxText}</span></td>
                ${disc ? html`<td role="cell" class="c-disc num">${lab(t.disc)}<span class="text">${filled(r.discount) ? given(r, 'discount', (n) => this.#rateText(n)) : ''}</span></td>` : nothing}
                <td role="cell" class="c-amt num amt">${lab(t.amt)}${this.#excluded(r) ? html`<span aria-hidden="true">\u2014</span><span class="sr">${this.t('amountUnavailable')}</span>` : amount}</td>
              </tr>`;
            }
            const listed = rates.includes(r.tax) ? rates : [...rates, r.tax].sort((a, b) => a - b);
            return html`<tr role="row">
              <td role="cell" class="c-item">
                ${this.#input(r, i, 'item', t.item, errs, { placeholder: this.t('itemPlaceholder'), options })}
                ${this.codeLabel ? this.#input(r, i, 'code', this.codeLabel, errs, { placeholder: this.t('codePlaceholder', { code: this.codeLabel }) }) : nothing}
              </td>
              <td role="cell" class="c-qty">${lab(t.qty)}${this.#input(r, i, 'quantity', t.qty, errs, { num: true, mode: 'decimal' })}</td>
              <td role="cell" class="c-rate">${lab(t.rate)}${this.#input(r, i, 'rate', t.rate, errs, { num: true, mode: 'decimal' })}</td>
              <!-- .selected (the property): the selected attribute stops counting once the person has picked an option. -->
              <td role="cell" class="c-tax">${lab(t.tax)}<select data-f="tax" aria-label=${this.t('cell', { column: t.tax, line: i + 1 })} ?disabled=${this.#isDisabled}
                  @change=${(e: Event) => this.#set(r, 'tax', (e.target as HTMLSelectElement).value)}
                  @keydown=${(e: KeyboardEvent) => this.#onKey(e, i, 'tax')}>
                ${listed.map((rate) => html`<option value=${rate} .selected=${rate === r.tax}>${this.t('taxOption', { name: this.taxLabel, rate: this.#rateText(rate) })}</option>`)}
              </select></td>
              ${this.discount ? html`<td role="cell" class="c-disc">${lab(t.disc)}${this.#input(r, i, 'discount', t.disc, errs, { num: true, mode: 'decimal', placeholder: '0' })}</td>` : nothing}
              <td role="cell" class="c-amt num amt">${lab(t.amt)}<span>${amount}</span></td>
              <td role="cell" class="c-act"><button class="del" type="button" aria-label=${this.t('remove', { line: i + 1 })} ?disabled=${this.#isDisabled}
                @click=${() => this.removeLine(i)}><cm-icon name="trash" size="16"></cm-icon></button></td>
            </tr>`;
          })}
        </tbody>
      </table>
      ${excluded ? html`<p class="note" id="note">${this.t('excluded', { count: excluded })}</p>` : nothing}
      ${ro ? nothing : html`<button class="add" part="add" type="button" ?disabled=${this.#isDisabled} @click=${() => this.addLine()}><cm-icon name="plus" size="16"></cm-icon>${this.t('add')}</button>`}
    `;
  }
}
define('cm-line-items', CmLineItems);

declare global { interface HTMLElementTagNameMap { 'cm-line-items': CmLineItems } }
