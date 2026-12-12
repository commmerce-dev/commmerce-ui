import { html, css } from 'lit';
import { base, define, focusRing, nextId } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import './icon.js';
import './spinner.js';

const strings = defineStrings('messageActivity', {
  /** Read after the label while the action runs. */
  running: 'In progress',
  /** Read after the label once it is done. */
  done: 'Done',
  /** Shown and read after the label when it failed. */
  failed: 'Failed',
  /** Shown and read after the label when it was stopped before it finished (the merchant pressed Stop). */
  cancelled: 'Cancelled',
  /** How the label and the state are read together, and announced when it fails. */
  spoken: '{label}: {state}',
});
declare module '../localize.js' { interface CmStrings { messageActivity: typeof strings } }

/**
 * One action an assistant or agent takes in a `cm-message-thread`, as a single collapsed line: "Looked up 3 orders",
 * "Changed the price of Cotton kurta". It shows whether the action is running, done, failed or cancelled; with
 * details in its default slot (what was looked up, what changed), the line is a button that shows them.
 *
 * Put one line per action between the merchant's message and the answer, so the merchant sees what touched their
 * store. When the merchant presses Stop, set every running line to `cancelled`.
 * @element cm-message-activity
 * @slot - Details shown when the line is opened: the records read, the values changed. Without it the line can't open.
 * @csspart row - The line (a button when there are details).
 * @csspart details - The details under the line.
 */
export class CmMessageActivity extends CmLocalizedElement {
  static properties = {
    label: {},
    state: { reflect: true },
    expanded: { type: Boolean, reflect: true },
    _details: { state: true },
  };

  /** What the action does or did, in the merchant's words: "Looking up orders" while running, "Looked up 3 orders" after. */
  label = '';
  /** `running`, `done` (the default), `failed` or `cancelled`. Failed and cancelled say so in words, not only by colour. */
  state: 'running' | 'done' | 'failed' | 'cancelled' = 'done';
  /** The details are shown. */
  expanded = false;

  private _details = false;
  #id = nextId('cm-message-activity');

  static styles = [
    base,
    css`
      :host { display: block; padding-inline-start: var(--cm-space-32); }
      .row {
        display: inline-flex; align-items: center; gap: var(--cm-space-8); max-inline-size: 100%; min-block-size: 28px; margin: 0;
        padding-block: var(--cm-space-4); padding-inline: var(--cm-space-4) var(--cm-space-8);
        border: 0; border-radius: var(--cm-radius-sm); background: none; color: var(--cm-text-secondary);
        font: inherit; font-size: var(--cm-font-size-13); line-height: var(--cm-line-height-13); text-align: start;
      }
      button.row { cursor: pointer; }
      button.row:focus-visible { ${focusRing} }
      @media (hover: hover) { button.row:hover { background: var(--cm-bg-hover); color: var(--cm-text-default); } }
      .icon { flex: none; display: inline-flex; inline-size: 20px; justify-content: center; color: var(--cm-icon-selected); }
      .label { min-width: 0; overflow-wrap: anywhere; }
      .word { flex: none; font-weight: 600; color: var(--cm-text-default); }
      :host([state='failed']) .word, :host([state='failed']) .icon { color: var(--cm-text-critical); }
      .chev { flex: none; color: var(--cm-icon-selected); }
      :host([expanded]) .chev { transform: rotate(90deg); }
      :host(:dir(rtl)[expanded]) .chev { transform: rotate(-90deg); }
      .details {
        margin-block: var(--cm-space-4) 0; margin-inline-start: var(--cm-space-12); padding-block: var(--cm-space-4); padding-inline: var(--cm-space-16) 0;
        border-inline-start: var(--cm-border-1) solid var(--cm-border-subtle);
        font-size: var(--cm-font-size-13); line-height: var(--cm-line-height-13); color: var(--cm-text-secondary);
      }
      .details[hidden] { display: none; }
      .details ::slotted(:first-child) { margin-block-start: 0; }
      .details ::slotted(:last-child) { margin-block-end: 0; }
      .sr { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
      @media (pointer: coarse) { button.row { min-block-size: 44px; } }
    `,
  ];

  /** The state in words. */
  #word() {
    const s = (['running', 'failed', 'cancelled'] as const).includes(this.state as 'running') ? this.state : 'done';
    return this.t(s as 'running' | 'done' | 'failed' | 'cancelled');
  }

  /** The line as read out: "Looked up 3 orders: Failed". @internal */
  statusText(): string {
    return this.label ? this.t('spoken', { label: this.label, state: this.#word() }) : this.#word();
  }

  #icon() {
    if (this.state === 'running') return html`<cm-spinner size="small" aria-hidden="true"></cm-spinner>`;
    const name = this.state === 'failed' ? 'alert' : this.state === 'cancelled' ? 'minus' : 'check';
    return html`<cm-icon name=${name} size="16"></cm-icon>`;
  }

  #toggle() {
    this.expanded = !this.expanded;
  }

  #onSlot(e: Event) {
    this._details = (e.target as HTMLSlotElement).assignedNodes({ flatten: true })
      .some((n) => n.nodeType === Node.ELEMENT_NODE || (n.textContent ?? '').trim() !== '');
  }

  render() {
    // Failed and cancelled show their word; running and done are clear from the icon, and say so to screen readers.
    const shown = this.state === 'failed' || this.state === 'cancelled';
    const inner = html`<span class="icon" aria-hidden="true">${this.#icon()}</span>
      <span class="label">${this.label}</span>${shown
        ? html`<span class="word"><span class="sr">: </span>${this.#word()}</span>`
        : html`<span class="sr">: ${this.#word()}</span>`}`;
    const open = this._details && this.expanded;
    return html`${this._details
        ? html`<button type="button" class="row" part="row" aria-expanded=${open ? 'true' : 'false'} aria-controls="${this.#id}-details" @click=${this.#toggle}>
            ${inner}<cm-icon class="chev" name="chevron-right" size="16" aria-hidden="true"></cm-icon></button>`
        : html`<div class="row" part="row">${inner}</div>`}
      <div class="details" part="details" id="${this.#id}-details" ?hidden=${!open}><slot @slotchange=${this.#onSlot}></slot></div>`;
  }
}
define('cm-message-activity', CmMessageActivity);

declare global { interface HTMLElementTagNameMap { 'cm-message-activity': CmMessageActivity } }

