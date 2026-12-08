// The session-token vectors (review R25) are shared by @commmerce/app-bridge and the PHP starter; each folder keeps its
// own copy so the starter stays self-contained. The copies must agree, and the PHP port must pass them.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const hasPhp = spawnSync('php', ['-v']).status === 0;

test('both copies of the vectors are the same', () => {
  assert.equal(
    readFileSync(join(repo, 'packages/app-bridge/test/fixtures/session-token-vectors.json'), 'utf8'),
    readFileSync(join(repo, 'examples/app-starter-php/tests/session-token-vectors.json'), 'utf8'),
  );
});

test('the PHP starter passes its tests, vectors included', { skip: !hasPhp && 'php not installed' }, () => {
  const r = spawnSync('php', [join(repo, 'examples/app-starter-php/tests/run.php')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stdout + r.stderr);
  assert.match(r.stdout, /ok {3}vector: a valid token -> ok/);
});
