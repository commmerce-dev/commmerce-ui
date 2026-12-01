// `commmerce init`: writes the agent cheat sheet, leaves the user's own text alone, and refuses anything unsafe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, symlinkSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { runInit, upsertBlock, detectStack, cheatSheet, START, END, InitError } from '../lib/init.mjs';

const bin = join(import.meta.dirname, '..', 'bin', 'commmerce.mjs');
const project = (files = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'cm-init-'));
  for (const [f, text] of Object.entries(files)) { mkdirSync(join(dir, f, '..'), { recursive: true }); writeFileSync(join(dir, f), text); }
  return dir;
};
const read = (dir, f) => readFileSync(join(dir, f), 'utf8');
const refuses = (fn, code) => assert.throws(fn, (e) => e instanceof InitError && e.code === code);

test('no AGENTS.md or CLAUDE.md: creates AGENTS.md and suggests the CLAUDE.md import', () => {
  const dir = project();
  const r = runInit({ dir, version: '9.9.9' });
  assert.deepEqual(r.files, [{ file: 'AGENTS.md', action: 'created' }]);
  assert.ok(read(dir, 'AGENTS.md').startsWith(`${START} v9.9.9`));
  assert.ok(read(dir, 'AGENTS.md').trimEnd().endsWith(END));
  assert.match(r.hint, /@AGENTS\.md/);
  assert.equal(existsSync(join(dir, 'CLAUDE.md')), false);
});

test('writes into every existing file, keeps the user text, and updates in place on the next run', () => {
  const dir = project({ 'AGENTS.md': '# Our rules\n\nUse tabs.\n', 'CLAUDE.md': '# Claude\nBe brief.' });
  const first = runInit({ dir, version: '1.0.0' });
  assert.deepEqual(first.files.map((f) => f.action), ['added', 'added']);
  assert.equal(first.hint, undefined);
  assert.ok(read(dir, 'AGENTS.md').startsWith('# Our rules\n\nUse tabs.\n\n<!-- commmerce-ui:start v1.0.0'));
  assert.ok(read(dir, 'CLAUDE.md').startsWith('# Claude\nBe brief.\n\n<!-- commmerce-ui:start'));
  // The user adds text after the block; an upgrade replaces only the block.
  writeFileSync(join(dir, 'AGENTS.md'), `${read(dir, 'AGENTS.md')}\n## Later notes\nKeep me.\n`);
  const again = runInit({ dir, version: '1.0.0' });
  assert.deepEqual(again.files.map((f) => f.action), ['unchanged', 'unchanged']);
  const up = runInit({ dir, version: '1.1.0' });
  assert.deepEqual(up.files.map((f) => f.action), ['updated', 'updated']);
  const text = read(dir, 'AGENTS.md');
  assert.equal(text.split(START).length - 1, 1);
  assert.match(text, /v1\.1\.0/);
  assert.doesNotMatch(text, /v1\.0\.0/);
  assert.ok(text.startsWith('# Our rules\n\nUse tabs.\n'));
  assert.ok(text.endsWith('## Later notes\nKeep me.\n'));
});

test('--dry-run writes nothing', () => {
  const dir = project({ 'CLAUDE.md': 'x\n' });
  const r = runInit({ dir, version: '1.0.0', dryRun: true });
  assert.equal(r.files[0].action, 'added');
  assert.equal(read(dir, 'CLAUDE.md'), 'x\n');
  assert.equal(existsSync(join(dir, 'AGENTS.md')), false);
});

