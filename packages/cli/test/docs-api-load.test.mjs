// Docs pages don't wait for the component manifest (custom-elements.json, about 1.5 MB), in Chromium. The page renders
// at once with a placeholder where the API tables go, and the tables fill in when the manifest arrives.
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

/** Opens a docs address with custom-elements.json held back until release() (or answered with `status`). */
async function open(hash, { status } = {}) {
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  let release;
  const held = new Promise((r) => { release = r; });
  await page.route('**/custom-elements.json', async (r) => {
    if (status) return r.fulfill({ status, body: '' });
    await held;
    return r.continue();
  });
  await page.goto(`${site.base}/commmerceui/dev.html${hash}`);
  await page.waitForSelector('#main h1');
  return { page, errors, release };
}
const h1 = (page) => page.textContent('#main h1').then((t) => t.trim());

test('Home and a component page render while the manifest is still loading; the API tables fill in after', { skip }, async () => {
  const home = await open('');
  assert.match(await h1(home.page), /^Build apps/);
  home.release(); await home.page.close();

  const { page, errors, release } = await open('#components--button');
  assert.equal(await h1(page), 'Button');
  assert.match(await page.textContent('[data-api-tag="cm-button"]'), /Loading the API reference for cm-button/);
  assert.equal(await page.$('#props-cm-button'), null);
  release();
  await page.waitForSelector('#props-cm-button');
  assert.equal(await page.$('[data-api-tag]'), null);
  assert.ok(await page.$eval('#props-cm-button + .tbl-wrap', (t) => t.querySelectorAll('tbody tr').length) > 1, 'the properties table has rows');
  assert.deepEqual(errors, []);
  await page.close();
});

test('a link straight to a properties table scrolls there once the table arrives', { skip }, async () => {
  const { page, release } = await open('#/components/button?s=props-cm-button');
  assert.equal(await h1(page), 'Button');
  release();
  await page.waitForSelector('#props-cm-button');
  await page.waitForFunction(() => scrollY > 0);
  const top = await page.$eval('#props-cm-button', (h) => h.getBoundingClientRect().top);
  assert.ok(top >= 0 && top < 300, `Properties heading should be near the top, was at ${top}px`);
  await page.close();
});

test('if the manifest fails, the page still works and says to reload', { skip }, async () => {
  const { page, errors } = await open('#components--button', { status: 404 });
  assert.equal(await h1(page), 'Button');
  await page.waitForFunction(() => /didn't load/.test(document.querySelector('[data-api-tag]')?.textContent ?? ''));
  assert.match(await page.textContent('[data-api-tag="cm-button"]'), /didn't load\. Reload the page/);
  assert.deepEqual(errors, []);
  await page.close();
});
