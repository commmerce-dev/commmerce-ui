// The Node and PHP starters are downloaded file by file from the docs (docs/vendor/app-starter*/, copied by
// scripts/build-docs.mjs from the lists in docs/starters.js). A downloaded copy must hold every local file its scripts
// read, or `fetch-vendor` and the tests break outside this repo (review P1).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, copyFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname, normalize, posix } from 'node:path';
import { fileURLToPath } from 'node:url';
import { STARTER_FILES, STARTER_PHP_FILES } from '../../docs/starters.js';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const hasPhp = spawnSync('php', ['-v']).status === 0;
const STARTERS = [
  { dir: 'app-starter', files: STARTER_FILES.map(([f]) => f) },
  { dir: 'app-starter-php', files: STARTER_PHP_FILES.map(([f]) => f) },
];

// Local files a script reads: new URL('./x', import.meta.url) in JS, __DIR__ . '/x' in PHP. vendor/ is what the
// fetchers write, so it is not expected in the download.
function localReads(dir, file) {
  const src = readFileSync(join(repo, 'examples', dir, file), 'utf8');
  const found = [
    ...[...src.matchAll(/new URL\('(\.{1,2}\/[^'`]+)', import\.meta\.url\)/g)].map((m) => m[1]),
    ...[...src.matchAll(/__DIR__ \. '(\/[^'"$]+)'/g)].map((m) => `.${m[1]}`),
  ];
  return found
    .map((p) => posix.normalize(posix.join(posix.dirname(file), p)))
    .filter((p) => !p.startsWith('vendor/') && p !== '.' && !p.endsWith('/'));
}

// A download: only the listed files, in a fresh folder.
function download(s) {
  const out = mkdtempSync(join(tmpdir(), `cui-${s.dir}-`));
  for (const f of s.files) {
    mkdirSync(dirname(join(out, f)), { recursive: true });
    copyFileSync(join(repo, 'examples', s.dir, f), join(out, f));
  }
  return out;
}

for (const s of STARTERS) {
  test(`${s.dir}: every listed file exists`, () => {
    for (const f of s.files) assert.ok(existsSync(join(repo, 'examples', s.dir, f)), `${f} is listed but missing`);
  });

  test(`${s.dir}: every local file its scripts read is in the download`, () => {
    const scripts = s.files.filter((f) => /\.(mjs|php)$/.test(f));
    for (const f of scripts) {
      for (const read of localReads(s.dir, f)) assert.ok(s.files.includes(normalize(read)), `${f} reads ${read}, which the docs do not offer`);
    }
  });
}

test('vendor-integrity.json and the PHP test vectors are in the downloads', () => {
  assert.ok(STARTERS[0].files.includes('vendor-integrity.json'));
  assert.ok(STARTERS[1].files.includes('vendor-integrity.json'));
  assert.ok(STARTERS[1].files.includes('tests/session-token-vectors.json'));
});

test('build-docs copies the starters from the docs lists', () => {
  const src = readFileSync(join(repo, 'scripts/build-docs.mjs'), 'utf8');
  assert.match(src, /for \(const \[f\] of STARTER_FILES\) copy\(`examples\/app-starter\/\$\{f\}`/);
  assert.match(src, /for \(const \[f\] of STARTER_PHP_FILES\) copy\(`examples\/app-starter-php\/\$\{f\}`/);
});

test('a downloaded Node starter reads its manifest (an unlisted version names the listed ones)', () => {
  const dir = download(STARTERS[0]);
  const r = spawnSync(process.execPath, ['fetch-vendor.mjs'], { cwd: dir, encoding: 'utf8', env: { ...process.env, COMMMERCE_UI_VERSION: '0.0.0', COMMMERCE_UI_CDN: 'http://127.0.0.1:9' } });
  assert.equal(r.status, 1);
  assert.doesNotMatch(r.stderr, /ENOENT/);
  assert.match(r.stderr, /no hashes for 0\.0\.0; use a listed version \(\d+\.\d+\.\d+/);
});

test('a downloaded PHP starter reads its manifest', { skip: !hasPhp && 'php not installed' }, () => {
  const dir = download(STARTERS[1]);
  const r = spawnSync('php', ['fetch-vendor.php'], { cwd: dir, encoding: 'utf8', env: { ...process.env, COMMMERCE_UI_VERSION: '0.0.0', COMMMERCE_UI_CDN: 'http://127.0.0.1:9' } });
  assert.equal(r.status, 1);
  assert.doesNotMatch(r.stderr, /\(none\)/);
  assert.match(r.stderr, /use a listed version \(\d+\.\d+\.\d+/);
});

test('a downloaded PHP starter runs every vector', { skip: !hasPhp && 'php not installed' }, () => {
  const dir = download(STARTERS[1]);
  const r = spawnSync('php', ['tests/run.php'], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout);
  const vectors = JSON.parse(readFileSync(join(dir, 'tests/session-token-vectors.json'), 'utf8')).vectors;
  assert.equal((r.stdout.match(/^ok {3}vector: /gm) ?? []).length, vectors.length);
});

test('run.php fails, not "all passed", when the vectors file is missing', { skip: !hasPhp && 'php not installed' }, () => {
  const dir = download(STARTERS[1]);
  rmSync(join(dir, 'tests/session-token-vectors.json'));
  const r = spawnSync('php', ['tests/run.php'], { cwd: dir, encoding: 'utf8' });
  assert.equal(r.status, 1);
  assert.doesNotMatch(r.stdout, /all passed/);
  assert.match(r.stdout, /FAIL tests\/session-token-vectors\.json is missing/);
});
