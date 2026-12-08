// R21: cm-signature-field reset with an untouched saved signature, and saved signatures from another origin.
import { describe, it, expect } from 'vitest';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import type { CmSignatureField } from '../src/index.js';

const nextFrame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
const sh = <T extends Element = HTMLElement>(el: Element, sel: string) => el.shadowRoot!.querySelector(sel) as T;

const loaded = async (el: CmSignatureField) => {
  for (let i = 0; i < 100 && el.empty; i++) await new Promise((r) => setTimeout(r, 20));
  // wait until the image itself has decoded and been drawn
  for (let i = 0; i < 100; i++) {
    await nextFrame();
    const c = sh<HTMLCanvasElement>(el, 'canvas');
    try {
      const d = c.getContext('2d')!.getImageData(0, 0, c.width, c.height).data;
      if (d.some((v, j) => j % 4 === 3 && v > 128)) return;
    } catch { return; }
  }
};

const stroke = async (el: CmSignatureField) => {
  const canvas = sh<HTMLCanvasElement>(el, 'canvas');
  const r = canvas.getBoundingClientRect();
  const fire = (type: string, x: number) => canvas.dispatchEvent(new PointerEvent(type, {
    pointerId: 7, pointerType: 'mouse', isPrimary: true, button: 0, buttons: type === 'pointerup' ? 0 : 1, pressure: 0.5,
    clientX: r.left + x * r.width, clientY: r.top + 0.3 * r.height, bubbles: true, cancelable: true, composed: true,
  }));
  fire('pointerdown', 0.1);
  for (let i = 1; i <= 10; i++) fire('pointermove', 0.1 + i * 0.07);
  fire('pointerup', 0.8);
  await nextFrame(); await nextFrame();
  await el.updateComplete;
};

const pngUrl = async () => {
  const c = document.createElement('canvas');
  c.width = 80; c.height = 30;
  const x = c.getContext('2d')!;
  x.fillRect(10, 10, 60, 8);
  return c.toDataURL('image/png');
};

describe('R21: cm-signature-field', () => {
  it('form.reset() on an untouched field shows the saved signature again and stays valid', async () => {
    const saved = await pngUrl();
    document.body.innerHTML = `<form><div style="width:480px"><cm-signature-field name="sig" label="Sign" required value="${saved}"></cm-signature-field></div></form>`;
    const el = document.querySelector('cm-signature-field') as CmSignatureField;
    await el.updateComplete;
    await loaded(el);
    expect(el.empty).toBe(false);
    document.querySelector('form')!.reset();
    await el.updateComplete;
    await loaded(el);
    expect(el.value).toBe(saved);
    expect(el.empty).toBe(false);
    expect(el.validity.valueMissing).toBe(false);
    expect(new FormData(document.querySelector('form')!).get('sig')).toBe(saved);
  });

  it('form.reset() after drawing goes back to the saved signature', async () => {
    const saved = await pngUrl();
    document.body.innerHTML = `<form><div style="width:480px"><cm-signature-field name="sig" label="Sign" value="${saved}"></cm-signature-field></div></form>`;
    const el = document.querySelector('cm-signature-field') as CmSignatureField;
    await el.updateComplete;
    await loaded(el);
    await stroke(el);
    expect(el.value).not.toBe(saved);
    document.querySelector('form')!.reset();
    await el.updateComplete;
    expect(el.value).toBe(saved);
    expect(el.empty).toBe(false);
  });

  it('drawing over a saved signature from another (CORS) origin exports instead of throwing', async () => {
    // The test server answers on localhost and [::1]: the other one is a different origin, and Vite allows it CORS.
    const other = location.hostname === 'localhost' ? '[::1]' : 'localhost';
    const url = `${location.protocol}//${other}:${location.port}/test/fixtures/signature.png`;
    await new Promise((resolve, reject) => { const i = new Image(); i.addEventListener('load', resolve); i.addEventListener('error', reject); i.src = url; });
    document.body.innerHTML = `<div style="width:480px"><cm-signature-field label="Sign" value="${url}"></cm-signature-field></div>`;
    const el = document.querySelector('cm-signature-field') as CmSignatureField;
    await el.updateComplete;
    await loaded(el);
    await new Promise((r) => setTimeout(r, 200));
    const errors: unknown[] = [];
    const onErr = (e: ErrorEvent) => { errors.push(e.error); e.preventDefault(); };
    window.addEventListener('error', onErr);
    try { await stroke(el); } finally { window.removeEventListener('error', onErr); }
    expect(errors).toEqual([]);
    expect(el.value.startsWith('data:image/png')).toBe(true);
  });
});
