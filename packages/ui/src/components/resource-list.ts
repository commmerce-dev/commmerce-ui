import { html, css, nothing } from 'lit';
import { base, define, nextId, safeHref } from '../base.js';
import { CmLocalizedElement, defineStrings, pluralCategory } from '../localize.js';
import { adoptDensity } from '../density.js';
import './icon.js';
import './action-menu.js';

const itemStrings = defineStrings('resourceItem', {
  /** Accessible name of a row's checkbox. */
  select: 'Select {name}',
});
const strings = defineStrings('resourceList', {
  /** Default nouns, when `resource-name` isn't set. */
  resourceName: 'item',
  resourceNamePlural: 'items',
  /** Visible label of the select-all box; `selectPageHidden` follows it for screen readers only. */
  select: 'Select',
  selectPageHidden: 'all {count} {resource} on this page',
  /** Accessible name of the menu next to the select-all box, and its choices. */
  selectionOptions: 'Selection options',
  selectPage: 'Select all {count} on this page',
  selectAll: 'Select all {count} {resource}',
  selectNone: 'Select none',
  /** Selection status. `{resource}` is singular or plural to match `{count}`. */
  selected: '{count} {resource} selected.',
  allSelected: 'All {count} {resource} selected.',
  clearSelection: 'Clear selection',
  /** Accessible name of the spinner while loading. */
  loading: 'Loading {resource}',
});
declare module '../localize.js' { interface CmStrings { resourceItem: typeof itemStrings; resourceList: typeof strings } }

/** The same 2px tick and dash as cm-checkbox (checkbox.ts), so the list's boxes look exactly like one. */
const tick = html`<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6.2 4.8 9 10 3" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
const dash = html`<svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2 6h8" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>`;

const checkboxStyles = css`
  .check { position: relative; display: inline-flex; flex: none; width: 16px; height: 16px; }
  .check input { position: absolute; inset: 0; width: 100%; height: 100%; margin: 0; opacity: 0; cursor: pointer; }
  .check input:disabled { cursor: not-allowed; }
  .box {
    width: 100%; height: 100%; display: inline-flex; align-items: center; justify-content: center; pointer-events: none;
    color: var(--cm-text-default); background: var(--cm-bg-surface);
    border: var(--cm-border-1) solid var(--cm-border-strong); border-radius: var(--cm-radius-xs);
  }
  @media (hover: hover) { .check:hover input:not(:disabled) + .box { border-color: var(--cm-text-default); background: var(--cm-bg-hover); } }
  .check input:focus-visible + .box { outline: 2px solid var(--cm-border-strong); outline-offset: 2px; }
  .check input:disabled + .box { border-color: var(--cm-border-subtle); background: var(--cm-bg-input-filled); }
`;

/**
 * A row in a `cm-resource-list`: a checkbox when the list is selectable, an optional thumbnail and
 * any content. With `href` the whole row is a link; otherwise clicking a selectable row ticks it.
 * @element cm-resource-item
 * @slot - Row content: name, details, badges. To line up with a `cm-table-header`, set `columns` and give one element per column.
 *   A cell with `data-align="end"` (a total, a quantity) sits at the column's end edge, under an `align="end"` header (since 1.29.0).
 * @slot media - A 40px thumbnail (32px in lists 640px wide or less and in compact rows): a `cm-thumbnail` (recommended; `alt=""` when the row names the product), an `<img>`, or a `cm-icon` (centred in the square, for settings and navigation lists).
 * @slot actions - Buttons at the end of the row. They do not toggle selection. When the row is too narrow for the
 *   content and the buttons (the content would get narrower than 12rem), they wrap onto a line of their own
 *   under the content, at the start: in a list 640px wide or less (the list's own width) by default, at any width with `actions="wrap"` (issue #31).
 * @fires cm-resource-select - `detail: { value, selected }` when the merchant ticks or unticks the row. The list handles it.
 */
export class CmResourceItem extends CmLocalizedElement {
  static properties = {
    value: { reflect: true },
    selected: { type: Boolean, reflect: true },
    disabled: { type: Boolean, reflect: true },
    href: {},
    label: {},
    selectable: { type: Boolean, reflect: true },
    columns: { type: Boolean, reflect: true },
    mobile: { reflect: true },
    actions: { reflect: true },
    _hasActions: { state: true },
  };

