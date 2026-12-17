// Review C5: the docs build wipes and recopies docs/vendor, so a cached older loader (/vendor/commmerce-ui.js) got a 404
// for every on-demand component. The build keeps the previous loader's files (its build folder and the shared chunks
// they import) for one release, and only those: the build before that is dropped.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, existsSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { previousLoaderFiles } from '../keep-previous-chunks.mjs';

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
  assert.match(src, /previousLoaderFiles\(/);
  assert.ok(src.indexOf('previousLoaderFiles(') < src.indexOf('rmSync(v,'), 'read before docs/vendor is removed');
  assert.equal(existsSync(join(repo, 'scripts/keep-previous-chunks.mjs')), true);
});
