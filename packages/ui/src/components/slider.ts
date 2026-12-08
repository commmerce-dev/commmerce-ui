import { LitElement, html, css, nothing } from 'lit';
import { live } from 'lit/directives/live.js';
import { base, define, nextId, focusRing, logicalKey } from '../base.js';
import { fieldStyles } from '../field.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import { FieldValidity } from '../validation.js';

const strings = defineStrings('slider', {
  /** `range`: accessible name of the first thumb, and the visible label of its number box (`inputs`). */
  start: 'Minimum',
  /** `range`: accessible name of the second thumb, and the visible label of its number box (`inputs`). */
  end: 'Maximum',
  /** `range`: the value shown with `show-value`, and what screen readers hear for the whole range. */
  range: '{start} – {end}',
});
declare module '../localize.js' { interface CmStrings { slider: typeof strings } }

type Thumb = 'value' | 'start' | 'end';

/** Decimal places of a number as written: 0.25 → 2, 100 → 0. */
const decimals = (n: number) => {
  if (!Number.isFinite(n)) return 0;
  const s = String(n);
  const e = /e-(\d+)$/.exec(s);
  if (e) return Number(e[1]);
  const i = s.indexOf('.');
  return i < 0 ? 0 : s.length - i - 1;
};

/**
 * Text the merchant typed in a number box, as a number, read in the page's locale: its group separators and spaces are
 * ignored and its decimal separator is the decimal point, so "1,5" is 1.5 in German and "1,500" is 1500 in English.
 * In a comma-decimal locale a single "." that isn't followed by exactly three digits ("1.5") is still read as a decimal
 * point, since that is how people type decimals on many keyboards. Arabic-Indic digits are read, and so are the
 * Unicode minus (U+2212) and the direction marks some locales put before it.
 */
function parseTyped(text: string, locale?: string): number {
  let decimal = '.', group = ',';
  try {
    for (const p of new Intl.NumberFormat(locale).formatToParts(12345.6)) {
      if (p.type === 'decimal') decimal = p.value;
      else if (p.type === 'group') group = p.value;
    }
  } catch { /* an unknown locale: English separators */ }
  let t = text.trim()
    .replace(/[٠-٩]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/[۰-۹]/g, (d) => String(d.charCodeAt(0) - 0x06F0))
    .replace(/٫/g, '.')
    .replace(/[\s٬\u00a0\u202f]/g, '')
    // The box shows negatives with the locale's own minus (review P40): U+2212 in sv, nb, fi; a direction mark before
    // it in ar, he, fa, ur. Read both, and any other minus look-alike, as "-".
    .replace(/[\u200e\u200f\u061c]/g, '')
    .replace(/[\u2212\u2012\u2013\ufe63\uff0d]/g, '-');
  if (decimal === ',' && !t.includes(',') && /^-?\d+\.(\d{1,2}|\d{4,})$/.test(t)) return Number(t);
  if (/\s/.test(group) || group === '\u00a0' || group === '\u202f') group = '';
  if (group) t = t.split(group).join('');
  if (decimal !== '.') t = t.replace(decimal, '.');
  if (!/^-?(\d+\.?\d*|\.\d+)$/.test(t)) return NaN;
  return Number(t);
}

/**
 * Picks a number, or a range of numbers, by dragging a thumb along a track: a price filter ("₹500 – ₹2,000"), a
 * discount, a stock threshold. `range` gives two thumbs that can't cross. Arrow keys move one `step`, Page Up and
 * Page Down a tenth of the track, Home and End to the ends; right-to-left pages run the track from the right.
 * `show-value` writes the value next to the label, formatted for the page language (`currency` or `unit`); `inputs`
 * adds number boxes for an exact value. Participates in native forms: submits `name` (one thumb), or `<name>-start`
 * and `<name>-end` (or `start-name` / `end-name`) with `range`, like the date range picker. Since 1.28.0.
 * @element cm-slider
 * @fires input - While a thumb moves (dragged, or a key pressed) and when a number box is committed. Read `value`, or `start` and `end`.
 * @fires change - When a move ends: the pointer is released, after each key, or a number box is committed.
 * @csspart control - The track and its thumbs.
 * @csspart thumb - Each thumb (`role="slider"`).
 * @csspart inputs - The row of number boxes (`inputs`).
 */
