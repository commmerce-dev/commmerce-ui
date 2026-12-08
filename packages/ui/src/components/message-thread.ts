import { html, css, nothing, type PropertyValues } from 'lit';
import { base, define, focusRing, safeHref } from '../base.js';
import { CmLocalizedElement, defineStrings, formatDate } from '../localize.js';
import './icon.js';
import './avatar.js';

const threadStrings = defineStrings('messageThread', {
  /** Accessible name of the conversation (the scrolling log) when `label` is not set. */
  label: 'Conversation',
  /** The typing line when `typing` is set without `typing-name`. */
  typing: 'Typing',
  /** The typing line with `typing-name`. */
  typingName: '{name} is typing',
  /** The button that appears when new messages arrive while the merchant reads earlier ones. */
  newMessages: 'New messages',
});
const messageStrings = defineStrings('message', {
  /** Who an outgoing message is from, for screen readers, when `author` is not set. */
  you: 'You',
  /** Status of an outgoing message (`status="sending"`). */
  sending: 'Sending',
  /** Status of an outgoing message that failed (`status="failed"`). */
  failed: 'Not sent',
  /** The button under a failed message. */
  retry: 'Retry',
  /** Accessible name of the list of attached files. */
  attachments: 'Attachments',
  /** File sizes. `{size}` is a number formatted for the locale. */
  kilobytes: '{size} KB',
  megabytes: '{size} MB',
});
declare module '../localize.js' { interface CmStrings { messageThread: typeof threadStrings; message: typeof messageStrings } }

/** A file shown under a message. */
export interface MessageAttachment {
  /** File name, as shown. */
  name: string;
  /** Where to open or download it. Without it the file is shown, not linked. */
  href?: string;
  /** Size in bytes. */
  size?: number;
  /** MIME type (`image/png`): images get the image icon. */
  type?: string;
}

/**
 * "12 KB" or "1.4 MB": `t` is the element's own text (keys `kilobytes`, `megabytes`) and `num` its number format.
 * @internal
 */
export function fileSize(bytes: number, t: (key: string, vars: Record<string, string>) => string, num: (n: number, o?: Intl.NumberFormatOptions) => string) {
  return bytes >= 1024 * 1024
    ? t('megabytes', { size: num(bytes / (1024 * 1024), { maximumFractionDigits: 1 }) })
    : t('kilobytes', { size: num(Math.max(1, Math.round(bytes / 1024))) });
}

const sr = css`.sr { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }`;

/**
 * One message in a `cm-message-thread`: who wrote it and when, the text in a bubble, attached files and actions.
 * Messages from others (`variant="incoming"`, the default) sit at the start with the author's avatar and name; the
 * merchant's own (`outgoing`) sit at the end in a tinted bubble with their delivery `status`; `system` messages
 * ("Asha joined the conversation") are a centred line without a bubble.
 * @element cm-message
 * @slot - The message text. Plain text, or paragraphs, lists and links.
 * @slot actions - Small buttons under the bubble, such as Copy or "Use this reply" on an assistant's answer.
 * @fires cm-retry - When Retry is pressed under a failed message (`status="failed"`): send it again.
 * @csspart bubble - The bubble around the text.
 * @csspart meta - The author and time line.
 * @csspart attachments - The list of attached files.
 */
export class CmMessage extends CmLocalizedElement {
  static properties = {
    variant: { reflect: true },
    author: {},
    avatar: {},
    datetime: {},
    time: {},
    status: { reflect: true },
    continued: { type: Boolean, reflect: true },
    attachments: { type: Array },
  };

  /** `incoming` (from someone else, at the start), `outgoing` (the merchant's own, at the end) or `system` (a centred note). */
  variant: 'incoming' | 'outgoing' | 'system' = 'incoming';
  /** Who wrote it: a person, "Assistant" or an app name. Shown above incoming messages and read before every message. */
  author = '';
  /** Photo or logo URL for the avatar of an incoming message. Without it the avatar shows the author's initials. */
  avatar = '';
  /** When it was sent, as an ISO date-time (`2026-12-04T10:42`). Used for `<time datetime>`. */
  datetime = '';
  /** The time as shown. Leave empty to format `datetime` as a short time in the viewer's locale. */
  time = '';
  /** Delivery of an outgoing message: `sending` ("Sending" under it), `failed` ("Not sent" and Retry) or empty once sent. */
  status: '' | 'sending' | 'failed' = '';
  /** A follow-on message from the same author: hides the avatar, name and time so the messages read as one group. */
  continued = false;
  /** Files sent with the message, as `[{ name, href, size, type }]`. In HTML pass JSON. */
  attachments: MessageAttachment[] = [];

