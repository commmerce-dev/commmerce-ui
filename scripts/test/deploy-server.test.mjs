// scripts/deploy-server.sh (review R8): runs a real deploy against a throwaway origin, checkout and web root, with
// `npm` stubbed (it only records its arguments) so nothing is installed or built. Linux/macOS with bash, git and flock.
//   node --test scripts/test/*.test.mjs
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync, execFileSync } from 'node:child_process';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, readdirSync, statSync, existsSync, chmodSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const SCRIPT = join(dirname(fileURLToPath(import.meta.url)), '..', 'deploy-server.sh');
const hasFlock = spawnSync('sh', ['-c', 'command -v flock']).status === 0;

function git(cwd, ...args) {
  return execFileSync('git', args, { cwd, encoding: 'utf8', env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } }).trim();
}

function put(root, path, text = 'x') {
  mkdirSync(dirname(join(root, path)), { recursive: true });
  writeFileSync(join(root, path), text);
}

// A checkout with just the files the build phase copies, a bare origin it tracks, a web root and stub tools.
function sandbox({ rootId = false } = {}) {
  const t = mkdtempSync(join(tmpdir(), 'cui-deploy-'));
  const seed = join(t, 'seed');
  mkdirSync(seed);
  git(seed, 'init', '-q', '-b', 'main');
  git(seed, 'config', 'user.email', 'test@example.invalid');
  git(seed, 'config', 'user.name', 'test');
  put(seed, 'scripts/deploy-server.sh', readFileSync(SCRIPT, 'utf8'));
  put(seed, 'docs/dev.html', '<link href="docs.css"><link href="vendor/tokens.css"><link href="vendor/fonts.css"><script src="vendor/commmerce-ui.js"></script><script src="app.js"></script>');
  for (const f of ['docs/app.js', 'docs/docs.css', 'docs/assets/logo.svg', 'docs/vendor/llms.txt', 'docs/vendor/llms-full.txt',
    'packages/tokens/dist/tokens.css', 'packages/tokens/dist/fonts.css', 'packages/tokens/dist/tokens.json', 'packages/tokens/dist/fonts/a.woff2',
    'packages/ui/dist/cdn.js', 'packages/ui/dist/commmerce-ui.js', 'packages/ui/dist/custom-elements.json', 'packages/ui/dist/chunks/a.js',
    'packages/app-bridge/dist/app-bridge.js', 'THIRD_PARTY_NOTICES.txt', 'LICENSE.md']) put(seed, f);
  put(seed, 'packages/ui/package.json', JSON.stringify({ version: '9.9.9' }));
  git(seed, 'add', '-A');
  git(seed, 'commit', '-q', '-m', 'seed');
  const origin = join(t, 'origin.git');
  git(t, 'clone', '-q', '--bare', seed, origin);
  const home = join(t, 'home');
  mkdirSync(home);
  const repo = join(home, 'commmerce-ui');
  git(t, 'clone', '-q', origin, repo);
  const www = join(t, 'www');
  mkdirSync(www);
  const bin = join(t, 'bin');
  mkdirSync(bin);
  const npmLog = join(t, 'npm.log');
  writeFileSync(join(bin, 'npm'), `#!/bin/sh\necho "$*" >> '${npmLog}'\n`);
  chmodSync(join(bin, 'npm'), 0o755);
  if (rootId) {
    writeFileSync(join(bin, 'id'), '#!/bin/sh\n[ "$1" = "-u" ] && { echo 0; exit 0; }\necho root\n');
    chmodSync(join(bin, 'id'), 0o755);
  }
  const env = {
    ...process.env, HOME: home, PATH: `${bin}:${process.env.PATH}`, COMMMERCE_DEPLOY_WWW: www,
    GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1',
  };
  delete env.COMMMERCE_DEPLOY_REPO;
  delete env.COMMMERCE_DEPLOY_STATE;
  delete env.COMMMERCE_DEPLOY_VERIFY;
  const run = (extra = {}, args = []) => spawnSync('bash', [join(repo, 'scripts/deploy-server.sh'), ...args], { env: { ...env, ...extra }, encoding: 'utf8' });
  return { t, seed, origin, home, repo, www, npmLog, run, head: () => git(seed, 'rev-parse', 'HEAD') };
}

