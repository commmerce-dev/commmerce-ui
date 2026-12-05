import { describe, it, expect, afterEach } from 'vitest';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import type { CmSelect } from '../src/index.js';

const OPTIONS = '<option value="open">Open</option><option value="done">Done</option>';

async function mount(attrs: string) {
  document.body.innerHTML = `<form><cm-select name="status" ${attrs}>${OPTIONS}</cm-select></form>`;
  const el = document.querySelector('cm-select') as CmSelect;
  await el.updateComplete;
  const box = el.shadowRoot!.querySelector<HTMLElement>('[role=combobox]')!;
  const list = el.shadowRoot!.querySelector<HTMLElement>('[role=listbox]')!;
  return { el, box, list };
}

afterEach(() => { document.body.innerHTML = ''; });

describe('cm-select accessible-label: a name without a visible label', () => {
  it('names the combobox and the listbox and draws no label', async () => {
    const { el, box, list } = await mount('accessible-label="Status for order #1001"');
    expect(el.accessibleLabel).toBe('Status for order #1001');
    expect(box.getAttribute('aria-label')).toBe('Status for order #1001');
    expect(list.getAttribute('aria-label')).toBe('Status for order #1001');
    expect(box.hasAttribute('aria-labelledby')).toBe(false);
    expect(el.shadowRoot!.querySelector('[part=label]')).toBeNull();
  });

  it('defaults to empty, keeping today\'s naming from a host aria-label', async () => {
    const { el, box } = await mount('aria-label="Owner"');
    expect(el.accessibleLabel).toBe('');
    expect(box.getAttribute('aria-label')).toBe('Owner');
  });

  it('wins over a host aria-label and updates when changed', async () => {
    const { el, box, list } = await mount('aria-label="Status" accessible-label="Status for order #1001"');
    expect(box.getAttribute('aria-label')).toBe('Status for order #1001');
    el.accessibleLabel = 'Status for order #1002';
    await el.updateComplete;
    expect(box.getAttribute('aria-label')).toBe('Status for order #1002');
    expect(list.getAttribute('aria-label')).toBe('Status for order #1002');
  });

  it('a visible label wins: the box stays labelled by it', async () => {
    const { el, box } = await mount('label="Status" accessible-label="Status for order #1001"');
    expect(box.getAttribute('aria-labelledby')).toBeTruthy();
    expect(box.hasAttribute('aria-label')).toBe(false);
    expect(el.shadowRoot!.querySelector('[part=label]')!.textContent).toContain('Status');
  });

  it('keeps keyboard and form behaviour', async () => {
    const { el, box } = await mount('accessible-label="Status for order #1001"');
    let changes = 0;
    el.addEventListener('change', () => changes++);
    box.focus();
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    await el.updateComplete;
    expect(box.getAttribute('aria-expanded')).toBe('true');
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    box.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    await el.updateComplete;
    expect(el.value).toBe('done');
    expect(changes).toBe(1);
    expect(new FormData(el.closest('form')!).get('status')).toBe('done');
  });
});
