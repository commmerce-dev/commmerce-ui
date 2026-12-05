import { html, css, nothing } from 'lit';
import { base, define, nextId } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import './icon.js';

const itemStrings = defineStrings('nestedItem', {
  /** Accessible name of the drag handle, and the keyboard hint read with it. */
  reorder: 'Reorder {label}',
  hint: 'Press up or down arrow to move.',
  /** The keyboard hint in a list with a `group`: the arrows also cross into the list before or after. */
  hintGroup: 'Press up or down arrow to move. At either end of the list, the arrow moves it into the list before or after.',
  /** Announced after a move. */
  moved: '{label} moved to position {position} of {total}.',
  /** Announced after a move into another list (`group`). */
  movedTo: '{label} moved to {list}, position {position} of {total}.',
});
const listStrings = defineStrings('nestedList', {
  /** Accessible name of the show/hide button. */
  show: 'Show {heading}',
  hide: 'Hide {heading}',
  /** Shown in the drop area of an empty list in a `group`. */
  empty: 'Drag items here',
});
declare module '../localize.js' { interface CmStrings { nestedItem: typeof itemStrings; nestedList: typeof listStrings } }

/**
 * One row in a `cm-nested-list`: a 48px bordered row with a label and actions (toggle, edit, delete).
 * Put more `cm-nested-item`s inside it to nest them; each level is indented. When the row is too narrow for the
 * label and its actions side by side (under about 128px left for the label), the actions wrap onto a line of
 * their own under the label, so the label stays readable. In a list 640px wide or less (the list's own width, not
 * the window's), rows use 8px side padding and indent child rows 20px. With `description`, a 13px line in the
 * secondary text colour sits under the label and the row gets 8px block padding.
 * @element cm-nested-item
 * @slot - Child `cm-nested-item`s.
 * @slot actions - Controls at the end of the row: a badge, a toggle, edit and delete buttons.
 * @csspart description - The supporting line under the label, when `description` is set.
 * @fires cm-reorder - Bubbles from the moved item: `detail: { item, from, to }` (positions among its siblings). Cancelable.
 * @fires cm-move - Bubbles from the item before it moves into another list with the same `group` (since 1.3): `detail: { item, from, to, fromList, toList }`, where `from` is its position in `fromList` and `to` its position in `toList` after the move. Cancelable: the component moves the element unless you call `preventDefault()`.
 */
export class CmNestedItem extends CmLocalizedElement {
  static properties = {
    label: {},
    description: {},
    value: { reflect: true },
    sortable: { type: Boolean, reflect: true },
    _hasChildren: { state: true },
    _hasActions: { state: true },
  };

  /** Row text, e.g. a menu link or category name. */
  label = '';
  /**
   * A short supporting line under the label, such as a summary of conditions ("Orders over ₹500, India only") or
   * a destination ("/collections/sale"). Plain text in the secondary text colour; it wraps rather than truncates.
   * The drag handle reads it after its name. Empty (the default) shows the label alone.
   */
  description = '';
  /** Identifies the item in `cm-reorder` handlers. */
  value = '';
  /** Shows the drag handle. Set by the parent list from its own `sortable`. */
  sortable = false;

