// Review batch 1 (R7): what submit_review may send. An agent running `commmerce mcp` can be steered by page text that
// check_page returned, so the tool must not send local secrets (~/.aws/credentials, .env), file:// pages or other
// sites' screens, and the key must not go to a non-https review address. No browser, no network.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, symlinkSync, rmSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readableFile } from '../lib/project.mjs';
import { prepareSubmission, SOURCE_EXTS } from '../lib/submit.mjs';
import { createClient, refuseBase } from '../lib/api.mjs';
import { localTools } from '../lib/tools.mjs';
import { PNG } from './harness.mjs';

let root, outside, cwd;
before(() => {
  root = realpathSync(mkdtempSync(join(tmpdir(), 'cm-submit-')));
  outside = realpathSync(mkdtempSync(join(tmpdir(), 'cm-outside-')));
  mkdirSync(join(root, 'src', '.secret'), { recursive: true });
  writeFileSync(join(root, 'src', 'page.html'), '<cm-page heading="Orders"></cm-page>');
  writeFileSync(join(root, 'src', '.secret', 'x.html'), 'secret');
  writeFileSync(join(root, '.env'), 'COMMMERCE_APP_SECRET=s3cret');
  writeFileSync(join(root, 'notes.json'), '{"token":"x"}');
  writeFileSync(join(root, 'shot.png'), Buffer.from(PNG, 'base64'));
  writeFileSync(join(outside, 'a.html'), 'outside');
  writeFileSync(join(outside, 'a.png'), Buffer.from(PNG, 'base64'));
  symlinkSync(join(outside, 'a.html'), join(root, 'link.html'));
  symlinkSync(outside, join(root, 'linkdir'));
  cwd = process.cwd();
});
after(() => { process.chdir(cwd); rmSync(root, { recursive: true, force: true }); rmSync(outside, { recursive: true, force: true }); });

const refuses = (fn, code) => assert.throws(fn, (e) => { assert.equal(e.code, code, e.message); return true; });
const rejects = (p, code) => assert.rejects(p, (e) => { assert.equal(e.code, code, e.message); return true; });

test('readableFile inside a root: the project\'s own markup only', () => {
  const opts = { root, exts: SOURCE_EXTS };
  assert.equal(readableFile('src/page.html', opts), join(root, 'src', 'page.html'));
  refuses(() => readableFile('.env', opts), 'ERR_REFUSED_FILE');
  refuses(() => readableFile('src/.secret/x.html', opts), 'ERR_REFUSED_FILE');
  refuses(() => readableFile('~/.aws/credentials', opts), 'ERR_REFUSED_FILE');
  refuses(() => readableFile('notes.json', opts), 'ERR_REFUSED_FILE');
  refuses(() => readableFile(`../${outside.split('/').pop()}/a.html`, opts), 'ERR_OUTSIDE_PROJECT');
  refuses(() => readableFile(join(outside, 'a.html'), opts), 'ERR_OUTSIDE_PROJECT');
  refuses(() => readableFile('/etc/passwd', opts), 'ERR_OUTSIDE_PROJECT');
  refuses(() => readableFile('link.html', opts), 'ERR_SYMLINK');
  refuses(() => readableFile('linkdir/a.html', opts), 'ERR_SYMLINK');
  refuses(() => readableFile('src', { root, exts: [''] }), 'ERR_NOT_A_FILE');
  refuses(() => readableFile('src/missing.html', opts), 'ERR_NOT_A_FILE');
  refuses(() => readableFile('src/page.html', { ...opts, maxBytes: 4 }), 'ERR_TOO_LARGE');
});

test('readableFile without a root (a path a person typed): hidden files and types are still refused', () => {
  process.chdir(root);
  try {
    assert.equal(readableFile(join(outside, 'a.html'), { exts: SOURCE_EXTS }), join(outside, 'a.html'));
    refuses(() => readableFile(join(root, '.env'), { exts: SOURCE_EXTS }), 'ERR_REFUSED_FILE');
    refuses(() => readableFile('../../../../../../../../etc/passwd', { exts: SOURCE_EXTS }), 'ERR_REFUSED_FILE');
    refuses(() => readableFile('link.html', { exts: SOURCE_EXTS }), 'ERR_SYMLINK');
  } finally { process.chdir(cwd); }
});

