import { LitElement, html, css, nothing, type PropertyValues } from 'lit';
import { base, define, focusRing, nextId } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import { fileSize } from './message-thread.js';
import './icon.js';

const strings = defineStrings('messageComposer', {
  /** Accessible name of the text box when `label` is not set. */
  label: 'Message',
  /** Placeholder in the empty text box when `placeholder` is not set. */
  placeholder: 'Write a message',
  /** How to send, read with the text box. */
  keyboardHint: 'Enter to send, Shift+Enter for a new line',
  /** Accessible name of the send button. */
  send: 'Send',
  /** Accessible name of the stop button shown while `busy`. */
  stop: 'Stop',
  /** Accessible name of the attach button (`attachable`). */
  attach: 'Attach files',
  /** Accessible name of the list of files to send. */
  attachments: 'Files to send',
  /** Accessible name of each file's remove button. */
  remove: 'Remove {name}',
  /** File sizes. `{size}` is a number formatted for the locale. */
  kilobytes: '{size} KB',
  megabytes: '{size} MB',
  /** Messages when a file is refused. */
  wrongType: '{name} is not an allowed file type',
  tooLarge: '{name} is larger than {size}',
  tooMany: { one: 'You can attach 1 file', other: 'You can attach up to {count} files' },
});
declare module '../localize.js' { interface CmStrings { messageComposer: typeof strings } }

/** Does `file` match an `accept` list such as `image/*,.pdf`? */
function accepts(file: File, accept: string) {
  if (!accept.trim()) return true;
  const name = file.name.toLowerCase(), type = file.type.toLowerCase();
  return accept.split(',').map((a) => a.trim().toLowerCase()).filter(Boolean).some((a) =>
    a.startsWith('.') ? name.endsWith(a) : a.endsWith('/*') ? type.startsWith(a.slice(0, -1)) : type === a);
}

/** The text box grows with what is typed up to this height (6 lines), then scrolls. */
const MAX_HEIGHT = 144;

/**
 * Writes a message in a conversation or to an assistant: a text box that grows as the merchant types, a Send button
 * and, with `attachable`, a button to attach files (they can also be pasted or dropped in). Enter sends and
 * Shift+Enter starts a new line. While the reply is on its way (`busy`), Send becomes Stop. Put it under a
 * `cm-message-thread`.
 *
 * At the bottom of a phone screen, set `docked`: it sticks to the bottom of its scrolling area, keeps clear of the
 * home indicator (the safe area) and scrolls back into view when the on-screen keyboard opens or changes size.
 * @element cm-message-composer
 * @slot tools - Extra buttons in the toolbar, after the attach button (a template picker, an emoji button).
 * @fires cm-send - When the message is sent with text or files; `detail: { value, files }` (the text trimmed). Cancelable: by default the box is cleared.
 * @fires cm-stop - When Stop is pressed while `busy`: stop the reply.
 * @fires cm-reject - When chosen files are refused for type, size or number. `detail.files` lists them.
 * @csspart box - The bordered box around the files, text and toolbar.
 * @csspart input - The text box.
 * @csspart attachments - The list of files to send.
 * @csspart send - The send (or stop) button.
 */
export class CmMessageComposer extends CmLocalizedElement {
  static shadowRootOptions = { ...LitElement.shadowRootOptions, delegatesFocus: true };
  static properties = {
    label: { string: 'label' },
    placeholder: { string: 'placeholder' },
    value: {},
    disabled: { type: Boolean, reflect: true },
    busy: { type: Boolean, reflect: true },
    docked: { type: Boolean, reflect: true },
    attachable: { type: Boolean, reflect: true },
    accept: {},
    maxSize: { type: Number, attribute: 'max-size' },
    maxFiles: { type: Number, attribute: 'max-files' },
    files: { attribute: false },
    _error: { state: true },
    _over: { state: true },
  };

