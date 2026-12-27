import { LitElement, html, css, nothing } from 'lit';
import { live } from 'lit/directives/live.js';
import { base, define, nextId, afterDispatch, safeHref } from '../base.js';
import { fieldStyles } from '../field.js';
import { CmLocalizedElement, defineStrings, formatDate } from '../localize.js';
import { FieldValidity } from '../validation.js';

const strings = defineStrings('textField', {
  /** Validation message when `required` and empty. */
  required: 'Fill in this field.',
  /** Validation: a date or time before `min`. `{min}` is the min in the page language, e.g. "16 Nov 2026, 3:30 pm". */
  rangeUnderflow: 'Enter {min} or later.',
  /** Validation: a date or time after `max`. */
  rangeOverflow: 'Enter {max} or earlier.',
  /** Validation: a number below `min`. */
  numberUnderflow: 'Enter {min} or more.',
  /** Validation: a number above `max`. */
  numberOverflow: 'Enter {max} or less.',
  /** Validation: a value off the `step`. `{lower}` and `{upper}` are the nearest allowed values. */
  stepMismatch: 'Enter a valid value. The two nearest are {lower} and {upper}.',
  /** Validation, `type="time"`: the time is only partly filled in. */
  badTime: 'Enter a complete time.',
  /** Validation, `type="datetime-local"`: the date and time are only partly filled in. */
  badDateTime: 'Enter a complete date and time.',
  /** Validation, `type="email"`: the text isn't an email address (1.13.1). */
  badEmail: 'Enter an email address like name@example.com.',
  /** Validation, `type="url"`: the text isn't a full web address (1.13.1). */
  badUrl: 'Enter a web address like https://example.com.',
  /** Validation, `type="number"`: the text isn't a number (1.13.1). */
  badNumber: 'Enter a number.',
  /** Validation: the value doesn't match `pattern` and there is no `pattern-message` (1.14). */
  pattern: 'Enter a value in the requested format.',
  /** Validation: shorter than `minlength` (1.14). `{min}` is the minimum. */
  tooShort: 'Enter at least {min} characters.',
  /** Validation: longer than `maxlength`, for a value set by code (typing stops at the maximum) (1.14). */
  tooLong: 'Enter {max} characters or fewer.',
});
declare module '../localize.js' { interface CmStrings { textField: typeof strings } }

/** Input types that block implicit submission (HTML standard): a form with two of them and no submit button doesn't submit on Enter. */
const TEXT_LIKE = /^(text|search|url|tel|email|password|date|month|week|time|datetime-local|number)$/;

/**
 * Labelled single- or multi-line input. Participates in native forms.
 * `type="date"`, `"time"` and `"datetime-local"` use the browser's own picker; their values are ISO and local
 * (`yyyy-mm-dd`, `hh:mm`, `yyyy-mm-ddThh:mm`), with no time zone.
 * @element cm-text-field
 * @fires input - On every keystroke (bubbles, composed).
 * @fires change - When the value is committed.
 */
export class CmTextField extends CmLocalizedElement {
  static formAssociated = true;
  static shadowRootOptions = { ...LitElement.shadowRootOptions, delegatesFocus: true };
  static properties = {
    label: {},
    hint: {},
    helpText: { attribute: 'help-text' },
    error: { reflect: true },
    name: { reflect: true },
    value: {},
    placeholder: {},
    type: {},
    multiline: { type: Boolean },
    rows: { type: Number },
    required: { type: Boolean, reflect: true },
    disabled: { type: Boolean, reflect: true },
    readonly: { type: Boolean, reflect: true },
    autocomplete: {},
    inputMode: { attribute: 'inputmode' },
    size: { reflect: true },
    min: {},
    max: {},
    step: {},
    pattern: {},
    patternMessage: { attribute: 'pattern-message' },
    minLength: { type: Number, attribute: 'minlength' },
    maxLength: { type: Number, attribute: 'maxlength' },
  };