  _hasChildren = false;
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
    css`
      :host { display: block; }
      /* 48px tall (4px block padding leaves room for 40px touch controls); a narrow row wraps its actions under the label instead of squeezing it. */
      .row {
        display: flex; flex-wrap: wrap; align-items: center; gap: var(--cm-space-8) var(--cm-space-12); min-height: 48px;
        padding: var(--cm-space-4) var(--cm-space-16);
        background: var(--cm-bg-surface); border: var(--cm-border-1) solid var(--cm-border-subtle); border-radius: var(--cm-radius-md);
        font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14); font-weight: 500;
      }
      :host(.dragging) .row { opacity: 0.5; }
      :host(.drop-before) .row { box-shadow: 0 -3px 0 var(--cm-border-strong); }
      :host(.drop-after) .row { box-shadow: 0 3px 0 var(--cm-border-strong); }
      .label { flex: 1 1 128px; min-width: 0; overflow-wrap: break-word; }
      .desc {
        display: block;
        font-size: var(--cm-type-body-sm-size); line-height: var(--cm-type-body-sm-line-height); font-weight: 400; color: var(--cm-text-tertiary);
      }
      /* A row with a description keeps some air above and below its two lines. */
      .row.described { padding-block: var(--cm-space-8); }
      .actions { display: flex; flex-wrap: wrap; align-items: center; gap: var(--cm-space-12); margin-inline-start: auto; }
      .actions:not(.has) { display: none; }
      .handle {
        display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 32px; margin-inline-start: -4px; padding: 0;
        color: var(--cm-icon-selected); background: none; border: 0; border-radius: var(--cm-radius-xs); cursor: grab;
      }
      .handle:focus-visible { outline: 2px solid var(--cm-border-strong); outline-offset: 2px; }
      /* Touch: a drag that starts on the handle moves the row instead of scrolling the page. */
      .handle { touch-action: none; }
      .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
      .children { margin-block: var(--cm-space-8) 0; margin-inline: var(--cm-space-48) 0; display: flex; flex-direction: column; gap: var(--cm-space-8); }
      .children:not(.has) { display: none; }
      /* Narrow by the list's width, so rows and bar switch together: the list measures itself and sets "narrow" on
         every row (an attribute, not a container query across the shadow boundary, which WebKit doesn't resolve). */
      :host([narrow]) .row { padding-inline: var(--cm-space-8); gap: var(--cm-space-8); }
      :host([narrow]) .actions { gap: var(--cm-space-8); }
      :host([narrow]) .children { margin-inline-start: var(--cm-space-20); }
    `,
  ];

  /** The `cm-nested-list` this item is a top-level row of, or null when it is nested in another item. */
  get list(): CmNestedList | null {
    const p = this.parentElement;
    return p?.localName === 'cm-nested-list' ? (p as CmNestedList) : null;
  }

  /**
   * The lists this row can move between: every sortable, shown `cm-nested-list` with the same `group` as its own,
   * in document order (including its own). Empty when its list has no `group` or the row is nested.
   */
  get #peerLists(): CmNestedList[] {
    const own = this.list;
    if (!own?.group) return [];
    const root = own.getRootNode() as Document | ShadowRoot;
    return ([...root.querySelectorAll('cm-nested-list')] as CmNestedList[])
      .filter((l) => l === own || (l.group === own.group && l.sortable && (!l.collapsible || l.open)));
  }

  /**
   * Moves this top-level row into another `cm-nested-list` with the same `group`, at position `to` (default: the
   * end), firing a cancelable `cm-move` first. With its own list it is the same as `moveTo(to)`. Use it for a
   * "Move to…" menu. Returns false if nothing moved. Since 1.3.
   */
  moveToList(list: CmNestedList, to?: number): boolean {
    const from = this.list;
    if (!from || !list) return false;
    if (list === from) return to === undefined ? false : this.moveTo(to);
    if (!from.group || list.group !== from.group) return false;
    const targets = list.items;
    const index = Math.max(0, Math.min(targets.length, to ?? targets.length));
    const detail = { item: this, from: from.items.indexOf(this), to: index, fromList: from, toList: list };
    if (!this.dispatchEvent(new CustomEvent('cm-move', { detail, bubbles: true, composed: true, cancelable: true }))) return false;
    list.insertBefore(this, targets[index] ?? null);
    list.announce(this.t('movedTo', { label: this.label, list: list.heading, position: index + 1, total: targets.length + 1 }));
    return true;
  }

  /** Sibling `cm-nested-item`s, including this one. */
  get siblings(): CmNestedItem[] {
    return [...this.parentElement!.children].filter((c) => c.localName === 'cm-nested-item') as CmNestedItem[];
  }

  /**
   * Moves this item to a position among its siblings, firing a cancelable `cm-reorder` first.
   * Returns false if nothing moved.
   */
  moveTo(to: number) {
    const sibs = this.siblings;
    const from = sibs.indexOf(this);
    to = Math.max(0, Math.min(sibs.length - 1, to));
    if (to === from) return false;
    const ev = new CustomEvent('cm-reorder', { detail: { item: this, from, to }, bubbles: true, composed: true, cancelable: true });
    if (!this.dispatchEvent(ev)) return false;
    const ref = sibs[to];
    ref.parentElement!.insertBefore(this, to > from ? ref.nextSibling : ref);
    this.closest('cm-nested-list')?.announce(this.t('moved', { label: this.label, position: to + 1, total: sibs.length }));
    return true;
  }

  #refocus() {
    // Moving the row re-inserts it, which drops focus. Restore it at once so a quick second key
    // press (e.g. ↓ then End) still reaches the handle, and again after render as a fallback.
    const refocus = () => this.renderRoot.querySelector<HTMLElement>('.handle')?.focus();
    refocus();
    requestAnimationFrame(refocus);
  }

  #onHandleKey(e: KeyboardEvent) {
    const i = this.siblings.indexOf(this);
    // In a list with a `group`, ↑ on the first row and ↓ on the last cross into the list before or after.
    const up = e.key === 'ArrowUp', down = e.key === 'ArrowDown';
    if ((up && i === 0) || (down && i === this.siblings.length - 1)) {
      const lists = this.#peerLists;
      const next = lists[lists.indexOf(this.list!) + (up ? -1 : 1)];
      if (next) {
        e.preventDefault();
        if (this.moveToList(next, up ? next.items.length : 0)) this.#refocus();
        return;
      }
    }
    let to: number | undefined;
    if (e.key === 'ArrowUp') to = i - 1;
    else if (e.key === 'ArrowDown') to = i + 1;
    else if (e.key === 'Home') to = 0;
    else if (e.key === 'End') to = this.siblings.length - 1;
    else return;
    e.preventDefault();
    if (this.moveTo(to)) this.#refocus();
  }

  #onDragStart(e: DragEvent) {
    e.stopPropagation();
    if (this.#pointerDrag) { e.preventDefault(); return; } // a touch drag is already moving the row
    CmNestedItem.dragged = this;
    this.classList.add('dragging');
    e.dataTransfer?.setData('text/plain', this.label);
    if (e.dataTransfer) e.dataTransfer.effectAllowed = 'move';
  }

  static dragged: CmNestedItem | null = null;

  #pointerDrag = false;

  /**
   * Touch and pen: drag the handle with pointer events (HTML drag and drop doesn't start from a touch on most
   * phones). The row moves among its siblings, or into another list with the same `group`, when the finger lifts.
   */
  #onPointerDown(e: PointerEvent) {
    if (e.pointerType === 'mouse' || !e.isPrimary) return;
    const startY = e.clientY;
    let target: DropTarget | null = null;
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      if (!this.#pointerDrag) {
        if (Math.abs(ev.clientY - startY) < 6) return;
        this.#pointerDrag = true;
        CmNestedItem.dragged = this;
        this.classList.add('dragging');
      }
      ev.preventDefault();
      target = this.#targetAt(ev.clientX, ev.clientY);
      markDrop(this, target);
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      document.removeEventListener('pointermove', move, true);
      document.removeEventListener('pointerup', end, true);
      document.removeEventListener('pointercancel', end, true);
      const dragged = this.#pointerDrag;
      this.#pointerDrag = false;
      CmNestedItem.dragged = null;
      this.classList.remove('dragging');
      markDrop(this, null);
      if (!dragged || ev.type === 'pointercancel' || !target) return;
      if (target.list) this.moveToList(target.list, target.index);
      else this.moveTo(target.index);
    };
    document.addEventListener('pointermove', move, true);
    document.addEventListener('pointerup', end, true);
    document.addEventListener('pointercancel', end, true);
  }

  /** Where a row dragged by pointer would land: in another list of its group under the point, else among its siblings. */
  #targetAt(x: number, y: number): DropTarget {
    for (const l of this.#peerLists) {
      if (l === this.list) continue;
      const r = l.getBoundingClientRect();
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return { list: l, index: indexAt(l.items, this, y) };
    }
    return { index: indexAt(this.siblings, this, y) };
  }

  #onDragOver(e: DragEvent) {
    const d = CmNestedItem.dragged;
    if (!d || d === this || d.parentElement !== this.parentElement) return;
    e.preventDefault();
    e.stopPropagation();
    const r = this.renderRoot.querySelector('.row')!.getBoundingClientRect();
    const after = e.clientY > r.top + r.height / 2;
    this.classList.toggle('drop-after', after);
    this.classList.toggle('drop-before', !after);
  }

  #clearDrop() { this.classList.remove('drop-before', 'drop-after'); }

  #onDrop(e: DragEvent) {
    const d = CmNestedItem.dragged;
    if (!d || d === this || d.parentElement !== this.parentElement) return;
    e.preventDefault();
    e.stopPropagation();
    const after = this.classList.contains('drop-after');
    this.#clearDrop();
    const sibs = this.siblings;
    const from = sibs.indexOf(d);
    let to = sibs.indexOf(this) + (after ? 1 : 0);
    if (to > from) to -= 1;
    d.moveTo(to);
  }

  render() {
    return html`
      <div class="row${this.description ? ' described' : ''}" part="row" @dragover=${this.#onDragOver} @dragleave=${this.#clearDrop} @drop=${this.#onDrop}>
        ${this.sortable
          ? html`<button class="handle" type="button" part="handle" draggable="true" aria-label=${this.t('reorder', { label: this.label })}
              aria-describedby=${this.description ? 'desc hint' : 'hint'}
              @keydown=${this.#onHandleKey} @dragstart=${this.#onDragStart} @pointerdown=${this.#onPointerDown}
              @dragend=${() => { this.classList.remove('dragging'); CmNestedItem.dragged = null; markDrop(this, null); }}><cm-icon name="drag" size="16"></cm-icon></button>`
          : nothing}
        ${this.sortable ? html`<span class="sr" id="hint">${this.t(this.list?.group ? 'hintGroup' : 'hint')}</span>` : nothing}
        <span class="label" part="label">${this.label}${this.description
          ? html`<span class="desc" part="description" id="desc">${this.description}</span>` : nothing}</span>
        <span class="actions ${this._hasActions ? 'has' : ''}" part="actions"><slot name="actions"
          @slotchange=${(e: Event) => (this._hasActions = (e.target as HTMLSlotElement).assignedNodes().length > 0)}></slot></span>
      </div>
      <div class="children ${this._hasChildren ? 'has' : ''}" role="list" aria-label=${this.label}>
        <slot @slotchange=${(e: Event) => {
          const kids = (e.target as HTMLSlotElement).assignedElements().filter((k) => k.localName === 'cm-nested-item') as CmNestedItem[];
          kids.forEach((k) => { k.sortable = this.sortable; k.toggleAttribute('narrow', this.hasAttribute('narrow')); });
          this._hasChildren = kids.length > 0;
        }}></slot>
      </div>
    `;
  }

  updated(changed: Map<string, unknown>) {
    if (changed.has('sortable')) {
      [...this.children].forEach((k) => { if (k.localName === 'cm-nested-item') (k as CmNestedItem).sortable = this.sortable; });
    }
  }
}
define('cm-nested-item', CmNestedItem);

