import { describe, it, expect, beforeAll } from 'vitest';
import { userEvent } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import type { CmSlider } from '../src/index.js';

const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
async function mount<T extends HTMLElement>(markup: string, sel: string, width = 400): Promise<T> {
  document.body.innerHTML = `<div style="width:${width}px">${markup}</div>`;
  const el = document.querySelector(sel) as T & { updateComplete: Promise<unknown> };
  await el.updateComplete; await frames(); await el.updateComplete;
  return el;
}
const $ = (el: Element, sel: string) => el.shadowRoot!.querySelector(sel) as HTMLElement;
const $$ = (el: Element, sel: string) => [...el.shadowRoot!.querySelectorAll(sel)] as HTMLElement[];
const key = (el: HTMLElement, k: string) => el.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, composed: true, cancelable: true }));
const settle = async (el: { updateComplete: Promise<unknown> }) => { await el.updateComplete; await frames(); await el.updateComplete; };
function pointer(target: HTMLElement, type: string, clientX: number, clientY: number) {
  target.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true, cancelable: true, pointerId: 7, isPrimary: true, pointerType: 'mouse', button: 0, clientX, clientY }));
}

beforeAll(async () => {
  const end = Date.now() + 10_000; // tokens.css waits for its font import in Firefox and WebKit
  while (!getComputedStyle(document.documentElement).getPropertyValue('--cm-action-primary') && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
});

describe('cm-slider', () => {
  it('one thumb: role slider, named by the label, values and valuetext; defaults to halfway', async () => {
    const el = await mount<CmSlider>(`<cm-slider label="Discount" min="0" max="50" unit="percent" help-text="Applied at checkout."></cm-slider>`, 'cm-slider');
    const thumb = $(el, '[role="slider"]');
    expect(el.value).toBe(25);
    expect(thumb.getAttribute('aria-labelledby')).toBe($(el, '.label').id);
    expect($(el, '.label').textContent).toBe('Discount');
    expect(thumb.getAttribute('aria-valuemin')).toBe('0');
    expect(thumb.getAttribute('aria-valuemax')).toBe('50');
    expect(thumb.getAttribute('aria-valuenow')).toBe('25');
    expect(thumb.getAttribute('aria-valuetext')).toBe('25%');
    expect(thumb.getAttribute('aria-orientation')).toBe('horizontal');
    expect(thumb.tabIndex).toBe(0);
    expect(thumb.getAttribute('aria-describedby')).toBe($(el, '.help').id);
  });

  it('keyboard: arrows move a step, Page keys a tenth, Home and End the ends; each key fires input and change', async () => {
    const el = await mount<CmSlider>(`<cm-slider label="Stock alert" min="0" max="200" step="5" value="50"></cm-slider>`, 'cm-slider');
    const thumb = $(el, '[role="slider"]');
    const seen: string[] = [];
    el.addEventListener('input', () => seen.push(`input:${el.value}`));
    el.addEventListener('change', () => seen.push(`change:${el.value}`));
    key(thumb, 'ArrowRight'); await settle(el);
    expect(el.value).toBe(55);
    key(thumb, 'ArrowDown'); key(thumb, 'ArrowLeft'); await settle(el);
    expect(el.value).toBe(45);
    key(thumb, 'PageUp'); await settle(el);
    expect(el.value).toBe(65);
    key(thumb, 'Home'); await settle(el);
    expect(el.value).toBe(0);
    key(thumb, 'ArrowLeft'); await settle(el); // already at the start: nothing
    key(thumb, 'End'); await settle(el);
    expect(el.value).toBe(200);
    expect(seen).toEqual(['input:55', 'change:55', 'input:50', 'change:50', 'input:45', 'change:45', 'input:65', 'change:65', 'input:0', 'change:0', 'input:200', 'change:200']);
    expect(thumb.getAttribute('aria-valuenow')).toBe('200');
  });

  it('clamps and snaps values set by code, and ignores a bad step or max', async () => {
    const el = await mount<CmSlider>(`<cm-slider label="Weight" min="0" max="10" step="0.5" value="99"></cm-slider>`, 'cm-slider');
    expect(el.value).toBe(10);
    el.value = 3.3; await settle(el);
    expect(el.value).toBe(3.5);
    el.value = -4; await settle(el);
    expect(el.value).toBe(0);
    el.value = Number.NaN; await settle(el);
    expect(el.value).toBe(0);
    const bad = await mount<CmSlider>(`<cm-slider label="Odd" min="10" max="5" step="-2"></cm-slider>`, 'cm-slider');
    expect(bad.value).toBe(10); // max below min: stuck at min; a negative step reads as 1
    key($(bad, '[role="slider"]'), 'ArrowRight'); await settle(bad);
    expect(bad.value).toBe(10);
  });

  it('range: two named thumbs in a group; they can\'t cross; currency formatting with show-value', async () => {
    const el = await mount<CmSlider>(`<cm-slider lang="en-IN" label="Price" range min="0" max="5000" step="100" start="500" end="2000" currency="INR" show-value></cm-slider>`, 'cm-slider');
    const [a, b] = $$(el, '[role="slider"]');
    expect($(el, '.control').getAttribute('role')).toBe('group');
    expect($(el, '.control').getAttribute('aria-labelledby')).toBe($(el, '.label').id);
    expect(a.getAttribute('aria-label')).toBe('Minimum');
    expect(b.getAttribute('aria-label')).toBe('Maximum');
    expect($(el, '.shown').textContent!.replace(/[\u2068\u2069]/g, '')).toBe('₹500 – ₹2,000');
    expect(a.getAttribute('aria-valuetext')).toBe('₹500');
    // Each thumb's range stops at the other thumb.
    expect(a.getAttribute('aria-valuemax')).toBe('2000');
    expect(b.getAttribute('aria-valuemin')).toBe('500');
    key(a, 'End'); await settle(el);
    expect(el.start).toBe(2000);
    key(a, 'ArrowRight'); await settle(el);
    expect(el.start).toBe(2000);
    key(b, 'Home'); await settle(el);
    expect(el.end).toBe(2000);
    key(b, 'ArrowLeft'); await settle(el);
    expect(el.end).toBe(2000);
    // Values set the wrong way round by code: the end is kept at or above the start.
    el.start = 4000; el.end = 1000; await settle(el);
    expect(el.start).toBe(4000);
    expect(el.end).toBe(4000);
  });

  it('pointer: a press on the track moves the nearer thumb; input while dragging, change once on release', async () => {
    const el = await mount<CmSlider>(`<cm-slider label="Price" range min="0" max="100" start="20" end="80"></cm-slider>`, 'cm-slider');
    const control = $(el, '.control');
    const rail = $(el, '.rail').getBoundingClientRect();
    const y = rail.top + rail.height / 2;
    let inputs = 0, changes = 0;
    el.addEventListener('input', () => inputs++);
    el.addEventListener('change', () => changes++);
    pointer(control, 'pointerdown', rail.left + rail.width * 0.9, y);
    pointer(control, 'pointermove', rail.left + rail.width * 0.95, y);
    pointer(control, 'pointerup', rail.left + rail.width * 0.95, y);
    await settle(el);
    expect(el.start).toBe(20);
    expect(el.end).toBe(95);
    expect(inputs).toBe(2);
    expect(changes).toBe(1);
    // Dragged past the other thumb: stops at it.
    pointer(control, 'pointerdown', rail.left + rail.width * 0.1, y);
    pointer(control, 'pointermove', rail.left + rail.width, y);
    pointer(control, 'pointerup', rail.left + rail.width, y);
    await settle(el);
    expect(el.start).toBe(95);
    expect(el.end).toBe(95);
  });

  it('number boxes: typed values are clamped, snapped and kept inside the other value; text that isn\'t a number is refused', async () => {
    const el = await mount<CmSlider>(`<cm-slider label="Price" range min="0" max="5000" step="50" start="500" end="2000" currency="INR" inputs></cm-slider>`, 'cm-slider');
    const [lo, hi] = $$(el, '.boxes input') as HTMLInputElement[];
    expect($$(el, '.box-label').map((l) => l.textContent)).toEqual(['Minimum', 'Maximum']);
    expect($(el, '.affix').textContent).toBe('₹');
    expect(lo.getAttribute('inputmode')).toBe('decimal');
    let changes = 0;
    el.addEventListener('change', () => changes++);
    lo.value = '1,234'; lo.dispatchEvent(new Event('change', { bubbles: true })); await settle(el);
    expect(el.start).toBe(1250);
    expect(lo.value).toBe('1250');
    hi.value = '99999'; hi.dispatchEvent(new Event('change', { bubbles: true })); await settle(el);
    expect(el.end).toBe(5000);
    lo.value = '9000'; lo.dispatchEvent(new Event('change', { bubbles: true })); await settle(el);
    expect(el.start).toBe(5000); // never past the end
    lo.value = 'abc'; lo.dispatchEvent(new Event('change', { bubbles: true })); await settle(el);
    expect(el.start).toBe(5000);
    expect(lo.value).toBe('5000');
    expect(changes).toBe(3);
  });

  it('form: submits one value, or start and end; reset restores; error sets aria-invalid; disabled thumbs leave the tab order', async () => {
    document.body.innerHTML = `<form><cm-slider name="discount" label="Discount" value="10"></cm-slider>
      <cm-slider name="price" label="Price" range min="0" max="1000" start="100" end="900"></cm-slider></form>`;
    const form = document.querySelector('form')!;
    const [one, two] = [...form.querySelectorAll('cm-slider')] as CmSlider[];
    await one.updateComplete; await two.updateComplete;
    let fd = new FormData(form);
    expect(fd.get('discount')).toBe('10');
    expect(fd.get('price-start')).toBe('100');
    expect(fd.get('price-end')).toBe('900');
    one.value = 40; two.start = 300; await one.updateComplete; await two.updateComplete;
    fd = new FormData(form);
    expect(fd.get('discount')).toBe('40');
    form.reset(); await one.updateComplete; await two.updateComplete; await settle(two);
    expect(one.value).toBe(10);
    expect(two.start).toBe(100);
    one.error = 'Pick 30% or less.'; await settle(one);
    expect($(one, '[role="slider"]').getAttribute('aria-invalid')).toBe('true');
    expect($(one, '.error').textContent).toBe('Pick 30% or less.');
    expect(one.checkValidity()).toBe(false);
    one.disabled = true; await settle(one);
    const t = $(one, '[role="slider"]');
    expect(t.tabIndex).toBe(-1);
    expect(t.getAttribute('aria-disabled')).toBe('true');
    key(t, 'ArrowRight'); await settle(one);
    expect(one.value).toBe(10);
  });

  it('real keys reach the focused thumb (Firefox focus, issue #2)', async () => {
    const el = await mount<CmSlider>(`<cm-slider label="Rating" min="1" max="5" value="3"></cm-slider>`, 'cm-slider');
    // A real click first: it gives this test's frame window focus in Firefox (issue #2).
    await userEvent.click($(el, '.label'));
    $(el, '[role="slider"]').focus();
    await userEvent.keyboard('{ArrowRight}');
    await settle(el);
    expect(el.value).toBe(4);
  });

  it('label-hidden keeps the name for screen readers; the hit area is 44px', async () => {
    const el = await mount<CmSlider>(`<cm-slider label="Price" label-hidden></cm-slider>`, 'cm-slider');
    const label = $(el, '.label');
    expect(label.getBoundingClientRect().width).toBeLessThanOrEqual(1);
    expect($(el, '[role="slider"]').getAttribute('aria-labelledby')).toBe(label.id);
    const after = getComputedStyle($(el, '[role="slider"]'), '::after');
    expect(after.top).toBe('-12px');
    expect(after.left).toBe('-12px');
  });
});
