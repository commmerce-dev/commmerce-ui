// scripts/cloudflare/commmerceui-proxy.js (review R9), with the origin fetch stubbed.
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import worker from '../cloudflare/commmerceui-proxy.js';

let calls;
let reply;
beforeEach(() => {
  calls = [];
  reply = () => new Response('ok', { status: 200, headers: { 'content-type': 'text/html', 'set-cookie': 'blog=1; Path=/' } });
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), init });
    return reply();
  };
});

const req = (path, init = {}) => new Request(`https://commmerce.com${path}`, init);

test('forwards a page to the blog origin without cookies or Authorization', async () => {
  const res = await worker.fetch(req('/commmerceui/app.js?v=1', {
    headers: { cookie: 'session=secret', authorization: 'Bearer secret', accept: 'text/javascript', 'if-none-match': '"abc"', 'x-custom': 'y' },
  }));
  assert.equal(res.status, 200);
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, 'https://blog.commmerce.com/blog/commmerceui/app.js?v=1');
  const h = calls[0].init.headers;
  assert.equal(h.get('cookie'), null);
  assert.equal(h.get('authorization'), null);
  assert.equal(h.get('x-custom'), null);
  assert.equal(h.get('accept'), 'text/javascript');
  assert.equal(h.get('if-none-match'), '"abc"');
  assert.equal(calls[0].init.method, 'GET');
  assert.equal(calls[0].init.redirect, 'manual');
});

test('adds security headers and drops Set-Cookie from the origin', async () => {
  const res = await worker.fetch(req('/commmerceui/'));
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.match(res.headers.get('content-security-policy'), /frame-ancestors 'self'/);
  assert.match(res.headers.get('content-security-policy'), /object-src 'none'/);
  assert.equal(res.headers.get('set-cookie'), null);
  assert.equal(res.headers.get('content-type'), 'text/html');
});

test('HEAD is forwarded as HEAD', async () => {
  await worker.fetch(req('/commmerceui/', { method: 'HEAD' }));
  assert.equal(calls[0].init.method, 'HEAD');
});

for (const method of ['POST', 'PUT', 'DELETE', 'PATCH', 'OPTIONS']) {
  test(`refuses ${method} without calling the origin`, async () => {
    const res = await worker.fetch(req('/commmerceui/', { method, ...(method === 'POST' || method === 'PUT' || method === 'PATCH' ? { body: 'x' } : {}) }));
    assert.equal(res.status, 405);
    assert.equal(res.headers.get('allow'), 'GET, HEAD');
    assert.equal(calls.length, 0);
  });
}

for (const path of [
  '/commmerceui/..%2f..%2fwp-admin',
  '/commmerceui/%2e%2e/%2e%2e/x',
  '/commmerceui/%2E%2E/x',
  '/commmerceui/a%5c..%5cb',
  '/commmerceui/a%2Fb',
  '/commmerceui/../../etc/passwd', // the URL parser collapses this to /etc/passwd, outside the prefix
  '/commmerceuix/app.js',
]) {
  test(`refuses ${path}`, async () => {
    const res = await worker.fetch(req(path));
    assert.equal(res.status, 400);
    assert.equal(calls.length, 0);
  });
}

test('a bare /commmerceui redirects to the trailing-slash address, keeping the query', async () => {
  const res = await worker.fetch(req('/commmerceui?x=1'));
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), 'https://commmerce.com/commmerceui/?x=1');
  assert.equal(calls.length, 0);
});

test('rewrites an origin redirect onto the public address', async () => {
  reply = () => new Response(null, { status: 301, headers: { location: 'https://blog.commmerce.com/blog/commmerceui/v/1.0.0/' } });
  const res = await worker.fetch(req('/commmerceui/v/1.0.0'));
  assert.equal(res.status, 301);
  assert.equal(res.headers.get('location'), 'https://commmerce.com/commmerceui/v/1.0.0/');
  reply = () => new Response(null, { status: 302, headers: { location: '/blog/commmerceui/x/' } });
  const rel = await worker.fetch(req('/commmerceui/x'));
  assert.equal(rel.headers.get('location'), '/commmerceui/x/');
  assert.equal(rel.headers.get('x-content-type-options'), 'nosniff');
});
