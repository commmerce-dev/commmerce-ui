import { LitElement, html, css } from 'lit';
import { base, define, type Tone } from '../base.js';

/**
 * Status pill in sentence case ("Order placed", "5 open"): 12px medium text on a tinted 24px pill (owner standard, 1.6;
 * 20px in 1.5). Write the text in sentence case; since 1.5 it is shown as written (it was upper-cased with wide
 * letter-spacing before).
 * @element cm-badge
 * @slot - Status text.
 */
export class CmBadge extends LitElement {
  static properties = { tone: { reflect: true } };
  /** Colour and meaning. `neutral` for drafts and other states with no status. */
  tone: Tone | 'neutral' = 'neutral';

  static styles = [
    base,
    css`
      :host { display: inline-flex; vertical-align: middle; }
      span {
        display: inline-flex; align-items: center; box-sizing: border-box; height: var(--cm-badge-height, 24px); padding: 0 var(--cm-space-8); white-space: nowrap;
        font-size: var(--cm-font-size-12); line-height: var(--cm-line-height-12); font-weight: 500; font-variant-numeric: tabular-nums;
        border-radius: var(--cm-badge-radius, var(--cm-radius-full)); background: var(--cm-badge-bg, var(--cm-bg-tag)); color: var(--cm-text-default);
        /* The v2 look (1.33) draws every badge as a white outlined chip: --cm-badge-outline, --cm-badge-bg, --cm-badge-text and
           --cm-badge-radius are only set there, so the other looks keep the tinted pill. */
        border: var(--cm-badge-outline, 0px) solid var(--cm-border-subtle);
      }
      /* Toned badges start with a dot in the tone's colour when --cm-badge-dot is above 0 (the refined look, 1.11). */
      :host([tone]:not([tone='neutral'])) span::before {
        content: ''; flex: none; inline-size: var(--cm-badge-dot, 0px); block-size: var(--cm-badge-dot, 0px);
        margin-inline-end: var(--cm-badge-dot, 0px); border-radius: var(--cm-badge-dot-radius, var(--cm-radius-full)); background: var(--_tone, currentColor);
      }
      /* Tinted tones are laid over the surface colour, so the text keeps AA contrast on any page background. */
      :host([tone='information']) span { --_tone: var(--cm-text-information); background: var(--cm-badge-bg, var(--cm-bg-information-tint, var(--cm-bg-information-soft))); color: var(--cm-badge-text, var(--cm-text-information)); }
      :host([tone='success']) span { --_tone: var(--cm-text-success); background: var(--cm-badge-bg, var(--cm-bg-success-tint, var(--cm-bg-success-soft))); color: var(--cm-badge-text, var(--cm-text-success)); }
      :host([tone='critical']) span { --_tone: var(--cm-text-critical); background: var(--cm-badge-bg, var(--cm-bg-critical)); color: var(--cm-badge-text, var(--cm-text-critical)); }
      :host([tone='attention']) span { --_tone: var(--cm-text-attention); background: var(--cm-badge-bg, var(--cm-bg-attention)); color: var(--cm-badge-text, var(--cm-text-attention)); }
    `,
  ];

  render() {
    return html`<span part="badge"><slot></slot></span>`;
  }
}
define('cm-badge', CmBadge);

declare global { interface HTMLElementTagNameMap { 'cm-badge': CmBadge } }
