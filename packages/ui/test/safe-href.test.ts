// Review batch 1 (R6): data-driven hrefs. bar-list's guard missed `java\tscript:` and a leading control character
// (URL parsers strip those, so they are still javascript: links), and most components had no guard at all. One
// helper, safeHref() in base.ts, now checks every href a component renders.
import { describe, it, expect, beforeEach } from 'vitest';
import '../src/index.js';
import { safeHref } from '../src/base.js';

const BAD = [
  'javascript:alert(1)', 'JaVaScRiPt:alert(1)', ' javascript:alert(1)', 'java\tscript:alert(1)', 'java\nscript:alert(1)',
  'java\rscript:alert(1)', '\u0001javascript:alert(1)', '\u0000javascript:alert(1)', '\u001fjavascript:alert(1)',
  'data:text/html,<script>alert(1)</script>', 'vbscript:msgbox(1)', 'blob:https://x.example/1', 'file:///etc/passwd',
];
const GOOD = ['/orders/12', 'orders/12', '#section', '?page=2', '//cdn.example.com/x', 'https://example.com/a?b#c', 'http://example.com', 'HTTPS://EXAMPLE.COM', 'mailto:asha@example.com', 'tel:+919800000000'];

beforeEach(() => { document.body.innerHTML = ''; });

describe('safeHref (R6)', () => {
  it('refuses every unsafe scheme, however it is disguised', () => {
    for (const h of BAD) expect(safeHref(h), JSON.stringify(h)).toBeUndefined();
  });
  it('keeps relative, hash, query, http(s), mailto and tel links as written', () => {
    for (const h of GOOD) expect(safeHref(h), h).toBe(h);
  });
  it('refuses empty and non-string values', () => {
    for (const h of ['', '\t\n', undefined, null, 42, {}]) expect(safeHref(h)).toBeUndefined();
  });
  it('agrees with the browser: whatever it keeps parses to an allowed protocol', () => {
    for (const h of [...BAD, ...GOOD]) {
      const kept = safeHref(h);
      if (kept === undefined) continue;
      const a = document.createElement('a');
      a.href = kept;
      expect(['http:', 'https:', 'mailto:', 'tel:'], h).toContain(a.protocol);
    }
  });
});

/** Every link a component renders in its shadow root (and one level of nested components). */
const links = (root: Element): HTMLAnchorElement[] => {
  const out: HTMLAnchorElement[] = [];
  const walk = (r: ShadowRoot | Element) => {
    for (const el of r.querySelectorAll('*')) {
      if (el instanceof HTMLAnchorElement && el.hasAttribute('href')) out.push(el);
      if (el.shadowRoot) walk(el.shadowRoot);
    }
  };
  if (root.shadowRoot) walk(root.shadowRoot);
  return out;
};
const frame = () => new Promise((r) => requestAnimationFrame(() => r(null)));
const json = (v: unknown) => JSON.stringify(v).replace(/'/g, '&#39;');

const CASES: [string, (bad: string) => string][] = [
  ['cm-bar-list', (h) => `<cm-bar-list items='${json([{ label: 'Tee', value: 3, href: h }])}'></cm-bar-list>`],
  ['cm-page-header', (h) => `<cm-page-header heading="Edit" breadcrumbs='${json([{ label: 'Orders', href: h }])}'></cm-page-header>`],
  ['cm-message', (h) => `<cm-message author="Asha" attachments='${json([{ name: 'invoice.pdf', href: h }])}'>Hi</cm-message>`],
  ['cm-link-tabs', (h) => `<cm-link-tabs label="Tabs"><cm-nav-item label="A" current></cm-nav-item><cm-nav-item label="B"></cm-nav-item></cm-link-tabs>`.replace('label="B"', `label="B" href="${h.replace(/"/g, '&quot;')}"`)],
  ['cm-button', (h) => `<cm-button></cm-button>`],
  ['cm-notification-panel', () => '<cm-notification-panel open></cm-notification-panel>'],
];

describe('components never render an unsafe href (R6)', () => {
  for (const [tag, markup] of CASES) {
    it(tag, async () => {
      for (const bad of ['java\tscript:alert(1)', '\u0001javascript:alert(1)', 'javascript:alert(1)', 'data:text/html,x']) {
        document.body.innerHTML = markup(bad);
        const el = document.body.querySelector(tag)! as any;
        // Properties that markup can't carry control characters in reliably are set directly.
        if (tag === 'cm-button') el.href = bad;
        if (tag === 'cm-notification-panel') { el.moreHref = bad; el.items = [{ title: 'Order', href: bad }]; }
        if (tag === 'cm-link-tabs') el.querySelectorAll('cm-nav-item')[1].setAttribute('href', bad);
        await el.updateComplete; await frame(); await el.updateComplete;
        for (const a of links(el)) expect(['http:', 'https:', 'mailto:', 'tel:'], `${tag} ${JSON.stringify(bad)} -> ${a.getAttribute('href')}`).toContain(a.protocol);
      }
    });
  }

  it('safe links are still rendered as links', async () => {
    document.body.innerHTML = `<cm-bar-list items='${json([{ label: 'Tee', value: 3, href: '/products/12' }])}'></cm-bar-list>
      <cm-page-header heading="Edit" breadcrumbs='${json([{ label: 'Orders', href: 'https://admin.example.com/orders' }])}'></cm-page-header>`;
    const [bar, header] = [document.querySelector('cm-bar-list')!, document.querySelector('cm-page-header')!] as any[];
    await bar.updateComplete; await header.updateComplete;
    expect(links(bar).map((a) => a.getAttribute('href'))).toEqual(['/products/12']);
    expect(links(header).map((a) => a.getAttribute('href'))).toContain('https://admin.example.com/orders');
  });
});
