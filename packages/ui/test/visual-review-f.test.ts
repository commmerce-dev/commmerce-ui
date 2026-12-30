// By-eye review of every open overlay in the docs (Dec 2026): placement, scroll fades, row styles and insets.
import { describe, it, expect, beforeEach, beforeAll } from 'vitest';
import { page } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import { icons } from '@commmerce/icons';

const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
const settle = async (el: any) => { await new Promise((r) => setTimeout(r)); await el.updateComplete; await frames(); };
const mount = async <T extends HTMLElement>(markup: string, width = 480): Promise<T> => {
  document.body.innerHTML = `<div id="box" style="width:${width}px;padding:20px">${markup}</div>`;
  const el = document.getElementById('box')!.firstElementChild as T;
  await (el as any).updateComplete;
  await frames();
  return el;
};
const part = (el: Element, sel: string) => el.shadowRoot!.querySelector(sel) as HTMLElement;
const parts = (el: Element, sel: string) => [...el.shadowRoot!.querySelectorAll<HTMLElement>(sel)];
const px = (el: Element, prop: string) => Number.parseFloat(getComputedStyle(el).getPropertyValue(prop));
/** A token resolved to the rgb() string getComputedStyle returns for a background. */
const bg = (token: string) => {
  const probe = document.createElement('div');
  probe.style.background = `var(--cm-${token})`;
  document.body.append(probe);
  const c = getComputedStyle(probe).backgroundColor;
  probe.remove();
  return c;
};
const options = (n: number, selected = -1) => Array.from({ length: n }, (_, i) => `<option value="o${i}"${i === selected ? ' selected' : ''}>Option ${i + 1}</option>`).join('');

