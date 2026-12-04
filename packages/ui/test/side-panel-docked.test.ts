import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { page, userEvent } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import type { CmSidePanel } from '../src/index.js';

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
const dialogOf = (el: CmSidePanel) => el.shadowRoot!.querySelector('dialog') as HTMLDialogElement;

beforeAll(async () => {
  const end = Date.now() + 10_000;
  while (!getComputedStyle(document.documentElement).getPropertyValue('--cm-space-20') && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
});
afterEach(async () => { document.body.innerHTML = ''; await page.viewport(1100, 800); });

async function setup(attrs = 'docked') {
  await page.viewport(1100, 800);
  document.body.innerHTML = `<button id="opener">View</button><input id="other" aria-label="Other field">
    <div style="height:2000px"></div>
    <cm-side-panel ${attrs} heading="Order 1042"><p>Details</p><cm-button slot="footer">Reply</cm-button></cm-side-panel>`;
  const el = document.querySelector('cm-side-panel') as CmSidePanel;
  await el.updateComplete;
  return { el, opener: document.getElementById('opener') as HTMLButtonElement, other: document.getElementById('other') as HTMLInputElement };
}

describe('cm-side-panel docked', () => {
  it('is off by default: the panel stays a modal dialog', async () => {
    const { el } = await setup('');
    expect(el.docked).toBe(false);
    expect(el.hasAttribute('docked')).toBe(false);
    el.open = true; await el.updateComplete; await nextFrame();
    expect(dialogOf(el).matches(':modal')).toBe(true);
    expect(document.documentElement.style.overflow).toBe('hidden');
    el.close(); await el.updateComplete;
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('opens as a named non-modal dialog at the end edge; the page stays usable and scrollable', async () => {
    const { el, opener, other } = await setup();
    let opened = 0; el.addEventListener('cm-open', () => opened++);
    opener.focus();
    el.show(); await el.updateComplete; await nextFrame();
    const d = dialogOf(el);
    expect(el.getAttribute('docked')).toBe('');
    expect(d.open).toBe(true);
    expect(d.matches(':modal')).toBe(false);
    expect(d.getAttribute('aria-labelledby')).toBeTruthy();
    expect(opened).toBe(1);
    expect(document.documentElement.style.overflow).toBe('');
    // Flush with the end edge, full height, 450px wide.
    const r = d.getBoundingClientRect();
    expect(Math.round(document.documentElement.clientWidth - r.right)).toBe(0);
    expect(Math.round(r.width)).toBe(450);
    expect(Math.round(r.top)).toBe(0);
    // Focus moved into the panel; the page outside is not inert.
    expect(el.matches(':focus-within')).toBe(true);
    expect(opener.closest('[inert]')).toBeNull();
    await userEvent.click(other);
    expect(document.activeElement).toBe(other);
    expect(el.open).toBe(true);
    el.close(); await el.updateComplete;
  });

  it('Esc inside asks to close (cancelable) and focus goes back to the opener', async () => {
    const { el, opener } = await setup();
    opener.focus();
    el.open = true; await el.updateComplete; await nextFrame();
    const reasons: string[] = [];
    let cancel = true;
    el.addEventListener('cm-close', (e) => { reasons.push((e as CustomEvent).detail.reason); if (cancel) e.preventDefault(); });
    await userEvent.keyboard('{Escape}');
    await el.updateComplete;
    expect(el.open).toBe(true);
    cancel = false;
    let closed = 0; el.addEventListener('cm-closed', () => closed++);
    await userEvent.keyboard('{Escape}');
    await el.updateComplete;
    expect(reasons).toEqual(['escape', 'escape']);
    expect(el.open).toBe(false);
    expect(closed).toBe(1);
    expect(document.activeElement).toBe(opener);
  });

  it('the close button closes it; focus stays on the page when the user had moved there', async () => {
    const { el, opener, other } = await setup();
    opener.focus();
    el.open = true; await el.updateComplete; await nextFrame();
    let reason = '';
    el.addEventListener('cm-close', (e) => { reason = (e as CustomEvent).detail.reason; });
    (el.shadowRoot!.querySelector('.x') as HTMLButtonElement).click();
    await el.updateComplete;
    expect(reason).toBe('close-button');
    expect(el.open).toBe(false);
    expect(document.activeElement).toBe(opener);

    el.open = true; await el.updateComplete; await nextFrame();
    other.focus();
    el.close(); await el.updateComplete;
    expect(document.activeElement).toBe(other);
  });

  it('starts below a sticky header with --cm-side-panel-docked-top', async () => {
    const { el } = await setup('docked style="--cm-side-panel-docked-top:56px"');
    el.open = true; await el.updateComplete; await nextFrame();
    const r = dialogOf(el).getBoundingClientRect();
    expect(Math.round(r.top)).toBe(56);
    expect(Math.round(r.bottom)).toBe(800);
    el.close(); await el.updateComplete;
  });

  it('opens as the usual modal card on phones', async () => {
    const { el } = await setup();
    await page.viewport(390, 800);
    el.open = true; await el.updateComplete; await nextFrame();
    const d = dialogOf(el);
    expect(d.matches(':modal')).toBe(true);
    expect(Math.round(d.getBoundingClientRect().left)).toBe(16);
    expect(document.documentElement.style.overflow).toBe('hidden');
    el.close(); await el.updateComplete;
    expect(document.documentElement.style.overflow).toBe('');
  });

  it('docks at the left edge in right-to-left pages', async () => {
    const { el } = await setup();
    document.documentElement.dir = 'rtl';
    try {
      el.open = true; await el.updateComplete; await nextFrame();
      expect(Math.round(dialogOf(el).getBoundingClientRect().left)).toBe(0);
      el.close(); await el.updateComplete;
    } finally { document.documentElement.dir = ''; }
  });
});
