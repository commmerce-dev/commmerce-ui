import { html, css, nothing } from 'lit';
import { base, define, nextId, logicalKey } from '../base.js';
import { CmLocalizedElement, defineStrings, formatDate } from '../localize.js';
import { adoptDensity } from '../density.js';
import { TopLayer, topLayerStyles } from '../top-layer.js';
import './icon.js';
import './skeleton.js';
import './button.js';

const strings = defineStrings('dataTable', {
  /** Shown when there are no rows and no `empty` slot. */
  empty: 'No data',
  /** Announced after a sort. `{direction}` is the common `ascending` or `descending`. */
  sorted: 'Sorted by {column}, {direction}',
  /** Under a table wider than its box, while there is more to scroll to. */
  scrollHint: 'Scroll for more',
  /** The column picker's button, and the name of its list of choices. */
  columns: 'Columns',
  showColumns: 'Show columns',
  /** Accessible name of a column's resize handle. */
  resize: 'Resize {column} column',
  /** Announced after a column is resized. */
  resized: '{column} column, {width} pixels wide',
  /** With `mobile="priority"` on a narrow table: shows and hides a row's low-priority fields. */
  viewAll: 'View all fields',
  viewLess: 'Hide fields',
  /** Accessible name of a row action: `{action}` is its label, `{name}` the row's first (or `primary`) value. */
  rowAction: '{action}, {name}',
});
declare module '../localize.js' { interface CmStrings { dataTable: typeof strings } }

/** A button in an `actions` column. */
export interface DataTableAction {
  /** Button text, e.g. "Edit". With `iconOnly`, the accessible name (the row's name is added for screen readers). */
  label: string;
  /** Identifies the action in `cm-row-action`. Defaults to the label. */
  value?: string;
  /** A @commmerce/icons name shown before the label. */
  icon?: string;
  /** Shows only the icon (give it one). */
  iconOnly?: boolean;
  /** `critical` for destructive actions such as Delete. */
  tone?: 'critical';
}

/** One column of a data table. */
export interface DataTableColumn {
  /** The property of each row shown in this column, and the key in `cm-sort`. */
  key: string;
  /** Column heading. */
  label: string;
  /** Text alignment. Default: `end` for `numeric`, `money` and `actions`, otherwise `start`. */
  align?: 'start' | 'end';
  /** Lets the merchant sort by this column. */
  sortable?: boolean;
  /**
   * How values are compared and laid out. `text` (the default) stays on one line and ends in "…" when it is too long
   * (the full value shows on hover and is always read by screen readers). `numeric` and `money` are right-aligned with
   * tabular figures; `date` sorts by date (ISO strings, timestamps or `Date` objects); numbers and dates never wrap.
   * `actions` (since 1.6) shows the column's `actions` as buttons, right-aligned, with the heading for screen readers only.
   * `controls` (since 1.22, tables you write as `<table>` markup: `<th data-type="controls">`) is for cells that hold a small
   * form, such as an option group with a note field. The column is start-aligned and as wide as its controls need, so
   * options don't wrap one per line; on phones (`mobile="cards"`) the controls take the card's full width. `actions`
   * columns stay for buttons: they are kept as narrow as possible.
   */
  type?: 'text' | 'numeric' | 'money' | 'date' | 'actions' | 'controls';
  /** Heading for screen readers only, e.g. for an actions column. (It does not hide the column: see `visible`.) */
  hidden?: boolean;
  /** `false` leaves the column out (since 1.6). The column picker lists it, unticked, so the merchant can show it. */
  visible?: boolean;
  /** `low`: with `mobile="priority"`, hidden when the table is 640px wide or less (since 1.6). */
  priority?: 'high' | 'low';
  /** The column that names each row: its cells are row headers and card titles. Default: the first column. */
  primary?: boolean;
  /** Starting width in pixels (since 1.6). Text that doesn't fit ends in "…". Without it, columns size to their content. */
  width?: number;
  /** With `type: 'actions'`: the buttons in every row (since 1.6). A row can list its own as an array under the column's key. */
  actions?: DataTableAction[];
  /**
   * Text cells wrap onto up to this many lines, then end in "…" (since 1.7), instead of staying on one line. Use it for
   * long notes or lists of signals that would otherwise make rows very tall. The full value shows on hover and is
   * always read by screen readers. In a server-rendered `<table>`, put `data-lines="1"` to `"4"` on any element inside a cell (not on the cell itself), e.g. `<td><div data-lines="3">…</div></td>`, or one per list item to keep each item to one line.
   */
  lines?: number;
}

/** A row: column keys to cell values. Values are shown as text, never as HTML. */
export type DataTableRow = Record<string, unknown>;

export type SortDirection = 'ascending' | 'descending';

/** Narrowest a merchant can make a column. */
const MIN_WIDTH = 48;
/** Arrow keys on a resize handle change the width by this much. */
const STEP = 16;

let lightSheet: CSSStyleSheet | null = null;
/** Documents and shadow roots the light-DOM table styles were added to. */
const styledRoots = new WeakSet<Document | ShadowRoot>();
/**
 * Styles for a server-rendered `<table>` written inside `cm-data-table` (light DOM, so it can't be styled
 * from the shadow root). Added once to the table's root (the document, or the shadow root it is rendered in), scoped
 * to `cm-data-table > table`.
 * The 1.6 table standard: a 40px heading row in 12px semibold, 48px body rows (40px compact, 44px at least on touch
 * screens), cells padded 12px across and 10px down in 13px text. Mirrors the shadow styles below: change both together.
 */
