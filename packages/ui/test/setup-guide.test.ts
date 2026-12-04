import { describe, it, expect, beforeAll } from 'vitest';
import { userEvent } from 'vitest/browser';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import type { CmSetupGuide, CmSetupStep, CmStepper } from '../src/index.js';

const frames = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(() => r(null))));
async function mount<T extends HTMLElement>(markup: string, sel: string, width = 640): Promise<T> {
  document.body.innerHTML = `<div style="width:${width}px">${markup}</div>`;
  const el = document.querySelector(sel) as T & { updateComplete: Promise<unknown> };
  await el.updateComplete; await frames(); await el.updateComplete;
  return el;
}
const $ = (el: Element, sel: string) => el.shadowRoot!.querySelector(sel) as HTMLElement;
const $$ = (el: Element, sel: string) => [...el.shadowRoot!.querySelectorAll(sel)] as HTMLElement[];
const settle = async (...els: { updateComplete: Promise<unknown> }[]) => {
  for (let i = 0; i < 3; i++) { for (const e of els) await e.updateComplete; await frames(); }
};

beforeAll(async () => {
  const end = Date.now() + 10_000; // tokens.css waits for its font import in Firefox and WebKit
  while (!getComputedStyle(document.documentElement).getPropertyValue('--cm-action-primary') && Date.now() < end) await new Promise((r) => setTimeout(r, 20));
});

const GUIDE = `<cm-setup-guide heading="Set up your store" description="Finish these steps to start selling.">
  <cm-setup-step heading="Add your first product" complete>Add a product with a photo and a price.
    <cm-button slot="actions" variant="primary">Add product</cm-button></cm-setup-step>
  <cm-setup-step heading="Customise your online store">Pick a theme and add your logo.
    <cm-button slot="actions" variant="primary">Customise theme</cm-button></cm-setup-step>
  <cm-setup-step heading="Set up payments">Turn on UPI and cards.</cm-setup-step>
</cm-setup-guide>`;

