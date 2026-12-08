// The hosted loader as an app uses it: a page loads packages/ui/dist/commmerce-ui.js over HTTP, the way
// /commmerceui/v/<version>/commmerce-ui.js is served, in real browsers.
//   1. A screen of core components: they are all registered and no on-demand file is downloaded.
//   2. A screen with on-demand components in its HTML and one added later from script: each is registered and
//      rendered, and nothing errors.
// Run after `npm run build`:  node scripts/check-loader.mjs [chromium,webkit]
import { createServer } from 'node:http';
import { readFileSync, existsSync } from 'node:fs';
import { join, resolve, extname, normalize } from 'node:path';
import { chromium, firefox, webkit } from 'playwright';

const root = resolve(import.meta.dirname, '..');
const browsers = (process.argv[2] ?? 'chromium').split(',');
const engines = { chromium, firefox, webkit };
const unknown = browsers.filter((b) => !Object.hasOwn(engines, b));
if (unknown.length) { console.error(`unknown browser: ${unknown.join(', ')} (use chromium, firefox or webkit)`); process.exit(2); }
const mounts = { '/ui/': join(root, 'packages/ui/dist'), '/tokens/': join(root, 'packages/tokens/dist') };
const pages = {
  '/core.html': `<cm-page><cm-page-header slot="header" heading="Orders"></cm-page-header>
    <cm-card heading="Open orders"><cm-text-field label="Search"></cm-text-field><cm-button variant="primary">Save</cm-button>
    <cm-resource-list><cm-resource-item value="1">#1042</cm-resource-item></cm-resource-list></cm-card></cm-page>`,
  '/lazy.html': `<cm-page><cm-card heading="Schedule"><cm-calendar></cm-calendar></cm-card>
    <cm-card heading="Ship on"><cm-date-picker label="Ship on"></cm-date-picker></cm-card>
    <cm-data-table><table><thead><tr><th>Order</th></tr></thead><tbody><tr><td>#1042</td></tr></tbody></table></cm-data-table></cm-page>
    <script type="module">setTimeout(() => document.body.insertAdjacentHTML('beforeend', '<cm-signature-field label="Sign"></cm-signature-field>'), 300);</script>`,
};
const doc = (body) => `<!doctype html><html><head><meta charset="utf-8"><link rel="stylesheet" href="/tokens/tokens.css">
  <script type="module" src="/ui/commmerce-ui.js"></script></head><body>${body}</body></html>`;
const types = { '.js': 'text/javascript', '.css': 'text/css', '.html': 'text/html', '.woff2': 'font/woff2', '.json': 'application/json' };

const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'http://x').pathname);
  if (pages[path]) { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(doc(pages[path])); }
  const mount = Object.keys(mounts).find((m) => path.startsWith(m));
  const file = mount && normalize(join(mounts[mount], path.slice(mount.length)));
  if (!file || !file.startsWith(mounts[mount]) || !existsSync(file)) { res.writeHead(404); return res.end(); }
  res.writeHead(200, { 'content-type': types[extname(file)] ?? 'application/octet-stream' });
  res.end(readFileSync(file));
});
await new Promise((r) => server.listen(0, '127.0.0.1', r));
const base = `http://127.0.0.1:${server.address().port}`;

let failed = 0;
const fail = (msg) => { failed++; console.error(`  FAIL ${msg}`); };
for (const name of browsers) {
  const browser = await engines[name].launch();
  for (const path of Object.keys(pages)) {
    const page = await browser.newPage();
    const errors = [], chunks = [];
    page.on('pageerror', (e) => errors.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text()); });
    page.on('request', (r) => { const u = new URL(r.url()).pathname; if (u.startsWith('/ui/chunks/')) chunks.push(u.split('/').pop()); });
    await page.goto(base + path);
    await page.waitForTimeout(400); // the script on lazy.html adds an element after 300ms
    await page.waitForLoadState('networkidle');
    const r = await page.evaluate(() => {
      const used = [...new Set([...document.querySelectorAll('*')].map((e) => e.localName).filter((n) => n.startsWith('cm-')))];
      return { used, undefined: used.filter((t) => !customElements.get(t)), empty: used.filter((t) => customElements.get(t) && !document.querySelector(t).shadowRoot) };
    });
    const lazyFiles = chunks.filter((c) => /^(calendar|data-table|date-picker|signature-field)-/.test(c));
    console.log(`${name} ${path}: ${r.used.length} components, ${chunks.length} chunk files (${lazyFiles.map((c) => c.replace(/-[A-Z0-9]+\.js$/, '')).join(', ') || 'no on-demand ones'})`);
    if (r.undefined.length) fail(`${name} ${path}: not registered: ${r.undefined.join(', ')}`);
    if (r.empty.length) fail(`${name} ${path}: registered but not rendered: ${r.empty.join(', ')}`);
    if (errors.length) fail(`${name} ${path}: errors: ${errors.slice(0, 3).join(' | ')}`);
    if (path === '/core.html' && lazyFiles.length) fail(`${name} ${path}: downloaded on-demand files it doesn't use: ${lazyFiles.join(', ')}`);
    if (path === '/lazy.html' && lazyFiles.length < 4) fail(`${name} ${path}: expected calendar, data-table, date-picker and signature-field files, got ${lazyFiles.join(', ')}`);
    await page.close();
  }
  await browser.close();
}
server.close();
if (failed) process.exit(1);
console.log('loader: ok');