const LIGHT_CSS = `
cm-data-table > table { width: 100%; border-collapse: separate; border-spacing: 0; font: inherit; font-size: var(--cm-font-size-13); line-height: var(--cm-line-height-13); font-variant-numeric: tabular-nums; color: var(--cm-text-default); }
cm-data-table > table caption { text-align: start; font-weight: 600; font-size: var(--cm-font-size-16); line-height: var(--cm-line-height-16); padding-block-end: var(--cm-space-8); }
cm-data-table > table th, cm-data-table > table td { box-sizing: border-box; }
cm-data-table > table thead th { height: var(--cm-table-header-height, 40px); font-size: var(--cm-font-size-12); line-height: var(--cm-line-height-12); font-weight: var(--cm-table-header-weight, 600); color: var(--cm-text-tertiary); text-align: start; padding: 0 var(--cm-space-12); background: var(--cm-table-header-bg, var(--cm-bg-hover)); border-block: var(--cm-border-1) solid var(--cm-border-subtle); white-space: nowrap; }
cm-data-table > table thead th:first-child { border-inline-start: var(--cm-border-1) solid var(--cm-border-subtle); border-start-start-radius: var(--cm-radius-md); }
cm-data-table > table thead th:last-child { border-inline-end: var(--cm-border-1) solid var(--cm-border-subtle); border-start-end-radius: var(--cm-radius-md); }
cm-data-table > table tbody td, cm-data-table > table tbody th, cm-data-table > table tfoot td, cm-data-table > table tfoot th { height: var(--cm-table-row-height, var(--cm-table-row, 48px)); padding: 10px var(--cm-space-12); border-block-end: var(--cm-border-1) solid var(--cm-border-subtle); vertical-align: middle; text-align: start; } /* scale-exempt: the table standard (#33) pads cells 10px down */
cm-data-table > table tbody th { font-weight: 400; }
/* The frame (1.26): the heading band and the body share one border-subtle outline, rounded on all four corners (the
   body had no sides and a square bottom). */
cm-data-table > table tbody > tr > :first-child, cm-data-table > table tfoot > tr > :first-child { border-inline-start: var(--cm-border-1) solid var(--cm-border-subtle); }
cm-data-table > table tbody > tr > :last-child, cm-data-table > table tfoot > tr > :last-child { border-inline-end: var(--cm-border-1) solid var(--cm-border-subtle); }
cm-data-table > table tbody:last-child > tr:last-child > :first-child, cm-data-table > table tfoot > tr:last-child > :first-child { border-end-start-radius: var(--cm-radius-md); }
cm-data-table > table tbody:last-child > tr:last-child > :last-child, cm-data-table > table tfoot > tr:last-child > :last-child { border-end-end-radius: var(--cm-radius-md); }
/* Directly inside a flush cm-card the card is the frame: no outline of its own, rows edge to edge, and the first and
   last columns inset like the card's heading. */
cm-data-table[data-cm-in-card] > table tr > :first-child { border-inline-start: 0; border-start-start-radius: 0; padding-inline-start: var(--cm-card-padding, var(--cm-space-24)); }
cm-data-table[data-cm-in-card] > table tr > :last-child { border-inline-end: 0; border-start-end-radius: 0; padding-inline-end: var(--cm-card-padding, var(--cm-space-24)); }
cm-data-table[data-cm-in-card] > table tbody:last-child > tr:last-child > *, cm-data-table[data-cm-in-card] > table tfoot > tr:last-child > * { border-block-end: 0; }
cm-data-table[data-cm-in-card] > table tbody:last-child > tr:last-child > :first-child, cm-data-table[data-cm-in-card] > table tfoot > tr:last-child > :first-child { border-end-start-radius: calc(var(--cm-radius-md) - var(--cm-border-1)); }
cm-data-table[data-cm-in-card] > table tbody:last-child > tr:last-child > :last-child, cm-data-table[data-cm-in-card] > table tfoot > tr:last-child > :last-child { border-end-end-radius: calc(var(--cm-radius-md) - var(--cm-border-1)); }
cm-data-table[data-cm-in-card] > table caption { padding-inline: var(--cm-card-padding, var(--cm-space-24)); }
cm-data-table[density="compact"] { --cm-table-row-height: 40px; }
cm-data-table[density="comfortable"] { --cm-table-row-height: 48px; }
@media (pointer: coarse) { cm-data-table > table tbody td, cm-data-table > table tbody th, cm-data-table > table tfoot td { height: max(var(--cm-table-row-height, var(--cm-table-row, 48px)), var(--cm-control-height-touch, 44px)); } }
cm-data-table > table tfoot td, cm-data-table > table tfoot th { font-weight: 500; background: var(--cm-bg-surface); border-block: var(--cm-border-1) solid var(--cm-border-subtle); color: var(--cm-text-default); }
@media (hover: hover) { cm-data-table > table tbody tr:hover td, cm-data-table > table tbody tr:hover th { background: var(--cm-bg-hover); } }
cm-data-table > table th > button.cm-sort { display: inline-flex; align-items: center; gap: 4px; padding: 2px 0; font: inherit; color: inherit; background: none; border: 0; cursor: pointer; text-align: inherit; }
cm-data-table > table th[data-type='numeric'] > button.cm-sort, cm-data-table > table th[data-type='money'] > button.cm-sort { flex-direction: row-reverse; }
cm-data-table > table th > button.cm-sort cm-icon { color: var(--cm-icon-selected); opacity: 0; }
cm-data-table > table th[aria-sort='ascending'] cm-icon, cm-data-table > table th[aria-sort='descending'] cm-icon { opacity: 1; }
@media (hover: hover) { cm-data-table > table th > button.cm-sort:hover cm-icon { opacity: 1; } }
cm-data-table > table th > button.cm-sort:focus-visible { outline: 2px solid var(--cm-border-strong); outline-offset: 2px; }
@media (forced-colors: active) { cm-data-table > table th > button.cm-sort cm-icon { opacity: 1; } }
cm-data-table > table .numeric, cm-data-table > table [data-type='numeric'], cm-data-table > table [data-type='money'], cm-data-table > table [data-type='actions'] { text-align: end; font-variant-numeric: tabular-nums; }
cm-data-table > table .numeric, cm-data-table > table [data-type='numeric'], cm-data-table > table [data-type='money'], cm-data-table > table [data-type='date'] { white-space: nowrap; }
cm-data-table > table [data-type='actions'] { width: 1%; white-space: nowrap; }
/* controls (1.22): a small form per cell. Start-aligned and as wide as the form needs (an actions column is 1% wide and
   squeezed option groups to one option per line). */
cm-data-table > table [data-type='controls'] { text-align: start; white-space: normal; }
cm-data-table > table td[data-type='controls'] > * { min-inline-size: max-content; }
cm-data-table > table td [data-lines] { overflow: hidden; display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: 2; line-clamp: 2; overflow-wrap: anywhere; }
cm-data-table > table td [data-lines='1'] { display: block; white-space: nowrap; text-overflow: ellipsis; overflow-wrap: normal; max-inline-size: min(var(--cm-data-table-cell-max-width, 320px), 100%); }
cm-data-table > table td [data-lines='3'] { -webkit-line-clamp: 3; line-clamp: 3; }
cm-data-table > table td [data-lines='4'] { -webkit-line-clamp: 4; line-clamp: 4; }
/* Wrapped text (1.32) sizes like the columns API's text: at most --cm-data-table-cell-max-width (and 45% of the table),
   so one long comment can't take the whole table, and at least --cm-data-table-cell-min-width, so the other columns
   are not squeezed to one word per line. */
cm-data-table > table td [data-lines]:not([data-lines='1']) { min-inline-size: min(var(--cm-data-table-cell-min-width, 160px), var(--cm-data-table-cell-max-width, 320px), 45cqi); max-inline-size: min(var(--cm-data-table-cell-max-width, 320px), 45cqi); }
cm-data-table > table tbody td[data-type='actions'] { padding-block: 0; }
cm-data-table > table td[data-type='actions'] > * + * { margin-inline-start: var(--cm-space-8); }
cm-data-table:not([row-actions='always']) > table tbody tr:not(:hover):not(:focus-within) td[data-type='actions'] > * { opacity: 0; }
@media (hover: none), (pointer: coarse) { cm-data-table:not([row-actions='always']) > table tbody tr:not(:hover):not(:focus-within) td[data-type='actions'] > * { opacity: 1; } }
cm-data-table[sticky-header] > table thead th { position: sticky; top: var(--cm-data-table-sticky-top, 0px); z-index: 2; transform: translateY(var(--_shift, 0px)); }
/* The host is the size container for its own light table too: WebKit looks a light-DOM element's container up in the
   DOM tree, not through the shadow root's .frame. */
cm-data-table:has(> table) { container-type: inline-size; }
@container (max-width: 640px) {
  cm-data-table[mobile='priority'] > table [data-priority='low'] { display: none; }
  cm-data-table[mobile='priority'] > table tr > :not([data-priority='low']):has(~ [data-priority='low']):not(:has(~ :not([data-priority='low']))) { border-inline-end: var(--cm-border-1) solid var(--cm-border-subtle); }
  cm-data-table[mobile='priority'] > table thead tr > :not([data-priority='low']):has(~ [data-priority='low']):not(:has(~ :not([data-priority='low']))) { border-start-end-radius: var(--cm-radius-md); }
  cm-data-table[mobile='cards'] > table, cm-data-table[mobile='cards'] > table tbody, cm-data-table[mobile='cards'] > table tfoot { display: block; }
  /* A block table keeps a table-caption caption as wide as its longest word (one word per line): make it a block too. */
  cm-data-table[mobile='cards'] > table caption { display: block; }
  cm-data-table[data-cm-in-card][mobile='cards'] > table { box-sizing: border-box; padding: 0 var(--cm-card-padding, var(--cm-space-24)) var(--cm-space-16); }
  cm-data-table[data-cm-in-card][mobile='cards'] > table caption { padding-inline: 0; }
  cm-data-table[mobile='cards'][data-cm-in-card] > table tr > * { padding-inline: 0; }
  cm-data-table[mobile='cards'] > table thead { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); }
  /* Laid out like the shadow cards (.card, .pairs): 12/16 padding, the title, 8px, then label/value rows 4px apart with
     the label in the first two fifths and the value start-aligned (numbers end-aligned). */
  cm-data-table[mobile='cards'] > table tr { display: flex; flex-direction: column; gap: var(--cm-space-4); margin-block-end: var(--cm-space-8); padding: var(--cm-space-12) var(--cm-space-16); border: var(--cm-border-1) solid var(--cm-border-subtle); border-radius: var(--cm-radius-md); background: var(--cm-bg-surface); }
  cm-data-table[mobile='cards'] > table thead > tr > *, cm-data-table[mobile='cards'] > table tbody > tr > *, cm-data-table[mobile='cards'] > table tfoot > tr > * { display: flex; justify-content: flex-start; align-items: baseline; gap: var(--cm-space-12); height: auto; padding: 0; border: 0; border-radius: 0; background: none; text-align: start; white-space: normal; overflow-wrap: anywhere; }
  cm-data-table[mobile='cards'] > table tr > .numeric:not(:first-child), cm-data-table[mobile='cards'] > table tr > [data-type='numeric']:not(:first-child), cm-data-table[mobile='cards'] > table tr > [data-type='money']:not(:first-child) { justify-content: space-between; text-align: end; white-space: nowrap; }
  @media (hover: hover) { cm-data-table[mobile='cards'] > table tbody tr:hover > * { background: none; } }
  /* The value side of a card row may shrink, so one-line [data-lines] items end in "…" inside the card (CRM 1.7.1). */
  cm-data-table[mobile='cards'] > table tr > * > * { min-inline-size: 0; max-inline-size: 100%; box-sizing: border-box; }
  /* 1.32.3: wrapped text in a card uses the card's width, not the wide table's min and max (they are for columns). */
  cm-data-table[mobile='cards'] > table td [data-lines]:not([data-lines='1']) { min-inline-size: 0; max-inline-size: 100%; }
  cm-data-table[mobile='cards'] > table tr > :first-child { font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14); font-weight: 600; text-align: start; padding-block-end: var(--cm-space-4); }
  cm-data-table[mobile='cards'] > table tr > :not(:first-child)[data-label]::before { content: attr(data-label); flex: 0 0 calc((100% - var(--cm-space-12)) * 0.4); min-inline-size: 0; font-size: var(--cm-font-size-12); line-height: var(--cm-line-height-13); color: var(--cm-text-tertiary); text-align: start; font-weight: 400; white-space: normal; }
  /* A text cell flows like the same cell on a wide screen: text, links, separators and badges sit inline and wrap at
     word boundaries, inside the value column. Until 1.30.1 the cell was one flex row, so every child became its own
     squeezed column: names broke per letter and badges overlapped the text beside them. The label floats in the
     padding (the first two fifths, as the built-in cards' 2fr / 3fr grid): with value width C, the label is 2/3 C and
     the padding 2/3 C plus the gap, so the value never runs under the label, and a two-line label still pushes the
     next row down. Numbers, actions and controls keep their own layouts. */
  cm-data-table[mobile='cards'] > table :is(tbody, tfoot) > tr > :not(.numeric):not([data-type='numeric']):not([data-type='money']):not([data-type='actions']):not([data-type='controls']) { display: flow-root; overflow-wrap: break-word; }
  cm-data-table[mobile='cards'] > table :is(tbody, tfoot) > tr > :not(:first-child):not(.numeric):not([data-type='numeric']):not([data-type='money']):not([data-type='actions']):not([data-type='controls'])[data-label] { padding-inline-start: calc((100% - var(--cm-space-12)) * 0.4 + var(--cm-space-12)); }
  cm-data-table[mobile='cards'] > table :is(tbody, tfoot) > tr > :not(:first-child):not(.numeric):not([data-type='numeric']):not([data-type='money']):not([data-type='actions']):not([data-type='controls'])[data-label]::before { float: inline-start; inline-size: calc(100% * 2 / 3); margin-inline-start: calc(-100% * 2 / 3 - var(--cm-space-12)); overflow-wrap: break-word; }
  cm-data-table[mobile='cards'] > table td[data-type='actions'] { justify-content: flex-start; flex-wrap: wrap; gap: var(--cm-space-8); padding-block-start: var(--cm-space-8); }
  cm-data-table[mobile='cards'] > table td[data-type='actions']::before { content: none; }
  cm-data-table[mobile='cards'] > table td[data-type='actions'] > * + * { margin-inline-start: 0; }
  cm-data-table[mobile='cards'] > table td[data-type='actions'] > * { opacity: 1; }
  cm-data-table[mobile='cards'] > table td[data-type='controls'] { display: block; text-align: start; padding-block-start: var(--cm-space-8); }
  cm-data-table[mobile='cards'] > table td[data-type='controls'] > * { min-inline-size: 0; }
}
`;
function addLightStyles(root: Node) {
  if (!(root instanceof Document || root instanceof ShadowRoot) || styledRoots.has(root)) return;
  styledRoots.add(root);
  if (!lightSheet) { lightSheet = new CSSStyleSheet(); lightSheet.replaceSync(LIGHT_CSS); }
  root.adoptedStyleSheets = [...root.adoptedStyleSheets, lightSheet];
}

