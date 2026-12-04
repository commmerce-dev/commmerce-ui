// The hosted loader (commmerce-ui.js, src/autoload.ts): core components are registered at once, every other component
// the first time the page uses its tag. This file imports only the loader, so nothing else registers components.
import { describe, it, expect, afterEach } from 'vitest';
import '@commmerce/tokens/tokens.css';
import { load, discover } from '../src/autoload.js';
import { lazyComponents } from '../src/autoload-map.js';

const sources = import.meta.glob('../src/components/*.ts', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const allTags = Object.values(sources).flatMap((s) => [...s.matchAll(/define\(\s*['"](cm-[a-z0-9-]+)['"]/g)].map((m) => m[1]));
const defined = (tag: string, ms = 5000) => Promise.race([
  customElements.whenDefined(tag).then(() => true),
  new Promise<boolean>((r) => setTimeout(() => r(false), ms)),
]);

describe('commmerce-ui.js loader', () => {
  afterEach(() => { document.body.innerHTML = ''; });

  it('registers the core components at once and leaves the rest for later', () => {
    for (const tag of ['cm-button', 'cm-card', 'cm-page', 'cm-text-field', 'cm-modal', 'cm-toast-region', 'cm-resource-list']) {
      expect(customElements.get(tag), tag).toBeTruthy();
    }
    expect(customElements.get('cm-calendar')).toBeUndefined();
    expect(customElements.get('cm-signature-field')).toBeUndefined();
  });

  it('knows every component: each tag is either core or loadable on demand', () => {
    expect(allTags.length).toBeGreaterThan(80);
    const unknown = allTags.filter((t) => !customElements.get(t) && !lazyComponents[t]);
    expect(unknown).toEqual([]);
  });

  it('loads a component when it is added to the page', async () => {
    document.body.innerHTML = '<div><cm-calendar></cm-calendar></div>';
    expect(await defined('cm-calendar')).toBe(true);
    expect(document.querySelector('cm-calendar')!.shadowRoot).toBeTruthy();
  });

  it('finds components nested in added content, and keeps properties set before the component loaded', async () => {
    const bar = document.createElement('cm-progress-bar') as HTMLElement & { value: number | null };
    bar.value = 40;
    const wrap = document.createElement('section');
    wrap.innerHTML = '<div><cm-date-picker label="Ship on"></cm-date-picker></div>';
    wrap.append(bar);
    document.body.append(wrap);
    expect(await defined('cm-date-picker')).toBe(true);
    expect(await defined('cm-progress-bar')).toBe(true);
    expect(bar.value).toBe(40);
    expect(bar.shadowRoot).toBeTruthy();
  });

  it('loads components already in the page when it starts (discover on the document)', async () => {
    document.body.innerHTML = '<cm-timeline></cm-timeline>';
    await discover(document);
    expect(customElements.get('cm-timeline')).toBeTruthy();
  });

  it('needs discover() for content in your own shadow roots', async () => {
    const host = document.body.appendChild(document.createElement('div'));
    const root = host.attachShadow({ mode: 'open' });
    root.innerHTML = '<cm-sparkline></cm-sparkline>';
    await new Promise((r) => setTimeout(r, 50));
    expect(customElements.get('cm-sparkline')).toBeUndefined();
    await discover(root);
    expect(customElements.get('cm-sparkline')).toBeTruthy();
  });

  it('load() registers named components and ignores tags it does not know', async () => {
    await load('CM-CHART', 'cm-not-a-component', 'div');
    expect(customElements.get('cm-chart')).toBeTruthy();
    await expect(load('cm-chart')).resolves.toBeUndefined();
  });

  it('every on-demand entry registers its tag', async () => {
    const tags = Object.keys(lazyComponents);
    await load(...tags);
    expect(tags.filter((t) => !customElements.get(t))).toEqual([]);
  });
});
