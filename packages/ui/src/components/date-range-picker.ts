import { LitElement, html, css, nothing, type PropertyValues } from 'lit';
import { live } from 'lit/directives/live.js';
import { base, define, nextId, logicalKey } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import { FieldValidity } from '../validation.js';
import { TopLayer, topLayerStyles } from '../top-layer.js';
import { scrollFadeStyles, ScrollFade } from '../popover.js';
import {
  fromISO, toISO, addDays, addMonths, startOfMonth, endOfMonth, clamp, gridKey, renderGrid, calendarStyles, dateFormat,
  parseDate, resolveLocale, localeFirstDay, listConverter, asList, trapTab, dateFieldStyles, datePattern, type DateFormat,
} from '../calendar.js';
import './icon.js';

const strings = defineStrings('dateRangePicker', {
  /** Calendar button while the range is not set. */
  choose: 'Choose dates',
  chooseFor: 'Choose dates for {label}',
  /** Calendar button once set. `{start}` and `{end}` are full dates. */
  change: 'Change dates, {start} to {end}',
  changeFor: 'Change dates for {label}, {start} to {end}',
  /** Accessible name of the calendar popup. */
  dialog: 'Choose dates',
  previousMonth: 'Previous month',
  nextMonth: 'Next month',
  /** Accessible names of the two inputs. */
  start: 'Start date',
  end: 'End date',
  /** Accessible name of the list of preset ranges. */
  presets: 'Preset ranges',
  /** Line under the calendar while picking. */
  chooseStart: 'Choose the start date.',
  chooseEnd: 'Start date {date}. Choose the end date.',
  /** Added to the start and end days' accessible names. */
  startNote: 'start date',
  endNote: 'end date',
  patternDay: 'dd',
  patternMonth: 'mm',
  patternYear: 'yyyy',
  badStart: 'Enter a start date like {pattern}.',
  badEnd: 'Enter an end date like {pattern}.',
  required: 'Enter or choose a start and end date.',
  endBeforeStart: 'The end date is before the start date.',
  rangeUnderflow: 'Choose {date} or later.',
  rangeOverflow: 'Choose {date} or earlier.',
  unavailable: 'A chosen date isn\'t available. Choose another date.',
  /** Preset labels. */
  today: 'Today',
  yesterday: 'Yesterday',
  last7Days: 'Last 7 days',
  last30Days: 'Last 30 days',
  last90Days: 'Last 90 days',
  thisMonth: 'This month',
  lastMonth: 'Last month',
  thisWeek: 'This week',
  lastWeek: 'Last week',
  last28Days: 'Last 28 days',
  last12Months: 'Last 12 months',
  thisYear: 'This year',
  lastYear: 'Last year',
  quarterToDate: 'Quarter to date',
  lastQuarter: 'Last quarter',
  /** `variant="report"`: the length of the range in the footer. */
  dayCount: { one: '{count} day', other: '{count} days' },
  /** The preset that lets people pick their own dates in the calendar. */
  custom: 'Custom',
  /** With `confirm`: the footer buttons, and the footer line while the range is not complete. */
  apply: 'Apply',
  cancel: 'Cancel',
  noRange: 'No dates chosen',
});
declare module '../localize.js' { interface CmStrings { dateRangePicker: typeof strings } }

/**
 * Built-in preset ranges. Each ends today except `yesterday`, `last-week`, `last-month` and `last-year`, which are the
 * whole previous day, week, month or year. Weeks start on the picker's first day of the week. `custom` is not a range:
 * it is the "Custom" button that leaves the dates to the calendar (since 1.16).
 */
export type DateRangePresetKey = 'today' | 'yesterday' | 'this-week' | 'last-week' | 'last-7-days' | 'last-28-days' | 'last-30-days' | 'last-90-days'
  | 'last-12-months' | 'this-month' | 'last-month' | 'quarter-to-date' | 'last-quarter' | 'this-year' | 'last-year' | 'custom';
/** A custom preset: a label and ISO start and end dates. */
export interface DateRangePreset { label: string; start: string; end: string }

const weekStart = (t: Date, firstDay: number) => addDays(t, -((t.getDay() - firstDay + 7) % 7));
const PRESETS: Record<Exclude<DateRangePresetKey, 'custom'>, [string, (t: Date, firstDay: number) => [Date, Date]]> = {
  'today': ['Today', (t) => [t, t]],
  'yesterday': ['Yesterday', (t) => [addDays(t, -1), addDays(t, -1)]],
  'this-week': ['This week', (t, f) => [weekStart(t, f), t]],
  'last-week': ['Last week', (t, f) => [addDays(weekStart(t, f), -7), addDays(weekStart(t, f), -1)]],
  'last-7-days': ['Last 7 days', (t) => [addDays(t, -6), t]],
  'last-28-days': ['Last 28 days', (t) => [addDays(t, -27), t]],
  'last-30-days': ['Last 30 days', (t) => [addDays(t, -29), t]],
  'last-90-days': ['Last 90 days', (t) => [addDays(t, -89), t]],
  'last-12-months': ['Last 12 months', (t) => [addDays(addMonths(t, -12), 1), t]],
  'this-month': ['This month', (t) => [startOfMonth(t), t]],
  'last-month': ['Last month', (t) => [startOfMonth(addMonths(t, -1)), endOfMonth(addMonths(t, -1))]],
  'quarter-to-date': ['Quarter to date', (t) => [new Date(t.getFullYear(), t.getMonth() - (t.getMonth() % 3), 1), t]],
  'last-quarter': ['Last quarter', (t) => { const q = new Date(t.getFullYear(), t.getMonth() - (t.getMonth() % 3) - 3, 1); return [q, endOfMonth(addMonths(q, 2))]; }],
  'this-year': ['This year', (t) => [new Date(t.getFullYear(), 0, 1), t]],
  'last-year': ['Last year', (t) => [new Date(t.getFullYear() - 1, 0, 1), new Date(t.getFullYear() - 1, 11, 31)]],
};

const presetKey = (k: string) => k.replace(/-([a-z0-9])/g, (_, c: string) => c.toUpperCase());

/**
 * Resolves a preset key or object to a label and ISO dates (relative to today). Unknown keys and `custom` return null.
 * `label` translates a key's label (it gets the key in camelCase, e.g. `last7Days`); English otherwise.
 * `firstDayOfWeek` (0 Sunday … 6 Saturday, default 0) sets where `this-week` and `last-week` start.
 */
export function resolvePreset(p: DateRangePresetKey | DateRangePreset, today = new Date(), label?: (key: string) => string, firstDayOfWeek = 0): DateRangePreset | null {
  if (typeof p === 'object' && p) return p;
  const def = PRESETS[p as Exclude<DateRangePresetKey, 'custom'>];
  if (!def || !Object.prototype.hasOwnProperty.call(PRESETS, p as string)) return null;
  const t = new Date(today.getFullYear(), today.getMonth(), today.getDate());
  const [s, e] = def[1](t, firstDayOfWeek);
  return { label: label?.(presetKey(p as string)) || def[0], start: toISO(s), end: toISO(e) };
}

