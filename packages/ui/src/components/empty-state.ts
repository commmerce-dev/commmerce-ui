import { LitElement, html, svg, css, nothing } from 'lit';
import { base, define, safeHref } from '../base.js';
import { illustrationNames, type IconName, type IllustrationName } from '@commmerce/icons';
import './icon.js';

type Layers = [string, string][];
/** The drawings load once, on first use, so pages without an illustration don't download them. */
let drawings: Record<string, Layers> | null = null;
let loading: Promise<Record<string, Layers>> | null = null;
const loadDrawings = () => (loading ??= import('@commmerce/icons/illustrations').then((m) => (drawings = m.illustrations as Record<string, Layers>)));

/**
 * Shown in place of a list or page when there is nothing to show yet, with the next step to take.
 * Owner standard (1.6): by default a 48px icon tile (a 24px system icon or a small image), a 16px heading, 13px text
 * and a 36px action, 8-12px apart. `size="large"` keeps the big 160px illustration circle of earlier versions.
 * `size="inline"` is the compact form for an empty list inside a card or table: one or two left-aligned lines,
 * an optional small icon and an optional text action, with no circle.
 * `illustration` (since 1.28.0) shows one of the built-in line illustrations (`no-orders`, `nothing-found`, `offline`…)
 * at 120px (160px with `size="large"`), drawn in the theme's colours.
 * @element cm-empty-state
 * @slot - Optional supporting text under the heading (inline: after it, on the same line).
 * @slot image - Your own illustration or icon, drawn inside the tile (or the circle with `size="large"`/`"small"`). Decorative: give it `alt=""`. Inline: 20px.
 * @slot actions - The primary action (usually one primary `cm-button`), plus an optional link.
 * @cssprop --cm-illustration-line - Main lines of the `illustration`. Default `var(--cm-icon-selected)`.
 * @cssprop --cm-illustration-detail - Lighter detail lines. Default `var(--cm-icon-default)`.
 * @cssprop --cm-illustration-fill - The soft shape behind the drawing. Default `var(--cm-bg-tag)`.
 * @cssprop --cm-illustration-accent - The one accent mark. Default `var(--cm-nav-badge)` (Commmerce blue).
 * @fires cm-action - The text action (`action`) was pressed. Not fired when it has `action-href` (it is then a link).
 */
export class CmEmptyState extends LitElement {
  static properties = {
    heading: {},
    image: {},
    illustration: { reflect: true },
    icon: {},
    headingLevel: { type: Number, attribute: 'heading-level' },
    size: { reflect: true },
    action: {},
    actionHref: { attribute: 'action-href' },
  };

  /** What is missing, said plainly: "No products found". */
  heading = '';
  /** URL of an illustration shown in the circle. Decorative, so it has no alt text. */
  image = '';
  /**
   * Built-in illustration: `no-orders`, `no-products`, `no-customers`, `nothing-found` (a search with no results),
   * `no-results` (filters that match nothing), `inbox-zero`, `no-messages`, `no-data` (an empty report), `offline`,
   * `error`, `no-access`, `getting-started`, `upload` or `all-done`. Shown at 120px, or 160px with `size="large"`
   * (120px when the state is 640px wide or less), in place of the icon tile; decorative, so hidden from assistive
   * technology. An `image` or the `image` slot wins over it; an unknown name shows the `icon` tile instead; `size="inline"`
   * ignores it. The drawings load the first time one is shown. Since 1.28.0.
   */
  illustration: IllustrationName | '' = '';
  /** System icon shown in the circle when there is no `image`, `image` slot or `illustration`. */
  icon: IconName | '' = 'box';
  /** Heading level, so the page outline stays correct. Default 2. */
  headingLevel: 2 | 3 | 4 | 5 | 6 = 2;
  /**
   * `default` (since 1.6, owner standard: a 48px icon tile, 16px heading, 13px text; for pages, cards and lists),
   * `large` (the 160px illustration circle, 120px when the state is 640px wide or less: a first-run page with a real illustration; the default
   * before 1.6), `small` (a 120px circle) or `inline` (since 1.2: no tile, a 20px icon, heading and text on one or two
   * left-aligned lines; for an empty list inside a card, panel or table). Inline shows the `icon` (default `box`); set `icon=""` for text only.
   */
  size: 'default' | 'large' | 'small' | 'inline' = 'default';
  /** Text of one action drawn as a text button ("Add task", "View all"), after the text. Meant for `size="inline"`; larger sizes put a `cm-button` in the `actions` slot. Fires `cm-action`. Since 1.2. */
  action = '';
  /** Makes the text action a link to this URL instead of a button. Since 1.2. */
  actionHref = '';