describe('cm-setup-guide', () => {
  it('a titled list of steps; progress counts the done ones; the first step still to do starts open', async () => {
    const el = await mount<CmSetupGuide>(GUIDE, 'cm-setup-guide');
    const steps = el.steps as CmSetupStep[];
    await settle(el, ...steps);
    expect($(el, 'section').getAttribute('aria-labelledby')).toBe($(el, '[role="heading"]').id);
    expect($(el, '[role="heading"]').getAttribute('aria-level')).toBe('2');
    expect($(el, '[role="heading"]').textContent).toBe('Set up your store');
    expect($(el, '.desc').textContent).toBe('Finish these steps to start selling.');
    expect($(el, '.progress span').textContent).toBe('1 of 3 done');
    expect($(el, '.steps').getAttribute('role')).toBe('list');
    expect(steps.map((s) => s.getAttribute('role'))).toEqual(['listitem', 'listitem', 'listitem']);
    expect(steps.map((s) => s.open)).toEqual([false, true, false]);
    // Steps take the next heading level; the circle is a pressed toggle named after the step.
    expect($(steps[1], '[role="heading"]').getAttribute('aria-level')).toBe('3');
    const mark = $(steps[0], '.mark');
    expect(mark.getAttribute('aria-pressed')).toBe('true');
    expect(mark.getAttribute('aria-label')).toBe('Mark "Add your first product" as done');
    expect($(steps[2], '.mark').getAttribute('aria-pressed')).toBe('false');
    // The open step's title controls a region named by it; closed steps hide theirs.
    const title = $(steps[1], '.title');
    expect(title.getAttribute('aria-expanded')).toBe('true');
    const body = $(steps[1], '.body');
    expect(title.getAttribute('aria-controls')).toBe(body.id);
    expect(body.getAttribute('aria-labelledby')).toBe(title.id);
    expect(body.hidden).toBe(false);
    expect($(steps[2], '.body').hidden).toBe(true);
    // Nothing is announced on load.
    expect($(el, '[role="status"]').textContent).toBe('');
  });

  it('one step open at a time; a title closes its own step again', async () => {
    const el = await mount<CmSetupGuide>(GUIDE, 'cm-setup-guide');
    const steps = el.steps as CmSetupStep[];
    $(steps[2], '.title').click(); await settle(el, ...steps);
    expect(steps.map((s) => s.open)).toEqual([false, false, true]);
    $(steps[2], '.title').click(); await settle(el, ...steps);
    expect(steps.map((s) => s.open)).toEqual([false, false, false]);
  });

  it('ticking the open step announces progress and opens the next step to do; finishing the last step fires cm-complete', async () => {
    const el = await mount<CmSetupGuide>(GUIDE, 'cm-setup-guide');
    const steps = el.steps as CmSetupStep[];
    const toggles: boolean[] = [];
    let completes = 0;
    el.addEventListener('cm-step-toggle', (e) => toggles.push((e as CustomEvent).detail.complete));
    el.addEventListener('cm-complete', () => completes++);
    $(steps[1], '.mark').click(); await settle(el, ...steps);
    expect(toggles).toEqual([true]);
    expect(steps[1].complete).toBe(true);
    expect(steps.map((s) => s.open)).toEqual([false, false, true]);
    expect($(el, '.progress span').textContent).toBe('2 of 3 done');
    expect($(el, '[role="status"]').textContent).toBe('2 of 3 done');
    $(steps[2], '.mark').click(); await settle(el, ...steps);
    expect(el.isComplete).toBe(true);
    expect($(el, '.progress span').textContent).toBe('All 3 done');
    expect(completes).toBe(1);
    // Unticking makes it incomplete again, so finishing again fires it again.
    $(steps[2], '.mark').click(); await settle(el, ...steps);
    expect(el.isComplete).toBe(false);
    expect($(el, '.progress span').textContent).toBe('2 of 3 done');
    $(steps[2], '.mark').click(); await settle(el, ...steps);
    expect(completes).toBe(2);
  });

  it('cm-step-toggle is cancelable, for steps the app marks done from real data', async () => {
    const el = await mount<CmSetupGuide>(GUIDE, 'cm-setup-guide');
    const steps = el.steps as CmSetupStep[];
    el.addEventListener('cm-step-toggle', (e) => e.preventDefault());
    $(steps[2], '.mark').click(); await settle(el, ...steps);
    expect(steps[2].complete).toBe(false);
    expect($(el, '.progress span').textContent).toBe('1 of 3 done');
    // Setting `complete` from code still counts.
    steps[2].complete = true; await settle(el, ...steps);
    expect($(el, '.progress span').textContent).toBe('2 of 3 done');
  });

  it('the chevron hides and shows the steps; dismiss is cancelable and hides the guide by default', async () => {
    const el = await mount<CmSetupGuide>(GUIDE.replace('<cm-setup-guide ', '<cm-setup-guide dismissible '), 'cm-setup-guide');
    const toggle = $(el, 'button[part="toggle"]');
    expect(toggle.getAttribute('aria-expanded')).toBe('true');
    expect(toggle.getAttribute('aria-label')).toBe('Hide steps');
    expect(toggle.getAttribute('aria-controls')).toBe($(el, '.steps').id);
    let opened: boolean | undefined;
    el.addEventListener('cm-toggle', (e) => { opened = (e as CustomEvent).detail.open; });
    toggle.click(); await settle(el);
    expect(el.collapsed).toBe(true);
    expect(opened).toBe(false);
    expect($(el, '.steps').hidden).toBe(true);
    expect(toggle.getAttribute('aria-label')).toBe('Show steps');
    expect($(el, '.progress span').textContent).toBe('1 of 3 done'); // progress stays in view

    const dismiss = $(el, 'button[part="dismiss"]');
    expect(dismiss.getAttribute('aria-label')).toBe('Dismiss setup guide');
    const stop = (e: Event) => e.preventDefault();
    el.addEventListener('cm-dismiss', stop);
    dismiss.click(); await settle(el);
    expect(el.hidden).toBe(false);
    el.removeEventListener('cm-dismiss', stop);
    dismiss.click(); await settle(el);
    expect(el.hidden).toBe(true);
    expect(el.getBoundingClientRect().height).toBe(0);
  });

  it('keyboard: Tab reaches each circle and title; Enter on a title opens it; Space on a circle ticks it', async () => {
    const el = await mount<CmSetupGuide>(GUIDE, 'cm-setup-guide');
    const steps = el.steps as CmSetupStep[];
    // A real click first: it gives this test's frame window focus in Firefox (issue #2).
    await userEvent.click($(el, '[role="heading"]'));
    $(steps[2], '.mark').focus();
    await userEvent.keyboard('{Tab}');
    expect(steps[2].shadowRoot!.activeElement).toBe($(steps[2], '.title'));
    await userEvent.keyboard('{Enter}'); await settle(el, ...steps);
    expect(steps[2].open).toBe(true);
    await userEvent.keyboard('{Shift>}{Tab}{/Shift}');
    await userEvent.keyboard(' '); await settle(el, ...steps);
    expect(steps[2].complete).toBe(true);
  });

  it('no description and no dismiss button unless asked; the media slot shows only on wide cards', async () => {
    const el = await mount<CmSetupGuide>(`<cm-setup-guide>
      <cm-setup-step heading="Connect a domain">Use your own address.<img slot="media" alt="" width="160" height="90"
        src="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='90'/%3E"></cm-setup-step>
    </cm-setup-guide>`, 'cm-setup-guide', 720);
    const step = el.steps[0];
    await settle(el, step);
    expect($(el, '[role="heading"]').textContent).toBe('Setup guide');
    expect($(el, '.desc')).toBeNull();
    expect($(el, 'button[part="dismiss"]')).toBeNull();
    expect($(el, '.progress span').textContent).toBe('0 of 1 done');
    expect(step.open).toBe(true);
    expect($(step, '.media').getBoundingClientRect().width).toBe(160);
    (el.parentElement as HTMLElement).style.width = '360px'; await settle(el, step);
    expect($(step, '.media').getBoundingClientRect().width).toBe(0);
  });
});

