import { describe, it, expect, beforeEach } from 'vitest';
import '../src/index.js';
import { announce, trapFocus, rovingFocus, firstFocusable, typeaheadMatch, TypeaheadBuffer } from '../src/index.js';
import type { CmSelect, CmActionMenu } from '../src/index.js';

const tick = (ms = 0) => new Promise((r) => setTimeout(r, ms));
const press = (el: Element, key: string, init: KeyboardEventInit = {}) => {
  const e = new KeyboardEvent('keydown', { key, bubbles: true, composed: true, cancelable: true, ...init });
  el.dispatchEvent(e);
  return e;
};
const live = (politeness: string) => document.querySelector(`.cm-announcer[aria-live="${politeness}"]`) as HTMLElement | null;

beforeEach(() => { document.body.innerHTML = ''; document.documentElement.removeAttribute('dir'); });

describe('typeaheadMatch and TypeaheadBuffer', () => {
  const labels = ['Robinson Mid Rao', 'Robinson', 'Archived', 'Manjunath', 'Rahul'];
  it('matches from the start of the list when nothing is current; a repeated letter cycles; skips disabled', () => {
    expect(typeaheadMatch(labels, 'r', -1)).toBe(0);
    expect(typeaheadMatch(labels, 'r', 0)).toBe(1);
    expect(typeaheadMatch(labels, 'rr', 1)).toBe(4);
    expect(typeaheadMatch(labels, 'rr', 4)).toBe(0);
    expect(typeaheadMatch(labels, 'robinson m', 1)).toBe(0);
    expect(typeaheadMatch(labels, 'robinson', 0), 'a longer string keeps the current item if it matches').toBe(0);
    expect(typeaheadMatch(labels, 'a', -1, [false, false, true])).toBe(-1);
    expect(typeaheadMatch(labels, 'M', -1)).toBe(3);
    expect(typeaheadMatch(labels, 'z', 0)).toBe(-1);
    expect(typeaheadMatch([], 'a', -1)).toBe(-1);
    expect(typeaheadMatch(labels, '', 0)).toBe(-1);
  });
  it('collects letters typed within 500ms; Space joins a word only while typing', () => {
    const b = new TypeaheadBuffer();
    expect(b.add('n', 1000)).toBe('n');
    expect(b.add('e', 1200)).toBe('ne');
    expect(b.typing(1500)).toBe('ne');
    expect(b.typing(1800)).toBe('');
    expect(b.add('x', 1800)).toBe('x');
  });
  it('cm-select: with nothing chosen, a letter finds the FIRST matching option (it used to skip it)', async () => {
    document.body.innerHTML = `<cm-select label="Customer"><option value="r">Robinson Mid Rao</option><option value="r2">Robinson</option></cm-select>`;
    const el = document.querySelector('cm-select') as CmSelect;
    await el.updateComplete;
    press(el.shadowRoot!.querySelector('[role=combobox]')!, 'r');
    await el.updateComplete;
    const box = el.shadowRoot!.querySelector('[role=combobox]')!;
    const id = box.getAttribute('aria-activedescendant');
    expect(id && el.shadowRoot!.getElementById(id)?.textContent?.trim()).toBe('Robinson Mid Rao');
  });
});

describe('cm-action-menu uses the same type-to-jump rule', () => {
  it('a repeated letter cycles through the matches and skips disabled items', async () => {
    document.body.innerHTML = `<cm-action-menu label="Order actions">
      <cm-menu-item value="cancel">Cancel shipment</cm-menu-item>
      <cm-menu-item disabled>Copy label</cm-menu-item>
      <cm-menu-item value="track">Change tracking info</cm-menu-item>
      <cm-menu-item value="delete">Delete order</cm-menu-item>
    </cm-action-menu>`;
    const el = document.querySelector('cm-action-menu') as CmActionMenu;
    await el.updateComplete;
    el.show();
    await el.updateComplete; await el.updateComplete;
    const focused = () => el.shadowRoot!.activeElement?.textContent?.trim();
    const menu = el.shadowRoot!.querySelector('[role=menu]')!;
    const type = async (k: string) => { press(el.shadowRoot!.activeElement ?? menu, k); await el.updateComplete; await el.updateComplete; };
    expect(focused()).toBe('Cancel shipment');
    await type('c');
    expect(focused()).toBe('Change tracking info');
    await type('c');
    expect(focused(), 'cc cycles (it used to look for a label starting with "cc")').toBe('Cancel shipment');
    await tick(600);
    await type('d');
    expect(focused()).toBe('Delete order');
  });
});

