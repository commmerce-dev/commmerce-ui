import { describe, it, expect, beforeAll } from 'vitest';
import { userEvent } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import type { CmMediaGallery, MediaGalleryItem } from '../src/index.js';

const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
async function mount(markup: string, width = 640): Promise<CmMediaGallery> {
  document.body.innerHTML = `<div style="width:${width}px">${markup}</div>`;
  const el = document.querySelector('cm-media-gallery') as CmMediaGallery;
  await el.updateComplete; await frames(); await el.updateComplete;
  return el;
}
const $ = (el: Element, sel: string) => el.shadowRoot!.querySelector(sel) as HTMLElement;
const $$ = (el: Element, sel: string) => [...el.shadowRoot!.querySelectorAll(sel)] as HTMLElement[];
const settle = async (el: { updateComplete: Promise<unknown> }) => { for (let i = 0; i < 2; i++) { await el.updateComplete; await frames(); } };
const key = (t: HTMLElement, k: string) => t.dispatchEvent(new KeyboardEvent('keydown', { key: k, bubbles: true, composed: true, cancelable: true }));
const ids = (el: CmMediaGallery) => el.items.map((i) => i.id);
const PX = "data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='4' height='4'%3E%3Crect width='4' height='4' fill='%23327EC2'/%3E%3C/svg%3E";
const ITEMS: MediaGalleryItem[] = [
  { id: 'a', src: PX, alt: 'Blue kurta, front' },
  { id: 'b', src: PX, alt: 'Blue kurta, back' },
  { id: 'c', src: PX },
  { id: 'd', src: PX, alt: 'Blue kurta, detail' },
];
const gallery = async (attrs = '', width = 640, items = ITEMS) => {
  const el = await mount(`<cm-media-gallery label="Product images" ${attrs}></cm-media-gallery>`, width);
  el.items = items.map((i) => ({ ...i }));
  await settle(el);
  return el;
};
const frameOf = (el: CmMediaGallery, id: string) => $$(el, '.frame').find((f) => f.dataset.id === id)!;
/** Chooses files in the add tile's input, as the file chooser would. */
function choose(el: CmMediaGallery, files: File[]) {
  const input = $(el, '.add input') as HTMLInputElement;
  const dt = new DataTransfer();
  files.forEach((f) => dt.items.add(f));
  input.files = dt.files;
  input.dispatchEvent(new Event('change', { bubbles: true }));
}

