import { html, css, nothing, type PropertyValues } from 'lit';
import { base, define, nextId } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import './icon.js';
import './button.js';

const strings = defineStrings('confirmation', {
  /** The button that lets the action go ahead. */
  allow: 'Allow',
  /** The button that stops it. */
  deny: 'Deny',
  /** The line above the buttons that says why the action is asked for. */
  reasonLine: 'Why: {reason}',
  /** The record left once it is decided. */
  allowed: 'Allowed',
  denied: 'Denied',
  expired: 'Expired',
  /** Read out when the box appears in a conversation, so the merchant knows the agent is waiting for them. */
  asking: 'Waiting for your answer: {heading}',
  askingReason: 'Waiting for your answer: {heading}. Why: {reason}',
  /** Read out when a decision is set by the app. */
  spoken: '{heading}: {state}',
  spokenNote: '{heading}: {state}, {note}',
});
declare module '../localize.js' { interface CmStrings { confirmation: typeof strings } }

type State = 'pending' | 'allowed' | 'denied' | 'expired';

/**
 * Asks the merchant to allow or deny one action an assistant or agent wants to take for them, such as a refund, a
 * price change or an email to customers. It says what will happen (`heading` and the details in its slot), why, above
 * real Allow and Deny buttons. Once decided it stays as a record: "Allowed" or "Denied" in words, with an icon.
 *
 * Allow and Deny fire `cm-allow` and `cm-deny`. By default the card then shows the decision; prevent the event to
 * keep it open (set `busy` while you check, then set `state` yourself). Always check the decision again on your
 * server: the card is what the merchant sees, not a permission.
 * @element cm-confirmation
 * In a `cm-message-thread`, a pending box added at the end is read out ("Waiting for your answer: …"). After a
 * decision, focus moves to the record line if it was on a button, whether the decision came from the button or from
 * your code after a prevented event; otherwise the decision is announced.
 * @slot - What will change, such as a short list: "Order #1042 · ₹1,250 to the original payment method".
 * @fires cm-allow - Allow was pressed. Cancelable: by default `state` becomes `allowed`.
 * @fires cm-deny - Deny was pressed. Cancelable: by default `state` becomes `denied`.
 * @csspart card - The box.
 * @csspart heading - What will happen.
 * @csspart reason - The "Why" line.
 * @csspart outcome - The record line once it is decided.
 */
export class CmConfirmation extends CmLocalizedElement {
  static properties = {
    heading: {},
    reason: {},
    state: { reflect: true },
    note: {},
    busy: { type: Boolean, reflect: true },
    allowLabel: { attribute: 'allow-label', string: 'allow' },
    denyLabel: { attribute: 'deny-label', string: 'deny' },
    _details: { state: true },
    _said: { state: true },
  };

  /** What will happen, as one sentence: "Refund ₹1,250 to Asha Rao". It names the group the buttons are in. */
  heading = '';
  /** Why the action is asked for, shown above the buttons: "Asha's parcel arrived damaged and she asked for her money back." */
  reason = '';
  /** `pending` (the default: Allow and Deny), `allowed`, `denied` or `expired` (no longer waiting for an answer). */
  state: State = 'pending';
  /** Shown after the decision: "by you at 10:42", "Refund sent". */
  note = '';
  /** The decision is being carried out or checked: Allow shows a spinner and both buttons are blocked. */
  busy = false;
  /** The Allow button's text: "Refund", "Send email". Default: the built-in string `allow` ("Allow"). */
  allowLabel!: string;
  /** The Deny button's text: "Don't refund". Default: the built-in string `deny` ("Deny"). */
  denyLabel!: string;

  private _details = false;
  /** What the box's own polite live region says now. */
  private _said = '';
  #id = nextId('cm-confirmation');
  /** Focus was on a button when the decision came: it moves to the record, which reads it, so it isn't announced twice. */
  #hadFocus = false;
  /** The button pressed last, which shows the spinner while `busy` (and keeps focus: loading buttons stay focusable). */
  #pressed: 'allowed' | 'denied' | '' = '';

  static styles = [
    base,
    css`
      :host { display: block; max-inline-size: 560px; }
      .card {
        display: flex; flex-direction: column; gap: var(--cm-space-12); padding: var(--cm-space-16);
        border: var(--cm-border-1) solid var(--cm-border-subtle); border-radius: var(--cm-radius-lg);
        background: var(--cm-bg-surface); color: var(--cm-text-default);
        font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14);
      }
      .head { display: flex; align-items: flex-start; gap: var(--cm-space-8); }
      .head cm-icon { flex: none; margin-block-start: 2px; color: var(--cm-icon-selected); }
      .heading { margin: 0; font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14); font-weight: 600; overflow-wrap: anywhere; }
      .body { color: var(--cm-text-default); font-size: var(--cm-font-size-13); line-height: var(--cm-line-height-13); }
      .body[hidden] { display: none; }
      .body ::slotted(ul), .body ::slotted(ol) { margin: 0; padding-inline-start: var(--cm-space-20); }
      .body ::slotted(p) { margin: 0; }
      .reason { margin: 0; font-size: var(--cm-font-size-13); line-height: var(--cm-line-height-13); color: var(--cm-text-default); overflow-wrap: anywhere; }
      .actions { display: flex; flex-wrap: wrap; gap: var(--cm-space-8); }
      .outcome {
        display: flex; align-items: center; flex-wrap: wrap; gap: var(--cm-space-4) var(--cm-space-8); margin: 0;
        font-size: var(--cm-font-size-13); line-height: var(--cm-line-height-13); color: var(--cm-text-tertiary);
        border-radius: var(--cm-radius-sm);
      }
      .outcome:focus-visible { outline: 2px solid var(--cm-border-strong); outline-offset: 2px; }
      .outcome:focus:not(:focus-visible) { outline: none; }
      .outcome cm-icon { flex: none; color: var(--cm-icon-selected); }
      .word { font-weight: 600; color: var(--cm-text-default); }
      .sr { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
    `,
  ];