  /** Identifies the row in the list's `selected` array. */
  value = '';
  /** The row is ticked. */
  selected = false;
  /** The row cannot be selected or opened. */
  disabled = false;
  /** Makes the row a link to the resource's page. */
  href = '';
  /** Name for the checkbox and link, e.g. the product name. Defaults to the row's text. */
  label = '';
  /** Shows the checkbox. Set by the parent list from its own `selectable`. */
  selectable = false;
  /**
   * Lays the row's content out on the `--cm-table-columns` grid (set it on the list), one child element per column,
   * `space-20` apart: the same grid as a `cm-table-header` in the list's `header` slot, so cells sit under their headings.
   */
  columns = false;
  /**
   * How the `actions` slot behaves when the row gets narrow (issue #31, since 1.6). `auto` (default): in a list 640px wide or
   * less (the list's own width, not the window's) the buttons wrap onto their own line under the content once the content would get narrower than 12rem.
   * `wrap`: the same at any width. `inline`: the buttons always stay on the content's line (the 1.5 behaviour).
   * Rows with `columns` keep their actions inline unless `actions="wrap"`.
   */
  actions: 'auto' | 'wrap' | 'inline' = 'auto';
  /**
   * With `columns`, how the row lays out in a list 640px wide or less (the list's own width). Set by the parent list from its own `mobile`.
   * `stack`: the first cell gets a line of its own and the other cells follow on the next line, side by side.
   * Unset: the columns stay on one line.
   */
  mobile?: 'stack';

  _hasActions = false;
  #internals = this.attachInternals();

  constructor() {
    super();
    this.#internals.role = 'listitem';
  }

  connectedCallback() {
    super.connectedCallback();
    // Also as an attribute, so checkers that don't read ElementInternals (axe-core) see the list item too.
    if (!this.hasAttribute('role')) this.setAttribute('role', 'listitem');
  }

  static styles = [
    base,
    checkboxStyles,
    css`
      :host { display: block; position: relative; border-bottom: var(--cm-border-1) solid var(--cm-border-subtle); }
      :host(:last-child) { border-bottom: 0; }
      /* 56px rows (a 40px thumbnail with space-8 above and below), 14px text; compact density (since 1.6): 40px rows,
         a 32px thumbnail with space-4 above and below. The list (or a data-cm-density ancestor) sets the custom
         properties, see density.ts. A cm-table-header in the list's header slot mirrors the inline geometry
         (resource-rows in table-header.ts): change both together. */
      .row {
        display: flex; align-items: center; gap: var(--cm-space-12); box-sizing: border-box;
        min-height: var(--cm-resource-row-height, 56px);
        padding: var(--cm-resource-row-padding, 8px) calc(var(--_cm-row-inset, 0px) + var(--cm-space-8));
        font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14);
      }
      @media (pointer: coarse) { .row { min-height: max(var(--cm-resource-row-height, 56px), var(--cm-control-height-touch, 44px)); } }
      @media (hover: hover) { :host(:hover:not([disabled])) .row { background: var(--cm-bg-hover); } }
      :host([selected]) .row { background: var(--cm-bg-selected); }
      :host([selectable]:not([href]):not([disabled])) .row { cursor: pointer; }
      :host([disabled]) .row { color: var(--cm-text-tertiary); }
      .media { display: contents; }
      ::slotted([slot='media']) {
        flex: none; width: var(--cm-resource-media-size, 40px); height: var(--cm-resource-media-size, 40px); object-fit: cover; border-radius: var(--cm-radius-sm); background: var(--cm-thumb-bg);
      }
      ::slotted(cm-thumbnail[slot='media']) { --cm-thumbnail-size: var(--cm-resource-media-size, 40px); background: none; }
      /* An icon as the media (a settings or navigation list): centred in the square, in the icon colour (1.8.1). */
      ::slotted(cm-icon[slot='media']) { display: inline-grid; place-items: center; box-sizing: border-box; color: var(--cm-icon-default); }
      .content { flex: 1; min-width: 0; }
      :host([columns]) .content {
        display: grid; grid-template-columns: var(--cm-table-columns, minmax(0, 1fr)); column-gap: var(--cm-space-20); align-items: center;
      }
      /* Cells wrap between words; a value with no break in it (an email, a long SKU) ends with an ellipsis instead of
         breaking mid-word ("asha@ra/otextiles.i/n"). overflow: clip with a margin keeps focus rings inside the cell visible. */
      :host([columns]) ::slotted(*) { min-width: 0; overflow-wrap: normal; overflow: clip; overflow-clip-margin: var(--cm-space-4); text-overflow: ellipsis; }
      /* A number column (a total, a quantity) lines up at its end edge, under an \`align="end"\` table header column. */
      :host([columns]:not([narrow])) ::slotted([data-align='end']) { text-align: end; }
      a { position: absolute; inset: 0; z-index: 0; border-radius: var(--cm-radius-xs); }
      a:focus-visible { outline: 2px solid var(--cm-border-strong); outline-offset: -2px; }
      .check, .actions { position: relative; z-index: 1; }
      .actions { display: flex; flex-wrap: wrap; gap: var(--cm-space-8); }
      /* Wrapping actions (#31): the row wraps, the content keeps at least 12rem, so the buttons drop to their own line
         (at the start) when content and buttons don't fit side by side. */
      :host([actions='wrap']) .row.has-actions { flex-wrap: wrap; }
      :host([actions='wrap']) .has-actions .content { flex: 1 1 12rem; }
      .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
      /* Narrow: the list's own width, not the window's, so a list in a side panel or a narrow column switches too. The
         list measures itself and sets "narrow" on its rows (an attribute, not a container query across the shadow
         boundary, which WebKit doesn't resolve). */
      :host([narrow]:not([actions='inline']):not([columns])) .row.has-actions { flex-wrap: wrap; }
      :host([narrow]:not([actions='inline']):not([columns])) .has-actions .content { flex: 1 1 12rem; }
      :host([narrow]) .row { gap: var(--cm-space-8); padding-inline: var(--_cm-row-inset, 0px); }
      :host([narrow]) .check { width: 20px; height: 20px; }
      :host([narrow]) ::slotted([slot='media']) { width: 32px; height: 32px; }
      :host([narrow]) ::slotted(cm-thumbnail[slot='media']) { --cm-thumbnail-size: 32px; }
      /* mobile="stack" (1.13): the first cell on its own line, the others after it, wrapping as words, not letters. */
      :host([narrow][columns][mobile='stack']) .content { display: flex; flex-wrap: wrap; align-items: center; gap: var(--cm-space-4) var(--cm-space-12); }
      :host([narrow][columns][mobile='stack']) ::slotted(:first-child) { flex: 1 1 100%; }
    `,
  ];