beforeAll(async () => {
  const end = Date.now() + 10_000;
  while (!getComputedStyle(document.documentElement).getPropertyValue('--cm-space-20') && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
  await page.viewport(1100, 900);
});
beforeEach(() => { document.body.innerHTML = ''; });

describe('a multiple combobox that grows when it opens', () => {
  it('puts the list under the whole box, not where the one-row box ended', async () => {
    const tags = ['Cotton', 'Linen', 'Silk', 'Wool', 'Denim', 'Khadi', 'Rayon', 'Jute', 'Velvet'];
    const el = await mount<any>(`<cm-combobox label="What they sell" multiple style="width:320px">
      ${tags.map((t) => `<option value="${t}" selected>${t}</option>`).join('')}<option value="other">Other</option></cm-combobox>`);
    const box = part(el, '.box');
    const closed = box.getBoundingClientRect().height;
    part(el, 'input').focus();
    part(el, 'input').click();
    await settle(el); await frames();
    const r = box.getBoundingClientRect();
    expect(r.height).toBeGreaterThan(closed + 20); // every tag shows: the box grew by at least a row
    const pop = part(el, '.pop');
    expect(pop.matches(':popover-open')).toBe(true);
    expect(Math.abs(pop.getBoundingClientRect().top - (r.bottom + 4))).toBeLessThanOrEqual(1);
  });
});

describe('scroll fades on lists (no scrollbars)', () => {
  it('select: a fade below while there is more below, above once scrolled, none at the ends', async () => {
    const el = await mount<any>(`<cm-select label="Status">${options(20)}</cm-select>`);
    part(el, '.box').click(); await settle(el);
    const list = part(el, '[role=listbox]');
    expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
    expect(list.hasAttribute('data-cm-more-above')).toBe(false);
    expect(list.hasAttribute('data-cm-more-below')).toBe(true);
    const after = getComputedStyle(list, '::after');
    expect(after.position).toBe('sticky');
    expect(after.backgroundImage).toContain('gradient');
    list.scrollTop = 60; list.dispatchEvent(new Event('scroll')); await frames();
    expect(list.hasAttribute('data-cm-more-above')).toBe(true);
    expect(list.hasAttribute('data-cm-more-below')).toBe(true);
    list.scrollTop = list.scrollHeight; list.dispatchEvent(new Event('scroll')); await frames();
    expect(list.hasAttribute('data-cm-more-above')).toBe(true);
    expect(list.hasAttribute('data-cm-more-below')).toBe(false);
    // The fades take no room: the last option still ends at the list's bottom padding.
    const last = parts(el, '[role=option]').at(-1)!;
    expect(list.getBoundingClientRect().bottom - last.getBoundingClientRect().bottom).toBeLessThanOrEqual(6);
  });
  it('select: a short list has no fades; closing removes them', async () => {
    const el = await mount<any>(`<cm-select label="Status">${options(3)}</cm-select>`);
    part(el, '.box').click(); await settle(el);
    const list = part(el, '[role=listbox]');
    expect(list.hasAttribute('data-cm-more-above') || list.hasAttribute('data-cm-more-below')).toBe(false);
    const big = await mount<any>(`<cm-select label="Status">${options(20)}</cm-select>`);
    part(big, '.box').click(); await settle(big);
    expect(part(big, '[role=listbox]').hasAttribute('data-cm-more-below')).toBe(true);
    big.open = false; await settle(big);
    expect(part(big, '[role=listbox]').hasAttribute('data-cm-more-below')).toBe(false);
  });
  it('combobox: the option groups list fades at the bottom instead of ending on a group line', async () => {
    const el = await mount<any>(`<cm-combobox label="Field" show-group>
      <optgroup label="Lead"><option value="a">Company</option><option value="b">Email</option><option value="c">Phone</option></optgroup>
      <optgroup label="Contact"><option value="d">Full name</option><option value="e">Email</option></optgroup>
      <optgroup label="Account"><option value="f">Account name</option><option value="g">GSTIN</option></optgroup></cm-combobox>`);
    part(el, 'input').click(); await settle(el);
    const list = part(el, '[role=listbox]');
    expect(list.scrollHeight).toBeGreaterThan(list.clientHeight);
    expect(list.hasAttribute('data-cm-more-below')).toBe(true);
    expect(list.hasAttribute('data-cm-more-above')).toBe(false);
  });
  it('time picker: fades, and the active time is never cut at an edge or under a fade', async () => {
    const el = await mount<any>('<cm-time-picker label="Pickup" value="23:30" locale="en-GB"></cm-time-picker>');
    el.show(); await settle(el);
    const list = part(el, '[role=listbox]');
    expect(list.hasAttribute('data-cm-more-above')).toBe(true);
    const fade = px(list, 'scroll-padding-top');
    expect(fade).toBe(24);
    for (let i = 0; i < 12; i++) {
      part(el, 'input').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
      await settle(el);
      const opt = part(el, '[role=option].active').getBoundingClientRect(), lr = list.getBoundingClientRect();
      expect(opt.top).toBeGreaterThanOrEqual(lr.top + fade - 1);
      expect(opt.bottom).toBeLessThanOrEqual(lr.bottom - fade + 1);
    }
  });
  it('date range picker (report): the presets list fades; the months list fades only at the bottom', async () => {
    document.body.style.height = '';
    const el = await mount<any>('<cm-date-range-picker label="Report" variant="report" locale="en-GB" start="2026-11-01" end="2026-11-05"></cm-date-range-picker>', 600);
    el.show(); await settle(el); await frames();
    const months = part(el, '.r-months');
    expect(months.hasAttribute('data-cm-more-above')).toBe(false);
    if (months.scrollHeight - months.clientHeight - months.scrollTop > 1) expect(months.hasAttribute('data-cm-more-below')).toBe(true);
    const presets = part(el, '.r-presets');
    presets.style.maxHeight = '160px';
    presets.scrollTop = 0; presets.dispatchEvent(new Event('scroll')); await frames(); await frames();
    expect(presets.hasAttribute('data-cm-more-below')).toBe(true);
    expect(presets.hasAttribute('data-cm-more-above')).toBe(false);
  });
});

describe('one selected style and one highlight style for list rows', () => {
  it('time picker: the chosen time is black when it is also the active row (as on open)', async () => {
    const el = await mount<any>('<cm-time-picker label="Pickup" value="10:00"></cm-time-picker>');
    el.show(); await settle(el);
    const opt = part(el, '[role=option][aria-selected=true]');
    expect(opt.classList.contains('active')).toBe(true);
    expect(getComputedStyle(opt).backgroundColor).toBe(bg('action-primary'));
  });
  it('select: the chosen option stays black when active; another active option is bg-hover', async () => {
    const el = await mount<any>(`<cm-select label="Status">${options(4, 1)}</cm-select>`);
    part(el, '.box').click(); await settle(el);
    const sel = part(el, '[role=option][aria-selected=true]');
    expect(sel.classList.contains('active')).toBe(true);
    expect(getComputedStyle(sel).backgroundColor).toBe(bg('action-primary'));
    el._active = 2; await settle(el);
    expect(getComputedStyle(parts(el, '[role=option]')[2]).backgroundColor).toBe(bg('bg-hover'));
  });
  it('combobox: the chosen option stays black when active', async () => {
    const el = await mount<any>(`<cm-combobox label="Status" value="o1">${options(4)}</cm-combobox>`);
    part(el, 'input').click(); await settle(el);
    el._active = 1; await settle(el);
    const sel = part(el, '[role=option][aria-selected=true]');
    expect(sel.classList.contains('active')).toBe(true);
    expect(getComputedStyle(sel).backgroundColor).toBe(bg('action-primary'));
  });
  it('command palette: the highlighted row is the black menu row with white text and no bar', async () => {
    const el = await mount<any>('<cm-command-palette></cm-command-palette>');
    el.actions = [{ label: 'Actions', items: [{ title: 'New lead', description: 'Add a lead', icon: 'plus', shortcut: 'mod+shift+l' }, { title: 'New task' }] }];
    el.show(); await settle(el);
    const row = parts(el, '[role=option]')[0];
    expect(row.classList.contains('active')).toBe(true);
    expect(getComputedStyle(row).backgroundColor).toBe(bg('bg-panel-header'));
    expect(getComputedStyle(row).boxShadow).toBe('none');
    const white = document.createElement('div'); white.style.color = 'var(--cm-text-on-dark)'; document.body.append(white);
    expect(getComputedStyle(row.querySelector('.title')!).color).toBe(getComputedStyle(white).color);
    expect(getComputedStyle(parts(el, '[role=option]')[1]).backgroundColor).toBe('rgba(0, 0, 0, 0)');
    el.close(); await settle(el);
  });
  it('global search: the highlighted row is the same row as in the palette, with no bar on one side', async () => {
    const el = await mount<any>('<cm-global-search value="ravi"></cm-global-search>');
    el.results = [{ label: 'Leads', items: [{ title: 'Ravi Stores', description: 'Lead', icon: 'user' }, { title: 'Ravi Foods' }] }];
    el.open = true; await settle(el);
    part(el, 'input').focus();
    part(el, 'input').dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true, composed: true }));
    await settle(el);
    const row = parts(el, '[role=option]')[0], cs = getComputedStyle(row);
    expect(row.classList.contains('active')).toBe(true);
    expect([cs.boxShadow, cs.borderInlineStartWidth]).toEqual(['none', '0px']);
    expect(cs.backgroundColor).toBe(bg('bg-panel-header'));
    expect(cs.color).toBe(bg('text-on-dark'));
    expect(getComputedStyle(part(el, '.desc')).color).toBe(bg('text-on-dark-secondary'));
    expect(getComputedStyle(parts(el, '[role=option]')[1]).backgroundColor).toBe('rgba(0, 0, 0, 0)');
  });
  for (const look of ['default', 'refined']) {
    it(`date range presets (report, ${look} look): the pressed preset is the black row, no bar, no bold`, async () => {
      if (look === 'refined') document.documentElement.setAttribute('data-cm-look', 'refined');
      try {
        const el = await mount<any>('<cm-date-range-picker label="Report" variant="report" locale="en-GB" start="2026-11-01" end="2026-11-05"></cm-date-range-picker>', 600);
        el.show(); await settle(el);
        part(el, '[data-preset="last-7-days"]').click(); await settle(el);
        const pressed = part(el, '.preset[aria-pressed=true]');
        expect(getComputedStyle(pressed).backgroundColor).toBe(bg('action-primary'));
        expect(getComputedStyle(pressed).fontWeight).toBe('400');
        expect(getComputedStyle(pressed, '::before').content).toBe('none');
        const other = part(el, '.preset[aria-pressed=false]');
        expect(getComputedStyle(other).backgroundColor).toBe('rgba(0, 0, 0, 0)');
      } finally {
        document.documentElement.removeAttribute('data-cm-look');
      }
    });
  }
});

