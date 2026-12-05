// cm-action-menu `highlight-on-open="keyboard"`: a menu opened with a mouse, pen or touch shows no highlighted
// (active, focused) first choice; only a keyboard opening does. Opt-in: the default `always` keeps today's behaviour.
import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import { userEvent } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import type { CmActionMenu } from '../src/index.js';

const frames = (n = 2) => new Promise((r) => { const f = () => (--n ? requestAnimationFrame(f) : r(null)); requestAnimationFrame(f); });
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const mount = async <T extends HTMLElement>(markup: string): Promise<T> => {
  document.body.innerHTML = `<div id="box" style="width:480px;padding:8px">${markup}</div>`;
  const root = document.getElementById('box')!;
  const done = () => Promise.all([...root.querySelectorAll('*')].map((c) => (c as any).updateComplete));
  await done(); await frames(); await done();
  return root.firstElementChild as T;
};
const settle = async (el: CmActionMenu) => { await el.updateComplete; await frames(); await el.updateComplete; };
const deepActive = () => { let a = document.activeElement; while (a?.shadowRoot?.activeElement) a = a.shadowRoot.activeElement; return a; };
const sr = (el: Element) => el.shadowRoot!;
const active = (el: Element) => [...sr(el).querySelectorAll('.item.active')] as HTMLElement[];
const items = (el: Element) => [...sr(el).querySelectorAll('.item')] as HTMLElement[];
const trigger = (el: Element) => sr(el).querySelector('.trigger') as HTMLButtonElement;
const menuEl = (el: Element) => sr(el).querySelector('[role="menu"]') as HTMLElement;

beforeAll(async () => {
  const end = Date.now() + 10_000;
  while (!getComputedStyle(document.documentElement).getPropertyValue('--cm-space-24') && Date.now() < end) await wait(20);
});
beforeEach(() => { document.body.innerHTML = ''; });

const markup = (attr = '') => `<cm-action-menu trigger-label="Add" ${attr}>
  <cm-menu-item value="product">Add product</cm-menu-item>
  <cm-menu-item value="category" disabled>Add category</cm-menu-item>
  <cm-menu-item value="customer">Add customer</cm-menu-item>
  <cm-menu-item value="order">Add order</cm-menu-item>
</cm-action-menu>`;

