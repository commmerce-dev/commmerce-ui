// Shared by cm-chart, cm-donut-chart and cm-bar-list (since 1.25): reading data from attributes, the y-axis scale,
// number formats and text measuring. Colours come from the --cm-chart-1…8 tokens, in that fixed order.

/** Number of categorical series colours (`--cm-chart-1` … `--cm-chart-8`). A ninth series folds into "Other". */
export const CHART_SLOTS = 8;

/** The colour of a series slot, 1-based; anything outside 1…8 is the neutral `--cm-chart-other`. */
export const slotColor = (slot: number) =>
  slot >= 1 && slot <= CHART_SLOTS ? `var(--cm-chart-${Math.floor(slot)})` : 'var(--cm-chart-other)';

/** JSON from an attribute; `fallback` when it doesn't parse. */
export const fromJson = <T>(v: string | null, fallback: T): T => {
  if (!v) return fallback;
  try { return JSON.parse(v) as T; } catch { return fallback; }
};

/** "[\"Mon\",\"Tue\"]" (JSON) or "Mon, Tue" (comma-separated). */
export const toLabels = (v: string | null): string[] => {
  if (!v) return [];
  const t = v.trim();
  if (t.startsWith('[')) return fromJson<unknown[]>(t, []).map(String);
  return t.split(',').map((s) => s.trim());
};

/** A finite number, or 0. */
export const num = (x: unknown) => { const n = Number(x); return Number.isFinite(n) ? n : 0; };

/** Round tick values covering [min, max], about `count` steps, always including 0 when the range crosses it. */
export function niceTicks(min: number, max: number, count = 4): number[] {
  if (min === max) { if (max === 0) max = 1; else if (max > 0) min = 0; else max = 0; }
  const rough = (max - min) / count;
  const mag = 10 ** Math.floor(Math.log10(rough));
  const norm = rough / mag;
  const step = (norm <= 1 ? 1 : norm <= 2 ? 2 : norm <= 2.5 ? 2.5 : norm <= 5 ? 5 : 10) * mag;
  const lo = Math.floor(min / step) * step, hi = Math.ceil(max / step) * step;
  const ticks: number[] = [];
  // Rounding keeps 0.1 + 0.2 style drift out of the labels.
  for (let v = lo; v <= hi + step / 2; v += step) ticks.push(Number(v.toPrecision(12)));
  return ticks;
}

export type ChartFormat = 'number' | 'currency' | 'percent';

/**
 * Number formatting for the chart family. `percent` values are percentage points (12.5 → "12.5%"). `compact` is for
 * axis ticks on an axis that reaches 10,000 (12K, ₹4.2L in Indian English, 1.2M).
 */
export function formatterFor(
  format: (n: number, o?: Intl.NumberFormatOptions) => string,
  kind: ChartFormat,
  currency: string,
) {
  return (v: number, compact = false): string => {
    const o: Intl.NumberFormatOptions = {};
    if (kind === 'currency' && currency) { o.style = 'currency'; o.currency = currency; }
    if (kind === 'percent') { o.style = 'percent'; o.maximumFractionDigits = 1; v = v / 100; }
    if (compact) { o.notation = 'compact'; o.maximumFractionDigits = 1; }
    else if (kind === 'currency' && Number.isInteger(v)) o.maximumFractionDigits = 0;
    try { return format(v, o); } catch { return format(v, kind === 'percent' ? { style: 'percent' } : {}); }
  };
}

let ctx: CanvasRenderingContext2D | null | undefined;
/** Width in px of `text` in the given CSS font, measured on a canvas; an estimate where canvas is missing. */
export function textWidth(text: string, font: string): number {
  if (ctx === undefined) { try { ctx = document.createElement('canvas').getContext('2d'); } catch { ctx = null; } }
  if (!ctx) return text.length * 7;
  ctx.font = font;
  return ctx.measureText(text).width;
}
