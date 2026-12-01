// The wrapper must keep behaving like the old package: same bin name, same exports, same version as @commmerce/cli.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as review from '../lib/index.mjs';
import * as cli from '@commmerce/cli';

const bin = join(import.meta.dirname, '..', 'bin', 'commmerce-review.mjs');
const version = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8')).version;

test('re-exports everything @commmerce/cli exports', () => {
  assert.deepEqual(Object.keys(review).sort(), Object.keys(cli).sort());
  for (const name of Object.keys(cli)) assert.equal(Reflect.get(review, name), Reflect.get(cli, name), name);
});

test('depends on @commmerce/cli at its own version', () => {
  const pkg = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8'));
  assert.equal(pkg.dependencies['@commmerce/cli'], version);
});

test('the commmerce-review command runs the CLI under its old name', () => {
  assert.equal(execFileSync(process.execPath, [bin, '--version']).toString().trim(), version);
  const help = execFileSync(process.execPath, [bin, 'help']).toString();
  assert.match(help, /^commmerce-review \d/);
  assert.match(help, /Usage: commmerce-review <command>/);
  assert.match(help, /\n  init /);
});
