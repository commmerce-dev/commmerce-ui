import { html, css, nothing, svg, type PropertyValues } from 'lit';
import { base, define, nextId, focusRing } from '../base.js';
import { focusAfter, keyboardFocusWithin } from '../focus-after.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import './icon.js';

const strings = defineStrings('setupGuide', {
  /** Title of the guide when `heading` is not set. */
  heading: 'Setup guide',
  /** The progress line under the title. */
  progress: '{done} of {total} done',
  /** The progress line once every step is done. */
  allDone: 'All {total} done',
  /** Label of the button that hides the steps. */
  collapse: 'Hide steps',
  /** Label of the button that shows the steps again. */
  expand: 'Show steps',
  /** Label of the close button (`dismissible`). */
  dismiss: 'Dismiss setup guide',
});
const stepStrings = defineStrings('setupStep', {
  /** Accessible name of the circle that marks a step done; it is a toggle button, pressed when done. */
  markDone: 'Mark "{heading}" as done',
});
declare module '../localize.js' { interface CmStrings { setupGuide: typeof strings; setupStep: typeof stepStrings } }

/** Fired by a step when its `complete` or `open` changes, for the guide around it. Not composed: the guide is its parent. */
const STEP_CHANGE = 'cm-setup-step-change';

/**
 * One task in a `cm-setup-guide`: a circle that marks it done, a title that opens it, and what to do when open.
 * @element cm-setup-step
 * @slot - One or two sentences on what the step does and why it matters.
 * @slot actions - The step's buttons: one primary action, and at most one secondary ("Learn more").
 * @slot media - An optional illustration or screenshot, shown beside the text on wide cards and hidden on narrow ones.
 * @fires cm-step-toggle - When the circle is pressed; `detail.complete` is the new state. Cancelable: prevent it when
 *   your app decides what is done (from real data) and the merchant can't tick it themselves.
 */
export class CmSetupStep extends CmLocalizedElement {
  static properties = {
    heading: {},
    complete: { type: Boolean, reflect: true },
    open: { type: Boolean, reflect: true },
    headingLevel: { type: Number, attribute: 'heading-level' },
    _media: { state: true },
  };

  /** The task, as a verb and a noun: "Add your first product". */
  heading = '';
  /** The task is done: the circle shows a tick. */
  complete = false;
  /** Shows the text and actions. The guide keeps one step open at a time. */
  open = false;
  /** Heading level of the step title. Default: one below the guide's title (3). */
  headingLevel: 2 | 3 | 4 | 5 | 6 = 3;
  private _media = false;

  #id = nextId('cm-setup-step');

  static styles = [
    base,
    css`
      :host { display: block; }
      .row { display: flex; align-items: flex-start; gap: var(--cm-space-8); }
      .mark {
        flex: none; display: inline-flex; align-items: center; justify-content: center; inline-size: 32px; block-size: 32px;
        margin: 0; padding: 0; border: 0; border-radius: var(--cm-radius-full); background: none; color: var(--cm-text-default); cursor: pointer;
      }
      .mark:focus-visible, .title:focus-visible { ${focusRing} }
      .circle {
        display: inline-flex; align-items: center; justify-content: center; inline-size: 20px; block-size: 20px; border-radius: var(--cm-radius-full);
        border: 1.5px dashed var(--cm-border-input); /* scale-exempt: a dashed ring reads as "not done yet" only above 1px */
        transition: background-color var(--cm-duration-fast) var(--cm-easing-standard), border-color var(--cm-duration-fast) var(--cm-easing-standard);
      }
      :host([complete]) .circle { border: 0; background: var(--cm-action-primary); color: var(--cm-action-primary-text); }
      @media (hover: hover) {
        :host(:not([complete])) .mark:hover .circle { border-style: solid; border-color: var(--cm-border-strong); }
        .title:hover { background: var(--cm-bg-hover); }
      }
      .h { flex: 1; min-width: 0; margin: 0; font: inherit; }
      .title {
        display: flex; align-items: center; inline-size: 100%; min-block-size: 32px; margin: 0;
        padding-block: var(--cm-space-4); padding-inline: var(--cm-space-8);
        border: 0; border-radius: var(--cm-radius-sm); background: none; color: var(--cm-text-default);
        font: inherit; font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14); font-weight: 500; text-align: start; cursor: pointer;
      }
      :host([open]) .title { font-weight: 600; }
      .body { display: flex; gap: var(--cm-space-16); padding-block: var(--cm-space-4) var(--cm-space-8); padding-inline: 48px var(--cm-space-8); }
      .body[hidden] { display: none; }
      .text { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: var(--cm-space-12); }
      .desc { font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14); color: var(--cm-text-tertiary); }
      .actions { display: flex; flex-wrap: wrap; gap: var(--cm-space-8); }
      .actions[hidden], .media[hidden] { display: none; }
      .media { flex: none; inline-size: 160px; }
      .media ::slotted(*) { display: block; max-inline-size: 100%; block-size: auto; }
      @container (max-width: 560px) { .media { display: none; } }
      /* Touch: a 44px hit area (40 wide plus 2 each side), centred on the 44px title row. */
      @media (pointer: coarse) {
        .mark { position: relative; inline-size: 40px; block-size: 44px; margin-inline: -4px; }
        .mark::after { content: ''; position: absolute; inset-block: 0; inset-inline: -2px; }
        .title { min-block-size: 44px; }
      }
      @media (prefers-reduced-motion: reduce) { .circle { transition: none; } }
    `,
  ];