describe('announce', () => {
  it('speaks through one hidden polite region (assertive on request), as text, and repeats the same words', async () => {
    announce('Saved');
    const p = live('polite')!;
    expect(p.textContent).toBe('Saved');
    expect(p.getAttribute('aria-atomic')).toBe('true');
    expect(p.getBoundingClientRect().width).toBeLessThanOrEqual(1);
    announce('<img src=x onerror=alert(1)>');
    expect(p.textContent).toBe('<img src=x onerror=alert(1)>');
    expect(p.querySelector('img')).toBeNull();
    announce('<img src=x onerror=alert(1)>');
    expect(p.textContent, 'cleared first, so the same words are spoken again').toBe('');
    await tick(80);
    expect(p.textContent).toBe('<img src=x onerror=alert(1)>');
    announce('Moved to position 2', { politeness: 'assertive' });
    expect(live('assertive')!.textContent).toBe('Moved to position 2');
    expect(document.querySelectorAll('.cm-announcer[aria-live="polite"]')).toHaveLength(1);
  });
  it('speaks from inside an open modal dialog (a region behind it is inert), then from the page again', () => {
    document.body.innerHTML = '<dialog><p>Edit</p></dialog>';
    const d = document.querySelector('dialog')!;
    d.showModal();
    announce('Draft saved');
    expect(live('polite')!.parentElement).toBe(d);
    d.close();
    announce('Closed');
    expect(live('polite')!.parentElement).toBe(document.body);
  });

  // R3 (review batch 1): cm-modal's <dialog> is in its shadow root, where document.querySelectorAll cannot see it.
  const modalDialog = (m: Element) => m.shadowRoot!.querySelector('dialog')!;
  const announcerIn = (root: ParentNode, politeness = 'polite') => root.querySelector(`.cm-announcer[aria-live="${politeness}"]`);

  it('speaks from inside an open cm-modal (its dialog is in a shadow root), then from the page again', async () => {
    document.body.innerHTML = '<cm-modal heading="Edit"><p>Body</p></cm-modal>';
    const m = document.querySelector('cm-modal')! as any;
    await m.updateComplete;
    m.open = true; await m.updateComplete;
    announce('Draft saved');
    expect(announcerIn(modalDialog(m))!.textContent).toBe('Draft saved');
    expect(announcerIn(document.body)).toBeNull();
    m.open = false; await m.updateComplete;
    announce('Closed');
    expect(live('polite')!.parentElement).toBe(document.body);
  });

  it('uses the overlay opened last, not the last one in document order', async () => {
    document.body.innerHTML = '<cm-modal id="b" heading="B"></cm-modal><cm-modal id="a" heading="A"></cm-modal>';
    const a = document.getElementById('a') as any, b = document.getElementById('b') as any;
    await a.updateComplete; await b.updateComplete;
    a.open = true; await a.updateComplete;
    b.open = true; await b.updateComplete;
    announce('On top', { politeness: 'assertive' });
    expect(announcerIn(modalDialog(b), 'assertive')).not.toBeNull();
    b.open = false; await b.updateComplete;
    announce('Back', { politeness: 'assertive' });
    expect(announcerIn(modalDialog(a), 'assertive')).not.toBeNull();
    a.open = false; await a.updateComplete;
  });

  it('a page <dialog> opened from inside a cm-modal is on top of it', async () => {
    document.body.innerHTML = '<cm-modal heading="Edit"><dialog id="confirm"><p>Sure?</p></dialog></cm-modal>';
    const m = document.querySelector('cm-modal')! as any;
    await m.updateComplete;
    m.open = true; await m.updateComplete;
    const confirm = document.getElementById('confirm') as HTMLDialogElement;
    confirm.showModal();
    announce('Confirm the change');
    expect(live('polite')!.parentElement).toBe(confirm);
    confirm.close();
    m.open = false; await m.updateComplete;
  });
});

