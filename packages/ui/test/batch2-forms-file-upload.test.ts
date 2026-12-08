// R24: one refused file no longer blocks the form when valid files were kept.
import { describe, it, expect } from 'vitest';
import '../src/index.js';

const mount = async (attrs: string) => {
  document.body.innerHTML = `<form><cm-file-upload name="docs" label="Docs" accept=".pdf" ${attrs}></cm-file-upload></form>`;
  const el = document.querySelector('cm-file-upload') as any;
  await el.updateComplete;
  return { el, form: document.querySelector('form')! };
};
const pdf = new File(['%PDF'], 'ok.pdf', { type: 'application/pdf' });
const txt = new File(['hi'], 'notes.txt', { type: 'text/plain' });

describe('R24: cm-file-upload refused files', () => {
  it('a valid and a refused file: the valid one is kept, the message shows, the form can submit', async () => {
    const { el, form } = await mount('multiple');
    el.addFiles([pdf, txt]);
    await el.updateComplete;
    expect(el.files).toEqual([pdf]);
    expect(el.shadowRoot.textContent).toContain('notes.txt');
    expect(el.checkValidity()).toBe(true);
    expect(form.checkValidity()).toBe(true);
    expect((new FormData(form).get('docs') as File).name).toBe('ok.pdf');
  });

  it('required with every file refused: invalid as valueMissing, with the refusal as the message', async () => {
    const { el } = await mount('required');
    el.addFiles([txt]);
    await el.updateComplete;
    expect(el.files).toEqual([]);
    expect(el.validity.valueMissing).toBe(true);
    expect(el.validity.customError).toBe(false);
    expect(el.validationMessage).toContain('notes.txt');
  });

  it('not required with every file refused: valid, nothing submitted', async () => {
    const { el, form } = await mount('');
    el.addFiles([txt]);
    await el.updateComplete;
    expect(el.checkValidity()).toBe(true);
    expect(new FormData(form).get('docs')).toBeNull();
  });

  it('an app error still makes the field invalid', async () => {
    const { el } = await mount('error="Upload failed"');
    el.addFiles([pdf]);
    await el.updateComplete;
    expect(el.validity.customError).toBe(true);
  });
});