/** Presets of `variant="report"` when `presets` is empty. */
const REPORT_PRESETS: DateRangePresetKey[] = ['custom', 'today', 'yesterday', 'this-week', 'last-7-days', 'last-week', 'last-28-days',
  'last-30-days', 'this-month', 'last-month', 'last-90-days', 'quarter-to-date', 'this-year'];

/** A preset as the picker lists it: its key (empty for an object preset) and its resolved range. */
interface ListedPreset extends DateRangePreset { key: string }

/**
 * Date range field for report and order filters: type a start and end date or pick them in a calendar, or choose
 * a preset range such as "Last 7 days". The calendar is the same APG date picker grid as `cm-date-picker`: the first
 * date picked is the start, the second the end. Participates in native forms: submits `<name>-start` and
 * `<name>-end` (or `start-name` / `end-name`) as ISO `yyyy-mm-dd`.
 *
 * For reports (since 1.16), like an analytics date picker: add `custom` to `presets`, `months="2"` to show two months
 * side by side, and `confirm` so presets and dates are only a draft until Apply.
 * @element cm-date-range-picker
 * @fires change - When the range changes: both dates picked, a preset chosen, or a typed date committed.
 * @fires input - Same moment as `change`.
 * @csspart box - The bordered box around the two inputs and the calendar button.
 * @csspart calendar - The month grid.
 * @csspart presets - The list of preset ranges.
 * @csspart footer - With `confirm`: the line with the draft range and the Cancel and Apply buttons.
 */
export class CmDateRangePicker extends CmLocalizedElement {
  static formAssociated = true;
  static shadowRootOptions = { ...LitElement.shadowRootOptions, delegatesFocus: true };
  static properties = {
    label: {},
    helpText: { attribute: 'help-text' },
    error: { reflect: true },
    name: { reflect: true },
    startName: { attribute: 'start-name' },
    endName: { attribute: 'end-name' },
    start: {},
    end: {},
    min: {},
    max: {},
    locale: { noAccessor: true },
    firstDayOfWeek: { type: Number, attribute: 'first-day-of-week' },
    disabledDates: { attribute: 'disabled-dates', converter: listConverter },
    isDateDisabled: { attribute: false },
    presets: { converter: listConverter },
    preset: { reflect: true },
    months: { type: Number, reflect: true },
    confirm: { type: Boolean, reflect: true },
    variant: { reflect: true },
    _dStartText: { state: true },
    _dEndText: { state: true },
    startLabel: { attribute: 'start-label', string: 'start' },
    endLabel: { attribute: 'end-label', string: 'end' },
    required: { type: Boolean, reflect: true },
    disabled: { type: Boolean, reflect: true },
    open: { type: Boolean, reflect: true },
    size: { reflect: true },
    _startText: { state: true },
    _endText: { state: true },
    _focus: { state: true },
    _draftStart: { state: true },
    _draftEnd: { state: true },
    _hover: { state: true },
    _view: { state: true },
    _draftPreset: { state: true },
  };

