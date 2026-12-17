// Money formatting for the finance components (since 1.32): cm-amount, cm-money-tile, cm-aging-bar, cm-ledger and
// cm-report-table. Only those import this module, so it loads with them, never with the core (scripts/check-size.mjs).
// Numbers go through the component's formatNumber() (its locale); the words (minus, Dr, Cr, L, Cr) come from each
// component's own strings, passed in as `words`.
import { css } from 'lit';

/** How an amount is written: in full, or short (₹12.45 L, ₹1.20 Cr in Indian English; $1.2M, €12K elsewhere). Compact is ignored with sign `drcr`. */
export type MoneyNotation = 'standard' | 'compact';
/** Sign: `auto` shows a minus on negatives, `always` adds + to positives, `never` drops it, `drcr` writes Dr / Cr instead. */
export type MoneySign = 'auto' | 'always' | 'never' | 'drcr';
/** Colour of an amount: `auto` (negatives red), `in` (green), `out` (red) or `none`. */
export type MoneyTone = 'auto' | 'in' | 'out' | 'none';
/** The kinds of money, each with its colour token `--cm-fin-<kind>`. */
export type FinKind = 'bank' | 'card' | 'loan' | 'invest' | 'customer' | 'vendor' | 'tax' | 'people';
export const FIN_KINDS: readonly FinKind[] = ['bank', 'card', 'loan', 'invest', 'customer', 'vendor', 'tax', 'people'];

/** The colour of a kind (`var(--cm-fin-bank)`), or '' for anything else. */
export const finColor = (kind: unknown) => (FIN_KINDS.includes(kind as FinKind) ? `var(--cm-fin-${kind})` : '');

/** The minus sign drawn on screen: U+2212, as wide as + and the digits (a hyphen is narrower and may be read as "dash"). */
export const MINUS = '−';

/** Words the formatter needs, translated by the component. The spoken forms get the full amount. */
export interface MoneyWords {
  minus: (amount: string) => string; plus: (amount: string) => string;
  debitSpoken: (amount: string) => string; creditSpoken: (amount: string) => string;
  debit: string; credit: string; lakh: string; crore: string;
}

/** The English words, for the components' defineStrings() tables (each component has its own namespace). */
export const MONEY_STRINGS = {
  /** Read before a negative amount (drawn with a − sign). */
  minus: 'minus {amount}',
  /** Read before a positive amount with `sign="always"`. */
  plus: 'plus {amount}',
  /** Written after a debit balance with `sign="drcr"`. */
  debit: 'Dr',
  /** Written after a credit balance with `sign="drcr"`. */
  credit: 'Cr',
  /** Read for a debit balance (screen readers would say "doctor" for Dr). */
  debitSpoken: '{amount} debit',
  /** Read for a credit balance. */
  creditSpoken: '{amount} credit',
  /** Compact Indian English: lakh (1,00,000), as in ₹12.45 L. */
  lakh: 'L',
  /** Compact Indian English: crore (1,00,00,000), as in ₹1.20 Cr. */
  crore: 'Cr',
};

/** The MoneyWords of a component whose strings include MONEY_STRINGS' keys. */
export const moneyWords = (t: (key: string, vars?: Record<string, string | number>) => string): MoneyWords => ({
  minus: (amount) => t('minus', { amount }), plus: (amount) => t('plus', { amount }),
  debitSpoken: (amount) => t('debitSpoken', { amount }), creditSpoken: (amount) => t('creditSpoken', { amount }),
  debit: t('debit'), credit: t('credit'), lakh: t('lakh'), crore: t('crore'),
});

export interface MoneyOptions {
  /** ISO 4217 code; '' for a plain number. */
  currency?: string;
  notation?: MoneyNotation;
  /** Fraction digits; undefined for the currency's own (2 for INR, 0 for JPY) in full, and the compact defaults. */
  decimals?: number | null;
  sign?: MoneySign;
  locale?: string;
}