test('detects the stack from package.json and pubspec.yaml, and says so in the sheet', () => {
  const pkg = (deps) => JSON.stringify({ dependencies: deps });
  assert.equal(detectStack(project()), 'html');
  assert.equal(detectStack(project({ 'package.json': pkg({ react: '19.0.0' }) })), 'react');
  assert.equal(detectStack(project({ 'package.json': pkg({ react: '19.0.0', next: '16.0.0' }) })), 'next');
  assert.equal(detectStack(project({ 'package.json': pkg({ vue: '3.5.0' }) })), 'vue');
  assert.equal(detectStack(project({ 'package.json': pkg({ '@angular/core': '20.0.0' }) })), 'angular');
  assert.equal(detectStack(project({ 'package.json': pkg({ svelte: '5.0.0' }) })), 'svelte');
  assert.equal(detectStack(project({ 'pubspec.yaml': 'name: app\n' })), 'flutter');
  assert.equal(detectStack(project({ 'package.json': '{not json' })), 'html');
  assert.match(cheatSheet({ version: '1.0.0', stack: 'react' }), /@commmerce\/ui-react/);
  assert.match(cheatSheet({ version: '1.0.0', stack: 'flutter' }), /CmTheme\.light\(\)/);
  assert.doesNotMatch(cheatSheet({ version: '1.0.0', stack: 'flutter' }), /`cm-\*`/);
});

test('refuses paths outside the project, non-Markdown files and unknown stacks', () => {
  const dir = project();
  refuses(() => runInit({ dir, version: '1', files: ['../AGENTS.md'] }), 'ERR_OUTSIDE_PROJECT');
  refuses(() => runInit({ dir, version: '1', files: ['/etc/passwd.md'] }), 'ERR_OUTSIDE_PROJECT');
  refuses(() => runInit({ dir, version: '1', files: ['notes.txt'] }), 'ERR_NOT_MARKDOWN');
  refuses(() => runInit({ dir, version: '1', stack: 'cobol' }), 'ERR_UNKNOWN_STACK');
});

test('refuses symbolic links, folders and very large files', () => {
  const outside = project({ 'secret.md': 'outside\n' });
  const dir = project({ 'big.md': 'x'.repeat(1024 * 1024 + 1) });
  symlinkSync(join(outside, 'secret.md'), join(dir, 'AGENTS.md'));
  mkdirSync(join(dir, 'folder.md'));
  refuses(() => runInit({ dir, version: '1' }), 'ERR_SYMLINK');
  assert.equal(read(outside, 'secret.md'), 'outside\n');
  refuses(() => runInit({ dir, version: '1', files: ['folder.md'] }), 'ERR_NOT_A_FILE');
  refuses(() => runInit({ dir, version: '1', files: ['big.md'] }), 'ERR_TOO_LARGE');
});

test('refuses broken markers, and a refusal on one file leaves every file untouched', () => {
  assert.throws(() => upsertBlock(`a\n${START} v1 -->\nno end`, 'B'), (e) => e.code === 'ERR_MARKERS');
  assert.throws(() => upsertBlock(`${END}\n${START} v1 -->`, 'B'), (e) => e.code === 'ERR_MARKERS');
  assert.throws(() => upsertBlock(`${START} -->${END}${START} -->${END}`, 'B'), (e) => e.code === 'ERR_MARKERS');
  const dir = project({ 'AGENTS.md': 'fine\n', 'CLAUDE.md': `${START} v1 -->\nbroken` });
  refuses(() => runInit({ dir, version: '2' }), 'ERR_MARKERS');
  assert.equal(read(dir, 'AGENTS.md'), 'fine\n');
});

test('the command: writes, prints JSON, exits 2 with a message on a refusal', () => {
  const dir = project();
  const said = execFileSync(process.execPath, [bin, 'init'], { cwd: dir }).toString();
  assert.match(said, /^Created AGENTS\.md \(Commmerce UI \S+, html\)/);
  const json = JSON.parse(execFileSync(process.execPath, [bin, 'init', '--json', '--file', 'CLAUDE.md'], { cwd: dir }).toString());
  assert.deepEqual(json.files, [{ file: 'CLAUDE.md', action: 'created' }]);
  const bad = spawnSync(process.execPath, [bin, 'init', '--file', '../x.md'], { cwd: dir });
  assert.equal(bad.status, 2);
  assert.match(bad.stderr.toString(), /^init: \.\.\/x\.md: init only writes inside the project folder/);
});