  #onActions(e: Event) {
    this._hasActions = (e.target as HTMLSlotElement).assignedNodes().some((n) => n.nodeType === Node.ELEMENT_NODE || n.textContent?.trim());
  }

  /** Accessible name: `label` or the row's text. */
  get name() {
    return this.label || this.textContent!.replace(/\s+/g, ' ').trim();
  }

  /** Ticks or unticks the row and fires `cm-resource-select`. */
  toggle(force?: boolean) {
    if (this.disabled) return;
    const next = force ?? !this.selected;
    if (next === this.selected) return;
    this.selected = next;
    this.dispatchEvent(new CustomEvent('cm-resource-select', { detail: { value: this.value, selected: next }, bubbles: true, composed: true }));
  }

  updated(changed: Map<string, unknown>) {
    // The app can set `selected` or `disabled` itself (say, clearing rows after a bulk action): the list's toolbar
    // (count, header checkbox, bulk actions) follows. A row it unticks also ends "all matching selected".
    if (!changed.has('selected') && !changed.has('disabled')) return;
    const list = this.parentElement;
    if (list instanceof CmResourceList) list._rowChanged(changed.get('selected') === true && !this.selected);
  }

  #onRowClick(e: MouseEvent) {
    if (!this.selectable || safeHref(this.href) || this.disabled) return;
    const path = e.composedPath();
    if (path.some((n) => n instanceof HTMLElement && n !== this && n.matches('a, button, input, select, textarea, label, [role="button"], cm-button'))) return;
    if (getSelection()?.toString()) return;
    this.toggle();
  }

  render() {
    return html`
      ${safeHref(this.href) && !this.disabled ? html`<a href=${safeHref(this.href) ?? nothing} part="link"><span class="sr">${this.name}</span></a>` : nothing}
      <div class=${this._hasActions ? 'row has-actions' : 'row'} part="row" @click=${this.#onRowClick}>
        ${this.selectable
          ? html`<span class="check" part="checkbox"><input type="checkbox" aria-label=${this.t('select', { name: this.name })} .checked=${this.selected}
              ?disabled=${this.disabled} @change=${(e: Event) => this.toggle((e.target as HTMLInputElement).checked)} />
              <span class="box" aria-hidden="true">${this.selected ? tick : nothing}</span></span>`
          : nothing}
        <span class="media"><slot name="media"></slot></span>
        <div class="content" part="content"><slot></slot></div>
        <div class="actions" part="actions"><slot name="actions" @slotchange=${this.#onActions}></slot></div>
      </div>
    `;
  }
}
define('cm-resource-item', CmResourceItem);