  /** Visible label above the box. Required for accessibility unless the field has an aria-label. */
  label = '';
  /** Lowercase bracketed note after the label, e.g. "points earned per rupee spent". */
  hint = '';
  /** One sentence under the box in text-tertiary. */
  helpText = '';
  /** Error message; turns the border critical and sets aria-invalid. */
  error = '';
  /** Form field name. */
  name = '';
  /** Current value. Updated on every keystroke. */
  value = '';
  /** Example input, shown in text-tertiary. Never a substitute for the label. */
  placeholder = '';
  /**
   * Native input type. Ignored when `multiline`. `time` and `datetime-local` (since 1.2) give the browser's time and
   * date-and-time pickers; their value is local time without a time zone, `hh:mm` and `yyyy-mm-ddThh:mm`.
   */
  type: 'text' | 'email' | 'number' | 'password' | 'search' | 'tel' | 'url' | 'date' | 'time' | 'datetime-local' = 'text';
  /** Renders a resizable textarea. */
  multiline = false;
  /** Visible rows when `multiline`. */
  rows = 4;
  /** Shows a red asterisk and blocks form submission while empty. */
  required = false;
  /** Blocks interaction. A disabled `<fieldset>` also disables it without changing this property, as on native inputs; style it with `:disabled`. */
  disabled = false;
  /** Shows the value on the filled background; the value is still submitted. */
  readonly = false;
  /** Native autocomplete hint, e.g. `email`, `postal-code`. */
  autocomplete?: string;
  /**
   * Which on-screen keyboard phones open: `email`, `url`, `tel`, `numeric`, `decimal`, `search` or `text`, passed to the
   * inner input. Use it with `type="text"` when your own check replaces the browser's (for example an email rule that
   * matches your server), so the box still opens the right keyboard. Since 1.15.
   */
  inputMode = '';
  /** `small`: a 32px box with a 13px label, for toolbars, filter rows and filter panels. Default: a 40px box (since 1.6, owner standard; was 36px). On touch screens both are 44px. */
  size: 'default' | 'medium' | 'small' = 'default';
  /**
   * Lowest allowed value for `number`, `date`, `time` and `datetime-local`, in the value's format (`2026-11-16T15:30`
   * for `datetime-local`). The browser's picker doesn't offer earlier dates; an earlier value makes the field invalid.
   */
  min?: string;
  /** Highest allowed value for `number`, `date`, `time` and `datetime-local`, in the value's format. */
  max?: string;
  /**
   * Allowed steps from `min`, as on a native input: a number for `number`, days for `date`, seconds for `time` and
   * `datetime-local` (`900` = 15 minutes; under 60 shows seconds). `any` allows every value.
   */
  step?: string;
  /**
   * A regular expression the whole value must match, as on a native input (`[0-9]{6}` for a 6-digit PIN). An empty
   * value is left to `required`. Say what's expected in `pattern-message`. Since 1.14.
   */
  pattern?: string;
  /** The message when the value doesn't match `pattern`, e.g. "Enter the 6-digit PIN.". Since 1.14. */
  patternMessage = '';
  /** Fewest characters allowed (an empty value is left to `required`). Since 1.14. */
  minLength?: number;
  /** Most characters allowed: typing stops there, and a longer value set by code is invalid. Since 1.14. */
  maxLength?: number;

  #internals = this.attachInternals();
  #v = new FieldValidity(this, this.#internals);
  #id = nextId('cm-tf');
  #defaultValue = '';

