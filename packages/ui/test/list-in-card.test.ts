import { describe, it, expect, afterEach } from 'vitest';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import type { CmResourceList } from '../src/index.js';

// 1.26.1: a cm-resource-list directly in a flush cm-card lines its checkboxes up with the card's heading and only
// rounds the corners that meet the card's edge (no rounded grey bar in the middle of the card under the heading).
const frame = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));

async function mount(width: number, heading: boolean, header = false) {
  document.body.innerHTML = `<div style="width:${width}px">
    <cm-card ${heading ? 'heading="Open orders"' : ''} flush>
      <cm-resource-list selectable resource-name="order" style="--cm-table-columns: 1fr 1fr">
        ${header ? '<cm-table-header slot="header"><option>Order</option><option>Customer</option></cm-table-header>' : ''}
        <cm-resource-item value="o1" ${header ? 'columns' : ''}>${header ? '<span>#1042</span><span>Priya S.</span>' : '#1042 · Priya S.'}</cm-resource-item>
        <cm-resource-item value="o2" ${header ? 'columns' : ''}>${header ? '<span>#1041</span><span>Rahul M.</span>' : '#1041 · Rahul M.'}</cm-resource-item>
      </cm-resource-list>
    </cm-card></div>`;
  const card = document.querySelector('cm-card') as HTMLElement & { updateComplete: Promise<unknown> };
  const list = document.querySelector('cm-resource-list') as CmResourceList;
  await card.updateComplete; await list.updateComplete;
  await Promise.all(list.items.map((i) => i.updateComplete));
  await frame(); await frame();
  return { card, list };
}
const left = (el: Element | null | undefined) => el!.getBoundingClientRect().left;

describe('cm-resource-list in a flush cm-card', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  for (const width of [900, 360]) {
    it(`lines the checkboxes up with the heading (${width}px)`, async () => {
      const { card, list } = await mount(width, true);
      const title = left(card.shadowRoot!.querySelector('.title .text'));
      expect(Math.abs(left(list.items[0].shadowRoot!.querySelector('.check')) - title)).toBeLessThanOrEqual(1);
      expect(Math.abs(left(list.shadowRoot!.querySelector('.toolbar .check')) - title)).toBeLessThanOrEqual(1);
    });
  }

  it('squares the top corners under a heading and keeps the bottom ones round', async () => {
    const { list } = await mount(900, true);
    const cs = getComputedStyle(list);
    expect(cs.borderTopLeftRadius).toBe('0px');
    expect(cs.borderTopRightRadius).toBe('0px');
    expect(parseFloat(cs.borderBottomLeftRadius)).toBeGreaterThan(0);
  });

  it('rounds the top corners when the list is the top of the card', async () => {
    const { list } = await mount(900, false);
    expect(parseFloat(getComputedStyle(list).borderTopLeftRadius)).toBeGreaterThan(0);
  });

  it('keeps a slotted table header lined up with the rows', async () => {
    const { list } = await mount(900, true, true);
    const head = document.querySelector('cm-table-header')!;
    const cells = [...head.shadowRoot!.querySelectorAll('.cell[part="cell"]')];
    const row = list.items[0];
    expect(Math.abs(left(cells[0]) - left(row.querySelector('span')))).toBeLessThanOrEqual(1);
    expect(Math.abs(left(cells[1]) - left(row.querySelectorAll('span')[1]))).toBeLessThanOrEqual(1);
  });
});