  connectedCallback() {
    super.connectedCallback();
    if (!this.hasAttribute('role') && this.parentElement?.localName === 'cm-setup-guide') this.setAttribute('role', 'listitem');
  }

  protected updated(changed: PropertyValues) {
    if (changed.has('complete') || changed.has('open')) {
      this.dispatchEvent(new CustomEvent(STEP_CHANGE, { bubbles: true, detail: { completeChanged: changed.has('complete') && changed.get('complete') !== undefined } }));
    }
  }

  #toggleDone() {
    const complete = !this.complete;
    const ok = this.dispatchEvent(new CustomEvent('cm-step-toggle', { detail: { complete }, bubbles: true, composed: true, cancelable: true }));
    if (ok) this.complete = complete;
  }

  render() {
    const level = Math.min(6, Math.max(2, this.headingLevel || 3));
    return html`<div class="row" part="row">
      <button type="button" class="mark" part="mark" aria-pressed=${this.complete ? 'true' : 'false'}
        aria-label=${this.t('markDone', { heading: this.heading })} @click=${this.#toggleDone}>
        <span class="circle" aria-hidden="true">${this.complete ? html`<cm-icon name="check" size="16"></cm-icon>` : nothing}</span>
      </button>
      <div class="h" role="heading" aria-level=${level}>
        <button type="button" class="title" part="title" id="${this.#id}-title" aria-expanded=${this.open ? 'true' : 'false'}
          aria-controls="${this.#id}-body" @click=${() => { this.open = !this.open; }}>${this.heading}</button>
      </div>
    </div>
    <div class="body" part="body" id="${this.#id}-body" role="region" aria-labelledby="${this.#id}-title" ?hidden=${!this.open}>
      <div class="text">
        <div class="desc" part="description"><slot></slot></div>
        <div class="actions" part="actions"><slot name="actions"></slot></div>
      </div>
      <div class="media" part="media" ?hidden=${!this._media}>
        <slot name="media" @slotchange=${(e: Event) => { this._media = (e.target as HTMLSlotElement).assignedElements().length > 0; }}></slot>
      </div>
    </div>`;
  }
}
define('cm-setup-step', CmSetupStep);

/**
 * A checklist card that walks a merchant through setting something up ("Set up your store"): a progress ring, the
 * next step open, finished steps ticked. Put it at the top of a home or overview page until every step is done.
 * @element cm-setup-guide
 * @slot - `cm-setup-step` elements, in the order to do them.
 * @fires cm-toggle - When the steps are hidden or shown with the chevron; `detail.open` is the new state.
 * @fires cm-dismiss - When the close button is pressed (`dismissible`). Cancelable; by default the guide hides itself.
 *   Save the choice yourself, so the guide stays away next time.
 * @fires cm-complete - Once, when the last step is marked done.
 */
export class CmSetupGuide extends CmLocalizedElement {
  static properties = {
    heading: { string: 'heading' },
    description: {},
    collapsed: { type: Boolean, reflect: true },
    dismissible: { type: Boolean, reflect: true },
    compact: { type: Boolean, reflect: true },
    headingLevel: { type: Number, attribute: 'heading-level' },
    _done: { state: true },
    _total: { state: true },
    _said: { state: true },
  };

