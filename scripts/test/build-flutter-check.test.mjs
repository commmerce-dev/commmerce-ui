// scripts/build-flutter.mjs --check (review R35): passes on the committed files, fails on a stale one and leaves it alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const dart = join(repo, 'flutter/commmerce_ui/lib/src/generated/tokens.g.dart');
const check = () => spawnSync(process.execPath, [join(repo, 'scripts/build-flutter.mjs'), '--check'], { encoding: 'utf8' });

test('the committed Dart tokens and icons are current', () => {
  const r = check();
  assert.equal(r.status, 0, r.stderr);
});

test('a stale file fails the check and is not rewritten', () => {
  const before = readFileSync(dart, 'utf8');
  const changed = before.replace(/0x[0-9A-F]{8}/, '0xFF123456');
  assert.notEqual(changed, before);
  writeFileSync(dart, changed);
  try {
    const r = check();
    assert.equal(r.status, 1);
    assert.match(r.stderr, /tokens\.g\.dart/);
    assert.equal(readFileSync(dart, 'utf8'), changed);
  } finally {
    writeFileSync(dart, before);
  }
});
