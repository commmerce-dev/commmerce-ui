import { describe, it, expect, beforeAll, vi } from 'vitest';
import { userEvent } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import type { CmMessageThread, CmMessage, CmMessageActivity, CmConfirmation, CmMessageComposer } from '../src/index.js';

// Assistant and agent behaviour for the conversation components: quiet streaming, stopped and failed states, agent
// action lines, confirmations, the typing line's timing and the docked composer.

const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
async function mount<T extends HTMLElement>(markup: string, sel: string, width = 640): Promise<T> {
  document.body.innerHTML = `<div style="width:${width}px">${markup}</div>`;
  const el = document.querySelector(sel) as T & { updateComplete: Promise<unknown> };
  await el.updateComplete; await frames(); await el.updateComplete;
  return el;
}
const $ = (el: Element, sel: string) => el.shadowRoot!.querySelector(sel) as HTMLElement;
const settle = async (...els: { updateComplete: Promise<unknown> }[]) => {
  for (let i = 0; i < 3; i++) { for (const e of els) await e.updateComplete; await frames(); }
};
/** What a component's own polite live region says now. */
const spoken = (el: Element) => el.shadowRoot!.querySelector('[aria-live="polite"]')?.textContent?.trim() ?? '';
/** Empties it, so the next check sees only what is said after this. */
const hush = async (el: Element) => { (el as unknown as { _said: string })._said = ''; await (el as unknown as { updateComplete: Promise<unknown> }).updateComplete; };

beforeAll(async () => {
  const end = Date.now() + 10_000; // tokens.css waits for its font import in Firefox and WebKit
  while (!getComputedStyle(document.documentElement).getPropertyValue('--cm-action-primary') && Date.now() < end) await wait(20);
});

const history = (n: number) => Array.from({ length: n }, (_, i) =>
  `<cm-message author="Asha Rao" ${i % 2 ? 'variant="outgoing"' : ''}>Message ${i + 1} with enough text to take a line.</cm-message>`).join('');

function message(attrs: Partial<CmMessage>, text: string) {
  const m = document.createElement('cm-message');
  Object.assign(m, attrs);
  m.textContent = text;
  return m;
}