  /** Title of the card: "Set up your store". Default: the built-in string `heading` ("Setup guide"). */
  heading!: string;
  /** One sentence under the title on what finishing the steps gets the merchant. */
  description = '';
  /** Hides the steps and keeps the title and progress. */
  collapsed = false;
  /** Shows a close button that hides the guide (`cm-dismiss`). Offer it when the steps are optional. */
  dismissible = false;
  /**
   * 16px edges instead of 24px, so the title and steps line up with `compact` cards and metric tiles on a dashboard.
   * Since 1.29.0.
   */
  compact = false;
  /** Heading level of the title. Steps get the next level. Default 2. */
  headingLevel: 2 | 3 | 4 | 5 | 6 = 2;

  private _done = 0;
  private _total = 0;
  /** What the live region says: set only after a step changes, so nothing is read when the page loads. */
  private _said = '';
  #id = nextId('cm-setup-guide');
  #wasComplete = false;

  static styles = [
    base,
    css`
      :host { display: block; container-type: inline-size; }
      :host([hidden]) { display: none; }
      .card { background: var(--cm-bg-surface); border: var(--cm-border-1) solid var(--cm-border-subtle); border-radius: var(--cm-radius-md); }
      .top { display: flex; align-items: flex-start; gap: var(--cm-space-12); padding: var(--cm-space-16) var(--cm-space-16) var(--cm-space-16) var(--cm-space-24); }
      .head { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: var(--cm-space-4); }
      .title { margin: 0; font-size: var(--cm-type-heading-sm-size); line-height: var(--cm-type-heading-sm-line-height); font-weight: 600; color: var(--cm-text-default); }
      .desc { margin: 0; font-size: var(--cm-font-size-13); line-height: var(--cm-line-height-13); color: var(--cm-text-tertiary); }
      .progress { display: flex; align-items: center; gap: var(--cm-space-8); margin-block-start: var(--cm-space-8); font-size: var(--cm-font-size-13); line-height: var(--cm-line-height-13); color: var(--cm-text-tertiary); font-variant-numeric: tabular-nums; }
      .ring { flex: none; display: block; inline-size: 20px; block-size: 20px; transform: rotate(-90deg); }
      .ring circle { fill: none; stroke-width: 2.5; }
      .ring .track { stroke: var(--cm-toggle-off); }
      .ring .fill { stroke: var(--cm-action-primary); stroke-linecap: round; transition: stroke-dashoffset var(--cm-duration-base) var(--cm-easing-standard); }
      .tools { flex: none; display: flex; gap: var(--cm-space-4); margin-block-start: -2px; }
      .tool {
        display: inline-flex; align-items: center; justify-content: center; inline-size: 36px; block-size: 36px; margin: 0; padding: 0;
        border: 0; border-radius: var(--cm-radius-sm); background: none; color: var(--cm-icon-selected); cursor: pointer;
      }
      .tool:focus-visible { ${focusRing} }
      @media (hover: hover) { .tool:hover { background: var(--cm-bg-hover); } }
      .chev { transition: transform var(--cm-duration-fast) var(--cm-easing-standard); }
      :host([collapsed]) .chev { transform: rotate(180deg); }
      .steps { display: flex; flex-direction: column; gap: var(--cm-space-4); padding: var(--cm-space-8) var(--cm-space-16) var(--cm-space-16); border-block-start: var(--cm-border-1) solid var(--cm-border-subtle); }
      .steps[hidden] { display: none; }
      .sr { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
      @container (max-width: 560px) { .top { padding-inline-start: var(--cm-space-16); } .steps { padding-inline: var(--cm-space-8); } }
      :host([compact]) .top { padding-inline-start: var(--cm-space-16); }
      :host([compact]) .steps { padding-inline: var(--cm-space-8); }
      @media (pointer: coarse) { .tool { inline-size: 44px; block-size: 44px; } }
      @media (prefers-reduced-motion: reduce) { .ring .fill, .chev { transition: none; } }
    `,
  ];

  /** The `cm-setup-step` children. */
  get steps(): CmSetupStep[] {
    return [...this.children].filter((c): c is CmSetupStep => c.localName === 'cm-setup-step');
  }

  /** Every step is done. */
  get isComplete(): boolean { return this._total > 0 && this._done === this._total; }