test('prepareSubmission with a root (as the MCP tool calls it) refuses local secrets and outside files', async () => {
  const base = { app: 'Test', root, images: ['shot.png'] };
  process.chdir(root);
  try {
    const ok = await prepareSubmission({ ...base, sourceFiles: ['src/page.html'] });
    assert.equal(ok.body.source_files[0].text, '<cm-page heading="Orders"></cm-page>');
    await rejects(prepareSubmission({ ...base, sourceFiles: ['.env'] }), 'ERR_REFUSED_FILE');
    await rejects(prepareSubmission({ ...base, sourceFiles: [join(outside, 'a.html')] }), 'ERR_OUTSIDE_PROJECT');
    await rejects(prepareSubmission({ ...base, sourceFiles: ['link.html'] }), 'ERR_SYMLINK');
    await rejects(prepareSubmission({ app: 'Test', root, images: [join(outside, 'a.png')] }), 'ERR_OUTSIDE_PROJECT');
    await rejects(prepareSubmission({ app: 'Test', root, images: ['orders@390=../x/.ssh/id.png'] }), 'ERR_OUTSIDE_PROJECT');
    await assert.rejects(prepareSubmission({ app: 'Test', root, images: ['.env'] }), /PNG, JPEG or WebP/);
    await rejects(prepareSubmission({ app: 'Test', root, images: ['src/.secret/x.png'] }), 'ERR_REFUSED_FILE');
  } finally { process.chdir(cwd); }
});

test('prepareSubmission: url must be http(s) and every screen stays on its origin', async () => {
  await rejects(prepareSubmission({ app: 'T', url: 'file:///etc/passwd' }), 'ERR_INSECURE_URL');
  await rejects(prepareSubmission({ app: 'T', url: 'javascript:alert(1)' }), 'ERR_INSECURE_URL');
  await rejects(prepareSubmission({ app: 'T', url: 'not a url' }), 'ERR_INSECURE_URL');
  const url = 'http://localhost:5173';
  await rejects(prepareSubmission({ app: 'T', url, screens: [{ name: 'x', path: 'https://evil.example/steal' }] }), 'ERR_INSECURE_URL');
  await rejects(prepareSubmission({ app: 'T', url, screens: [{ name: 'x', path: '//evil.example/steal' }] }), 'ERR_INSECURE_URL');
  await rejects(prepareSubmission({ app: 'T', url, screens: [{ name: 'x', path: 'file:///etc/passwd' }] }), 'ERR_INSECURE_URL');
  await rejects(prepareSubmission({ app: 'T', url, screens: [{ name: 'x', path: 'http://localhost:9999/' }] }), 'ERR_INSECURE_URL');
});

test('the MCP submit_review tool only sends the project\'s own files', async () => {
  let sent = 0;
  const tool = localTools(/** @type {any} */ ({ submitReview: async () => { sent++; return { id: 'rv_1', poll_after_s: 1 }; } })).find((t) => t.name === 'submit_review');
  process.chdir(root);
  try {
    await rejects(tool.handler({ app: 'T', images: ['shot.png'], source_files: [join(outside, 'a.html')] }), 'ERR_OUTSIDE_PROJECT');
    await rejects(tool.handler({ app: 'T', images: ['shot.png'], source_files: ['.env'] }), 'ERR_REFUSED_FILE');
    await rejects(tool.handler({ app: 'T', images: [join(outside, 'a.png')] }), 'ERR_OUTSIDE_PROJECT');
    await rejects(tool.handler({ app: 'T', url: 'file:///home' }), 'ERR_INSECURE_URL');
    assert.equal(sent, 0, 'nothing was sent');
    const res = await tool.handler({ app: 'T', images: ['shot.png'], source_files: ['src/page.html'] });
    assert.equal(res.id, 'rv_1');
    assert.equal(sent, 1);
  } finally { process.chdir(cwd); }
});

test('the review key only goes to https (or plain http on localhost)', async () => {
  assert.equal(refuseBase('https://commmerce.com/commmerceui/api/v1'), null);
  assert.equal(refuseBase('http://127.0.0.1:8080/v1'), null);
  assert.equal(refuseBase('http://localhost/v1'), null);
  assert.match(refuseBase('http://review.evil.example/v1'), /https/);
  assert.match(refuseBase('ftp://x/v1'), /https/);
  assert.match(refuseBase('nonsense'), /not a valid address/);
  let calls = 0;
  const fetch = async () => { calls++; return new Response('{"id":"rv_1"}', { status: 200 }); };
  const bad = createClient({ key: 'k', base: 'http://review.evil.example/v1', fetch: /** @type {any} */ (fetch) });
  await assert.rejects(bad.getItem('rv_1'), (e) => { assert.equal(e.code, 'insecure_base'); return true; });
  assert.equal(calls, 0, 'the key was not sent');
  const good = createClient({ key: 'k', base: 'https://commmerce.com/commmerceui/api/v1', fetch: /** @type {any} */ (fetch) });
  await good.getItem('rv_1');
  assert.equal(calls, 1);
});