describe('cm-message-thread: screen readers hear each message once', () => {
  it('the log is not a live region; messages already there are not read out', async () => {
    const el = await mount<CmMessageThread>(`<cm-message-thread>${history(3)}</cm-message-thread>`, 'cm-message-thread');
    await settle(el, ...el.messages);
    const log = $(el, '[part="log"]');
    expect(log.getAttribute('role')).toBe('log');
    expect(log.getAttribute('aria-live')).toBe('off');
    expect(log.hasAttribute('aria-busy')).toBe(false);
    await wait(80);
    expect(spoken(el)).toBe('');
  });

  it('a new message from someone else is read with its author; the merchant\'s own is not', async () => {
    const el = await mount<CmMessageThread>(`<cm-message-thread>${history(2)}</cm-message-thread>`, 'cm-message-thread');
    await hush(el);
    const m = message({ author: 'Asha Rao' }, 'Is it on its way?');
    m.innerHTML += '<cm-button slot="actions">Copy</cm-button>';
    el.append(m);
    await settle(el, m); await wait(80);
    expect(spoken(el)).toBe('Asha Rao: Is it on its way?');
    await hush(el);
    const mine = message({ variant: 'outgoing' }, 'Yes, today.');
    el.append(mine);
    await settle(el, mine); await wait(80);
    expect(spoken(el)).toBe('');
  });

  it('a streaming answer is quiet while it grows, busy, and read once in full when it finishes', async () => {
    const el = await mount<CmMessageThread>(`<cm-message-thread>${history(2)}</cm-message-thread>`, 'cm-message-thread');
    await hush(el);
    const m = message({ author: 'Assistant', streaming: true }, 'Your best');
    el.append(m);
    await settle(el, m); await wait(80);
    expect(spoken(el)).toBe('');
    expect($(el, '[part="log"]').getAttribute('aria-busy')).toBe('true');
    m.textContent = 'Your best seller last week was the cotton kurta.';
    await settle(el, m); await wait(80);
    expect(spoken(el)).toBe('');
    m.streaming = false;
    await settle(el, m); await wait(80);
    expect(spoken(el)).toBe('Assistant: Your best seller last week was the cotton kurta.');
    expect($(el, '[part="log"]').hasAttribute('aria-busy')).toBe(false);
  });

  it('a stopped answer is read with "Stopped"; a failure is read with its reason', async () => {
    const el = await mount<CmMessageThread>(`<cm-message-thread>${history(2)}</cm-message-thread>`, 'cm-message-thread');
    const m = message({ author: 'Assistant', streaming: true }, 'Here is a draft');
    el.append(m);
    await settle(el, m);
    await hush(el);
    m.streaming = false; m.status = 'stopped';
    await settle(el, m); await wait(80);
    expect(spoken(el)).toBe('Assistant: Here is a draft. Stopped');
    await hush(el);
    const mine = message({ variant: 'outgoing', status: 'sending' }, 'Restock 20');
    el.append(mine);
    await settle(el, mine);
    mine.reason = 'network'; mine.status = 'failed';
    await settle(el, mine); await wait(80);
    expect(spoken(el)).toBe('Not sent. Check your connection and try again.');
  });

  it('its live region is visually hidden; text said within 50 ms is queued, and emptied after 3 s', async () => {
    const el = await mount<CmMessageThread>(`<cm-message-thread>${history(1)}</cm-message-thread>`, 'cm-message-thread');
    const region = el.shadowRoot!.querySelector('[aria-live="polite"]')!;
    expect(region.getBoundingClientRect().width).toBeLessThanOrEqual(1);
    const m = message({ author: 'Assistant', streaming: true }, 'Done.');
    el.append(m); await settle(el, m);
    m.streaming = false;
    await m.updateComplete; await new Promise((r) => setTimeout(r)); // the thread hears it, then within 50 ms...
    const c = document.createElement('cm-confirmation');
    Object.assign(c, { heading: 'Email 40 customers' });
    el.append(c);
    await settle(el, m, c); await wait(80);
    expect(spoken(el)).toBe('Assistant: Done. Waiting for your answer: Email 40 customers');
    await wait(3000); await settle(el);
    expect(spoken(el)).toBe('');
  });

  it('a page of older messages loading at once is not read out', async () => {
    const el = await mount<CmMessageThread>(`<cm-message-thread></cm-message-thread>`, 'cm-message-thread');
    await hush(el);
    el.insertAdjacentHTML('beforeend', history(8).replaceAll('variant="outgoing"', ''));
    await settle(el, ...el.messages); await wait(80);
    expect(spoken(el)).toBe('');
  });

  it('scrolled up, an answer that grows offers "New messages"', async () => {
    const el = await mount<CmMessageThread>(`<cm-message-thread style="height:240px">${history(12)}</cm-message-thread>`, 'cm-message-thread');
    await settle(el, ...el.messages);
    const m = message({ author: 'Assistant', streaming: true }, 'Starting.');
    el.append(m);
    await settle(el, m);
    const log = $(el, '.log');
    log.scrollTop = 0; log.dispatchEvent(new Event('scroll'));
    await settle(el);
    expect($(el, '.jump')).toBeNull();
    m.innerHTML = '<p>Line one of a long answer.</p><p>Line two.</p><p>Line three.</p><p>Line four.</p>';
    await settle(el, m); await frames();
    expect(log.scrollTop).toBe(0);
    expect($(el, '.jump')).not.toBeNull();
  });
});

describe('cm-message-thread: typing line timing', () => {
  it('waits 400 ms before it shows, and once shown stays at least 600 ms', async () => {
    const el = await mount<CmMessageThread>(`<cm-message-thread typing-name="Assistant">${history(1)}</cm-message-thread>`, 'cm-message-thread');
    const status = $(el, '[role="status"]');
    el.typing = true; await settle(el);
    expect(status.textContent!.trim()).toBe('');
    el.typing = false; await settle(el); await wait(450);
    expect(status.textContent!.trim()).toBe(''); // a quick reply never flashes it
    el.typing = true; await wait(450); await settle(el);
    expect(status.textContent!.trim()).toBe('Assistant is typing');
    el.typing = false; await settle(el);
    expect(status.textContent!.trim()).toBe('Assistant is typing');
    await wait(650); await settle(el);
    expect(status.textContent!.trim()).toBe('');
  });

  it('moved to another place while typing, the line comes back', async () => {
    const el = await mount<CmMessageThread>(`<cm-message-thread typing>${history(1)}</cm-message-thread>`, 'cm-message-thread');
    await wait(450); await settle(el);
    expect($(el, '[role="status"]').textContent!.trim()).toBe('Typing');
    document.body.append(el);
    await wait(450); await settle(el);
    expect($(el, '[role="status"]').textContent!.trim()).toBe('Typing');
  });
});

