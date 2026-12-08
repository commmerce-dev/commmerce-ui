// Review batch 2, R46: cm-status-tabs `value` is the tab shown as chosen when none was set.
import { describe, it, expect } from 'vitest';
import '../src/index.js';

type Tabs = HTMLElement & { value: string; tabs: unknown[]; updateComplete: Promise<unknown> };
const mount = async (html: string) => {
  document.body.innerHTML = html;
  const el = document.querySelector('cm-status-tabs') as Tabs;
  await el.updateComplete;
  return el;
};
const selected = (el: Tabs) => el.shadowRoot!.querySelector('[aria-selected="true"]')?.textContent?.trim();

describe('R46: cm-status-tabs default value', () => {
  it('with no value, value is the first tab (options)', async () => {
    let changes = 0;
    document.addEventListener('change', () => changes++, { once: true });
    const el = await mount('<cm-status-tabs><option value="all">All</option><option value="paid">Paid</option></cm-status-tabs>');
    expect(el.value).toBe('all');
    expect(selected(el)).toContain('All');
    expect(changes).toBe(0);
  });

  it('skips a disabled first tab', async () => {
    const el = await mount('<cm-status-tabs><option value="all" disabled>All</option><option value="paid">Paid</option></cm-status-tabs>');
    expect(el.value).toBe('paid');
  });

  it('with tabs set as data later, value follows the first tab', async () => {
    const el = await mount('<cm-status-tabs></cm-status-tabs>');
    expect(el.value).toBe('');
    el.tabs = ['Open', 'Closed'];
    await el.updateComplete;
    expect(el.value).toBe('Open');
  });

  it('keeps a value that matches no tab yet (tabs still loading)', async () => {
    const el = await mount('<cm-status-tabs value="paid"></cm-status-tabs>');
    el.tabs = ['Open'];
    await el.updateComplete;
    expect(el.value).toBe('paid');
    el.tabs = ['Open', 'paid'];
    await el.updateComplete;
    expect(selected(el)).toContain('paid');
  });

  it('a `selected` option still wins', async () => {
    const el = await mount('<cm-status-tabs><option value="all">All</option><option value="paid" selected>Paid</option></cm-status-tabs>');
    expect(el.value).toBe('paid');
  });
});
