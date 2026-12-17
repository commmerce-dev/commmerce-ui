// Invoice and bill arithmetic for cm-line-items and cm-totals (since 1.32). Only those two import this module, so it
// loads with them, never with the core (scripts/check-size.mjs).
//
// Every amount is worked out in whole paise (integers; BigInt where a product could pass 2^53), never in floating
// point, so 3 × ₹33.33 is ₹99.99 and not ₹99.99000000000001. The rounding rule, the same everywhere:
//   - quantities are read to 4 decimals, rates to the paisa, tax and discount rates to 2 decimals (0.25%, 12.5%);
//   - a line's amount is quantity × rate, less its discount, rounded to the paisa;
//   - tax is worked out per rate on the sum of the line amounts at that rate (as a GST invoice prints its tax
//     summary), rounded to the paisa. CGST and SGST (intra-state supply) are each half the rate on that sum, rounded
//     on their own, so they are always equal (`split: 'equal'`, the default). With `split: 'remainder'`, intra-state
//     tax is instead worked out per line and rounded to the paisa, summed per rate, and that rate's CGST is half the
//     sum rounded, SGST the rest (so CGST + SGST is exactly the sum of the line taxes; they may differ by a paisa);
//   - TDS is the TDS rate on the sub total (the amount before GST), rounded to the paisa;
//   - `round` rounds the total to the nearest rupee; "Round off" is the difference;
//   - rounding is half away from zero: 0.5 paisa becomes 1 paisa, 50 paise becomes a rupee.

/** One line of an invoice or bill, as given in `value` / `lines` and sent in the form value. */
export interface InvoiceLine {
  /** The app's own id for the line (kept as given; lines added in the browser have none). */
  id?: string | number;
  /** What is sold: "Retail analytics platform, December". */
  item: string;
  /** A second line of description, if the app keeps one. */
  description?: string;
  /** HSN or SAC code (or any item code), shown under the item when `code-label` is set. */
  code?: string;
  quantity: number;
  /** Price of one unit, in rupees (or the currency's main unit). */
  rate: number;
  /** Tax rate in percent: 18 for GST 18%. */
  tax: number;
  /** Discount in percent of quantity × rate. */
  discount?: number;
  /** Quantity × rate less the discount, before tax: worked out by the component (read-only). */
  amount?: number;
}

/** Tax on the lines at one rate. Amounts in the currency's main unit (rupees), already rounded to the paisa. */
export interface TaxBreakdown {
  /** The rate in percent. */
  rate: number;
  /** The sum of the line amounts at this rate. */
  taxable: number;
  /** The tax at this rate: IGST, or CGST + SGST. */
  tax: number;
  /** Intra-state supply: the central and state halves. */
  cgst?: number;
  sgst?: number;
}

/** Totals of a set of lines. Amounts in the currency's main unit, rounded to the paisa. */
export interface InvoiceTotals {
  /** Sum of the line amounts (after line discounts, before tax). */
  subtotal: number;
  /** Total of the line discounts. */
  discount: number;
  /** One entry per tax rate used, lowest rate first (0% included, with tax 0). */
  taxes: TaxBreakdown[];
  /** All tax. */
  tax: number;
  /** Rounding to the rupee (with `round`), else 0. */
  roundOff: number;
  /** Sub total + tax + round off. */
  total: number;
  /** TDS the customer holds (or you hold, on a bill), else 0. */
  tds: number;
  /** Total − TDS: what you will receive (or pay). */
  net: number;
}

export interface TotalsOptions {
  /** `intra` splits each rate's tax into CGST and SGST; `inter` (or anything else) keeps one tax per rate. */
  supply?: string;
  /**
   * Intra-state supply only: `equal` (default) rounds CGST and SGST each on the rate's taxable sum, so they are equal;
   * `remainder` rounds tax per line, sums it per rate, rounds CGST to half that and gives SGST the remainder.
   */
  split?: string;
  /** Round the total to the rupee. */
  round?: boolean;
  /** TDS rate in percent, on the sub total. */
  tdsRate?: number | null;
}

