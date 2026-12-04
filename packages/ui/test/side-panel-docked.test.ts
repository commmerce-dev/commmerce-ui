import { describe, it, expect, beforeEach, afterAll } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '../src/index.js';
import type { CmSidePanel } from '../src/index.js';

const shadow = (el: Element, sel: string) => el.shadowRoot!.querySelector(sel) as HTMLElement;
const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r(null)));

beforeEach(async () => {
  document.body.innerHTML = '';
  document.documentElement.style.overflow = '';
  await page.viewport(1280, 800);
});
afterAll(async () => { await page.viewport(414, 896); });

const mount = async (attrs = 'docked') => {
  document.body.innerHTML = `<button id="opener">View</button><input id="other" aria-label="Other">
    <cm-side-panel ${attrs} heading="Order 1042"><p>Details</p><cm-button slot="footer">Save</cm-button></cm-side-panel>`;
  const el = document.querySelector('cm-side-panel') as CmSidePanel;
  await el.updateComplete;
  return el;
};

describe('cm-side-panel docked (non-modal)', () => {
  it('is off by default: a modal dialog that locks scrolling', async () => {
    const el = await mount('');
    expect(el.docked).toBe(false);
    expect(el.hasAttribute('docked')).toBe(false);
    el.open = true; await el.updateComplete; await nextFrame();
    expect((shadow(el, 'dialog') as HTMLDialogElement).matches(':modal')).toBe(true);
    expect(document.documentElement.style.overflow).toBe('hidden');
    el.open = false; await el.updateComplete;
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('opens as a named non-modal dialog at the end edge: the page stays usable and scrollable', async () => {
    const el = await mount();
    let opened = 0; el.addEventListener('cm-open', () => opened++);
    document.getElementById('opener')!.focus();
    el.show(); await el.updateComplete; await nextFrame();
    const d = shadow(el, 'dialog') as HTMLDialogElement;
    expect(d.open).toBe(true);
    expect(d.matches(':modal')).toBe(false);
    expect(d.getAttribute('aria-labelledby')).toBeTruthy();
    expect(opened).toBe(1);
    expect(document.documentElement.style.overflow).toBe('');
    const r = d.getBoundingClientRect();
    expect(Math.round(r.right)).toBe(document.documentElement.clientWidth);
    expect(Math.round(r.width)).toBe(450);
    expect(Math.round(r.top)).toBe(0);
    expect(Math.round(r.height)).toBe(800);
    // Focus moved into the panel so its name is read
    expect(el.shadowRoot!.activeElement).toBe(shadow(el, '.panel'));
    // The page beside it can still be used
    const other = document.getElementById('other') as HTMLInputElement;
    expect(other.closest('[inert]')).toBeNull();
    await userEvent.click(other);
    await userEvent.keyboard('abc');
    expect(other.value).toBe('abc');
    expect(el.open).toBe(true);
    el.open = false; await el.updateComplete;
  });

  it('Esc inside the panel asks to close (cancelable); focus returns to the opener', async () => {
    const el = await mount();
    const opener = document.getElementById('opener')!;
    opener.focus();
    el.open = true; await el.updateComplete; await nextFrame();
    const reasons: string[] = [];
    let closed = 0;
    el.addEventListener('cm-close', (e) => reasons.push((e as CustomEvent).detail.reason), { once: true });
    el.addEventListener('cm-close', (e) => e.preventDefault(), { once: true });
    el.addEventListener('cm-closed', () => closed++);
    await userEvent.keyboard('{Escape}');
    await el.updateComplete;
    expect(reasons).toEqual(['escape']);
    expect(el.open).toBe(true);
    await userEvent.keyboard('{Escape}');
    await el.updateComplete;
    expect(el.open).toBe(false);
    expect(closed).toBe(1);
    expect(document.activeElement).toBe(opener);
  });

  it('closing while the merchant works elsewhere leaves focus where it is', async () => {
    const el = await mount();
    document.getElementById('opener')!.focus();
    el.open = true; await el.updateComplete; await nextFrame();
    const other = document.getElementById('other')!;
    other.focus();
    await userEvent.keyboard('{Escape}'); // focus is outside the panel: Esc is the page's
    expect(el.open).toBe(true);
    el.close(); await el.updateComplete;
    expect(el.open).toBe(false);
    expect(document.activeElement).toBe(other);
  });

  it('switching docked while open reopens it the other way and keeps the scroll lock in step', async () => {
    const el = await mount('');
    el.open = true; await el.updateComplete; await nextFrame();
    const d = shadow(el, 'dialog') as HTMLDialogElement;
    expect(document.documentElement.style.overflow).toBe('hidden');
    el.docked = true; await el.updateComplete;
    expect(d.open).toBe(true);
    expect(d.matches(':modal')).toBe(false);
    expect(document.documentElement.style.overflow).toBe('');
    el.docked = false; await el.updateComplete;
    expect(d.matches(':modal')).toBe(true);
    expect(document.documentElement.style.overflow).toBe('hidden');
    el.open = false; await el.updateComplete;
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('leaves room for a sticky header with --cm-side-panel-docked-top', async () => {
    const el = await mount();
    el.style.setProperty('--cm-side-panel-docked-top', '56px');
    el.open = true; await el.updateComplete; await nextFrame();
    const r = shadow(el, 'dialog').getBoundingClientRect();
    expect(Math.round(r.top)).toBe(56);
    expect(Math.round(r.bottom)).toBe(800);
    el.open = false; await el.updateComplete;
  });

  it('opens at the left edge in right-to-left pages', async () => {
    document.body.innerHTML = '<div dir="rtl"><cm-side-panel docked heading="Order"><p>x</p></cm-side-panel></div>';
    const el = document.querySelector('cm-side-panel') as CmSidePanel;
    el.open = true; await el.updateComplete; await nextFrame();
    expect(Math.round(shadow(el, 'dialog').getBoundingClientRect().left)).toBe(0);
    el.open = false; await el.updateComplete;
  });

  it('on phones it is still the card inset 16px', async () => {
    await page.viewport(414, 896);
    const el = await mount();
    el.open = true; await el.updateComplete; await nextFrame();
    const r = shadow(el, 'dialog').getBoundingClientRect();
    expect(Math.round(r.left)).toBe(16);
    expect(Math.round(r.top)).toBe(16);
    el.open = false; await el.updateComplete;
  });
});
