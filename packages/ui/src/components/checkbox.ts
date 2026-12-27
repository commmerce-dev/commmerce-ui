import { LitElement, html, css, nothing } from 'lit';
import { base, define, nextId } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import { FieldValidity } from '../validation.js';

const strings = defineStrings('checkbox', {
  /** Validation message when `required` and not ticked. */
  required: 'Tick this box.',
});
declare module '../localize.js' { interface CmStrings { checkbox: typeof strings } }

/**
 * Checkbox with label and optional description. Participates in native forms.
 * @element cm-checkbox
 * @slot - Rich label content, used instead of `label`.
 * @fires change - When toggled by the user.
 */
export class CmCheckbox extends CmLocalizedElement {
  static formAssociated = true;
  static shadowRootOptions = { ...LitElement.shadowRootOptions, delegatesFocus: true };
  static properties = {
    label: {},
    description: {},
    name: { reflect: true },
    value: {},
    checked: { type: Boolean, reflect: true },
    indeterminate: { type: Boolean },
    disabled: { type: Boolean, reflect: true },
    required: { type: Boolean },
  };

  /** Visible label. Capitalised automatically in the original design; write it in sentence case. */
  label = '';
  /** Help text under the label, linked for screen readers. */
  description = '';
  /** Form field name. */
  name = '';
  /** Submitted value when checked. */
  value = 'on';
  /** Whether the box is ticked. Reflects to the attribute. */
  checked = false;
  /** Mixed state, for a "select all" box when only some rows are selected. */
  indeterminate = false;
  /** Blocks interaction. A disabled `<fieldset>` also disables it without changing this property, as on native inputs; style it with `:disabled`. */
  disabled = false;
  /** Form will not submit until ticked. */
  required = false;

  #internals = this.attachInternals();
  #v = new FieldValidity(this, this.#internals);
  #id = nextId('cm-cb');
  #defaultChecked = false;

  static styles = [
    base,
    css`
      :host { display: inline-flex; flex-direction: column; }
      label { position: relative; display: inline-flex; align-items: flex-start; gap: var(--cm-space-8); padding-block: 2px; cursor: pointer; }
      /* The 16px box (18px on touch screens, owner standard 1.6) sits centred on the label's first line (20px); the
         invisible input around it is a 24px target. Without a label the element is 24px tall with the box in the middle,
         so it centres in a row with align-items: center. */
      input { position: absolute; inset-block-start: 0; inset-inline-start: -4px; opacity: 0; width: 24px; height: 24px; margin: 0; cursor: inherit; }
      .box {
        flex: none; width: 16px; height: 16px; margin-block: 2px; display: inline-flex; align-items: center; justify-content: center;
        border: var(--cm-border-1) solid var(--cm-border-strong); border-radius: var(--cm-checkbox-radius, var(--cm-radius-xs));
        background: var(--cm-bg-surface); color: transparent;
      }
      /* Checked and mixed boxes are filled (owner decision, Dec 2026: "Checked checkboxes always draw their box
         (filled)"): the primary action colour with its text colour for the mark, in both themes. */
      input:checked + .box, input:indeterminate + .box { background: var(--cm-action-primary); border-color: var(--cm-action-primary); color: var(--cm-action-primary-text); }
      @media (pointer: coarse) { .box { width: 18px; height: 18px; margin-block: 1px; } } /* scale-exempt: owner standard (#33), checkbox mark 18px on touch screens */
      @media (hover: hover) { label:hover input:not(:disabled) + .box { border-color: var(--cm-text-default); background: var(--cm-bg-hover); } }
      label:active input:not(:disabled) + .box { background: color-mix(in srgb, var(--cm-bg-hover), var(--cm-text-default) 8%); }
      label:active input:not(:disabled):is(:checked, :indeterminate) + .box {
        background: var(--cm-action-primary-hover); border-color: var(--cm-action-primary-hover);
      }
      @media (hover: hover) { label:hover input:not(:disabled):is(:checked, :indeterminate) + .box {
        background: var(--cm-action-primary-hover); border-color: var(--cm-action-primary-hover);
      } }
      input:focus-visible + .box { outline: 2px solid var(--cm-border-strong); outline-offset: 2px; }
      .text { display: flex; flex-direction: column; gap: 2px; }
      .label { font-size: var(--cm-type-body-md-size); line-height: var(--cm-type-body-md-line-height); }
      .desc { font-size: var(--cm-type-body-xs-size); line-height: var(--cm-type-body-xs-line-height); color: var(--cm-text-tertiary); }
      :host(:disabled) label { cursor: not-allowed; }
      /* Disabled (1.26): the outline (and a ticked box's fill) in text-secondary, as on cm-radio, so a disabled box still
         shows on the page (border-subtle was about 1.15:1 there). */
      :host(:disabled) .box { background: var(--cm-bg-input-filled); border-color: var(--cm-text-secondary); }
      :host(:disabled) input:is(:checked, :indeterminate) + .box { background: var(--cm-text-secondary); border-color: var(--cm-text-secondary); color: var(--cm-action-primary-text); }
      :host(:disabled) .label { color: var(--cm-text-secondary); }
      /* 1.14: the field's own message, under the label text (past the box and its gap). */
      .error { margin: 0; padding-inline-start: var(--cm-space-24); font-size: var(--cm-type-body-xs-size); line-height: var(--cm-type-body-xs-line-height); color: var(--cm-text-critical); }
      :host([data-cm-invalid]) .box { border-color: var(--cm-border-critical); }
      @media (hover: hover) { :host([data-cm-invalid]) label:hover input:not(:disabled) + .box { border-color: var(--cm-border-critical); } }
    `,
  ];

