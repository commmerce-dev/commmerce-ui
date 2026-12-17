import { html, css, nothing } from 'lit';
import { base, define, focusRing } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import './icon.js';

const strings = defineStrings('documentView', {
  /** Accessible name of the list pane (rename with `list-label`). */
  listLabel: 'Documents',
  /** Accessible name of the document pane. */
  documentLabel: 'Document',
  /** Accessible name of the aside (payment, customer, history). */
  asideLabel: 'Details',
  /** The control that shows the list on a narrow screen. */
  back: 'Back to list',
  /** Read before the ribbon's text: {status} is `status`. */
  status: 'Status: {status}',
});
declare module '../localize.js' { interface CmStrings { documentView: typeof strings } }

/** Colour of the corner ribbon. */
export type DocumentStatusTone = 'neutral' | 'success' | 'attention' | 'information' | 'critical';
const TONES = new Set(['success', 'attention', 'information', 'critical']);

/**
 * A split view for invoices, bills and other documents (since 1.32): a list on the start side, and the open document
 * with its toolbar, the document itself (an HTML "paper", an image or an iframe of the PDF) and an aside with
 * payment, customer and history boxes. `status` draws a corner ribbon on the document ("Sent", "Paid", "Overdue");
 * `paper` draws the document as a white sheet that stays white, with dark ink, in the dark theme too.
 *
 * Its layout follows its own width (container queries), not the window's: 820px or wider shows the list beside the
 * document; narrower, the list hides behind a "Back to list" control (`view="list"` shows it) and the aside drops
 * below the document. From 1400px the aside sits beside the document. The list pane scrolls on its own.
 * @element cm-document-view
 * @slot list - The list of documents: a cm-resource-list, or links. Shown in the start pane.
 * @slot toolbar - Above the document: its title, a status badge and the actions (cm-button-group).
 * @slot - The document: a `.paper`-style HTML preview, an `<img>` of each page, or an `<iframe>` of the PDF.
 * @slot aside - Beside or below the document: payment, customer and history boxes (cm-card).
 * @fires cm-view-change - "Back to list" was used, or `view` changed through `showList()` / `showDocument()`. `detail: { view }`.
 * @csspart list - The list pane.
 * @csspart document - The box around the default slot (the white sheet with `paper`).
 * @csspart ribbon - The corner ribbon.
 * @cssprop --cm-document-view-list-width - Width of the list pane (default 320px).
 * @cssprop --cm-document-view-height - Height of the list pane, which scrolls on its own (default 100dvh less 120px, at least 480px).
 */
export class CmDocumentView extends CmLocalizedElement {
  static properties = {
    status: {},
    statusTone: { attribute: 'status-tone', reflect: true },
    paper: { type: Boolean, reflect: true },
    listLabel: { attribute: 'list-label', string: 'listLabel' },
    view: { reflect: true },
  };

  /** Text of the corner ribbon on the document: "Sent", "Paid", "Overdue". Empty: no ribbon. */
  status = '';
  /** Colour of the ribbon: `neutral` (default), `success` (paid), `attention` (sent, open), `information` (part paid, draft) or `critical` (overdue). */
  statusTone: DocumentStatusTone = 'neutral';
  /** Draws the document as a white sheet with a shadow. It stays white with dark ink in the dark theme, like printed paper. */
  paper = false;
  /** Accessible name of the list pane. Default: the built-in string `listLabel` ("Documents"). */
  listLabel!: string;
  /** Narrow layout only: `document` (default) shows the document with "Back to list"; `list` shows the list. Ignored when both fit. */
  view: 'document' | 'list' = 'document';

