import { html, css, nothing } from 'lit';
import { base, define, focusRing } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import './icon.js';

const strings = defineStrings('stepper', {
  /** Accessible name of the list of steps when `label` is not set. */
  label: 'Progress',
  /** Read after a finished step. */
  complete: 'Done',
  /** Read after a step that needs attention (`error`). */
  error: 'Needs attention',
  /** The line shown when the stepper is too narrow for every name. */
  position: 'Step {current} of {total}',
});
declare module '../localize.js' { interface CmStrings { stepper: typeof strings } }

/** One step of a `cm-stepper`. */
export interface StepperStep {
  /** The step's name, one to three words: "Store details", "Payments". */
  label: string;
  /** A short line under the name, shown only when `orientation="vertical"`. */
  description?: string;
  /** The step has a problem to fix: a red marker with an alert icon, and "Needs attention" for screen readers. */
  error?: boolean;
}

type State = 'complete' | 'current' | 'upcoming';

/**
 * Shows where the merchant is in a flow of a few steps (opening a store, importing products, setting up payments):
 * finished steps get a tick, the current one is outlined, the rest wait. It shows progress only; put each step's form
 * on the page under it.
 * @element cm-stepper
 * @fires cm-step-select - With `clickable`, when a finished step is pressed; `detail.index` is that step. Set `current`
 *   to it to go back.
 */
export class CmStepper extends CmLocalizedElement {
  static properties = {
    steps: { type: Array },
    current: { type: Number, reflect: true },
    orientation: { reflect: true },
    clickable: { type: Boolean, reflect: true },
    label: { string: 'label' },
  };

  /** The steps, in order: `[{ "label": "Store details" }, { "label": "Payments", "description": "UPI and cards" }]`. 2 to 7. */
  steps: StepperStep[] = [];
  /** Index of the current step, from 0. Steps before it are done; set it to `steps.length` when every step is done. */
  current = 0;
  /** `horizontal` above a form; `vertical` beside it, or on narrow screens with descriptions. */
  orientation: 'horizontal' | 'vertical' = 'horizontal';
  /** Finished steps become buttons that go back to them (`cm-step-select`). Leave off when going back would lose work. */
  clickable = false;
  /** What the steps are for, read by screen readers: "Store setup". Default: the built-in string `label` ("Progress"). */
  label!: string;

  static styles = [
    base,
    css`
      :host { display: block; container-type: inline-size; }
      ol { display: flex; align-items: center; gap: var(--cm-space-8); margin: 0; padding: 0; list-style: none; }
      li { display: flex; align-items: center; gap: var(--cm-space-8); flex: 1 1 0; min-width: 0; }
      li:last-child { flex: none; }
      .step {
        display: flex; align-items: center; gap: var(--cm-space-8); min-width: 0; margin: 0; padding: var(--cm-space-4);
        border: 0; border-radius: var(--cm-radius-sm); background: none; color: var(--cm-text-tertiary); font: inherit; text-align: start;
      }
      button.step { cursor: pointer; }
      @media (pointer: coarse) { button.step { min-block-size: 44px; } }
      button.step:focus-visible { ${focusRing} }
      @media (hover: hover) { button.step:hover { background: var(--cm-bg-hover); } button.step:hover .name { text-decoration: underline; text-underline-offset: 2px; } }
      .marker {
        flex: none; display: inline-flex; align-items: center; justify-content: center; inline-size: 24px; block-size: 24px;
        border-radius: var(--cm-radius-full); border: var(--cm-border-1) solid var(--cm-border-input); background: var(--cm-bg-surface);
        font-size: var(--cm-font-size-12); line-height: 16px; font-weight: 500; font-variant-numeric: tabular-nums; color: var(--cm-text-tertiary);
      }
      .complete .marker { border-color: var(--cm-action-primary); background: var(--cm-action-primary); color: var(--cm-action-primary-text); }
      .current .marker { border: 2px solid var(--cm-border-strong); color: var(--cm-text-default); font-weight: 600; } /* scale-exempt: the current step's ring is drawn at the focus-ring weight */
      .error .marker { border-color: var(--cm-border-critical); background: var(--cm-bg-critical); color: var(--cm-text-critical); }
      .text { display: flex; flex-direction: column; min-width: 0; }
      .name { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14); }
      .complete .name, .current .name { color: var(--cm-text-default); }
      .current .name { font-weight: 600; }
      .error .name { color: var(--cm-text-critical); }
      .desc { font-size: var(--cm-font-size-12); line-height: 16px; color: var(--cm-text-tertiary); }
      .line { flex: 1; min-inline-size: 16px; block-size: 1px; background: var(--cm-border-subtle); }
      .line.done { background: var(--cm-action-primary); }
      .sr { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
      .position { display: none; margin-block-start: var(--cm-space-8); font-size: var(--cm-font-size-13); line-height: var(--cm-line-height-13); color: var(--cm-text-tertiary); }
      .position b { font-weight: 600; color: var(--cm-text-default); }

      /* Too narrow for every name: markers and lines only, and one line saying where the merchant is. The names stay in
         the list for screen readers. */
      @container (max-width: 520px) {
        :host(:not([orientation='vertical'])) .text { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
        :host(:not([orientation='vertical'])) .position { display: block; }
      }

      :host([orientation='vertical']) ol { flex-direction: column; align-items: stretch; gap: 0; }
      :host([orientation='vertical']) li { position: relative; flex: none; align-items: flex-start; padding-block-end: var(--cm-space-16); }
      :host([orientation='vertical']) li:last-child { padding-block-end: 0; }
      :host([orientation='vertical']) .step { align-items: flex-start; }
      :host([orientation='vertical']) .name { white-space: normal; padding-block-start: 2px; }
      :host([orientation='vertical']) .line {
        position: absolute; inset-block: 36px 4px; inset-inline-start: 15.5px; inline-size: 1px; block-size: auto; min-inline-size: 0; flex: none;
      }
    `,
  ];