  static styles = [
    base,
    sr,
    css`
      :host { display: block; }
      .row { display: flex; align-items: flex-start; gap: var(--cm-space-8); }
      :host([variant='outgoing']) .row { flex-direction: row-reverse; }
      .avatar { flex: none; inline-size: 24px; margin-block-start: var(--cm-space-4); }
      :host([continued]) .avatar { visibility: hidden; }
      .main { min-width: 0; max-inline-size: min(560px, 85%); display: flex; flex-direction: column; align-items: flex-start; gap: var(--cm-space-4); }
      :host([variant='outgoing']) .main { align-items: flex-end; }
      .meta { display: flex; flex-wrap: wrap; align-items: baseline; gap: var(--cm-space-8); font-size: var(--cm-font-size-12); line-height: var(--cm-line-height-12); color: var(--cm-text-tertiary); }
      .author { font-size: var(--cm-font-size-13); line-height: var(--cm-line-height-13); font-weight: 600; color: var(--cm-text-default); }
      time { font-variant-numeric: tabular-nums; }
      .bubble {
        max-inline-size: 100%; padding-block: var(--cm-space-8); padding-inline: var(--cm-space-12);
        border: var(--cm-border-1) solid var(--cm-border-subtle); border-radius: var(--cm-radius-lg);
        background: var(--cm-bg-surface); color: var(--cm-text-default);
        font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14); overflow-wrap: anywhere;
      }
      :host([variant='outgoing']) .bubble { border-color: transparent; background: var(--cm-bg-information-soft); }
      .bubble[hidden] { display: none; }
      .bubble ::slotted(p) { margin: 0; }
      .bubble ::slotted(p:not(:last-child)), .bubble ::slotted(ul:not(:last-child)), .bubble ::slotted(ol:not(:last-child)) { margin-block-end: var(--cm-space-8); }
      .bubble ::slotted(ul), .bubble ::slotted(ol) { margin-block: 0; padding-inline-start: var(--cm-space-20); }
      .files { display: flex; flex-wrap: wrap; gap: var(--cm-space-8); margin: 0; padding: 0; list-style: none; }
      :host([variant='outgoing']) .files { justify-content: flex-end; }
      .file {
        display: inline-flex; align-items: center; gap: var(--cm-space-8); max-inline-size: 280px; min-block-size: 36px;
        padding-block: var(--cm-space-4); padding-inline: var(--cm-space-8) var(--cm-space-12);
        border: var(--cm-border-1) solid var(--cm-border-subtle); border-radius: var(--cm-radius-md);
        background: var(--cm-bg-surface); color: var(--cm-text-default); text-decoration: none;
        font-size: var(--cm-font-size-13); line-height: var(--cm-line-height-13);
      }
      a.file:focus-visible { ${focusRing} }
      @media (hover: hover) { a.file:hover { background: var(--cm-bg-hover); } }
      .file cm-icon { flex: none; color: var(--cm-icon-selected); }
      .fname { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .fsize { flex: none; font-size: var(--cm-font-size-12); color: var(--cm-text-tertiary); }
      .status { display: inline-flex; align-items: center; gap: var(--cm-space-8); font-size: var(--cm-font-size-12); line-height: var(--cm-line-height-12); color: var(--cm-text-tertiary); }
      .status.failed { color: var(--cm-text-critical); }
      .retry {
        display: inline-flex; align-items: center; gap: var(--cm-space-4); min-block-size: 24px; margin: 0; padding-block: 0; padding-inline: var(--cm-space-4);
        border: 0; border-radius: var(--cm-radius-sm); background: none; color: var(--cm-text-default);
        font: inherit; font-weight: 600; text-decoration: underline; cursor: pointer;
      }
      .retry:focus-visible { ${focusRing} }
      @media (hover: hover) { .retry:hover { background: var(--cm-bg-hover); } }
      .actions { display: flex; flex-wrap: wrap; gap: var(--cm-space-4); }
      .actions[hidden] { display: none; }
      :host([variant='system']) .system {
        display: block; padding-block: var(--cm-space-4); text-align: center;
        font-size: var(--cm-font-size-12); line-height: var(--cm-line-height-12); color: var(--cm-text-tertiary);
      }
      @media (pointer: coarse) { .retry { min-block-size: 44px; padding-inline: var(--cm-space-8); } .file { min-block-size: 44px; } }
    `,
  ];

