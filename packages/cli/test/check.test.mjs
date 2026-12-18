// `check` against local pages in real Chromium: a page with problems, a page built with Commmerce UI.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { checkPage } from '../lib/check.mjs';
import { cli, UI_CDN, TOKENS_CSS } from './harness.mjs';

let site;
const BAD = `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>Bad</title></head><body>
  <div style="width:900px">Too wide</div>
  <p style="font-size:10px">Tiny print</p>
  <button style="width:16px;height:16px;padding:0">x</button>
  <select><option>One</option></select>
  <img src="data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==">
  <cm-not-a-thing></cm-not-a-thing>
</body></html>`;
const GOOD = `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>Orders</title>
  <link rel="stylesheet" href="/tokens.css"><script type="module" src="/commmerceui/v/1.0.0/cdn.js"></script></head>
  <body style="margin:0;font-family:sans-serif"><main style="padding:16px">
  <h1>Orders</h1>
  <cm-text-field label="Search orders"></cm-text-field>
  <cm-button variant="primary">Create order</cm-button>
  </main></body></html>`;
// The help centre feedback table of Dec 2026: a long comment in one row squeezed the date and the article title to one
// word per line, and a column was blank in every row. TABLE_GOOD is the same data set up the way the docs say.
const LONG = 'This article did not help because '.repeat(40).trim();
const feedbackRows = (cell) => Array.from({ length: 4 }, (_, i) => `<tr><td${cell.date}>18 Nov 2026 at 9:22 PM</td><td>${cell.wrap('How can I display the logo and Google Map in the website\'s footer section?', 2)}</td><td>Yes</td><td>${cell.blank}</td><td>${cell.wrap(i === 0 ? LONG : 'Fine', 3)}</td></tr>`).join('');
const tablePage = (head, body) => `<!doctype html><html lang="en"><head><meta name="viewport" content="width=device-width"><title>Feedback</title>
  <link rel="stylesheet" href="/tokens.css"><script type="module" src="/commmerceui/v/1.0.0/cdn.js"></script></head>
  <body style="margin:0;font-family:sans-serif"><main style="padding:16px"><h1>What readers said</h1>
  <cm-data-table><table><thead><tr>${head}</tr></thead><tbody>${body}</tbody></table></cm-data-table></main></body></html>`;
const TABLE_BAD = tablePage('<th>When</th><th>Article</th><th>Helpful</th><th>Reason</th><th>Their words</th>',
  feedbackRows({ date: '', wrap: (t) => t, blank: '' }));
const TABLE_GOOD = tablePage('<th data-type="date">When</th><th>Article</th><th>Helpful</th><th>Their words</th>',
  feedbackRows({ date: '', wrap: (t, n) => `<div data-lines="${n}">${t}</div>`, blank: null }).replace(/<td><\/td>/g, '').replace(/<td>null<\/td>/g, ''));
// Things that must NOT be reported (nd@ reviews of #74 and #79): comments that mention dates or versions (clamped and
// plain), a list of signals, controls, IP addresses, a deliberate two-line date cell, a date column whose cells opt out
// with data-type="text", a padded <code> date and a footnote <sup> (their boxes sit above their text), phone numbers,
// and a narrow column where one date wraps among text cells (not a date column).
const noiseRow = (i) => `<tr><td>Ravi Stores ${i}</td>
  <td><div data-lines="3">Called on 12 Mar 2026 at 10:30, asked about v1.2.10 and the 10.0.0.12 printer. ${'Long note. '.repeat(30)}</div></td>
  <td><ul style="margin:0;padding:0"><li><div data-lines="1">Stopped paying</div></li><li><div data-lines="1">No orders</div></li><li><div data-lines="1">Low stock</div></li><li><div data-lines="1">Support tickets</div></li></ul></td>
  <td><cm-toggle accessible-label="Active"></cm-toggle></td><td>10.0.0.${i}</td>
  <td><code style="padding:4px 8px;border:2px solid #999;line-height:1;white-space:nowrap">2026-11-1${i}</code></td><td>1,25${i}<sup>a</sup></td><td>+91 98765 4321${i}</td>
  <td>Spoke to the owner on 12 Mar 2026 about ${'their renewal and the new store. '.repeat(6)}</td>
  <td style="width:56px;max-width:56px">${i === 1 ? '18 Nov 2026' : 'Waiting on reply'}</td>
  <td><div>18 Nov 2026</div><div>9:22 PM</div></td><td data-type="text">18 Nov 2026 at 9:22 PM by Priya Sharma</td></tr>`;
