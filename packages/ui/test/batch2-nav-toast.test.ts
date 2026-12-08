// Review batch 2, R37: toast lifecycle. `closed` settles after `open = false`, the region drops a closed toast
// (it no longer counts against max), and two showToast() calls in one tick keep their order.
import { describe, it, expect, beforeEach } from 'vitest';
import '../src/index.js';
import { showToast } from '../src/index.js';
import type { CmToast } from '../src/index.js';

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const within = <T>(p: Promise<T>, ms = 500) => Promise.race([p, wait(ms).then(() => 'pending' as const)]);

beforeEach(() => { document.body.innerHTML = ''; });

describe('R37: toast lifecycle', () => {
  it('`closed` settles with "close" when asked for only after open = false', async () => {
    const t = showToast('Saved', { duration: 10000 });
    await wait(200);
    await t.updateComplete;
    t.open = false;
    await t.updateComplete;
    expect(await within(t.closed)).toBe('close');
  });

  it('`closed` asked for before open = false still settles once', async () => {
    const t = showToast('Saved', { duration: 10000 });
    await wait(200);
    const p = t.closed;
    t.open = false;
    expect(await within(p)).toBe('close');
  });

  it('dismiss() keeps its own reason', async () => {
    const t = showToast('Saved', { duration: 10000 });
    await wait(200);
    t.dismiss('action');
    await t.updateComplete;
    expect(await within(t.closed)).toBe('action');
  });

  it('a toast closed with open = false leaves the region and does not count against max', async () => {
    const first = showToast('one', { duration: 10000 });
    await wait(200);
    const region = first.parentElement as HTMLElement & { max: number };
    region.max = 1;
    first.open = false;
    await first.updateComplete; await wait(0);
    expect(first.isConnected).toBe(false);
    const second = showToast('two', { duration: 10000 });
    expect(second.isConnected).toBe(true);
    expect([...region.querySelectorAll('cm-toast')]).toEqual([second]);
  });

  it('two showToast() calls in one tick on a fresh page appear in call order', async () => {
    const a = showToast('first', { duration: 10000 });
    const b = showToast('second', { duration: 10000 });
    const c = showToast('third', { duration: 10000 });
    await wait(250);
    const region = document.querySelector('cm-toast-region')!;
    expect([...region.querySelectorAll<CmToast>('cm-toast')].map((t) => t.message)).toEqual(['first', 'second', 'third']);
    expect([a, b, c].every((t) => t.isConnected)).toBe(true);
  });
});