// P28: config files with a code extension were sendable, the home folder could be "the project", and the tool result
// didn't say which files went.
import { homedir } from 'node:os';
import { secretLooking, tooWideRoot } from '../lib/project.mjs';
test('secret-looking source files are refused, with or without a root', () => {
  mkdirSync(join(root, 'config'), { recursive: true });
  mkdirSync(join(root, 'src', 'secrets'), { recursive: true });
  for (const f of ['wp-config.php', 'config/secrets.ts', 'credentials.js', 'src/secrets/keys.ts', 'settings.local.php']) {
    writeFileSync(join(root, f), '<?php $pw = "x";');
    refuses(() => readableFile(f, { root, exts: SOURCE_EXTS }), 'ERR_REFUSED_FILE');
  }
  assert.equal(readableFile('src/page.html', { root, exts: SOURCE_EXTS }), join(root, 'src', 'page.html'));
  assert.equal(secretLooking('src/secretary.ts'), false);
  assert.equal(secretLooking('src/settings.ts'), false);
});

test('the home folder or / is never "the project"', () => {
  assert.equal(tooWideRoot(homedir()), true);
  assert.equal(tooWideRoot('/'), true);
  assert.equal(tooWideRoot(root), false);
  refuses(() => readableFile('src/page.html', { root: homedir(), exts: SOURCE_EXTS }), 'ERR_OUTSIDE_PROJECT');
  refuses(() => readableFile('etc/hosts', { root: '/', exts: SOURCE_EXTS }), 'ERR_OUTSIDE_PROJECT');
});

// P48: ordinary screens were refused with no way round it, near names still went, and HOME="" refused every folder.
test('screen components, private/ folders and screenshots are not secrets; near secret names are (P48)', () => {
  for (const f of ['src/pages/Secrets.vue', 'src/pages/Credentials.tsx', 'src/private/Dashboard.tsx', 'screens/credentials.png']) {
    assert.equal(!f.endsWith('.png') && secretLooking(f), false, f);
  }
  for (const f of ['config/secrets.prod.ts', 'wp-config.local.php', 'src/aws-credentials.js', 'db_secrets.ts', 'secrets.ts', 'src/secrets/keys.ts']) {
    assert.equal(secretLooking(f), true, f);
  }
  mkdirSync(join(root, 'screens'), { recursive: true });
  writeFileSync(join(root, 'screens', 'credentials.png'), Buffer.alloc(100));
  assert.equal(readableFile('screens/credentials.png', { root, exts: ['.png'] }), join(root, 'screens', 'credentials.png'));
});

test('a refused name can be sent when the person allows that file, and only that file (P48)', () => {
  mkdirSync(join(root, 'config'), { recursive: true });
  writeFileSync(join(root, 'config', 'secrets.prod.ts'), 'export const x = 1;');
  refuses(() => readableFile('config/secrets.prod.ts', { root, exts: SOURCE_EXTS }), 'ERR_REFUSED_FILE');
  assert.throws(() => readableFile('config/secrets.prod.ts', { root, exts: SOURCE_EXTS }), /--allow-file/);
  assert.equal(readableFile('config/secrets.prod.ts', { root, exts: SOURCE_EXTS, allow: ['config/secrets.prod.ts'] }), join(root, 'config', 'secrets.prod.ts'));
  refuses(() => readableFile('config/secrets.prod.ts', { root, exts: SOURCE_EXTS, allow: ['config/other.ts'] }), 'ERR_REFUSED_FILE');
});

test('an empty HOME is no home folder, not the current folder (P48)', () => {
  const saved = process.env.HOME, here = process.cwd();
  process.env.HOME = '';
  // The MCP server runs in the project folder, so its root is the current folder: that one was refused.
  process.chdir(root);
  try {
    assert.equal(tooWideRoot(root), false);
    assert.equal(tooWideRoot('/'), true);
  } finally { process.env.HOME = saved; process.chdir(here); }
});

test('the MCP submit_review result lists the source files it sent', async () => {
  const tool = localTools(/** @type {any} */ ({ submitReview: async () => ({ id: 'rv_2', poll_after_s: 1 }) })).find((t) => t.name === 'submit_review');
  process.chdir(root);
  try {
    const res = await tool.handler({ app: 'T', images: ['shot.png'], source_files: ['src/page.html'] });
    assert.deepEqual(res.source_files_sent, ['src/page.html']);
  } finally { process.chdir(cwd); }
});