test('deploys origin/main into a new release and the versioned folder, then does nothing until main moves', { skip: !hasFlock && 'no flock' }, () => {
  const s = sandbox();
  const r = s.run();
  assert.equal(r.status, 0, r.stderr + r.stdout);
  assert.equal(readFileSync(join(s.www, 'current/.commit'), 'utf8').trim(), s.head());
  assert.ok(existsSync(join(s.www, 'v/9.9.9/cdn.js')));
  assert.match(readFileSync(join(s.www, 'current/index.html'), 'utf8'), /src="_v\/[^"]+\/app\.js"/);
  // Dependency install scripts never run.
  const npm = readFileSync(s.npmLog, 'utf8');
  assert.match(npm, /^ci --ignore-scripts\b/m);
  assert.doesNotMatch(npm.split('\n').filter((l) => l.startsWith('ci ')).join('\n'), /^ci (?!--ignore-scripts)/m);
  // Second run: nothing new on main, nothing done.
  const again = s.run();
  assert.equal(again.status, 0);
  assert.equal(again.stdout, '');
});

test('keeps its copy and locks in a private state folder, not in /tmp, and leaves no copy behind', { skip: !hasFlock && 'no flock' }, () => {
  const s = sandbox();
  const before = new Set(readdirSync(tmpdir()).filter((f) => f.startsWith('deploy-commmerce-ui')));
  assert.equal(s.run().status, 0);
  const after = readdirSync(tmpdir()).filter((f) => f.startsWith('deploy-commmerce-ui') && !before.has(f));
  assert.deepEqual(after, []);
  const state = join(s.home, '.local/state/commmerce-ui-deploy');
  assert.equal(statSync(state).mode & 0o777, 0o700);
  assert.deepEqual(readdirSync(state).sort(), ['update.lock']);
});

test('refuses to run as root', () => {
  const s = sandbox({ rootId: true });
  const r = s.run();
  assert.equal(r.status, 1);
  assert.match(r.stderr, /refusing to run as root/);
  assert.deepEqual(readdirSync(s.www), []);
  assert.equal(existsSync(s.npmLog), false);
});

test('refuses a state folder that is a link to someone else\'s folder', () => {
  const s = sandbox();
  const elsewhere = join(s.t, 'elsewhere');
  mkdirSync(elsewhere);
  const state = join(s.t, 'state-link');
  symlinkSync(elsewhere, state);
  const r = s.run({ COMMMERCE_DEPLOY_STATE: state });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /must be a folder owned by/);
  assert.deepEqual(readdirSync(s.www), []);
});

test('with COMMMERCE_DEPLOY_VERIFY=1 an unsigned commit is not deployed', { skip: !hasFlock && 'no flock' }, () => {
  const s = sandbox();
  const r = s.run({ COMMMERCE_DEPLOY_VERIFY: '1' });
  assert.equal(r.status, 1);
  assert.match(r.stderr, /no signature git accepts; not deploying/);
  assert.deepEqual(readdirSync(s.www), []);
  assert.equal(existsSync(s.npmLog), false);
});

test('a broken build leaves the live release alone', { skip: !hasFlock && 'no flock' }, () => {
  const s = sandbox();
  assert.equal(s.run().status, 0);
  const live = readFileSync(join(s.www, 'current/.commit'), 'utf8');
  // Next commit loses the page the build copies, so the build phase fails.
  git(s.seed, 'rm', '-q', 'docs/dev.html');
  git(s.seed, 'commit', '-q', '-m', 'break');
  git(s.seed, 'push', '-q', s.origin, 'main');
  const r = s.run();
  assert.notEqual(r.status, 0);
  assert.equal(readFileSync(join(s.www, 'current/.commit'), 'utf8'), live);
});