  /** Accessible name of the text box: "Reply to Asha Rao". Default: the built-in string `label` ("Message"). */
  label!: string;
  /** Text in the empty box. Default: the built-in string `placeholder` ("Write a message"). */
  placeholder!: string;
  /** The text in the box. */
  value = '';
  /** Blocks typing, attaching and sending. */
  disabled = false;
  /** A reply is on its way: Send becomes Stop (`cm-stop`) and Enter doesn't send. The merchant can keep typing. */
  busy = false;
  /**
   * The composer sits at the bottom of the screen (a full-screen chat on a phone): it sticks to the bottom of its
   * scrolling area, adds the screen's bottom safe area (`env(safe-area-inset-bottom)`, with `viewport-fit=cover`)
   * under the box, and keeps the text box in view while the on-screen keyboard opens or resizes.
   */
  docked = false;
  /** Shows the attach button and accepts pasted and dropped files. */
  attachable = false;
  /** Allowed file types, as for a native input: `image/*`, `.pdf,.csv`. Other files are refused. */
  accept = '';
  /** Largest allowed file in bytes; 0 for no limit. */
  maxSize = 0;
  /** Most files in one message; 0 for no limit. */
  maxFiles = 0;
  /** The files to send with the message. Set it to `[]` to clear. */
  files: File[] = [];

  private _error = '';
  private _over = false;
  #id = nextId('cm-message-composer');

  static styles = [
    base,
    css`
      :host { display: block; }
      :host([docked]) { position: sticky; inset-block-end: 0; z-index: 1; background: var(--cm-bg-surface); }
      :host([docked]) .error { padding-block-end: env(safe-area-inset-bottom, 0px); }
      .box {
        display: flex; flex-direction: column; gap: var(--cm-space-4); padding: var(--cm-space-8);
        border: var(--cm-border-1) solid var(--cm-border-input); border-radius: var(--cm-radius-md); background: var(--cm-bg-surface);
      }
      .box:has(textarea:focus-visible) { outline: 2px solid var(--cm-border-strong); outline-offset: 0; border-color: var(--cm-border-strong); }
      .box.over { border-style: dashed; border-color: var(--cm-border-strong); background: var(--cm-bg-hover); }
      :host([disabled]) .box { background: var(--cm-bg-input-filled); }
      textarea {
        display: block; inline-size: 100%; min-block-size: 40px; max-block-size: 144px; margin: 0;
        padding-block: var(--cm-space-8); padding-inline: var(--cm-space-4); resize: none; overflow-y: auto;
        border: 0; background: none; color: var(--cm-text-default);
        font: inherit; font-size: var(--cm-font-size-14); line-height: var(--cm-line-height-14);
      }
      textarea:focus { outline: none; }
      textarea::placeholder { color: var(--cm-text-tertiary); }
      textarea:disabled { color: var(--cm-text-secondary); }
      .bar { display: flex; align-items: center; gap: var(--cm-space-4); }
      .spacer { flex: 1; }
      .tool, .send {
        flex: none; display: inline-flex; align-items: center; justify-content: center; inline-size: 36px; block-size: 36px;
        margin: 0; padding: 0; border: 0; border-radius: var(--cm-radius-sm); background: none; color: var(--cm-icon-selected); cursor: pointer;
      }
      .tool:focus-visible, .send:focus-visible, .remove:focus-visible { ${focusRing} }
      .send { background: var(--cm-action-primary); color: var(--cm-action-primary-text); }
      .send:disabled { background: var(--cm-action-disabled); color: var(--cm-action-disabled-text); cursor: default; }
      .tool:disabled { color: var(--cm-action-disabled-text); cursor: default; }
      @media (hover: hover) {
        .tool:not(:disabled):hover { background: var(--cm-bg-hover); }
        .send:not(:disabled):hover { background: var(--cm-action-primary-hover); }
      }
      .stop { display: block; inline-size: 12px; block-size: 12px; border-radius: var(--cm-radius-xs); background: currentColor; }
      .files { display: flex; flex-wrap: wrap; gap: var(--cm-space-8); margin: 0; padding: var(--cm-space-4); list-style: none; }
      .file {
        display: inline-flex; align-items: center; gap: var(--cm-space-8); max-inline-size: 280px; min-block-size: 36px;
        padding-block: 2px; padding-inline: var(--cm-space-8) 2px;
        border: var(--cm-border-1) solid var(--cm-border-subtle); border-radius: var(--cm-radius-md); background: var(--cm-bg-surface);
        font-size: var(--cm-font-size-13); line-height: var(--cm-line-height-13);
      }
      .file > cm-icon { flex: none; color: var(--cm-icon-selected); }
      .fname { min-width: 0; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
      .fsize { flex: none; font-size: var(--cm-font-size-12); color: var(--cm-text-tertiary); }
      .remove {
        flex: none; display: inline-flex; align-items: center; justify-content: center; inline-size: 28px; block-size: 28px;
        margin: 0; padding: 0; border: 0; border-radius: var(--cm-radius-sm); background: none; color: var(--cm-icon-selected); cursor: pointer;
      }
      @media (hover: hover) { .remove:hover { background: var(--cm-bg-hover); } }
      .error { font-size: var(--cm-font-size-12); line-height: var(--cm-line-height-12); color: var(--cm-text-critical); }
      .error.on { margin-block-start: var(--cm-space-4); }
      .sr { position: absolute; inline-size: 1px; block-size: 1px; overflow: hidden; clip-path: inset(50%); white-space: nowrap; }
      input[type='file'] { display: none; }
      @media (pointer: coarse) {
        .tool, .send { inline-size: 44px; block-size: 44px; }
        .remove { inline-size: 44px; block-size: 44px; margin-block: calc(var(--cm-space-8) * -1); }
      }
    `,
  ];

