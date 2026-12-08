import { describe, it, expect } from 'vitest';
import { page } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import type { CmChart } from '../src/index.js';

// R47 (chart): the empty-state text sat inside role="img", whose content screen readers never read.
describe('cm-chart with no data', () => {
  it('the "no data" text is readable inside a group named by the label', async () => {
    document.body.innerHTML = '<div style="width:600px"><cm-chart type="bar" label="Orders, last 7 days"></cm-chart></div>';
    const el = document.querySelector('cm-chart') as CmChart;
    await el.updateComplete;
    const plot = el.shadowRoot!.querySelector('[part="plot"]')!;
    expect(plot.getAttribute('role')).toBe('group');
    const empty = el.shadowRoot!.querySelector('.empty')!;
    expect(empty.closest('[role="img"], [aria-hidden="true"]')).toBeNull();
    await expect.element(page.getByRole('group', { name: 'Orders, last 7 days' })).toHaveTextContent('No data for this period');
  });

  it('while loading, the group is busy and says nothing else', async () => {
    document.body.innerHTML = '<div style="width:600px"><cm-chart type="bar" label="Orders" loading></cm-chart></div>';
    const el = document.querySelector('cm-chart') as CmChart;
    await el.updateComplete;
    const plot = el.shadowRoot!.querySelector('[part="plot"]')!;
    expect(plot.getAttribute('aria-busy')).toBe('true');
    expect(el.shadowRoot!.querySelector('.empty')).toBeNull();
  });
});