describe('cm-action-menu highlight-on-open', () => {
  it('defaults to always: a pointer click highlights and focuses the first choice; no tabindex on the menu', async () => {
    const el = await mount<CmActionMenu>(markup());
    expect(el.highlightOnOpen).toBe('always');
    expect(menuEl(el).hasAttribute('tabindex')).toBe(false);
    await userEvent.click(trigger(el)); await settle(el);
    expect(el.open).toBe(true);
    expect(active(el)).toEqual([items(el)[0]]);
    expect(deepActive()).toBe(items(el)[0]);
  });

  it('reads the attribute', async () => {
    const el = await mount<CmActionMenu>(markup('highlight-on-open="keyboard"'));
    expect(el.highlightOnOpen).toBe('keyboard');
    expect(menuEl(el).getAttribute('tabindex')).toBe('-1');
  });

  it('keyboard: a pointer click opens with nothing highlighted and focus on the menu', async () => {
    const el = await mount<CmActionMenu>(markup('highlight-on-open="keyboard"'));
    const toggles: boolean[] = [];
    el.addEventListener('cm-toggle', (e) => toggles.push((e as CustomEvent).detail.open));
    await userEvent.click(trigger(el)); await settle(el);
    expect(el.open).toBe(true);
    expect(toggles).toEqual([true]);
    expect(active(el)).toEqual([]);
    expect(deepActive()).toBe(menuEl(el));
    expect(trigger(el).getAttribute('aria-expanded')).toBe('true');
  });

  it('keyboard: after a pointer opening, ↓ starts at the first choice and ↑ at the last', async () => {
    const el = await mount<CmActionMenu>(markup('highlight-on-open="keyboard"'));
    await userEvent.click(trigger(el)); await settle(el);
    await userEvent.keyboard('{ArrowDown}'); await settle(el);
    expect(active(el)).toEqual([items(el)[0]]);
    expect(deepActive()).toBe(items(el)[0]);
    await userEvent.keyboard('{ArrowDown}'); await settle(el);
    expect(deepActive()).toBe(items(el)[2]); // the disabled choice is skipped
    await userEvent.keyboard('{Escape}'); await settle(el);
    expect(el.open).toBe(false);
    expect(deepActive()).toBe(trigger(el));

    await userEvent.click(trigger(el)); await settle(el);
    expect(active(el)).toEqual([]);
    await userEvent.keyboard('{ArrowUp}'); await settle(el);
    expect(deepActive()).toBe(items(el)[3]);
  });

  it('keyboard: Escape from the unhighlighted menu closes it and returns focus; typing jumps', async () => {
    const el = await mount<CmActionMenu>(markup('highlight-on-open="keyboard"'));
    await userEvent.click(trigger(el)); await settle(el);
    await userEvent.keyboard('a'); await settle(el);
    expect(active(el).length).toBe(1);
    await userEvent.keyboard('{Escape}'); await settle(el);
    expect(el.open).toBe(false);
    expect(deepActive()).toBe(trigger(el));
  });

  it('keyboard: Enter, Space and ↓ on the trigger still highlight and focus the first choice', async () => {
    const el = await mount<CmActionMenu>(markup('highlight-on-open="keyboard"'));
    for (const key of ['{Enter}', ' ', '{ArrowDown}']) {
      trigger(el).focus();
      await userEvent.keyboard(key); await settle(el);
      expect(el.open, key).toBe(true);
      expect(active(el), key).toEqual([items(el)[0]]);
      expect(deepActive(), key).toBe(items(el)[0]);
      await userEvent.keyboard('{Escape}'); await settle(el);
      expect(el.open).toBe(false);
    }
    trigger(el).focus();
    await userEvent.keyboard('{ArrowUp}'); await settle(el);
    expect(deepActive()).toBe(items(el)[3]);
  });

  it('keyboard: show() from code keeps highlighting the first choice', async () => {
    const el = await mount<CmActionMenu>(markup('highlight-on-open="keyboard"'));
    el.show(); await settle(el);
    expect(active(el)).toEqual([items(el)[0]]);
  });

  it('keyboard: choosing with the pointer still fires cm-select', async () => {
    const el = await mount<CmActionMenu>(markup('highlight-on-open="keyboard"'));
    let value = '';
    el.addEventListener('cm-select', (e) => { value = (e as CustomEvent).detail.value; });
    await userEvent.click(trigger(el)); await settle(el);
    await userEvent.click(items(el)[2]); await settle(el);
    expect(value).toBe('customer');
    expect(el.open).toBe(false);
  });

  it('keyboard: works with a slotted trigger, and when choices finish loading after a pointer opening', async () => {
    const el = await mount<CmActionMenu>(`<cm-action-menu highlight-on-open="keyboard" loading label="Move">
      <button slot="trigger" type="button">Move to</button>
      <cm-menu-item value="a">Archive</cm-menu-item>
      <cm-menu-item value="b">Backlog</cm-menu-item>
    </cm-action-menu>`);
    const btn = el.querySelector('button')!;
    await userEvent.click(btn); await settle(el);
    expect(el.open).toBe(true);
    el.loading = false; await settle(el);
    expect(active(el)).toEqual([]);
    expect(deepActive()).toBe(menuEl(el));
    await userEvent.keyboard('{Escape}'); await settle(el);
    expect(document.activeElement).toBe(btn);
    btn.focus();
    await userEvent.keyboard('{Enter}'); await settle(el);
    expect(active(el)).toEqual([items(el)[0]]);
  });
});