export class CmSlider extends CmLocalizedElement {
  static formAssociated = true;
  static shadowRootOptions = { ...LitElement.shadowRootOptions, delegatesFocus: true };
  static properties = {
    label: {},
    labelHidden: { type: Boolean, attribute: 'label-hidden', reflect: true },
    helpText: { attribute: 'help-text' },
    error: { reflect: true },
    name: { reflect: true },
    startName: { attribute: 'start-name' },
    endName: { attribute: 'end-name' },
    min: { type: Number },
    max: { type: Number },
    step: { type: Number },
    value: { type: Number },
    range: { type: Boolean, reflect: true },
    start: { type: Number },
    end: { type: Number },
    disabled: { type: Boolean, reflect: true },
    showValue: { type: Boolean, attribute: 'show-value' },
    inputs: { type: Boolean, reflect: true },
    currency: {},
    unit: {},
    formatter: { attribute: false },
    startLabel: { attribute: 'start-label', string: 'start' },
    endLabel: { attribute: 'end-label', string: 'end' },
    _active: { state: true },
  };

  /** What the slider sets: "Price", "Discount". Required: it names the thumbs; hide it with `label-hidden` when the context already shows it. */
  label = '';
  /** Keeps the label for screen readers only, e.g. in a filter panel where a heading above already says "Price". */
  labelHidden = false;
  /** One sentence under the slider in text-tertiary. */
  helpText = '';
  /** Error message; shown under the slider and set as the thumbs' `aria-invalid`. */
  error = '';
  /** Form field name. With `range`, the values are submitted as `<name>-start` and `<name>-end`. */
  name = '';
  /** `range`: the form field name of the start value, instead of `<name>-start`. */
  startName = '';
  /** `range`: the form field name of the end value, instead of `<name>-end`. */
  endName = '';
  /** The lowest value. Default 0. */
  min = 0;
  /** The highest value. Default 100. */
  max = 100;
  /** The distance between allowed values, counted from `min`. Default 1. Values in between snap to the nearest step. */
  step = 1;
  /** The value of a one-thumb slider. Default: halfway, like a native range input. Out-of-range values are clamped and snapped to `step`. */
  value?: number;
  /** Two thumbs that pick a range: `start` and `end`. */
  range = false;
  /** `range`: the lower value. Default `min`. It can't pass `end`. */
  start?: number;
  /** `range`: the upper value. Default `max`. It can't pass `start`. */
  end?: number;
  /** Blocks interaction. A disabled `<fieldset>` also disables it without changing this property, as on native inputs; style it with `:disabled`. */
  disabled = false;
  /** Writes the value, or the range, at the end of the label row, formatted with `currency` or `unit`. */
  showValue = false;
  /** Adds number boxes under the track for typing an exact value (two with `range`). Typed values are clamped and snapped. */
  inputs = false;
  /** An ISO 4217 currency code, e.g. `INR`: values are shown as money ("₹2,000") in the page language. */
  currency = '';
  /** A unit for `Intl.NumberFormat`, e.g. `percent`, `kilogram`, `day`, when there is no `currency`: "15%", "2 kg". */
  unit = '';
  /** Formats a value yourself (instead of `currency` or `unit`) for the value display and `aria-valuetext`. */
  formatter?: (value: number) => string;
  /** `range`: the name of the first thumb and the label of its number box. Default: the built-in string `start` ("Minimum"). */
  startLabel!: string;
  /** `range`: the name of the second thumb and the label of its number box. Default: the built-in string `end` ("Maximum"). */
  endLabel!: string;

  /** The thumb being dragged. */
  private _active: Thumb | null = null;

  #internals = this.attachInternals();
  #v = new FieldValidity(this, this.#internals, () => this.renderRoot.querySelector<HTMLElement>('[role="slider"]')?.focus());
  #id = nextId('cm-slider');
  #defaults: { value?: number; start?: number; end?: number } | null = null;
  /** A move started (pointer down) or a key changed the value, and `change` is still to be sent. */
  #dirty = false;

