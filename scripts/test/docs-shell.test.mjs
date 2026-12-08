// The docs site's own frame (review P13, the review of the docs pages): the phone tab bar's labels fit at 320 and
// 390px, and a component page offers "On this page" at the top on wide screens (its sticky column starts below the
// example viewer). Real Chromium against the built docs; skipped until `npm run docs:build` has run.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const docs = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs');
const built = existsSync(join(docs, 'vendor', 'version.js'));
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.json': 'application/json', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };
let server, base, browser;

before(async () => {
  if (!built) return;
  server = createServer((req, res) => {
    let f = join(docs, decodeURIComponent(new URL(req.url, 'http://x').pathname));
    if (!f.startsWith(docs)) { res.writeHead(403); return res.end(); }
    if (existsSync(f) && statSync(f).isDirectory()) f = join(f, 'index.html');
    if (!existsSync(f)) { res.writeHead(404); return res.end(); }
    res.writeHead(200, { 'content-type': types[extname(f)] ?? 'application/octet-stream' });
    res.end(readFileSync(f));
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
  const { chromium } = await import('playwright');
  browser = await chromium.launch();
});
after(async () => { await browser?.close(); server?.close(); });

async function open(hash, width) {
  const page = await browser.newPage({ viewport: { width, height: 844 } });
  // The wordmark comes from commmerce.com: not needed here.
  await page.route(/^https?:\/\/(?!127\.0\.0\.1)/, (r) => r.abort());
  await page.goto(`${base}/dev.html#${hash}`);
  await page.waitForFunction(() => document.querySelector('#bottomnav')?.shadowRoot?.querySelector('.label'));
  await page.waitForTimeout(300);
  return page;
}

for (const width of [320, 390]) {
  test(`phone tab bar labels are not cut off at ${width}px`, { skip: !built && 'docs not built' }, async () => {
    const page = await open('/components/button', width);
    const labels = await page.evaluate(() => [...document.querySelector('#bottomnav').shadowRoot.querySelectorAll('.label')]
      .map((l) => ({ text: l.textContent, fits: l.scrollWidth <= l.clientWidth })));
    await page.close();
    assert.ok(labels.length >= 3);
    for (const l of labels) assert.ok(l.fits, `"${l.text}" is cut off`);
  });
}

test('a component page offers "On this page" above the example viewer at 1280px', { skip: !built && 'docs not built' }, async () => {
  const page = await open('/components/button', 1280);
  const r = await page.evaluate(() => {
    const top = document.querySelector('.page-head > .toc--top');
    const viewer = document.querySelector('#viewer');
    return { shown: !!top && getComputedStyle(top).display !== 'none', above: !!top && top.getBoundingClientRect().bottom <= viewer.getBoundingClientRect().top };
  });
  await page.close();
  assert.deepEqual(r, { shown: true, above: true });
});
