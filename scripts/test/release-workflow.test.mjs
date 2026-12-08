// Review P30: the release workflow pins every action to a commit, refuses to run without the npm-publish
// environment's protection, and publish.mjs checks each tarball's name and version before publishing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { spawnSync, execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const wf = readFileSync(join(repo, '.github/workflows/release.yml'), 'utf8');
const NAMES = ['tokens', 'icons', 'ui', 'ui-react', 'app-bridge', 'cli', 'review'];
const version = JSON.parse(readFileSync(join(repo, 'packages/ui/package.json'), 'utf8')).version;

test('every action in release.yml is pinned to a full commit SHA, with its tag in a comment', () => {
  const uses = [...wf.matchAll(/uses:\s*(\S+)(.*)/g)];
  assert.ok(uses.length >= 4);
  for (const [, ref, rest] of uses) {
    assert.match(ref, /^[\w.-]+\/[\w.-]+@[0-9a-f]{40}$/, ref);
    assert.match(rest, /#\s*v\d+\.\d+\.\d+/, `${ref} has no version comment`);
  }
});

test('the pack job checks the npm-publish environment first, and publish checks the tarballs', () => {
  const pack = wf.slice(wf.indexOf('  pack:'), wf.indexOf('  publish:'));
  const firstStep = pack.slice(pack.indexOf('steps:'));
  assert.match(firstStep.split('- ')[1], /npm-publish environment requires a reviewer/);
  assert.match(pack, /required_reviewers/);
  assert.match(pack, /deployment_branch_policy/);
  assert.match(pack, /actions: read/);
  const publish = wf.slice(wf.indexOf('  publish:'));
  assert.ok(publish.indexOf('--check --from') >= 0 && publish.indexOf('--check --from') < publish.indexOf('--yes --from'));
});

function tarballs(edit = () => {}) {
  const dir = mkdtempSync(join(tmpdir(), 'cui-tgz-'));
  for (const n of NAMES) {
    const pkg = { name: `@commmerce/${n}`, version };
    edit(n, pkg);
    const src = join(dir, `src-${n}`, 'package');
    mkdirSync(src, { recursive: true });
    writeFileSync(join(src, 'package.json'), JSON.stringify(pkg));
    execFileSync('tar', ['-czf', join(dir, `commmerce-${n}-${version}.tgz`), '-C', join(dir, `src-${n}`), 'package']);
    rmSync(join(dir, `src-${n}`), { recursive: true });
  }
  return dir;
}
const check = (dir, env = {}) => spawnSync(process.execPath, ['scripts/publish.mjs', '--check', '--from', dir], { cwd: repo, encoding: 'utf8', env: { ...process.env, ACTIONS_ID_TOKEN_REQUEST_URL: '', GITHUB_REF_TYPE: '', GITHUB_REF_NAME: '', ...env } });

test('publish --check accepts the right tarballs', () => {
  const r = check(tarballs());
  assert.equal(r.status, 0, r.stderr);
  assert.match(r.stdout, /Checked 7 tarballs/);
});

test('publish --check refuses a wrong name, a wrong version, an extra file and a tag that does not match', () => {
  const wrongName = check(tarballs((n, p) => { if (n === 'ui') p.name = '@evil/ui'; }));
  assert.notEqual(wrongName.status, 0);
  assert.match(wrongName.stderr, /holds @evil\/ui, not @commmerce\/ui/);
  const wrongVersion = check(tarballs((n, p) => { if (n === 'cli') p.version = '0.0.1'; }));
  assert.notEqual(wrongVersion.status, 0);
  assert.match(wrongVersion.stderr, /holds version 0\.0\.1/);
  const dir = tarballs();
  writeFileSync(join(dir, 'commmerce-extra-1.0.0.tgz'), 'x');
  const extra = check(dir);
  assert.notEqual(extra.status, 0);
  assert.match(extra.stderr, /unexpected files/);
  const tag = check(tarballs(), { GITHUB_REF_TYPE: 'tag', GITHUB_REF_NAME: 'v0.0.1' });
  assert.notEqual(tag.status, 0);
  assert.match(tag.stderr, /tag v0\.0\.1 does not match/);
});