  get #textarea() { return this.renderRoot?.querySelector('textarea') ?? null; }

  /** There is text or a file to send, and nothing blocks sending. */
  get canSend(): boolean {
    return !this.disabled && !this.busy && (this.value.trim() !== '' || this.files.length > 0);
  }

  /** Sends the message, as if Send was pressed. Does nothing when there is nothing to send, or while `busy` or `disabled`. */
  send() {
    if (!this.canSend) { if (!this.disabled) this.#textarea?.focus(); return; }
    const detail = { value: this.value.trim(), files: [...this.files] };
    const ok = this.dispatchEvent(new CustomEvent('cm-send', { bubbles: true, composed: true, cancelable: true, detail }));
    if (ok) { this.value = ''; this.files = []; this._error = ''; }
  }

  /** Adds files to send, as if they were chosen with the attach button. Refused files fire `cm-reject`. */
  addFiles(list: Iterable<File>) {
    if (this.disabled) return;
    const incoming = [...list];
    const ok: File[] = [], refused: File[] = [];
    let message = '';
    for (const f of incoming) {
      if (!accepts(f, this.accept)) { refused.push(f); message ||= this.t('wrongType', { name: f.name }); continue; }
      if (this.maxSize > 0 && f.size > this.maxSize) {
        refused.push(f);
        message ||= this.t('tooLarge', { name: f.name, size: fileSize(this.maxSize, (k, v) => this.t(k, v), (n, o) => this.formatNumber(n, o)) });
        continue;
      }
      if (this.maxFiles > 0 && this.files.length + ok.length >= this.maxFiles) { refused.push(f); message ||= this.t('tooMany', { count: this.maxFiles }); continue; }
      ok.push(f);
    }
    this._error = message;
    if (ok.length) this.files = [...this.files, ...ok];
    if (refused.length) this.dispatchEvent(new CustomEvent('cm-reject', { bubbles: true, composed: true, detail: { files: refused } }));
  }

  /** Removes one file from the message. */
  removeFile(file: File) {
    this.files = this.files.filter((f) => f !== file);
  }

  protected updated(changed: PropertyValues) {
    if (changed.has('value')) this.#fit();
  }

  connectedCallback() {
    super.connectedCallback();
    // The on-screen keyboard shrinks the visual viewport but, in Safari, not the page: bring the box back into view.
    window.visualViewport?.addEventListener('resize', this.#onViewport);
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    window.visualViewport?.removeEventListener('resize', this.#onViewport);
    cancelAnimationFrame(this.#raf);
  }

  #raf = 0;
  #onViewport = () => {
    if (!this.docked || this.shadowRoot?.activeElement?.localName !== 'textarea') return;
    cancelAnimationFrame(this.#raf);
    this.#raf = requestAnimationFrame(() => this.renderRoot.querySelector('.box')?.scrollIntoView({ block: 'nearest' }));
  };

  /** Grows the text box with its text, up to six lines. */
  #fit() {
    const ta = this.#textarea;
    if (!ta) return;
    ta.style.blockSize = 'auto';
    if (ta.scrollHeight) ta.style.blockSize = `${Math.min(ta.scrollHeight + 2, MAX_HEIGHT)}px`;
  }

  #onInput(e: Event) {
    this.value = (e.target as HTMLTextAreaElement).value;
  }

  #onKey(e: KeyboardEvent) {
    if (e.key !== 'Enter' || e.shiftKey || e.isComposing || e.keyCode === 229) return;
    e.preventDefault();
    this.send();
  }

  #onPaste(e: ClipboardEvent) {
    if (!this.attachable) return;
    const data = e.clipboardData;
    // Some browsers list pasted files only under `items` (kind "file"), not `files`.
    let files: File[] = [...(data?.files ?? [])];
    if (!files.length && data?.items) {
      files = [...data.items].filter((i) => i.kind === 'file').map((i) => i.getAsFile()).filter((f): f is File => !!f);
    }
    if (!files.length) return;
    e.preventDefault();
    this.addFiles(files);
  }