const isNum = (c: DataTableColumn) => c.type === 'numeric' || c.type === 'money';
const isEnd = (c: DataTableColumn) => (c.align ?? (isNum(c) || c.type === 'actions' ? 'end' : 'start')) === 'end';
const isText = (c: DataTableColumn) => !c.type || c.type === 'text';
const decimals = new Map<string, string>();
/**
 * The decimal separator of the table's language: "." for en, "," for de, fr, ... With no `lang` anywhere it is ".",
 * never the visitor's browser locale, so a page sorts the same for every visitor (review P3).
 */
function decimalOf(locale?: string) {
  if (!locale) return '.';
  let d = decimals.get(locale);
  if (d === undefined) {
    try { d = new Intl.NumberFormat(locale).formatToParts(1.5).find((p) => p.type === 'decimal')?.value ?? '.'; } catch { d = '.'; }
    decimals.set(locale, d);
  }
  return d;
}
/**
 * Reads a number from a cell: 1200, "1,200", "Rs. 1,200", "₹1,200.50", "12,00,000", "1.200,50", "1 200,50",
 * "-500", "−500" (U+2212), "(500)" (negative), "12%". Leading text such as a currency is skipped, so its dot is never
 * read as a decimal point.
 * Separators: with both "." and "," the last one is the decimal point; one that appears more than once groups
 * thousands. A single "." or "," is a decimal point unless it could only be grouping-shaped (1 to 3 digits, the
 * separator, exactly 3 digits: "1,234", "1.234"). That ambiguous case is read the way the rest of its column shows
 * (see columnDecimal), and only when the column shows nothing either way, the way the table's `lang` writes decimals:
 * "1.234" is 1234 in de and 1.234 in en, while "12.5" is 12.5 in both.
 * `raw` values (a cell's `data-value`, which the docs ask to be a plain number) are tried with Number() first.
 */
function toNumber(v: unknown, locale?: string, raw = false, decimal?: string): number {
  if (typeof v === 'number') return v;
  const text = String(v ?? '').trim();
  if (raw && text !== '') {
    const plain = Number(text);
    if (Number.isFinite(plain)) return plain;
  }
  const negative = /^\(.*\)$/.test(text) || /^[-\u2212]|^[^\d]*[-\u2212]\s*\d/.test(text);
  const shape = shapeOf(text);
  if (!shape) return NaN;
  const { digitsOnly } = shape;
  let dec: string | null;
  if (shape.kind === 'decimal') dec = shape.sep;
  else if (shape.kind === 'group' || shape.kind === 'none') dec = null;
  else dec = shape.sep === (decimal ?? decimalOf(locale)) ? shape.sep : null;
  const digits = dec ? digitsOnly.split(dec).map((p, i, a) => (i === a.length - 1 ? p : p.replace(/[.,]/g, ''))).join('.') : digitsOnly.replace(/[.,]/g, '');
  const n = Number(digits);
  return negative ? -n : n;
}

