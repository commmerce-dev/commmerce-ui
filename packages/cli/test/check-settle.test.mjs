// P36: `check` ran its checks 150ms after load, so a page still laying itself out (a docs table marked as a scroll
// region once fonts arrive) gave a finding on one run and not the next. It now waits for fonts and for the page to
// stop changing (300ms quiet, at most 3s).
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { checkPage } from '../lib/check.mjs';

// The page keeps changing for 700ms, then adds a 10px button (a target-size finding) as its last change.
const LATE = `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>Late</title></head>
<body><main><h1>Orders</h1><p id="t">0</p></main><script>
  let n = 0;
  const id = setInterval(() => { document.getElementById('t').textContent = String(++n); }, 100);
  setTimeout(() => { clearInterval(id); document.querySelector('main').insertAdjacentHTML('beforeend', '<button style="width:10px;height:10px;padding:0">x</button>'); }, 700);
</script></body></html>`;
let server, base;
before(async () => {
  server = createServer((req, res) => { res.writeHead(200, { 'content-type': 'text/html' }); res.end(LATE); });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

test('checks run once the page has settled: a control added at the end of its start-up is seen, every time', async () => {
  for (let i = 0; i < 2; i++) {
    const r = await checkPage(`${base}/`, { widths: [390], axe: false });
    assert.ok(r.findings.some((f) => f.check === 'target-size'), `run ${i + 1}: ${JSON.stringify(r.findings.map((f) => f.check))}`);
  }
});
