import { LitElement, html, css, nothing } from 'lit';
import { live } from 'lit/directives/live.js';
import { base, define, nextId } from '../base.js';
import { fieldStyles } from '../field.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import { FieldValidity } from '../validation.js';

const strings = defineStrings('codeField', {
  /** The visible label (the group's accessible name) when `label` is not set. */
  label: 'Verification code',
  /** Accessible name of each box of a digits-only code. */
  digit: 'Digit {position} of {length}',
  /** Accessible name of each box with `alphanumeric`. */
  character: 'Character {position} of {length}',
  /** Validation: `required` and empty. */
  required: 'Enter the code.',
  /** Validation: only some boxes are filled. */
  incomplete: 'Enter all {length} digits.',
  /** Validation with `alphanumeric`: only some boxes are filled. */
  incompleteCharacters: 'Enter all {length} characters.',
  /** Announced when pasted text has characters a code can't have (letters in a digits-only code, symbols). */
  pasteRefused: 'That isn\'t a {length}-digit code. Nothing was pasted.',
  /** The same with `alphanumeric`. */
  pasteRefusedCharacters: 'That isn\'t a {length}-character code. Nothing was pasted.',
});
declare module '../localize.js' { interface CmStrings { codeField: typeof strings } }

/** Separators people paste or type inside codes ("123 456", "123-456"), dropped before checking. */
const SEPARATORS = /[\s\-‐-―−._]/g;

/**
 * A one-time code in separate boxes: the code a merchant or customer gets by SMS, WhatsApp or email to sign in,
 * confirm a payout or verify a phone number. 6 boxes by default (4 to 8 with `length`), digits only unless
 * `alphanumeric`. Phones offer the code from the SMS above the keyboard (`autocomplete="one-time-code"`, numeric
 * keyboard). Typing moves to the next box, Backspace goes back, the arrow keys move, and a pasted or autofilled
 * code fills every box (spaces and dashes are dropped; text with other characters is refused). Fires `cm-complete`
 * when every box is filled. Participates in native forms as one value under `name`. Since 1.28.0.
 *
 * Security: the code is never written to an attribute (`value` is a property only) or logged. Checking it is the
 * server's job: limit tries per code, account and IP address, expire codes after a few minutes, accept each code
 * once, and answer the same way for unknown accounts. Show the server's answer in `error`.
 * @element cm-code-field
 * @fires input - When a box changes. Read `value`.
 * @fires cm-complete - When the last empty box is filled, by typing, pasting or autofill. `detail.value` is the code; submit it.
 * @csspart box - Each box.
 */
export class CmCodeField extends CmLocalizedElement {
  static formAssociated = true;
  static shadowRootOptions = { ...LitElement.shadowRootOptions, delegatesFocus: true };
  static properties = {
    label: { string: 'label' },
    labelHidden: { type: Boolean, attribute: 'label-hidden', reflect: true },
    helpText: { attribute: 'help-text' },
    error: { reflect: true },
    name: { reflect: true },
    value: { attribute: false },
    length: { type: Number, reflect: true },
    alphanumeric: { type: Boolean, reflect: true },
    masked: { type: Boolean, reflect: true },
    required: { type: Boolean, reflect: true },
    disabled: { type: Boolean, reflect: true },
    _said: { state: true },
  };

  /** What the code is, as the group's name: "Code sent to +91 98xxx xx210". Default: the built-in string `label` ("Verification code"). */
  label!: string;
  /** Keeps the label for screen readers only, when the heading above already says it. */
  labelHidden = false;
  /** One sentence under the boxes: where the code was sent and how long it lasts. */
  helpText = '';
  /** The server's answer, e.g. "That code is wrong or has expired." or "Too many tries, try again in 10 minutes." */
  error = '';
  /** Form field name. */
  name = '';
  /**
   * The code typed so far (property only, never an attribute, so it can't leak into the page's HTML). Setting it
   * keeps only allowed characters, up to `length`.
   */
  value = '';
  /** How many boxes: 4 to 8. Default 6. */
  length = 6;
  /** Allows letters as well as digits (shown in capitals). The phone keyboard is then the text one. */
  alphanumeric = false;
  /** Hides what is typed, like a password, for codes that act as a PIN. */
  masked = false;
  /** Blocks form submission while empty. */
  required = false;
  /** Blocks interaction. A disabled `<fieldset>` also disables it without changing this property, as on native inputs; style it with `:disabled`. */
  disabled = false;

