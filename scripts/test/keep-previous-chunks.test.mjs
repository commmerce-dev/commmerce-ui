// Review C5: the docs build wipes and recopies docs/vendor, so a cached older loader (/vendor/commmerce-ui.js) got a 404
// for every on-demand component. The build keeps the previous loader's files (its build folder and the shared chunks
// they import) for one release, and only those: the build before that is dropped.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { previousLoaderFiles, snapshotPrevious, loaderBuildId } from '../keep-previous-chunks.mjs';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const put = (root, path, text = '') => { mkdirSync(dirname(join(root, path)), { recursive: true }); writeFileSync(join(root, path), text); };

test('the previous loader\'s files: its build folder and the shared chunks they import, nothing older', () => {
  const v = mkdtempSync(join(tmpdir(), 'vendor-'));
  try {
    put(v, 'commmerce-ui.js', 'import{a}from"./chunks/chunk-CORE.js";const m={ledger:()=>import("./chunks/b1/ledger.js"),totals:()=>import("./chunks/b1/totals.js")};');
    put(v, 'chunks/chunk-CORE.js', 'export const a=1;');
    put(v, 'chunks/b1/ledger.js', 'import{x}from"../chunk-LIT.js";');
    put(v, 'chunks/b1/totals.js', 'import"../chunk-MONEY.js";');
    put(v, 'chunks/chunk-LIT.js', '');
    put(v, 'chunks/chunk-MONEY.js', 'import{b}from"./chunk-LIT.js";import"./chunk-DEEP.js";');
    put(v, 'chunks/chunk-DEEP.js', '');
    // Kept from the build before: not referenced by the previous loader, so dropped now.
    put(v, 'chunks/b0/ledger.js', 'import"../chunk-OLD.js";');
    put(v, 'chunks/chunk-OLD.js', '');
    assert.deepEqual(previousLoaderFiles(v).sort(), [
      'chunks/b1/ledger.js', 'chunks/b1/totals.js', 'chunks/chunk-CORE.js', 'chunks/chunk-DEEP.js', 'chunks/chunk-LIT.js', 'chunks/chunk-MONEY.js',
    ]);
  } finally { rmSync(v, { recursive: true, force: true }); }
});

test('no previous build (a fresh checkout): nothing to keep', () => {
  const v = mkdtempSync(join(tmpdir(), 'vendor-'));
  try { assert.deepEqual(previousLoaderFiles(v), []); } finally { rmSync(v, { recursive: true, force: true }); }
  assert.deepEqual(previousLoaderFiles(join(tmpdir(), 'no-such-vendor-dir')), []);
});

test('build-docs keeps the previous loader\'s files instead of wiping them', () => {
  const src = readFileSync(join(repo, 'scripts/build-docs.mjs'), 'utf8');
  assert.match(src, /snapshotPrevious\(/);
  assert.ok(src.indexOf('snapshotPrevious(') < src.indexOf('rmSync(v,'), 'read before docs/vendor is removed');
  assert.ok(src.indexOf('.restore()') > src.indexOf("copy('packages/ui/dist/chunks', 'chunks')"), 'restored after the new chunks are copied');
  assert.equal(existsSync(join(repo, 'scripts/keep-previous-chunks.mjs')), true);
});

// Review fix3: a second docs:build with the same build id (a docs edit, a retry) used to see its own loader as the
// "previous" one and drop the folder it had kept. chunks/kept.json records the kept build; it is dropped only when the
// build id changes a second time.
/** What scripts/build-docs.mjs does to docs/vendor, with a loader of build `id` (its own file and one shared chunk). */
function docsBuild(v, id) {
  const snap = snapshotPrevious(v, id);
  rmSync(v, { recursive: true, force: true });
  put(v, 'commmerce-ui.js', `import"./chunks/chunk-CORE.js";const m={ledger:()=>import("./chunks/${id}/ledger.js")};`);
  put(v, 'chunks/chunk-CORE.js', '');
  put(v, `chunks/${id}/ledger.js`, `import"../chunk-${id.toUpperCase()}.js";`);
  put(v, `chunks/chunk-${id.toUpperCase()}.js`, '');
  return snap.restore();
}
const builds = (v) => readdirSync(join(v, 'chunks'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();

test('a repeated docs build with the same build id keeps the previous folder; a second new id drops it', () => {
  const v = mkdtempSync(join(tmpdir(), 'vendor-'));
  try {
    docsBuild(v, 'b1');
    assert.deepEqual(builds(v), ['b1']);
    assert.deepEqual(JSON.parse(readFileSync(join(v, 'chunks/kept.json'), 'utf8')), { build: 'b1', previous: null });

    let r = docsBuild(v, 'b2');
    assert.deepEqual(builds(v), ['b1', 'b2']);
    assert.equal(r.manifest.previous.build, 'b1');
    assert.deepEqual([...r.manifest.previous.files].sort(), ['chunks/b1/ledger.js', 'chunks/chunk-B1.js', 'chunks/chunk-CORE.js']);

    // The same build id again, twice: b1 (and its shared chunk) stay.
    for (let i = 0; i < 2; i++) {
      r = docsBuild(v, 'b2');
      assert.deepEqual(builds(v), ['b1', 'b2']);
      assert.equal(existsSync(join(v, 'chunks/chunk-B1.js')), true);
      assert.equal(r.manifest.previous.build, 'b1');
    }

    // The build id changes a second time: b2 is kept, b1 is dropped.
    r = docsBuild(v, 'b3');
    assert.deepEqual(builds(v), ['b2', 'b3']);
    assert.equal(existsSync(join(v, 'chunks/chunk-B1.js')), false);
    assert.equal(r.manifest.previous.build, 'b2');
  } finally { rmSync(v, { recursive: true, force: true }); }
});

test('the manifest names only files under chunks/; a repeated build without one (built before it) keeps the other chunk files once', () => {
  const v = mkdtempSync(join(tmpdir(), 'vendor-'));
  try {
    docsBuild(v, 'b2');
    put(v, 'chunks/b1/ledger.js', 'old');
    put(v, 'secret.txt', 'x');
    writeFileSync(join(v, 'chunks/kept.json'), JSON.stringify({ build: 'b2', previous: { build: 'b1', files: ['chunks/b1/ledger.js', 'secret.txt', 'chunks/../secret.txt'] } }));
    const r = docsBuild(v, 'b2');
    assert.deepEqual(r.manifest.previous.files, ['chunks/b1/ledger.js']);
    assert.equal(existsSync(join(v, 'secret.txt')), false);
    // No manifest (docs/vendor from an older build script): the other build's files stay for this one more cycle.
    rmSync(join(v, 'chunks/kept.json'));
    docsBuild(v, 'b2');
    assert.deepEqual(builds(v), ['b1', 'b2']);
    assert.equal(loaderBuildId(readFileSync(join(v, 'commmerce-ui.js'), 'utf8')), 'b2');
  } finally { rmSync(v, { recursive: true, force: true }); }
});