/**
 * The largest quantity, rate or amount read (exclusive): ₹10 lakh crore. Up to it a sum of a few lines stays exact in
 * paise as a JavaScript number (2^53 paise is about ₹90 lakh crore); toFixed would write 1e21 and up as "1e+21".
 */
export const MAX_NUMBER = 1e13;
const inRange = (n: number) => (Number.isFinite(n) && Math.abs(n) < MAX_NUMBER ? n : null);

/**
 * Any script's decimal digit as 0-9: "१२" (Devanagari), "١٢" (Arabic-Indic), "۱۲" (Persian) → "12". Unicode puts each
 * script's digits 0-9 in a run of ten code points, and runs of several scripts sit back to back, so a digit's value is
 * its distance from the start of its run, modulo 10.
 */
function latinDigits(s: string): string {
  return s.replace(/[^\P{Nd}0-9]/gu, (d) => {
    let start = d.codePointAt(0)!;
    while (/\p{Nd}/u.test(String.fromCodePoint(start - 1))) start--;
    return String((d.codePointAt(0)! - start) % 10);
  });
}

/**
 * A number from a field or attribute, or null (also for MAX_NUMBER and up). Commas, spaces and underscores (grouping)
 * are ignored. Also read: any script's digits, the Arabic decimal and grouping signs (٫ ٬), U+2212 minus, and the
 * direction marks (U+200E, U+200F, U+061C) Intl writes before a minus in Arabic, Hebrew, Persian and Urdu.
 */