describe('cm-message: stopped and failed', () => {
  it('stopped says so in words, without Retry and not in red', async () => {
    const el = await mount<CmMessage>(`<cm-message author="Assistant" status="stopped">Here is a dra</cm-message>`, 'cm-message');
    const s = $(el, '.status');
    expect(s.textContent!.trim()).toBe('Stopped');
    expect(s.classList.contains('failed')).toBe(false);
    expect($(el, '.retry')).toBeNull();
  });

  it('a failed answer says it couldn\'t finish; the reason adds what to do', async () => {
    const el = await mount<CmMessage>(`<cm-message author="Assistant" status="failed" reason="rate-limit">Your best</cm-message>`, 'cm-message');
    expect($(el, '.status').textContent!.replace(/\s+/g, ' ')).toContain('Couldn\'t finish this reply');
    expect($(el, '.status').textContent).toContain('Too many requests right now. Try again in a minute.');
    expect($(el, '.retry')).not.toBeNull();
    expect(el.statusText()).toBe('Couldn\'t finish this reply. Too many requests right now. Try again in a minute.');
  });

  it('Retry is not offered where sending again cannot work', async () => {
    const el = await mount<CmMessage>(`<cm-message variant="outgoing" status="failed" reason="too-long">A very long message</cm-message>`, 'cm-message');
    expect($(el, '.retry')).toBeNull();
    expect($(el, '.status').textContent).toContain('Too long to handle.');
    el.reason = 'blocked'; await settle(el);
    expect($(el, '.retry')).toBeNull();
    expect($(el, '.status').textContent).toContain('Blocked by the content rules.');
    el.reason = 'network'; await settle(el);
    expect($(el, '.retry')).not.toBeNull();
  });

  it('technical detail sits behind a "Details" disclosure, only when given', async () => {
    const el = await mount<CmMessage>(`<cm-message variant="outgoing" status="failed">Hi</cm-message>`, 'cm-message');
    await settle(el);
    expect($(el, '.detail').hidden).toBe(true);
    el.insertAdjacentHTML('beforeend', '<span slot="detail">Error 503 · request 7f3a</span>');
    await settle(el);
    const d = $(el, '.detail') as HTMLDetailsElement;
    expect(d.hidden).toBe(false);
    expect(d.open).toBe(false);
    expect(d.querySelector('summary')!.textContent).toBe('Details');
  });
});

describe('cm-message-activity', () => {
  it('a line without details is not a button; its state is read after the label', async () => {
    const el = await mount<CmMessageActivity>(`<cm-message-activity label="Looked up 3 orders"></cm-message-activity>`, 'cm-message-activity');
    const row = $(el, '[part="row"]');
    expect(row.localName).toBe('div');
    expect(row.textContent!.replace(/\s+/g, ' ').trim()).toBe('Looked up 3 orders: Done');
    expect(el.statusText()).toBe('Looked up 3 orders: Done');
  });

  it('with details, the line is a button that shows them', async () => {
    const el = await mount<CmMessageActivity>(`<cm-message-activity label="Changed 2 prices"><ul><li>Cotton kurta: ₹899 → ₹849</li></ul></cm-message-activity>`, 'cm-message-activity');
    await settle(el);
    const row = $(el, '[part="row"]');
    expect(row.localName).toBe('button');
    expect(row.getAttribute('aria-expanded')).toBe('false');
    expect($(el, '.details').hidden).toBe(true);
    row.focus();
    await userEvent.keyboard('{Enter}');
    await settle(el);
    expect(row.getAttribute('aria-expanded')).toBe('true');
    expect($(el, '.details').hidden).toBe(false);
    expect(row.getAttribute('aria-controls')).toBe($(el, '.details').id);
  });

  it('failed and cancelled are shown in words; running shows a spinner', async () => {
    const el = await mount<CmMessageActivity>(`<cm-message-activity label="Emailing 40 customers" state="running"></cm-message-activity>`, 'cm-message-activity');
    expect($(el, 'cm-spinner')).not.toBeNull();
    el.state = 'cancelled'; await settle(el);
    expect($(el, '.word').textContent).toContain('Cancelled');
    el.state = 'failed'; await settle(el);
    expect($(el, '.word').textContent).toContain('Failed');
  });

  it('in a thread, a line that fails is read out', async () => {
    const el = await mount<CmMessageThread>(`<cm-message-thread>${history(1)}<cm-message-activity label="Looking up orders" state="running"></cm-message-activity></cm-message-thread>`, 'cm-message-thread');
    const a = el.querySelector('cm-message-activity')!;
    await settle(el, a);
    await hush(el);
    a.state = 'failed';
    await settle(el, a); await wait(80);
    expect(spoken(el)).toBe('Looking up orders: Failed');
  });
});

