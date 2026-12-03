import { html, css, nothing } from 'lit';
import { base, define } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import './icon.js';

const strings = defineStrings('actionBar', {
  /** Accessible name of the bar's region when it has no `label`, `heading` or `eyebrow`. */
  label: 'Actions',
});
declare module '../localize.js' { interface CmStrings { actionBar: typeof strings } }

/**
 * Bar at the bottom of a long form or record page that repeats what the page is about and its
 * main actions, so they stay in reach. The Figma file calls this the "Bottom Tab".
 * With `tone="critical"` it explains a blocking error and offers the action that fixes it.
 * When the bar is 640px wide or less (a phone, a narrow column) it is tighter, and the actions stack under the text as
 * full-width buttons in their order, so the primary action (last) is at the bottom, nearest the thumb.
 * @element cm-action-bar
 * @slot - Extra content under the heading, such as an amount.
 * @slot adornment - Badge next to the eyebrow (for example the order status).
 * @slot actions - Buttons, secondary first and the primary action last (large size).
 */
export class CmActionBar extends CmLocalizedElement {
  static properties = {
    eyebrow: {},
    heading: {},
    tone: { reflect: true },
    sticky: { type: Boolean, reflect: true },
    label: {},
  };

  /** Small line above the heading: the page or record ID ("Add product", "#ODYOD0744"). */
  eyebrow = '';
  /** The record name, or the error message when `tone="critical"`. */
  heading = '';
  /** `default` white bar; `critical` pink bar with a red top edge and warning icon, announced as an alert. */
  tone: 'default' | 'critical' = 'default';
  /** Sticks the bar to the bottom of the scrolling area. */
  sticky = false;
  /** Accessible name of the bar's region. Defaults to the heading. */
  label = '';

  static styles = [
    base,
    css`
      /* A size container: the narrow layout follows the bar's own width, not the window's. */
      :host { display: block; container-type: inline-size; }
      :host([sticky]) { position: sticky; bottom: 0; z-index: 10; }
      .bar {
        display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: var(--cm-space-20);
        min-height: 64px; padding: var(--cm-space-12) var(--cm-space-20);
        background: var(--cm-bg-surface); border: var(--cm-border-1) solid var(--cm-border-subtle); border-radius: var(--cm-radius-md);
      }
      :host([sticky]) .bar { box-shadow: var(--cm-shadow-sm); }
      :host([tone='critical']) .bar {
        background: var(--cm-bg-error-bar); border-color: transparent; border-top-color: var(--cm-border-critical); border-radius: 0;
      }
      .lead { flex: 1 1 280px; display: flex; align-items: center; gap: var(--cm-space-8); min-width: 0; }
      .text { min-width: 0; display: flex; flex-direction: column; gap: var(--cm-space-4); }
      .eyebrow { display: flex; align-items: center; gap: var(--cm-space-8); font-size: var(--cm-font-size-13); line-height: var(--cm-line-height-13); font-weight: 500; }
      .eyebrow[hidden] { display: none; }
      .heading { margin: 0; font-size: var(--cm-type-heading-sm-size); line-height: var(--cm-type-heading-sm-line-height); font-weight: 600; overflow-wrap: anywhere; }
      :host([tone='critical']) .heading { font-weight: 400; }
      .icon {
        flex: none; display: inline-flex; align-items: center; justify-content: center; width: 36px; height: 36px;
        border-radius: var(--cm-radius-full); background: var(--cm-bg-surface); color: var(--cm-icon-critical);
      }
      .actions { flex: 0 1 auto; min-width: 0; max-width: 100%; display: flex; flex-wrap: wrap; justify-content: flex-end; gap: var(--cm-space-8); margin-inline-start: auto; }
      @container (max-width: 640px) {
        .bar { min-height: 56px; padding: var(--cm-space-8) var(--cm-space-12); gap: var(--cm-space-8); }
        .heading { font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14); }
        .eyebrow { font-size: var(--cm-font-size-12); line-height: var(--cm-line-height-12); }
        .icon { width: 32px; height: 32px; }
        /* The actions take a row of their own and stack full width, instead of wrapping into a ragged end-aligned pile. */
        .lead { flex-basis: 100%; }
        .actions { flex: 1 1 100%; flex-direction: column; align-items: stretch; margin-inline-start: 0; }
        .actions ::slotted(*) { inline-size: 100%; }
      }
    `,
  ];

  render() {
    const critical = this.tone === 'critical';
    return html`<div class="bar" part="bar" role="region" aria-label=${this.label || this.heading || this.eyebrow || this.t('label')}>
      <div class="lead">
        ${critical ? html`<span class="icon" aria-hidden="true"><cm-icon name="alert" size="20"></cm-icon></span>` : nothing}
        <div class="text">
          <div class="eyebrow" ?hidden=${!this.eyebrow}>${this.eyebrow}<slot name="adornment"></slot></div>
          ${this.heading ? html`<p class="heading" part="heading" role=${critical ? 'alert' : nothing}>${this.heading}</p>` : nothing}
          <slot></slot>
        </div>
      </div>
      <div class="actions"><slot name="actions"></slot></div>
    </div>`;
  }
}
define('cm-action-bar', CmActionBar);

declare global { interface HTMLElementTagNameMap { 'cm-action-bar': CmActionBar } }
