// Review batch 1 (R11): cm-button type="submit" submitted from a capture listener on its host, before any app click
// handler, so an app that called preventDefault() (a declined "Discard changes?") could not stop it.
import { describe, it, expect, beforeEach } from 'vitest';
import '../src/index.js';

const tick = () => new Promise((r) => setTimeout(r, 10));
const page = async (type = 'submit') => {
  document.body.innerHTML = `<form><div id="wrap"><input name="q" value="a"><cm-button type="${type}">Go</cm-button></div></form>`;
  const form = document.querySelector('form')!;
  const btn = document.querySelector('cm-button')!;
  await btn.updateComplete;
  const log: string[] = [];
  form.addEventListener('submit', (e) => { e.preventDefault(); log.push('submit'); });
  form.addEventListener('reset', () => log.push('reset'));
  return { form, btn, wrap: document.getElementById('wrap')!, log, inner: btn.shadowRoot!.querySelector('button')! };
};

beforeEach(() => { document.body.innerHTML = ''; });

describe('cm-button submit and reset honour preventDefault() (R11)', () => {
  it('submits on click, at once, exactly once', async () => {
    const { btn, log } = await page();
    btn.click();
    expect(log).toEqual(['submit']);
    await tick();
    expect(log).toEqual(['submit']);
  });

  it('a click listener on the button itself that calls preventDefault() stops the submit', async () => {
    const { btn, log } = await page();
    btn.addEventListener('click', (e) => { if (!confirmed) e.preventDefault(); });
    let confirmed = false;
    btn.click(); await tick();
    expect(log).toEqual([]);
    confirmed = true;
    btn.click(); await tick();
    expect(log).toEqual(['submit']);
  });

  it('a listener on an ancestor (delegated, as React does) can stop it too', async () => {
    const { wrap, inner, log } = await page();
    wrap.addEventListener('click', (e) => e.preventDefault());
    inner.click(); await tick();
    expect(log).toEqual([]);
  });

  it('stopPropagation() alone still submits, as a native submit button does; with preventDefault() it does not', async () => {
    const { btn, log } = await page();
    const stop = (e: Event) => e.stopPropagation();
    btn.addEventListener('click', stop);
    btn.click(); await tick();
    expect(log).toEqual(['submit']);
    btn.removeEventListener('click', stop);
    btn.addEventListener('click', (e) => { e.stopPropagation(); e.preventDefault(); });
    btn.click(); await tick();
    expect(log).toEqual(['submit']);
  });

  it('type="reset" is stopped the same way', async () => {
    const { btn, log } = await page('reset');
    const prevent = (e: Event) => e.preventDefault();
    btn.addEventListener('click', prevent);
    btn.click(); await tick();
    expect(log).toEqual([]);
    btn.removeEventListener('click', prevent);
    btn.click(); await tick();
    expect(log).toEqual(['reset']);
  });

  it('a prevented click leaves nothing behind that a later, unrelated click could trigger', async () => {
    const { btn, log } = await page();
    const prevent = (e: Event) => e.preventDefault();
    btn.addEventListener('click', prevent);
    btn.click();
    document.body.click();
    document.querySelector('input')!.click();
    await tick();
    expect(log).toEqual([]);
  });

  it('type="button" (the default) never submits', async () => {
    const { btn, log } = await page('button');
    btn.click(); await tick();
    expect(log).toEqual([]);
  });
});