  static styles = [
    base,
    css`
      /* A size container: the large circle shrinks in a narrow column or panel too, not only on a narrow window. */
      :host { display: block; }
      :host(:not([size='inline'])) { container-type: inline-size; }
      /* Default (1.6): a 48px tile with a 24px icon, then 12px to a 16/24 heading, 4px to 13/18 text, 12px to the actions. */
      .wrap {
        display: flex; flex-direction: column; align-items: center; text-align: center;
        padding: var(--cm-space-32) var(--cm-space-16);
      }
      .circle {
        display: flex; align-items: center; justify-content: center; overflow: hidden; flex: none;
        width: 48px; height: 48px; border-radius: var(--cm-radius-md);
        background: var(--cm-bg-tag); color: var(--cm-icon-selected);
      }
      .circle img, ::slotted([slot='image']) { max-width: 66%; max-height: 66%; object-fit: contain; }
      .title { margin: var(--cm-space-12) 0 0; font-size: var(--cm-type-heading-sm-size); line-height: var(--cm-type-heading-sm-line-height); font-weight: 600; }
      .text { margin-top: var(--cm-space-4); max-width: 46ch; font-size: var(--cm-type-body-sm-size); line-height: var(--cm-type-body-sm-line-height); color: var(--cm-text-tertiary); }
      .text[hidden], .actions[hidden] { display: none; }
      .actions { display: flex; flex-wrap: wrap; justify-content: center; gap: var(--cm-space-8); margin-top: var(--cm-space-12); }
      /* Large and small: the illustration circle of 1.0-1.5. */
      :host([size='large']) .circle, :host([size='small']) .circle { border-radius: var(--cm-radius-full); background: var(--cm-thumb-bg); }
      :host([size='large']) .wrap { padding: var(--cm-space-32) var(--cm-space-20); }
      :host([size='large']) .circle { width: 160px; height: 160px; }
      :host([size='large']) .title { margin-top: var(--cm-space-24); }
      :host([size='large']) .text { font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14); }
      :host([size='large']) .actions { margin-top: var(--cm-space-16); }
      :host([size='small']) .wrap { padding: var(--cm-space-24) var(--cm-space-16); }
      :host([size='small']) .circle { width: 120px; height: 120px; }
      :host([size='small']) .title { margin-top: var(--cm-space-16); font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14); }
      /* Inline (1.2): a line of text with an optional 20px icon, no circle, no extra height. */
      .inline { flex-direction: row; align-items: flex-start; gap: var(--cm-space-8); padding: 0; text-align: start; font-size: 14px; line-height: 20px; }
      .inline .icon { display: inline-flex; flex: none; width: 20px; height: 20px; overflow: hidden; color: var(--cm-icon-default); }
      .inline .icon img, .inline ::slotted([slot='image']) { width: 20px; height: 20px; max-width: none; max-height: none; object-fit: contain; }
      .inline .line { min-width: 0; text-align: start; }
      .inline .title { display: inline; margin: 0; font-size: inherit; font-weight: 500; color: var(--cm-text-default); }
      .inline .text { display: inline; margin: 0; font-size: inherit; color: var(--cm-text-tertiary); }
      .inline .actions { display: inline-flex; vertical-align: middle; margin: 0; margin-inline-start: var(--cm-space-8); }
      .inline .text[hidden], .inline .actions[hidden], .inline .icon[hidden] { display: none; }
      .text-action {
        display: inline-flex; align-items: center; min-height: 24px; vertical-align: middle;
        margin: -2px 0; padding: 0 2px; border: 0; background: none; cursor: pointer;
        font: inherit; font-weight: 500; color: var(--cm-text-default);
        text-decoration: underline; text-underline-offset: 3px; border-radius: var(--cm-radius-xs);
      }
      @media (hover: hover) { .text-action:hover { text-decoration-thickness: 2px; } }
      .text-action:focus-visible { outline: 2px solid var(--cm-border-strong); outline-offset: 2px; }
      .inline .text-action { display: inline; min-height: 0; vertical-align: baseline; margin: 0; margin-inline-start: var(--cm-space-8); padding-block: 2px; }
      /* Illustration (1.28): the drawing replaces the tile; 120px, 160px when large. */
      .circle.art, :host([size='large']) .circle.art, :host([size='small']) .circle.art {
        width: 120px; height: 120px; border-radius: 0; background: none; color: var(--cm-icon-selected);
      }
      :host([size='large']) .circle.art { width: 160px; height: 160px; }
      .art svg { display: block; width: 100%; height: 100%; }
      .art .fill { fill: var(--cm-illustration-fill, var(--cm-bg-tag)); stroke: none; }
      .art .line { stroke: var(--cm-illustration-line, currentColor); stroke-width: 2; }
      .art .detail { stroke: var(--cm-illustration-detail, var(--cm-icon-default)); stroke-width: 1.5; }
      .art .accent { stroke: var(--cm-illustration-accent, var(--cm-nav-badge)); stroke-width: 2; }
      @container (max-width: 640px) {
        :host([size='large']) .circle, :host([size='large']) .circle.art { width: 120px; height: 120px; }
        :host([size='large']) .title { margin-top: var(--cm-space-16); }
      }
    `,
  ];