/**
 * A list of products, orders, customers or other resources, with optional bulk selection.
 * When `selectable`, the list's header row (a slim grey bar at the top) has a select-all box lined up with the rows' checkboxes and,
 * next to it, a small chevron menu (this page, all matching, none). Once something is selected the same row shows
 * "2 products selected", a button to select all matching results when there are more than the rows, and the bulk actions.
 * With a `cm-table-header` in the `header` slot, that header is the row: the box sits in its checkbox column, and the
 * selection status and bulk actions cover the column names while rows are selected. (Until something is selected the
 * chevron is hidden there, since the column names use its room; the box selects the page.)
 * Put a `cm-table-header` in the `header` slot for column names and `cm-pagination` under the list.
 * The list lines a slotted `cm-table-header` up with its rows (it sets the header's `resource-rows`): lay each row's
 * content out as a grid with `grid-template-columns: var(--cm-table-columns)` and `column-gap: var(--cm-space-20)`,
 * and set `--cm-table-columns` on the list.
 * @element cm-resource-list
 * @slot - `cm-resource-item` rows.
 * @slot header - A `cm-table-header` (or anything) above the rows. A `cm-table-header` here is lined up with the rows, checkbox column included, and shares its row with the select-all box.
 * @slot bulk-actions - Buttons that act on the selection, e.g. "Bulk orders". Shown once a row is selected, in the header row: use `size="slim"` buttons (32px, in the 40px row).
 * @slot actions - Buttons at the end of the header row, e.g. "Customise columns". With a slotted header they get a row of their own above it.
 * @slot empty - Shown instead of the rows when there are none, e.g. a `cm-empty-state`.
 * @fires cm-selection-change - `detail: { selected, all }`: values of the selected rows, and whether every matching resource (all `total`) is selected.
 */
export class CmResourceList extends CmLocalizedElement {
  static properties = {
    selectable: { type: Boolean, reflect: true },
    total: { type: Number },
    resourceName: { attribute: 'resource-name', string: 'resourceName' },
    resourceNamePlural: { attribute: 'resource-name-plural' },
    loading: { type: Boolean, reflect: true },
    allSelected: { type: Boolean, attribute: 'all-selected', reflect: true },
    hideSelectMenu: { type: Boolean, attribute: 'hide-select-menu' },
    label: {},
    density: { reflect: true },
    mobile: { reflect: true },
    _count: { state: true },
    _rows: { state: true },
    _hasHeader: { state: true },
    _hasTable: { state: true },
    _hasActions: { state: true },
  };

  /** Rows get checkboxes and the selection toolbar appears. */
  selectable = false;
  /** Number of resources matching the current filter across all pages. When higher than the rows shown, offers "Select all". */
  total = 0;
  /** Singular noun, e.g. "product". Default: the built-in string `resourceName` ("item"). */
  resourceName!: string;
  /** Plural noun. Defaults to the singular plus "s" (or the built-in `resourceNamePlural`, "items", when `resource-name` isn't set). */
  resourceNamePlural = '';
  /** Dims the rows and shows a spinner while results load. */
  loading = false;
  /** Every matching resource is selected, not just the rows on this page. */
  allSelected = false;
  /** Hides the menu next to the select box (select this page, select all matching, select none). */
  hideSelectMenu = false;
  /** Accessible name of the list, e.g. "Products". Defaults to the plural noun. */
  label = '';
  /**
   * Row height (since 1.6): `comfortable` 56px rows with 40px thumbnails, or `compact` 40px rows with 32px thumbnails.
   * Unset: the nearest `data-cm-density` on an ancestor, else comfortable. On touch screens rows are at least 44px tall.
   */
  density?: 'comfortable' | 'compact';
  /**
   * How rows with `columns` (and a `cm-table-header` in the `header` slot) lay out when the list is 640px wide or less (since 1.13; the list's own width, not the window's,
   * so it also applies in a side panel or a narrow column).
   * `columns` (default): every column stays on the row's one line. `stack`: each row's first cell gets a line of its
   * own and the other cells follow on the next line; the header's column names wrap the same way, so sorting still works.
   * Use `stack` when the columns can't fit a phone.
   */
  mobile: 'columns' | 'stack' = 'columns';