  static styles = [
    base,
    fieldStyles,
    css`
      :host { display: block; --_thumb: 20px; }
      .top { display: flex; align-items: baseline; justify-content: space-between; gap: var(--cm-space-8); min-width: 0; }
      .top:empty { display: none; }
      .shown {
        margin-inline-start: auto; font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14); font-weight: 500;
        color: var(--cm-text-default); font-variant-numeric: tabular-nums; white-space: nowrap;
      }
      .sr { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
      /* The track: 32px tall to grab (44px on touch), a 4px rail in the middle, thumbs 20px with a 44px hit area. A
         vertical swipe still scrolls the page (pan-y); a sideways drag moves the thumb. */
      .control {
        position: relative; display: flex; align-items: center; block-size: 32px; margin-inline: calc(var(--_thumb) / 2);
        touch-action: pan-y; cursor: pointer; -webkit-user-select: none; user-select: none;
      }
      .rail { position: relative; flex: 1; block-size: 4px; border-radius: var(--cm-radius-full); background: var(--cm-toggle-off); }
      .fill { position: absolute; inset-block: 0; border-radius: inherit; background: var(--cm-action-primary); }
      .thumb {
        position: absolute; inset-block-start: 50%; inline-size: var(--_thumb); block-size: var(--_thumb);
        margin-block-start: calc(var(--_thumb) / -2); margin-inline-start: calc(var(--_thumb) / -2);
        border-radius: var(--cm-radius-full); background: var(--cm-bg-surface);
        border: 2px solid var(--cm-action-primary); box-shadow: var(--cm-shadow-sm); cursor: grab; touch-action: none;
      }
      .thumb::after { content: ''; position: absolute; inset: -12px; border-radius: var(--cm-radius-full); }
      .thumb:focus-visible { ${focusRing} }
      .thumb.active { cursor: grabbing; z-index: 1; }
      .thumb:focus { z-index: 2; }
      @media (hover: hover) { .thumb:hover { background: var(--cm-bg-hover); } }
      :host(:disabled) .control { cursor: not-allowed; }
      :host(:disabled) .fill { background: var(--cm-border-input); }
      :host(:disabled) .thumb { border-color: var(--cm-border-input); box-shadow: none; cursor: not-allowed; background: var(--cm-bg-input-filled); }
      :host([error]:not([error=''])) .thumb, :host([data-cm-invalid]) .thumb { border-color: var(--cm-border-critical); }
      .boxes { display: flex; align-items: flex-end; gap: var(--cm-space-8); }
      .box { flex: 1 1 0; min-width: 0; display: flex; flex-direction: column; gap: var(--cm-space-4); }
      .box-label { font-size: var(--cm-type-body-xs-size); line-height: var(--cm-type-body-xs-line-height); color: var(--cm-text-tertiary); }
      .wrap {
        display: flex; align-items: center; gap: var(--cm-space-4); block-size: var(--_cm-field-h); padding-inline: var(--_cm-field-pad);
        background: var(--cm-bg-surface); border: var(--cm-border-1) solid var(--cm-border-input); border-radius: var(--cm-radius-sm);
      }
      @media (hover: hover) { .wrap:hover:not(:focus-within) { border-color: var(--cm-border-strong); } }
      .wrap:focus-within { border-color: var(--cm-border-strong); box-shadow: 0 0 0 1px var(--cm-border-strong); }
      .affix { flex: none; font-size: var(--_cm-field-font); color: var(--cm-text-tertiary); }
      .wrap input {
        flex: 1; min-width: 0; inline-size: 100%; padding: 0; border: 0; outline: none; background: none;
        font: inherit; font-size: var(--_cm-field-font); color: var(--cm-text-default); font-variant-numeric: tabular-nums;
      }
      :host(:disabled) .wrap { background: var(--cm-bg-input-filled); border-color: var(--cm-border-subtle); }
      :host(:disabled) .wrap input { color: var(--cm-text-secondary); cursor: not-allowed; }
      .dash { flex: none; block-size: var(--_cm-field-h); display: inline-flex; align-items: center; color: var(--cm-text-tertiary); }
      @media (pointer: coarse) { .control { block-size: 44px; } }
    `,
  ];