type DropTarget = { list?: CmNestedList; index: number };

/** Position a dragged row would take among `rows` (it is left out) for a pointer at `y`: rows whose middle is above it. */
function indexAt(rows: CmNestedItem[], dragged: CmNestedItem, y: number) {
  return rows.filter((r) => {
    if (r === dragged) return false;
    const b = r.getBoundingClientRect();
    return b.top + b.height / 2 < y;
  }).length;
}

/** Shows where a dragged row will land (a line before or after a row, or an outline on an empty list); null clears. */
function markDrop(dragged: CmNestedItem, target: DropTarget | null) {
  const root = (dragged.list ?? dragged).getRootNode() as Document | ShadowRoot;
  root.querySelectorAll('cm-nested-item.drop-before, cm-nested-item.drop-after, cm-nested-list.drop-target')
    .forEach((el) => el.classList.remove('drop-before', 'drop-after', 'drop-target'));
  if (!target) return;
  const rows = (target.list ? target.list.items : dragged.siblings).filter((r) => r !== dragged);
  if (!rows.length) target.list?.classList.add('drop-target');
  else if (target.index < rows.length) rows[target.index].classList.add('drop-before');
  else rows[rows.length - 1].classList.add('drop-after');
}

/**
 * A titled group of rows that nest inside each other, such as a navigation menu with links and
 * sub-links, or categories and sub-categories. The heading sits in a 64px grey bar with its own
 * actions; rows below are indented one step per level. With `sortable`, each row gets a drag
 * handle that also works from the keyboard (↑/↓, Home/End). With `collapsible`, the bar gets a
 * 40px icon button (no fill until hovered) that shows and hides the rows. A list 640px wide or less (its own
 * width, not the window's) has a 56px bar with a 16px title and indents its rows 8px. Give sortable lists the same `group` to let top-level rows move
 * between them, by drag and drop or from the keyboard (since 1.3).
 * @element cm-nested-list
 * @slot - `cm-nested-item` rows.
 * @slot actions - Controls in the heading bar, e.g. an "Add links" button or a toggle.
 * @fires cm-reorder - When a row is moved. See `cm-nested-item`.
 * @fires cm-move - When a row moves into another list with the same `group`. Fired on the row before it moves, so it bubbles through the list it leaves. See `cm-nested-item`.
 * @fires cm-toggle - `detail: { open }` when a collapsible list is shown or hidden.
 */
