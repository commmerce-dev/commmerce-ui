// P36: `check` ran its checks 150ms after load, so a page still laying itself out (a docs table marked as a scroll
// region once fonts arrive) gave a finding on one run and not the next. It now waits for fonts and for the page to
// stop changing (300ms quiet, at most 3s).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { checkPage } from '../lib/check.mjs';
import { launchChromium, open } from '../lib/browser.mjs';

// The page keeps changing for 700ms, then adds a 10px button (a target-size finding) as its last change.
const LATE = `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>Late</title></head>
<body><main><h1>Orders</h1><p id="t">0</p></main><script>
  let n = 0;
  const id = setInterval(() => { document.getElementById('t').textContent = String(++n); }, 100);
  setTimeout(() => { clearInterval(id); document.querySelector('main').insertAdjacentHTML('beforeend', '<button style="width:10px;height:10px;padding:0">x</button>'); }, 700);
</script></body></html>`;
// A font whose request never answers (review P47), and a page that never stops changing.
const HANG = `<!doctype html><html lang="en"><head><title>Font</title></head><body><h1>Orders</h1><script>
  addEventListener('load', () => { const f = new FontFace('Never', 'url(/font-never.woff2)'); document.fonts.add(f); f.load().catch(() => {}); });
</script></body></html>`;
const BUSY = `<!doctype html><html lang="en"><head><title>Busy</title></head><body><h1>Orders</h1><p id="t">0</p><script>
  let n = 0; setInterval(() => { document.getElementById('t').textContent = String(++n); }, 30);
</script></body></html>`;
let server, base;
/** @type {import('node:http').ServerResponse[]} */
const hung = [];
before(async () => {
  server = createServer((req, res) => {
    if (req.url === '/font-never.woff2') { hung.push(res); return; }
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(req.url === '/hang' ? HANG : req.url === '/busy' ? BUSY : LATE);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => { for (const r of hung) r.destroy(); server.closeAllConnections?.(); server.close(); });

test('checks run once the page has settled: a control added at the end of its start-up is seen, every time', async () => {
  for (let i = 0; i < 2; i++) {
    const r = await checkPage(`${base}/`, { widths: [390], axe: false });
    assert.ok(r.findings.some((f) => f.check === 'target-size'), `run ${i + 1}: ${JSON.stringify(r.findings.map((f) => f.check))}`);
  }
});

test('a web font that never finishes does not hold the page open: settling is capped from the start (review P47)', async () => {
  const browser = await launchChromium();
  try {
    const page = await browser.newPage();
    const t0 = Date.now();
    // networkidle never comes either (the font request stays open), so its own 10s limit runs first.
    await open(page, `${base}/hang`);
    const ms = Date.now() - t0;
    assert.ok(ms < 15_000, `open() took ${ms}ms`);
    const busy = await browser.newPage();
    const t1 = Date.now();
    await open(busy, `${base}/busy`);
    const ms2 = Date.now() - t1;
    assert.ok(ms2 < 4_000, `a page that never stops changing settles at the cap: ${ms2}ms`);
  } finally { await browser.close(); }
});