const TABLE_NOISE = tablePage('<th>Customer</th><th>Notes</th><th>Signals</th><th>Active</th><th>IP</th><th>Since</th><th>Total</th><th>Phone</th><th>Last call</th><th>State</th><th>Seen</th><th data-sort="date">Changed</th>',
  [1, 2, 3, 4].map(noiseRow).join(''));

// Amounts and look-alikes in narrow columns that really wrap (nd@ reviews of #79 and #81): "1 250,00 €" and "12 Nos"
// are amounts and must be reported; "12 Mar", "No 12", "INV 1042", "Q3 2026" and phone numbers (spaced or not) are not
// amounts and must not be.
const narrow = (t, extra = '') => `<td style="width:48px;max-width:48px;${extra}">${t}</td>`;
const amountRow = (i) => `<tr><td>Order ${i}: ${'placed from the store front with a long note about delivery. '.repeat(12)}</td>${narrow(`1 25${i},00 &euro;`)}${narrow(`1${i} Mar`)}${narrow(`No 1${i}`)}${narrow(`+91987654321${i}`, 'word-break:break-all')}${narrow(`+91 98765 4321${i}`)}${narrow(`Q${i} 2026`)}${narrow(`INV 104${i}`)}${narrow(`1${i} Nos`)}</tr>`;
const TABLE_AMOUNTS = tablePage('<th>Order</th><th>Amount</th><th>Day</th><th>Ref</th><th>Phone</th><th>Mobile</th><th>Quarter</th><th>Invoice</th><th>Qty</th>', [1, 2, 3, 4].map(amountRow).join(''));

before(async () => {
  // The built cdn.js is served at a hosted-build address (/commmerceui/v/1.0.0/) so the version is detected.
  const { createServer } = await import('node:http');
  const assets = createServer((req, res) => {
    if (req.url.endsWith('cdn.js')) { res.writeHead(200, { 'content-type': 'text/javascript' }); return res.end(readFileSync(UI_CDN)); }
    if (req.url.endsWith('tokens.css')) { res.writeHead(200, { 'content-type': 'text/css' }); return res.end(readFileSync(TOKENS_CSS)); }
    if (req.url === '/bad') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(BAD); }
    if (req.url === '/good') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(GOOD); }
    if (req.url === '/table-bad') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(TABLE_BAD); }
    if (req.url === '/table-good') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(TABLE_GOOD); }
    if (req.url === '/table-amounts') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(TABLE_AMOUNTS); }
    if (req.url === '/table-noise') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(TABLE_NOISE); }
    res.writeHead(404); res.end();
  });
  await new Promise((r) => assets.listen(0, '127.0.0.1', r));
  site = { base: `http://127.0.0.1:${assets.address().port}`, close: () => assets.close() };
});
after(() => site.close());

test('finds the blockers and majors on a bad page', async () => {
  const r = await checkPage(`${site.base}/bad`);
  const checks = (sev) => r.findings.filter((f) => f.severity === sev).map((f) => f.check);
  assert.equal(r.ok, false);
  assert.ok(checks('blocker').includes('sideways-scroll'));
  assert.ok(checks('blocker').includes('commmerce-ui'), 'cm-not-a-thing is not defined');
  assert.ok(r.findings.some((f) => f.check === 'axe' && /image-alt/.test(f.problem)));
  assert.ok(checks('major').includes('small-text'));
  assert.ok(checks('major').includes('target-size'));
  const native = r.findings.filter((f) => f.check === 'native-control').map((f) => f.component).sort();
  assert.deepEqual(native, ['cm-button', 'cm-select']);
  assert.equal(r.findings.find((f) => f.component === 'cm-select').docs_url, 'https://commmerce.com/commmerceui/#components--select');
  assert.equal(r.ui.present, false);
  assert.deepEqual(r.widths, [320, 390, 768, 1280]);
  assert.ok(r.findings.filter((f) => f.check === 'sideways-scroll').length >= 3, 'reported per width');
});