describe('trapFocus', () => {
  const page = () => {
    document.body.innerHTML = `
      <header><button id="opener">Open</button></header>
      <main><div id="wrap"><p>Text</p><div id="panel"><p>No focus here</p><cm-button id="ok">Save</cm-button><input id="name"></div></div>
        <aside id="already" inert><button>x</button></aside></main>
      <footer><a href="#x">Help</a></footer>`;
    return document.getElementById('panel')!;
  };
  it('makes the rest of the page inert, focuses the first control (inside cm-button), and release restores both', async () => {
    const panel = page();
    await (document.getElementById('ok') as any).updateComplete;
    const opener = document.getElementById('opener') as HTMLButtonElement;
    opener.focus();
    const trap = trapFocus(panel);
    for (const sel of ['header', 'footer', '#wrap > p', '#already']) expect(document.querySelector(sel)!.hasAttribute('inert'), sel).toBe(true);
    expect(panel.hasAttribute('inert')).toBe(false);
    expect(document.querySelector('main')!.hasAttribute('inert')).toBe(false);
    const ok = document.getElementById('ok')!;
    expect(ok.shadowRoot!.activeElement?.tagName).toBe('BUTTON');
    trap.release();
    for (const sel of ['header', 'footer', '#wrap > p']) expect(document.querySelector(sel)!.hasAttribute('inert'), sel).toBe(false);
    expect(document.getElementById('already')!.hasAttribute('inert'), 'what was inert before stays inert').toBe(true);
    expect(document.activeElement).toBe(opener);
    trap.release(); // twice is harmless
    expect(document.activeElement).toBe(opener);
  });
  it('autofocus, then initialFocus, then the container itself; returnFocus: false leaves focus alone', () => {
    const panel = page();
    panel.insertAdjacentHTML('beforeend', '<input id="auto" autofocus>');
    let t = trapFocus(panel, { initialFocus: document.getElementById('name') });
    expect(document.activeElement!.id).toBe('auto');
    t.release();
    document.getElementById('auto')!.remove();
    t = trapFocus(panel, { initialFocus: document.getElementById('name'), returnFocus: false });
    expect(document.activeElement!.id).toBe('name');
    t.release();
    expect(document.activeElement!.id).toBe('name');
    const empty = document.createElement('div');
    empty.tabIndex = -1;
    document.body.append(empty);
    t = trapFocus(empty);
    expect(document.activeElement).toBe(empty);
    t.release();
  });
  it('release() gives focus back to a cm-button opener (its inner button), not <body> (R18)', async () => {
    document.body.innerHTML = '<cm-button id="open">Filters</cm-button><div id="panel"><input id="q" aria-label="Search"></div>';
    const opener = document.getElementById('open') as any;
    await opener.updateComplete;
    const inner = opener.shadowRoot.querySelector('button') as HTMLButtonElement;
    inner.focus();
    expect(document.activeElement).toBe(opener);
    const t = trapFocus(document.getElementById('panel')!);
    expect(document.activeElement!.id).toBe('q');
    t.release();
    expect(document.activeElement).toBe(opener);
    expect(opener.shadowRoot.activeElement).toBe(inner);
  });
  it('keeps announcements audible while trapped', () => {
    const panel = page();
    announce('Ready');
    const t = trapFocus(panel);
    expect(live('polite')!.hasAttribute('inert')).toBe(false);
    t.release();
  });
  it('firstFocusable skips disabled, hidden, inert and tabindex=-1 controls', () => {
    document.body.innerHTML = `<div id="r"><button disabled>a</button><button hidden>b</button><div inert><button>c</button></div>
      <span tabindex="-1">d</span><input type="text" style="display:none"><a href="#y" id="first">e</a><button>f</button></div>`;
    expect(firstFocusable(document.getElementById('r')!)!.id).toBe('first');
    document.body.innerHTML = '<div id="r"><p>none</p></div>';
    expect(firstFocusable(document.getElementById('r')!)).toBeNull();
  });
});

