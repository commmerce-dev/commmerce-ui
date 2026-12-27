import { html, css, nothing } from 'lit';
import { repeat } from 'lit/directives/repeat.js';
import { base, define, nextId, focusRing, logicalKey } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import { MoveModel, Announcer, type MovePlace } from '../move-model.js';
import { acceptsFile } from '../files.js';
import type { MenuItem } from './menu-item.js';
import './icon.js';
import './action-menu.js';

const strings = defineStrings('mediaGallery', {
  /** The heading when `label` is not set. */
  label: 'Images',
  /** Text of the tile that opens the file chooser, when `add-label` is not set. */
  add: 'Add images',
  /** The badge on the first image. */
  main: 'Main',
  /** Accessible name of the first image. `{name}` is its alt text, or `untitled`. */
  mainName: 'Main image: {name}',
  /** What an image without alt text is called. `{position}` is its place in the gallery. */
  untitled: 'Image {position}',
  /** Added to an image's name while it uploads. */
  uploadingName: '{name}, uploading, {percent}%',
  /** Added to an image's name when its upload failed. */
  failedName: '{name}, upload failed',
  /** What screen readers call an image tile, after its name. */
  roleDescription: 'movable image',
  /** Read after an image's name: how to move it with the keyboard. */
  instructions: 'Press Space to pick up. Then use the arrow keys to choose a place, Space or Enter to drop, and Escape to cancel. The first image is the main image.',
  /** Accessible name of each image's menu button. */
  actions: 'Actions for {name}',
  /** Menu choices. */
  setMain: 'Set as main image',
  moveEarlier: 'Move earlier',
  moveLater: 'Move later',
  editAlt: 'Edit alt text',
  retry: 'Try again',
  remove: 'Remove',
  cancelUpload: 'Cancel upload',
  /** Announced while moving with the keyboard. */
  pickedUp: 'Picked up {name}. Position {position} of {total}.',
  over: 'Position {position} of {total}.',
  /** Announced after a move. */
  moved: 'Moved {name} to position {position} of {total}.',
  /** Announced after a move to the first place. */
  movedMain: '{name} is now the main image.',
  sameSpot: '{name} dropped where it started.',
  cancelled: 'Move cancelled. {name} is back at position {position}.',
  /** Announced when the app refuses a move (`preventDefault()` on `cm-reorder`). */
  refused: '{name} can\'t be moved there.',
  /** Announced after an image is removed. */
  removed: 'Removed {name}.',
  /** File sizes. `{size}` is a number formatted for the locale. */
  kilobytes: '{size} KB',
  megabytes: '{size} MB',
  /** Refusals when files are chosen. */
  wrongType: '{name} isn\'t an allowed file type.',
  tooLarge: '{name} is larger than {size}.',
  tooMany: { one: 'You can add 1 image.', other: 'You can add up to {count} images.' },
});
declare module '../localize.js' { interface CmStrings { mediaGallery: typeof strings } }

/** One image in a `cm-media-gallery`. */
export interface MediaGalleryItem {
  /** Your id for the image: it comes back in every event. */
  id: string;
  /** The image URL; while uploading, a preview such as `URL.createObjectURL(file)`. */
  src?: string;
  /** What the image shows, e.g. "Blue cotton kurta, front". Shoppers with screen readers hear it on the store. */
  alt?: string;
  /** `uploading` shows a progress bar (`progress`); `failed` shows `error` and offers Try again. Empty: uploaded. */
  status?: 'uploading' | 'failed' | '';
  /** 0 to 100 while `status` is `uploading`. */
  progress?: number;
  /** Why the upload failed, shown under the image: "Upload failed. Check your connection and try again." */
  error?: string;
}

/** How a move was made: dragged with a pointer, moved with the keyboard, chosen from the image's menu, or by `moveItem()`. */
export type MediaMoveSource = 'pointer' | 'keyboard' | 'menu' | 'api';