  _count = 0;
  _rows = 0;
  _hasHeader = false;
  _hasTable = false;
  _hasActions = false;
  #id = nextId('cm-rl');
  #headers = new Set<HTMLElement>();

  static styles = [
    base,
    checkboxStyles,
    css`
      /* overflow: clip rounds everything inside to the list's corners: the selection bar and a hovered first or last row
         no longer paint square corners over the rounded card. (Menus and tooltips use the top layer or position: fixed.) */
      :host {
        display: block; position: relative; background: var(--cm-bg-surface); border-radius: var(--cm-radius-md); overflow: clip;
        --_pad: var(--cm-space-12); --_cm-row-inset: var(--_pad);
      }
      /* Directly inside a flush cm-card (1.26.1): the rows' checkboxes and content line up with the card's heading
         (--cm-card-padding, which drops to 16px on narrow cards), and the list's corners are square except where it meets
         the card's own rounded edge (data-cm-card-edge, measured). --_cm-list-pad tells a slotted cm-table-header. */
      :host([data-cm-in-card]) { --_pad: calc(var(--cm-card-padding, var(--cm-space-24)) - var(--cm-space-8)); border-radius: 0; }
      :host([data-cm-in-card][narrow]) { --_pad: var(--cm-card-padding, var(--cm-space-16)); }
      :host { --_cm-list-pad: var(--_pad); }
      :host([data-cm-card-edge~='top']) { border-start-start-radius: calc(var(--cm-radius-md) - var(--cm-border-1)); border-start-end-radius: calc(var(--cm-radius-md) - var(--cm-border-1)); }
      :host([data-cm-card-edge~='bottom']) { border-end-start-radius: calc(var(--cm-radius-md) - var(--cm-border-1)); border-end-end-radius: calc(var(--cm-radius-md) - var(--cm-border-1)); }
      /* Density (since 1.6): the rows are this element's children, so they inherit these. See density.ts. */
      :host([density='compact']) { --cm-resource-row-height: 40px; --cm-resource-row-padding: 4px; --cm-resource-media-size: 32px; }
      :host([density='comfortable']) { --cm-resource-row-height: 56px; --cm-resource-row-padding: 8px; --cm-resource-media-size: 40px; }
      /* The header row. Rows pad --_pad + space-8 inside (--_pad on phones), so their 16px
         checkbox starts space-20 from the edge (space-12 on phones, 20px box). The header row runs edge to edge and puts
         its box at the same place. The slotted header and the toolbar share one grid cell: the toolbar lies over the
         header's checkbox column, and while rows are selected it covers the column names. */
      .head { display: grid; grid-template-columns: minmax(0, 1fr); padding: 0 var(--_pad); }
      .head:not(.on) { display: none; }
      .head.over > * { grid-area: 1 / 1; }
      .head:not(.over) .toolbar { order: -1; }
      .head:not(.over) .header { padding-block-start: var(--cm-space-8); }
      .header:not(.has) { display: none; }
      .toolbar {
        position: relative; z-index: 1; display: flex; flex-wrap: wrap; align-items: center; gap: var(--cm-space-4) var(--cm-space-8);
        box-sizing: border-box; min-height: var(--cm-table-header-height, 40px);
        margin-inline: calc(-1 * var(--_pad)); padding-block: var(--cm-space-4); padding-inline: calc(var(--_pad) + var(--cm-space-8)) var(--_pad);
        font-size: var(--cm-font-size-13); line-height: var(--cm-line-height-13);
        background: var(--cm-bg-hover); box-shadow: inset 0 var(--cm-border-1) 0 var(--cm-border-subtle), inset 0 calc(-1 * var(--cm-border-1)) 0 var(--cm-border-subtle);
      }
      /* Over a slotted header with nothing selected: only the box shows, in the header's checkbox column. */
      .toolbar.over:not(.busy) { background: none; box-shadow: none; pointer-events: none; }
      .toolbar.over:not(.busy) > * { pointer-events: auto; }
      .select { display: inline-flex; align-items: center; gap: var(--cm-space-4); }
      .select label { cursor: pointer; font-weight: 500; }
      .select .label[hidden] { display: none; }
      .select cm-action-menu::part(trigger) { width: var(--cm-space-24); min-height: var(--cm-space-24); border-radius: var(--cm-radius-xs); }
      .select cm-action-menu[hidden] { display: none; }
      .bulk { display: flex; flex-wrap: wrap; gap: var(--cm-space-8); }
      .bulk[hidden] { display: none; }
      .status { font-weight: 500; font-variant-numeric: tabular-nums; }
      .status:empty { display: none; }
      .status button { font: inherit; font-weight: 500; color: inherit; text-decoration: underline; background: none; border: 0; padding: 0; cursor: pointer; }
      .status button:focus-visible { outline: 2px solid var(--cm-border-strong); outline-offset: 2px; }
      .actions { display: flex; gap: var(--cm-space-8); margin-inline-start: auto; }
      .actions:not(.has) { display: none; }
      .top { display: flex; justify-content: flex-end; gap: var(--cm-space-8); padding: var(--cm-space-8) var(--_pad); }
      .top:not(.has) { display: none; }
      .body { position: relative; }
      /* Rows run edge to edge (1.17.1, owner rule: a hover or selected row is highlighted across the full width). The
         list's --_pad inset lives in each row's padding instead (--_cm-row-inset), so content stays where it was. */
      /* No inset above or below the rows: the first and last rows meet the list's edges alike (a hovered last row fills to the edge). */
      .list { padding: 0; }
      :host([loading]) .list ::slotted(*) { opacity: 0.4; }
      .spinner {
        position: absolute; inset-inline-start: 50%; top: 50%; width: 48px; height: 48px; margin: -24px; border-radius: 50%;
        border: 4px solid var(--cm-thumb-bg); border-top-color: var(--cm-icon-selected); animation: spin 0.8s linear infinite;
      }
      @keyframes spin { to { transform: rotate(360deg); } }
      @media (prefers-reduced-motion: reduce) { .spinner { animation-duration: 2.4s; } }
      .empty:not(.show) { display: none; }
      .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
      :host([narrow]) .toolbar { padding-inline: var(--_pad); }
      :host([narrow]) .toolbar .check { width: 20px; height: 20px; }
      :host([narrow]) .spinner { width: 32px; height: 32px; margin: -16px; border-width: 3px; }
    `,
  ];

