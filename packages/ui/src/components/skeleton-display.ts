import { html, css, nothing } from 'lit';
import { base, define } from '../base.js';
import { CmLocalizedElement } from '../localize.js';

// Card heights measured from the Figma "Skeleton Display" board (main column 910px, side column 390px).
const MAIN = [472, 90, 90, 251];
const SIDE = [94, 266, 134, 191, 138];

/**
 * A whole-page loading placeholder: a page header bar and grey cards laid out like a detail page.
 * Show it while the first data for a page loads, then replace it with the page. Announces "Loading"
 * once to screen readers.
 * @element cm-skeleton-display
 */
export class CmSkeletonDisplay extends CmLocalizedElement {
  static properties = {
    layout: { reflect: true },
    navigation: { type: Boolean, reflect: true },
    label: { string: 'loading' },
  };

  /** `two-column` (main cards plus a side column, as on detail pages) or `one-column` (lists and settings). */
  layout: 'two-column' | 'one-column' = 'two-column';
  /** Adds a 250px side-navigation placeholder on the left. Admin chrome: for Commmerce products only, not for apps. */
  navigation = false;
  /** What screen readers announce while it shows. Default: the built-in string `loading` ("Loading"). */
  label!: string;

  static styles = [
    base,
    css`
      :host { display: block; container-type: inline-size; }
      .page { display: grid; grid-template-columns: 1fr; gap: var(--cm-space-8); }
      :host([navigation]) .page { grid-template-columns: 250px minmax(0, 1fr); }
      .nav { grid-row: span 2; border-radius: var(--cm-radius-lg); min-height: 100%; }
      .body { display: grid; grid-template-columns: minmax(0, 7fr) minmax(0, 3fr); gap: var(--cm-space-8); align-items: start; }
      :host([layout='one-column']) .body { grid-template-columns: minmax(0, 1fr); }
      :host([layout='one-column']) .side { display: none; }
      .col { display: grid; gap: var(--cm-space-8); }
      .bone {
        display: block; border-radius: var(--cm-radius-md); background: var(--cm-thumb-bg);
        animation: pulse 1.6s ease-in-out infinite;
      }
      .head { height: 80px; }
      /* thumb-bg shows on the page and on cards in both themes (input-filled was lighter than the page); it pulses by fading. */
      @keyframes pulse { 50% { opacity: 0.55; } }
      @media (prefers-reduced-motion: reduce) { .bone { animation: none; } }
      @media (forced-colors: active) { .bone { border: 1px solid CanvasText; } }
      .sr { position: absolute; width: 1px; height: 1px; margin: -1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
      /* One column when the skeleton itself is narrow (a phone, a side panel), not only when the window is. */
      @container (max-width: 768px) {
        :host([navigation]) .page { grid-template-columns: minmax(0, 1fr); }
        .nav { display: none; }
        .body { grid-template-columns: minmax(0, 1fr); }
        .head { height: 60px; }
      }
    `,
  ];

  render() {
    const bones = (hs: number[]) => hs.map((h) => html`<span class="bone" style="height:${h}px"></span>`);
    return html`<div class="wrap" part="skeleton-display" aria-busy="true">
      <span class="sr" role="status">${this.label}</span>
      <div class="page" aria-hidden="true">
        ${this.navigation ? html`<span class="bone nav"></span>` : nothing}
        <span class="bone head"></span>
        <div class="body">
          <div class="col main">${bones(this.layout === 'one-column' ? [472, 251] : MAIN)}</div>
          <div class="col side">${bones(SIDE)}</div>
        </div>
      </div>
    </div>`;
  }
}
define('cm-skeleton-display', CmSkeletonDisplay);

declare global { interface HTMLElementTagNameMap { 'cm-skeleton-display': CmSkeletonDisplay } }
