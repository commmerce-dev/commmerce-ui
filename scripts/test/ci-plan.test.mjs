// scripts/ci-plan.mjs: the plan rules, and that a hostile base ref never reaches a shell (review R39).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { spawnSync } from 'node:child_process';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { plan, changedFiles, STARTERS } from '../ci-plan.mjs';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

test('pushes run everything', () => {
  const p = plan({ event: 'push', changed: [] });
  assert.deepEqual(p.starters, STARTERS);
  assert.equal(p.tests.ui, 'full');
});

test('a script or workflow change forces a full pull request run', () => {
  assert.equal(plan({ event: 'pull_request', changed: ['scripts/deploy-server.sh'] }).tests['ui-react'], 'full');
  assert.equal(plan({ event: 'pull_request', changed: ['.github/workflows/release.yml'] }).review, true);
});

test('a ui change runs ui changed tests and the downstream packages in full', () => {
  const p = plan({ event: 'pull_request', changed: ['packages/ui/src/components/button.ts'] });
  assert.deepEqual(p.tests, { ui: 'changed', 'ui-react': 'full', 'app-bridge': 'full' });
  assert.deepEqual(p.starters, []);
});

test('changedFiles passes the base as one git argument', () => {
  const calls = [];
  const files = changedFiles('origin/main', (cmd, args) => { calls.push([cmd, args]); return Buffer.from('a.js\nb.js\n'); });
  assert.deepEqual(files, ['a.js', 'b.js']);
  assert.deepEqual(calls, [['git', ['diff', '--name-only', 'origin/main...HEAD']]]);
});

for (const base of ['main;touch /tmp/x', 'main$(id)', 'main`id`', '--output=/tmp/x', '-p', 'a b', 'main..evil', '', undefined, 'origin/main\n']) {
  test(`changedFiles refuses ${JSON.stringify(base)} without running anything`, () => {
    let ran = false;
    assert.throws(() => changedFiles(base, () => { ran = true; return Buffer.from(''); }), /not a usable base ref/);
    assert.equal(ran, false);
  });
}

test('the script as CI runs it never uses a shell', () => {
  const src = readFileSync(join(repo, 'scripts/ci-plan.mjs'), 'utf8');
  assert.doesNotMatch(src, /\bexecSync\b/);
});

test('release workflow: id-token only in the publish job, behind an environment, with no npm ci there', () => {
  const yml = readFileSync(join(repo, '.github/workflows/release.yml'), 'utf8');
  const [top, rest] = yml.split(/^jobs:$/m);
  assert.doesNotMatch(top, /id-token:/);
  const pack = rest.split(/^ {2}publish:$/m)[0];
  const publish = rest.split(/^ {2}publish:$/m)[1];
  assert.doesNotMatch(pack, /id-token:/);
  assert.match(publish, /id-token: write/);
  assert.match(publish, /environment: npm-publish/);
  assert.doesNotMatch(publish, /npm ci|npm install(?! -g --ignore-scripts npm@)/);
  assert.match(pack, /merge-base --is-ancestor/);
});

test('CI workflow has a read-only default token', () => {
  const yml = readFileSync(join(repo, '.github/workflows/ci.yml'), 'utf8');
  assert.match(yml.split(/^jobs:$/m)[0], /^permissions:\n {2}contents: read$/m);
});

test('publish.mjs --from publishes only prebuilt tarballs: a missing one stops it before any build or publish', () => {
  const dir = mkdtempSync(join(tmpdir(), 'cui-release-'));
  const r = spawnSync(process.execPath, ['scripts/publish.mjs', '--from', dir], { cwd: repo, encoding: 'utf8' });
  assert.notEqual(r.status, 0);
  assert.match(r.stderr, /missing .*commmerce-tokens-[\d.]+\.tgz/);
  assert.doesNotMatch(r.stdout, /npm run build|npm publish/);
});
