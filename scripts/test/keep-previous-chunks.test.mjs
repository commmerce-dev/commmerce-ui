// Review C5: the docs build wipes and recopies docs/vendor, so a cached older loader (/vendor/commmerce-ui.js) got a 404
// for every on-demand component. The build keeps the previous loader's files (its build folder and the shared chunks
// they import) for one release, and only those: the build before that is dropped.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync, readdirSync, renameSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { previousLoaderFiles, loaderBuildId, buildVendor } from '../keep-previous-chunks.mjs';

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

test('build-docs builds docs/vendor in a temporary folder and keeps the previous loader\'s files', () => {
  const src = readFileSync(join(repo, 'scripts/build-docs.mjs'), 'utf8');
  assert.match(src, /await buildVendor\(v, nextBuild, async \(out\) =>/);
  assert.doesNotMatch(src, /rmSync\(v,/, 'docs/vendor is never wiped by build-docs itself');
  assert.doesNotMatch(src, /`\$\{v\}\//, 'every file is written into the temporary folder, not docs/vendor');
  assert.equal(existsSync(join(repo, 'scripts/keep-previous-chunks.mjs')), true);
});

// Review fix3: a second docs:build with the same build id (a docs edit, a retry) used to see its own loader as the
// "previous" one and drop the folder it had kept. chunks/kept.json records the kept build; it is dropped only when the
// build id changes a second time.
/** What scripts/build-docs.mjs does to docs/vendor, with a loader of build `id` (its own file and one shared chunk). */
function fillBuild(out, id) {
  put(out, 'commmerce-ui.js', `import"./chunks/chunk-CORE.js";const m={ledger:()=>import("./chunks/${id}/ledger.js")};`);
  put(out, 'chunks/chunk-CORE.js', '');
  put(out, `chunks/${id}/ledger.js`, `import"../chunk-${id.toUpperCase()}.js";`);
  put(out, `chunks/chunk-${id.toUpperCase()}.js`, '');
}
const docsBuild = (v, id) => buildVendor(v, id, (out) => fillBuild(out, id));
const builds = (v) => readdirSync(join(v, 'chunks'), { withFileTypes: true }).filter((e) => e.isDirectory()).map((e) => e.name).sort();

test('a repeated docs build with the same build id keeps the previous folder; a second new id drops it', async () => {
  const v = mkdtempSync(join(tmpdir(), 'vendor-'));
  try {
    await docsBuild(v, 'b1');
    assert.deepEqual(builds(v), ['b1']);
    assert.deepEqual(JSON.parse(readFileSync(join(v, 'chunks/kept.json'), 'utf8')), { build: 'b1', previous: null });

    let r = await docsBuild(v, 'b2');
    assert.deepEqual(builds(v), ['b1', 'b2']);
    assert.equal(r.manifest.previous.build, 'b1');
    assert.deepEqual([...r.manifest.previous.files].sort(), ['chunks/b1/ledger.js', 'chunks/chunk-B1.js', 'chunks/chunk-CORE.js']);

    // The same build id again, twice: b1 (and its shared chunk) stay.
    for (let i = 0; i < 2; i++) {
      r = await docsBuild(v, 'b2');
      assert.deepEqual(builds(v), ['b1', 'b2']);
      assert.equal(existsSync(join(v, 'chunks/chunk-B1.js')), true);
      assert.equal(r.manifest.previous.build, 'b1');
    }

    // The build id changes a second time: b2 is kept, b1 is dropped.
    r = await docsBuild(v, 'b3');
    assert.deepEqual(builds(v), ['b2', 'b3']);
    assert.equal(existsSync(join(v, 'chunks/chunk-B1.js')), false);
    assert.equal(r.manifest.previous.build, 'b2');
  } finally { rmSync(v, { recursive: true, force: true }); }
});

test('the manifest names only files under chunks/; a repeated build without one (built before it) keeps the other chunk files once', async () => {
  const v = mkdtempSync(join(tmpdir(), 'vendor-'));
  try {
    await docsBuild(v, 'b2');
    put(v, 'chunks/b1/ledger.js', 'old');
    put(v, 'secret.txt', 'x');
    writeFileSync(join(v, 'chunks/kept.json'), JSON.stringify({ build: 'b2', previous: { build: 'b1', files: ['chunks/b1/ledger.js', 'secret.txt', 'chunks/../secret.txt'] } }));
    const r = await docsBuild(v, 'b2');
    assert.deepEqual(r.manifest.previous.files, ['chunks/b1/ledger.js']);
    assert.equal(existsSync(join(v, 'secret.txt')), false);
    // No manifest (docs/vendor from an older build script): the other build's files stay for this one more cycle.
    rmSync(join(v, 'chunks/kept.json'));
    await docsBuild(v, 'b2');
    assert.deepEqual(builds(v), ['b1', 'b2']);
    assert.equal(loaderBuildId(readFileSync(join(v, 'commmerce-ui.js'), 'utf8')), 'b2');
  } finally { rmSync(v, { recursive: true, force: true }); }
});

// Review fix4 low 2: the kept files lived only in memory between wiping docs/vendor and restore(), so a build that
// failed in between left a loader with no kept.json and no previous folder. The new docs/vendor is now built in a
// sibling folder and renamed into place at the end; a failure before that leaves docs/vendor as it was.
/** Every file under `dir` with its contents, as { 'path': 'text' }. */
const tree = (dir) => Object.fromEntries(readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
  .map((e) => [join(e.parentPath, e.name).slice(dir.length + 1), readFileSync(join(e.parentPath, e.name), 'utf8')]).sort());

test('a docs build that fails before the swap leaves docs/vendor, kept.json and the kept folder untouched', async () => {
  const root = mkdtempSync(join(tmpdir(), 'docs-'));
  const v = join(root, 'vendor');
  try {
    await docsBuild(v, 'b1');
    await docsBuild(v, 'b2');
    const before = tree(v);
    assert.ok(before['chunks/kept.json'] && before['chunks/b1/ledger.js'] !== undefined, 'a kept build to lose');
    for (const step of ['copy', 'restore']) {
      await assert.rejects(buildVendor(v, 'b3', (out) => {
        fillBuild(out, 'b3');
        if (step === 'copy') throw new Error('ENOENT: no such file, packages/ui/dist/custom-elements.json');
        // A file where restore() must make a folder: the keep step itself fails.
        writeFileSync(join(out, 'chunks', 'b2'), 'not a folder');
      }), step === 'copy' ? /custom-elements/ : /ENOTDIR|EEXIST/);
      assert.deepEqual(tree(v), before, `docs/vendor unchanged after a failed ${step}`);
      assert.deepEqual(readdirSync(root), ['vendor'], `no temporary folder left after a failed ${step}`);
    }
    // The next good build still has the previous build to keep.
    const r = await docsBuild(v, 'b3');
    assert.equal(r.manifest.previous.build, 'b2');
    assert.deepEqual(builds(v), ['b2', 'b3']);
    assert.deepEqual(readdirSync(root), ['vendor']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test('a temporary folder left by a killed build is removed by the next one; a docs/vendor without a loader has nothing to keep', async () => {
  const root = mkdtempSync(join(tmpdir(), 'docs-'));
  const v = join(root, 'vendor');
  try {
    put(root, 'vendor.next/stale.js', 'x');
    put(v, 'stale.js', 'x'); // docs/vendor is there, so a leftover vendor.old is only clutter
    put(root, 'vendor.old/stale.js', 'x');
    const r = await docsBuild(v, 'b1');
    assert.equal(r.manifest.previous, null);
    assert.deepEqual(readdirSync(root), ['vendor']);
    assert.equal(existsSync(join(v, 'stale.js')), false);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

// Review fix5 low 2: a build killed between the two renames leaves no docs/vendor and the previous build only in
// docs/vendor.old. The next build puts it back before cleaning up, so the previous build's files are still kept.
test('a build killed between the renames: the next build moves vendor.old back first and keeps the previous build', async () => {
  const root = mkdtempSync(join(tmpdir(), 'docs-'));
  const v = join(root, 'vendor');
  try {
    await docsBuild(v, 'b1');
    await docsBuild(v, 'b2');
    const before = tree(v);
    // Killed after `vendor` → `vendor.old` and before `vendor.next` → `vendor`.
    renameSync(v, `${v}.old`);
    fillBuild(`${v}.next`, 'b3');
    assert.deepEqual(readdirSync(root).sort(), ['vendor.next', 'vendor.old']);
    // A build that fails at once still leaves the previous build back in place.
    await assert.rejects(buildVendor(v, 'b3', () => { throw new Error('copy failed'); }), /copy failed/);
    assert.deepEqual(tree(v), before);
    assert.deepEqual(readdirSync(root), ['vendor']);
    // Killed again the same way; the next good build keeps b2 (and its kept.json).
    renameSync(v, `${v}.old`);
    const r = await docsBuild(v, 'b3');
    assert.equal(r.manifest.previous.build, 'b2');
    assert.deepEqual(builds(v), ['b2', 'b3']);
    assert.deepEqual(readdirSync(root), ['vendor']);
  } finally { rmSync(root, { recursive: true, force: true }); }
});