  #actions = false;
  /** The default slot has text or elements: without them (a message that is only a file) there is no bubble. */
  #text = true;

  #onText = () => {
    const slot = this.renderRoot.querySelector<HTMLSlotElement>('.bubble slot');
    if (!slot) return;
    const has = slot.assignedNodes({ flatten: true })
      .some((n) => n.nodeType === Node.ELEMENT_NODE || (n.nodeType === Node.TEXT_NODE && n.textContent!.trim() !== ''));
    this.#text = has;
    // Set directly: this runs right after a render, and another render just for this would be wasted.
    const bubble = slot.parentElement as HTMLElement;
    if (bubble.hidden !== !has) bubble.hidden = !has;
  };

  // An empty slot fires no slotchange, so check after the bubble is first drawn too.
  protected updated(changed: PropertyValues) { if (changed.has('variant')) this.#onText(); }

  #shownTime() {
    if (this.time) return this.time;
    if (!this.datetime) return '';
    const d = new Date(this.datetime);
    if (Number.isNaN(d.getTime())) return this.datetime;
    return formatDate(d, { timeStyle: 'short' }, this.locale);
  }

  #retry() {
    this.dispatchEvent(new CustomEvent('cm-retry', { bubbles: true, composed: true }));
  }

  #files() {
    const list = Array.isArray(this.attachments) ? this.attachments.filter((a) => a && a.name) : [];
    if (!list.length) return nothing;
    return html`<ul class="files" part="attachments" aria-label=${this.t('attachments')}>${list.map((a) => {
      const inner = html`<cm-icon name=${(a.type ?? '').startsWith('image/') ? 'image' : 'note'} size="16"></cm-icon>
        <span class="fname">${a.name}</span>${typeof a.size === 'number' && a.size >= 0 ? html` <span class="fsize">${fileSize(a.size, (k, v) => this.t(k, v), (n, o) => this.formatNumber(n, o))}</span>` : nothing}`;
      return html`<li>${safeHref(a.href, { blob: true }) ? html`<a class="file" href=${safeHref(a.href, { blob: true }) ?? nothing} target="_blank" rel="noopener">${inner}</a>` : html`<span class="file">${inner}</span>`}</li>`;
    })}</ul>`;
  }

  render() {
    const shown = this.#shownTime();
    if (this.variant === 'system') {
      return html`<div class="system" part="meta"><slot></slot>${shown ? html` · <time datetime=${this.datetime || nothing}>${shown}</time>` : nothing}</div>`;
    }
    const out = this.variant === 'outgoing';
    const who = this.author || (out ? this.t('you') : '');
    // The author line is visible above the first incoming message of a group; screen readers hear who wrote every one.
    const showMeta = !this.continued && (shown || (!out && this.author));
    return html`<div class="row" part="row">
      ${out ? nothing : html`<div class="avatar">${!this.continued && (this.author || this.avatar)
        ? html`<cm-avatar size="small" name=${this.author} src=${this.avatar} decorative></cm-avatar>` : nothing}</div>`}
      <div class="main">
        ${showMeta ? html`<div class="meta" part="meta">
          ${!out && this.author ? html`<span class="author">${this.author}</span>` : nothing}
          ${shown ? html`<time datetime=${this.datetime || nothing}>${shown}</time>` : nothing}
        </div>` : nothing}
        ${who && (out || !showMeta || !this.author) ? html`<span class="sr">${who}: </span>` : nothing}
        <div class="bubble" part="bubble" ?hidden=${!this.#text}><slot @slotchange=${this.#onText}></slot></div>
        ${this.#files()}
        ${this.status === 'sending' ? html`<span class="status" part="status">${this.t('sending')}</span>` : nothing}
        ${this.status === 'failed' ? html`<span class="status failed" part="status"><cm-icon name="alert" size="16"></cm-icon>${this.t('failed')}
          <button type="button" class="retry" @click=${this.#retry}>${this.t('retry')}</button></span>` : nothing}
        <div class="actions" part="actions" ?hidden=${!this.#actions}>
          <slot name="actions" @slotchange=${(e: Event) => { this.#actions = (e.target as HTMLSlotElement).assignedElements().length > 0; this.requestUpdate(); }}></slot>
        </div>
      </div>
    </div>`;
  }
}
define('cm-message', CmMessage);

/**
 * A conversation: messages from the merchant, customers, staff or an assistant, oldest at the top. It scrolls on its
 * own (give it a height), opens at the newest message and follows new ones while the merchant is at the end. When
 * they have scrolled up to read, it stays put and shows a "New messages" button instead. Put a
 * `cm-message-composer` under it to write replies.
 * @element cm-message-thread
 * @slot - `cm-message` elements, oldest first.
 * @slot empty - Shown when there are no messages yet, such as a short line on what to ask.
 * @csspart log - The scrolling list of messages.
 * @csspart typing - The typing line.
 */
export class CmMessageThread extends CmLocalizedElement {
  static properties = {
    label: { string: 'label' },
    typing: { type: Boolean, reflect: true },
    typingName: { attribute: 'typing-name' },
    _unseen: { state: true },
    _empty: { state: true },
  };

  /** Accessible name of the conversation: "Conversation with Asha Rao". Default: the built-in string `label` ("Conversation"). */
  label!: string;
  /** Shows that a reply is on its way (three dots and "Typing"), for example while an assistant answers. */
  typing = false;
  /** Who is typing: "Asha Rao is typing". */
  typingName = '';

  private _unseen = false;
  private _empty = true;
  #atEnd = true;
  #count = 0;
  #ro?: ResizeObserver;

  static styles = [
    base,
    sr,
    css`
      :host { display: flex; flex-direction: column; position: relative; min-block-size: 0; }
      .log {
        flex: 1; min-block-size: 0; overflow-y: auto; overscroll-behavior: contain;
        display: flex; flex-direction: column; padding: var(--cm-space-16);
      }
      .log:focus-visible { outline: 2px solid var(--cm-border-strong); outline-offset: -2px; }
      .list { display: flex; flex-direction: column; gap: var(--cm-space-16); margin-block-start: auto; }
      .list ::slotted(cm-message[continued]) { margin-block-start: calc(var(--cm-space-12) * -1); }
      .empty { margin-block: auto; text-align: center; font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14); color: var(--cm-text-tertiary); }
      .empty[hidden] { display: none; }
      .typing {
        display: flex; align-items: center; gap: var(--cm-space-8); padding-block: 0 var(--cm-space-12); padding-inline: var(--cm-space-16);
        font-size: var(--cm-font-size-12); line-height: var(--cm-line-height-12); color: var(--cm-text-tertiary);
      }
      .typing:empty { display: none; }
      .dots { display: inline-flex; gap: var(--cm-space-4); padding-block: var(--cm-space-8); padding-inline: var(--cm-space-12); border: var(--cm-border-1) solid var(--cm-border-subtle); border-radius: var(--cm-radius-lg); background: var(--cm-bg-surface); }
      .dots i { inline-size: 4px; block-size: 4px; border-radius: 50%; background: var(--cm-text-tertiary); animation: cm-dot 1.2s infinite ease-in-out; }
      .dots i:nth-child(2) { animation-delay: 0.15s; }
      .dots i:nth-child(3) { animation-delay: 0.3s; }
      @keyframes cm-dot { 0%, 60%, 100% { opacity: 0.3; } 30% { opacity: 1; } }
      .jump {
        position: absolute; inset-block-end: var(--cm-space-16); inset-inline-start: 50%; transform: translateX(-50%);
        display: inline-flex; align-items: center; gap: var(--cm-space-4); min-block-size: 32px; margin: 0;
        padding-block: 0; padding-inline: var(--cm-space-12) var(--cm-space-8);
        border: var(--cm-border-1) solid var(--cm-border-subtle); border-radius: var(--cm-radius-full);
        background: var(--cm-bg-surface); color: var(--cm-text-default); box-shadow: var(--cm-shadow-md);
        font: inherit; font-size: var(--cm-font-size-13); font-weight: 500; cursor: pointer;
      }
      :host(:dir(rtl)) .jump { transform: translateX(50%); }
      .jump:focus-visible { ${focusRing} }
      @media (hover: hover) { .jump:hover { background: var(--cm-bg-hover); } }
      @media (pointer: coarse) { .jump { min-block-size: 44px; } }
      @media (prefers-reduced-motion: reduce) { .dots i { animation: none; opacity: 0.6; } }
    `,
  ];

  /** The `cm-message` children. */
  get messages(): CmMessage[] {
    return [...this.children].filter((c): c is CmMessage => c.localName === 'cm-message');
  }

  /** Scrolls to the newest message and hides the "New messages" button. */
  scrollToEnd() {
    const log = this.renderRoot?.querySelector<HTMLElement>('.log');
    if (log) log.scrollTop = log.scrollHeight;
    this.#atEnd = true;
    this._unseen = false;
  }

  connectedCallback() {
    super.connectedCallback();
    if (typeof ResizeObserver !== 'undefined') {
      // Text that grows (an assistant's answer arriving in pieces) or a resized window keeps the end in view.
      // Scrolls on the next frame, not inside the observer, so it never starts a resize loop.
      this.#ro ??= new ResizeObserver(() => { requestAnimationFrame(() => { if (this.#atEnd && this.isConnected) this.scrollToEnd(); }); });
      this.updateComplete.then(() => {
        const list = this.renderRoot.querySelector('.list'), log = this.renderRoot.querySelector('.log');
        if (list && log && this.isConnected) { this.#ro!.observe(list); this.#ro!.observe(log); }
      });
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.#ro?.disconnect();
  }

  protected firstUpdated() { this.scrollToEnd(); }

  protected updated(changed: PropertyValues) {
    if (changed.has('typing') && this.typing && this.#atEnd) this.scrollToEnd();
  }

  #onScroll(e: Event) {
    const log = e.target as HTMLElement;
    this.#atEnd = log.scrollHeight - log.scrollTop - log.clientHeight < 32;
    if (this.#atEnd) this._unseen = false;
  }

  #onSlot(e: Event) {
    const n = (e.target as HTMLSlotElement).assignedElements().length;
    const added = n > this.#count;
    this._empty = n === 0;
    this.#count = n;
    if (!added) return;
    // Follow new messages at the end; while the merchant reads earlier ones, leave them there and offer a way down.
    if (this.#atEnd) this.updateComplete.then(() => this.scrollToEnd());
    else this._unseen = true;
  }

  #jump() {
    this.scrollToEnd();
    this.renderRoot.querySelector<HTMLElement>('.log')?.focus();
  }

  render() {
    const typingText = this.typingName ? this.t('typingName', { name: this.typingName }) : this.t('typing');
    return html`<div class="log" part="log" role="log" aria-label=${this.label} tabindex="0" @scroll=${this.#onScroll}>
        <div class="empty" ?hidden=${!this._empty}><slot name="empty"></slot></div>
        <div class="list"><slot @slotchange=${this.#onSlot}></slot></div>
      </div>
      <div class="typing" part="typing" role="status">${this.typing
        ? html`<span class="dots" aria-hidden="true"><i></i><i></i><i></i></span><span>${typingText}</span>` : nothing}</div>
      ${this._unseen ? html`<button type="button" class="jump" part="jump" @click=${this.#jump}>${this.t('newMessages')}<cm-icon name="chevron-down" size="16"></cm-icon></button>` : nothing}`;
  }
}
define('cm-message-thread', CmMessageThread);

declare global { interface HTMLElementTagNameMap { 'cm-message-thread': CmMessageThread; 'cm-message': CmMessage } }