// P29: the update lock was dropped before the build (a second run could reset the checkout mid-build), a stale
// v/<version>.tmp nested chunks/chunks, and the published version stayed writable.
test('the update lock is held through the build', { skip: !hasFlock && 'no flock' }, () => {
  const s = sandbox();
  const state = join(s.home, '.local/state/commmerce-ui-deploy');
  const probe = join(s.t, 'lock.log');
  // npm runs during the build: from there, try the lock as a second deploy would.
  writeFileSync(join(s.t, 'bin', 'npm'), `#!/bin/sh\nif flock -n '${state}/update.lock' true; then echo free >> '${probe}'; else echo held >> '${probe}'; fi\n`);
  assert.equal(s.run().status, 0);
  assert.deepEqual(readFileSync(probe, 'utf8').trim().split('\n'), ['held', 'held']);
});

test('a stale v/<version>.tmp from a failed run does not nest, and the published version is read-only', { skip: !hasFlock && 'no flock' }, () => {
  const s = sandbox();
  put(s.www, 'v/9.9.9.tmp/chunks/old.js');
  const r = s.run();
  assert.equal(r.status, 0, r.stderr);
  assert.ok(existsSync(join(s.www, 'v/9.9.9/chunks/a.js')));
  assert.equal(existsSync(join(s.www, 'v/9.9.9/chunks/chunks')), false);
  assert.equal(existsSync(join(s.www, 'v/9.9.9/chunks/old.js')), false);
  assert.equal(statSync(join(s.www, 'v/9.9.9/cdn.js')).mode & 0o222, 0);
  assert.equal(statSync(join(s.www, 'v/9.9.9')).mode & 0o222, 0);
  execFileSync('chmod', ['-R', 'u+w', join(s.www, 'v')]); // so the temp folder can be cleaned up
});


// P58: chmod ran after mv (a kill between them left the version writable), a stale read-only tmp could not be removed,
// and a manual build while a deploy held the lock exited 0 without a word.
test('the version folder is read-only before it is moved into place, and a read-only stale tmp is replaced', { skip: !hasFlock && 'no flock' }, () => {
  const s = sandbox();
  put(s.www, 'v/9.9.9.tmp/chunks/old.js');
  execFileSync('chmod', ['-R', 'a-w', join(s.www, 'v/9.9.9.tmp')]);
  const log = join(s.t, 'mv.log');
  const realMv = execFileSync('sh', ['-c', 'command -v mv'], { encoding: 'utf8' }).trim();
  writeFileSync(join(s.t, 'bin', 'mv'), `#!/bin/sh\nfor a in "$@"; do case "$a" in */v/*.tmp) [ -d "$a" ] && stat -c %a "$a" >> '${log}';; esac; done\nexec ${realMv} "$@"\n`);
  chmodSync(join(s.t, 'bin', 'mv'), 0o755);
  const r = s.run();
  assert.equal(r.status, 0, r.stderr);
  const modes = readFileSync(log, 'utf8').trim().split('\n');
  assert.ok(modes.length >= 1);
  for (const m of modes) assert.equal(Number.parseInt(m, 8) & 0o222, 0, `moved while writable: ${m}`);
  assert.equal(existsSync(join(s.www, 'v/9.9.9/chunks/old.js')), false);
  execFileSync('chmod', ['-R', 'u+w', join(s.www, 'v')]);
});

test('a manual build while a deploy holds the lock says so and fails', { skip: !hasFlock && 'no flock' }, () => {
  const s = sandbox();
  const state = join(s.home, '.local/state/commmerce-ui-deploy');
  mkdirSync(state, { recursive: true, mode: 0o700 });
  const holder = spawnSync('bash', ['-c', `exec 9>'${state}/update.lock'; flock -n 9 && bash '${join(s.repo, 'scripts/deploy-server.sh')}' build abc1234`], {
    env: { ...process.env, HOME: s.home, PATH: `${join(s.t, 'bin')}:${process.env.PATH}`, COMMMERCE_DEPLOY_WWW: s.www }, encoding: 'utf8' });
  assert.notEqual(holder.status, 0);
  assert.match(holder.stderr, /another deploy holds .*update\.lock; abc1234 was not built/);
});