  connectedCallback() {
    super.connectedCallback();
    adoptDensity(this);
    const parent = this.parentElement;
    this.toggleAttribute('data-cm-in-card', parent?.localName === 'cm-card' && parent.hasAttribute('flush'));
    this.#ro?.observe(this);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#ro?.disconnect();
  }

  // Narrow (640px or less) by the list's own width, from a ResizeObserver: reflected as a "narrow" attribute on the list
  // and on the rows (and headers) it owns, which style themselves with :host([narrow]). A container query can't be used:
  // WebKit doesn't resolve a row's query against the list across the shadow boundary.
  #narrow = false;
  // Applied in the next frame: changing layout inside a ResizeObserver callback makes WebKit report a
  // "ResizeObserver loop" error when that change resizes another observed element.
  #ro = typeof ResizeObserver === 'function' ? new ResizeObserver(() => requestAnimationFrame(() => this.#measure())) : null;

  /** Reads the list's width now (also before the first observation, so the first paint is already right). */
  #measure() {
    this.#measureEdges();
    const w = this.getBoundingClientRect().width, narrow = w > 0 && w <= 640;
    if (narrow === this.#narrow) return;
    this.#narrow = narrow;
    this.#applyNarrow();
  }

  firstUpdated() { this.#measure(); }

  /** In a flush card: which of the card's rounded edges the list touches (none under a heading, say). */
  #measureEdges() {
    if (!this.hasAttribute('data-cm-in-card')) { this.removeAttribute('data-cm-card-edge'); return; }
    const card = this.parentElement!.getBoundingClientRect(), me = this.getBoundingClientRect();
    const edges = [me.top - card.top <= 2 && 'top', card.bottom - me.bottom <= 2 && 'bottom'].filter(Boolean).join(' ');
    if (edges) this.setAttribute('data-cm-card-edge', edges); else this.removeAttribute('data-cm-card-edge');
  }

