// Review batch 1 (R27): a host aria-label never reached the inner control of cm-text-field and cm-checkbox, so
// <cm-checkbox aria-label="Select"> (the repo's own test markup) and <cm-text-field aria-label="Owner"> gave a focused
// control with no accessible name. These check the name a screen reader gets (Playwright's role and name engine).
import { describe, it, expect, beforeEach } from 'vitest';
import { page } from 'vitest/browser';
import '../src/index.js';

const ready = async () => { for (const el of document.querySelectorAll<any>('cm-text-field, cm-checkbox')) await el.updateComplete; };

beforeEach(() => { document.body.innerHTML = ''; });

describe('host aria-label names the inner control (R27)', () => {
  it('cm-checkbox without visible text is named by its aria-label', async () => {
    document.body.innerHTML = '<cm-checkbox aria-label="Select order #1001"></cm-checkbox>';
    await ready();
    const box = page.getByRole('checkbox', { name: 'Select order #1001' });
    await expect.element(box).toBeInTheDocument();
    expect(box.element()).toBe(document.querySelector('cm-checkbox')!.shadowRoot!.querySelector('input'));
  });

  it('cm-text-field without a label is named by its aria-label, single-line and multi-line', async () => {
    document.body.innerHTML = '<cm-text-field aria-label="Owner"></cm-text-field><cm-text-field multiline aria-label="Notes"></cm-text-field>';
    await ready();
    await expect.element(page.getByRole('textbox', { name: 'Owner' })).toBeInTheDocument();
    await expect.element(page.getByRole('textbox', { name: 'Notes' })).toBeInTheDocument();
  });

  it('a later aria-label change reaches the control', async () => {
    document.body.innerHTML = '<cm-checkbox aria-label="Select"></cm-checkbox><cm-text-field aria-label="Owner"></cm-text-field>';
    await ready();
    document.querySelector('cm-checkbox')!.setAttribute('aria-label', 'Select order #1002');
    document.querySelector('cm-text-field')!.setAttribute('aria-label', 'Deal owner');
    await ready();
    await expect.element(page.getByRole('checkbox', { name: 'Select order #1002' })).toBeInTheDocument();
    await expect.element(page.getByRole('textbox', { name: 'Deal owner' })).toBeInTheDocument();
  });

  it('a visible label still wins (the name matches what is shown)', async () => {
    document.body.innerHTML = '<cm-checkbox label="Track quantity" aria-label="Other"></cm-checkbox><cm-text-field label="Title" aria-label="Other"></cm-text-field>';
    await ready();
    await expect.element(page.getByRole('checkbox', { name: 'Track quantity' })).toBeInTheDocument();
    await expect.element(page.getByRole('textbox', { name: 'Title' })).toBeInTheDocument();
    expect(document.querySelector('cm-checkbox')!.shadowRoot!.querySelector('input')!.hasAttribute('aria-label')).toBe(false);
    expect(document.querySelector('cm-text-field')!.shadowRoot!.querySelector('input')!.hasAttribute('aria-label')).toBe(false);
  });
});
