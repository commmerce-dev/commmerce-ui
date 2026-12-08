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
before(async () => {
  other = createServer((req, res) => { otherHits++; res.writeHead(200, { 'content-type': 'text/html' }); res.end('<h1>Internal admin</h1>'); });
  await new Promise((r) => other.listen(0, '127.0.0.1', r));
  otherUrl = `http://127.0.0.1:${other.address().port}`;
  app = createServer((req, res) => {
    if (req.url === '/redirect') { res.writeHead(302, { location: `${otherUrl}/secret` }); return res.end(); }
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
