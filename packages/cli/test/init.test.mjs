// `commmerce init`: writes the agent cheat sheet, leaves the user's own text alone, and refuses anything unsafe.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, symlinkSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { runInit, upsertBlock, detectStack, cheatSheet, designBlock, START, END, InitError } from '../lib/init.mjs';
import { designSheet, designTokens, usageText } from '../lib/design.mjs';

const bin = join(import.meta.dirname, '..', 'bin', 'commmerce.mjs');
const project = (files = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'cm-init-'));
  for (const [f, text] of Object.entries(files)) { mkdirSync(join(dir, f, '..'), { recursive: true }); writeFileSync(join(dir, f), text); }
  return dir;
};
const read = (dir, f) => readFileSync(join(dir, f), 'utf8');
const refuses = (fn, code) => assert.throws(fn, (e) => e instanceof InitError && e.code === code);

test('no AGENTS.md or CLAUDE.md: creates AGENTS.md and DESIGN.md, and suggests the CLAUDE.md import', () => {
  const dir = project();
  const r = runInit({ dir, version: '9.9.9' });
  assert.deepEqual(r.files, [{ file: 'AGENTS.md', action: 'created' }, { file: 'DESIGN.md', action: 'created' }]);
  assert.ok(read(dir, 'DESIGN.md').startsWith(`${START} v9.9.9`));
  assert.match(read(dir, 'AGENTS.md'), /DESIGN\.md/);
  assert.ok(read(dir, 'AGENTS.md').startsWith(`${START} v9.9.9`));
  assert.ok(read(dir, 'AGENTS.md').trimEnd().endsWith(END));
  assert.match(r.hint, /@AGENTS\.md/);
  assert.equal(existsSync(join(dir, 'CLAUDE.md')), false);
});

test('writes into every existing file, keeps the user text, and updates in place on the next run', () => {
  const dir = project({ 'AGENTS.md': '# Our rules\n\nUse tabs.\n', 'CLAUDE.md': '# Claude\nBe brief.' });
  const first = runInit({ dir, version: '1.0.0' });
  assert.deepEqual(first.files.map((f) => f.action), ['added', 'added', 'created']);
  assert.equal(first.hint, undefined);
  assert.ok(read(dir, 'AGENTS.md').startsWith('# Our rules\n\nUse tabs.\n\n<!-- commmerce-ui:start v1.0.0'));
  assert.ok(read(dir, 'CLAUDE.md').startsWith('# Claude\nBe brief.\n\n<!-- commmerce-ui:start'));
  // The user adds text after the block; an upgrade replaces only the block.
  writeFileSync(join(dir, 'AGENTS.md'), `${read(dir, 'AGENTS.md')}\n## Later notes\nKeep me.\n`);
  const again = runInit({ dir, version: '1.0.0' });
  assert.deepEqual(again.files.map((f) => f.action), ['unchanged', 'unchanged', 'unchanged']);
  const up = runInit({ dir, version: '1.1.0' });
  assert.deepEqual(up.files.map((f) => f.action), ['updated', 'updated', 'updated']);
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
  assert.equal(existsSync(join(dir, 'DESIGN.md')), false);
  assert.match(r.design, /^# Design: Commmerce UI/m);
});

test('DESIGN.md: the look from the bundled tokens, light and dark values, the user text kept outside the markers', () => {
  const dir = project({ 'DESIGN.md': '# Our product\n\nWarm, friendly copy.\n' });
  const r = runInit({ dir, version: '2.0.0' });
  assert.deepEqual(r.files.find((f) => f.file === 'DESIGN.md'), { file: 'DESIGN.md', action: 'added' });
  const text = read(dir, 'DESIGN.md');
  assert.ok(text.startsWith('# Our product\n\nWarm, friendly copy.\n\n<!-- commmerce-ui:start v2.0.0'));
  assert.ok(text.trimEnd().endsWith(END));
  // Values come from the tokens this CLI was built with, so they match the release.
  const tok = new Map(designTokens().tokens.map((t) => [t.name, t]));
  const surface = tok.get('bg-surface').value;
  assert.match(text, new RegExp(`\`--cm-bg-surface\` \\| ${surface.light} / ${surface.dark} \\|`));
  for (const h of ['## Look and feel', '## Colour roles', '## Type', '## Spacing and size', '## Shape and elevation', '## Motion', '## Voice', '## Never']) assert.ok(text.includes(h), h);
  assert.doesNotMatch(text, /Figma|deprecated|space-10\b/i);
  // The look rules: flat fills, no glows, no card in a card, no emoji as icons. Refined look text is Poppins too.
  for (const rule of [/no gradients, no glows/, /A card never goes inside another card/, /never emoji/, /- Gradients/, /- A card inside a card\./, /- Emoji as icons; icons from outside/]) assert.match(text, rule);
  // The three looks and the v2 rules for agents (1.33.2): Inter is named only as the v2 look's font.
  for (const part of ['## Looks', '### What the v2 look changes', '### Rules for agents in the v2 look', 'data-cm-look="v2"', '- H1 Icon buttons in the header', '- L1 MUST put each section in a card', '- M1 The page NEVER scrolls sideways', '- B1 NEVER use a product lockup', 'Review before you show a screen', '## Icons', '- I1 MUST use an icon from the library', 'free and open licence', '## Shared names', '| Options for the product or account | Settings | `settings` |', '## The assistant', '- AS1 The assistant has one face', '- C2a Sub-items in the menu', '## Loading', '- D2 Commmerce\'s own products draw the spinner as the MMM loader', '- D4 Both loaders are Commmerce internal brand assets', '## Search everywhere', '- S1 Every product has one universal search']) assert.ok(text.includes(part), part);
  assert.equal(text.match(/Inter\b/g).length, 2);
  assert.doesNotMatch(designSheet({ version: '2.0.0', stack: 'flutter' }), /## Looks|Inter\b/);
  assert.match(cheatSheet({ version: '1.0.0', stack: 'react' }), /no card inside a card.*`cm-icon`\), never emoji/);
  assert.match(cheatSheet({ version: '1.0.0', stack: 'flutter' }), /`CmIcon`\), never emoji/);
  assert.match(cheatSheet({ version: '1.0.0', stack: 'html' }), /<th data-type="date\|numeric\|money">.*data-lines="2"/);
  assert.match(cheatSheet({ version: '1.0.0', stack: 'flutter' }), /real data.*must add up/s);
  assert.doesNotMatch(cheatSheet({ version: '1.0.0', stack: 'flutter' }), /data-lines/);
  // Flutter projects get the role names without the CSS prefix.
  assert.match(designBlock({ version: '2.0.0', stack: 'flutter' }), /\| `bg-surface` \|/);
});