/** One amount, formatted. */
export interface Money {
  /** What is drawn: "−₹12.45 L", "₹1,200.00 Dr". */
  visual: string;
  /** The same amount written in full, as drawn in standard notation: the tooltip of a compact amount. */
  full: string;
  /** What a screen reader hears: the full amount with the sign in words ("minus ₹12,45,000.00"). */
  spoken: string;
  /** Below zero (after rounding to the digits shown). */
  negative: boolean;
  /** Dr or Cr in `drcr` mode, else ''. */
  side: 'dr' | 'cr' | '';
  /**
   * Draw `visual` left to right in its own run (class `ltr`, see moneyStyles): true unless the language is written right
   * to left. Then the sign is Intl's, placed where that language puts it, and the run keeps the page's direction.
   */
  ltr: boolean;
}

/**
 * Styles for a drawn amount: `<span class="mv ltr">`. An amount is its own bidi run, so in a right-to-left page the
 * sign stays left of the digits ("−₹1,200.00", not "₹1,200.00−"); `ltr` (Money.ltr) is left off for right-to-left
 * languages, whose Intl text carries its own direction marks. The spoken copy of an amount (`.sr`) is never
 * selected, so copying a ledger or a statement gives what is drawn, not "−₹1,200.00minus ₹1,200.00".
 */
export const moneyStyles = css`
  .mv { unicode-bidi: isolate; }
  .mv.ltr { direction: ltr; }
  .sr { user-select: none; }
`;

/** The class of a drawn amount's span. */
export const mvClass = (m: Pick<Money, 'ltr'>) => (m.ltr ? 'mv ltr' : 'mv');

/** Languages written right to left (Arabic, Hebrew, Persian, Urdu, …), or any language in such a script. */
export const isRtlScript = (locale = '') =>
  /^(?:ar|arc|ckb|dv|fa|he|iw|ks|ps|sd|ug|ur|yi)(?:-(?!latn|cyrl)|$)|-(?:arab|hebr|thaa|syrc|nkoo|adlm)(?:-|$)/i.test(locale.replace(/_/g, '-'));

type Format = (n: number, o?: Intl.NumberFormatOptions) => string;

/** Indian English: lakh and crore in compact notation. */
export const isIndianEnglish = (locale = '') => /^en-IN(?:-|$)/i.test(locale.replace(/_/g, '-'));

/** A finite number from a property or attribute value, or null for empty / not a number. */
export const toAmount = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = typeof v === 'number' ? v : Number(String(v).replace(/[,\s_]/g, ''));
  return Number.isFinite(n) ? n : null;
};