  /** Visible label above the box, e.g. "Order date". Required for accessibility unless the element has an aria-label. */
  label = '';
  /** One sentence under the box in text-tertiary. */
  helpText = '';
  /** Error message; turns the border critical and sets aria-invalid. */
  error = '';
  /** Form field name. The range is submitted as `<name>-start` and `<name>-end` unless `start-name` / `end-name` are set. */
  name = '';
  /** Form entry name for the start date (instead of `<name>-start`). `name` must still be set for the form to include the field. */
  startName = '';
  /** Form entry name for the end date (instead of `<name>-end`). */
  endName = '';
  /** Start of the range, ISO `yyyy-mm-dd`; empty when not set. */
  start = '';
  /** End of the range, ISO `yyyy-mm-dd`; empty when not set. */
  end = '';
  /** Earliest date that can be chosen, ISO `yyyy-mm-dd`. */
  min = '';
  /** Latest date that can be chosen, ISO `yyyy-mm-dd`. For reports, usually today. */
  max = '';
  #localeProp = '';
  /**
   * BCP 47 language for month and weekday names and the typed date order. Empty: the same language as every other
   * component (`configure({ locale })`, else the nearest `lang` attribute, else the browser's).
   */
  get locale(): string { return this.#localeProp; }
  set locale(v: string) { const old = this.#localeProp; this.#localeProp = v ?? ''; this.requestUpdate('locale', old); }
  /** First column of the calendar: 0 = Sunday, 1 = Monday … 6 = Saturday. Defaults to the locale's custom where known, else Sunday. */
  firstDayOfWeek?: number;
  /** Dates that can't be chosen, as ISO strings. In HTML, a comma- or space-separated list. */
  disabledDates: string[] = [];
  /** Function that returns true for dates that can't be chosen. Property only. */
  isDateDisabled?: (date: string) => boolean;
  /**
   * Preset ranges shown beside the calendar: keys (`today`, `yesterday`, `last-7-days`, `last-30-days`, `last-90-days`,
   * `this-month`, `last-month`) or `{ label, start, end }` objects. In HTML, a space-separated list of keys. An object with
   * both dates empty (`{ label: 'All time', start: '', end: '' }`) clears the range; one with a missing, invalid or
   * reversed date is not listed.
   */
  presets: Array<DateRangePresetKey | DateRangePreset> = [];
  /**
   * Key of the preset the range came from (`last-7-days`), or empty for dates picked or typed. Set it to a key to
   * choose that range relative to today, e.g. a report that opens on "Last 28 days"; the picker keeps it up to date
   * when people change the range. The key need not be in `presets`.
   */
  preset = '';
  /** Months shown side by side in the calendar: 1 (default) or 2. Phones (640px or narrower) always show one. */
  months = 1;
  /**
   * Presets and dates picked in the calendar are a draft until Apply; Cancel, Escape or a click outside drop it.
   * Without it, choosing a preset or the end date changes the range at once.
   */
  confirm = false;
  /**
   * `report` (since 1.18): the layout for report and dashboard pages. The field is one button that shows the preset
   * and the range ("Last 28 days · 23 Oct – 19 Nov 2026"); the popup has the presets on the left ("Custom" first, each
   * with its dates), start and end date boxes, months to scroll through, and Cancel and Apply. It always works as with
   * `confirm`. Without `presets` it lists custom, today, yesterday, this week, last 7 days, last week, last 28 days,
   * last 30 days, this month, last month, last 90 days, quarter to date and this year.
   */
  variant: '' | 'report' = '';
  /** Accessible name of the start input. Default: the built-in string `start` ("Start date"). */
  startLabel!: string;
  /** Accessible name of the end input. Default: the built-in string `end` ("End date"). */
  endLabel!: string;
  /** The form will not submit until both dates are set. */
  required = false;
  /** Blocks interaction. A disabled `<fieldset>` also disables it without changing this property, as on native inputs; style it with `:disabled`. */
  disabled = false;
  /** Whether the calendar is showing. */
  open = false;
  /** `small`: a 32px box with a 13px label (filter rows and panels). Default: a 40px box (since 1.6; was 36px). On touch screens both are 44px. */
  size: 'default' | 'medium' | 'small' = 'default';

  _startText = '';
  _endText = '';
  _focus: Date = new Date();
  _draftStart = '';
  _draftEnd = '';
  _hover: Date | null = null;
  /** First month shown. */
  _view: Date = startOfMonth(new Date());
  /** With `confirm`: the preset key of the draft range. */
  _draftPreset = '';
  /** `variant="report"`: the text in the popup's start and end boxes (the draft, or what is being typed). */
  _dStartText = '';
  _dEndText = '';

  #internals = this.attachInternals();
  #v = new FieldValidity(this, this.#internals);
  #id = nextId('cm-drp');
  #default: [string, string, string] | null = null;
  /** The preset key was set by the picker itself (not by the app), so it must not move the range. */
  #ownPreset = false;
  /** "Custom" was pressed in the open calendar. */
  #custom = false;
  #keepText = false;
  #focusGrid = false;
  /** `variant="report"`: scroll the months so the draft's first month is at the top after the next render. */
  #scrollMonths = false;
  get #report() { return this.variant === 'report'; }
  get #confirming() { return this.confirm || this.#report; }

  static styles = [
    base, topLayerStyles, dateFieldStyles, calendarStyles, scrollFadeStyles,
    css`
      :host([data-cm-invalid]) .box { border-color: var(--cm-border-critical); }
      .sep { flex: none; color: var(--cm-text-tertiary); }
      input { flex: 0 1 6.6em; }
      :host([size='small']) input { flex-basis: 6.6em; }
      /* Each box is as wide as its text (or its placeholder), so the dash sits the same 4px from both dates (1.26; the
         start box kept the placeholder's width, leaving ~27px before the dash). --_chars is the text's length, set in
         render; ch is a digit's width (tabular numerals). Browsers with field-sizing size the box exactly. */
      .box input { flex: 0 1 auto; inline-size: calc(var(--_chars, 10) * 1ch + 2px); font-variant-numeric: tabular-nums; }
      @supports (field-sizing: content) { .box input { field-sizing: content; inline-size: auto; min-inline-size: 1ch; } }
      .trigger { margin-inline-start: auto; }
      .body { display: flex; gap: var(--cm-space-12); }
      .presets { display: flex; flex-direction: column; gap: 2px; min-width: 140px; margin: 0; padding: 0; padding-inline-end: var(--cm-space-12); list-style: none; border-inline-end: var(--cm-border-1) solid var(--cm-border-subtle); }
      .preset {
        width: 100%; min-height: var(--cm-control-height-sm, 32px); padding: var(--cm-space-4) var(--cm-space-8); border: 0; border-radius: var(--cm-radius-xs);
        background: none; font: inherit; font-size: 14px; text-align: start; color: var(--cm-text-default); cursor: pointer;
      }
      @media (hover: hover) { .preset:hover { background: var(--cm-bg-hover); } }
      .preset[aria-pressed='true'] { background: var(--cm-action-primary); color: var(--cm-action-primary-text); }
      .cals { display: flex; gap: var(--cm-space-24); }
      .foot {
        display: flex; flex-wrap: wrap; align-items: center; justify-content: flex-end; gap: var(--cm-space-8);
        margin-block-start: var(--cm-space-12); padding-block-start: var(--cm-space-12); border-block-start: var(--cm-border-1) solid var(--cm-border-subtle);
      }
      .draft { margin-inline-end: auto; font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14); font-variant-numeric: tabular-nums; }
      .act {
        min-height: var(--cm-control-height-md, 36px); padding: 0 var(--cm-space-16); border: var(--cm-border-1) solid var(--cm-border-input);
        border-radius: var(--cm-radius-sm); background: var(--cm-bg-surface); color: var(--cm-text-default);
        font: inherit; font-size: var(--cm-font-size-14); font-weight: 500; cursor: pointer;
      }
      @media (hover: hover) { .act:hover { background: var(--cm-bg-hover); } }
      .act.primary { background: var(--cm-action-primary); border-color: var(--cm-action-primary); color: var(--cm-action-primary-text); }
      @media (hover: hover) { .act.primary:hover { background: var(--cm-action-primary-hover); border-color: var(--cm-action-primary-hover); } }
      .act:disabled { opacity: 0.5; cursor: not-allowed; }
      .act:focus-visible { outline: 2px solid var(--cm-border-strong); outline-offset: 2px; }
      @media (pointer: coarse) { .act { min-height: var(--cm-control-height-touch, 44px); } }
      /* variant="report" (1.18) */
      .summary {
        display: flex; align-items: center; gap: var(--cm-space-8); width: 100%; height: var(--_cm-field-h); margin: 0;
        padding-block: 0; padding-inline: var(--_cm-field-pad) var(--cm-space-8); border: var(--cm-border-1) solid var(--cm-border-input);
        border-radius: var(--cm-radius-sm); background: var(--cm-bg-surface); color: var(--cm-text-default);
        font: inherit; font-size: var(--_cm-field-font); text-align: start; cursor: pointer;
      }
      @media (hover: hover) { .summary:hover { border-color: var(--cm-border-strong); background: var(--cm-bg-surface); } }
      .summary:focus-visible { outline: 2px solid var(--cm-border-strong); outline-offset: 0; }
      :host([data-cm-invalid]) .summary, :host([error]:not([error=''])) .summary { border-color: var(--cm-border-critical); }
      :host(:disabled) .summary { background: var(--cm-bg-input-filled); border-color: var(--cm-border-subtle); color: var(--cm-text-secondary); cursor: not-allowed; }
      .chip {
        flex: none; padding: 2px var(--cm-space-8); border-radius: var(--cm-radius-xs); background: var(--cm-bg-tag);
        font-size: var(--cm-font-size-12); line-height: var(--cm-line-height-12, 16px); font-weight: 500; white-space: nowrap;
      }
      .range { flex: 1; min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; font-variant-numeric: tabular-nums; }
      .range.empty { color: var(--cm-text-tertiary); }
      .summary cm-icon { flex: none; color: var(--cm-icon-selected); }
      .pop.r-pop { padding: 0; }
      /* The popup may be given a max-height (little room above and below the field): the months list shrinks first and the footer stays inside. */
      .pop.r-pop:not([hidden]) { display: flex; flex-direction: column; }
      .r-body { display: flex; flex: 1 1 auto; min-height: 0; }
      .r-foot { flex: none; }
      .r-presets {
        width: 208px; max-height: 456px; min-height: 0; overflow-y: auto; padding: var(--cm-space-8); gap: 0; flex: none;
        border-inline-end: var(--cm-border-1) solid var(--cm-border-subtle);
      }
      .r-presets .preset { position: relative; display: flex; flex-direction: column; align-items: flex-start; gap: 0; padding: var(--cm-space-8) var(--cm-space-12); }
      .r-presets li.custom { padding-block-end: var(--cm-space-8); margin-block-end: var(--cm-space-8); border-block-end: var(--cm-border-1) solid var(--cm-border-subtle); }
      .p-span { font-size: var(--cm-font-size-12); line-height: var(--cm-line-height-12, 16px); color: var(--cm-text-tertiary); font-variant-numeric: tabular-nums; }
      /* The chosen preset is the same black row with white text as a chosen option in cm-select (1.26; was a tint,
         a bar and bold text). Hover stays bg-hover on the others. */
      .r-presets .preset[aria-pressed='true'] { background: var(--cm-action-primary); color: var(--cm-action-primary-text); }
      .r-presets .preset[aria-pressed='true'] .p-span { color: var(--cm-action-primary-text); }
      .r-main { display: flex; flex-direction: column; min-height: 0; width: 312px; padding: var(--cm-space-16) var(--cm-space-16) 0; }
      .r-inputs { display: flex; align-items: flex-end; gap: var(--cm-space-8); }
      .r-in { flex: 1; min-width: 0; display: flex; flex-direction: column; gap: var(--cm-space-4); font-size: var(--cm-font-size-12); line-height: var(--cm-line-height-12, 16px); color: var(--cm-text-tertiary); }
      .r-in input {
        flex: none; width: 100%; height: var(--cm-control-height-md, 36px); padding: 0 var(--cm-space-8); border: var(--cm-border-1) solid var(--cm-border-input);
        border-radius: var(--cm-radius-sm); background: var(--cm-bg-surface); font-size: var(--cm-font-size-14); font-variant-numeric: tabular-nums;
      }
      .r-in input:focus { border-color: var(--cm-border-strong); box-shadow: 0 0 0 1px var(--cm-border-strong); }
      .r-in input[aria-invalid='true'] { border-color: var(--cm-border-critical); }
      .r-inputs .sep { padding-block-end: var(--cm-space-8); }
      .r-months { position: relative; flex: 1 1 312px; min-height: 120px; overflow-y: auto; overscroll-behavior: contain; margin-block-start: var(--cm-space-12); }
      .r-week {
        position: sticky; top: 0; z-index: 2; display: grid; grid-template-columns: repeat(7, 1fr); height: 32px; align-items: center;
        background: var(--cm-bg-surface); border-block-end: var(--cm-border-1) solid var(--cm-border-subtle);
        font-size: var(--cm-font-size-12); color: var(--cm-text-tertiary); text-align: center;
      }
      .cal-month {
        position: sticky; top: 32px; z-index: 1; margin: 0; padding: var(--cm-space-12) var(--cm-space-4) var(--cm-space-4);
        background: var(--cm-bg-surface); font-size: var(--cm-font-size-13); line-height: var(--cm-line-height-13, 18px); font-weight: 600;
      }
      .r-months .day, .r-months .empty { height: 36px; }
      .r-foot { margin: 0; padding: var(--cm-space-12) var(--cm-space-16); }
      .count { color: var(--cm-text-tertiary); }
      .status.vh { margin: 0; }
      .status { margin: var(--cm-space-8) 0 0; font-size: var(--cm-type-body-xs-size); line-height: var(--cm-type-body-xs-line-height); color: var(--cm-text-tertiary); }
      @media (max-width: 640px) {
        .body { flex-direction: column; }
        .presets { flex-direction: row; flex-wrap: wrap; min-width: 0; padding: 0 0 var(--cm-space-8); border-inline-end: 0; border-block-end: var(--cm-border-1) solid var(--cm-border-subtle); }
        .presets li { flex: 0 0 auto; }
        .preset { width: auto; border: var(--cm-border-1) solid var(--cm-border-subtle); border-radius: var(--cm-radius-full); min-height: 32px; }
        .draft { flex-basis: 100%; }
        .r-body { flex-direction: column; }
        .r-presets { width: auto; max-height: none; flex-direction: row; flex-wrap: nowrap; overflow-x: auto; padding: var(--cm-space-8) var(--cm-space-12); border-inline-end: 0; }
        .r-presets li.custom { padding: 0; margin: 0; border: 0; }
        .r-presets .preset { padding: var(--cm-space-4) var(--cm-space-12); white-space: nowrap; }
        .p-span { display: none; }
        .r-main { width: auto; padding-block-start: var(--cm-space-4); }
        .r-body { overflow-y: auto; }
        .r-presets { flex: none; }
        .r-months { flex-basis: min(312px, 40vh); }
      }
    `,
  ];

  // oxlint-disable-next-line unicorn/no-accessor-recursion -- reads the public `locale` property, not this private `#locale` getter
  get #locale() { return resolveLocale(this, this.locale); }
  get #fmt(): DateFormat { return dateFormat(this.#locale); }
  get #firstDay() {
    const n = Number(this.firstDayOfWeek);
    return this.firstDayOfWeek == null || Number.isNaN(n) ? localeFirstDay(this.#locale) : ((Math.trunc(n) % 7) + 7) % 7;
  }

  connectedCallback() {
    super.connectedCallback();
    if (!this.#default) this.#default = [this.start, this.end, this.preset];
    document.addEventListener('pointerdown', this.#onOutside, true);
    // Moved while open: disconnecting closed the popup's top layer but `open` stayed true. Show it again (1.29.0).
    if (this.hasUpdated && this.open) this.requestUpdate();
  }
  disconnectedCallback() {
    super.disconnectedCallback();
    this.#layer.close();
    document.removeEventListener('pointerdown', this.#onOutside, true);
  }

  get form() { return this.#internals.form; }
  get validity() { this.#flush(); return this.#internals.validity; }
  get validationMessage() { this.#flush(); return this.#internals.validationMessage; }
  // Validity is worked out in updated(): run a pending update first, so checkValidity() right after setting a value
  // answers for that value, not the previous one.
  #flush() { if (this.isUpdatePending) this.performUpdate(); }
  checkValidity() { this.#flush(); return this.#internals.checkValidity(); }
  reportValidity() { this.#flush(); return this.#v.report(() => this.#internals.reportValidity()); }
  formResetCallback() {
    [this.start, this.end, this.preset] = this.#default ?? ['', '', ''];
    this._startText = this.#format(this.start); this._endText = this.#format(this.end); this.open = false;
    this.#v.reset();
  }
  // A disabled <fieldset> is kept apart from the author's `disabled` (as on native inputs), so re-enabling the fieldset
  // re-enables the field. Writing it to `disabled` reflected the attribute, which kept the element disabled for good.
  #formDisabled = false;
  get #isDisabled() { return this.disabled || this.#formDisabled; }
  formDisabledCallback(d: boolean) {
    this.#formDisabled = d;
    if (d) this.open = false;
    this.requestUpdate();
    // Also called for the element's own `disabled` attribute while Lit reflects it, after render(): an update
    // requested then is dropped (Lit ignores requests until the update is done), so ask again once it is over.
    queueMicrotask(() => (d ? this.requestUpdate('open', true) : this.requestUpdate()));
  }
  formStateRestoreCallback(state: string) { [this.start = '', this.end = ''] = (state ?? '').split('/'); }

  /** Opens the calendar. */
  show() {
    if (this.#isDisabled) return;
    this._draftStart = fromISO(this.start) ? this.start : '';
    this._draftEnd = fromISO(this.end) ? this.end : '';
    this._draftPreset = this.preset;
    this.#draftClear = false;
    this._hover = null;
    this.#custom = false;
    const t = new Date();
    // The end month is on the right when two months show, so a range such as "Last 30 days" is in view.
    const anchor = this.#monthCount === 2 ? fromISO(this.end) ?? fromISO(this.start) : fromISO(this.start);
    this._view = startOfMonth(addMonths(clamp(anchor ?? new Date(t.getFullYear(), t.getMonth(), t.getDate()), fromISO(this.min), fromISO(this.max)), 1 - this.#monthCount));
    this._focus = clamp(fromISO(this.start) ?? (anchor ?? new Date(t.getFullYear(), t.getMonth(), t.getDate())), fromISO(this.min), fromISO(this.max));
    this.#show(this._focus);
    this.#picking = 'start';
    this.#focusGrid = true;
    this.#scrollMonths = true;
    this.#syncDraftText();
    this.open = true;
  }

  /** `variant="report"`: the popup's date boxes show the draft. */
  #syncDraftText() {
    this._dStartText = this.#format(this._draftStart);
    this._dEndText = this.#format(this._draftEnd);
  }

  /** Months side by side: `months` (1 or 2), one on phones. */
  get #monthCount() {
    if (Number(this.months) !== 2) return 1;
    return typeof matchMedia === 'function' && matchMedia('(max-width: 640px)').matches ? 1 : 2;
  }
  /** Moves the months shown so `d` is in view. */
  #show(d: Date) {
    const n = this.#monthCount;
    const m = startOfMonth(d);
    if (m < this._view) this._view = m;
    else if (m >= addMonths(this._view, n)) this._view = addMonths(m, 1 - n);
  }

  /** The listed presets, resolved relative to today, without `custom`. */
  get #presetList(): Array<DateRangePresetKey | DateRangePreset> {
    const list = asList(this.presets);
    return list.length || !this.#report ? list : REPORT_PRESETS;
  }
  /**
   * Presets as listed. An object preset with both dates empty (`{label: 'All time', start: '', end: ''}`) clears the
   * range. One with a missing, invalid or reversed date is left out rather than breaking the popup.
   */
  get #listed(): ListedPreset[] {
    return this.#presetList.flatMap((p) => {
      const r = resolvePreset(p, new Date(), (k) => this.t(k), this.#firstDay);
      if (!r) return [];
      const clear = !r.start && !r.end;
      if (!clear && !(fromISO(r.start) && fromISO(r.end) && r.start <= r.end)) return [];
      return [{ ...r, start: clear ? '' : r.start, end: clear ? '' : r.end, key: typeof p === 'string' ? p : '' }];
    });
  }
  get #hasCustom() { return this.#presetList.includes('custom'); }
  /** Closes the calendar without changing the range. */
  close() { this.open = false; }

  /** True when a date can't be chosen (outside min/max, in `disabledDates` or refused by `isDateDisabled`). */
  isUnavailable(iso: string) {
    const d = fromISO(iso);
    if (!d) return true;
    const min = fromISO(this.min), max = fromISO(this.max);
    if ((min && d < min) || (max && d > max)) return true;
    return asList(this.disabledDates).includes(iso) || !!this.isDateDisabled?.(iso);
  }

  #picking: 'start' | 'end' = 'start';
  get #pattern() { return datePattern(this.#fmt, { d: this.t('patternDay'), m: this.t('patternMonth'), y: this.t('patternYear') }); }
  #format(v: string) { const d = fromISO(v); return d ? this.#fmt.short(d) : v; }

  willUpdate(changed: PropertyValues) {
    // The app chose a preset by key: the range is that preset's dates today.
    if (changed.has('preset') && !this.#ownPreset && this.preset) {
      const r = resolvePreset(this.preset as DateRangePresetKey, new Date(), undefined, this.#firstDay);
      if (r) { this.start = r.start; this.end = r.end; }
    }
    this.#ownPreset = false;
    if (!this.#keepText) {
      if (changed.has('start')) this._startText = this.#format(this.start);
      if (changed.has('end')) this._endText = this.#format(this.end);
    }
    this.#keepText = false;
    if (changed.has('locale')) {
      if (fromISO(this.start)) this._startText = this.#format(this.start);
      if (fromISO(this.end)) this._endText = this.#format(this.end);
    }
  }

  #layer = new TopLayer();

  updated() {
    // The calendar opens in the top layer (1.10.1, #35), so rows after this one and scroll containers can't cover or clip it.
    if (this.open && !this.#layer.active) this.#layer.open(this.renderRoot.querySelector<HTMLElement>('.pop'), this.renderRoot.querySelector<HTMLElement>('.wrap'), { align: 'start', gap: 4 });
    else if (!this.open && this.#layer.active) this.#layer.close();
    else if (this.open) this.#layer.place();

    const s = fromISO(this.start), e = fromISO(this.end);
    const fd = new FormData();
    if (this.name || this.startName) { if (s) fd.append(this.startName || `${this.name}-start`, this.start); }
    if (this.name || this.endName) { if (e) fd.append(this.endName || `${this.name}-end`, this.end); }
    this.#internals.setFormValue(s || e ? fd : null, `${this.start}/${this.end}`);
    // The report layout has no boxes in the field: its messages point at the field's button.
    const inputs = this.#report ? [] : [...this.renderRoot.querySelectorAll<HTMLInputElement>('.box input')];
    const anchor = this.renderRoot.querySelector<HTMLElement>('.trigger') ?? undefined;
    const [inS, inE] = [inputs[0] ?? anchor, inputs[1] ?? anchor];
    const fmt = this.#fmt;
    const min = fromISO(this.min), max = fromISO(this.max);
    if (this.error) this.#internals.setValidity({ customError: true }, this.error, inS);
    else if (this._startText.trim() && !s) this.#internals.setValidity({ badInput: true }, this.t('badStart', { pattern: this.#pattern }), inS);
    else if (this._endText.trim() && !e) this.#internals.setValidity({ badInput: true }, this.t('badEnd', { pattern: this.#pattern }), inE);
    else if (this.required && (!s || !e)) this.#internals.setValidity({ valueMissing: true }, this.t('required'), !s ? inS : inE);
    else if (s && e && e < s) this.#internals.setValidity({ badInput: true }, this.t('endBeforeStart'), inE);
    else if ((s && min && s < min) || (e && min && e < min)) this.#internals.setValidity({ rangeUnderflow: true }, this.t('rangeUnderflow', { date: fmt.medium(min!) }), inS);
    else if ((s && max && s > max) || (e && max && e > max)) this.#internals.setValidity({ rangeOverflow: true }, this.t('rangeOverflow', { date: fmt.medium(max!) }), inE);
    else if ((s && this.isUnavailable(this.start)) || (e && this.isUnavailable(this.end))) this.#internals.setValidity({ customError: true }, this.t('unavailable'), inS);
    else this.#internals.setValidity({});
    this.#v.sync();
    if (this.open && this.#focusGrid) {
      this.#focusGrid = false;
      this.renderRoot.querySelector<HTMLElement>('td[tabindex="0"]')?.focus();
    }
    if (this.open && this.#scrollMonths) {
      this.#scrollMonths = false;
      const list = this.renderRoot.querySelector<HTMLElement>('.r-months');
      const first = fromISO(this._draftStart) ?? this._focus;
      const month = list?.querySelector<HTMLElement>(`[data-month="${toISO(startOfMonth(first)).slice(0, 7)}"]`);
      const week = list?.querySelector<HTMLElement>('.r-week');
      if (list && month) list.scrollTop = month.offsetTop - (week?.offsetHeight ?? 0);
    }
    // Fades show that the presets and the months list scroll (1.26; no scrollbars). The months list has no top fade:
    // its sticky weekday row and month name already show there is more above.
    const report = this.open && this.#report;
    this.#presetFade.watch(report ? this.renderRoot.querySelector<HTMLElement>('.r-presets') : null);
    this.#monthFade.watch(report ? this.renderRoot.querySelector<HTMLElement>('.r-months') : null);
  }

  #presetFade = new ScrollFade();
  #monthFade = new ScrollFade({ above: false });

  #emit() {
    this.dispatchEvent(new Event('input', { bubbles: true, composed: true }));
    this.dispatchEvent(new Event('change', { bubbles: true, composed: true }));
  }

  /** Sets the range the person chose. `key` is the preset it came from; without one, a listed preset with the same dates. */
  #setRange(start: string, end: string, key?: string) {
    const preset = key ?? this.#listed.find((p) => p.key && p.start === start && p.end === end)?.key ?? '';
    if (preset !== this.preset) { this.#ownPreset = true; this.preset = preset; }
    if (start === this.start && end === this.end) return;
    this.start = start; this.end = end;
    this.#emit();
  }

  #commitText(which: 'start' | 'end') {
    const text = (which === 'start' ? this._startText : this._endText).trim();
    const iso = text ? parseDate(text, this.#fmt) : '';
    if (text && !iso) this.#keepText = true;
    const next: [string, string] = which === 'start' ? [iso ?? '', this.end] : [this.start, iso ?? ''];
    this.#setRange(...next);
    if (iso) { if (which === 'start') this._startText = this.#format(iso); else this._endText = this.#format(iso); }
  }

  #pick(d: Date) {
    const iso = toISO(d);
    if (this.isUnavailable(iso)) return;
    this._draftPreset = '';
    this.#custom = true;
    if (this.#picking === 'start' || !this._draftStart || iso < this._draftStart) {
      this._draftStart = iso; this._draftEnd = ''; this.#picking = 'end';
      this._focus = d; this.#focusGrid = true;
      this.#syncDraftText();
      return;
    }
    this._draftEnd = iso;
    this.#syncDraftText();
    this.#picking = 'start';
    if (this.#confirming) { this._focus = d; this.#focusGrid = true; return; }
    this.open = false;
    this.#setRange(this._draftStart, iso, '');
    this.#focusTrigger();
  }

  #applyPreset(p: ListedPreset) {
    if (this.#confirming) {
      // A draft: shown in the calendar and the footer until Apply.
      this._draftStart = p.start; this._draftEnd = p.end; this._draftPreset = p.key; this.#custom = false;
      this.#draftClear = !p.start;
      this.#picking = 'start';
      const end = fromISO(p.end);
      if (end) {
        this._focus = clamp(end, fromISO(this.min), fromISO(this.max));
        this.#show(fromISO(p.start)!); this.#show(end);
        this.#scrollMonths = true;
      }
      this.#syncDraftText();
      return;
    }
    this.open = false;
    this.#setRange(p.start, p.end, p.key);
    this.#focusTrigger();
  }

  /** "Custom": the dates come from the calendar; the next day picked starts a new range. */
  #pickCustom() {
    this.#custom = true;
    this._draftPreset = '';
    this.#picking = 'start';
    this.#focusGrid = true;
    this.requestUpdate();
  }

  /** With `confirm`: the draft is a preset that clears the range (both dates empty), so Apply is allowed without dates. */
  get #draftClear() { return !this.#custom && !this._draftStart && !this._draftEnd && this._draftClearPreset; }
  set #draftClear(v: boolean) { this._draftClearPreset = v; }
  private _draftClearPreset = false;

  /** With `confirm`: Apply makes the draft the range. */
  #apply() {
    if ((!this._draftStart || !this._draftEnd) && !this.#draftClear) return;
    this.open = false;
    this.#setRange(this._draftStart, this._draftEnd, this.#custom ? '' : this._draftPreset || undefined);
    this.#focusTrigger();
  }

  /** `variant="report"`: reads a typed start or end date into the draft. Text that isn't a date stays, marked invalid. */
  #commitDraftText(which: 'start' | 'end') {
    const text = (which === 'start' ? this._dStartText : this._dEndText).trim();
    const iso = text ? parseDate(text, this.#fmt) : '';
    if (iso === null || (iso && this.isUnavailable(iso))) { this.requestUpdate(); return; }
    this.#custom = true; this._draftPreset = '';
    if (which === 'start') {
      this._draftStart = iso;
      if (iso && this._draftEnd && this._draftEnd < iso) this._draftEnd = '';
    } else if (iso && this._draftStart && iso < this._draftStart) {
      this._draftEnd = this._draftStart; this._draftStart = iso;
    } else this._draftEnd = iso;
    this.#picking = this._draftStart && !this._draftEnd ? 'end' : 'start';
    const d = fromISO(iso);
    if (d) { this._focus = d; this.#scrollMonths = which === 'start'; }
    this.#syncDraftText();
  }
  /** A box of the report popup holds text that isn't an available date. */
  #draftBad(which: 'start' | 'end') {
    const text = (which === 'start' ? this._dStartText : this._dEndText).trim();
    if (!text) return false;
    const iso = parseDate(text, this.#fmt);
    return !iso || this.isUnavailable(iso);
  }

  #cancel() {
    this.open = false;
    this.#focusTrigger();
  }

  #focusTrigger() { this.renderRoot.querySelector<HTMLElement>('.trigger')?.focus(); }

  #toggle = () => {
    if (this.#isDisabled) return;
    if (this.open) this.open = false;
    else { if (!this.#report) { this.#commitText('start'); this.#commitText('end'); } this.show(); }
  };

  #onInputKey = (which: 'start' | 'end') => (e: KeyboardEvent) => {
    if (e.key === 'Enter') this.#commitText(which);
    else if (e.key === 'ArrowDown' && e.altKey) { e.preventDefault(); this.#commitText(which); this.show(); }
    else if (e.key === 'Escape' && this.open) { e.preventDefault(); this.open = false; }
  };

  #onGridKey = (e: KeyboardEvent) => {
    // The keyboard takes over the end-date preview from the pointer.
    this._hover = null;
    const next = gridKey(logicalKey(e, this), e, this._focus, this.#firstDay);
    if (next) {
      e.preventDefault();
      this._focus = clamp(next, fromISO(this.min), fromISO(this.max));
      this.#show(this._focus);
      this.#focusGrid = true;
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); this.#pick(this._focus); }
  };

  #onPopKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); this.open = false; this.#focusTrigger(); return; }
    trapTab(e, e.currentTarget as HTMLElement);
  };

  /** The pointer left the calendar: the end-date preview goes back to the focused day, not the last day hovered. */
  #leaveGrid = () => { this._hover = null; };

  #onOutside = (e: Event) => {
    if (this.open && !e.composedPath().includes(this)) this.open = false;
  };

  #mark(d: Date) {
    const iso = toISO(d);
    const s = this._draftStart;
    const e = this._draftEnd || (this.#picking === 'end' && s ? toISO(this._hover ?? this._focus) : '');
    if (iso === s) return 'start';
    if (iso === e && e > s) return 'end';
    if (s && e && iso > s && iso < e) return 'in-range';
    return '';
  }

  /** A range as short text, e.g. "23 Oct – 19 Nov 2026", or one day when start and end are the same. */
  #span(start: string, end: string, year: boolean) {
    const a = fromISO(start), b = fromISO(end);
    if (!a) return '';
    const f = new Intl.DateTimeFormat(this.#locale, { day: 'numeric', month: 'short', ...(year ? { year: 'numeric' } : {}) });
    const range = (f as Intl.DateTimeFormat & { formatRange?: (x: Date, y: Date) => string }).formatRange;
    const out = !b || +a === +b ? f.format(a) : range ? range.call(f, a, b) : `${f.format(a)} – ${f.format(b)}`;
    return out.replace(/[\u202f\u2009\u00a0]/g, ' ');
  }

  /** `variant="report"`: the months listed, a year before the range (or today) to two months after, within min and max. */
  get #reportMonths(): Date[] {
    const points = [new Date(), fromISO(this._draftStart), fromISO(this._draftEnd), this._focus].filter((d): d is Date => !!d).map(Number);
    let first = addMonths(startOfMonth(new Date(Math.min(...points))), -12);
    let last = addMonths(startOfMonth(new Date(Math.max(...points))), 2);
    const min = fromISO(this.min), max = fromISO(this.max);
    if (min && startOfMonth(min) > first) first = startOfMonth(min);
    if (max && startOfMonth(max) < last) last = startOfMonth(max);
    if (first > last) first = last;
    const out: Date[] = [];
    for (let m = first; m <= last && out.length < 600; m = addMonths(m, 1)) out.push(m);
    return out;
  }

  #renderReport(name: string, message: string, described: string) {
    const fmt = this.#fmt;
    const s = fromISO(this.start), e = fromISO(this.end);
    const presets = this.open ? this.#listed : [];
    const [rs, re, key] = [this._draftStart, this._draftEnd, this._draftPreset];
    const keyed = !this.#custom && !!key && presets.some((p) => p.key === key);
    const pressed = (p: ListedPreset) => !this.#custom && (keyed ? p.key === key : p.start === rs && p.end === re);
    const customPressed = this.#custom || (!presets.some(pressed) && !!(rs || re));
    const thisYear = new Date().getFullYear();
    const presetLabel = this.preset && this.preset !== 'custom'
      ? resolvePreset(this.preset as DateRangePresetKey, new Date(), (k) => this.t(k), this.#firstDay)?.label ?? ''
      : s && e && this.#hasCustom ? this.t('custom') : '';
    const range = s && e ? this.#span(this.start, this.end, true) : '';
    const order = Array.from({ length: 7 }, (_, i) => (i + this.#firstDay) % 7);
    const ds = fromISO(rs), de = fromISO(re);
    const days = ds && de ? Math.round((+de - +ds) / 86400000) + 1 : 0;
    const status = this.#picking === 'end' && rs ? this.t('chooseEnd', { date: fmt.medium(ds!) }) : this.t('chooseStart');
    const triggerName = s && e ? this.t(name ? 'changeFor' : 'change', { label: name, start: fmt.long(s), end: fmt.long(e) }) : this.t(name ? 'chooseFor' : 'choose', { label: name });
    const box = (which: 'start' | 'end') => {
      const bad = this.#draftBad(which);
      return html`<label class="r-in"><span>${which === 'start' ? this.startLabel || this.t('start') : this.endLabel || this.t('end')}</span>
        <input id="${this.#id}-d${which}" type="text" autocomplete="off" spellcheck="false" placeholder=${this.#pattern}
          .value=${live(which === 'start' ? this._dStartText : this._dEndText)} aria-invalid=${bad ? 'true' : nothing}
          @input=${(ev: Event) => { ev.stopPropagation(); const v = (ev.target as HTMLInputElement).value; if (which === 'start') this._dStartText = v; else this._dEndText = v; }}
          @change=${(ev: Event) => { ev.stopPropagation(); this.#commitDraftText(which); }}
          @keydown=${(ev: KeyboardEvent) => { if (ev.key === 'Enter') { ev.preventDefault(); this.#commitDraftText(which); } }} /></label>`;
    };
    const presetItem = (p: ListedPreset) => html`<li>
      <button type="button" class="preset" data-preset=${p.key || nothing} aria-pressed=${pressed(p) ? 'true' : 'false'} @click=${() => this.#applyPreset(p)}>
        <span class="p-label">${p.label}</span><span class="p-span">${p.start ? this.#span(p.start, p.end, fromISO(p.start)!.getFullYear() !== thisYear || fromISO(p.end)!.getFullYear() !== thisYear) : ''}</span>
      </button></li>`;
    return html`<div class="wrap">
        <button type="button" class="trigger summary" part="trigger" ?disabled=${this.#isDisabled}
          aria-label=${presetLabel ? `${presetLabel}, ${triggerName}` : triggerName} aria-describedby=${described || nothing}
          aria-invalid=${message ? 'true' : nothing}
          aria-haspopup="dialog" aria-expanded=${this.open ? 'true' : 'false'} aria-controls="${this.#id}-pop" @click=${this.#toggle}>
          ${presetLabel ? html`<span class="chip">${presetLabel}</span>` : nothing}
          <span class="range ${range ? '' : 'empty'}">${range || this.t('choose')}</span>
          <cm-icon name="chevron-down" size="16"></cm-icon>
        </button>
        <div class="pop r-pop" id="${this.#id}-pop" part="popover" role="dialog" aria-modal="true" aria-label=${this.t('dialog')}
          ?hidden=${!this.open} @keydown=${this.#onPopKey}>
          ${this.open ? html`<div class="r-body">
            <ul class="presets r-presets" part="presets" aria-label=${this.t('presets')}>
              ${this.#hasCustom ? html`<li class="custom"><button type="button" class="preset" data-preset="custom" aria-pressed=${customPressed ? 'true' : 'false'}
                @click=${() => this.#pickCustom()}><span class="p-label">${this.t('custom')}</span></button></li>` : nothing}
              ${presets.map(presetItem)}
            </ul>
            <div class="r-main">
              <div class="r-inputs">${box('start')}<span class="sep" aria-hidden="true">–</span>${box('end')}</div>
              <div class="r-months" part="months" @pointerleave=${this.#leaveGrid}>
                <div class="r-week" aria-hidden="true">${order.map((d) => html`<span>${fmt.weekdaysShort[d]}</span>`)}</div>
                ${this.#reportMonths.map((m) => { const k = toISO(m).slice(0, 7); return html`<div class="r-month" data-month=${k}>${renderGrid({
                  id: `${this.#id}-${k}`, fmt, firstDay: this.#firstDay, month: m, focus: this._focus, head: 'title',
                  min: fromISO(this.min), max: fromISO(this.max),
                  isDisabled: (d) => this.isUnavailable(toISO(d)),
                  mark: (d) => this.#mark(d),
                  note: (d) => { const mk = this.#mark(d); return mk === 'start' ? this.t('startNote') : mk === 'end' ? this.t('endNote') : ''; },
                  onPick: (d) => this.#pick(d), onKey: this.#onGridKey, onMonth: () => {},
                  previousLabel: this.t('previousMonth'), nextLabel: this.t('nextMonth'),
                  onHover: (d) => { if (this.#picking === 'end') this._hover = d; },
                })}</div>`; })}
              </div>
              <p class="status vh" aria-live="polite">${status}</p>
            </div>
          </div>
          <div class="foot r-foot" part="footer">
            <span class="draft">${ds && de ? html`${this.#span(rs, re, true)} <span class="count">· ${this.t('dayCount', { count: days })}</span>` : ds ? `${this.#span(rs, '', true)} –` : this.t('noRange')}</span>
            <button type="button" class="act" @click=${() => this.#cancel()}>${this.t('cancel')}</button>
            <button type="button" class="act primary" ?disabled=${(!this.#draftClear && (!ds || !de)) || this.#draftBad('start') || this.#draftBad('end')} @click=${() => this.#apply()}>${this.t('apply')}</button>
          </div>` : nothing}
        </div>
      </div>`;
  }

  render() {
    const fmt = this.#fmt;
    const s = fromISO(this.start), e = fromISO(this.end);
    const message = this.#v.message;
    const described = [message && `${this.#id}-err`, this.helpText && `${this.#id}-help`].filter(Boolean).join(' ');
    const hostLabel = this.getAttribute('aria-label');
    const name = this.label || hostLabel || '';
    const presets = this.open ? this.#listed : [];
    // The pressed preset: with `confirm` the draft's, else the range's. A key wins over matching dates.
    const [rs, re, key] = this.#confirming ? [this._draftStart, this._draftEnd, this._draftPreset] : [this.start, this.end, this.preset];
    const keyed = !this.#custom && !!key && presets.some((p) => p.key === key);
    const pressed = (p: ListedPreset) => !this.#custom && (keyed ? p.key === key : p.start === rs && p.end === re);
    const customPressed = this.#custom || (!presets.some(pressed) && !!(rs || re));
    const months = this.#monthCount;
    const grid = (i: number) => renderGrid({
      id: months === 1 ? this.#id : `${this.#id}-m${i}`, fmt, firstDay: this.#firstDay, month: addMonths(this._view, i), focus: this._focus,
      min: fromISO(this.min), max: fromISO(this.max),
      isDisabled: (d) => this.isUnavailable(toISO(d)),
      mark: (d) => this.#mark(d),
      note: (d) => { const m = this.#mark(d); return m === 'start' ? this.t('startNote') : m === 'end' ? this.t('endNote') : ''; },
      onPick: (d) => this.#pick(d), onKey: this.#onGridKey,
      onMonth: (step) => {
        this._view = addMonths(this._view, step);
        this._focus = clamp(addMonths(this._focus, step), fromISO(this.min), fromISO(this.max));
        this.#show(this._focus);
      },
      previousLabel: this.t('previousMonth'), nextLabel: this.t('nextMonth'),
      onHover: (d) => { if (this.#picking === 'end') this._hover = d; },
      hideNav: months === 1 ? undefined : i === 0 ? 'next' : 'previous',
    });
    const ds = fromISO(this._draftStart), de = fromISO(this._draftEnd);
    const status = this.#picking === 'end' && this._draftStart
      ? this.t('chooseEnd', { date: fmt.medium(fromISO(this._draftStart)!) })
      : this.t('chooseStart');
    const input = (which: 'start' | 'end') => {
      const text = which === 'start' ? this._startText : this._endText;
      return html`<input id="${this.#id}-${which}" type="text" autocomplete="off" spellcheck="false"
        style="--_chars:${Math.max(1, (text || this.#pattern).length)}" .value=${live(text)} placeholder=${this.#pattern}
        aria-label=${which === 'start' ? this.startLabel || this.t('start') : this.endLabel || this.t('end')}
        ?required=${this.required} ?disabled=${this.#isDisabled}
        aria-invalid=${message ? 'true' : nothing} aria-describedby=${described || nothing}
        @input=${(ev: Event) => { ev.stopPropagation(); const v = (ev.target as HTMLInputElement).value; if (which === 'start') this._startText = v; else this._endText = v; }}
        @change=${() => this.#commitText(which)} @keydown=${this.#onInputKey(which)} />`;
    };
    return html`<div class="field" role="group" aria-labelledby=${this.label ? `${this.#id}-l` : nothing} aria-label=${!this.label && hostLabel ? hostLabel : nothing}>
      ${this.label
        ? html`<span class="label" id="${this.#id}-l" part="label">${this.label}${this.required ? html`<span class="req" aria-hidden="true">*</span>` : nothing}</span>`
        : nothing}
      ${this.#report ? this.#renderReport(name, message, described) : html`<div class="wrap">
        <div class="box" part="box">
          ${input('start')}<span class="sep" aria-hidden="true">–</span>${input('end')}
          <button type="button" class="trigger" part="trigger" ?disabled=${this.#isDisabled}
            aria-label=${s && e ? this.t(name ? 'changeFor' : 'change', { label: name, start: fmt.long(s), end: fmt.long(e) }) : this.t(name ? 'chooseFor' : 'choose', { label: name })}
            aria-haspopup="dialog" aria-expanded=${this.open ? 'true' : 'false'} aria-controls="${this.#id}-pop"
            @click=${this.#toggle}><cm-icon name="calendar" size="16"></cm-icon></button>
        </div>
        <div class="pop" id="${this.#id}-pop" part="popover" role="dialog" aria-modal="true" aria-label=${this.t('dialog')}
          ?hidden=${!this.open} @keydown=${this.#onPopKey}>
          ${this.open ? html`<div class="body">
            ${presets.length || this.#hasCustom ? html`<ul class="presets" part="presets" aria-label=${this.t('presets')}>${presets.map((p) => html`<li>
              <button type="button" class="preset" data-preset=${p.key || nothing} aria-pressed=${pressed(p) ? 'true' : 'false'}
                @click=${() => this.#applyPreset(p)}>${p.label}</button></li>`)}${this.#hasCustom ? html`<li>
              <button type="button" class="preset" data-preset="custom" aria-pressed=${customPressed ? 'true' : 'false'}
                @click=${() => this.#pickCustom()}>${this.t('custom')}</button></li>` : nothing}</ul>` : nothing}
            <div>
              <div class="cals" @pointerleave=${this.#leaveGrid}>${Array.from({ length: months }, (_, i) => html`<div class="cal">${grid(i)}</div>`)}</div>
              <p class="status" aria-live="polite">${status}</p>
              ${this.#confirming && !this.#report ? html`<div class="foot" part="footer">
                <span class="draft">${ds && de ? `${fmt.medium(ds)} – ${fmt.medium(de)}` : ds ? `${fmt.medium(ds)} –` : this.t('noRange')}</span>
                <button type="button" class="act" @click=${() => this.#cancel()}>${this.t('cancel')}</button>
                <button type="button" class="act primary" ?disabled=${!this.#draftClear && (!ds || !de)} @click=${() => this.#apply()}>${this.t('apply')}</button>
              </div>` : nothing}
            </div>
          </div>` : nothing}
        </div>
      </div>`}
      ${message ? html`<p class="error" id="${this.#id}-err" role="alert">${message}</p>` : nothing}
      ${this.helpText ? html`<p class="help" id="${this.#id}-help">${this.helpText}</p>` : nothing}
    </div>`;
  }
}
define('cm-date-range-picker', CmDateRangePicker);

declare global { interface HTMLElementTagNameMap { 'cm-date-range-picker': CmDateRangePicker } }