  /** Narrow layout: shows the list (what "Back to list" does). */
  showList() { this.#setView('list'); }
  /** Narrow layout: shows the document again (call it when a list item is opened without a page load). */
  showDocument() { this.#setView('document'); }

  #setView(view: 'document' | 'list') {
    if (this.view === view) return;
    this.view = view;
    this.dispatchEvent(new CustomEvent('cm-view-change', { detail: { view }, bubbles: true, composed: true }));
    if (view === 'list') this.updateComplete.then(() => this.renderRoot.querySelector<HTMLElement>('.list')?.focus({ preventScroll: true }));
  }

  static styles = [
    base,
    css`
      :host { display: block; container-type: inline-size; min-inline-size: 0; }
      .frame {
        display: grid; grid-template-columns: var(--cm-document-view-list-width, 320px) minmax(0, 1fr);
        background: var(--cm-bg-surface); border: var(--cm-border-1) solid var(--cm-border-subtle); border-radius: var(--cm-radius-lg); overflow: hidden;
      }
      .list {
        border-inline-end: var(--cm-border-1) solid var(--cm-border-subtle); overflow-y: auto; overscroll-behavior: contain;
        max-block-size: var(--cm-document-view-height, max(480px, calc(100dvh - 120px)));
        position: sticky; inset-block-start: 0; align-self: start;
      }
      .list:focus-visible { outline: 2px solid var(--cm-border-strong); outline-offset: -2px; }
      .doc { display: flex; flex-direction: column; min-inline-size: 0; }
      .bar {
        display: flex; flex-wrap: wrap; align-items: center; gap: var(--cm-space-8); padding: var(--cm-space-12) var(--cm-space-16);
        border-block-end: var(--cm-border-1) solid var(--cm-border-subtle);
      }
      .bar ::slotted(*) { min-inline-size: 0; }
      .bar.empty { display: none; }
      .backrow { display: none; }
      .back {
        display: none; align-items: center; gap: var(--cm-space-4); min-block-size: var(--cm-control-height-sm); padding: 0 var(--cm-space-8);
        margin-inline-start: calc(-1 * var(--cm-space-8)); font: inherit; font-size: var(--cm-font-size-13); font-weight: 500; color: var(--cm-text-default);
        background: none; border: 0; border-radius: var(--cm-radius-sm); cursor: pointer;
      }
      @media (hover: hover) { .back:hover { background: var(--cm-bg-hover); } }
      .back:focus-visible { ${focusRing} }
      .body { display: grid; grid-template-columns: minmax(0, 1fr); gap: var(--cm-space-20); padding: var(--cm-space-20); background: var(--cm-bg-inset); flex: 1; align-items: start; }
      .page { position: relative; overflow: hidden; min-inline-size: 0; }
      :host([paper]) .page {
        background: var(--cm-text-on-dark); color: var(--cm-text-on-accent); color-scheme: light;
        border-radius: var(--cm-radius-xs); box-shadow: var(--cm-shadow-sm); padding: var(--cm-space-40);
      }
      .page ::slotted(img), .page ::slotted(iframe) { display: block; inline-size: 100%; max-inline-size: 100%; border: 0; }
      .aside { display: flex; flex-direction: column; gap: var(--cm-space-16); min-inline-size: 0; }
      .aside.empty { display: none; }
      .ribbon {
        position: absolute; inset-block-start: var(--cm-space-20); inset-inline-end: -48px; inline-size: 176px; transform: rotate(45deg);
        padding-block: var(--cm-space-4); text-align: center; font-size: var(--cm-font-size-12); line-height: 16px; font-weight: 600;
        background: var(--cm-text-tertiary); color: var(--cm-action-primary-text); pointer-events: none;
        white-space: nowrap; overflow: hidden; text-overflow: ellipsis;
      }
      :host(:dir(rtl)) .ribbon { transform: rotate(-45deg); }
      :host([status-tone='success']) .ribbon { background: var(--cm-text-success); }
      :host([status-tone='attention']) .ribbon { background: var(--cm-text-attention); }
      :host([status-tone='information']) .ribbon { background: var(--cm-text-information); }
      :host([status-tone='critical']) .ribbon { background: var(--cm-text-critical); }
      .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); clip-path: inset(50%); white-space: nowrap; user-select: none; }
      /* From 1400px the aside sits beside the document. */
      @container (min-width: 1400px) { .body.has-aside { grid-template-columns: minmax(0, 1fr) 280px; } }
      /* Below 820px: one pane at a time. */
      @container (max-width: 819.98px) {
        .frame { grid-template-columns: minmax(0, 1fr); }
        .list { display: none; position: static; max-block-size: none; border-inline-end: 0; }
        .backrow { display: block; flex-basis: 100%; }
        .back { display: inline-flex; }
        .bar.empty { display: flex; }
        :host([view='list']) .list { display: block; }
        :host([view='list']) .doc { display: none; }
        .body { padding: var(--cm-space-12); gap: var(--cm-space-16); }
        :host([paper]) .page { padding: var(--cm-space-24) var(--cm-space-16); }
      }
      @media (forced-colors: active) { .ribbon { forced-color-adjust: none; background: CanvasText; color: Canvas; } }
      @media print {
        .frame { display: block; border: 0; }
        .list, .bar, .aside, .ribbon { display: none; }
        .body { display: block; padding: 0; background: none; }
        :host([paper]) .page { box-shadow: none; padding: 0; }
      }
    `,
  ];

  #filled = { toolbar: false, aside: false };
  #onSlot(e: Event) {
    const slot = e.target as HTMLSlotElement;
    const name = slot.name as 'toolbar' | 'aside';
    const filled = slot.assignedNodes({ flatten: true }).some((n) => n.nodeType === Node.ELEMENT_NODE || n.textContent!.trim());
    if (this.#filled[name] !== filled) { this.#filled[name] = filled; this.requestUpdate(); }
  }

  render() {
    const tone = TONES.has(this.statusTone) ? this.statusTone : 'neutral';
    return html`<div class="frame">
      <section class="list" part="list" aria-label=${this.listLabel} tabindex="-1"><slot name="list"></slot></section>
      <div class="doc">
        <div class="bar ${this.#filled.toolbar ? '' : 'empty'}">
          <div class="backrow"><button class="back" type="button" @click=${() => this.showList()}><cm-icon name="arrow-left" size="16"></cm-icon>${this.t('back')}</button></div>
          <slot name="toolbar" @slotchange=${this.#onSlot}></slot>
        </div>
        <div class="body ${this.#filled.aside ? 'has-aside' : ''}">
          <article class="page" part="document" aria-label=${this.t('documentLabel')} data-tone=${tone}>
            ${this.status ? html`<div class="ribbon" part="ribbon"><span class="sr">${this.t('status', { status: this.status })}</span><span aria-hidden="true">${this.status}</span></div>` : nothing}
            <slot></slot>
          </article>
          <aside class="aside ${this.#filled.aside ? '' : 'empty'}" aria-label=${this.t('asideLabel')}><slot name="aside" @slotchange=${this.#onSlot}></slot></aside>
        </div>
      </div>
    </div>`;
  }
}
define('cm-document-view', CmDocumentView);

declare global { interface HTMLElementTagNameMap { 'cm-document-view': CmDocumentView } }