  constructor() {
    super();
    this.addEventListener(STEP_CHANGE, (e) => this.#onStepChange(e as CustomEvent<{ completeChanged: boolean }>));
  }

  #count() {
    const steps = this.steps;
    this._total = steps.length;
    this._done = steps.filter((s) => s.complete).length;
    const level = Math.min(6, Math.max(2, this.headingLevel || 2) + 1) as CmSetupStep['headingLevel'];
    for (const s of steps) if (!s.hasAttribute('heading-level')) s.headingLevel = level;
    return steps;
  }

  #onSlot = () => {
    const steps = this.#count();
    this.#wasComplete = this.isComplete;
    if (!steps.some((s) => s.open)) steps.find((s) => !s.complete)?.toggleAttribute('open', true);
  };

  #onStepChange(e: CustomEvent<{ completeChanged: boolean }>) {
    const step = e.target as CmSetupStep;
    const steps = this.#count();
    if (step.open) for (const s of steps) if (s !== step && s.open) s.open = false;
    if (!e.detail.completeChanged) return;
    this._said = this.#progressText();
    // Done with the open step: open the next one still to do, after it in the list (or before it, if none after).
    if (step.complete && step.open) {
      const i = steps.indexOf(step);
      const next = steps.slice(i + 1).find((s) => !s.complete) ?? steps.slice(0, i).find((s) => !s.complete);
      if (next) next.open = true;
    }
    if (this.isComplete && !this.#wasComplete) this.dispatchEvent(new CustomEvent('cm-complete', { bubbles: true, composed: true }));
    this.#wasComplete = this.isComplete;
  }

  #progressText() {
    return this.isComplete ? this.t('allDone', { total: this._total }) : this.t('progress', { done: this._done, total: this._total });
  }

  #toggle() {
    this.collapsed = !this.collapsed;
    this.dispatchEvent(new CustomEvent('cm-toggle', { detail: { open: !this.collapsed }, bubbles: true, composed: true }));
  }

  #dismiss() {
    if (!this.dispatchEvent(new CustomEvent('cm-dismiss', { bubbles: true, composed: true, cancelable: true }))) return;
    const hadFocus = keyboardFocusWithin(this);
    this.hidden = true;
    // The dismiss button just vanished: keep keyboard focus nearby, not on <body> (only keyboard focus, without scrolling).
    if (hadFocus) focusAfter(this);
  }

  render() {
    const level = Math.min(6, Math.max(2, this.headingLevel || 2));
    const r = 8, c = 2 * Math.PI * r;
    const share = this._total ? this._done / this._total : 0;
    return html`<section class="card" part="card" aria-labelledby="${this.#id}-title">
      <div class="top">
        <div class="head">
          <div class="title" role="heading" aria-level=${level} id="${this.#id}-title" part="heading">${this.heading}</div>
          ${this.description ? html`<p class="desc" part="description">${this.description}</p>` : nothing}
          <div class="progress" part="progress">
            <svg class="ring" viewBox="0 0 20 20" aria-hidden="true">${svg`<circle class="track" cx="10" cy="10" r=${r}></circle>
              <circle class="fill" cx="10" cy="10" r=${r} stroke-dasharray=${c} stroke-dashoffset=${c * (1 - share)} stroke-opacity=${share === 0 ? 0 : 1}></circle>`}</svg>
            <span>${this.#progressText()}</span>
          </div>
        </div>
        <div class="tools">
          <button type="button" class="tool" part="toggle" aria-label=${this.collapsed ? this.t('expand') : this.t('collapse')}
            aria-expanded=${this.collapsed ? 'false' : 'true'} aria-controls="${this.#id}-steps" @click=${this.#toggle}>
            <cm-icon class="chev" name="chevron-up" size="16"></cm-icon>
          </button>
          ${this.dismissible ? html`<button type="button" class="tool" part="dismiss" aria-label=${this.t('dismiss')} @click=${this.#dismiss}><cm-icon name="close" size="16"></cm-icon></button>` : nothing}
        </div>
      </div>
      <div class="steps" part="steps" id="${this.#id}-steps" role="list" aria-labelledby="${this.#id}-title" ?hidden=${this.collapsed}>
        <slot @slotchange=${this.#onSlot}></slot>
      </div>
      <span class="sr" role="status">${this._said}</span>
    </section>`;
  }
}
define('cm-setup-guide', CmSetupGuide);

declare global { interface HTMLElementTagNameMap { 'cm-setup-guide': CmSetupGuide; 'cm-setup-step': CmSetupStep } }