export function toNumber(v: unknown, decimalComma = false): number | null {
  if (typeof v === 'number') return inRange(v);
  if (v === null || v === undefined) return null;
  let s = latinDigits(String(v)).replace(/[\s_\u00a0\u202f'\u200e\u200f\u061c\u066c]/g, '').replace(/\u2212/g, '-');
  if (!s) return null;
  s = (decimalComma ? s.replace(/\./g, '').replace(',', '.') : s.replace(/,/g, '')).replace('\u066b', '.');
  if (!/^[-+]?(\d+\.?\d*|\.\d+)$/.test(s)) return null;
  return inRange(Number(s));
}

/** `n` scaled by 10^digits and rounded half away from zero, as a BigInt: scaled(33.33, 2) = 3333n. */
function scaled(n: number, digits: number): bigint {
  // Past what toFixed writes as digits (callers that skip toNumber): nothing, rather than a BigInt SyntaxError.
  if (!Number.isFinite(n) || Math.abs(n) >= 1e21) return 0n;
  // Through the decimal string, so 1.005 × 100 is 100.5 (→ 101), not 100.49999999999999.
  const [int, frac = ''] = Math.abs(n).toFixed(digits + 2).split('.');
  const whole = BigInt(int + frac.slice(0, digits));
  const up = Number(frac.slice(digits)) >= 50 ? 1n : 0n;
  return (n < 0 ? -1n : 1n) * (whole + up);
}

/** num ÷ den rounded half away from zero (den > 0). */
function divRound(num: bigint, den: bigint): bigint {
  const q = num / den, r = num % den;
  if (2n * (r < 0n ? -r : r) >= den) return num < 0n ? q - 1n : q + 1n;
  return q;
}

const rupees = (paise: bigint) => Number(paise) / 100;

/** A line's amount in paise: quantity × rate − discount, rounded to the paisa. */
export function linePaise(line: Pick<InvoiceLine, 'quantity' | 'rate' | 'discount'>): bigint {
  const q = scaled(line.quantity || 0, 4);          // 1/10000 units
  const r = scaled(line.rate || 0, 2);              // paise
  const keep = 10000n - scaled(line.discount || 0, 2); // basis points of 100% kept
  return divRound(q * r * keep, 10000n * 10000n);
}

/** A line's amount (quantity × rate − discount), rounded to the paisa. */
export const lineAmount = (line: Pick<InvoiceLine, 'quantity' | 'rate' | 'discount'>) => rupees(linePaise(line));

/**
 * The lines from cm-line-items that count towards totals. A readonly line holding server text that isn't a number keeps
 * that text, as a string, in its `lines` (no other line has a string there): cm-line-items and a cm-totals following it
 * leave such a line out.
 */
export const countedLines = <T extends Pick<InvoiceLine, 'quantity' | 'rate' | 'discount'>>(lines: readonly T[]) =>
  lines.filter((l) => typeof l.quantity !== 'string' && typeof l.rate !== 'string' && typeof l.discount !== 'string');

/** Totals for `lines`, with the rounding rule at the top of this file. */
export function computeTotals(lines: readonly Pick<InvoiceLine, 'quantity' | 'rate' | 'discount' | 'tax'>[], opts: TotalsOptions = {}): InvoiceTotals {
  const byRate = new Map<string, { rate: number; taxable: bigint; lineTax: bigint }>();
  let sub = 0n, gross = 0n;
  for (const l of lines) {
    const amount = linePaise(l);
    gross += divRound(scaled(l.quantity || 0, 4) * scaled(l.rate || 0, 2), 10000n);
    sub += amount;
    const rate = Number((l.tax || 0).toFixed(2));
    const key = String(rate);
    const g = byRate.get(key) ?? { rate, taxable: 0n, lineTax: 0n };
    g.taxable += amount;
    g.lineTax += divRound(amount * scaled(rate, 2), 10000n);
    byRate.set(key, g);
  }
  const intra = opts.supply === 'intra';
  let tax = 0n;
  const taxes = [...byRate.values()].sort((a, b) => a.rate - b.rate).map(({ rate, taxable, lineTax }) => {
    const bp = scaled(rate, 2); // 18% = 1800 basis points
    if (intra && opts.split === 'remainder') {
      const cgst = divRound(lineTax, 2n);
      tax += lineTax;
      return { rate, taxable: rupees(taxable), tax: rupees(lineTax), cgst: rupees(cgst), sgst: rupees(lineTax - cgst) };
    }
    if (intra) {
      const half = divRound(taxable * bp, 20000n);
      tax += 2n * half;
      return { rate, taxable: rupees(taxable), tax: rupees(2n * half), cgst: rupees(half), sgst: rupees(half) };
    }
    const t = divRound(taxable * bp, 10000n);
    tax += t;
    return { rate, taxable: rupees(taxable), tax: rupees(t) };
  });
  const raw = sub + tax;
  const total = opts.round ? divRound(raw, 100n) * 100n : raw;
  const tdsRate = typeof opts.tdsRate === 'number' && Number.isFinite(opts.tdsRate) && opts.tdsRate > 0 ? opts.tdsRate : 0;
  const tds = tdsRate ? divRound(sub * scaled(tdsRate, 2), 10000n) : 0n;
  return {
    subtotal: rupees(sub), discount: rupees(gross - sub), taxes, tax: rupees(tax),
    roundOff: rupees(total - raw), total: rupees(total), tds: rupees(tds), net: rupees(total - tds),
  };
}

/** `split` as it works: `remainder`, or `equal` for anything else. */
export const splitMode = (v: unknown): 'equal' | 'remainder' => (v === 'remainder' ? 'remainder' : 'equal');

/** Says in the console that an element's `split` is neither `equal` nor `remainder` (it then works as `equal`). */
export function warnUnknownSplit(el: HTMLElement, v: unknown) {
  if (v !== undefined && v !== null && v !== '' && v !== 'equal' && v !== 'remainder') {
    console.warn(`${el.localName}: split="${String(v)}" is not "equal" or "remainder"; it works as "equal".`, el);
  }
}