  static styles = [
    base,
    fieldStyles,
    css`
      :host { display: block; }
      .input {
        width: 100%; height: var(--_cm-field-h); padding: 0 var(--_cm-field-pad);
        font: inherit; font-size: var(--_cm-field-font); line-height: var(--cm-line-height-14); color: var(--cm-text-default);
        background: var(--cm-bg-surface); border: var(--cm-border-1) solid var(--cm-border-input);
        border-radius: var(--cm-radius-sm); outline: none; box-shadow: var(--cm-field-shadow, none);
      }
      textarea.input { height: auto; min-height: var(--_cm-field-h); padding: var(--cm-space-8) var(--_cm-field-pad); resize: vertical; }
      .input::placeholder { color: var(--cm-text-tertiary); }
      /* Hover (1.6): the outline darkens; focus adds the 2px ring. */
      @media (hover: hover) { .input:hover:not(:disabled):not(:read-only):not(:focus) { border-color: var(--cm-border-strong); } }
      .input:focus { border-color: var(--cm-border-strong); box-shadow: 0 0 0 1px var(--cm-border-strong); }
      .input:read-only, .input:disabled { background: var(--cm-bg-input-filled); }
      .input:disabled { color: var(--cm-text-secondary); border-color: var(--cm-border-subtle); cursor: not-allowed; }
      :host([error]:not([error=''])) .input, :host([data-cm-invalid]) .input { border-color: var(--cm-border-critical); }
    `,
  ];

  connectedCallback() {
    super.connectedCallback();
    // The default (what form.reset() restores) is taken on the first connect only, like a native field's default:
    // taking it again when the element is moved would make reset() restore the edited value.
    if (!this.hasUpdated) this.#defaultValue = this.value;
    else this.#watchForm();
  }

