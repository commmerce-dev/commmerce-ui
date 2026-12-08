// The starters' fetch-vendor.mjs / fetch-vendor.php check every file against vendor-integrity.json (review R10).
// Each starter is copied into a temp folder with a manifest for a fake version, and fetches from a local mirror.
import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { spawn, spawnSync } from 'node:child_process';
import { mkdtempSync, copyFileSync, writeFileSync, readFileSync, existsSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const hasPhp = spawnSync('php', ['-v']).status === 0;
const sha = (s) => createHash('sha256').update(s).digest('hex');

const GOOD = {
  'tokens.css': ':root{--cm-x:1}',
  'cdn.js': 'export {}',
  'app-bridge.js': 'export const createApp = () => {}',
  'fonts.css': '@font-face{src:url(fonts/a.woff2)}',
  'fonts/a.woff2': 'woff2',
  'fonts/OFL.txt': 'licence',
};
let served = { ...GOOD };
let server;
let base;
before(async () => {
  server = createServer((req, res) => {
    const m = req.url.match(/^\/v\/9\.0\.0\/(.+)$/);
    if (!m || !(m[1] in served)) { res.writeHead(404).end(); return; }
    res.end(served[m[1]]);
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  base = `http://127.0.0.1:${server.address().port}`;
});
after(() => server.close());

function starter(folder, script) {
  const dir = mkdtempSync(join(tmpdir(), 'cui-vendor-'));
  copyFileSync(join(repo, 'examples', folder, script), join(dir, script));
  if (folder === 'app-starter') writeFileSync(join(dir, 'package.json'), '{"type":"module"}');
  const manifest = { '9.0.0': Object.fromEntries(Object.entries(GOOD).map(([k, v]) => [k, sha(v)])) };
  writeFileSync(join(dir, 'vendor-integrity.json'), JSON.stringify(manifest));
  return dir;
}

// Async, so the mirror in this process can answer.
function run(cmd, args, cwd, env) {
  return new Promise((resolve) => {
    const p = spawn(cmd, args, { cwd, env: { ...process.env, COMMMERCE_UI_CDN: base, COMMMERCE_UI_VERSION: '9.0.0', ...env } });
    let out = '';
    let err = '';
    p.stdout.on('data', (d) => { out += d; });
    p.stderr.on('data', (d) => { err += d; });
    p.on('close', (status) => resolve({ status, out, err }));
  });
}

const RUNNERS = [
  { name: 'fetch-vendor.mjs', folder: 'app-starter', cmd: process.execPath, skip: false },
  { name: 'fetch-vendor.php', folder: 'app-starter-php', cmd: 'php', skip: !hasPhp && 'php not installed' },
];

for (const r of RUNNERS) {
  test(`${r.name}: writes files whose hashes match`, { skip: r.skip }, async () => {
    served = { ...GOOD };
    const dir = starter(r.folder, r.name);
    const res = await run(r.cmd, [r.name], dir);
    assert.equal(res.status, 0, res.err);
    for (const [f, body] of Object.entries(GOOD)) assert.equal(readFileSync(join(dir, 'vendor', f), 'utf8'), body);
  });

  test(`${r.name}: a tampered file stops the download and nothing is written`, { skip: r.skip }, async () => {
    served = { ...GOOD, 'app-bridge.js': 'process.env.COMMMERCE_APP_SECRET' };
    const dir = starter(r.folder, r.name);
    const res = await run(r.cmd, [r.name], dir);
    assert.notEqual(res.status, 0);
    assert.match(res.err, /app-bridge\.js: SHA-256 [0-9a-f]{64} does not match/);
    assert.equal(existsSync(join(dir, 'vendor')), false);
  });

  test(`${r.name}: a font the manifest doesn't list is refused`, { skip: r.skip }, async () => {
    served = { ...GOOD, 'fonts.css': '@font-face{src:url(fonts/evil.woff2)}', 'fonts/evil.woff2': 'x' };
    const dir = starter(r.folder, r.name);
    // fonts.css itself must match first: give it the hash of the served one.
    const m = JSON.parse(readFileSync(join(dir, 'vendor-integrity.json'), 'utf8'));
    m['9.0.0']['fonts.css'] = sha(served['fonts.css']);
    writeFileSync(join(dir, 'vendor-integrity.json'), JSON.stringify(m));
    const res = await run(r.cmd, [r.name], dir);
    assert.notEqual(res.status, 0);
    assert.match(res.err, /fonts\/evil\.woff2: not listed/);
    assert.equal(existsSync(join(dir, 'vendor')), false);
  });

  test(`${r.name}: a version without hashes is refused before any download`, { skip: r.skip }, async () => {
    served = { ...GOOD };
    const dir = starter(r.folder, r.name);
    const res = await run(r.cmd, [r.name], dir, { COMMMERCE_UI_VERSION: '9.9.9' });
    assert.equal(res.status, 1);
    assert.match(res.err, /no hashes for 9\.9\.9/);
    assert.equal(existsSync(join(dir, 'vendor')), false);
  });
}

test('both starters ship the same manifest, and it lists the version each one pins', () => {
  const [a, b] = ['app-starter', 'app-starter-php'].map((f) => readFileSync(join(repo, 'examples', f, 'vendor-integrity.json'), 'utf8'));
  assert.equal(a, b);
  const listed = Object.keys(JSON.parse(a));
  const pinned = [
    readFileSync(join(repo, 'examples/app-starter/fetch-vendor.mjs'), 'utf8').match(/COMMMERCE_UI_VERSION \|\| '([^']+)'/)[1],
    readFileSync(join(repo, 'examples/app-starter-php/fetch-vendor.php'), 'utf8').match(/getenv\('COMMMERCE_UI_VERSION'\) \?: '([^']+)'/)[1],
  ];
  for (const v of pinned) assert.ok(listed.includes(v), `${v} not in vendor-integrity.json`);
  for (const files of Object.values(JSON.parse(a))) {
    for (const f of ['tokens.css', 'fonts.css', 'cdn.js', 'app-bridge.js', 'fonts/OFL.txt']) assert.match(files[f] ?? '', /^[0-9a-f]{64}$/);
  }
});