const STEPS = `steps='[{"label":"Store details"},{"label":"Shipping","description":"Zones and rates"},{"label":"Payments"},{"label":"Launch"}]'`;

describe('cm-stepper', () => {
  it('an ordered list; steps before current are done, current is marked, the rest wait', async () => {
    const el = await mount<CmStepper>(`<cm-stepper label="Store setup" current="1" ${STEPS}></cm-stepper>`, 'cm-stepper', 800);
    const ol = $(el, 'ol');
    expect(ol.getAttribute('aria-label')).toBe('Store setup');
    const items = $$(el, 'li');
    expect(items).toHaveLength(4);
    expect(items.map((li) => li.getAttribute('aria-current'))).toEqual([null, 'step', null, null]);
    expect(items[0].querySelector('.name')!.textContent).toBe('Store details');
    expect(items[0].querySelector('.sr')!.textContent).toBe(', Done');
    expect($$(el, '.marker').map((m) => m.textContent!.trim())).toEqual(['', '2', '3', '4']);
    expect($$(el, '.marker')[0].querySelector('cm-icon')!.getAttribute('name')).toBe('check');
    expect($$(el, '.line.done')).toHaveLength(1);
    expect($(el, 'button')).toBeNull(); // not clickable unless asked
    expect($(el, '.desc')).toBeNull(); // descriptions only when vertical
    // Wide enough: every name shows; the "Step 2 of 4" line is hidden.
    expect($$(el, '.name')[3].getBoundingClientRect().width).toBeGreaterThan(20);
    expect(getComputedStyle($(el, '.position')).display).toBe('none');
  });

  it('narrow: markers only, and one line saying where the merchant is; the names stay for screen readers', async () => {
    const el = await mount<CmStepper>(`<cm-stepper current="2" ${STEPS}></cm-stepper>`, 'cm-stepper', 360);
    expect(getComputedStyle($(el, '.position')).display).toBe('block');
    expect($(el, '.position').textContent!.replace(/\s+/g, ' ')).toBe('Step 3 of 4: Payments');
    expect($(el, '.position').getAttribute('aria-hidden')).toBe('true');
    expect($$(el, '.text')[0].getBoundingClientRect().width).toBeLessThanOrEqual(1);
    expect($(el, 'ol').getAttribute('aria-label')).toBe('Progress');
    expect(el.scrollWidth).toBeLessThanOrEqual(360);
  });

  it('clickable: finished steps are buttons that fire cm-step-select; current and later steps are not', async () => {
    const el = await mount<CmStepper>(`<cm-stepper clickable current="2" ${STEPS}></cm-stepper>`, 'cm-stepper', 800);
    const buttons = $$(el, 'button');
    expect(buttons).toHaveLength(2);
    const got: number[] = [];
    el.addEventListener('cm-step-select', (e) => got.push((e as CustomEvent).detail.index));
    buttons[1].click();
    expect(got).toEqual([1]);
    el.current = 1; await el.updateComplete;
    expect($$(el, 'button')).toHaveLength(1);
  });

  it('vertical with descriptions; an error step says so; current past the end means all done', async () => {
    const el = await mount<CmStepper>(`<cm-stepper orientation="vertical" current="4"
      steps='[{"label":"Store details"},{"label":"Shipping","description":"Zones and rates","error":true},{"label":"Payments"},{"label":"Launch"}]'></cm-stepper>`, 'cm-stepper', 320);
    expect($(el, '.desc').textContent).toBe('Zones and rates');
    const items = $$(el, 'li');
    expect(items.every((li) => li.getAttribute('aria-current') === null)).toBe(true);
    expect(items[1].querySelector('.sr')!.textContent).toBe(', Needs attention');
    expect(items[1].querySelector('cm-icon')!.getAttribute('name')).toBe('alert');
    expect(items[3].querySelector('.sr')!.textContent).toBe(', Done');
    const r = items.map((li) => li.getBoundingClientRect());
    expect(r[1].top).toBeGreaterThan(r[0].bottom - 1); // stacked
    expect($(el, '.position')).toBeNull();
  });

  it('ignores bad input: no steps, a negative current, junk entries', async () => {
    const el = await mount<CmStepper>(`<cm-stepper current="-3" steps='[{"label":"A"},null,{"nolabel":1},{"label":"B"}]'></cm-stepper>`, 'cm-stepper');
    expect($$(el, 'li')).toHaveLength(2);
    expect($$(el, 'li')[0].getAttribute('aria-current')).toBe('step');
    el.steps = []; await el.updateComplete;
    expect($$(el, 'li')).toHaveLength(0);
    expect($(el, '.position')).toBeNull();
  });
});