  /** Allows the action, as if Allow was pressed. Does nothing unless it is pending and not busy. */
  allow() { this.#decide('allowed'); }

  /** Denies the action, as if Deny was pressed. Does nothing unless it is pending and not busy. */
  deny() { this.#decide('denied'); }

  #decide(to: 'allowed' | 'denied') {
    if (this.#decided || this.busy) return;
    this.#pressed = to;
    const init = { bubbles: true, composed: true, cancelable: true };
    const ok = to === 'allowed' ? this.dispatchEvent(new CustomEvent('cm-allow', init)) : this.dispatchEvent(new CustomEvent('cm-deny', init));
    if (ok) this.state = to;
    else this.requestUpdate();
  }

  /** The state, with anything unknown read as `pending`: an approval box never shows "Allowed" by mistake. */
  get #decided(): 'allowed' | 'denied' | 'expired' | '' {
    return (['allowed', 'denied', 'expired'] as string[]).includes(this.state) ? this.state as 'allowed' : '';
  }

  protected willUpdate(changed: PropertyValues) {
    // Remember focus before the buttons go, whoever decided: a button here, or the app after a prevented event.
    if (changed.has('state') && changed.get('state') !== undefined && this.#decided && this.renderRoot?.querySelector('.actions')) {
      this.#hadFocus = this.matches(':focus-within');
    }
    if (!this.#decided && changed.has('busy') && !this.busy) this.#pressed = '';
  }

  protected updated(changed: PropertyValues) {
    if (!changed.has('state') || changed.get('state') === undefined || !this.#decided) return;
    const old = changed.get('state') as string;
    if ((['allowed', 'denied', 'expired'] as string[]).includes(old)) { this.#say(this.statusText()); return; }
    if (this.#hadFocus) {
      this.#hadFocus = false;
      this.renderRoot.querySelector<HTMLElement>('.outcome')?.focus();
    } else {
      this.#say(this.statusText());
    }
  }

  #sayTimers: ReturnType<typeof setTimeout>[] = [];
  #say(text: string) {
    this.#sayTimers.forEach(clearTimeout);
    this._said = '';
    this.#sayTimers = [setTimeout(() => {
      this._said = text;
      this.#sayTimers.push(setTimeout(() => { this._said = ''; }, 3000)); // emptied, so it isn't met again
    }, 50)];
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#sayTimers.forEach(clearTimeout);
    this.#sayTimers = [];
    this._said = '';
  }

  #word() {
    return this.t(this.#decided || 'allowed');
  }

  /** What a screen reader hears: the question while pending, else the decision. @internal */
  statusText(): string {
    if (!this.#decided) return this.reason ? this.t('askingReason', { heading: this.heading, reason: this.reason }) : this.t('asking', { heading: this.heading });
    return this.note ? this.t('spokenNote', { heading: this.heading, state: this.#word(), note: this.note }) : this.t('spoken', { heading: this.heading, state: this.#word() });
  }

  #onSlot(e: Event) {
    this._details = (e.target as HTMLSlotElement).assignedNodes({ flatten: true })
      .some((n) => n.nodeType === Node.ELEMENT_NODE || (n.textContent ?? '').trim() !== '');
  }

  render() {
    const pending = !this.#decided;
    const icon = this.#decided === 'denied' ? 'x-circle' : this.#decided === 'expired' ? 'minus' : 'check-circle';
    const denyPressed = this.#pressed === 'denied';
    return html`<div class="card" part="card" role="group" aria-labelledby="${this.#id}-h">
      <div class="head"><cm-icon name="shield" size="16" aria-hidden="true"></cm-icon>
        <p class="heading" part="heading" id="${this.#id}-h">${this.heading}</p></div>
      <div class="body" ?hidden=${!this._details}><slot @slotchange=${this.#onSlot}></slot></div>
      ${pending ? html`
        ${this.reason ? html`<p class="reason" part="reason">${this.t('reasonLine', { reason: this.reason })}</p>` : nothing}
        <div class="actions">
          <cm-button variant="primary" ?loading=${this.busy && !denyPressed} ?disabled=${this.busy && denyPressed} @click=${() => this.allow()}>${this.allowLabel}</cm-button>
          <cm-button ?loading=${this.busy && denyPressed} ?disabled=${this.busy && !denyPressed} @click=${() => this.deny()}>${this.denyLabel}</cm-button>
        </div>`
      : html`<p class="outcome" part="outcome" tabindex="-1"><cm-icon name=${icon} size="16" aria-hidden="true"></cm-icon>
          <span class="word">${this.#word()}</span>${this.note ? html` <span>${this.note}</span>` : nothing}</p>`}
      <div class="sr" aria-live="polite" aria-atomic="true">${this._said}</div>
    </div>`;
  }
}
define('cm-confirmation', CmConfirmation);

declare global { interface HTMLElementTagNameMap { 'cm-confirmation': CmConfirmation } }