export class CmNestedList extends CmLocalizedElement {
  static properties = {
    heading: {},
    headingLevel: { type: Number, attribute: 'heading-level' },
    sortable: { type: Boolean, reflect: true },
    collapsible: { type: Boolean, reflect: true },
    open: { type: Boolean, reflect: true },
    group: { reflect: true },
    _msg: { state: true },
    _empty: { state: true },
  };

  /** Title in the grey bar, e.g. "Header" or "Clothing & accessories". */
  heading = '';
  /** Heading level for the title (1–6). */
  headingLevel = 2;
  /** Rows get drag handles and can be reordered among their siblings. */
  sortable = false;
  /** Adds a show/hide button to the heading bar. */
  collapsible = false;
  /** Whether the rows are shown when `collapsible`. */
  open = true;
  /**
   * Name shared by sortable lists that accept each other's top-level rows (since 1.3), e.g. every section of a
   * form layout. Rows then move between them by drag and drop (mouse or touch) and from the keyboard: ↑ on the
   * first row or ↓ on the last moves it into the list before or after. The component moves the element and fires
   * a cancelable `cm-move`. An empty list in a group shows a drop area.
   */
  group = '';

  _msg = '';
  _empty = false;
  #id = nextId('cm-nl');

  static styles = [
    base,
    css`
      :host { display: block; }
      /* The end padding matches a row's (16px inside a 1px border), so the bar's controls line up with the rows'. */
      .bar {
        display: flex; align-items: center; gap: var(--cm-space-12); min-height: 64px;
        padding-block: 0; padding-inline: var(--cm-space-20) calc(var(--cm-space-16) + var(--cm-border-1));
        background: var(--cm-bg-page); border-radius: var(--cm-radius-md);
      }
      .title { flex: 1; min-width: 0; margin: 0; font-size: var(--cm-type-heading-md-size); line-height: var(--cm-type-heading-md-line-height); font-weight: 600; }
      .actions { display: flex; align-items: center; gap: var(--cm-space-12); }
      /* A tertiary icon button (was a 32px black circle that competed with the bar's primary action). */
      .toggle {
        display: inline-flex; align-items: center; justify-content: center; flex: none; padding: 0;
        width: var(--cm-control-height-lg, 40px); height: var(--cm-control-height-lg, 40px);
        color: var(--cm-icon-selected); background: transparent; border: 0; border-radius: var(--cm-radius-sm); cursor: pointer;
      }
      @media (hover: hover) { .toggle:hover { background: var(--cm-bg-hover); } }
      .toggle:active { background: color-mix(in srgb, var(--cm-bg-hover), var(--cm-text-default) 8%); }
      @media (pointer: coarse) { .toggle { width: var(--cm-control-height-touch, 44px); height: var(--cm-control-height-touch, 44px); } }
      .toggle:focus-visible { outline: 2px solid var(--cm-border-strong); outline-offset: 2px; }
      .rows { display: flex; flex-direction: column; gap: var(--cm-space-8); margin-block: var(--cm-space-8) 0; margin-inline: var(--cm-space-48) 0; }
      .rows[hidden] { display: none; }
      /* The drop area of an empty list in a group: border-input meets 3:1, and the text says what it is for. */
      .rows.empty {
        min-height: 48px; justify-content: center; padding: var(--cm-space-12) var(--cm-space-16);
        border: var(--cm-border-1) dashed var(--cm-border-input); border-radius: var(--cm-radius-md);
      }
      .drop-hint { display: none; text-align: center; font-size: var(--cm-font-size-13); line-height: var(--cm-line-height-13); color: var(--cm-text-tertiary); }
      .rows.empty .drop-hint { display: block; }
      :host(.drop-target) .rows.empty { border: 2px solid var(--cm-border-strong); }
      .sr { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
      :host([narrow]) .bar { min-height: 56px; padding-inline: var(--cm-space-8) calc(var(--cm-space-8) + var(--cm-border-1)); gap: var(--cm-space-8); }
      :host([narrow]) .title { font-size: var(--cm-type-heading-sm-size); line-height: var(--cm-type-heading-sm-line-height); }
      :host([narrow]) .rows { margin-inline-start: var(--cm-space-8); }
    `,
  ];