describe('rovingFocus', () => {
  const list = (attrs = '', dir = '') => {
    document.body.innerHTML = `<div role="toolbar" id="bar" ${attrs} ${dir ? `dir="${dir}"` : ''}>
      <button role="radio">Bold</button><button role="radio" aria-disabled="true">Italic</button>
      <button role="radio">Underline</button><button role="radio">Strike</button></div>`;
    const bar = document.getElementById('bar')!;
    return { bar, items: [...bar.querySelectorAll('button')] as HTMLButtonElement[] };
  };
  it('one Tab stop; arrows skip disabled items and loop; Home and End', () => {
    const { bar, items } = list();
    const r = rovingFocus(bar);
    expect(items.map((b) => b.tabIndex)).toEqual([0, -1, -1, -1]);
    items[0].focus();
    expect(press(items[0], 'ArrowDown').defaultPrevented).toBe(true);
    expect(document.activeElement).toBe(items[2]);
    expect(items.map((b) => b.tabIndex)).toEqual([-1, -1, 0, -1]);
    press(items[2], 'ArrowDown'); press(items[3], 'ArrowDown');
    expect(document.activeElement).toBe(items[0]);
    press(items[0], 'ArrowUp');
    expect(document.activeElement).toBe(items[3]);
    press(items[3], 'Home');
    expect(document.activeElement).toBe(items[0]);
    press(items[0], 'End');
    expect(document.activeElement).toBe(items[3]);
    expect(r.index).toBe(3);
    // Left and Right do nothing when vertical; modifier keys are left alone.
    expect(press(items[3], 'ArrowRight').defaultPrevented).toBe(false);
    expect(press(items[3], 'ArrowDown', { ctrlKey: true }).defaultPrevented).toBe(false);
    r.destroy();
    press(items[3], 'Home');
    expect(document.activeElement).toBe(items[3]);
  });
  it('horizontal arrows flip in right-to-left; loop: false stops at the ends', () => {
    const { bar, items } = list('', 'rtl');
    rovingFocus(bar, { orientation: 'horizontal', loop: false });
    items[0].focus();
    press(items[0], 'ArrowLeft');
    expect(document.activeElement).toBe(items[2]);
    press(items[2], 'ArrowRight');
    expect(document.activeElement).toBe(items[0]);
    press(items[0], 'ArrowRight');
    expect(document.activeElement).toBe(items[0]);
  });
  it('typed letters jump (a repeated letter cycles), a click moves the Tab stop, refresh after a change', () => {
    const { bar, items } = list();
    const moved: number[] = [];
    const r = rovingFocus(bar, { onMove: (_, i) => moved.push(i) });
    items[0].focus();
    press(items[0], 's');
    expect(document.activeElement).toBe(items[3]);
    press(items[3], 'u');
    expect(document.activeElement, 'su matches nothing: stays').toBe(items[3]);
    expect(moved).toEqual([3]);
    items[2].focus();
    expect(items.map((b) => b.tabIndex)).toEqual([-1, -1, 0, -1]);
    items[2].setAttribute('aria-disabled', 'true');
    r.refresh();
    expect(items.filter((b) => b.tabIndex === 0)).toHaveLength(1);
    expect(items[2].tabIndex).toBe(-1);
    r.focus(1); // disabled: ignored
    expect(r.index).not.toBe(1);
  });
  it('typeahead: false leaves letters to the page', () => {
    const { bar, items } = list();
    rovingFocus(bar, { typeahead: false });
    items[0].focus();
    expect(press(items[0], 's').defaultPrevented).toBe(false);
    expect(document.activeElement).toBe(items[0]);
  });
});