/** Formats `value` as money. `format` is the component's formatNumber (its locale); `words` its strings. */
export function formatMoney(value: number, opts: MoneyOptions, format: Format, words: MoneyWords): Money {
  const currency = (opts.currency ?? '').trim().toUpperCase();
  const dec = typeof opts.decimals === 'number' && Number.isFinite(opts.decimals) ? Math.min(6, Math.max(0, Math.round(opts.decimals))) : null;
  const base: Intl.NumberFormatOptions = currency ? { style: 'currency', currency } : { maximumFractionDigits: 2 };
  if (dec !== null) { base.minimumFractionDigits = dec; base.maximumFractionDigits = dec; }
  // An unknown currency code throws: fall back to a plain number rather than showing nothing.
  const fmt: Format = (n, o) => {
    try { return format(n, o); } catch {
      const rest = { ...o };
      delete rest.style; delete rest.currency;
      return format(n, rest);
    }
  };
  const abs = Math.abs(value);
  // The digits the full amount shows; a value that rounds to zero has no sign.
  const shownDigits = dec ?? (currency ? (currencyDigits(currency) ?? 2) : 2);
  const negative = value < 0 && abs >= 0.5 * 10 ** -shownDigits;
  const full = fmt(abs, base);
  let body = full;
  // The Intl options of the drawn amount (null for lakh and crore, written by hand; only en-IN uses them).
  let bodyOpts: Intl.NumberFormatOptions | null = base;
  // Compact never pairs with Dr/Cr: in Indian English "₹1.20 Cr Cr" would read as crore and credit at once, so a
  // drcr amount is always written in full (decision for 1.32; documented on cm-amount).
  if (opts.notation === 'compact' && opts.sign !== 'drcr') {
    if (isIndianEnglish(opts.locale)) {
      const d = dec ?? 2;
      const round = (n: number) => Math.round(n * 10 ** d) / 10 ** d;
      // 99,99,999 rounds to 100.00 L: that is 1.00 Cr.
      const unit = round(abs / 1e5) >= 100 ? 1e7 : round(abs / 1e5) >= 1 ? 1e5 : 0;
      bodyOpts = unit ? null : { ...base, ...(dec === null ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}) };
      body = unit
        ? `${fmt(abs / unit, { ...base, minimumFractionDigits: d, maximumFractionDigits: d })} ${unit === 1e7 ? words.crore : words.lakh}`
        : fmt(abs, { ...base, ...(dec === null ? { minimumFractionDigits: 0, maximumFractionDigits: 0 } : {}) });
    } else {
      const o: Intl.NumberFormatOptions = { ...base, notation: 'compact' };
      if (dec === null) { o.minimumFractionDigits = 0; o.maximumFractionDigits = 1; }
      bodyOpts = o;
      body = fmt(abs, o);
    }
  }
  const sign = opts.sign ?? 'auto';
  const rtl = isRtlScript(opts.locale);
  let visual = body, spoken = full, fullShown = full, side: Money['side'] = '';
  if (sign === 'drcr') {
    if (abs >= 0.5 * 10 ** -shownDigits) {
      side = negative ? 'cr' : 'dr';
      const word = side === 'cr' ? words.credit : words.debit;
      visual = `${body} ${word}`;
      fullShown = `${full} ${word}`;
      spoken = (side === 'cr' ? words.creditSpoken : words.debitSpoken)(full);
    }
  } else if (sign !== 'never' && rtl && bodyOpts) {
    // A right-to-left language: Intl places the sign and the direction marks around it.
    const signDisplay = sign === 'always' ? 'exceptZero' : 'auto';
    const signed = negative ? -abs : abs;
    visual = fmt(signed, { ...bodyOpts, signDisplay });
    fullShown = fmt(signed, { ...base, signDisplay });
    if (negative) spoken = words.minus(full);
    else if (sign === 'always' && abs >= 0.5 * 10 ** -shownDigits) spoken = words.plus(full);
  } else if (sign !== 'never') {
    if (negative) {
      visual = MINUS + body; fullShown = MINUS + full; spoken = words.minus(full);
    } else if (sign === 'always' && abs >= 0.5 * 10 ** -shownDigits) {
      visual = `+${body}`; fullShown = `+${full}`; spoken = words.plus(full);
    }
  }
  return { visual, full: fullShown, spoken, negative, side, ltr: !rtl };
}

const digitsCache = new Map<string, number | undefined>();
/** The fraction digits a currency uses (2 for INR, 0 for JPY), or undefined for an unknown code. */
function currencyDigits(currency: string): number | undefined {
  if (digitsCache.has(currency)) return digitsCache.get(currency);
  let d: number | undefined;
  try { d = new Intl.NumberFormat('en', { style: 'currency', currency }).resolvedOptions().maximumFractionDigits; } catch { d = undefined; }
  digitsCache.set(currency, d);
  return d;
}

/** The colour class of an amount: 'critical', 'success' or ''. */
export function toneClass(tone: MoneyTone | string | undefined, m: Pick<Money, 'negative' | 'side'>): string {
  if (tone === 'in') return 'success';
  if (tone === 'out') return 'critical';
  if (tone === 'none') return '';
  // auto: negatives are red; a Cr balance is not "bad", so drcr amounts keep the text colour.
  return m.negative && !m.side ? 'critical' : '';
}