  #state(i: number): State {
    const cur = Math.max(0, Math.floor(Number(this.current) || 0));
    return i < cur ? 'complete' : i === cur ? 'current' : 'upcoming';
  }

  #select(index: number) {
    this.dispatchEvent(new CustomEvent('cm-step-select', { detail: { index }, bubbles: true, composed: true }));
  }

  render() {
    const steps = Array.isArray(this.steps) ? this.steps.filter((s) => s && typeof s.label === 'string') : [];
    const total = steps.length;
    const cur = Math.min(total, Math.max(0, Math.floor(Number(this.current) || 0)));
    const vertical = this.orientation === 'vertical';
    return html`<ol part="list" aria-label=${this.label}>
      ${steps.map((s, i) => {
        const state = this.#state(i);
        const marker = s.error ? html`<cm-icon name="alert" size="16"></cm-icon>`
          : state === 'complete' ? html`<cm-icon name="check" size="16"></cm-icon>` : this.formatNumber(i + 1);
        const inner = html`<span class="marker" part="marker" aria-hidden="true">${marker}</span>
          <span class="text">
            <span class="name">${s.label}</span>
            ${vertical && s.description ? html`<span class="desc">${s.description}</span>` : nothing}
          </span>
          ${s.error ? html`<span class="sr">, ${this.t('error')}</span>` : state === 'complete' ? html`<span class="sr">, ${this.t('complete')}</span>` : nothing}`;
        const cls = `step ${state}${s.error ? ' error' : ''}`;
        return html`<li part="step ${state}" aria-current=${state === 'current' ? 'step' : nothing}>
          ${this.clickable && state === 'complete'
            ? html`<button type="button" class=${cls} @click=${() => this.#select(i)}>${inner}</button>`
            : html`<span class=${cls}>${inner}</span>`}
          ${i < total - 1 ? html`<span class="line ${state === 'complete' ? 'done' : ''}" aria-hidden="true"></span>` : nothing}
        </li>`;
      })}
    </ol>
    ${total && !vertical && cur < total
      ? html`<p class="position" part="position" aria-hidden="true">${this.t('position', { current: cur + 1, total })}: <b>${steps[cur].label}</b></p>`
      : nothing}`;
  }
}
define('cm-stepper', CmStepper);

declare global { interface HTMLElementTagNameMap { 'cm-stepper': CmStepper } }