  connectedCallback() {
    super.connectedCallback();
    // The default (what form.reset() restores) is taken on the first connect only, like a native field's default:
    // taking it again when the element is moved would make reset() restore the edited value.
    if (!this.hasUpdated) this.#defaultChecked = this.checked;
  }
  get form() { return this.#internals.form; }
  get validity() { return this.#internals.validity; }
  get validationMessage() { return this.#internals.validationMessage; }
  checkValidity() { return this.#internals.checkValidity(); }
  reportValidity() { return this.#v.report(() => this.#internals.reportValidity()); }
  formResetCallback() { this.checked = this.#defaultChecked; this.#v.reset(); }
  /** Back/forward and session restore: the saved state is `checked` or `unchecked`. */
  formStateRestoreCallback(state: string | File | FormData | null) { this.checked = state === 'checked'; }
  // A disabled <fieldset> is kept apart from the author's `disabled` (as on native inputs), so re-enabling the fieldset
  // re-enables the field. Writing it to `disabled` reflected the attribute, which kept the element disabled for good.
  #formDisabled = false;
  get #isDisabled() { return this.disabled || this.#formDisabled; }
  formDisabledCallback(d: boolean) {
    this.#formDisabled = d;
    this.requestUpdate();
    // Also called for the element's own `disabled` attribute while Lit reflects it, after render(): an update
    // requested then is dropped (Lit ignores requests until the update is done), so ask again once it is over.
    queueMicrotask(() => this.requestUpdate());
  }

  updated() {
    this.#internals.setFormValue(this.checked ? this.value : null, this.checked ? 'checked' : 'unchecked');
    if (this.required && !this.checked) this.#internals.setValidity({ valueMissing: true }, this.t('required'));
    else this.#internals.setValidity({});
    this.#v.sync();
  }

  #onChange(e: Event) {
    const input = e.target as HTMLInputElement;
    this.checked = input.checked;
    this.indeterminate = false;
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }

  // The host's aria-label names the inner box when there is no visible text (1.29.0; it was never passed on, so
  // <cm-checkbox aria-label="Select"> in a table row had no name). Watched, so a later change reaches the box too.
  static override get observedAttributes() { return [...super.observedAttributes, 'aria-label']; }
  override attributeChangedCallback(name: string, old: string | null, value: string | null) {
    super.attributeChangedCallback(name, old, value);
    if (name === 'aria-label' && old !== value) this.requestUpdate();
  }

  render() {
    const mark = this.indeterminate
      ? html`<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`
      : html`<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6.2 4.8 9 10 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
    const message = this.#v.message;
    const described = [this.description && `${this.#id}-d`, message && `${this.#id}-err`].filter(Boolean).join(' ');
    const hasText = this.label || this.description || this.textContent?.trim();
    return html`<label for=${this.#id}>
      <input type="checkbox" id=${this.#id} .checked=${this.checked} .indeterminate=${this.indeterminate}
        ?disabled=${this.#isDisabled} ?required=${this.required} aria-invalid=${message ? 'true' : nothing}
        aria-describedby=${described || nothing} aria-label=${hasText ? nothing : this.getAttribute('aria-label') || nothing}
        @change=${this.#onChange} />
      <span class="box" part="box">${mark}</span>
      ${this.label || this.description
        ? html`<span class="text"><span class="label">${this.label}<slot></slot></span>${this.description ? html`<span class="desc" id="${this.#id}-d">${this.description}</span>` : nothing}</span>`
        : html`<slot></slot>`}
    </label>${message ? html`<p class="error" id="${this.#id}-err" role="alert">${message}</p>` : nothing}`;
  }
}
define('cm-checkbox', CmCheckbox);

declare global { interface HTMLElementTagNameMap { 'cm-checkbox': CmCheckbox } }