  private _said = '';
  #cells: string[] = [];
  #internals = this.attachInternals();
  #v = new FieldValidity(this, this.#internals, () => this.#focusBox(this.#cursor));
  #id = nextId('cm-code');

  static styles = [
    base,
    fieldStyles,
    css`
      :host { display: block; container-type: inline-size; }
      .sr { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
      .row { display: flex; min-width: 0; }
      /* Codes read left to right in every language, so the boxes keep that order (and the arrow keys with them);
         in right-to-left pages the row still starts at the right edge. */
      .boxes { display: flex; gap: var(--cm-space-8); direction: ltr; min-width: 0; }
      .box {
        flex: 0 1 48px; min-width: 0; inline-size: 48px; block-size: 52px; padding: 0; text-align: center;
        font: inherit; font-size: var(--cm-font-size-20); line-height: var(--cm-line-height-20); font-weight: 600; font-variant-numeric: tabular-nums;
        color: var(--cm-text-default); caret-color: var(--cm-text-default);
        background: var(--cm-bg-surface); border: var(--cm-border-1) solid var(--cm-border-input); border-radius: var(--cm-radius-sm); outline: none; box-shadow: var(--cm-field-shadow, none);
      }
      @media (hover: hover) { .box:hover:not(:disabled):not(:focus) { border-color: var(--cm-border-strong); } }
      .box:focus { border-color: var(--cm-border-strong); box-shadow: 0 0 0 1px var(--cm-border-strong); }
      .box:disabled { background: var(--cm-bg-input-filled); color: var(--cm-text-secondary); border-color: var(--cm-border-subtle); cursor: not-allowed; }
      :host([error]:not([error=''])) .box, :host([data-cm-invalid]) .box { border-color: var(--cm-border-critical); }
      @container (max-width: 360px) { .boxes { gap: var(--cm-space-4); } }
    `,
  ];

  /** Boxes, clamped to 4–8. */
  get #n() { const n = Math.round(Number(this.length)); return Number.isFinite(n) ? Math.min(8, Math.max(4, n)) : 6; }
  #allowed(ch: string) { return this.alphanumeric ? /^[0-9A-Za-z]$/.test(ch) : /^[0-9]$/.test(ch); }
  /** Only allowed characters, capitals, up to `length`. */
  #clean(text: string) { return [...String(text ?? '')].filter((c) => this.#allowed(c)).join('').toUpperCase().slice(0, this.#n); }
  /** What each box holds. A box emptied in the middle stays empty; `value` is the filled boxes in order. */
  get #chars(): string[] { return Array.from({ length: this.#n }, (_, i) => this.#cells[i] ?? ''); }
  /** The box that takes the next character: the first empty one, else the last. */
  get #cursor() { const i = this.#chars.indexOf(''); return i < 0 ? this.#n - 1 : i; }
  /** The furthest box the arrows reach: one past the last filled box. */
  get #reach() { const c = this.#chars; let last = -1; c.forEach((x, i) => { if (x) last = i; }); return Math.min(this.#n - 1, last + 1); }