test('DESIGN.md: --file chooses the targets; DESIGN.md gets the design block, others the cheat sheet', () => {
  const dir = project({ 'docs/README.md': '' });
  const agents = runInit({ dir, version: '1.0.0', files: ['AGENTS.md'] });
  assert.deepEqual(agents.files, [{ file: 'AGENTS.md', action: 'created' }]);
  assert.equal(existsSync(join(dir, 'DESIGN.md')), false);
  runInit({ dir, version: '1.0.0', files: ['docs/DESIGN.md'] });
  assert.match(read(dir, 'docs/DESIGN.md'), /^# Design: Commmerce UI/m);
  assert.doesNotMatch(read(dir, 'docs/DESIGN.md'), /## Commmerce UI\n/);
});

test('DESIGN.md: a missing role token is an error, not a silent gap; history is dropped from usage notes', () => {
  const tokens = designTokens().tokens.filter((t) => t.name !== 'font-sans');
  assert.throws(() => designSheet({ version: '1', stack: 'html', tokens }), /no token font-sans/);
  assert.equal(usageText('Cards, header bar (Figma: Header Bg). Dark: Figma panel-header #1B1B1B.'), 'Cards, header bar.');
  assert.equal(usageText('Outline of fields (3.4:1 on white). gray-600 from the Figma black scale. Since 1.5 the second level.'), 'Outline of fields (3.4:1 on white).');
  assert.equal(usageText('A | B'), 'A \\| B');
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
  // DESIGN.md as a link out of the project is refused too, and nothing is written anywhere.
  const dir2 = project();
  symlinkSync(join(outside, 'secret.md'), join(dir2, 'DESIGN.md'));
  refuses(() => runInit({ dir: dir2, version: '1' }), 'ERR_SYMLINK');
  assert.equal(read(outside, 'secret.md'), 'outside\n');
  assert.equal(existsSync(join(dir2, 'AGENTS.md')), false);
  refuses(() => runInit({ dir, version: '1', files: ['folder.md'] }), 'ERR_NOT_A_FILE');
  refuses(() => runInit({ dir, version: '1', files: ['big.md'] }), 'ERR_TOO_LARGE');
});

test('refuses a missing folder, a file where a folder should be, and a linked folder in the path', () => {
  const outside = project();
  const dir = project({ 'notes.md': 'x\n' });
  refuses(() => runInit({ dir, version: '1', files: ['docs/DESIGN.md'] }), 'ERR_NO_FOLDER');
  refuses(() => runInit({ dir, version: '1', files: ['a/b/AGENTS.md'] }), 'ERR_NO_FOLDER');
  refuses(() => runInit({ dir, version: '1', files: ['notes.md/AGENTS.md'] }), 'ERR_NO_FOLDER');
  // A linked folder could lead out of the project: refused, and nothing is written on the other side.
  symlinkSync(outside, join(dir, 'linked'));
  refuses(() => runInit({ dir, version: '1', files: ['linked/AGENTS.md'] }), 'ERR_SYMLINK');
  refuses(() => runInit({ dir, version: '1', files: ['AGENTS.md', 'linked/DESIGN.md'] }), 'ERR_SYMLINK');
  assert.equal(existsSync(join(outside, 'AGENTS.md')), false);
  assert.equal(existsSync(join(outside, 'DESIGN.md')), false);
  assert.equal(existsSync(join(dir, 'AGENTS.md')), false, 'one refusal leaves every file untouched');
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
  assert.match(said, /^Created AGENTS\.md \(Commmerce UI \S+, html\)\nCreated DESIGN\.md /);
  const json = JSON.parse(execFileSync(process.execPath, [bin, 'init', '--json', '--file', 'CLAUDE.md'], { cwd: dir }).toString());
  assert.deepEqual(json.files, [{ file: 'CLAUDE.md', action: 'created' }]);
  const bad = spawnSync(process.execPath, [bin, 'init', '--file', '../x.md'], { cwd: dir });
  assert.equal(bad.status, 2);
  assert.match(bad.stderr.toString(), /^init: \.\.\/x\.md: init only writes inside the project folder/);
});
