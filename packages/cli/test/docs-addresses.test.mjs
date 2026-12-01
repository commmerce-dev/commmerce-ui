// Docs addresses opened directly (pasted into the address bar or followed from another site), in Chromium.
// Internal links are written as #/start/ai; the site's own addresses are #start--ai. Both must open the page.
// Needs `node scripts/build-docs.mjs` first.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { launchChromium } from '../lib/browser.mjs';
import { startStatic, ROOT } from './harness.mjs';

const built = existsSync(join(ROOT, 'docs', 'vendor', 'cdn.js'));
const skip = !built && 'docs not built';
let site, browser;

before(async () => {
  if (!built) return;
  site = await startStatic({ dir: join(ROOT, 'docs'), mount: '/commmerceui/' });
  browser = await launchChromium();
});
after(async () => { await browser?.close(); site?.close(); });

async function open(hash) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  await page.goto(`${site.base}/commmerceui/dev.html${hash}`);
  await page.waitForSelector('#main h1');
  return { page, errors, h1: (await page.textContent('#main h1')).trim(), hash: await page.evaluate(() => location.hash) };
}

test('#/start/ai opens the page and the address bar shows #start--ai', { skip }, async () => {
  const { page, errors, h1, hash } = await open('#/start/ai');
  assert.equal(h1, 'Working with AI');
  assert.equal(hash, '#start--ai');
  assert.deepEqual(errors, []);
  await page.close();
});

test('the plain form still works, and #/ is the home page', { skip }, async () => {
  const plain = await open('#start--ai');
  assert.equal(plain.h1, 'Working with AI');
  assert.equal(plain.hash, '#start--ai');
  await plain.page.close();
  const home = await open('#/');
  assert.match(home.h1, /^Build apps/);
  assert.equal(home.hash, '');
  await home.page.close();
});

test('an old #/ address follows its redirect, and a section link scrolls to the section', { skip }, async () => {
  const old = await open('#/getting-started');
  assert.equal(old.h1, 'Quickstart');
  assert.equal(old.hash, '#start');
  await old.page.close();
  const { page, hash } = await open('#/start/ai?s=quick-start');
  assert.equal(hash, '#start--ai');
  await page.waitForFunction(() => scrollY > 0);
  const top = await page.$eval('#quick-start', (h) => h.getBoundingClientRect().top);
  assert.ok(top >= 0 && top < 300, `Quick start heading should be near the top, was at ${top}px`);
  await page.close();
});

test('an unknown #/ address shows Page not found', { skip }, async () => {
  const { page, h1, hash } = await open('#/no/such/page');
  assert.equal(h1, 'Page not found');
  assert.equal(hash, '#no--such--page');
  await page.close();
});