  get form() { return this.#internals.form; }
  get validity() { return this.#internals.validity; }
  get validationMessage() { return this.#internals.validationMessage; }
  checkValidity() { return this.#internals.checkValidity(); }
  reportValidity() { return this.#v.report(() => this.#internals.reportValidity()); }
  formResetCallback() { this.value = ''; this.#cells = []; this.error = ''; this._said = ''; this.#v.reset(); }
  // A disabled <fieldset> is kept apart from the author's `disabled` (as on native inputs), so re-enabling the fieldset
  // re-enables the field. Writing it to `disabled` reflected the attribute, which kept the element disabled for good.
  #formDisabled = false;
  get #isDisabled() { return this.disabled || this.#formDisabled; }
  formDisabledCallback(disabled: boolean) {
    this.#formDisabled = disabled;
    this.requestUpdate();
    // Also called for the element's own `disabled` attribute while Lit reflects it, after render(): an update
    // requested then is dropped (Lit ignores requests until the update is done), so ask again once it is over.
    queueMicrotask(() => this.requestUpdate());
  }

  /** Clears every box and moves focus to the first, e.g. after the server refused the code. */
  clear() {
    this.value = '';
    this.#cells = [];
    this.updateComplete.then(() => this.#focusBox(0));
  }

  willUpdate() {
    const clean = this.#clean(this.value);
    if (clean !== this.value) this.value = clean;
    // A value set by the app (or a new length) fills the boxes from the first.
    if (clean !== this.#chars.join('') || this.#cells.length !== this.#n) this.#cells = Array.from({ length: this.#n }, (_, i) => clean[i] ?? '');
  }

  updated() {
    this.#internals.setFormValue(this.value || null);
    const first = this.#boxes()[0];
    const n = this.#n;
    if (this.error) this.#internals.setValidity({ customError: true }, this.error, first);
    else if (this.required && !this.value) this.#internals.setValidity({ valueMissing: true }, this.t('required'), first);
    else if (this.value && this.value.length < n) this.#internals.setValidity({ tooShort: true }, this.t(this.alphanumeric ? 'incompleteCharacters' : 'incomplete', { length: n }), first);
    else this.#internals.setValidity({});
    this.#v.sync();
  }

  #boxes() { return [...this.renderRoot.querySelectorAll<HTMLInputElement>('.box')]; }
  #focusBox(i: number) {
    const box = this.#boxes()[Math.max(0, Math.min(this.#n - 1, i))];
    if (!box) return;
    box.focus();
    box.select();
  }

  /** Writes characters from box `from` on (or from the first box for a whole code), then moves on. */
  #fill(text: string, from: number) {
    const n = this.#n;
    const start = text.length >= n ? 0 : from;
    const chars = this.#chars;
    for (let k = 0; k < text.length && start + k < n; k++) chars[start + k] = text[k];
    this.#commit(chars, Math.min(n - 1, start + text.length));
  }

  /** New box contents. Fires `input`, and `cm-complete` when every box has just been filled. */
  #commit(chars: string[], focus: number) {
    const was = this.value;
    const wasWhole = !this.#chars.includes('');
    this.#cells = chars;
    const next = chars.join('');
    this._said = '';
    if (next !== was) {
      this.value = next;
      this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    }
    this.requestUpdate();
    this.updateComplete.then(() => {
      this.#focusBox(Math.min(focus, this.#cursor));
      if (!wasWhole && !chars.includes('')) {
        this.dispatchEvent(new CustomEvent('cm-complete', { detail: { value: next }, bubbles: true, composed: true }));
      }
    });
  }

  #onInput(e: Event, i: number) {
    e.stopPropagation(); // our own `input` follows, once the value is known
    const box = e.target as HTMLInputElement;
    const prev = this.#chars[i];
    let text = box.value.replace(SEPARATORS, '');
    if (!text) { const chars = this.#chars; chars[i] = ''; this.#commit(chars, i); return; }
    if (![...text].every((c) => this.#allowed(c))) { box.value = prev; return; } // a character a code can't have
    text = text.toUpperCase();
    // Typed next to the character already in the box (the caret wasn't on it): keep only the new one.
    if (prev && text.length > 1 && text.length < this.#n && text.includes(prev)) text = text.replace(prev, '') || prev;
    this.#fill(text, i);
  }

  #onPaste(e: ClipboardEvent, i: number) {
    e.preventDefault();
    const text = (e.clipboardData?.getData('text') ?? '').replace(SEPARATORS, '');
    if (!text) return;
    if (![...text].every((c) => this.#allowed(c))) {
      this._said = this.t(this.alphanumeric ? 'pasteRefusedCharacters' : 'pasteRefused', { length: this.#n });
      return;
    }
    this.#fill(text.toUpperCase().slice(0, this.#n), i);
  }

  #onKey(e: KeyboardEvent, i: number) {
    if (e.altKey || e.ctrlKey || e.metaKey || e.isComposing) return;
    const chars = this.#chars;
    switch (e.key) {
      case 'Backspace':
        e.preventDefault();
        if (chars[i]) { chars[i] = ''; this.#commit(chars, i); }
        else if (i > 0) { chars[i - 1] = ''; this.#commit(chars, i - 1); }
        return;
      case 'Delete':
        e.preventDefault();
        if (chars[i]) { chars[i] = ''; this.#commit(chars, i); }
        return;
      case 'ArrowLeft': e.preventDefault(); this.#focusBox(i - 1); return;
      case 'ArrowRight': e.preventDefault(); this.#focusBox(Math.min(i + 1, this.#reach)); return;
      case 'Home': e.preventDefault(); this.#focusBox(0); return;
      case 'End': e.preventDefault(); this.#focusBox(this.#reach); return;
      default:
        // A character a code can't have never reaches the box.
        if (e.key.length === 1 && !this.#allowed(e.key) && e.key.replace(SEPARATORS, '') !== '') e.preventDefault();
    }
  }

  #onFocus(i: number) {
    // Boxes fill in order: a tap on a later box lands on the first empty one.
    const box = this.#boxes()[i];
    if (i > this.#reach) { this.#focusBox(this.#cursor); return; }
    box?.select();
  }

  render() {
    const n = this.#n;
    const chars = this.#chars;
    const message = this.#v.message;
    const labelId = `${this.#id}-label`;
    const describedBy = [message && `${this.#id}-err`, this.helpText && `${this.#id}-help`].filter(Boolean).join(' ') || nothing;
    const cursor = this.#cursor;
    return html`<div class="field">
      <span class="label ${this.labelHidden ? 'sr' : ''}" id=${labelId} part="label">${this.label}${this.required ? html`<span class="req" aria-hidden="true">*</span>` : nothing}</span>
      <div class="row">
        <div class="boxes" role="group" aria-labelledby=${labelId} aria-describedby=${describedBy}>
          ${chars.map((c, i) => html`<input class="box" part="box" type=${this.masked ? 'password' : 'text'}
            inputmode=${this.alphanumeric ? 'text' : 'numeric'} autocomplete="one-time-code"
            autocapitalize=${this.alphanumeric ? 'characters' : 'off'} autocorrect="off" spellcheck="false"
            enterkeyhint=${i === n - 1 ? 'done' : 'next'} tabindex=${i === cursor ? '0' : '-1'}
            aria-label=${this.t(this.alphanumeric ? 'character' : 'digit', { position: i + 1, length: n })}
            aria-invalid=${message ? 'true' : nothing} ?disabled=${this.#isDisabled}
            .value=${live(c)}
            @input=${(e: Event) => this.#onInput(e, i)} @paste=${(e: ClipboardEvent) => this.#onPaste(e, i)}
            @keydown=${(e: KeyboardEvent) => this.#onKey(e, i)} @focus=${() => this.#onFocus(i)}
            @change=${(e: Event) => e.stopPropagation()} />`)}
        </div>
      </div>
      <span class="sr" role="status">${this._said}</span>
      ${message ? html`<p class="error" id="${this.#id}-err" role="alert">${message}</p>` : nothing}
      ${this.helpText ? html`<p class="help" id="${this.#id}-help">${this.helpText}</p>` : nothing}
    </div>`;
  }
}
define('cm-code-field', CmCodeField);

declare global { interface HTMLElementTagNameMap { 'cm-code-field': CmCodeField } }