  get form() { return this.#internals.form; }
  get validity() { return this.#internals.validity; }
  get validationMessage() { return this.#internals.validationMessage; }
  checkValidity() { return this.#internals.checkValidity(); }
  reportValidity() { return this.#v.report(() => this.#internals.reportValidity()); }

  /** Back/forward and session restore: the saved state is the value, or `start/end` with `range`. */
  formStateRestoreCallback(state: string | File | FormData | null) {
    if (typeof state !== 'string') return;
    if (this.range) {
      const [s, e] = state.split('/').map(Number);
      if (Number.isFinite(s) && Number.isFinite(e)) { this.start = s; this.end = e; }
    } else if (state !== '' && Number.isFinite(Number(state))) this.value = Number(state);
  }

  formResetCallback() {
    const d = this.#defaults ?? {};
    this.value = d.value; this.start = d.start; this.end = d.end;
    this.error = '';
    this.#v.reset();
  }
  // A disabled <fieldset> is kept apart from the author's `disabled` (as on native inputs), so re-enabling the fieldset
  // re-enables the field. Writing it to `disabled` reflected the attribute, which kept the element disabled for good.
  #formDisabled = false;
  get #isDisabled() { return this.disabled || this.#formDisabled; }
  formDisabledCallback(disabled: boolean) {
    this.#formDisabled = disabled;
    this.requestUpdate();
    // Also called for the element's own `disabled` attribute while Lit reflects it, after render(): an update
    // requested then is dropped (Lit ignores requests until the update is done), so ask again once it is over.
    queueMicrotask(() => this.requestUpdate());
  }

  get #lo() { return Number.isFinite(this.min) ? Number(this.min) : 0; }
  get #hi() { const m = Number(this.max); return Number.isFinite(m) ? Math.max(this.#lo, m) : this.#lo + 100; }
  // oxlint-disable-next-line unicorn/no-accessor-recursion -- reads the public `step` property, not this private `#step` getter
  get #step() { const s = Number(this.step); return Number.isFinite(s) && s > 0 ? s : 1; }

  /** A value clamped to the track and snapped to the nearest step from `min`. */
  #snap(v: number, lo = this.#lo, hi = this.#hi) {
    if (!Number.isFinite(v)) v = lo;
    const min = this.#lo, step = this.#step;
    const places = Math.min(10, Math.max(decimals(step), decimals(min)));
    let n = min + Math.round((Math.min(this.#hi, Math.max(min, v)) - min) / step) * step;
    if (n > this.#hi + 1e-9) n -= step;
    n = Number(n.toFixed(places));
    return Math.min(hi, Math.max(lo, n));
  }

  willUpdate() {
    if (!this.#defaults) this.#defaults = { value: this.value, start: this.start, end: this.end };
    // Out-of-range and off-step values are corrected at once, like a native range input.
    if (this.range) {
      const s = this.#snap(this.start ?? this.#lo);
      const e = this.#snap(this.end ?? this.#hi, s);
      if (s !== this.start) this.start = s;
      if (e !== this.end) this.end = e;
    } else {
      const v = this.#snap(this.value ?? this.#lo + (this.#hi - this.#lo) / 2);
      if (v !== this.value) this.value = v;
    }
  }

  updated() {
    if (this.range) {
      const fd = new FormData();
      if (this.name || this.startName) fd.append(this.startName || `${this.name}-start`, String(this.start));
      if (this.name || this.endName) fd.append(this.endName || `${this.name}-end`, String(this.end));
      this.#internals.setFormValue(fd, `${this.start}/${this.end}`);
    } else this.#internals.setFormValue(String(this.value));
    const anchor = this.renderRoot.querySelector<HTMLElement>('[role="slider"]') ?? undefined;
    if (this.error) this.#internals.setValidity({ customError: true }, this.error, anchor);
    else this.#internals.setValidity({});
    this.#v.sync();
  }

  /** A value as the merchant reads it: `formatter`, else money or a unit in the page language. */
  format(n: number): string {
    if (this.formatter) { try { return String(this.formatter(n)); } catch { /* fall back to the number */ } }
    const places = Math.min(10, decimals(this.#step));
    const digits = { minimumFractionDigits: 0, maximumFractionDigits: places };
    try {
      if (this.currency) return this.formatNumber(n, { style: 'currency', currency: this.currency, ...digits });
      if (this.unit) return this.formatNumber(n, { style: 'unit', unit: this.unit, ...digits });
    } catch { /* an unknown currency or unit: plain number */ }
    return this.formatNumber(n, digits);
  }

  /** Text around the number in a number box: "₹" before, "kg" after. */
  #affix(): [string, string] {
    if (!this.currency && !this.unit) return ['', ''];
    try {
      const opts: Intl.NumberFormatOptions = this.currency ? { style: 'currency', currency: this.currency } : { style: 'unit', unit: this.unit, unitDisplay: 'short' };
      const parts = new Intl.NumberFormat(this.locale, opts).formatToParts(1);
      const i = parts.findIndex((p) => p.type === 'integer');
      const pick = (ps: Intl.NumberFormatPart[]) => ps.filter((p) => p.type === 'currency' || p.type === 'unit' || p.type === 'percentSign').map((p) => p.value).join('').trim();
      return [pick(parts.slice(0, i)), pick(parts.slice(i + 1))];
    } catch { return ['', '']; }
  }

  #get(t: Thumb) { return (t === 'value' ? this.value : t === 'start' ? this.start : this.end) ?? this.#lo; }
  /** The range a thumb can move in: the track, and never past the other thumb. */
  #bounds(t: Thumb): [number, number] {
    if (t === 'start') return [this.#lo, this.end ?? this.#hi];
    if (t === 'end') return [this.start ?? this.#lo, this.#hi];
    return [this.#lo, this.#hi];
  }

  /** Moves a thumb (clamped, snapped, never past the other) and fires `input` when the value changed. */
  #set(t: Thumb, v: number): boolean {
    const [lo, hi] = this.#bounds(t);
    const n = this.#snap(v, lo, hi);
    if (n === this.#get(t)) return false;
    if (t === 'value') this.value = n; else if (t === 'start') this.start = n; else this.end = n;
    this.#dirty = true;
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    return true;
  }

  #commit() {
    if (!this.#dirty) return;
    this.#dirty = false;
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }

  #pct(v: number) { const span = this.#hi - this.#lo; return span > 0 ? ((v - this.#lo) / span) * 100 : 0; }

  /** The value under a pointer, from the track's start edge (the right edge in right-to-left text). */
  #valueAt(clientX: number) {
    const rail = this.renderRoot.querySelector('.rail')!.getBoundingClientRect();
    const rtl = getComputedStyle(this).direction === 'rtl';
    const ratio = rail.width ? (rtl ? rail.right - clientX : clientX - rail.left) / rail.width : 0;
    return this.#lo + Math.min(1, Math.max(0, ratio)) * (this.#hi - this.#lo);
  }

  #thumbEl(t: Thumb) { return this.renderRoot.querySelector<HTMLElement>(`[data-thumb="${t}"]`); }

  #onPointerDown = (e: PointerEvent) => {
    if (this.#isDisabled || !e.isPrimary || (e.pointerType === 'mouse' && e.button !== 0)) return;
    const v = this.#valueAt(e.clientX);
    let t: Thumb = 'value';
    let together = false;
    if (this.range) {
      const s = this.start ?? this.#lo, en = this.end ?? this.#hi;
      const own = (e.target as HTMLElement).closest?.('[data-thumb]')?.getAttribute('data-thumb') as Thumb | null;
      // On a thumb: that thumb. On the track: the nearer one; when they sit together, the side the pointer is on.
      t = own ?? (s === en ? (v > en ? 'end' : 'start') : Math.abs(v - s) <= Math.abs(v - en) ? 'start' : 'end');
      // Pressed on two thumbs that sit together: the thumb on top could only move one way, so the first move decides
      // (left takes the start thumb, right the end thumb).
      if (own && s === en) together = true;
    }
    e.preventDefault();
    const control = e.currentTarget as HTMLElement;
    try { control.setPointerCapture(e.pointerId); } catch { /* not capturable (synthetic event) */ }
    this._active = t;
    this.#thumbEl(t)?.focus({ preventScroll: true });
    this.#set(t, v);
    const move = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      const at = this.#valueAt(ev.clientX);
      if (together) {
        const s = this.start ?? this.#lo;
        const dir = this.#snap(at, this.#lo, this.#hi) - s;
        if (!dir) return;
        together = false;
        const pick: Thumb = dir < 0 ? 'start' : 'end';
        if (pick !== t) { t = pick; this._active = t; this.#thumbEl(t)?.focus({ preventScroll: true }); }
      }
      this.#set(t, at);
    };
    const end = (ev: PointerEvent) => {
      if (ev.pointerId !== e.pointerId) return;
      control.removeEventListener('pointermove', move);
      control.removeEventListener('pointerup', end);
      control.removeEventListener('pointercancel', end);
      this._active = null;
      this.#commit();
    };
    control.addEventListener('pointermove', move);
    control.addEventListener('pointerup', end);
    control.addEventListener('pointercancel', end);
  };

  #onKey(e: KeyboardEvent, t: Thumb) {
    if (this.#isDisabled || e.altKey || e.ctrlKey || e.metaKey) return;
    const step = this.#step;
    const page = Math.max(step, Math.round((this.#hi - this.#lo) / 10 / step) * step);
    const [lo, hi] = this.#bounds(t);
    const cur = this.#get(t);
    const together = this.range && t !== 'value' && this.start !== undefined && this.start === this.end;
    let next: number;
    switch (logicalKey(e, this)) {
      case 'ArrowRight': case 'ArrowUp': next = cur + step; break;
      case 'ArrowLeft': case 'ArrowDown': next = cur - step; break;
      case 'PageUp': next = cur + page; break;
      case 'PageDown': next = cur - page; break;
      case 'Home': next = together ? this.#lo : lo; break;
      case 'End': next = together ? this.#hi : hi; break;
      default: return;
    }
    e.preventDefault();
    // Thumbs that sit together: a key that pushes the focused thumb into the other moves the other one instead (and
    // focuses it), so both directions work from either thumb.
    if (together) {
      const other: Thumb = t === 'start' ? 'end' : 'start';
      if ((t === 'start' && next > cur) || (t === 'end' && next < cur)) {
        t = other;
        this.#thumbEl(t)?.focus();
      }
    }
    this.#set(t, next);
    this.#commit();
  }

  /** A number box was committed (Enter or leaving it): clamp, snap and keep it inside the other value. */
  #onBox(e: Event, t: Thumb) {
    e.stopPropagation();
    const input = e.target as HTMLInputElement;
    const n = parseTyped(input.value, this.locale);
    if (Number.isFinite(n)) this.#set(t, n);
    this.#commit();
    // Text that isn't a number, or a value that was corrected, shows the slider's value again.
    input.value = this.#boxText(this.#get(t));
    this.requestUpdate();
  }

  #thumb(t: Thumb, name: string | typeof nothing, labelledBy: string | typeof nothing, describedBy: string | typeof nothing, invalid: boolean) {
    const v = this.#get(t);
    const [lo, hi] = this.#bounds(t);
    return html`<div class="thumb ${this._active === t ? 'active' : ''}" part="thumb" data-thumb=${t} role="slider"
      tabindex=${this.#isDisabled ? '-1' : '0'} style="inset-inline-start:${this.#pct(v)}%"
      aria-label=${name} aria-labelledby=${labelledBy} aria-describedby=${describedBy}
      aria-valuemin=${lo} aria-valuemax=${hi} aria-valuenow=${v} aria-valuetext=${this.format(v)}
      aria-orientation="horizontal" aria-disabled=${this.#isDisabled ? 'true' : nothing} aria-invalid=${invalid ? 'true' : nothing}
      @keydown=${(e: KeyboardEvent) => this.#onKey(e, t)}></div>`;
  }

  /**
   * The number box's text: the value with the locale's decimal separator and no grouping, so reading it back gives the
   * same number ("1,234" in German for 1.234, which "1.234" would have read as 1234: review P11).
   */
  #boxText(v: number) {
    try { return new Intl.NumberFormat(this.locale, { useGrouping: false, maximumFractionDigits: 20, numberingSystem: 'latn' }).format(v); } catch { return String(v); }
  }

  #box(t: Thumb, label: string, own: boolean) {
    const [pre, post] = this.#affix();
    const id = `${this.#id}-${t}-box`;
    return html`<div class="box">
      ${own ? html`<label class="box-label" for=${id}>${label}</label>` : nothing}
      <span class="wrap">${pre ? html`<span class="affix" aria-hidden="true">${pre}</span>` : nothing}<input id=${id} type="text" inputmode="decimal" autocomplete="off"
        .value=${live(this.#boxText(this.#get(t)))} ?disabled=${this.#isDisabled} aria-label=${own ? nothing : label}
        @input=${(e: Event) => e.stopPropagation()} @change=${(e: Event) => this.#onBox(e, t)}
        @keydown=${(e: KeyboardEvent) => { if (e.key === 'Enter') this.#onBox(e, t); }} />${post ? html`<span class="affix" aria-hidden="true">${post}</span>` : nothing}</span>
    </div>`;
  }

  render() {
    const message = this.#v.message;
    const labelId = `${this.#id}-label`;
    const describedBy = [message && `${this.#id}-err`, this.helpText && `${this.#id}-help`].filter(Boolean).join(' ') || nothing;
    // Each value is a bidi isolate, so "2 days – 5 days" keeps its words together in right-to-left text.
    const iso = (v: string) => `\u2068${v}\u2069`;
    const shown = this.range
      ? this.t('range', { start: iso(this.format(this.start ?? this.#lo)), end: iso(this.format(this.end ?? this.#hi)) })
      : this.format(this.value ?? this.#lo);
    const s = this.#pct(this.range ? this.start ?? this.#lo : this.#lo);
    const e = this.#pct(this.range ? this.end ?? this.#hi : this.value ?? this.#lo);
    return html`<div class="field">
      <div class="top">${this.label
          ? html`<span class="label ${this.labelHidden ? 'sr' : ''}" id=${labelId} part="label">${this.label}</span>`
          : nothing}${this.showValue ? html`<span class="shown" part="value" aria-hidden="true">${shown}</span>` : nothing}</div>
      <div class="control" part="control" role=${this.range ? 'group' : nothing} aria-labelledby=${this.range && this.label ? labelId : nothing}
        @pointerdown=${this.#onPointerDown}>
        <div class="rail"><div class="fill" style="inset-inline-start:${s}%;inline-size:${Math.max(0, e - s)}%"></div></div>
        ${this.range
          ? html`${this.#thumb('start', this.startLabel, nothing, describedBy, !!message)}${this.#thumb('end', this.endLabel, nothing, describedBy, !!message)}`
          : this.#thumb('value', this.label ? nothing : this.label, this.label ? labelId : nothing, describedBy, !!message)}
      </div>
      ${this.inputs
        ? html`<div class="boxes" part="inputs">${this.range
            ? html`${this.#box('start', this.startLabel, true)}<span class="dash" aria-hidden="true">–</span>${this.#box('end', this.endLabel, true)}`
            : this.#box('value', this.label, false)}</div>`
        : nothing}
      ${message ? html`<p class="error" id="${this.#id}-err" role="alert">${message}</p>` : nothing}
      ${this.helpText ? html`<p class="help" id="${this.#id}-help">${this.helpText}</p>` : nothing}
    </div>`;
  }
}
define('cm-slider', CmSlider);

declare global { interface HTMLElementTagNameMap { 'cm-slider': CmSlider } }