/** `detail` of `cm-reorder`. */
export interface MediaReorderDetail {
  id: string;
  item: MediaGalleryItem;
  from: number;
  to: number;
  /** The items in their new order. */
  items: MediaGalleryItem[];
  source: MediaMoveSource;
}

/** One finger or pointer moving an image. */
interface Drag { id: string; pointerId: number; x: number; y: number; touch: boolean; started: boolean; timer?: ReturnType<typeof setTimeout> }

/**
 * The images block of a product editor: thumbnails in a grid, the first one the main image (with a "Main" badge),
 * an add tile that opens the file chooser, and a menu on each image (Set as main image, Move earlier or later, Edit
 * alt text, Remove). Drag an image to reorder (on touch screens, press and hold first, so a swipe still scrolls),
 * or press Space on it, move it with the arrow keys and drop it with Space; every step is announced. On narrow
 * screens it shows 3 columns (2 under 300px), never wider than its container.
 *
 * You keep the images: pass `items` and upload yourself. Chosen files are checked against `accept`, `max-size` and
 * `max-files` first (refused ones are listed under the grid and in `cm-reject`), then `cm-add` gives you the rest:
 * add an item with `status: 'uploading'` for each and report progress with `setProgress(id, percent)`. These checks
 * help the merchant; your server must check type, size and count again. Since 1.28.0.
 * @element cm-media-gallery
 * @fires cm-add - When files pass the checks: `detail.files`. Add items for them and upload them.
 * @fires cm-reject - When chosen files are refused: `detail: { files, reasons }`.
 * @fires cm-reorder - Before an image moves: `detail: { id, item, from, to, items, source }`. Cancelable; the gallery reorders `items` unless you call `preventDefault()`. Moving to 0 sets the main image.
 * @fires cm-remove - Before an image is removed (Remove, or Cancel upload): `detail: { id, item, index }`. Cancelable. Stop its upload if it is still uploading.
 * @fires cm-alt-edit - When Edit alt text is chosen: `detail: { id, item, index }`. Open your own dialog, then set the item's `alt`.
 * @fires cm-retry - When Try again is chosen on a failed image: `detail: { id, item, index }`. Upload it again.
 * @csspart grid - The list of images.
 * @csspart item - Each image tile.
 * @csspart add - The add tile.
 */
export class CmMediaGallery extends CmLocalizedElement {
  static properties = {
    items: { type: Array },
    label: { string: 'label' },
    labelHidden: { type: Boolean, attribute: 'label-hidden', reflect: true },
    helpText: { attribute: 'help-text' },
    addLabel: { attribute: 'add-label', string: 'add' },
    accept: {},
    maxSize: { type: Number, attribute: 'max-size' },
    maxFiles: { type: Number, attribute: 'max-files' },
    disabled: { type: Boolean, reflect: true },
    error: { reflect: true },
    _preview: { state: true },
    _rejected: { state: true },
    _dragging: { state: true },
  };

  /** The images, in order. The first is the main image. */
  items: MediaGalleryItem[] = [];
  /** The heading above the grid, e.g. "Product images". Default: the built-in string `label` ("Images"). */
  label!: string;
  /** Keeps the heading for screen readers only, when a card title above already says it. */
  labelHidden = false;
  /** The rules in 12px grey next to the heading: "PNG, JPG or WebP, up to 5 MB each, at most 10". */
  helpText = '';
  /** Text of the add tile. Default: the built-in string `add` ("Add images"). */
  addLabel!: string;
  /** Allowed types, as for a native file input. Default `image/*`. */
  accept = 'image/*';
  /** Largest allowed file in bytes; 0 for no limit. */
  maxSize = 0;
  /** Most images allowed; 0 for no limit. The add tile goes once the gallery is full. */
  maxFiles = 0;
  /** Blocks adding, moving and the menus. */
  disabled = false;
  /** An error from your app, e.g. "Add at least one image to publish this product." Shown under the grid. */
  error = '';