  #dragging(e: DragEvent) {
    return !!this.attachable && !this.disabled && !!e.dataTransfer && [...e.dataTransfer.types].includes('Files');
  }

  #onDrop(e: DragEvent) {
    if (!this.#dragging(e)) return;
    e.preventDefault();
    this._over = false;
    this.addFiles(e.dataTransfer!.files);
  }

  #pick() {
    this.renderRoot.querySelector<HTMLInputElement>('input[type="file"]')?.click();
  }

  #onPicked(e: Event) {
    const input = e.target as HTMLInputElement;
    if (input.files) this.addFiles(input.files);
    input.value = '';
  }

  #remove(file: File) {
    this.removeFile(file);
    this.#textarea?.focus();
  }

  #stop() {
    this.dispatchEvent(new CustomEvent('cm-stop', { bubbles: true, composed: true }));
  }

  render() {
    const size = (n: number) => fileSize(n, (k, v) => this.t(k, v), (x, o) => this.formatNumber(x, o));
    return html`<div class="box ${this._over ? 'over' : ''}" part="box"
        @dragover=${(e: DragEvent) => { if (this.#dragging(e)) { e.preventDefault(); this._over = true; } }}
        @dragleave=${() => { this._over = false; }} @drop=${this.#onDrop}>
      ${this.files.length ? html`<ul class="files" part="attachments" aria-label=${this.t('attachments')}>${this.files.map((f) => html`<li class="file">
        <cm-icon name=${f.type.startsWith('image/') ? 'image' : 'note'} size="16"></cm-icon>
        <span class="fname">${f.name}</span> <span class="fsize">${size(f.size)}</span>
        <button type="button" class="remove" aria-label=${this.t('remove', { name: f.name })} ?disabled=${this.disabled}
          @click=${() => this.#remove(f)}><cm-icon name="close" size="16"></cm-icon></button>
      </li>`)}</ul>` : nothing}
      <textarea part="input" rows="1" aria-label=${this.label} aria-describedby="${this.#id}-hint ${this.#id}-error"
        placeholder=${this.placeholder || nothing} .value=${this.value} ?disabled=${this.disabled}
        @input=${this.#onInput} @keydown=${this.#onKey} @paste=${this.#onPaste}></textarea>
      <div class="bar">
        ${this.attachable ? html`<button type="button" class="tool" part="attach" aria-label=${this.t('attach')} ?disabled=${this.disabled} @click=${this.#pick}>
          <cm-icon name="plus" size="20"></cm-icon></button>
          <input type="file" tabindex="-1" aria-hidden="true" accept=${this.accept || nothing} ?multiple=${this.maxFiles !== 1} @change=${this.#onPicked}>` : nothing}
        <slot name="tools"></slot>
        <span class="spacer"></span>
        ${this.busy
          ? html`<button type="button" class="send" part="send" aria-label=${this.t('stop')} ?disabled=${this.disabled} @click=${this.#stop}><span class="stop"></span></button>`
          : html`<button type="button" class="send" part="send" aria-label=${this.t('send')} ?disabled=${!this.canSend} @click=${() => this.send()}>
            <cm-icon name="send" size="20"></cm-icon></button>`}
      </div>
    </div>
    <span class="sr" id="${this.#id}-hint">${this.t('keyboardHint')}</span>
    <div class="error ${this._error ? 'on' : ''}" part="error" id="${this.#id}-error" role="alert">${this._error || nothing}</div>`;
  }
}
define('cm-message-composer', CmMessageComposer);

declare global { interface HTMLElementTagNameMap { 'cm-message-composer': CmMessageComposer } }