beforeAll(async () => {
  const end = Date.now() + 10_000; // tokens.css waits for its font import in Firefox and WebKit
  while (!getComputedStyle(document.documentElement).getPropertyValue('--cm-action-primary') && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
});

describe('cm-media-gallery', () => {
  it('a named list of movable images; the first is the main image with a badge; each has a named menu', async () => {
    const el = await gallery('help-text="PNG or JPG, up to 5 MB each"');
    expect($(el, '.grid').getAttribute('role')).toBe('list');
    expect($(el, '.grid').getAttribute('aria-labelledby')).toBe($(el, '.label').id);
    const f = $$(el, '.frame');
    expect(f.map((x) => x.getAttribute('aria-label'))).toEqual(['Main image: Blue kurta, front', 'Blue kurta, back', 'Image 3', 'Blue kurta, detail']);
    expect(f[1].getAttribute('role')).toBe('button');
    expect(f[1].getAttribute('aria-roledescription')).toBe('movable image');
    expect(f[1].tabIndex).toBe(0);
    expect($(el, `#${f[1].getAttribute('aria-describedby')}`).textContent).toContain('Press Space to pick up');
    expect($$(el, '.badge').length).toBe(1);
    expect(f[0].querySelector('.badge')!.textContent).toBe('Main');
    const menus = $$(el, 'cm-action-menu') as (HTMLElement & { label: string; items: { value?: string }[] })[];
    expect(menus[1].label).toBe('Actions for Blue kurta, back');
    expect(menus[1].items.filter((i) => i.value).map((i) => i.value)).toEqual(['main', 'earlier', 'later', 'alt', 'remove']);
    expect(menus[0].items.filter((i) => i.value).map((i) => i.value)).toEqual(['later', 'alt', 'remove']);
    // The add tile is a file input named by its text and described by the rules.
    const input = $(el, '.add input') as HTMLInputElement;
    expect(input.getAttribute('aria-label')).toBe('Add images');
    expect(input.accept).toBe('image/*');
    expect(input.multiple).toBe(true);
    expect($(el, `#${input.getAttribute('aria-describedby')}`).textContent).toBe('PNG or JPG, up to 5 MB each');
  });

  it('keyboard: Space picks up, arrows choose a place, Space drops; every step is announced and the move fires cm-reorder', async () => {
    const el = await gallery();
    const seen: unknown[] = [];
    el.addEventListener('cm-reorder', (e) => seen.push((e as CustomEvent).detail));
    const b = frameOf(el, 'b');
    key(b, ' '); await settle(el);
    expect(el.announcement).toBe('Picked up Blue kurta, back. Position 2 of 4.');
    key(b, 'ArrowRight'); await settle(el);
    expect(el.announcement).toBe('Position 3 of 4.');
    // The preview moves the tile (CSS order) without moving focus.
    expect(getComputedStyle(b.closest('.item')!).order).toBe('2');
    key(b, 'End'); await settle(el);
    key(b, ' '); await settle(el);
    expect(ids(el)).toEqual(['a', 'c', 'd', 'b']);
    expect(el.announcement).toBe('Moved Blue kurta, back to position 4 of 4.');
    expect(seen).toMatchObject([{ id: 'b', from: 1, to: 3, source: 'keyboard' }]);
    // Escape puts it back.
    const d = frameOf(el, 'd');
    key(d, 'Enter'); key(d, 'Home'); key(d, 'Escape'); await settle(el);
    expect(ids(el)).toEqual(['a', 'c', 'd', 'b']);
    expect(el.announcement).toBe('Move cancelled. Blue kurta, detail is back at position 3.');
  });

  it('moving to the first place makes it the main image; Up and Down move by a row', async () => {
    const el = await gallery('', 640, [...ITEMS, { id: 'e', src: PX }, { id: 'f', src: PX }, { id: 'g', src: PX }]);
    const cols = getComputedStyle($(el, '.grid')).gridTemplateColumns.split(' ').length;
    expect(cols).toBeGreaterThan(1);
    const g = frameOf(el, 'g');
    key(g, ' '); key(g, 'ArrowUp'); await settle(el);
    expect(el.announcement).toBe(`Position ${7 - cols} of 7.`);
    key(g, 'Home'); key(g, ' '); await settle(el);
    expect(ids(el)[0]).toBe('g');
    expect(el.announcement).toBe('Image 7 is now the main image.');
    expect(frameOf(el, 'g').getAttribute('aria-label')).toBe('Main image: Image 1');
    expect(frameOf(el, 'g').querySelector('.badge')).not.toBeNull();
  });

  it('a cancelled cm-reorder keeps the order and says so', async () => {
    const el = await gallery();
    el.addEventListener('cm-reorder', (e) => e.preventDefault());
    expect(el.moveItem('c', 0)).toBe(false);
    expect(ids(el)).toEqual(['a', 'b', 'c', 'd']);
    expect(el.announcement).toBe('Image 3 can\'t be moved there.');
  });

  it('menu: Set as main, Move later, Edit alt text and Remove', async () => {
    const el = await gallery();
    const alt: unknown[] = [], removed: unknown[] = [];
    el.addEventListener('cm-alt-edit', (e) => alt.push((e as CustomEvent).detail));
    el.addEventListener('cm-remove', (e) => removed.push((e as CustomEvent).detail));
    const pick = (i: number, value: string) => $$(el, 'cm-action-menu')[i].dispatchEvent(new CustomEvent('cm-select', { detail: { value }, bubbles: true, composed: true }));
    pick(2, 'main'); await settle(el);
    expect(ids(el)).toEqual(['c', 'a', 'b', 'd']);
    pick(0, 'later'); await settle(el);
    expect(ids(el)).toEqual(['a', 'c', 'b', 'd']);
    pick(1, 'alt'); await settle(el);
    expect(alt).toMatchObject([{ id: 'c', index: 1 }]);
    pick(3, 'remove'); await settle(el);
    expect(ids(el)).toEqual(['a', 'c', 'b']);
    expect(removed).toMatchObject([{ id: 'd', index: 3 }]);
    expect(el.announcement).toBe('Removed Blue kurta, detail.');
    // A cancelled cm-remove keeps the image.
    el.addEventListener('cm-remove', (e) => e.preventDefault(), { once: true });
    pick(0, 'remove'); await settle(el);
    expect(ids(el)).toEqual(['a', 'c', 'b']);
  });

  it('upload states: progress, failed with the reason, Try again', async () => {
    const el = await gallery();
    el.setProgress('d', 45); await settle(el);
    const d = frameOf(el, 'd');
    expect(d.getAttribute('aria-label')).toBe('Blue kurta, detail, uploading, 45%');
    expect((d.querySelector('.bar span') as HTMLElement).style.inlineSize).toBe('45%');
    const menu = $$(el, 'cm-action-menu')[3] as HTMLElement & { items: { value?: string; label?: string }[] };
    expect(menu.items.map((i) => i.label)).toEqual(['Cancel upload']);
    el.setProgress('d', 250); await settle(el);
    expect(frameOf(el, 'd').getAttribute('aria-label')).toBe('Blue kurta, detail, uploading, 100%');
    el.setItemError('d', 'Upload failed. Check your connection and try again.'); await settle(el);
    const f = frameOf(el, 'd');
    expect(f.getAttribute('aria-label')).toBe('Blue kurta, detail, upload failed');
    const err = $(el, '.ferr');
    expect(err.textContent).toBe('Upload failed. Check your connection and try again.');
    expect(f.getAttribute('aria-describedby')).toContain(err.id);
    const retries: unknown[] = [];
    el.addEventListener('cm-retry', (e) => retries.push((e as CustomEvent).detail));
    $$(el, 'cm-action-menu')[3].dispatchEvent(new CustomEvent('cm-select', { detail: { value: 'retry' }, bubbles: true, composed: true }));
    expect(retries).toMatchObject([{ id: 'd' }]);
    el.setProgress('d', null); await settle(el);
    expect(frameOf(el, 'd').getAttribute('aria-label')).toBe('Blue kurta, detail');
  });

  it('client checks: wrong type, too large and too many are refused with clear reasons; the rest go to cm-add', async () => {
    const el = await gallery('max-size="1048576" max-files="6"');
    const added: File[][] = [], rejected: { files: File[]; reasons: string[] }[] = [];
    el.addEventListener('cm-add', (e) => added.push((e as CustomEvent).detail.files));
    el.addEventListener('cm-reject', (e) => rejected.push((e as CustomEvent).detail));
    const png = (name: string, size = 1000) => new File([new Uint8Array(size)], name, { type: 'image/png' });
    choose(el, [png('ok1.png'), new File(['%PDF'], 'invoice.pdf', { type: 'application/pdf' }), png('huge.png', 2 * 1024 * 1024), png('ok2.png'), png('ok3.png')]);
    await settle(el);
    expect(added.map((fs) => fs.map((f) => f.name))).toEqual([['ok1.png', 'ok2.png']]);
    expect(rejected[0].files.map((f) => f.name)).toEqual(['invoice.pdf', 'huge.png', 'ok3.png']);
    expect(rejected[0].reasons).toEqual(['invoice.pdf isn\'t an allowed file type.', 'huge.png is larger than 1 MB.', 'You can add up to 6 images.']);
    const msg = $(el, '.msg');
    expect(msg.getAttribute('role')).toBe('alert');
    expect(msg.textContent).toContain('huge.png is larger than 1 MB.');
    // Full: the add tile goes.
    el.items = [...el.items, { id: 'e', src: PX }, { id: 'f', src: PX }]; await settle(el);
    expect($(el, '.add')).toBeNull();
  });

  it('pointer: dragging a tile over another moves it there on release; Escape cancels', async () => {
    const el = await gallery();
    const seen: unknown[] = [];
    el.addEventListener('cm-reorder', (e) => seen.push((e as CustomEvent).detail));
    const a = frameOf(el, 'a');
    const r = a.getBoundingClientRect();
    const c = frameOf(el, 'c').getBoundingClientRect();
    const ev = (t: EventTarget, type: string, x: number, y: number) => t.dispatchEvent(new PointerEvent(type, { bubbles: true, composed: true, cancelable: true, pointerId: 3, isPrimary: true, pointerType: 'mouse', button: 0, clientX: x, clientY: y }));
    ev(a, 'pointerdown', r.left + 10, r.top + 10);
    ev(document, 'pointermove', r.left + 30, r.top + 10);
    ev(document, 'pointermove', c.left + c.width / 2, c.top + c.height / 2);
    await settle(el);
    expect(a.closest('.item')!.classList.contains('lifted')).toBe(true);
    ev(document, 'pointerup', c.left + c.width / 2, c.top + c.height / 2);
    await settle(el);
    expect(ids(el)).toEqual(['b', 'c', 'a', 'd']);
    expect(seen).toMatchObject([{ id: 'a', from: 0, to: 2, source: 'pointer' }]);
    // Escape during a drag: nothing moves.
    const d = frameOf(el, 'd'), dr = d.getBoundingClientRect();
    ev(d, 'pointerdown', dr.left + 10, dr.top + 10);
    ev(document, 'pointermove', r.left + 10, r.top + 10);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    ev(document, 'pointerup', r.left + 10, r.top + 10);
    await settle(el);
    expect(ids(el)).toEqual(['b', 'c', 'a', 'd']);
  });

  it('phone width: 3 columns that fit, no sideways scroll; disabled hides the menus and the add tile', async () => {
    const el = await gallery('', 358, [...ITEMS, { id: 'e', src: PX }]);
    expect(getComputedStyle($(el, '.grid')).gridTemplateColumns.split(' ').length).toBe(3);
    const host = el.getBoundingClientRect();
    for (const li of $$(el, '.item')) expect(li.getBoundingClientRect().right).toBeLessThanOrEqual(host.right + 0.5);
    const narrow = await gallery('', 260);
    expect(getComputedStyle($(narrow, '.grid')).gridTemplateColumns.split(' ').length).toBe(2);
    narrow.disabled = true; await settle(narrow);
    expect($$(narrow, 'cm-action-menu').length).toBe(0);
    expect($(narrow, '.add')).toBeNull();
    key(frameOf(narrow, 'b'), ' '); await settle(narrow);
    expect(narrow.announcement).toBe('');
  });

  it('real keys: Space and arrows on a focused image (Firefox focus, issue #2)', async () => {
    const el = await gallery();
    // A real click first: it gives this test's frame window focus in Firefox (issue #2).
    await userEvent.click($(el, '.label'));
    frameOf(el, 'a').focus();
    await userEvent.keyboard(' ');
    await userEvent.keyboard('{ArrowRight}');
    await userEvent.keyboard(' ');
    await settle(el);
    expect(ids(el)).toEqual(['b', 'a', 'c', 'd']);
    expect(el.shadowRoot!.activeElement).toBe(frameOf(el, 'a'));
  });

  it('bad items are ignored, not drawn', async () => {
    const el = await gallery('', 640, [{ id: 'a', src: PX }, null as unknown as MediaGalleryItem, { src: PX } as MediaGalleryItem]);
    expect($$(el, '.frame').length).toBe(1);
  });
});
