// review R26: text options (--body, --need, --example) are text unless the matching --*-file flag is used; the old
// `@path` form reads only an existing file, so "@commmerce/ui …" is sent as typed.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, mkdirSync, symlinkSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { textOption } from '../lib/cli.mjs';

const dir = realpathSync(mkdtempSync(join(tmpdir(), 'cli-text-')));
const inDir = (fn) => { const cwd = process.cwd(); process.chdir(dir); try { return fn(); } finally { process.chdir(cwd); } };
writeFileSync(join(dir, 'steps.md'), 'Steps: open the select at 320px');
mkdirSync(join(dir, '.secret'));
writeFileSync(join(dir, '.env'), 'KEY=1');
writeFileSync(join(dir, 'notes.bin'), 'x');
symlinkSync(join(dir, 'steps.md'), join(dir, 'link.md'));

test('text that starts with @ but names no file is sent as typed', () => {
  const body = '@commmerce/ui 1.28.0: cm-select clips at 320px';
  assert.equal(inDir(() => textOption({ body }, 'body')), body);
  assert.equal(inDir(() => textOption({ body: '@' }, 'body')), '@');
});

test('--body-file reads the file; the older @path form still reads an existing file', () => {
  assert.equal(inDir(() => textOption({ 'body-file': 'steps.md' }, 'body')), 'Steps: open the select at 320px');
  assert.equal(inDir(() => textOption({ body: '@steps.md' }, 'body')), 'Steps: open the select at 320px');
  assert.equal(inDir(() => textOption({ 'need-file': join(dir, 'steps.md') }, 'need')), 'Steps: open the select at 320px');
});

test('--body and --body-file together is a usage error', () => {
  assert.throws(() => inDir(() => textOption({ body: 'x', 'body-file': 'steps.md' }, 'body')), (e) => e.code === 'ERR_USAGE');
});

test('files are refused as for submit --source: hidden, links, other types, missing', () => {
  assert.throws(() => inDir(() => textOption({ 'body-file': '.env' }, 'body')), (e) => e.code === 'ERR_REFUSED_FILE');
  assert.throws(() => inDir(() => textOption({ body: '@.env' }, 'body')), (e) => e.code === 'ERR_REFUSED_FILE');
  assert.throws(() => inDir(() => textOption({ 'body-file': 'link.md' }, 'body')), (e) => e.code === 'ERR_SYMLINK');
  assert.throws(() => inDir(() => textOption({ 'body-file': 'notes.bin' }, 'body')), (e) => e.code === 'ERR_REFUSED_FILE');
  assert.throws(() => inDir(() => textOption({ 'body-file': 'missing.md' }, 'body')), (e) => e.code === 'ERR_NOT_A_FILE');
});

test('no option gives undefined', () => {
  assert.equal(textOption({}, 'example'), undefined);
});

// review R36: the privacy promise is about Commmerce's service; another COMMMERCE_REVIEW_URL is named on stderr once.
import { createClient, otherServiceNotice, DEFAULT_BASE } from '../lib/api.mjs';

test('no notice for Commmerce\'s own service', () => {
  assert.equal(otherServiceNotice(DEFAULT_BASE), null);
  assert.equal(otherServiceNotice(`${DEFAULT_BASE}/`), null);
});

test('another review service is named once per client, before anything is sent', async () => {
  const warnings = [];
  const sent = [];
  const client = createClient({
    key: 'k', base: 'https://review.example.org/v1', warn: (m) => warnings.push(m),
    fetch: async (url) => { sent.push({ url, warnedBefore: warnings.length }); return new Response('{"id":"fb_1","status":"queued"}', { status: 201 }); },
  });
  await client.sendFeedback({ kind: 'bug', title: 't', body: 'b' });
  await client.sendFeedback({ kind: 'bug', title: 't', body: 'b' });
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /review\.example\.org/);
  assert.match(warnings[0], /privacy promise covers its own service only/);
  assert.equal(sent[0].warnedBefore, 1);
});
