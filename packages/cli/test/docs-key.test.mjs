// The key form on the docs page "Get a review key" (/apps/key, #apps--key), in Chromium. The service's /public/keys
// and /public/config are stubbed in the browser, so these tests check the page: what it sends, what it shows, the
// details a link fills in, and the Turnstile widget (the service's own tests cover its rules and refusals).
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
  site = await startStatic({ dir: join(ROOT, 'docs'), mount: '/commmerceui/', apiBase: 'http://127.0.0.1:9' });
  browser = await launchChromium();
});
after(async () => { await browser?.close(); site?.close(); });

const OK = { status: 'pending', kind: 'third-party', team: 'ext-acme-orders', daily_quota: 10, message: 'Check your inbox at a•••@acme.example: Commmerce emails your key with the command to add it, usually within a few minutes. The key is never shown here.' };

/** Opens the page with stubbed endpoints; `keys` answers POST /public/keys and records each body. */
async function openKey(hash = 'apps--key', { keys = () => ({ status: 202, body: OK }), config = { turnstile: null } } = {}) {
  const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
  const errors = []; page.on('pageerror', (e) => errors.push(e.message));
  const sent = [];
  await page.route('**/public/config', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(config) }));
  await page.route('**/public/keys', (r) => { const b = JSON.parse(r.request().postData() ?? '{}'); sent.push(b); const a = keys(b); return r.fulfill({ status: a.status, contentType: 'application/json', body: JSON.stringify(a.body) }); });
  await page.goto(`${site.base}/commmerceui/dev.html#${hash}`);
  await page.waitForSelector('#key-form cm-text-field[name="email"]');
  await page.waitForFunction(() => customElements.get('cm-text-field') && customElements.get('cm-button'));
  return { page, errors, sent };
}
const input = (page, name) => page.locator(`#key-form cm-text-field[name="${name}"] input`);

test('a link fills in the details (and leaves them out of the address bar); sending shows the answer, never a key', { skip }, async () => {
  const { page, errors, sent } = await openKey('/apps/key?email=asha%40acme.example&name=Asha&team=Orders+%26+co');
  assert.equal(await input(page, 'email').inputValue(), 'asha@acme.example');
  assert.equal(await input(page, 'name').inputValue(), 'Asha');
  assert.equal(await input(page, 'team').inputValue(), 'Orders & co');
  assert.equal(await page.evaluate(() => location.hash), '#apps--key', 'details not left in the address');
  await page.click('#key-send');
  await page.waitForSelector('#key-sent');
  assert.deepEqual(sent, [{ email: 'asha@acme.example', name: 'Asha', team: 'Orders & co' }]);
  assert.match(await page.locator('#key-sent').textContent(), /Check your inbox at a•••@acme\.example/);
  assert.equal(await page.locator('#key-form').isVisible(), false);
  assert.deepEqual(errors, []);
  await page.close();
});

test('markup in a link is shown as text, and over-long values are cut to the limits', { skip }, async () => {
  const evil = '"><img src=x onerror="window.__pwned=1">';
  const { page } = await openKey(`apps--key?name=${encodeURIComponent(evil)}&team=${'t'.repeat(100)}`);
  assert.equal(await input(page, 'name').inputValue(), evil);
  assert.equal((await input(page, 'team').inputValue()).length, 60);
  assert.equal(await page.evaluate(() => window.__pwned ?? null), null);
  assert.equal(await page.locator('#main img[src="x"]').count(), 0);
  await page.close();
});

test('empty fields are refused before sending; a service refusal is shown and the form stays filled in', { skip }, async () => {
  const { page, sent } = await openKey('apps--key', { keys: () => ({ status: 429, body: { error: { code: 'rate_limited', message: 'Too many key requests. Try again tomorrow.' } } }) });
  await page.click('#key-send');
  await page.waitForFunction(() => /required fields/.test(document.querySelector('#key-result')?.textContent ?? ''));
  assert.equal(sent.length, 0);
  await input(page, 'email').fill('asha@acme.example'); await input(page, 'name').fill('Asha'); await input(page, 'team').fill('Orders');
  await page.click('#key-send');
  await page.waitForFunction(() => /Too many key requests/.test(document.querySelector('#key-result')?.textContent ?? ''));
  assert.equal(sent.length, 1);
  assert.equal(await input(page, 'email').inputValue(), 'asha@acme.example');
  assert.equal(await page.locator('#key-send').getAttribute('loading'), null, 'loading state cleared');
  await page.close();
});

test('Turnstile: the widget uses the key form action, its token is sent, and it is reset after a refusal (Cloudflare stubbed)', { skip }, async () => {
  let n = 0;
  const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
  const sent = [];
  await page.route('**/public/config', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ turnstile: { site_key: '0xTEST', action: 'feedback', key_action: 'key' } }) }));
  await page.route('**/public/keys', (r) => { sent.push(JSON.parse(r.request().postData())); n++; return r.fulfill({ status: n === 1 ? 403 : 202, contentType: 'application/json', body: JSON.stringify(n === 1 ? { error: { code: 'challenge_failed', message: 'The anti-spam check failed. Reload the page and try again.' } } : OK) }); });
  await page.route('https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit', (r) => r.fulfill({ contentType: 'text/javascript', body: `
    window.turnstile = { _token: '', render(el, o) { window.__ts = o; el.textContent = 'challenge'; setTimeout(() => { this._token = 'tok-' + o.action; }, 200); return 'w1'; },
      getResponse() { return this._token; }, reset() { window.__resets = (window.__resets || 0) + 1; this._token = 'tok2-' + window.__ts.action; } };` }));
  await page.goto(`${site.base}/commmerceui/dev.html#apps--key?email=asha%40acme.example&name=Asha&team=Orders`);
  await page.waitForFunction(() => window.__ts);
  assert.equal(await page.evaluate(() => location.hash), '#apps--key', 'details not left in the address');
  assert.deepEqual(await page.evaluate(() => ({ sitekey: window.__ts.sitekey, action: window.__ts.action })), { sitekey: '0xTEST', action: 'key' });
  await page.waitForFunction(() => customElements.get('cm-button') && window.turnstile.getResponse());
  await page.click('#key-send');
  await page.waitForFunction(() => /anti-spam check failed/.test(document.querySelector('#key-result')?.textContent ?? ''));
  assert.equal(await page.evaluate(() => window.__resets), 1);
  await page.click('#key-send');
  await page.waitForSelector('#key-sent');
  assert.deepEqual(sent.map((b) => b.turnstile_token), ['tok-key', 'tok2-key']);
  await page.close();
});

test('the agent page points to the key form', { skip }, async () => {
  const page = await browser.newPage({ viewport: { width: 390, height: 900 } });
  await page.goto(`${site.base}/commmerceui/dev.html#apps--review`);
  await page.waitForSelector('#main h1');
  assert.ok(await page.locator('#main a[href="#/apps/key"]').count() >= 2);
  await page.close();
});