describe('cm-confirmation', () => {
  const card = `<cm-confirmation heading="Refund ₹1,250 to Asha Rao" reason="Her parcel arrived damaged."><ul><li>Order #1042</li></ul></cm-confirmation>`;

  it('a group named by what will happen, the reason above Allow and Deny', async () => {
    const el = await mount<CmConfirmation>(card, 'cm-confirmation');
    await settle(el);
    const group = $(el, '[role="group"]');
    expect(group.getAttribute('aria-labelledby')).toBe($(el, '.heading').id);
    expect($(el, '.heading').textContent).toBe('Refund ₹1,250 to Asha Rao');
    expect($(el, '.reason').textContent).toBe('Why: Her parcel arrived damaged.');
    const [allow, deny] = [...el.shadowRoot!.querySelectorAll('cm-button')];
    expect(allow.textContent).toBe('Allow');
    expect(deny.textContent).toBe('Deny');
    expect($(el, '.reason').compareDocumentPosition(allow) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it('Allow fires cm-allow, leaves a record in words and moves focus to it', async () => {
    const el = await mount<CmConfirmation>(card, 'cm-confirmation');
    const fired = vi.fn();
    el.addEventListener('cm-allow', fired);
    const allow = el.shadowRoot!.querySelector('cm-button')!;
    await (allow as unknown as { updateComplete: Promise<unknown> }).updateComplete;
    allow.shadowRoot!.querySelector('button')!.focus();
    await userEvent.keyboard('{Enter}');
    await settle(el);
    expect(fired).toHaveBeenCalledTimes(1);
    expect(el.state).toBe('allowed');
    expect(el.shadowRoot!.querySelector('cm-button')).toBeNull();
    const out = $(el, '.outcome');
    expect(out.textContent!.replace(/\s+/g, ' ').trim()).toBe('Allowed');
    expect(el.shadowRoot!.activeElement).toBe(out);
    el.allow(); el.deny();
    expect(fired).toHaveBeenCalledTimes(1); // decided once
  });

  it('a prevented cm-deny keeps it open; busy blocks both buttons, with the spinner on the one pressed', async () => {
    const el = await mount<CmConfirmation>(card, 'cm-confirmation');
    el.addEventListener('cm-deny', (e) => e.preventDefault());
    el.deny(); await settle(el);
    expect(el.state).toBe('pending');
    el.busy = true; await settle(el);
    const [allow, deny] = [...el.shadowRoot!.querySelectorAll('cm-button')] as (HTMLElement & { loading: boolean; disabled: boolean })[];
    expect(deny.loading).toBe(true);
    expect(allow.disabled).toBe(true);
    const fired = vi.fn();
    el.addEventListener('cm-allow', fired);
    el.allow();
    expect(fired).not.toHaveBeenCalled();
  });

  it('a decision set by the app is announced; denied is shown in words with a note', async () => {
    const el = await mount<CmConfirmation>(card, 'cm-confirmation');
    await hush(el);
    el.note = 'by Ravi at 10:42';
    el.state = 'denied'; await settle(el); await wait(80);
    expect($(el, '.outcome').textContent!.replace(/\s+/g, ' ').trim()).toBe('Denied by Ravi at 10:42');
    expect(spoken(el)).toBe('Refund ₹1,250 to Asha Rao: Denied, by Ravi at 10:42');
  });

  it('prevented, then decided by the app: focus still moves to the record; the pressed button keeps focus while busy', async () => {
    const el = await mount<CmConfirmation>(card, 'cm-confirmation');
    el.addEventListener('cm-deny', (e) => { e.preventDefault(); el.busy = true; });
    const deny = el.shadowRoot!.querySelectorAll('cm-button')[1] as HTMLElement & { loading: boolean; disabled: boolean; updateComplete: Promise<unknown> };
    await deny.updateComplete;
    const inner = deny.shadowRoot!.querySelector('button')!;
    inner.focus();
    await userEvent.keyboard('{Enter}');
    await settle(el); await deny.updateComplete;
    expect(el.state).toBe('pending');
    expect(deny.loading).toBe(true);
    expect(deny.disabled).toBe(false);
    expect(deny.shadowRoot!.activeElement).toBe(inner);
    el.busy = false; el.state = 'denied';
    await settle(el);
    expect(el.shadowRoot!.activeElement).toBe($(el, '.outcome'));
  });

  it('an unknown state is read as pending, never as allowed', async () => {
    const el = await mount<CmConfirmation>(`<cm-confirmation heading="Refund ₹1,250" state="approved"></cm-confirmation>`, 'cm-confirmation');
    expect(el.shadowRoot!.querySelectorAll('cm-button').length).toBe(2);
    expect($(el, '.outcome')).toBeNull();
    expect(el.statusText()).toBe('Waiting for your answer: Refund ₹1,250');
    el.allow(); await settle(el);
    expect(el.state).toBe('allowed'); // its buttons work
  });

  it('added at the end of a thread, it is read out with its reason', async () => {
    const thread = await mount<CmMessageThread>(`<cm-message-thread>${history(1)}</cm-message-thread>`, 'cm-message-thread');
    await hush(thread);
    const c = document.createElement('cm-confirmation');
    Object.assign(c, { heading: 'Email 40 customers', reason: 'You asked to tell them.' });
    thread.append(c);
    await settle(thread, c); await wait(80);
    expect(spoken(thread)).toBe('Waiting for your answer: Email 40 customers. Why: You asked to tell them.');
    await hush(thread);
    c.state = 'denied';
    await settle(thread, c); await wait(80);
    expect(spoken(c)).toBe('Email 40 customers: Denied'); // said once, by the box
    expect(spoken(thread)).toBe('');
  });

  it('labels are strings and can be renamed', async () => {
    const el = await mount<CmConfirmation>(`<cm-confirmation heading="Email 40 customers" allow-label="Send email" deny-label="Don't send"></cm-confirmation>`, 'cm-confirmation');
    const [allow, deny] = [...el.shadowRoot!.querySelectorAll('cm-button')];
    expect(allow.textContent).toBe('Send email');
    expect(deny.textContent).toBe('Don\'t send');
    expect($(el, '.reason')).toBeNull();
  });
});

describe('cm-message-composer: docked', () => {
  it('sticks to the bottom and brings the box back into view when the keyboard resizes the viewport', async () => {
    const el = await mount<CmMessageComposer>(`<cm-message-composer docked></cm-message-composer>`, 'cm-message-composer');
    expect(getComputedStyle(el).position).toBe('sticky');
    const box = $(el, '.box');
    const spy = vi.spyOn(box, 'scrollIntoView');
    window.visualViewport!.dispatchEvent(new Event('resize'));
    await frames();
    expect(spy).not.toHaveBeenCalled(); // only while the merchant is typing
    $(el, 'textarea').focus();
    window.visualViewport!.dispatchEvent(new Event('resize'));
    await frames();
    expect(spy).toHaveBeenCalledWith({ block: 'nearest' });
    el.docked = false; await settle(el);
    spy.mockClear();
    window.visualViewport!.dispatchEvent(new Event('resize'));
    await frames();
    expect(spy).not.toHaveBeenCalled();
  });
});