test('a Commmerce UI page passes and its version is detected', async () => {
  const r = await checkPage(`${site.base}/good`);
  assert.equal(r.ui.present, true);
  assert.equal(r.ui.version, '1.0.0');
  assert.ok(r.ui.components_used.includes('cm-button'));
  assert.deepEqual(r.findings.filter((f) => f.severity === 'blocker'), [], JSON.stringify(r.findings, null, 1));
  assert.ok(r.findings.some((f) => f.check === 'commmerce-ui' && f.severity === 'minor' && /older than/.test(f.problem)));
});

test('CLI: exit 1 on blockers, 0 without; --json; --strict; unreachable page', async () => {
  const bad = await cli(['check', `${site.base}/bad`, '--widths', '390', '--json']);
  assert.equal(bad.code, 1);
  assert.equal(JSON.parse(bad.stdout).ok, false);
  const good = await cli(['check', `${site.base}/good`, '--widths', '1280']);
  assert.equal(good.code, 0, good.stdout + good.stderr);
  assert.match(good.stdout, /Commmerce UI: yes/);
  const text = await cli(['check', `${site.base}/bad`, '--widths', '390']);
  assert.match(text.stdout, /BLOCKER/); assert.match(text.stdout, /fix: /);
  const down = await cli(['check', 'http://127.0.0.1:9/', '--widths', '390', '--json']);
  assert.equal(down.code, 1);
  assert.equal(JSON.parse(down.stdout).findings[0].check, 'load');
});

test('tables: squeezed columns, wrapping dates and blank columns are found; a table set up per the docs passes', async () => {
  const bad = await checkPage(`${site.base}/table-bad`, { widths: [1280], axe: false });
  const t = bad.findings.filter((f) => f.check === 'table-layout');
  assert.ok(t.some((f) => f.severity === 'major' && /Column "Article" is squeezed/.test(f.problem) && /Their words/.test(f.problem)), JSON.stringify(t, null, 1));
  assert.ok(t.some((f) => f.severity === 'major' && /Dates in column "When" wrap/.test(f.problem)));
  assert.ok(t.some((f) => f.severity === 'minor' && /Column "Reason" is blank/.test(f.problem)));
  assert.ok(t.every((f) => f.component === 'cm-data-table' && f.docs_url));
  const good = await checkPage(`${site.base}/table-good`, { widths: [1280], axe: false });
  assert.deepEqual(good.findings.filter((f) => f.check === 'table-layout'), []);
  const phone = await checkPage(`${site.base}/table-bad`, { widths: [390], axe: false });
  assert.deepEqual(phone.findings.filter((f) => f.check === 'table-layout'), [], 'phones are left to the mobile strategy');
});

test('tables: no false alarms for comments with dates, lists, controls, IPs, two-line dates or opted-out cells', async () => {
  const r = await checkPage(`${site.base}/table-noise`, { widths: [1280], axe: false });
  assert.deepEqual(r.findings.filter((f) => f.check === 'table-layout'), [], JSON.stringify(r.findings.filter((f) => f.check === 'table-layout'), null, 1));
});

test('tables: amounts grouped with spaces or with a unit are reported when they wrap; dates without a year, "No 12", invoice numbers, quarters and phone numbers are not amounts', async () => {
  const r = await checkPage(`${site.base}/table-amounts`, { widths: [1280], axe: false });
  const problems = r.findings.filter((f) => f.check === 'table-layout').map((f) => f.problem);
  assert.deepEqual(problems.map((p) => p.replace(/ wrap .*/, '')), ['Numbers in column "Amount"', 'Numbers in column "Qty"'], JSON.stringify(problems, null, 1));
});