  /** Where the image being moved would land now. */
  private _preview: { id: string; to: number } | null = null;
  private _rejected = '';
  private _dragging = false;

  #id = nextId('cm-media');
  #announcer = new Announcer();
  #held: string | null = null;
  #drag: Drag | null = null;
  #model = new MoveModel({
    groupCount: () => 1,
    slotCount: () => this.items.length,
    navigate: (key, at) => {
      const last = this.items.length - 1, cols = this.#columns();
      const to = (i: number) => ({ group: 0, index: Math.max(0, Math.min(last, i)) });
      switch (key) {
        case 'ArrowRight': return to(at.index + 1);
        case 'ArrowLeft': return to(at.index - 1);
        case 'ArrowDown': return to(at.index + cols);
        case 'ArrowUp': return to(at.index - cols);
        case 'Home': return to(0);
        case 'End': return to(last);
        default: return null;
      }
    },
    onTarget: (at) => { this._preview = at && this.#held ? { id: this.#held, to: at.index } : null; },
    onDrop: (_from, to) => { const id = this.#held; this.#held = null; if (id) this.#move(id, to.index, 'keyboard'); },
    onCancel: () => { this.#held = null; },
    messages: {
      pickedUp: (at) => this.t('pickedUp', { name: this.#name(this.#held), position: at.index + 1, total: this.items.length }),
      over: (at) => this.t('over', { position: at.index + 1, total: this.items.length }),
      cancelled: (from: MovePlace) => this.t('cancelled', { name: this.#name(this.#held), position: from.index + 1 }),
    },
    announce: (text) => this.#announcer.announce(text),
  });

  static styles = [
    base,
    css`
      :host { display: block; container-type: inline-size; min-width: 0; }
      .head { display: flex; align-items: baseline; flex-wrap: wrap; column-gap: var(--cm-space-8); margin-block-end: var(--cm-space-8); }
      .label { font-size: var(--cm-type-label-size); line-height: var(--cm-type-label-line-height); font-weight: var(--cm-type-label-weight); color: var(--cm-label-text, var(--cm-text-default)); }
      .hint { font-size: var(--cm-type-body-xs-size); line-height: var(--cm-type-body-xs-line-height); color: var(--cm-text-tertiary); }
      .sr { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
      .grid { display: grid; grid-template-columns: repeat(auto-fill, minmax(120px, 1fr)); gap: var(--cm-space-12); margin: 0; padding: 0; list-style: none; }
      @container (max-width: 520px) { .grid { grid-template-columns: repeat(3, minmax(0, 1fr)); gap: var(--cm-space-8); } }
      @container (max-width: 300px) { .grid { grid-template-columns: repeat(2, minmax(0, 1fr)); } }
      .item { position: relative; display: flex; flex-direction: column; gap: var(--cm-space-4); min-width: 0; }
      .frame {
        position: relative; display: grid; place-items: center; aspect-ratio: 1; overflow: hidden;
        border-radius: var(--cm-radius-md); background: var(--cm-thumb-bg); color: var(--cm-icon-selected);
        cursor: grab; -webkit-user-select: none; user-select: none; -webkit-touch-callout: none;
      }
      .frame::after { content: ''; position: absolute; inset: 0; pointer-events: none; border: var(--cm-border-1) solid var(--cm-border-subtle); border-radius: inherit; }
      .frame:focus-visible { ${focusRing} }
      .frame img { inline-size: 100%; block-size: 100%; object-fit: contain; display: block; pointer-events: none; }
      .item.busy img { opacity: 0.6; }
      .item.failed .frame::after { border-color: var(--cm-border-critical); }
      .item.held .frame, .item.lifted .frame { box-shadow: var(--cm-shadow-md); }
      .item.held .frame::after, .item.lifted .frame::after { border: 2px solid var(--cm-border-strong); }
      .item.lifted { opacity: 0.85; z-index: 1; }
      :host([disabled]) .frame { cursor: default; }
      .badge {
        position: absolute; inset-block-start: var(--cm-space-8, 8px); inset-inline-start: var(--cm-space-8, 8px); padding: 0 var(--cm-space-8, 8px);
        font-size: var(--cm-font-size-12); line-height: var(--cm-line-height-12); font-weight: 500; color: var(--cm-text-default);
        background: var(--cm-bg-surface); border: var(--cm-border-1) solid var(--cm-border-subtle); border-radius: var(--cm-radius-sm);
      }
      .alert { position: absolute; inset-block-end: var(--cm-space-8, 8px); inset-inline-start: var(--cm-space-8, 8px); color: var(--cm-text-critical); }
      .bar {
        position: absolute; inset-inline: var(--cm-space-8, 8px); inset-block-end: var(--cm-space-8, 8px); block-size: 4px; overflow: hidden;
        border-radius: var(--cm-radius-full); background: var(--cm-bg-inset); box-shadow: 0 0 0 1px var(--cm-bg-surface);
      }
      .bar span { display: block; block-size: 100%; background: var(--cm-action-primary); border-radius: inherit; }
      .menu { position: absolute; inset-block-start: var(--cm-space-4, 4px); inset-inline-end: var(--cm-space-4, 4px); }
      .menu::part(trigger) { background: var(--cm-bg-surface); border-color: var(--cm-border-subtle); }
      .ferr { margin: 0; font-size: var(--cm-type-body-xs-size); line-height: var(--cm-type-body-xs-line-height); color: var(--cm-text-critical); overflow-wrap: anywhere; }
      .add {
        position: relative; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: var(--cm-space-4);
        aspect-ratio: 1; padding: var(--cm-space-8); text-align: center; cursor: pointer;
        font-size: var(--cm-font-size-13); line-height: var(--cm-line-height-13); font-weight: 500; color: var(--cm-text-default);
        background: var(--cm-bg-surface); border: var(--cm-border-1) dashed var(--cm-border-input); border-radius: var(--cm-radius-md);
      }
      .add input { position: absolute; inset: 0; inline-size: 100%; block-size: 100%; opacity: 0; cursor: inherit; font-size: 0; }
      .add:focus-within { ${focusRing} }
      @media (hover: hover) { .add:hover { background: var(--cm-bg-hover); border-color: var(--cm-border-strong); } }
      .add-text { overflow-wrap: anywhere; }
      .msg { margin: var(--cm-space-8) 0 0; font-size: var(--cm-type-body-xs-size); line-height: var(--cm-type-body-xs-line-height); color: var(--cm-text-critical); }
      :host([data-dragging]) { cursor: grabbing; }
    `,
  ];

  connectedCallback() {
    super.connectedCallback();
    this.addEventListener('focusout', this.#onFocusOut);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.removeEventListener('focusout', this.#onFocusOut);
    this.#endDrag(false);
    this.#model.cancel(true);
  }

  firstUpdated() { this.renderRoot.appendChild(this.#announcer.element); }

  /** The last thing announced to screen readers. */
  get announcement(): string { return this.#announcer.text; }

  /** Shows an image uploading: a bar from 0 to 100. `null` marks it uploaded. */
  setProgress(id: string, percent: number | null) {
    this.#patch(id, percent === null || percent === undefined
      ? { status: '', progress: undefined }
      : { status: 'uploading', progress: Math.min(100, Math.max(0, Number(percent) || 0)) });
  }

  /** Marks an image's upload as failed, with `message` under it. `''` clears it. */
  setItemError(id: string, message: string) {
    this.#patch(id, message ? { status: 'failed', error: message, progress: undefined } : { status: '', error: undefined });
  }

  /** Moves an image to `to` (0 makes it the main image), firing a cancelable `cm-reorder` first. Returns false if nothing moved. */
  moveItem(id: string, to: number) { return this.#move(id, to, 'api'); }

  /** Checks files as if the merchant had chosen them: refused ones go to `cm-reject`, the rest to `cm-add`. */
  addFiles(list: Iterable<File>) {
    const ok: File[] = [], refused: File[] = [], reasons: string[] = [];
    for (const f of list) {
      if (!acceptsFile(f, this.accept || '')) { refused.push(f); reasons.push(this.t('wrongType', { name: f.name })); }
      else if (this.maxSize > 0 && f.size > this.maxSize) { refused.push(f); reasons.push(this.t('tooLarge', { name: f.name, size: this.#size(this.maxSize) })); }
      else ok.push(f);
    }
    if (this.maxFiles > 0) {
      const room = Math.max(0, this.maxFiles - this.#list.length);
      if (ok.length > room) { refused.push(...ok.splice(room)); reasons.push(this.t('tooMany', { count: this.maxFiles })); }
    }
    this._rejected = reasons.join(' ');
    if (refused.length) this.dispatchEvent(new CustomEvent('cm-reject', { detail: { files: refused, reasons }, bubbles: true, composed: true }));
    if (ok.length) this.dispatchEvent(new CustomEvent('cm-add', { detail: { files: ok }, bubbles: true, composed: true }));
  }

  /** `items`, always an array of objects with an id. */
  get #list(): MediaGalleryItem[] {
    return (Array.isArray(this.items) ? this.items : []).filter((it) => it && typeof it === 'object' && it.id !== undefined && it.id !== null);
  }

  #patch(id: string, patch: Partial<MediaGalleryItem>) {
    this.items = this.#list.map((it) => (it.id === id ? { ...it, ...patch } : it));
  }

  #index(id: string | null) { return this.#list.findIndex((it) => it.id === id); }

  /** What an image is called: its alt text, or "Image 3". */
  #name(id: string | null) {
    const i = this.#index(id);
    const it = this.#list[i];
    return it?.alt?.trim() || this.t('untitled', { position: i + 1 });
  }

  #size(n: number) {
    return n >= 1024 * 1024
      ? this.t('megabytes', { size: this.formatNumber(+(n / 1024 / 1024).toFixed(1), { useGrouping: false }) })
      : this.t('kilobytes', { size: this.formatNumber(Math.max(1, Math.round(n / 1024)), { useGrouping: false }) });
  }

  /** How many columns the grid shows now. */
  #columns() {
    const grid = this.renderRoot.querySelector('.grid');
    const cols = grid ? getComputedStyle(grid).gridTemplateColumns.split(' ').filter(Boolean).length : 1;
    return Math.max(1, cols);
  }

  /** The items in the order they show now: with the image being moved at its preview place. */
  #visual(): MediaGalleryItem[] {
    const list = this.#list;
    if (!this._preview) return list;
    const moving = list.find((it) => it.id === this._preview!.id);
    if (!moving) return list;
    const rest = list.filter((it) => it !== moving);
    rest.splice(Math.max(0, Math.min(rest.length, this._preview.to)), 0, moving);
    return rest;
  }

  #frame(id: string) {
    return [...this.renderRoot.querySelectorAll<HTMLElement>('.frame')].find((f) => f.dataset.id === id) ?? null;
  }

  #refocus(id: string) {
    this.updateComplete.then(() => this.#frame(id)?.focus());
  }

  #move(id: string, to: number, source: MediaMoveSource): boolean {
    const list = this.#list;
    const from = this.#index(id);
    if (from < 0) return false;
    to = Math.max(0, Math.min(list.length - 1, Math.round(Number(to) || 0)));
    const name = this.#name(id);
    this._preview = null;
    if (to === from) {
      if (source === 'keyboard' || source === 'pointer') this.#announcer.announce(this.t('sameSpot', { name }));
      return false;
    }
    const next = list.filter((it) => it.id !== id);
    next.splice(to, 0, list[from]);
    const detail: MediaReorderDetail = { id, item: list[from], from, to, items: next, source };
    if (!this.dispatchEvent(new CustomEvent('cm-reorder', { detail, bubbles: true, composed: true, cancelable: true }))) {
      this.#announcer.announce(this.t('refused', { name }));
      return false;
    }
    this.items = next;
    this.#announcer.announce(to === 0 ? this.t('movedMain', { name }) : this.t('moved', { name, position: to + 1, total: next.length }));
    if (source !== 'api') this.#refocus(id);
    return true;
  }

  #remove(id: string) {
    const list = this.#list;
    const index = this.#index(id);
    if (index < 0) return;
    const name = this.#name(id);
    if (!this.dispatchEvent(new CustomEvent('cm-remove', { detail: { id, item: list[index], index }, bubbles: true, composed: true, cancelable: true }))) return;
    this.items = list.filter((it) => it.id !== id);
    this._rejected = '';
    this.#announcer.announce(this.t('removed', { name }));
    // Focus the image that took its place, else the one before, else the add tile.
    const next = this.items[index] ?? this.items[index - 1];
    this.updateComplete.then(() => (next ? this.#frame(next.id) : this.renderRoot.querySelector<HTMLElement>('.add input'))?.focus());
  }

  #onMenu(e: CustomEvent<{ value: string }>, id: string) {
    const i = this.#index(id);
    const item = this.#list[i];
    if (!item) return;
    const detail = { id, item, index: i };
    switch (e.detail.value) {
      case 'main': this.#move(id, 0, 'menu'); break;
      case 'earlier': this.#move(id, i - 1, 'menu'); break;
      case 'later': this.#move(id, i + 1, 'menu'); break;
      case 'alt': this.dispatchEvent(new CustomEvent('cm-alt-edit', { detail, bubbles: true, composed: true })); break;
      case 'retry': this.dispatchEvent(new CustomEvent('cm-retry', { detail, bubbles: true, composed: true })); break;
      case 'remove': this.#remove(id); break;
    }
  }

  #menuItems(it: MediaGalleryItem, i: number, total: number): MenuItem[] {
    if (it.status === 'uploading') return [{ label: this.t('cancelUpload'), value: 'remove', critical: true }];
    if (it.status === 'failed') return [{ label: this.t('retry'), value: 'retry' }, { divider: true }, { label: this.t('remove'), value: 'remove', critical: true }];
    const items: MenuItem[] = [];
    if (i > 0) items.push({ label: this.t('setMain'), value: 'main' }, { label: this.t('moveEarlier'), value: 'earlier' });
    if (i < total - 1) items.push({ label: this.t('moveLater'), value: 'later' });
    items.push({ label: this.t('editAlt'), value: 'alt' }, { divider: true }, { label: this.t('remove'), value: 'remove', critical: true });
    return items;
  }

  // ---------- keyboard moves ----------

  #onFrameKey(e: KeyboardEvent, id: string) {
    if (this.disabled) return;
    if (this.#model.active) {
      if (this.#model.handleKey(e, logicalKey(e, this))) e.preventDefault();
      return;
    }
    if ((e.key === ' ' || e.key === 'Enter') && !e.altKey && !e.ctrlKey && !e.metaKey && this.#list.length > 1) {
      e.preventDefault();
      this.#held = id;
      this.#model.pickUp({ group: 0, index: this.#index(id) });
    }
  }

  #onFocusOut = (e: FocusEvent) => {
    if (!this.#model.active) return;
    const to = e.relatedTarget as Node | null;
    const frame = this.#held ? this.#frame(this.#held) : null;
    if (to && frame && (to === frame || frame.contains(to))) return;
    this.#model.cancel();
  };

  // ---------- pointer moves ----------

  #onPointerDown(e: PointerEvent, id: string) {
    if (this.disabled || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0) || this.#list.length < 2) return;
    if (this.#model.active) this.#model.cancel(true);
    const touch = e.pointerType === 'touch';
    const drag: Drag = { id, pointerId: e.pointerId, x: e.clientX, y: e.clientY, touch, started: false };
    // Touch: press and hold to lift the image, so a swipe across the grid still scrolls the page.
    if (touch) drag.timer = setTimeout(() => this.#startDrag(), 400);
    this.#drag = drag;
    document.addEventListener('pointermove', this.#onPointerMove, true);
    document.addEventListener('pointerup', this.#onPointerUp, true);
    document.addEventListener('pointercancel', this.#onPointerUp, true);
    document.addEventListener('keydown', this.#onDragKey, true);
  }

  #startDrag() {
    const d = this.#drag;
    if (!d || d.started) return;
    d.started = true;
    this._dragging = true;
    this.toggleAttribute('data-dragging', true);
    this._preview = { id: d.id, to: this.#index(d.id) };
  }

  #onPointerMove = (e: PointerEvent) => {
    const d = this.#drag;
    if (!d || e.pointerId !== d.pointerId) return;
    const far = Math.hypot(e.clientX - d.x, e.clientY - d.y);
    if (!d.started) {
      if (d.touch) { if (far > 8) this.#endDrag(false); return; } // moved before the hold: a scroll
      if (far < 4) return;
      this.#startDrag();
    }
    e.preventDefault();
    const to = this.#placeAt(e.clientX, e.clientY);
    if (to >= 0 && this._preview && to !== this._preview.to) this._preview = { id: d.id, to };
  };

  #onPointerUp = (e: PointerEvent) => {
    const d = this.#drag;
    if (!d || e.pointerId !== d.pointerId) return;
    this.#endDrag(e.type === 'pointerup');
  };

  #onDragKey = (e: KeyboardEvent) => {
    if (e.key !== 'Escape' || !this.#drag) return;
    e.preventDefault();
    e.stopPropagation();
    this.#endDrag(false);
  };

  #endDrag(drop: boolean) {
    const d = this.#drag;
    document.removeEventListener('pointermove', this.#onPointerMove, true);
    document.removeEventListener('pointerup', this.#onPointerUp, true);
    document.removeEventListener('pointercancel', this.#onPointerUp, true);
    document.removeEventListener('keydown', this.#onDragKey, true);
    if (!d) return;
    clearTimeout(d.timer);
    this.#drag = null;
    this._dragging = false;
    this.removeAttribute('data-dragging');
    const to = this._preview?.to;
    this._preview = null;
    if (d.started && drop && to !== undefined) this.#move(d.id, to, 'pointer');
  }

  /** The place (0-based) of the tile under the pointer, in the order shown now; -1 when it is over none. */
  #placeAt(x: number, y: number) {
    const order = this.#visual();
    let best = -1, dist = Infinity;
    for (const li of this.renderRoot.querySelectorAll<HTMLElement>('.item')) {
      const r = li.getBoundingClientRect();
      const place = order.findIndex((it) => it.id === li.dataset.id);
      if (place < 0) continue;
      if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return place;
      const dx = x - (r.left + r.width / 2), dy = y - (r.top + r.height / 2), dd = dx * dx + dy * dy;
      if (dd < dist) { dist = dd; best = place; }
    }
    return best;
  }

  // ---------- render ----------

  #tile(it: MediaGalleryItem, i: number, place: number, total: number) {
    const name = this.#name(it.id);
    const main = place === 0;
    const busy = it.status === 'uploading', failed = it.status === 'failed';
    const pct = Math.round(Math.min(100, Math.max(0, Number(it.progress) || 0)));
    let label = main ? this.t('mainName', { name }) : name;
    if (busy) label = this.t('uploadingName', { name: label, percent: pct });
    else if (failed) label = this.t('failedName', { name: label });
    const errId = `${this.#id}-e${i}`;
    const held = this.#held === it.id && this.#model.active;
    const lifted = this._dragging && this._preview?.id === it.id;
    return html`<li class="item ${busy ? 'busy' : ''} ${failed ? 'failed' : ''} ${held ? 'held' : ''} ${lifted ? 'lifted' : ''}" part="item"
      data-id=${it.id} style="order:${place}">
      <div class="frame" data-id=${it.id} tabindex="0" role="button" aria-roledescription=${this.t('roleDescription')}
        aria-label=${label} aria-describedby=${[`${this.#id}-how`, failed && it.error ? errId : ''].filter(Boolean).join(' ')}
        aria-disabled=${this.disabled ? 'true' : nothing}
        @keydown=${(e: KeyboardEvent) => this.#onFrameKey(e, it.id)}
        @pointerdown=${(e: PointerEvent) => this.#onPointerDown(e, it.id)}
        @touchmove=${{ handleEvent: (e: TouchEvent) => { if (this.#drag?.started) e.preventDefault(); }, passive: false }}
        @contextmenu=${(e: Event) => { if (this.#drag?.touch) e.preventDefault(); }}
        @dragstart=${(e: Event) => e.preventDefault()}>
        ${it.src ? html`<img src=${it.src} alt="" draggable="false" />` : html`<cm-icon name="image" size="24"></cm-icon>`}
        ${main ? html`<span class="badge" part="badge" aria-hidden="true">${this.t('main')}</span>` : nothing}
        ${busy ? html`<span class="bar" aria-hidden="true"><span style="inline-size:${pct}%"></span></span>` : nothing}
        ${failed ? html`<cm-icon class="alert" name="alert" size="16" aria-hidden="true"></cm-icon>` : nothing}
      </div>
      ${this.disabled ? nothing : html`<cm-action-menu class="menu" icon-only align="end" density="compact"
        label=${this.t('actions', { name })} .items=${this.#menuItems(it, i, total)}
        @cm-select=${(e: CustomEvent<{ value: string }>) => this.#onMenu(e, it.id)}></cm-action-menu>`}
      ${failed && it.error ? html`<p class="ferr" id=${errId}>${it.error}</p>` : nothing}
    </li>`;
  }

  render() {
    const list = this.#list;
    const order = this.#visual();
    const full = this.maxFiles > 0 && list.length >= this.maxFiles;
    const msg = this.error || this._rejected;
    const headId = `${this.#id}-head`;
    return html`
      <div class="head">
        <span class="label ${this.labelHidden ? 'sr' : ''}" id=${headId} part="label">${this.label}</span>
        ${this.helpText ? html`<span class="hint" id="${this.#id}-hint">${this.helpText}</span>` : nothing}
      </div>
      <span class="sr" id="${this.#id}-how">${this.t('instructions')}</span>
      <ul class="grid" part="grid" role="list" aria-labelledby=${headId}>
        ${repeat(list, (it) => it.id, (it, i) => this.#tile(it, i, order.indexOf(it), list.length))}
        ${full || this.disabled ? nothing : html`<li class="item" style="order:${list.length}">
          <label class="add" part="add">
            <input type="file" accept=${this.accept || nothing} ?multiple=${this.maxFiles !== 1}
              aria-label=${this.addLabel} aria-describedby=${[this.helpText && `${this.#id}-hint`, msg && `${this.#id}-msg`].filter(Boolean).join(' ') || nothing}
              @change=${this.#onChoose} @cancel=${(e: Event) => e.stopPropagation()} />
            <cm-icon name="plus" size="20" aria-hidden="true"></cm-icon>
            <span class="add-text" aria-hidden="true">${this.addLabel}</span>
          </label>
        </li>`}
      </ul>
      ${msg ? html`<p class="msg" id="${this.#id}-msg" role="alert">${msg}</p>` : nothing}
    `;
  }

  #onChoose(e: Event) {
    e.stopPropagation();
    const input = e.target as HTMLInputElement;
    this.addFiles([...(input.files ?? [])]);
    input.value = '';
  }
}
define('cm-media-gallery', CmMediaGallery);

declare global { interface HTMLElementTagNameMap { 'cm-media-gallery': CmMediaGallery } }