/** How a value's number uses its separators: a known decimal, a known grouping, the ambiguous "1,234", or none. */
function shapeOf(text: string): { digitsOnly: string; kind: 'decimal' | 'group' | 'ambiguous' | 'none'; sep: string } | null {
  const m = text.match(/\d(?:[\d.,'\u00a0\u202f ]*\d)?/);
  if (!m) return null;
  const digitsOnly = m[0].replace(/['\u00a0\u202f ]/g, '');
  const dot = digitsOnly.lastIndexOf('.'), comma = digitsOnly.lastIndexOf(',');
  if (dot >= 0 && comma >= 0) return { digitsOnly, kind: 'decimal', sep: dot > comma ? '.' : ',' };
  if (dot < 0 && comma < 0) return { digitsOnly, kind: 'none', sep: '' };
  const sep = dot >= 0 ? '.' : ',';
  const parts = digitsOnly.split(sep);
  if (parts.length > 2) return { digitsOnly, kind: 'group', sep };
  if (/^[1-9]\d{0,2}$/.test(parts[0]) && /^\d{3}$/.test(parts[1])) return { digitsOnly, kind: 'ambiguous', sep };
  return { digitsOnly, kind: 'decimal', sep };
}

/**
 * The decimal separator a numeric column's own values show (review P44): "1,234,567" groups with commas, so its
 * "1,234" is 1234; "0.500" has a decimal point, so its "1.250" is 1.25. Undefined when the values show nothing or
 * disagree: then an ambiguous value is read by the table's `lang`. Plain numbers and numeric `data-value`s say nothing.
 */
function columnDecimal(values: Iterable<readonly [unknown, boolean]>): string | undefined {
  let seen: string | undefined;
  for (const [v, raw] of values) {
    if (typeof v !== 'string' || (raw && v.trim() !== '' && Number.isFinite(Number(v.trim())))) continue;
    const shape = shapeOf(v.trim());
    if (!shape || shape.kind === 'none' || shape.kind === 'ambiguous') continue;
    const dec = shape.kind === 'decimal' ? shape.sep : shape.sep === '.' ? ',' : '.';
    if (seen && seen !== dec) return undefined;
    seen = dec;
  }
  return seen;
}
const toTime = (v: unknown) => (v instanceof Date ? v.getTime() : typeof v === 'number' ? v : Date.parse(String(v ?? '')));
const collators = new Map<string, Intl.Collator>();
/** Text sorts by the table's language (`lang`), with numbers inside text compared as numbers. */
function collator(locale?: string) {
  let c = collators.get(locale ?? '');
  if (!c) {
    try { c = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' }); } catch { c = new Intl.Collator(undefined, { numeric: true, sensitivity: 'base' }); }
    collators.set(locale ?? '', c);
  }
  return c;
}

/** Compares two cell values the way a column of `type` should sort. Empty values sort last. */
function compare(a: unknown, b: unknown, type: DataTableColumn['type'], locale?: string, rawA = false, rawB = false, decimal?: string) {
  const empty = (v: unknown) => v === null || v === undefined || v === '';
  if (empty(a) || empty(b)) return empty(a) === empty(b) ? 0 : empty(a) ? 1 : -1;
  if (type === 'numeric' || type === 'money') return (toNumber(a, locale, rawA, decimal) || 0) - (toNumber(b, locale, rawB, decimal) || 0);
  if (type === 'date') return (toTime(a) || 0) - (toTime(b) || 0);
  return collator(locale).compare(String(a), String(b));
}

/** The composed (shadow-including) parent of a node. */
const up = (n: Element): Element | null => n.parentElement ?? ((n.getRootNode() as ShadowRoot).host ?? null);

/**
 * A data table for reports and lists of records: sales by day, stock by location, accounts, tasks.
 * A real `<table>` with column headings, sortable columns, a totals row, a sticky header and first column,
 * loading rows and an empty state. For lists merchants select and act on in bulk, use Resource list.
 *
 * The table standard (since 1.6): a 40px heading row in 12px semibold; 48px body rows (`density="compact"`: 40px;
 * at least 44px on touch screens) with cells padded 12px across and 10px down in 13px text; numbers, money and
 * actions right-aligned; numbers and dates never wrap; text ends in "…" with the full value on hover.
 * Set `data-cm-density="compact"` on any ancestor to make every table and list in it compact.
 *
 * On phones each table picks a strategy with `mobile` (judged by the table's own width, 640px or less):
 * `scroll` (default) keeps the columns and shows that it scrolls sideways; `cards` turns each row into a card;
 * `priority` hides `priority: 'low'` columns and adds "View all fields" to each row.
 *
 * Give it `columns` and `rows`, or write a native `<table>` inside it (for server-rendered pages): that
 * table is styled to match. Mark a heading `<th data-sort="text|numeric|money|date">` to make its column sortable
 * in the browser too (a cell's `data-value` is compared instead of its text when present; `data-key` names the
 * column in `cm-sort`). Every sort is announced to screen readers ("Sorted by Net sales, descending").
 * Set each column of such a table up yourself: `<th data-type="date|numeric|money">` keeps its cells on one line (since
 * 1.32; `<th data-sort="date|numeric|money">` does the same), and `<div data-lines="1">` to `"4"` inside a cell keeps
 * long text from squeezing the other columns. A cell that should still wrap takes `data-type="text"`.
 * @element cm-data-table
 * @slot - Optional: a native `<table>` to style instead of `columns`/`rows`.
 * @slot empty - Shown instead of the rows when `rows` is empty, e.g. a `cm-empty-state`.
 * @fires cm-sort - `detail: { key, direction }` when a sortable heading is clicked. Cancelable: call
 *   `preventDefault()` to stop the table sorting itself. With `sort-mode="manual"` it never sorts itself.
 * @fires cm-row-action - `detail: { action, row, index }` when a button in an `actions` column is pressed: the action's
 *   `value`, the row object and its index in `rows`.
 * @fires cm-column-resize - `detail: { key, width }` when the merchant resizes a column (`resizable`), in pixels. Store
 *   it and pass it back as the column's `width`.
 * @fires cm-columns-change - `detail: { key, visible, columns }` when the merchant shows or hides a column with the column
 *   picker. `columns` is the new array (the table has already switched to it); store it to keep the choice.
 * @cssprop --cm-data-table-max-height - With `sticky-header`, the table scrolls inside this height. Default `none`: the
 *   heading row sticks to the page or to the nearest scrolling box instead.
 * @cssprop --cm-data-table-sticky-top - With `sticky-header`, how far from the top the heading row sticks, e.g. under a
 *   sticky app header. Default `0px`.
 * @cssprop --cm-data-table-cell-max-width - Widest a text column grows before its text ends in "…". Default `320px` (and never more than 45% of the table's width).
 * @cssprop --cm-data-table-cell-min-width - Narrowest a text column that wraps (`lines` 2 to 4, or `data-lines` in a server-rendered table) gets, so it keeps a few words per line. Default `160px` (never more than `--cm-data-table-cell-max-width` or 45% of the table's width).
 * @cssprop --cm-data-table-column-panel-max-height - With `column-panel-fit`, tallest the column picker's panel grows before
 *   its list scrolls (it is never taller than the space left in the window either). Default `60vh`.
 * @cssprop --cm-data-table-column-panel-max-width - With `column-panel-fit`, widest the column picker's panel grows; longer
 *   column names wrap. Default `320px`.
 * @cssprop --cm-table-row-height - Height of body rows. Set by `density`/`data-cm-density`: 48px, compact 40px.
 */
export class CmDataTable extends CmLocalizedElement {
  static properties = {
    columns: { type: Array },
    rows: { type: Array },
    totals: { type: Object },
    caption: {},
    captionHidden: { type: Boolean, attribute: 'caption-hidden', reflect: true },
    sort: { reflect: true },
    direction: { reflect: true },
    sortMode: { attribute: 'sort-mode', reflect: true },
    stickyHeader: { type: Boolean, attribute: 'sticky-header', reflect: true },
    stickyFirstColumn: { type: Boolean, attribute: 'sticky-first-column', reflect: true },
    loading: { type: Boolean, reflect: true },
    loadingRows: { type: Number, attribute: 'loading-rows' },
    density: { reflect: true },
    mobile: { reflect: true },
    rowActions: { attribute: 'row-actions', reflect: true },
    resizable: { type: Boolean, reflect: true },
    columnPicker: { type: Boolean, attribute: 'column-picker', reflect: true },
    columnPickerDataOnly: { type: Boolean, attribute: 'column-picker-data-only', reflect: true },
    columnPanelFit: { type: Boolean, attribute: 'column-panel-fit', reflect: true },
    _light: { state: true },
    _announce: { state: true },
    _widths: { state: true },
    _expanded: { state: true },
    _picker: { state: true },
    _overflows: { state: true },
  };

  /** The columns, in order. */
  columns: DataTableColumn[] = [];
  /** The rows: objects keyed by column `key`. Values are shown as text. */
  rows: DataTableRow[] = [];
  /** A totals row shown at the bottom (`<tfoot>`), keyed like a row. Leave a key out for an empty cell. */
  totals: DataTableRow | null = null;
  /** What the table shows, e.g. "Sales by day". Every table needs one; it names the table for screen readers. */
  caption = '';
  /** Keeps the caption for screen readers but hides it, when a card or page heading already says it. */
  captionHidden = false;
  /** Key of the sorted column. Empty: rows stay in the order given. */
  sort = '';
  /** Direction of the sorted column. */
  direction: SortDirection = 'ascending';
  /** `auto`: the table sorts its own rows. `manual`: it only fires `cm-sort` (sort on your server, then set `rows`). */
  sortMode: 'auto' | 'manual' = 'auto';
  /**
   * Keeps the heading row in view while the rows scroll: inside `--cm-data-table-max-height` when you set one,
   * otherwise under the top of the page or of the nearest scrolling box (plus `--cm-data-table-sticky-top`).
   */
  stickyHeader = false;
  /** Keeps the first column visible while the table scrolls sideways (on narrow screens). */
  stickyFirstColumn = false;
  /** Shows placeholder rows and marks the table busy. */
  loading = false;
  /** How many placeholder rows `loading` shows. */
  loadingRows = 5;
  /**
   * Row height (since 1.6): `comfortable` 48px rows or `compact` 40px rows. Unset: the nearest `data-cm-density` on an
   * ancestor, else comfortable. On touch screens rows are at least 44px tall either way.
   */
  density?: 'comfortable' | 'compact';
  /**
   * What the table does when it is 640px wide or less (since 1.6): `scroll` keeps every column, scrolls sideways and
   * says so ("Scroll for more", faded edges); `cards` shows each row as a card of label and value pairs with the primary
   * column as its title and the actions at the bottom; `priority` hides `priority: 'low'` columns and gives each row a
   * "View all fields" button that shows them. Pick one per table: see the "Tables on phones" pattern.
   */
  mobile: 'scroll' | 'cards' | 'priority' = 'scroll';
  /** `hover` (default): an `actions` column's buttons appear when the row is hovered or has focus (always on touch screens). `always`: always shown. */
  rowActions: 'hover' | 'always' = 'hover';
  /** Adds a resize handle to each heading: drag it, or focus it and press the left and right arrow keys (16px a press). */
  resizable = false;
  /** Adds a "Columns" button above the table that shows and hides columns. */
  columnPicker = false;
  /**
   * With `column-picker` (since 1.27): the picker lists only data columns. `actions` columns are left out of it and
   * always shown, so the merchant can't hide the buttons they act with (even if a stored `visible: false` says so).
   */
  columnPickerDataOnly = false;
  /**
   * With `column-picker` (since 1.27): the panel sits end-aligned just under the Columns button, sizes to its content
   * between 200px and `--cm-data-table-column-panel-max-width` (320px) wide, is at most
   * `--cm-data-table-column-panel-max-height` (60vh) tall, and scrolls inside its one bordered, shadowed surface when
   * the list is taller than that or than the space left below the button. Without it, the panel keeps its earlier size
   * and place (and also scrolls when it is taller than the space left in the window).
   */
  columnPanelFit = false;

  _light = false;
  _announce = '';
  _widths: Record<string, number> = {};
  _expanded = new Set<DataTableRow>();
  _picker = false;
  _overflows = false;
  #userSorted = false;
  #id = nextId('cm-dt');
  #observer = new MutationObserver(() => this.#readLight());
  #resize = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(() => this.#measure());
  #observed: Element[] = [];
  #raf = 0;
  #shift = -1;

  static styles = [
    base,
    topLayerStyles,
    css`
      :host { display: block; font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14); font-variant-numeric: tabular-nums; }
      :host([density='compact']) { --cm-table-row-height: 40px; }
      :host([density='comfortable']) { --cm-table-row-height: 48px; }
      /* The table's own width decides the phone layout (mobile), not the window's. */
      .frame { container-type: inline-size; }
      .wrap { position: relative; }
      .scroll { overflow: auto; max-block-size: var(--cm-data-table-max-height, none); }
      /* Sticky heading row without a max height: when the table fits, the box stops being a scroll container so the
         heading can stick to the page or an outer scrolling box. (When it scrolls sideways, measure() moves it.) */
      .scroll[data-open] { overflow: visible; }
      .scroll:focus-visible { outline: 2px solid var(--cm-border-strong); outline-offset: 2px; }
      table {
        inline-size: 100%; border-collapse: separate; border-spacing: 0;
        font-size: var(--cm-font-size-13); line-height: var(--cm-line-height-13);
      }
      caption { text-align: start; font-weight: 600; font-size: var(--cm-font-size-16); line-height: var(--cm-line-height-16); padding-block-end: var(--cm-space-8); }
      :host([caption-hidden]) caption, .sr {
        position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap;
      }
      th, td { padding: 0 var(--cm-space-12); text-align: start; vertical-align: middle; }
      /* Heading row: 40px, 12px semibold. */
      thead th {
        position: relative; block-size: var(--cm-table-header-height, 40px);
        font-size: var(--cm-font-size-12); line-height: var(--cm-line-height-12); font-weight: var(--cm-table-header-weight, 600); white-space: nowrap; color: var(--cm-text-tertiary);
        background: var(--cm-table-header-bg, var(--cm-bg-hover)); border-block: var(--cm-border-1) solid var(--cm-border-subtle);
      }
      thead th:first-child { border-inline-start: var(--cm-border-1) solid var(--cm-border-subtle); border-start-start-radius: var(--cm-radius-md); }
      thead th:last-child { border-inline-end: var(--cm-border-1) solid var(--cm-border-subtle); border-start-end-radius: var(--cm-radius-md); }
      /* Body rows: 48px (compact 40px), cells padded 12px across and 10px down, 13px text. */
      tbody td, tbody th, tfoot td {
        block-size: var(--cm-table-row-height, var(--cm-table-row, 48px));
        padding-block: 10px; /* scale-exempt: the table standard (#33) pads cells 10px down */
        border-block-end: var(--cm-border-1) solid var(--cm-border-subtle); background: var(--cm-bg-surface);
      }
      tbody td, tbody th { font-weight: 400; }
      /* The frame (1.26): the heading band and the body share one border-subtle outline, rounded on all four corners
         (the body had no sides and a square bottom). */
      :is(tbody, tfoot) > tr > :first-child { border-inline-start: var(--cm-border-1) solid var(--cm-border-subtle); }
      :is(tbody, tfoot) > tr > :last-child { border-inline-end: var(--cm-border-1) solid var(--cm-border-subtle); }
      :is(tbody:last-child, tfoot) > tr:last-child > :first-child { border-end-start-radius: var(--cm-radius-md); }
      :is(tbody:last-child, tfoot) > tr:last-child > :last-child { border-end-end-radius: var(--cm-radius-md); }
      /* Directly inside a flush cm-card (1.26) the card is the frame: no outline of its own, rows edge to edge, and the
         first and last columns inset like the card's heading (--cm-card-padding comes from the card: 24px, 16px narrow). */
      :host([data-cm-in-card]) tr > :first-child { border-inline-start: 0; border-start-start-radius: 0; padding-inline-start: var(--cm-card-padding, var(--cm-space-24)); }
      :host([data-cm-in-card]) tr > :last-child { border-inline-end: 0; border-start-end-radius: 0; padding-inline-end: var(--cm-card-padding, var(--cm-space-24)); }
      :host([data-cm-in-card]) :is(tbody:last-child, tfoot) > tr:last-child > * { border-block-end: 0; }
      :host([data-cm-in-card]) :is(tbody:last-child, tfoot) > tr:last-child > :first-child { border-end-start-radius: calc(var(--cm-radius-md) - var(--cm-border-1)); }
      :host([data-cm-in-card]) :is(tbody:last-child, tfoot) > tr:last-child > :last-child { border-end-end-radius: calc(var(--cm-radius-md) - var(--cm-border-1)); }
      :host([data-cm-in-card]:not([caption-hidden])) caption, :host([data-cm-in-card]) .cards-caption, :host([data-cm-in-card]) .tools, :host([data-cm-in-card]) .hint { padding-inline: var(--cm-card-padding, var(--cm-space-24)); }
      :host([data-cm-in-card]) .hint { padding-block-end: var(--cm-space-8); }
      :host([data-cm-in-card]) .cards { padding: 0 var(--cm-card-padding, var(--cm-space-24)) var(--cm-space-16); }
      @media (pointer: coarse) {
        tbody td, tbody th, tfoot td { block-size: max(var(--cm-table-row-height, var(--cm-table-row, 48px)), var(--cm-control-height-touch, 44px)); }
      }
      @media (hover: hover) { tbody tr:hover td, tbody tr:hover th { background: var(--cm-bg-hover); } }
      tfoot td { font-weight: 500; }
      .end { text-align: end; }
      .num { font-variant-numeric: tabular-nums; }
      .nw { white-space: nowrap; }
      /* Text cells: one line, "…" when longer than the column (title shows the full value on hover). 45cqi: at most
         45% of the table's width, so a long name can't push the other columns out of a narrow table. */
      .t { display: block; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; max-inline-size: min(var(--cm-data-table-cell-max-width, 320px), 45cqi); }
      /* A column with a width (set, or resized): exactly that wide, whatever its content. */
      .w { inline-size: var(--_w); min-inline-size: var(--_w); max-inline-size: var(--_w); }
      .w > .t, .w > .h { inline-size: 0; min-inline-size: 100%; max-inline-size: none; }
      .w > .h .t { max-inline-size: none; }
      /* lines (1.7): wrap onto up to N lines, then "…". */
      .t.lines { display: -webkit-box; -webkit-box-orient: vertical; -webkit-line-clamp: var(--_lines); line-clamp: var(--_lines); white-space: normal; overflow-wrap: anywhere; min-inline-size: min(var(--cm-data-table-cell-min-width, 160px), var(--cm-data-table-cell-max-width, 320px), 45cqi); }
      .w > .t.lines { min-inline-size: 100%; }
      .h { display: flex; align-items: center; min-inline-size: 0; }
      .end > .h { justify-content: flex-end; }
      .act { inline-size: 1%; white-space: nowrap; }
      tbody .act { padding-block: 0; } /* a 32px button fits a 40px compact row */
      .acts { display: inline-flex; gap: var(--cm-space-8); justify-content: flex-end; vertical-align: middle; transition: opacity var(--cm-duration-fast) var(--cm-easing-standard); }
      /* Row actions appear on hover and while the row has focus. They stay in the accessibility tree and in the tab order
         (opacity only), and are always shown on touch screens, which have no hover. */
      /* data-focus: set from focusin/focusout as well, since WebKit doesn't match :focus-within across the buttons' shadow roots. */
      :host(:not([row-actions='always'])) tbody tr:not(:hover):not(:focus-within):not([data-focus]) .acts { opacity: 0; }
      @media (hover: none), (pointer: coarse) { :host(:not([row-actions='always'])) tbody tr:not(:hover):not(:focus-within):not([data-focus]) .acts { opacity: 1; } }
      :host(:not([row-actions='always'])) tbody tr[data-focus] .acts { opacity: 1; }
      @media (prefers-reduced-motion: reduce) { .acts { transition: none; } }
      :host([sticky-header]) thead th {
        position: sticky; inset-block-start: var(--cm-data-table-sticky-top, 0px); z-index: 2; transform: translateY(var(--_shift, 0px));
      }
      :host([sticky-first-column]) tr > :first-child { position: sticky; inset-inline-start: 0; z-index: 1; }
      :host([sticky-first-column]) thead th:first-child { z-index: 3; }
      :host([sticky-first-column]) tfoot td:first-child { background: var(--cm-bg-surface); }
      button.sort {
        display: inline-flex; align-items: center; gap: 4px; max-inline-size: 100%; min-inline-size: 0; padding: 2px 0; font: inherit; color: inherit;
        background: none; border: 0; cursor: pointer; text-align: inherit;
      }
      .end button.sort { flex-direction: row-reverse; }
      button.sort cm-icon { flex: none; color: var(--cm-icon-selected); opacity: 0; }
      button.sort.on cm-icon { opacity: 1; }
      @media (hover: hover) { button.sort:hover cm-icon { opacity: 1; } }
      button:focus-visible, .rz:focus-visible, input:focus-visible { outline: 2px solid var(--cm-border-strong); outline-offset: 2px; }
      /* Resize handle: a 24px strip centred on the heading's end edge (inside the last heading). */
      .rz {
        position: absolute; inset-block: 0; inset-inline-end: calc(-1 * var(--cm-space-12, 12px)); z-index: 4; inline-size: var(--cm-space-24, 24px);
        cursor: col-resize; touch-action: none; display: flex; justify-content: center;
      }
      th:last-child > .h > .rz { inset-inline-end: 0; }
      .rz::after { content: ''; inline-size: 2px; block-size: 100%; background: transparent; }
      .rz:focus-visible::after, .rz[data-dragging]::after { background: var(--cm-border-strong); }
      @media (hover: hover) { .rz:hover::after { background: var(--cm-border-strong); } }
      .empty td { padding: var(--cm-space-20); block-size: auto; }
      .light { display: contents; }
      /* Scroll affordance: faded edges where there is more, and a hint under the table. */
      .fade {
        position: absolute; inset-block: var(--_cap, 0px) 0; inline-size: var(--cm-space-24); pointer-events: none; z-index: 5; opacity: 0;
        transition: opacity var(--cm-duration-fast) var(--cm-easing-standard);
      }
      .fade.s { inset-inline-start: 0; background: linear-gradient(to right, var(--cm-bg-surface), transparent); }
      .fade.e { inset-inline-end: 0; background: linear-gradient(to left, var(--cm-bg-surface), transparent); }
      :host(:dir(rtl)) .fade.s { background: linear-gradient(to left, var(--cm-bg-surface), transparent); }
      :host(:dir(rtl)) .fade.e { background: linear-gradient(to right, var(--cm-bg-surface), transparent); }
      .frame[data-more-start] .fade.s, .frame[data-more-end] .fade.e { opacity: 1; }
      :host([sticky-first-column]) .fade.s { display: none; }
      @media (prefers-reduced-motion: reduce) { .fade { transition: none; } }
      .hint {
        display: none; align-items: center; justify-content: flex-end; gap: var(--cm-space-4); margin: 0; padding-block-start: var(--cm-space-8);
        font-size: var(--cm-font-size-12); line-height: var(--cm-line-height-12); color: var(--cm-text-tertiary);
      }
      .frame[data-more-end] .hint { display: flex; }
      /* Column picker. */
      .tools { position: relative; display: flex; justify-content: flex-end; padding-block-end: var(--cm-space-8); }
      .pick {
        display: inline-flex; align-items: center; gap: var(--cm-space-4); block-size: var(--cm-control-height-sm, 32px); padding: 0 var(--cm-space-12);
        font: inherit; font-size: var(--cm-font-size-13); font-weight: 500; color: var(--cm-text-default); cursor: pointer;
        background: var(--cm-bg-surface); border: var(--cm-border-1) solid var(--cm-border-input); border-radius: var(--cm-radius-sm);
      }
      @media (hover: hover) { .pick:hover { background: var(--cm-bg-hover); } }
      .panel {
        position: absolute; inset-block-start: 100%; inset-inline-end: 0; z-index: 10; min-inline-size: 200px; margin: 0; padding: var(--cm-space-8);
        background: var(--cm-bg-surface); border: var(--cm-border-1) solid var(--cm-border-subtle); border-radius: var(--cm-radius-md); box-shadow: var(--cm-shadow-md);
        /* The top layer caps the height to the space left in the window; the list scrolls so every column can be reached. */
        overflow-y: auto; overscroll-behavior: contain;
      }
      .panel legend { padding: 0; }
      /* column-panel-fit (1.27): sized to its content within limits. The panel is the one surface that carries the
         border and shadow, and it scrolls (the top layer also caps its height to the space left under the button). */
      :host([column-panel-fit]) .panel {
        box-sizing: border-box; inline-size: max-content;
        max-inline-size: min(var(--cm-data-table-column-panel-max-width, 320px), calc(100vw - 2 * var(--cm-space-8)));
        max-block-size: var(--cm-data-table-column-panel-max-height, 60vh); overflow-x: hidden; overflow-y: auto; overscroll-behavior: contain;
      }
      :host([column-panel-fit]) .opt { overflow-wrap: anywhere; padding-block: var(--cm-space-4); }
      .opt {
        display: flex; align-items: center; gap: var(--cm-space-8); min-block-size: var(--cm-control-height-sm, 32px); padding: 0 var(--cm-space-8);
        font-size: var(--cm-font-size-13); border-radius: var(--cm-radius-sm); cursor: pointer;
      }
      @media (hover: hover) { .opt:hover { background: var(--cm-bg-hover); } }
      .opt input { inline-size: 16px; block-size: 16px; margin: 0; accent-color: var(--cm-icon-selected); }
      @media (pointer: coarse) {
        .pick { block-size: var(--cm-control-height-touch, 44px); }
        .opt { min-block-size: var(--cm-control-height-touch, 44px); }
      }
      /* Priority strategy: the row's "View all fields" button and the row of low-priority fields it opens. */
      .more-btn {
        display: none; align-items: center; min-block-size: var(--cm-space-24); margin-block-start: var(--cm-space-4); padding: 0;
        font: inherit; font-size: var(--cm-font-size-12); font-weight: 500; color: var(--cm-text-default); text-decoration: underline;
        background: none; border: 0; cursor: pointer;
      }
      tr.more { display: none; }
      tr.more td { block-size: auto; background: var(--cm-bg-hover); }
      .pairs { display: grid; grid-template-columns: minmax(0, 2fr) minmax(0, 3fr); gap: var(--cm-space-4) var(--cm-space-12); margin: 0; }
      .pairs dt { color: var(--cm-text-tertiary); font-size: var(--cm-font-size-12); line-height: var(--cm-line-height-13); }
      .pairs dd { margin: 0; min-inline-size: 0; overflow-wrap: anywhere; }
      .pairs dd.num { text-align: end; white-space: nowrap; }
      /* Cards strategy. */
      .cards { display: none; list-style: none; margin: 0; padding: 0; gap: var(--cm-space-8); font-size: var(--cm-font-size-13); line-height: var(--cm-line-height-13); }
      .cards-caption { display: none; margin: 0; padding-block-end: var(--cm-space-8); font-weight: 600; font-size: var(--cm-font-size-16); line-height: var(--cm-line-height-16); }
      .card {
        display: grid; gap: var(--cm-space-8); padding: var(--cm-space-12) var(--cm-space-16);
        background: var(--cm-bg-surface); border: var(--cm-border-1) solid var(--cm-border-subtle); border-radius: var(--cm-radius-md);
      }
      .card-title { margin: 0; font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14); font-weight: 600; overflow-wrap: anywhere; }
      .card.total .card-title { font-weight: 500; }
      .card-actions { display: flex; flex-wrap: wrap; gap: var(--cm-space-8); padding-block-start: var(--cm-space-8); }
      @container (max-width: 640px) {
        :host([mobile='cards']) .frame[data-cards] .wrap, :host([mobile='cards']) .frame[data-cards] .hint { display: none; }
        :host([mobile='cards']) .frame[data-cards] .cards { display: grid; }
        :host([mobile='cards']:not([caption-hidden])) .frame[data-cards] .cards-caption { display: block; }
        :host([mobile='priority']) .low { display: none; }
        /* With the low-priority columns hidden, the last column still shown closes the frame. */
        :host([mobile='priority']) tr > :not(.low):has(~ .low):not(:has(~ :not(.low))) { border-inline-end: var(--cm-border-1) solid var(--cm-border-subtle); }
        :host([mobile='priority']) thead tr > :not(.low):has(~ .low):not(:has(~ :not(.low))) { border-start-end-radius: var(--cm-radius-md); }
        :host([mobile='priority']) :is(tbody:last-child, tfoot) > tr:last-child > :not(.low):has(~ .low):not(:has(~ :not(.low))) { border-end-end-radius: var(--cm-radius-md); }
        :host([mobile='priority'][data-cm-in-card]) tr > :not(.low):has(~ .low):not(:has(~ :not(.low))) { border-inline-end: 0; border-radius: 0; padding-inline-end: var(--cm-card-padding, var(--cm-space-24)); }
        :host([mobile='priority']) .more-btn { display: inline-flex; }
        :host([mobile='priority']) tr.more { display: table-row; }
      }
      @media (forced-colors: active) { button.sort cm-icon { opacity: 1; } .acts { opacity: 1 !important; } }
    `,
  ];

  #lightOver = (e: Event) => { if ((e.target as Element)?.closest?.('[data-lines]')) this.#onOver(e); };

  connectedCallback() {
    super.connectedCallback();
    this.addEventListener('pointerover', this.#lightOver); // server-rendered tables: hover title on [data-lines]
    adoptDensity(this);
    // Directly inside a flush card, the table drops its own frame and lines up with the card (styles above).
    const parent = this.parentElement;
    this.toggleAttribute('data-cm-in-card', parent?.localName === 'cm-card' && parent.hasAttribute('flush'));
    this.#readLight();
    // subtree: while the page is still being parsed, the table's head and rows arrive after the table itself.
    this.#observer.observe(this, { childList: true, subtree: true });
    document.addEventListener('scroll', this.#onAnyScroll, { capture: true, passive: true });
    window.addEventListener('resize', this.#onAnyScroll, { passive: true });
    // Moved: disconnectedCallback stopped the resize observer; updated() watches the scroll box and table again (1.29.0).
    if (this.hasUpdated) this.requestUpdate();
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.#layer.close();
    this.#observer.disconnect();
    this.#resize?.disconnect();
    this.#observed = [];
    document.removeEventListener('scroll', this.#onAnyScroll, { capture: true });
    window.removeEventListener('resize', this.#onAnyScroll);
    document.removeEventListener('pointerdown', this.#onOutside, { capture: true });
  }

  #readLight() {
    this._light = !!this.querySelector(':scope > table');
    if (this._light) { addLightStyles(this.getRootNode()); this.#enhanceLight(); }
  }

  #say(text: string) {
    // A changed string is announced again even when it reads the same as before.
    this._announce = this._announce === text ? `${text} ` : text;
  }

  #saySort(label: string, direction: SortDirection) {
    this.#say(this.t('sorted', { column: label, direction: this.t(direction) }));
  }

  /** Server-rendered table: turns `<th data-sort>` headings into sort buttons and labels cells for the phone layouts. */
  #enhanceLight() {
    const table = this.querySelector<HTMLTableElement>(':scope > table');
    const cells = table?.tHead?.rows[0]?.cells;
    if (!cells) return;
    const heads = [...cells];
    heads.forEach((th, index) => {
      if (!th.dataset.sort || th.querySelector(':scope > button.cm-sort')) return;
      th.dataset.type = th.dataset.sort;
      const button = document.createElement('button');
      button.type = 'button';
      button.className = 'cm-sort';
      button.append(...th.childNodes);
      const icon = document.createElement('cm-icon');
      icon.setAttribute('size', '12');
      button.append(icon);
      th.append(button);
      if (!th.hasAttribute('aria-sort')) th.setAttribute('aria-sort', 'none');
      this.#lightIcon(th);
      button.addEventListener('click', () => this.#onLightSort(table!, th, index));
    });
    // Cards and priority layouts: each cell learns its heading's label and priority.
    for (const body of [...table!.tBodies, ...(table!.tFoot ? [table!.tFoot] : [])]) {
      for (const row of body.rows) {
        [...row.cells].forEach((cell, i) => {
          const th = heads[i];
          if (!th) return;
          if (!cell.dataset.label) cell.dataset.label = (th.textContent ?? '').trim();
          if (th.dataset.priority && !cell.dataset.priority) cell.dataset.priority = th.dataset.priority;
          // A heading's type applies to its column (1.32: numeric, money and date too, so dates and numbers never wrap).
          if (['actions', 'controls', 'numeric', 'money', 'date'].includes(th.dataset.type ?? '') && !cell.dataset.type) cell.dataset.type = th.dataset.type;
        });
      }
    }
  }

  #lightIcon(th: HTMLTableCellElement) {
    th.querySelector(':scope > button.cm-sort > cm-icon')?.setAttribute('name', th.getAttribute('aria-sort') === 'descending' ? 'chevron-down' : 'chevron-up');
  }

  #onLightSort(table: HTMLTableElement, th: HTMLTableCellElement, index: number) {
    const label = (th.querySelector(':scope > button.cm-sort')?.textContent ?? '').trim();
    const key = th.dataset.key || label;
    const direction: SortDirection = th.getAttribute('aria-sort') === 'ascending' ? 'descending' : 'ascending';
    const ev = new CustomEvent('cm-sort', { detail: { key, direction }, bubbles: true, composed: true, cancelable: true });
    if (!this.dispatchEvent(ev) || this.sortMode === 'manual') return;
    const type = th.dataset.sort as DataTableColumn['type'];
    const sign = direction === 'descending' ? -1 : 1;
    for (const body of table.tBodies) {
      // A data-value is the raw value (a plain number for numeric columns); the text is formatted for `lang`.
      const value = (r: HTMLTableRowElement) => { const c = r.cells[index]; return c ? (c.dataset.value ?? c.textContent ?? '').trim() : ''; };
      const isRaw = (r: HTMLTableRowElement) => r.cells[index]?.dataset.value !== undefined;
      const cells = [...body.rows].map((r, i) => [r, value(r), i, isRaw(r)] as const);
      const decimal = type === 'numeric' || type === 'money' ? columnDecimal(cells.map(([, v, , raw]) => [v, raw] as const)) : undefined;
      const sorted = cells.sort(([, a, i, ra], [, b, j, rb]) => {
        if (a === '' || b === '') return a === b ? i - j : a === '' ? 1 : -1;
        return sign * compare(a, b, type, this.locale, ra, rb, decimal) || i - j;
      });
      body.append(...sorted.map(([r]) => r));
    }
    for (const other of table.tHead!.rows[0].cells) {
      if (!other.dataset.sort) continue;
      other.setAttribute('aria-sort', other === th ? direction : 'none');
      this.#lightIcon(other);
    }
    this.#saySort(label, direction);
  }

  /** The rows in display order: sorted when `sort` is set and `sort-mode` is `auto`. */
  get sortedRows(): DataTableRow[] {
    const rows = [...(this.rows ?? [])];
    const col = this.columns.find((c) => c.key === this.sort);
    if (!col || this.sortMode === 'manual') return rows;
    const sign = this.direction === 'descending' ? -1 : 1;
    const decimal = col.type === 'numeric' || col.type === 'money' ? columnDecimal(rows.map((r) => [r[col.key], false] as const)) : undefined;
    // Stable sort; empty values stay last in both directions.
    return rows.map((r, i) => [r, i] as const).sort(([a, i], [b, j]) => {
      const av = a[col.key], bv = b[col.key];
      const emptyA = av === null || av === undefined || av === '', emptyB = bv === null || bv === undefined || bv === '';
      if (emptyA || emptyB) return emptyA === emptyB ? i - j : emptyA ? 1 : -1;
      return sign * compare(av, bv, col.type, this.locale, false, false, decimal) || i - j;
    }).map(([r]) => r);
  }

  /** The columns shown: every column whose `visible` isn't `false` (and, with `column-picker-data-only`, every `actions` column). */
  get visibleColumns(): DataTableColumn[] {
    return (this.columns ?? []).filter((c) => c.visible !== false || this.#alwaysShown(c));
  }

  /** An `actions` column under `column-picker-data-only`: always shown, never offered in the picker. */
  #alwaysShown(c: DataTableColumn) {
    return this.columnPickerDataOnly && c.type === 'actions';
  }

  #onSort(c: DataTableColumn) {
    const direction: SortDirection = this.sort === c.key && this.direction === 'ascending' ? 'descending' : 'ascending';
    const ev = new CustomEvent('cm-sort', { detail: { key: c.key, direction }, bubbles: true, composed: true, cancelable: true });
    // In manual mode the page sorts and then sets `sort`/`direction`; the announcement waits for that.
    const ok = this.dispatchEvent(ev);
    this.#userSorted = ok;
    if (ok && this.sortMode !== 'manual') {
      this.sort = c.key;
      this.direction = direction;
    }
  }

  updated(changed: Map<string, unknown>) {
    // The column panel opens in the top layer (1.10.1, #35): the table's own scroll area can't clip it.
    if (this._picker && !this.#layer.active) this.#layer.open(this.renderRoot.querySelector<HTMLElement>('.panel'), this.renderRoot.querySelector<HTMLElement>('.pick'), { align: 'end' });
    else if (!this._picker && this.#layer.active) this.#layer.close();
    if (this.#userSorted && (changed.has('sort') || changed.has('direction')) && this.sort) {
      this.#userSorted = false;
      const col = this.columns.find((c) => c.key === this.sort);
      if (col) this.#saySort(col.label, this.direction);
    }
    if (changed.has('columns')) {
      // A column given a new width by the app takes it over from an earlier resize.
      const before = (changed.get('columns') as DataTableColumn[] | undefined) ?? [];
      const next = { ...this._widths };
      let touched = false;
      for (const c of this.columns ?? []) {
        const old = before.find((b) => b.key === c.key);
        if (c.width !== undefined && old?.width !== c.width && next[c.key] !== undefined) { delete next[c.key]; touched = true; }
      }
      if (touched) this._widths = next;
    }
    this.#observe();
    this.#measure();
  }

  /** Watches the scroll box and table for size changes (overflow, sticky heading). */
  #observe() {
    const els = [this.renderRoot.querySelector('.scroll'), this.renderRoot.querySelector('table') ?? this.querySelector(':scope > table')]
      .filter(Boolean) as Element[];
    if (els.length === this.#observed.length && els.every((e, i) => e === this.#observed[i])) return;
    this.#resize?.disconnect();
    els.forEach((e) => this.#resize?.observe(e));
    this.#observed = els;
  }

  /** Scrolling elsewhere on the page only matters to a sticky heading; the table's own scroll and size are watched directly. */
  #onAnyScroll = () => {
    if (this.#raf || !this.stickyHeader) return;
    this.#raf = requestAnimationFrame(() => { this.#raf = 0; this.#measure(); });
  };

  /**
   * Keeps the overflow state, the scroll hint and the sticky heading in step with the layout. Runs after every render,
   * on resize and on any scroll. Writes attributes and one custom property directly, so scrolling never re-renders.
   */
  #measure() {
    const scroll = this.renderRoot?.querySelector<HTMLElement>('.scroll');
    const frame = this.renderRoot?.querySelector<HTMLElement>('.frame');
    if (!scroll || !frame) return;
    const ownHeight = getComputedStyle(scroll).maxBlockSize !== 'none';
    const overflows = scroll.scrollWidth > scroll.clientWidth + 1;
    if (overflows !== this._overflows) this._overflows = overflows;
    // A sticky heading sticks to the page (or an outer box) only if this box isn't a scroll container.
    scroll.toggleAttribute('data-open', this.stickyHeader && !ownHeight && !overflows);
    const pos = Math.abs(scroll.scrollLeft);
    frame.toggleAttribute('data-more-start', overflows && pos > 1);
    frame.toggleAttribute('data-more-end', overflows && pos + scroll.clientWidth < scroll.scrollWidth - 1);
    // The faded edges cover the rows, not the caption above them.
    const caption = (this.renderRoot.querySelector('caption') ?? this.querySelector(':scope > table > caption')) as HTMLElement | null;
    const cap = caption && getComputedStyle(caption).position !== 'absolute' ? `${caption.offsetHeight}px` : '';
    if (scroll.parentElement!.style.getPropertyValue('--_cap') !== cap) scroll.parentElement!.style.setProperty('--_cap', cap);
    // Sticky heading in a table that also scrolls sideways: the box is a scroll container, so position: sticky can't
    // reach the page. Move the heading down by hand instead, as far as the top of whatever is scrolling.
    let shift = 0;
    const table = (this.renderRoot.querySelector('table') ?? this.querySelector(':scope > table')) as HTMLTableElement | null;
    const head = table?.tHead;
    if (this.stickyHeader && !ownHeight && overflows && table && head) {
      const current = this.#shift > 0 ? this.#shift : 0;
      // Measured on a heading cell, not the thead: the cells are the sticky ones, and a sticky-top offset already moves
      // them down inside the sideways-scrolling box (the thead's box doesn't move, so it read that offset twice).
      const cell = head.rows[0]?.cells[0];
      const headTop = (cell ?? head).getBoundingClientRect().top - current;
      const tableBottom = table.getBoundingClientRect().bottom - current;
      let top = 0;
      for (let a = up(this); a && a !== document.documentElement && a !== document.body; a = up(a)) {
        // Like position: sticky, under the scrolling box's top border and padding.
        const cs = getComputedStyle(a);
        if (/(auto|scroll|overlay|hidden|clip)/.test(cs.overflowY)) top = Math.max(top, a.getBoundingClientRect().top + a.clientTop + (parseFloat(cs.paddingTop) || 0));
      }
      // The offset as the browser resolved it: a sticky heading cell's computed top is its used length in px, so a
      // calc() or var() offset (calc(-1 * var(--cm-space-16))) counts too. Reading the custom property itself gave
      // the unresolved text, which parseFloat turned into 0 or a wrong number.
      top += (cell && parseFloat(getComputedStyle(cell).top)) || 0;
      shift = Math.max(0, Math.min(top - headTop, tableBottom - headTop - head.getBoundingClientRect().height));
    }
    // Resize handles say their column's width (set or measured), as a separator's value.
    for (const handle of this.renderRoot.querySelectorAll<HTMLElement>('.rz')) {
      const now = String(Math.round(handle.closest('th')!.getBoundingClientRect().width));
      if (handle.getAttribute('aria-valuenow') !== now) handle.setAttribute('aria-valuenow', now);
    }
    if (shift !== this.#shift) {
      this.#shift = shift;
      if (shift) scroll.style.setProperty('--_shift', `${shift}px`);
      else scroll.style.removeProperty('--_shift');
    }
  }

  #text(v: unknown) {
    if (v === null || v === undefined) return '';
    if (v instanceof Date) return formatDate(v, {}, this.locale);
    return String(v);
  }

  #width(c: DataTableColumn): number | undefined {
    return this._widths[c.key] ?? c.width;
  }

  #cls(c: DataTableColumn, primary?: DataTableColumn) {
    return [
      isEnd(c) && 'end', isNum(c) && 'num', (isNum(c) || c.type === 'date') && 'nw', c.type === 'actions' && 'act',
      c.priority === 'low' && c !== primary && 'low', this.#width(c) !== undefined && 'w',
    ].filter(Boolean).join(' ');
  }

  #style(c: DataTableColumn) {
    const w = this.#width(c);
    return w === undefined ? nothing : `--_w: ${w}px`;
  }

  /** Shows the full value of a cut-off cell on hover. Screen readers always read the whole text. */
  #onOver(e: Event) {
    const clamped = (e.composedPath()[0] as Element)?.closest?.('[data-lines]') as HTMLElement | null;
    if (clamped && this.contains(clamped)) {
      if (clamped.scrollWidth > clamped.clientWidth + 1 || clamped.scrollHeight > clamped.clientHeight + 1) clamped.title = clamped.textContent?.trim() ?? '';
      else clamped.removeAttribute('title');
      return;
    }
    const cell = (e.composedPath()[0] as Element)?.closest?.('.t') as HTMLElement | null;
    if (!cell) return;
    if (cell.scrollWidth > cell.clientWidth + 1 || cell.scrollHeight > cell.clientHeight + 1) cell.title = cell.textContent ?? '';
    else cell.removeAttribute('title');
  }

  /** Marks the row that has focus (for its actions), and shows a cut-off value's full text. */
  #onFocus(e: FocusEvent) {
    if (e.type === 'focusin') this.#onOver(e);
    const row = (e.composedPath() as Element[]).find((n) => n instanceof HTMLTableRowElement) as HTMLTableRowElement | undefined;
    if (!row) return;
    const into = e.type === 'focusin' || (e.relatedTarget instanceof Node && row.contains(e.relatedTarget));
    row.toggleAttribute('data-focus', into);
  }

  #primary(cols: DataTableColumn[]) {
    return cols.find((c) => c.primary) ?? cols.find((c) => c.type !== 'actions') ?? cols[0];
  }

  #rowName(r: DataTableRow, primary?: DataTableColumn) {
    return primary ? this.#text(r[primary.key]) : '';
  }

  #actionsOf(c: DataTableColumn, r: DataTableRow): DataTableAction[] {
    const own = r[c.key];
    return Array.isArray(own) ? (own as DataTableAction[]) : c.actions ?? [];
  }

  #onAction(a: DataTableAction, r: DataTableRow) {
    const index = (this.rows ?? []).indexOf(r);
    this.dispatchEvent(new CustomEvent('cm-row-action', { detail: { action: a.value ?? a.label, row: r, index }, bubbles: true, composed: true }));
  }

  #actions(c: DataTableColumn, r: DataTableRow, name: string) {
    return html`<span class="acts">${this.#actionsOf(c, r).map((a) => html`<cm-button size="slim" icon=${a.icon ?? nothing}
      ?icon-only=${!!a.iconOnly} label=${a.iconOnly ? this.t('rowAction', { action: a.label, name }) : nothing} tone=${a.tone ?? nothing}
      @click=${() => this.#onAction(a, r)}>${a.label}${a.iconOnly || !name ? nothing : html`<span class="sr">, ${name}</span>`}</cm-button>`)}</span>`;
  }

  #content(c: DataTableColumn, r: DataTableRow, name: string) {
    if (c.type === 'actions') return this.#actions(c, r, name);
    const text = this.#text(r[c.key]);
    if (!isText(c)) return text;
    const lines = Math.trunc(Number(c.lines)) || 0;
    return lines > 1 ? html`<span class="t lines" style="--_lines: ${lines}">${text}</span>` : html`<span class="t">${text}</span>`;
  }

  // Column resizing ----------------------------------------------------------------------------------------------

  #setWidth(c: DataTableColumn, width: number, done: boolean) {
    const w = Math.max(MIN_WIDTH, Math.round(width));
    this._widths = { ...this._widths, [c.key]: w };
    if (!done) return;
    this.#say(this.t('resized', { column: c.label, width: w }));
    this.dispatchEvent(new CustomEvent('cm-column-resize', { detail: { key: c.key, width: w }, bubbles: true, composed: true }));
  }

  #currentWidth(c: DataTableColumn, handle: Element) {
    return this.#width(c) ?? Math.round(handle.closest('th')!.getBoundingClientRect().width);
  }

  #onResizeKey(e: KeyboardEvent, c: DataTableColumn) {
    const key = logicalKey(e, this);
    if (key !== 'ArrowLeft' && key !== 'ArrowRight') return;
    e.preventDefault();
    this.#setWidth(c, this.#currentWidth(c, e.currentTarget as Element) + (key === 'ArrowRight' ? STEP : -STEP), true);
  }

  #onResizeDown(e: PointerEvent, c: DataTableColumn) {
    if (e.button !== 0) return;
    e.preventDefault();
    const handle = e.currentTarget as HTMLElement;
    const start = handle.closest('th')!.getBoundingClientRect().width;
    const x0 = e.clientX;
    const rtl = getComputedStyle(this).direction === 'rtl';
    try { handle.setPointerCapture(e.pointerId); } catch { /* synthetic events have no active pointer */ }
    handle.setAttribute('data-dragging', '');
    let last = start;
    // A click without a drag changes nothing: no fixed width and no cm-column-resize.
    let moved = false;
    const move = (ev: PointerEvent) => {
      if (!moved && ev.clientX === x0) return;
      moved = true;
      last = start + (ev.clientX - x0) * (rtl ? -1 : 1);
      this.#setWidth(c, last, false);
    };
    const end = () => {
      handle.removeEventListener('pointermove', move);
      handle.removeEventListener('pointerup', end);
      handle.removeEventListener('pointercancel', end);
      handle.removeAttribute('data-dragging');
      if (moved) this.#setWidth(c, last, true);
    };
    handle.addEventListener('pointermove', move);
    handle.addEventListener('pointerup', end);
    handle.addEventListener('pointercancel', end);
  }

  // Column picker ------------------------------------------------------------------------------------------------

  #layer = new TopLayer();

  #togglePicker(open = !this._picker) {
    this._picker = open;
    if (open) document.addEventListener('pointerdown', this.#onOutside, { capture: true });
    else document.removeEventListener('pointerdown', this.#onOutside, { capture: true });
  }

  #onOutside = (e: Event) => {
    const tools = this.renderRoot.querySelector('.tools');
    if (tools && !e.composedPath().includes(tools)) this.#togglePicker(false);
  };

  #onPickerKey(e: KeyboardEvent) {
    if (e.key !== 'Escape' || !this._picker) return;
    e.stopPropagation();
    this.#togglePicker(false);
    this.renderRoot.querySelector<HTMLButtonElement>('.pick')?.focus();
  }

  #setVisible(key: string, visible: boolean) {
    const columns = this.columns.map((c) => (c.key === key ? { ...c, visible } : c));
    this.columns = columns;
    this.dispatchEvent(new CustomEvent('cm-columns-change', { detail: { key, visible, columns }, bubbles: true, composed: true }));
  }

  #renderPicker() {
    const all = (this.columns ?? []).filter((c) => !this.#alwaysShown(c));
    const primary = this.#primary(this.visibleColumns);
    return html`<div class="tools" part="tools" @keydown=${this.#onPickerKey}>
      <button type="button" class="pick" part="column-picker" aria-expanded=${this._picker ? 'true' : 'false'} aria-controls="${this.#id}-cols"
        @click=${() => this.#togglePicker()}>${this.t('columns')}<cm-icon name="chevron-down" size="16" aria-hidden="true"></cm-icon></button>
      <fieldset class="panel" id="${this.#id}-cols" part="column-panel" ?hidden=${!this._picker}>
        <legend class="sr">${this.t('showColumns')}</legend>
        ${all.map((c) => html`<label class="opt"><input type="checkbox" .checked=${c.visible !== false} ?disabled=${c === primary}
          @change=${(e: Event) => this.#setVisible(c.key, (e.target as HTMLInputElement).checked)} />${c.label}</label>`)}
      </fieldset>
    </div>`;
  }

  // Rendering ------------------------------------------------------------------------------------------------------

  #renderHead(c: DataTableColumn, primary?: DataTableColumn) {
    const on = this.sort === c.key;
    const state = on ? this.direction : 'none';
    const hideLabel = c.hidden || c.type === 'actions';
    const label = hideLabel ? html`<span class="sr">${c.label}</span>` : html`<span class="t">${c.label}</span>`;
    return html`<th scope="col" class=${this.#cls(c, primary)} style=${this.#style(c)} aria-sort=${c.sortable ? state : nothing}><div class="h">${c.sortable
      ? html`<button type="button" class="sort ${on ? 'on' : ''}" @click=${() => this.#onSort(c)}>${label}<cm-icon
          name=${on && this.direction === 'descending' ? 'chevron-down' : 'chevron-up'} size="12"></cm-icon></button>`
      : label}${this.resizable && c.type !== 'actions'
      ? html`<span class="rz" part="resize-handle" role="separator" aria-orientation="vertical" tabindex="0" aria-label=${this.t('resize', { column: c.label })}
          aria-valuemin=${MIN_WIDTH} aria-valuemax="1600"
          @keydown=${(e: KeyboardEvent) => this.#onResizeKey(e, c)} @pointerdown=${(e: PointerEvent) => this.#onResizeDown(e, c)}></span>`
      : nothing}</div></th>`;
  }

  #renderRow(r: DataTableRow, cols: DataTableColumn[], primary: DataTableColumn | undefined, low: DataTableColumn[], index: number) {
    const name = this.#rowName(r, primary);
    const open = this._expanded.has(r);
    const moreId = `${this.#id}-more-${index}`;
    const row = html`<tr part="row">${cols.map((c) => c === primary
      ? html`<th scope="row" class=${this.#cls(c, primary)} style=${this.#style(c)} part="cell">${this.#content(c, r, name)}${low.length
          ? html`<button type="button" class="more-btn" aria-expanded=${open ? 'true' : 'false'} aria-controls=${moreId}
              @click=${() => this.#toggleRow(r)}>${this.t(open ? 'viewLess' : 'viewAll')}</button>` : nothing}</th>`
      : html`<td class=${this.#cls(c, primary)} style=${this.#style(c)} part="cell">${this.#content(c, r, name)}</td>`)}</tr>`;
    // One template whether or not the details are open, so the toggle button (and its focus) survives.
    return html`${row}${low.length && open ? html`<tr class="more" id=${moreId} part="row-details"><td colspan=${cols.length - low.length}>
      <dl class="pairs">${low.map((c) => html`<dt>${c.label}</dt><dd class=${isNum(c) ? 'num' : ''}>${this.#text(r[c.key])}</dd>`)}</dl></td></tr>` : nothing}`;
  }

  #toggleRow(r: DataTableRow) {
    const next = new Set(this._expanded);
    if (next.has(r)) next.delete(r); else next.add(r);
    this._expanded = next;
  }

  #renderCards(rows: DataTableRow[], cols: DataTableColumn[], primary?: DataTableColumn) {
    const fields = cols.filter((c) => c !== primary && c.type !== 'actions');
    const actionCols = cols.filter((c) => c.type === 'actions');
    const card = (r: DataTableRow, total = false) => {
      const name = this.#rowName(r, primary);
      return html`<li class="card ${total ? 'total' : ''}" part="card">
        <p class="card-title">${name}</p>
        ${fields.length ? html`<dl class="pairs">${fields.map((c) => html`<dt>${c.label}</dt><dd class=${isNum(c) ? 'num' : ''}>${this.#text(r[c.key])}</dd>`)}</dl>` : nothing}
        ${!total && actionCols.length ? html`<div class="card-actions">${actionCols.map((c) => this.#actions(c, r, name))}</div>` : nothing}
      </li>`;
    };
    return html`${this.caption ? html`<p class="cards-caption" aria-hidden="true">${this.caption}</p>` : nothing}
      <ul class="cards" part="cards" aria-label=${this.caption || nothing}>${rows.map((r) => card(r))}${this.totals ? card(this.totals, true) : nothing}</ul>`;
  }

  render() {
    const status = html`<span class="sr" role="status">${this._announce}</span>`;
    const hint = html`<p class="hint" part="scroll-hint" aria-hidden="true">${this.t('scrollHint')}<cm-icon name="chevron-right" size="16"></cm-icon></p>`;
    const fades = html`<span class="fade s" aria-hidden="true"></span><span class="fade e" aria-hidden="true"></span>`;
    const region = this.stickyHeader || this.stickyFirstColumn || this._overflows;
    if (this._light) {
      return html`<div class="frame" part="frame"><div class="wrap"><div class="scroll" part="scroll" tabindex=${this._overflows ? '0' : nothing}
        role=${this._overflows ? 'region' : nothing} aria-label=${this._overflows ? this.querySelector('caption')?.textContent?.trim() || nothing : nothing}
        @scroll=${() => this.#measure()}><slot></slot></div>${fades}</div>${hint}</div>${status}`;
    }
    const cols = this.visibleColumns;
    const primary = this.#primary(cols);
    const low = this.mobile === 'priority' ? cols.filter((c) => c.priority === 'low' && c !== primary) : [];
    const rows = this.sortedRows;
    const n = Math.max(1, cols.length);
    const showEmpty = !this.loading && rows.length === 0;
    const cards = this.mobile === 'cards' && !this.loading && rows.length > 0;
    return html`
      <div class="frame" part="frame" ?data-cards=${cards}>
        ${this.columnPicker ? this.#renderPicker() : nothing}
        <div class="wrap">
          <div class="scroll" part="scroll" tabindex=${region ? '0' : nothing}
            role=${region ? 'region' : nothing}
            aria-label=${region && this.caption ? this.caption : nothing} @scroll=${() => this.#measure()}>
            <table part="table" aria-busy=${this.loading ? 'true' : 'false'} @pointerover=${this.#onOver} @focusin=${this.#onFocus}
              @focusout=${this.#onFocus}>
              ${this.caption ? html`<caption part="caption">${this.caption}</caption>` : nothing}
              <thead><tr>${cols.map((c) => this.#renderHead(c, primary))}</tr></thead>
              <tbody>
                ${this.loading
                  ? Array.from({ length: Math.max(1, this.loadingRows) }, () => html`<tr>${cols.map((c) =>
                      html`<td class=${this.#cls(c, primary)} style=${this.#style(c)}><cm-skeleton></cm-skeleton></td>`)}</tr>`)
                  : rows.map((r, i) => this.#renderRow(r, cols, primary, low, i))}
                ${showEmpty ? html`<tr class="empty"><td colspan=${n}><slot name="empty">${this.t('empty')}</slot></td></tr>` : nothing}
              </tbody>
              ${this.totals && !this.loading && !showEmpty
                ? html`<tfoot><tr part="totals">${cols.map((c) => html`<td class=${this.#cls(c, primary)} style=${this.#style(c)}>${c.type === 'actions' ? nothing : this.#text(this.totals![c.key])}</td>`)}</tr></tfoot>`
                : nothing}
            </table>
          </div>
          ${fades}
        </div>
        ${hint}
        ${cards ? this.#renderCards(rows, cols, primary) : nothing}
      </div>${status}
    `;
  }
}
define('cm-data-table', CmDataTable);

declare global { interface HTMLElementTagNameMap { 'cm-data-table': CmDataTable } }