describe('overlay insets', () => {
  it('modal and side panel: the title starts 20px in, the same as the body and the footer', async () => {
    for (const tag of ['cm-modal', 'cm-side-panel']) {
      const el = await mount<any>(`<${tag} heading="Rename"><p>Body</p><cm-button slot="footer">Save</cm-button></${tag}>`);
      el.show(); await settle(el);
      expect(px(part(el, '.head'), 'padding-inline-start')).toBe(20);
      expect(px(part(el, '.body'), 'padding-inline-start')).toBe(20);
      expect(px(part(el, '.foot'), 'padding-inline-start')).toBe(20);
      el.close(); await settle(el);
    }
  });
  it('notification panel: the title, the row icons and the footer share one 16px inset', async () => {
    const el = await mount<any>(`<cm-notification-panel><cm-notification-item time="2m">New order</cm-notification-item>
      <cm-toggle slot="footer" label="Only unread"></cm-toggle></cm-notification-panel>`);
    el.show(); await settle(el);
    const panel = part(el, '.panel').getBoundingClientRect();
    const title = part(el, '.head h2').getBoundingClientRect();
    const icon = part(el, '.ic').getBoundingClientRect();
    expect(Math.round(title.left - panel.left)).toBe(16);
    expect(Math.round(icon.left - panel.left)).toBe(16);
    expect(px(part(el, '.footer'), 'padding-inline-start')).toBe(16);
    el.close(); await settle(el);
  });
});

describe('date pickers sit 4px from the field, like every other popover', () => {
  it('date picker and date range picker', async () => {
    for (const markup of ['<cm-date-picker label="Date"></cm-date-picker>', '<cm-date-range-picker label="Dates"></cm-date-range-picker>']) {
      const el = await mount<any>(markup);
      el.open = true; await settle(el);
      const field = part(el, '.wrap').getBoundingClientRect(), pop = part(el, '.pop').getBoundingClientRect();
      expect(Math.abs(pop.top - (field.bottom + 4))).toBeLessThanOrEqual(1);
      el.open = false; await settle(el);
    }
  });
});

describe('lock icon', () => {
  it('is in the set and draws in cm-icon', async () => {
    expect(icons.lock).toMatch(/^M/);
    const el = await mount<any>('<cm-icon name="lock"></cm-icon>');
    expect(el.shadowRoot!.querySelector('path')!.getAttribute('d')).toBe(icons.lock);
  });
});
