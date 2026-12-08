// Review P10: a screen must stay on the url's origin after it loads, not only as a string. A path that redirects (302)
// or navigates by script to another origin is refused before anything is sent. Link-local and cloud metadata
// addresses are refused outright, and the MCP tool needs the user's say-so for a url off this machine.
// Real Chromium, two local servers (two origins); no network.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { prepareSubmission, isLinkLocal, isLoopback } from '../lib/submit.mjs';
import { localTools } from '../lib/tools.mjs';

const PAGE = '<!doctype html><html lang="en"><head><title>Orders</title></head><body><h1>Orders</h1></body></html>';
let app, other, appUrl, otherUrl;
let otherHits = 0;
/** @type {string[]} */
let otherPaths = [];
const TYPES = { '.css': 'text/css', '.js': 'text/javascript', '.png': 'image/png' };
before(async () => {
  other = createServer((req, res) => {
    otherHits++;
    otherPaths.push(req.url);
    const ext = /\.\w+$/.exec(req.url)?.[0];
    // A second local server: a dev server or local API the app takes its assets and data from (review P38).
    if (req.url === '/api/orders') { res.writeHead(200, { 'content-type': 'application/json', 'access-control-allow-origin': '*' }); return res.end('[]'); }
    if (req.url === '/i.png') { res.writeHead(200, { 'content-type': 'image/png' }); return res.end(Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=', 'base64')); }
    if (ext && TYPES[ext]) { res.writeHead(200, { 'content-type': TYPES[ext], 'access-control-allow-origin': '*' }); return res.end(ext === '.css' ? 'h1{color:red}' : ext === '.js' ? 'void 0' : ''); }
    if (req.url === '/frame') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<p>frame</p>'); }
    res.writeHead(200, { 'content-type': 'text/html' }); res.end('<h1>Internal admin</h1>');
  });
  await new Promise((r) => other.listen(0, '127.0.0.1', r));
  otherUrl = `http://127.0.0.1:${other.address().port}`;
  app = createServer((req, res) => {
    if (req.url === '/redirect') { res.writeHead(302, { location: `${otherUrl}/secret` }); return res.end(); }
    if (req.url === '/hop1') { res.writeHead(302, { location: '/hop2' }); return res.end(); }
    if (req.url === '/hop2') { res.writeHead(302, { location: `${otherUrl}/secret` }); return res.end(); }
    if (req.url === '/assets') {
      res.writeHead(200, { 'content-type': 'text/html' });
      return res.end(`<!doctype html><html lang="en"><head><title>Orders</title><link rel="stylesheet" href="${otherUrl}/app.css"><script src="${otherUrl}/app.js"></script></head>`
        + `<body><h1>Orders</h1><img src="${otherUrl}/i.png" alt="logo"><iframe src="${otherUrl}/frame" title="f"></iframe>`
        + `<script>fetch(${JSON.stringify(`${otherUrl}/api/orders`)}).then((r) => r.json()).then(() => { document.body.dataset.loaded = '1'; });</script></body></html>`);
    }
    if (req.url === '/same-redirect') { res.writeHead(302, { location: '/orders' }); return res.end(); }
    if (req.url === '/script') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end(`<script>location = ${JSON.stringify(`${otherUrl}/secret`)}</script>`); }
    res.writeHead(200, { 'content-type': 'text/html' });
    res.end(PAGE);
  });
  await new Promise((r) => app.listen(0, 'localhost', r));
  appUrl = `http://localhost:${app.address().port}`;
});
after(() => { app.close(); other.close(); });

const rejects = (p, code, re) => assert.rejects(p, (e) => { assert.equal(e.code, code, e.message); if (re) assert.match(e.message, re); return true; });

test('a screen that redirects (302) to another origin is refused', async () => {
  otherHits = 0;
  await rejects(prepareSubmission({ app: 'T', url: appUrl, screens: [{ name: 'orders', path: '/redirect' }] }), 'ERR_INSECURE_URL', /left http:\/\/localhost:\d+/);
  assert.equal(otherHits, 0, 'the other origin was never loaded');
});

test('a screen that navigates by script to another origin is refused', async () => {
  otherHits = 0;
  await rejects(prepareSubmission({ app: 'T', url: appUrl, screens: [{ name: 'orders', path: '/script' }] }), 'ERR_INSECURE_URL', /left/);
  assert.equal(otherHits, 0);
});

test('a two-hop redirect (same origin, then another origin) is refused and the other origin is never asked', async () => {
  otherHits = 0;
  await rejects(prepareSubmission({ app: 'T', url: appUrl, screens: [{ name: 'orders', path: '/hop1' }] }), 'ERR_INSECURE_URL', /left http:\/\/localhost:\d+/);
  assert.equal(otherHits, 0, 'the other origin was never loaded');
});

test('assets, frames and data from a second local origin still load (review P38)', async () => {
  otherPaths = [];
  const prep = await prepareSubmission({ app: 'T', url: appUrl, screens: [{ name: 'orders', path: '/assets' }] });
  assert.equal(prep.body.screens.length, 3);
  for (const p of ['/app.css', '/app.js', '/i.png', '/api/orders', '/frame']) assert.ok(otherPaths.includes(p), `${p} was requested (got ${otherPaths.join(', ')})`);
});

test('a same-origin redirect is fine', async () => {
  const prep = await prepareSubmission({ app: 'T', url: appUrl, screens: [{ name: 'orders', path: '/same-redirect' }] });
  assert.equal(prep.body.screens.length, 3);
});

test('link-local and cloud metadata addresses are refused, before any browser starts', async () => {
  for (const url of ['http://169.254.169.254/latest/meta-data/', 'http://[fe80::1]/', 'http://metadata.google.internal/', 'http://[fd00:ec2::254]/']) {
    await rejects(prepareSubmission({ app: 'T', url }), 'ERR_INSECURE_URL', /link-local|metadata/);
  }
  assert.equal(isLinkLocal('169.254.1.2'), true);
  assert.equal(isLinkLocal('192.168.1.2'), false);
  assert.equal(isLoopback('localhost'), true);
  assert.equal(isLoopback('app.localhost'), true);
  assert.equal(isLoopback('127.0.0.1'), true);
  assert.equal(isLoopback('[::1]'), true);
  assert.equal(isLoopback('localhost.evil.example'), false);
  assert.equal(isLoopback('10.0.0.5'), false);
});

test('the MCP tool needs confirm_remote_url for a url off this machine; localhost needs nothing', async () => {
  let sent = 0;
  const tool = localTools(/** @type {any} */ ({ submitReview: async () => { sent++; return { id: 'rv_1', poll_after_s: 1 }; } })).find((t) => t.name === 'submit_review');
  otherHits = 0;
  // 127.0.0.1 is loopback, so use a name that is not: refused before the browser runs.
  await rejects(tool.handler({ app: 'T', url: 'http://intranet.corp.example/' }), 'ERR_INSECURE_URL', /confirm_remote_url/);
  await rejects(tool.handler({ app: 'T', url: 'http://10.0.0.5/' }), 'ERR_INSECURE_URL', /confirm_remote_url/);
  assert.equal(sent, 0);
  const res = await tool.handler({ app: 'T', url: appUrl });
  assert.equal(res.id, 'rv_1');
  assert.equal(sent, 1);
  assert.match(JSON.stringify(tool.inputSchema), /confirm_remote_url/);
});

// P53: the host check was literal: an IPv4-mapped IPv6 address, a trailing dot or a name that resolves to a link-local
// address passed.
import { createRequire } from 'node:module';
import { resolvesLinkLocal } from '../lib/submit.mjs';
test('mapped, trailing-dot and resolving forms of link-local hosts are refused before any browser starts (P53)', async () => {
  for (const url of ['http://[::ffff:169.254.169.254]/', 'http://metadata.google.internal./', 'http://[::ffff:a9fe:a9fe]/', 'http://169.254.169.254./']) {
    await rejects(prepareSubmission({ app: 'T', url }), 'ERR_INSECURE_URL', /link-local|metadata/);
  }
  assert.equal(isLoopback('[::ffff:7f00:1]'), true);
  assert.equal(isLoopback('localhost.'), true);
  const require = createRequire(import.meta.url);
  const dns = require('node:dns').promises;
  const { syncBuiltinESMExports } = require('node:module');
  const real = dns.lookup;
  dns.lookup = async (name) => (name === 'meta.corp.example' ? [{ address: '169.254.169.254', family: 4 }] : [{ address: '10.0.0.7', family: 4 }]);
  syncBuiltinESMExports();
  try {
    assert.equal(await resolvesLinkLocal('meta.corp.example'), true);
    assert.equal(await resolvesLinkLocal('intranet.corp.example'), false);
    await rejects(prepareSubmission({ app: 'T', url: 'http://meta.corp.example/' }), 'ERR_INSECURE_URL', /resolves to one/);
  } finally { dns.lookup = real; syncBuiltinESMExports(); }
  // localhost and literal addresses are never looked up.
  assert.equal(await resolvesLinkLocal('localhost'), false);
});