  #applyNarrow() {
    this.toggleAttribute('narrow', this.#narrow);
    for (const el of [...this.items, ...this.#headers]) el.toggleAttribute('narrow', this.#narrow);
  }

  constructor() {
    super();
    this.addEventListener('cm-resource-select', (e) => {
      if (e.target === this) return;
      this.allSelected = false;
      this.#sync();
      this.#emit();
    });
  }

  /** The `cm-resource-item` rows. */
  get items(): CmResourceItem[] {
    return [...this.querySelectorAll(':scope > cm-resource-item')] as CmResourceItem[];
  }

  /** Values of the selected rows on this page. */
  get selected(): string[] {
    return this.items.filter((i) => i.selected).map((i) => i.value);
  }

  #plural() {
    if (this.resourceNamePlural) return this.resourceNamePlural;
    const own = this.resourceName;
    // A custom singular keeps the old rule (plus "s"); the built-in noun has its own plural.
    return own !== this.t('resourceName') ? `${own}s` : this.t('resourceNamePlural');
  }

  /** Tells each `cm-table-header` in the header slot to line up with the rows (`resource-rows`). */
  #syncHeaders(slot = this.renderRoot?.querySelector<HTMLSlotElement>('slot[name="header"]')) {
    if (!slot) return;
    const found = new Set<HTMLElement>();
    for (const el of slot.assignedElements()) {
      if (el.localName === 'cm-table-header') found.add(el as HTMLElement);
      el.querySelectorAll<HTMLElement>('cm-table-header').forEach((h) => found.add(h));
    }
    for (const h of this.#headers) if (!found.has(h)) { h.removeAttribute('resource-rows'); h.removeAttribute('mobile'); h.removeAttribute('narrow'); }
    for (const h of found) {
      h.setAttribute('resource-rows', this.selectable ? 'selectable' : 'plain');
      h.toggleAttribute('narrow', this.#narrow);
      if (this.mobile === 'stack') h.setAttribute('mobile', 'stack'); else h.removeAttribute('mobile');
    }
    this.#headers = found;
    this._hasTable = found.size > 0;
  }

  #onHeaderSlot = (e: Event) => {
    const slot = e.target as HTMLSlotElement;
    this._hasHeader = slot.assignedElements().length > 0;
    this.#syncHeaders(slot);
  };

  #onActionsSlot = (e: Event) => {
    this._hasActions = (e.target as HTMLSlotElement).assignedElements().length > 0;
  };

