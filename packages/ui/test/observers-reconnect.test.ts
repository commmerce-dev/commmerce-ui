// Review batch 1 (R16): components that stop their ResizeObservers in disconnectedCallback never started them again
// when moved (a keyed list reordering, a portal): cm-app-frame kept its layout, charts kept a stale size, table and
// tab fades and timeline clamps went stale. Each test moves the element, then resizes its new container: only a
// live observer can notice that.
import { describe, it, expect, beforeEach } from 'vitest';
import '../src/index.js';

const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
const settle = async (el: any) => { for (let i = 0; i < 4; i++) { await frame(); await el.updateComplete; } };
const LONG = 'Called about the order and agreed a new delivery slot next week, after the courier missed the first one twice. '.repeat(4);

/** Mounts `markup` in container A, moves the element to container B (same width), then sets B to `to` px wide. */
const moveThenResize = async (markup: string, from: number, to: number, prep?: (el: any) => void) => {
  document.body.innerHTML = `<div id="a" style="width:${from}px">${markup}</div><div id="b" style="width:${from}px"></div>`;
  const el = document.getElementById('a')!.firstElementChild as any;
  prep?.(el);
  await settle(el);
  const before = el;
  document.getElementById('b')!.append(el);
  await settle(el);
  return { el: before, resize: async () => { document.getElementById('b')!.style.width = `${to}px`; await settle(el); } };
};

beforeEach(() => { document.body.innerHTML = ''; });

describe('observers are re-attached after a move (R16)', () => {
  it('cm-app-frame switches between side and bottom navigation after a move', async () => {
    const { el, resize } = await moveThenResize('<cm-app-frame><cm-page heading="Orders">x</cm-page></cm-app-frame>', 1200, 600);
    expect(el.wide).toBe(true);
    await resize();
    expect(el.wide).toBe(false);
  });

  it('cm-chart follows its new width after a move', async () => {
    const { el, resize } = await moveThenResize(`<cm-chart type="bar" label="Orders" labels='["Mon","Tue","Wed"]' series='[{"name":"Online","values":[1,2,3]}]'></cm-chart>`, 600, 400);
    expect(el._w).toBeGreaterThan(450);
    await resize();
    expect(el._w).toBeLessThan(410);
  });

  it('cm-data-table updates its overflow after a move', async () => {
    // Data set before the move: setting it afterwards would re-render, and updated() re-observes even without the fix.
    const { el, resize } = await moveThenResize('<cm-data-table caption="Sales"></cm-data-table>', 1400, 300, (t) => {
      t.columns = ['Product name', 'Customer name', 'Shipping address', 'Order total', 'Payment status'].map((label, i) => ({ key: `c${i}`, label }));
      t.rows = [{ c0: 'Cotton tee, white, large', c1: 'Asha Rao', c2: '12 MG Road, Bengaluru 560001', c3: '₹1,299.00', c4: 'Paid' }];
    });
    expect(el._overflows).toBe(false);
    await resize();
    expect(el._overflows).toBe(true);
  });

  it('cm-timeline-item re-measures its clamp after a move', async () => {
    const { el, resize } = await moveThenResize(`<cm-timeline><cm-timeline-item heading="Call logged" lines="2">${LONG}</cm-timeline-item></cm-timeline>`, 4000, 300);
    const item = el.querySelector('cm-timeline-item') as any;
    await settle(item);
    expect(item._overflow).toBe(false);
    await resize(); await settle(item);
    expect(item._overflow).toBe(true);
  });

  it('cm-link-tabs updates its fade after a move', async () => {
    const tabs = ['General', 'Payments', 'Checkout', 'Shipping and delivery', 'Taxes and duties', 'Notifications'].map((l, i) => `<cm-nav-item label="${l}" href="#t${i}" ${i ? '' : 'current'}></cm-nav-item>`).join('');
    // 1400 -> 700: not across the 640px narrow switch, whose host observer re-renders anyway; only the row observer sees it.
    const { el, resize } = await moveThenResize(`<cm-link-tabs label="Settings">${tabs}</cm-link-tabs>`, 1400, 700);
    expect(el._more).toBe('');
    await resize();
    expect(el._more).not.toBe('');
  });

  it('cm-status-tabs updates its fade after a move', async () => {
    const opts = ['My tasks', 'All open', 'Waiting on customer', 'Overdue this week', 'Closed last month', 'Archived'].map((l, i) => `<option value="v${i}" ${i ? '' : 'selected'}>${l}</option>`).join('');
    const { el, resize } = await moveThenResize(`<cm-status-tabs>${opts}</cm-status-tabs>`, 1400, 700);
    expect(el._more).toBe('');
    await resize();
    expect(el._more).not.toBe('');
  });
});