  /** The top-level `cm-nested-item` rows, in order. */
  get items(): CmNestedItem[] {
    return [...this.children].filter((c) => c.localName === 'cm-nested-item') as CmNestedItem[];
  }

  /** Reads a message to screen readers, e.g. after a move. */
  announce(msg: string) {
    this._msg = '';
    requestAnimationFrame(() => (this._msg = msg));
  }

  #toggle() {
    this.open = !this.open;
    this.dispatchEvent(new CustomEvent('cm-toggle', { detail: { open: this.open }, bubbles: true, composed: true }));
  }

  #syncSortable() {
    const rows = this.items;
    rows.forEach((k) => { k.sortable = this.sortable; k.requestUpdate(); });
    this.#applyNarrow();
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
    const w = this.getBoundingClientRect().width, narrow = w > 0 && w <= 640;
    if (narrow === this.#narrow) return;
    this.#narrow = narrow;
    this.#applyNarrow();
  }

  firstUpdated() { this.#measure(); }

  #applyNarrow() {
    this.toggleAttribute('narrow', this.#narrow);
    this.querySelectorAll('cm-nested-item').forEach((k) => k.toggleAttribute('narrow', this.#narrow));
  }

  connectedCallback() {
    super.connectedCallback();
    this.#ro?.observe(this);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#ro?.disconnect();
  }

  willUpdate() {
    // A list with no rows gets no slotchange, so count them before the first render.
    if (!this.hasUpdated) this._empty = !this.items.length;
  }

  updated(changed: Map<string, unknown>) {
    if (changed.has('sortable') || changed.has('group')) this.#syncSortable();
  }

  /** Whether a row being dragged (mouse) may drop into this list from another list of its group. */
  #accepts(d: CmNestedItem | null): d is CmNestedItem {
    const from = d?.list;
    return !!d && !!from && from !== this && !!this.group && from.group === this.group && this.sortable && (!this.collapsible || this.open);
  }

  #onDragOver(e: DragEvent) {
    const d = CmNestedItem.dragged;
    if (!this.#accepts(d)) return;
    e.preventDefault();
    markDrop(d, { list: this, index: indexAt(this.items, d, e.clientY) });
  }

  #onDrop(e: DragEvent) {
    const d = CmNestedItem.dragged;
    if (!this.#accepts(d)) return;
    e.preventDefault();
    const index = indexAt(this.items, d, e.clientY);
    markDrop(d, null);
    d.moveToList(this, index);
  }

  render() {
    const level = Math.min(6, Math.max(1, this.headingLevel || 2));
    const shown = !this.collapsible || this.open;
    return html`
      <div class="bar" part="bar">
        <div class="title" part="heading" role="heading" aria-level=${level} id="${this.#id}-h">${this.heading}</div>
        <span class="actions"><slot name="actions"></slot></span>
        ${this.collapsible
          ? html`<button class="toggle" type="button" part="toggle" aria-expanded=${shown ? 'true' : 'false'} aria-controls="${this.#id}-rows"
              aria-label=${this.t(shown ? 'hide' : 'show', { heading: this.heading })} @click=${this.#toggle}>
              <cm-icon name=${shown ? 'chevron-up' : 'chevron-down'} size="16"></cm-icon></button>`

          : nothing}
      </div>
      <div class="rows ${this.group && this._empty ? 'empty' : ''}" id="${this.#id}-rows" role="list" aria-labelledby="${this.#id}-h" ?hidden=${!shown}
        @dragover=${this.#onDragOver} @drop=${this.#onDrop}>
        <slot @slotchange=${() => { this.#syncSortable(); this._empty = !this.items.length; }}></slot>
        <span class="drop-hint" part="drop-hint" aria-hidden="true">${this.t('empty')}</span>
      </div>
      <span class="sr" role="status">${this._msg}</span>
    `;
  }
}
define('cm-nested-list', CmNestedList);

declare global {
  interface HTMLElementTagNameMap { 'cm-nested-list': CmNestedList; 'cm-nested-item': CmNestedItem }
}