  #sync() {
    const items = this.items;
    items.forEach((i) => { i.selectable = this.selectable; i.mobile = this.mobile === 'stack' ? 'stack' : undefined; i.toggleAttribute('narrow', this.#narrow); });
    this._rows = items.length;
    this._count = items.filter((i) => i.selected).length;
  }

  /** @internal A row's `selected` or `disabled` changed, from the app or the list: refresh the toolbar. */
  _rowChanged(unselected: boolean) {
    if (unselected) this.allSelected = false;
    // One refresh for all the rows that changed in this moment: each row reported itself and every refresh walked
    // every row, so 3000 rows took seconds to render (review P17).
    if (this.#rowSyncQueued) return;
    this.#rowSyncQueued = true;
    queueMicrotask(() => {
      this.#rowSyncQueued = false;
      if (!this.isConnected) return;
      this.#sync();
      this.requestUpdate();
    });
  }
  #rowSyncQueued = false;

  #emit() {
    this.dispatchEvent(new CustomEvent('cm-selection-change', { detail: { selected: this.selected, all: this.allSelected }, bubbles: true, composed: true }));
  }

  /** Ticks or unticks every enabled row on this page. */
  selectPage(select = true) {
    this.items.forEach((i) => { if (!i.disabled) i.selected = select; });
    if (!select) this.allSelected = false;
    this.#sync();
    this.#emit();
  }

  /** Selects every matching resource (`total`), including rows on other pages. */
  selectAll() {
    this.items.forEach((i) => { if (!i.disabled) i.selected = true; });
    this.allSelected = true;
    this.#sync();
    this.#emit();
  }

  /** Clears the selection. */
  clearSelection() { this.selectPage(false); }

  #menuSelect = (e: CustomEvent<{ value: string }>) => {
    e.stopPropagation(); // the list's own menu: don't leak its cm-select to the page
    const v = e.detail.value;
    if (v === 'page') this.selectPage(true);
    else if (v === 'all') this.selectAll();
    else if (v === 'none') this.clearSelection();
  };

  updated(changed: Map<string, unknown>) {
    if (changed.has('selectable') || changed.has('mobile')) { this.#sync(); this.#syncHeaders(); }
    // The actions slot moves (into its own row above a slotted header) when the header arrives, and the new slot
    // fires no slotchange for buttons that were already assigned: read it after every render, or the buttons stay
    // hidden at 0x0 (review P13, the list template's Export button).
    const has = !!this.renderRoot.querySelector<HTMLSlotElement>('slot[name="actions"]')?.assignedElements().length;
    if (has !== this._hasActions) this._hasActions = has;
  }

  render() {
    const n = this._count;
    const rows = this._rows;
    const enabled = this.items.filter((i) => !i.disabled).length;
    const all = enabled > 0 && n >= enabled;
    const plural = this.#plural();
    const noun = (x: number) => (pluralCategory(x, this.locale) === 'one' ? this.resourceName : plural);
    const more = this.total > rows;
    let status: unknown = nothing;
    if (this.allSelected) {
      status = html`${this.t('allSelected', { count: Math.max(this.total, n), resource: plural })} <button type="button" @click=${() => this.clearSelection()}>${this.t('clearSelection')}</button>`;
    } else if (n) {
      status = html`${this.t('selected', { count: n, resource: noun(n) })}${all && more
        ? html` <button type="button" @click=${() => this.selectAll()}>${this.t('selectAll', { count: this.total, resource: plural })}</button>` : nothing}`;
    }
    const busy = n > 0 || this.allSelected;
    const over = this._hasTable;
    // The chevron needs the room the column names use, so over a header it waits until something is selected.
    const menu = !this.hideSelectMenu && (!over || busy);
    const actions = html`<slot name="actions" @slotchange=${this.#onActionsSlot}></slot>`;
    return html`
      ${this.selectable && over ? html`<div class="top ${this._hasActions ? 'has' : ''}" part="top-actions">${actions}</div>` : nothing}
      <div class="head ${this.selectable || this._hasHeader ? 'on' : ''} ${over ? 'over' : ''}">
        <div class="header ${this._hasHeader ? 'has' : ''}"><slot name="header" @slotchange=${this.#onHeaderSlot}></slot></div>
        ${this.selectable
          ? html`<div class="toolbar ${over ? 'over' : ''} ${busy ? 'busy' : ''}" part="toolbar">
            <span class="select" part="select">
              <span class="check"><input id="${this.#id}-all" type="checkbox" .checked=${all} .indeterminate=${n > 0 && !all}
                ?disabled=${!enabled} @change=${(e: Event) => this.selectPage((e.target as HTMLInputElement).checked)} />
                <span class="box" aria-hidden="true">${n > 0 && !all ? dash : all ? tick : nothing}</span></span>
              ${this.hideSelectMenu ? nothing : html`<cm-action-menu icon-only icon="chevron-down" part="select-menu" label=${this.t('selectionOptions')} ?hidden=${!menu}
                .items=${[
                  { label: this.t('selectPage', { count: enabled }), value: 'page', disabled: !enabled },
                  ...(more ? [{ label: this.t('selectAll', { count: this.total, resource: plural }), value: 'all' }] : []),
                  { label: this.t('selectNone'), value: 'none', disabled: !n && !this.allSelected },
                ]} @cm-select=${this.#menuSelect}></cm-action-menu>`}
              <label for="${this.#id}-all" class=${over || busy ? 'sr' : 'label'}>${this.t('select')}<span class="sr"> ${this.t('selectPageHidden', { count: rows, resource: noun(rows) })}</span></label>
            </span>
            <span class="status" part="status" role="status">${status}</span>
            <span class="bulk" ?hidden=${!n}><slot name="bulk-actions"></slot></span>
            ${over ? nothing : html`<span class="actions ${this._hasActions ? 'has' : ''}">${actions}</span>`}
          </div>`
          : nothing}
      </div>
      <div class="body">
        <div class="list" part="list" role="list" aria-label=${this.label || plural.replace(/^./, (c) => c.toUpperCase())} aria-busy=${this.loading ? 'true' : 'false'}>
          <slot @slotchange=${() => this.#sync()}></slot>
        </div>
        ${this.loading ? html`<span class="spinner" part="spinner" role="progressbar" aria-label=${this.t('loading', { resource: plural })}></span>` : nothing}
      </div>
      <div class="empty ${rows || this.loading ? '' : 'show'}"><slot name="empty"></slot></div>
    `;
  }
}
define('cm-resource-list', CmResourceList);

declare global {
  interface HTMLElementTagNameMap { 'cm-resource-list': CmResourceList; 'cm-resource-item': CmResourceItem }
}
