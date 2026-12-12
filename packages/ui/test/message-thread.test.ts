import { describe, it, expect, beforeAll } from 'vitest';
import { userEvent } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import type { CmMessageThread, CmMessage, CmMessageComposer } from '../src/index.js';

const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
async function mount<T extends HTMLElement>(markup: string, sel: string, width = 640): Promise<T> {
  document.body.innerHTML = `<div style="width:${width}px">${markup}</div>`;
  const el = document.querySelector(sel) as T & { updateComplete: Promise<unknown> };
  await el.updateComplete; await frames(); await el.updateComplete;
  return el;
}
const $ = (el: Element, sel: string) => el.shadowRoot!.querySelector(sel) as HTMLElement;
const $$ = (el: Element, sel: string) => [...el.shadowRoot!.querySelectorAll(sel)] as HTMLElement[];
const settle = async (...els: { updateComplete: Promise<unknown> }[]) => {
  for (let i = 0; i < 3; i++) { for (const e of els) await e.updateComplete; await frames(); }
};

beforeAll(async () => {
  const end = Date.now() + 10_000; // tokens.css waits for its font import in Firefox and WebKit
  while (!getComputedStyle(document.documentElement).getPropertyValue('--cm-action-primary') && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
});

const msgs = (n: number) => Array.from({ length: n }, (_, i) =>
  `<cm-message author="Asha Rao" datetime="2026-12-04T10:${String(10 + i).padStart(2, '0')}" ${i % 2 ? 'variant="outgoing"' : ''}>Message ${i + 1} with enough text to take a line.</cm-message>`).join('');

describe('cm-message-thread', () => {
  it('is a focusable, named log; opens at the newest message', async () => {
    const el = await mount<CmMessageThread>(`<cm-message-thread label="Conversation with Asha Rao" style="height:240px">${msgs(12)}</cm-message-thread>`, 'cm-message-thread');
    await settle(el, ...el.messages);
    const log = $(el, '[part="log"]');
    expect(log.getAttribute('role')).toBe('log');
    expect(log.getAttribute('aria-label')).toBe('Conversation with Asha Rao');
    expect(log.tabIndex).toBe(0);
    expect(el.messages.length).toBe(12);
    expect(log.scrollHeight).toBeGreaterThan(log.clientHeight);
    expect(log.scrollHeight - log.scrollTop - log.clientHeight).toBeLessThan(4);
  });

  it('label defaults to the built-in string', async () => {
    const el = await mount<CmMessageThread>(`<cm-message-thread></cm-message-thread>`, 'cm-message-thread');
    expect(el.label).toBe('Conversation');
    expect($(el, '[role="log"]').getAttribute('aria-label')).toBe('Conversation');
  });

  it('follows new messages at the end; scrolled up, it stays and offers "New messages"', async () => {
    const el = await mount<CmMessageThread>(`<cm-message-thread style="height:240px">${msgs(12)}</cm-message-thread>`, 'cm-message-thread');
    await settle(el, ...el.messages);
    const log = $(el, '.log');
    const add = async (text: string) => {
      const m = document.createElement('cm-message'); m.textContent = text; el.append(m);
      await settle(el, m as CmMessage);
    };
    await add('A new one');
    expect(log.scrollHeight - log.scrollTop - log.clientHeight).toBeLessThan(4);
    expect($(el, '.jump')).toBeNull();
    log.scrollTop = 0; log.dispatchEvent(new Event('scroll'));
    await settle(el);
    await add('Another while reading');
    expect(log.scrollTop).toBe(0);
    const jump = $(el, '.jump');
    expect(jump.textContent!.trim()).toBe('New messages');
    jump.click();
    await settle(el);
    expect(log.scrollHeight - log.scrollTop - log.clientHeight).toBeLessThan(4);
    expect($(el, '.jump')).toBeNull();
    expect(el.shadowRoot!.activeElement).toBe(log);
  });

  it('typing shows dots and a status line with the name', async () => {
    const el = await mount<CmMessageThread>(`<cm-message-thread>${msgs(1)}</cm-message-thread>`, 'cm-message-thread');
    const status = $(el, '[role="status"]');
    expect(status.textContent!.trim()).toBe('');
    el.typing = true; await settle(el);
    await new Promise((r) => setTimeout(r, 450)); await settle(el); // it waits 400 ms before showing
    expect(status.textContent!.trim()).toBe('Typing');
    el.typingName = 'Assistant'; await settle(el);
    expect(status.textContent!.trim()).toBe('Assistant is typing');
    expect($(el, '.dots').getAttribute('aria-hidden')).toBe('true');
  });

  it('shows the empty slot only without messages', async () => {
    const el = await mount<CmMessageThread>(`<cm-message-thread><p slot="empty">Ask about orders</p></cm-message-thread>`, 'cm-message-thread');
    expect($(el, '.empty').hidden).toBe(false);
    const m = document.createElement('cm-message'); m.textContent = 'Hi'; el.append(m);
    await settle(el);
    expect($(el, '.empty').hidden).toBe(true);
  });
});

describe('cm-message', () => {
  it('incoming: avatar, author and time above the bubble; continued hides them and names the author for screen readers', async () => {
    const el = await mount<CmMessageThread>(`<cm-message-thread>
      <cm-message author="Asha Rao" datetime="2026-12-04T10:42" time="10:42">Is my order on its way?</cm-message>
      <cm-message author="Asha Rao" continued>It was due today.</cm-message></cm-message-thread>`, 'cm-message-thread');
    const [a, b] = el.messages; await settle(a, b);
    expect($(a, 'cm-avatar')).not.toBeNull();
    expect($(a, '.author').textContent).toBe('Asha Rao');
    expect($(a, 'time').getAttribute('datetime')).toBe('2026-12-04T10:42');
    expect($(a, 'time').textContent).toBe('10:42');
    expect($(a, '.sr')).toBeNull();
    expect($(b, '.meta')).toBeNull();
    expect($(b, 'cm-avatar')).toBeNull();
    expect($(b, '.sr').textContent).toBe('Asha Rao: ');
  });

  it('outgoing sits at the end; "You" for screen readers; failed shows Retry that fires cm-retry', async () => {
    const el = await mount<CmMessage>(`<cm-message variant="outgoing" status="failed">Yes, it ships today.</cm-message>`, 'cm-message');
    expect($(el, 'cm-avatar')).toBeNull();
    expect($(el, '.sr').textContent).toBe('You: ');
    const bubble = $(el, '.bubble').getBoundingClientRect();
    expect(Math.round(bubble.right)).toBe(Math.round(el.getBoundingClientRect().right));
    expect($(el, '.status').textContent).toContain('Not sent');
    let fired = 0;
    el.addEventListener('cm-retry', () => fired++);
    const retry = $(el, '.retry');
    expect(retry.localName).toBe('button');
    retry.focus();
    await userEvent.keyboard('{Enter}');
    expect(fired).toBe(1);
    el.status = 'sending'; await settle(el);
    expect($(el, '.status').textContent).toBe('Sending');
    expect($(el, '.retry')).toBeNull();
  });

  it('lists attachments as links with sizes', async () => {
    const el = await mount<CmMessage>(`<cm-message author="Asha Rao" attachments='[{"name":"invoice.pdf","href":"#invoice","size":245760},{"name":"photo.jpg","type":"image/jpeg","size":2097152},{"bad":1}]'>Here you go</cm-message>`, 'cm-message');
    const list = $(el, 'ul');
    expect(list.getAttribute('aria-label')).toBe('Attachments');
    const items = $$(el, 'li');
    expect(items.length).toBe(2);
    expect(items[0].querySelector('a')!.getAttribute('href')).toBe('#invoice');
    expect(items[0].textContent!.replace(/\s+/g, ' ').trim()).toBe('invoice.pdf 240 KB');
    expect(items[1].querySelector('a')).toBeNull();
    expect(items[1].querySelector('cm-icon')!.getAttribute('name')).toBe('image');
    expect(items[1].textContent!.replace(/\s+/g, ' ').trim()).toBe('photo.jpg 2 MB');
    expect($(el, '.bubble').hidden).toBe(false);
  });

  it('a message that is only a file has no bubble', async () => {
    const el = await mount<CmMessage>(`<cm-message variant="outgoing" attachments='[{"name":"slip.pdf"}]'></cm-message>`, 'cm-message');
    await settle(el);
    expect($(el, '.bubble').hidden).toBe(true);
    expect($(el, '.sr').textContent).toBe('You: ');
    el.textContent = 'Now with text'; await settle(el);
    expect($(el, '.bubble').hidden).toBe(false);
  });

  it('system messages are a centred line without a bubble', async () => {
    const el = await mount<CmMessage>(`<cm-message variant="system">Asha joined the conversation</cm-message>`, 'cm-message');
    expect($(el, '.bubble')).toBeNull();
    expect(getComputedStyle($(el, '.system')).textAlign).toBe('center');
  });
});

const fileOf = (name: string, size: number, type = 'application/pdf') => new File([new Uint8Array(size)], name, { type });

describe('cm-message-composer', () => {
  it('a named text box with the keyboard hint; Send is disabled until there is text', async () => {
    const el = await mount<CmMessageComposer>(`<cm-message-composer></cm-message-composer>`, 'cm-message-composer');
    const ta = $(el, 'textarea') as HTMLTextAreaElement;
    expect(ta.getAttribute('aria-label')).toBe('Message');
    expect(ta.placeholder).toBe('Write a message');
    const hintId = ta.getAttribute('aria-describedby')!.split(' ')[0];
    expect(el.shadowRoot!.getElementById(hintId)!.textContent).toBe('Enter to send, Shift+Enter for a new line');
    const send = $(el, '[part="send"]') as HTMLButtonElement;
    expect(send.getAttribute('aria-label')).toBe('Send');
    expect(send.disabled).toBe(true);
    expect($(el, '[part="attach"]')).toBeNull();
  });

  it('Enter sends the trimmed text and clears; Shift+Enter is a new line', async () => {
    const el = await mount<CmMessageComposer>(`<cm-message-composer></cm-message-composer>`, 'cm-message-composer');
    const sent: { value: string; files: File[] }[] = [];
    el.addEventListener('cm-send', (e) => sent.push((e as CustomEvent).detail));
    el.focus();
    expect(el.shadowRoot!.activeElement).toBe($(el, 'textarea'));
    await userEvent.keyboard('Hello{Shift>}{Enter}{/Shift}there  ');
    await settle(el);
    expect(el.value).toBe('Hello\nthere  ');
    expect(($(el, '[part="send"]') as HTMLButtonElement).disabled).toBe(false);
    await userEvent.keyboard('{Enter}');
    await settle(el);
    expect(sent).toEqual([{ value: 'Hello\nthere', files: [] }]);
    expect(el.value).toBe('');
    expect(($(el, 'textarea') as HTMLTextAreaElement).value).toBe('');
  });

  it('the text box grows with its text, up to six lines', async () => {
    const el = await mount<CmMessageComposer>(`<cm-message-composer></cm-message-composer>`, 'cm-message-composer');
    const ta = $(el, 'textarea');
    const h0 = ta.getBoundingClientRect().height;
    el.value = 'one\ntwo\nthree'; await settle(el);
    const h3 = ta.getBoundingClientRect().height;
    expect(h3).toBeGreaterThan(h0);
    el.value = Array.from({ length: 20 }, (_, i) => `line ${i}`).join('\n'); await settle(el);
    expect(ta.getBoundingClientRect().height).toBeLessThanOrEqual(144);
  });

  it('cancelling cm-send keeps the text; Enter does nothing while busy, and Stop fires cm-stop', async () => {
    const el = await mount<CmMessageComposer>(`<cm-message-composer value="Draft"></cm-message-composer>`, 'cm-message-composer');
    el.addEventListener('cm-send', (e) => e.preventDefault(), { once: true });
    el.send(); await settle(el);
    expect(el.value).toBe('Draft');
    el.busy = true; await settle(el);
    let sends = 0, stops = 0;
    el.addEventListener('cm-send', () => sends++);
    el.addEventListener('cm-stop', () => stops++);
    el.focus();
    await userEvent.keyboard('{Enter}');
    expect(sends).toBe(0);
    const stop = $(el, '[part="send"]') as HTMLButtonElement;
    expect(stop.getAttribute('aria-label')).toBe('Stop');
    stop.click();
    expect(stops).toBe(1);
  });

  it('attachments: added files are listed with remove buttons and sent with the text', async () => {
    const el = await mount<CmMessageComposer>(`<cm-message-composer attachable></cm-message-composer>`, 'cm-message-composer');
    const attach = $(el, '[part="attach"]');
    expect(attach.getAttribute('aria-label')).toBe('Attach files');
    const input = $(el, 'input[type="file"]') as HTMLInputElement;
    expect(input.multiple).toBe(true);
    const a = fileOf('invoice.pdf', 2048), b = fileOf('photo.png', 1024, 'image/png');
    el.addFiles([a, b]); await settle(el);
    expect($(el, 'ul').getAttribute('aria-label')).toBe('Files to send');
    const removes = $$(el, '.remove');
    expect(removes.map((r) => r.getAttribute('aria-label'))).toEqual(['Remove invoice.pdf', 'Remove photo.png']);
    expect(($(el, '[part="send"]') as HTMLButtonElement).disabled).toBe(false);
    removes[0].click(); await settle(el);
    expect(el.files).toEqual([b]);
    expect(el.shadowRoot!.activeElement).toBe($(el, 'textarea'));
    let detail: { value: string; files: File[] } | undefined;
    el.addEventListener('cm-send', (e) => { detail = (e as CustomEvent).detail; });
    ($(el, '[part="send"]') as HTMLButtonElement).click(); await settle(el);
    expect(detail).toEqual({ value: '', files: [b] });
    expect(el.files).toEqual([]);
  });

  it('refuses files by type, size and number with a message and cm-reject', async () => {
    const el = await mount<CmMessageComposer>(`<cm-message-composer attachable accept=".pdf,image/*" max-size="4096" max-files="2"></cm-message-composer>`, 'cm-message-composer');
    const rejected: File[][] = [];
    el.addEventListener('cm-reject', (e) => rejected.push((e as CustomEvent).detail.files));
    const csv = fileOf('list.csv', 10, 'text/csv');
    el.addFiles([csv]); await settle(el);
    expect(rejected).toEqual([[csv]]);
    const alert = $(el, '[role="alert"]');
    expect(alert.textContent).toBe('list.csv is not an allowed file type');
    expect($(el, 'textarea').getAttribute('aria-describedby')).toContain(alert.id);
    const big = fileOf('big.pdf', 10_000);
    el.addFiles([big]); await settle(el);
    expect(alert.textContent).toBe('big.pdf is larger than 4 KB');
    const f = [fileOf('a.pdf', 10), fileOf('b.pdf', 10), fileOf('c.pdf', 10)];
    el.addFiles(f); await settle(el);
    expect(el.files).toEqual(f.slice(0, 2));
    expect(alert.textContent).toBe('You can attach up to 2 files');
  });

  it('pasted files are attached', async () => {
    const el = await mount<CmMessageComposer>(`<cm-message-composer attachable></cm-message-composer>`, 'cm-message-composer');
    const dt = new DataTransfer();
    dt.items.add(fileOf('shot.png', 100, 'image/png'));
    // Firefox's ClipboardEvent constructor drops files from `clipboardData`, so the clipboard is attached to the
    // event directly; a real paste carries its files in every browser.
    const paste = new Event('paste', { bubbles: true, cancelable: true });
    Object.defineProperty(paste, 'clipboardData', { value: dt });
    $(el, 'textarea').dispatchEvent(paste);
    expect(paste.defaultPrevented).toBe(true);
    await settle(el);
    expect(el.files.map((f) => f.name)).toEqual(['shot.png']);
  });

  it('disabled blocks typing, attaching and sending; inside a form Enter never submits it', async () => {
    const el = await mount<CmMessageComposer>(`<form><cm-message-composer attachable value="Hi" disabled></cm-message-composer></form>`, 'cm-message-composer');
    expect(($(el, 'textarea') as HTMLTextAreaElement).disabled).toBe(true);
    expect(($(el, '[part="attach"]') as HTMLButtonElement).disabled).toBe(true);
    expect(($(el, '[part="send"]') as HTMLButtonElement).disabled).toBe(true);
    let sends = 0, submits = 0;
    el.addEventListener('cm-send', () => sends++);
    const form = document.querySelector('form')!;
    form.addEventListener('submit', (e) => { e.preventDefault(); submits++; });
    el.send();
    expect(sends).toBe(0);
    el.disabled = false; await settle(el);
    el.focus();
    await userEvent.keyboard('{Enter}');
    expect(sends).toBe(1);
    expect(submits).toBe(0);
    expect([...el.shadowRoot!.querySelectorAll('button')].every((b) => b.type === 'button')).toBe(true);
  });
});