  /** @internal */
  hasText = false;
  /** @internal */
  hasActions = false;
  /** @internal */
  hasImage = false;

  #slot(e: Event, key: 'hasText' | 'hasActions' | 'hasImage') {
    const s = e.target as HTMLSlotElement;
    this[key] = s.assignedNodes({ flatten: true }).some((n) => n.nodeType === 1 || n.textContent!.trim());
    this.requestUpdate();
  }

  #textAction() {
    if (!this.action) return nothing;
    return safeHref(this.actionHref)
      ? html`<a class="text-action" part="action" href=${safeHref(this.actionHref) ?? nothing}>${this.action}</a>`
      : html`<button class="text-action" type="button" part="action"
          @click=${() => this.dispatchEvent(new CustomEvent('cm-action', { bubbles: true, composed: true }))}>${this.action}</button>`;
  }

  #renderInline(level: number) {
    const fallback = this.image
      ? html`<img src=${this.image} alt="" part="image">`
      : this.icon ? html`<cm-icon name=${this.icon} size="20"></cm-icon>` : nothing;
    return html`<div class="wrap inline" part="empty-state">
      <span class="icon" part="circle" aria-hidden=${this.hasImage ? nothing : 'true'} ?hidden=${!this.hasImage && !this.image && !this.icon}>
        <slot name="image" @slotchange=${(e: Event) => this.#slot(e, 'hasImage')}>${fallback}</slot>
      </span>
      <div class="line">
        <div class="title" role="heading" aria-level=${level} part="heading">${this.heading}</div>
        <span class="text" ?hidden=${!this.hasText}> <slot @slotchange=${(e: Event) => this.#slot(e, 'hasText')}></slot></span>${this.#textAction()}
        <span class="actions" ?hidden=${!this.hasActions}><slot name="actions" @slotchange=${(e: Event) => this.#slot(e, 'hasActions')}></slot></span>
      </div>
    </div>`;
  }

  /** True when a known illustration is shown (no image given, not inline). */
  #showsArt() {
    return this.size !== 'inline' && !this.hasImage && !this.image && (illustrationNames as string[]).includes(this.illustration);
  }

  willUpdate() {
    if (!drawings && this.#showsArt()) loadDrawings().then(() => this.requestUpdate(), () => {});
  }

  #art() {
    const layers = drawings?.[this.illustration];
    return svg`<svg viewBox="0 0 120 120" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false"
      part="illustration" data-illustration=${this.illustration}>${(layers ?? []).map(([role, d]) => svg`<path class=${role} d=${d}></path>`)}</svg>`;
  }

  render() {
    const level = Math.min(6, Math.max(2, this.headingLevel || 2));
    if (this.size === 'inline') return this.#renderInline(level);
    const art = this.#showsArt();
    const fallback = this.image
      ? html`<img src=${this.image} alt="" part="image">`
      : art ? this.#art()
      : this.icon ? html`<cm-icon name=${this.icon} size=${this.size === 'large' || this.size === 'small' ? '48' : '24'}></cm-icon>` : nothing;
    return html`<div class="wrap" part="empty-state">
      <div class="circle ${art ? 'art' : ''}" part="circle" aria-hidden=${this.hasImage ? nothing : 'true'}>
        <slot name="image" @slotchange=${(e: Event) => this.#slot(e, 'hasImage')}>${fallback}</slot>
      </div>
      <div class="title" role="heading" aria-level=${level} part="heading">${this.heading}</div>
      <div class="text" ?hidden=${!this.hasText}><slot @slotchange=${(e: Event) => this.#slot(e, 'hasText')}></slot></div>
      <div class="actions" ?hidden=${!this.hasActions}><slot name="actions" @slotchange=${(e: Event) => this.#slot(e, 'hasActions')}></slot></div>${
        this.action ? html`<div class="actions">${this.#textAction()}</div>` : nothing}
    </div>`;
  }
}
define('cm-empty-state', CmEmptyState);

declare global { interface HTMLElementTagNameMap { 'cm-empty-state': CmEmptyState } }
