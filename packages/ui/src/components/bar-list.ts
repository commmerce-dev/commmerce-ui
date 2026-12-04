import { html, css, nothing } from 'lit';
import { base, define, focusRing } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import { slotColor, fromJson, num, formatterFor, type ChartFormat } from '../chart-shared.js';

const strings = defineStrings('barList', {
  /** Button under a list cut at `limit`: {count} is how many rows there are in all. */
  more: 'Show all {count}',
  /** The same button while every row shows. */
  less: 'Show fewer',
  /** Shown when there are no rows. */
  empty: 'No data for this period',
});
declare module '../localize.js' { interface CmStrings { barList: typeof strings } }

/** One ranked row. With `href` the name is a link (to the product, page or customer). */
export interface BarListItem { label: string; value: number; href?: string }

const toItems = (v: unknown): BarListItem[] => (Array.isArray(v) ? v : [])
  .filter((s) => s && typeof s === 'object')
  .map((s: { label?: unknown; value?: unknown; href?: unknown }) => ({ label: String(s.label ?? ''), value: num(s.value), href: typeof s.href === 'string' && s.href ? s.href : undefined }));

/** Only http(s), relative and hash links are followed; anything else (javascript:, data:) is shown as plain text. */
const safeHref = (h?: string) => (!h || (/^\s*[a-z][a-z0-9+.-]*:/i.test(h) && !/^\s*https?:/i.test(h)) ? undefined : h);

/**
 * A ranked list with a bar behind each name, scaled to the largest value (since 1.27.0): top products, top pages,
 * sales by city. Easier to read than a chart when names are long or there are more than about 6 rows. Pass rows
 * largest first. Each name can link to its record. `limit` shows the first rows with a "Show all" button.
 * @element cm-bar-list
 * @csspart list - The `<ul>`.
 */
export class CmBarList extends CmLocalizedElement {
  static properties = {
    items: { converter: { fromAttribute: (v: string | null) => toItems(fromJson(v, [])) } },
    label: {},
    format: {},
    currency: {},
    limit: { type: Number },
    color: { type: Number },
    expanded: { type: Boolean, reflect: true },
  };

  /** The rows, largest first: `[{ "label": "Cotton tee", "value": 182, "href": "/products/12" }]`. In HTML, JSON in the attribute. */
  items: BarListItem[] = [];
  /** What the list ranks, e.g. "Top products by units sold". Names the list for screen readers. */
  label = '';
  /** How values read: `number` (default), `currency` (set `currency`) or `percent` (percentage points). */
  format: ChartFormat = 'number';
  /** ISO currency code for `format="currency"`, e.g. "INR". */
  currency = '';
  /** Show only this many rows, with a "Show all" button (0, the default, shows every row). */
  limit = 0;
  /** Colour slot of the bars, 1-8 (default 1, Commmerce blue). Match the series colour when the list explains a chart. */
  color = 1;
  /** Every row shows, past `limit`. Set by the "Show all" button. */
  expanded = false;

  static styles = [
    base,
    css`
      :host { display: block; }
      /* Rows share the columns (subgrid), so every bar track is as wide whatever the length of its value. */
      ul { list-style: none; margin: 0; padding: 0; display: grid; grid-template-columns: minmax(0, 1fr) auto; gap: var(--cm-space-4) var(--cm-space-16); }
      li { grid-column: 1 / -1; display: grid; grid-template-columns: subgrid; column-gap: var(--cm-space-16); align-items: center; font-size: var(--cm-font-size-13); line-height: 18px; }
      .track { position: relative; min-height: 32px; display: flex; align-items: center; padding-inline: var(--cm-space-8); border-radius: var(--cm-radius-sm); }
      .fill { position: absolute; inset-block: 0; inset-inline-start: 0; border-radius: var(--cm-radius-sm); opacity: 0.14; transition: opacity var(--cm-duration-fast) var(--cm-easing-standard); }
      @media (hover: hover) { li:hover .fill { opacity: 0.24; } }
      .name { position: relative; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; color: var(--cm-text-default); }
      a.name { text-decoration: none; border-radius: var(--cm-radius-xs); }
      @media (hover: hover) { a.name:hover { text-decoration: underline; text-underline-offset: 2px; } }
      a.name:focus-visible { ${focusRing} }
      .value { font-variant-numeric: tabular-nums; font-weight: 500; text-align: end; }
      .empty { color: var(--cm-text-tertiary); font-size: var(--cm-font-size-13); line-height: 18px; padding-block: var(--cm-space-8); }
      button {
        margin-block-start: var(--cm-space-8); padding: 0; border: 0; background: none; font: inherit; min-height: 24px;
        font-size: var(--cm-font-size-13); line-height: 18px; color: var(--cm-text-default); cursor: pointer;
        text-decoration: underline; text-underline-offset: 2px; border-radius: var(--cm-radius-xs);
      }
      button:focus-visible { ${focusRing} }
      @media (prefers-reduced-motion: reduce) { .fill { transition: none; } }
      @media (forced-colors: active) { .fill { forced-color-adjust: none; opacity: 0.4; } }
    `,
  ];

  render() {
    const items = toItems(this.items);
    if (!items.length) return html`<div class="empty">${this.t('empty')}</div>`;
    const fmt = formatterFor((n, o) => this.formatNumber(n, o), this.format, this.currency);
    const max = Math.max(1e-9, ...items.map((i) => Math.abs(i.value)));
    const cut = this.limit > 0 && items.length > this.limit;
    const shown = cut && !this.expanded ? items.slice(0, this.limit) : items;
    const color = slotColor(this.color >= 1 && this.color <= 8 ? this.color : 1);
    return html`<ul part="list" aria-label=${this.label || nothing}>
        ${shown.map((it) => {
          const href = safeHref(it.href);
          return html`<li>
            <div class="track">
              <i class="fill" style="width:${((Math.abs(it.value) / max) * 100).toFixed(2)}%;background:${color}" aria-hidden="true"></i>
              ${href ? html`<a class="name" href=${href}>${it.label}</a>` : html`<span class="name">${it.label}</span>`}
            </div>
            <span class="value">${fmt(it.value)}</span>
          </li>`;
        })}
      </ul>
      ${cut ? html`<button type="button" aria-expanded=${this.expanded ? 'true' : 'false'} @click=${() => { this.expanded = !this.expanded; }}>
        ${this.expanded ? this.t('less') : this.t('more', { count: items.length })}</button>` : nothing}`;
  }
}
define('cm-bar-list', CmBarList);

declare global { interface HTMLElementTagNameMap { 'cm-bar-list': CmBarList } }