  get form() { return this.#internals.form; }
  get validity() { return this.#internals.validity; }
  get validationMessage() { return this.#internals.validationMessage; }
  checkValidity() { this.#validate(); return this.#internals.checkValidity(); }
  reportValidity() { this.#validate(); return this.#v.report(() => this.#internals.reportValidity()); }

  /** Back/forward and session restore: the value the field had (the browser keeps it as the form state). */
  formStateRestoreCallback(state: string | File | FormData | null) { if (typeof state === 'string' && !this.#private) this.value = state; }
  /**
   * Passwords and `autocomplete="off"` fields (also through their form) are never kept for Back or session restore,
   * as with a native input (review P6).
   */
  get #private() {
    const ac = (this.autocomplete ?? '').trim().toLowerCase();
    return this.type === 'password' || ac === 'off' || (!ac && this.#internals.form?.getAttribute('autocomplete')?.trim().toLowerCase() === 'off');
  }

  formResetCallback() {
    this.value = this.#defaultValue;
    this.#committed = this.value;
    this.#edited = false;
    this.error = '';
    this.#v.reset();
  }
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

  override willUpdate(changed: Map<PropertyKey, unknown>) {
    super.willUpdate(changed);
    // A value the app sets (clearing an add-item field, trimming it in a change listener) is the new baseline, as a
    // native input's is: typing that text again fires change, and the app's own edit fires none (review P39). Only
    // while the person has not typed since focus or the last change: an `input` listener (or a React controlled
    // field) that reformats what they type must not swallow the change their typing owes (review P61).
    if (changed.has('value') && !this.#edited && this.#committed !== null) this.#committed = this.value;
  }

  updated() {
    this.#saveValue();
    this.#watchForm();
    this.#validate();
  }
  /** The value, and the state the browser keeps for Back and session restore (none for a private field). */
  #saveValue() {
    // A null state: the browser keeps nothing to restore.
    if (this.#private) this.#internals.setFormValue(this.value, null);
    else this.#internals.setFormValue(this.value);
  }
  /**
   * The form's autocomplete decides whether the value is kept (P6): watch it, so turning it on or off after typing
   * takes effect at once, not at the next keystroke (review P57).
   */
  #formWatch: { form: HTMLFormElement; mo: MutationObserver } | null = null;
  #watchForm() {
    const form = this.isConnected ? this.#internals.form : null;
    if (this.#formWatch?.form === form) return;
    this.#formWatch?.mo.disconnect();
    this.#formWatch = null;
    if (!form) return;
    const mo = new MutationObserver(() => this.#saveValue());
    mo.observe(form, { attributes: true, attributeFilter: ['autocomplete'] });
    this.#formWatch = { form, mo };
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.#formWatch?.mo.disconnect();
    this.#formWatch = null;
  }

  /** Whether the whole value matches `pattern` (like the browser: `v` flag, anchored); a bad pattern never blocks. */
  #matches(value: string) {
    if (!this.pattern) return true;
    for (const flags of ['v', 'u']) {
      try { return new RegExp(`^(?:${this.pattern})$`, flags).test(value); } catch { /* try the next flag */ }
    }
    return true;
  }

  #validate() {
    const control = this.renderRoot.querySelector<HTMLInputElement | HTMLTextAreaElement>('.input');
    const native = control instanceof HTMLInputElement ? control.validity : null;
    const dated = this.type === 'time' || this.type === 'datetime-local';
    if (this.error) this.#internals.setValidity({ customError: true }, this.error, control ?? undefined);
    // A half-typed time reads as an empty value; say so instead of "fill in this field".
    else if (dated && native?.badInput) this.#internals.setValidity({ badInput: true }, this.t(this.type === 'time' ? 'badTime' : 'badDateTime'), control ?? undefined);
    // Text that isn't a number reads as an empty value; say so instead of "fill in this field" or accepting it (1.13.1).
    else if (this.type === 'number' && native?.badInput) this.#internals.setValidity({ badInput: true }, this.t('badNumber'), control ?? undefined);
    else if (this.required && !this.value) this.#internals.setValidity({ valueMissing: true }, this.t('required'), control ?? undefined);
    // The browser's own email and web address checks (before 1.13.1 they were ignored and any text was valid).
    else if (!this.multiline && native?.typeMismatch) this.#internals.setValidity({ typeMismatch: true }, this.t(this.type === 'url' ? 'badUrl' : 'badEmail'), control ?? undefined);
    // Lengths are checked here, not by the browser, which only flags them after the person edits (1.14).
    else if (this.value && this.minLength != null && this.minLength > 0 && this.value.length < this.minLength) this.#internals.setValidity({ tooShort: true }, this.t('tooShort', { min: this.minLength }), control ?? undefined);
    else if (this.value && this.maxLength != null && this.maxLength >= 0 && this.value.length > this.maxLength) this.#internals.setValidity({ tooLong: true }, this.t('tooLong', { max: this.maxLength }), control ?? undefined);
    else if (this.value && !this.#matches(this.value)) this.#internals.setValidity({ patternMismatch: true }, this.patternMessage || this.t('pattern'), control ?? undefined);
    else if (!this.multiline && native?.rangeUnderflow) this.#internals.setValidity({ rangeUnderflow: true }, this.t(this.type === 'number' ? 'numberUnderflow' : 'rangeUnderflow', { min: this.#show(this.min ?? '') }), control ?? undefined);
    else if (!this.multiline && native?.rangeOverflow) this.#internals.setValidity({ rangeOverflow: true }, this.t(this.type === 'number' ? 'numberOverflow' : 'rangeOverflow', { max: this.#show(this.max ?? '') }), control ?? undefined);
    // Only with an explicit `step`: a number like 12.50 stays valid, as before 1.2.
    else if (!this.multiline && this.step && native?.stepMismatch) this.#internals.setValidity({ stepMismatch: true }, this.t('stepMismatch', this.#nearest(control as HTMLInputElement)), control ?? undefined);
    else this.#internals.setValidity({});
    this.#v.sync();
  }

  /** A value of this field's type in the page language: "16 Nov 2026, 3:30 pm", "3:30 pm", "1,000". */
  #show(v: string) {
    const locale = this.locale;
    if (this.type === 'number' && v !== '' && Number.isFinite(Number(v))) return this.formatNumber(Number(v));
    if (this.type === 'time') {
      const t = /^(\d{2}):(\d{2})/.exec(v);
      return t ? formatDate(new Date(2000, 0, 1, +t[1], +t[2]), { hour: 'numeric', minute: '2-digit' }, locale) : v;
    }
    const m = /^(\d{4})-(\d{2})-(\d{2})(?:T(\d{2}):(\d{2}))?/.exec(v);
    if (!m) return v;
    const d = new Date(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0));
    return this.type === 'datetime-local'
      ? formatDate(d, { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit' }, locale)
      : formatDate(d, { day: 'numeric', month: 'short', year: 'numeric' }, locale);
  }

  /** The two allowed values either side of the current one, for the step message. */
  #nearest(input: HTMLInputElement) {
    const unit = this.type === 'date' ? 86_400_000 : this.type === 'time' || this.type === 'datetime-local' ? 1000 : 1;
    const step = Number(this.step) * unit || (this.type === 'date' ? 86_400_000 : this.type === 'number' ? 1 : 60_000);
    const v = input.valueAsNumber;
    const probe = document.createElement('input');
    probe.type = this.type;
    probe.value = this.min ?? '';
    const origin = Number.isFinite(probe.valueAsNumber) ? probe.valueAsNumber : 0;
    const lower = origin + Math.floor((v - origin) / step) * step;
    const show = (n: number) => {
      if (this.type === 'number') return this.formatNumber(Number(n.toPrecision(12)));
      const d = new Date(n);
      const iso = d.toISOString();
      return this.#show(this.type === 'time' ? iso.slice(11, 16) : this.type === 'date' ? iso.slice(0, 10) : iso.slice(0, 16));
    };
    return { lower: show(lower), upper: show(lower + step) };
  }

  /** The person has typed since focus, the last change or a reset: a change is owed (see willUpdate, review P61). */
  #edited = false;
  #onInput(e: Event) {
    this.#edited = true;
    this.value = (e.target as HTMLInputElement).value;
  }
  /**
   * Enter in a single-line field submits its form, as in a native <input> (the browser can't see an input inside a
   * shadow root, so it never did: the README's own form sample didn't submit). Implicit submission as the HTML
   * standard has it: Enter clicks the form's default (first) submit button, a native one or a cm-button, so its own
   * click handlers run, and does nothing if that button is disabled; with no submit button, the form submits only when
   * this is its one text-like field. A keydown handler that calls preventDefault() stops it. Since 1.29.0.
   */
  #onKeyDown = (e: KeyboardEvent) => {
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229 || e.altKey || e.ctrlKey || e.metaKey || e.shiftKey) return;
    if (!this.#internals.form) return;
    afterDispatch(e, () => {
      const form = this.#internals.form;
      if (!form || this.#isDisabled || !this.isConnected) return;
      const els = [...form.elements] as HTMLElement[];
      // Image buttons are submit buttons but not in form.elements (review P24): add them, in document order.
      // Searched where the form is: a form inside a shadow root keeps its image buttons there (review P57).
      const images = [...(form.getRootNode() as Document | ShadowRoot).querySelectorAll<HTMLInputElement>('input[type="image" i]')].filter((i) => i.form === form);
      const candidates = images.length
        ? [...els, ...images].sort((a, b) => (a.compareDocumentPosition(b) & Node.DOCUMENT_POSITION_FOLLOWING ? -1 : 1))
        : els;
      // A cm-button with a (safe) href is a link, not a submit button, whatever its type.
      const submitter = candidates.find((el) => (el.localName === 'cm-button'
        ? (el as HTMLElement & { type?: string }).type === 'submit' && !safeHref((el as HTMLElement & { href?: unknown }).href)
        : el.matches('button:not([type]), button[type="submit" i], input[type="submit" i], input[type="image" i]')));
      // A native input fires change before implicit submission, so a form that keeps its state on change sees the
      // typed value when it submits (review P5).
      this.#commit();
      if (submitter) { if (!submitter.matches(':disabled')) submitter.click(); return; }
      const textLike = els.filter((el) => (el instanceof CmTextField && !el.multiline)
        || (el instanceof HTMLInputElement && TEXT_LIKE.test(el.type)));
      if (textLike.length <= 1) form.requestSubmit();
    });
  };

  #onBlur() {
    // A change the person's typing owes fires on leaving the box, whatever the engine does: WebKit fires no native
    // change once script has set the value while focused (an input listener that reformats, review P61), and Firefox
    // none for text that matches its own last change after the app cleared the field (P39). Where the native change
    // came first (it fires before blur), it was already committed and this does nothing.
    if (this.#edited) this.#commit();
    // A half-typed date or time doesn't fire input; check it when the merchant leaves the box.
    this.#validate();
  }
  /** The value when `change` last fired (or when the field was focused): change fires only when it differs. */
  #committed: string | null = null;
  #onFocus() { this.#committed = this.value; this.#edited = false; }
  #onChange() {
    // native change does not cross the shadow boundary; re-dispatch it (once: Enter may have committed it already).
    // Only for typing not yet committed: Firefox fires its own change after the Enter commit, when a submit or change
    // listener may already have cleared or trimmed the value, and that app edit is not a change (P39).
    if (this.#edited) this.#commit();
  }
  #commit() {
    // Cleared before dispatching: a change listener that trims or clears the value sets the new baseline (P39). Also
    // when nothing changed (typed and deleted back), so a later app edit still moves the baseline.
    this.#edited = false;
    if (this.#committed !== null && this.value === this.#committed) return;
    this.#committed = this.value;
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }

  // The host's aria-label names the inner control when there is no visible label (1.29.0; it was documented but never
  // passed on, so the focused control had no name). Watched, so a later change reaches the control too.
  static override get observedAttributes() { return [...super.observedAttributes, 'aria-label']; }
  override attributeChangedCallback(name: string, old: string | null, value: string | null) {
    super.attributeChangedCallback(name, old, value);
    if (name === 'aria-label' && old !== value) this.requestUpdate();
  }

  render() {
    const message = this.#v.message;
    const describedBy = [message && `${this.#id}-err`, this.helpText && `${this.#id}-help`].filter(Boolean).join(' ') || nothing;
    const ariaLabel = this.label ? nothing : this.getAttribute('aria-label') || nothing;
    const common = {
      id: this.#id,
      invalid: message ? 'true' : nothing,
    };
    const minLength = this.minLength != null && this.minLength > 0 ? this.minLength : nothing;
    const maxLength = this.maxLength != null && this.maxLength >= 0 ? this.maxLength : nothing;
    const control = this.multiline
      ? html`<textarea class="input" part="input" id=${common.id} rows=${this.rows}
          .value=${live(this.value)} placeholder=${this.placeholder || nothing}
          inputmode=${this.inputMode || nothing}
          minlength=${minLength} maxlength=${maxLength}
          ?required=${this.required} ?disabled=${this.#isDisabled} ?readonly=${this.readonly}
          aria-invalid=${common.invalid} aria-describedby=${describedBy} aria-label=${ariaLabel}
          @input=${this.#onInput} @change=${this.#onChange} @focus=${this.#onFocus} @blur=${this.#onBlur}></textarea>`
      : html`<input class="input" part="input" id=${common.id} type=${this.type}
          .value=${live(this.value)} placeholder=${this.placeholder || nothing}
          autocomplete=${this.autocomplete ?? nothing} inputmode=${this.inputMode || nothing}
          min=${this.min || nothing} max=${this.max || nothing} step=${this.step || nothing}
          pattern=${this.pattern || nothing} minlength=${minLength} maxlength=${maxLength}
          ?required=${this.required} ?disabled=${this.#isDisabled} ?readonly=${this.readonly}
          aria-invalid=${common.invalid} aria-describedby=${describedBy} aria-label=${ariaLabel}
          @input=${this.#onInput} @change=${this.#onChange} @focus=${this.#onFocus} @blur=${this.#onBlur} @keydown=${this.#onKeyDown} />`;
    return html`<div class="field">
      ${this.label
        ? html`<label class="label" for=${this.#id} part="label">${this.label}${this.required ? html`<span class="req" aria-hidden="true">*</span>` : nothing}${this.hint ? html`<span class="hint">[${this.hint}]</span>` : nothing}</label>`
        : nothing}
      ${control}
      ${message ? html`<p class="error" id="${this.#id}-err" role="alert">${message}</p>` : nothing}
      ${this.helpText ? html`<p class="help" id="${this.#id}-help">${this.helpText}</p>` : nothing}
    </div>`;
  }
}
define('cm-text-field', CmTextField);

declare global { interface HTMLElementTagNameMap { 'cm-text-field': CmTextField } }
