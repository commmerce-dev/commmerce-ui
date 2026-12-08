// Review R33/R34: the README stays true to the code: every element, every package, the shared version, links that
// exist, no deprecated tokens, and the contrast claim limited to what the gate checks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const readme = readFileSync(join(repo, 'README.md'), 'utf8');

test('the component table names every element the library defines, and nothing else', () => {
  const dir = join(repo, 'packages/ui/src/components');
  const defined = new Set(readdirSync(dir).flatMap((f) => [...readFileSync(join(dir, f), 'utf8').matchAll(/define\('(cm-[a-z-]+)'/g)].map((m) => m[1])));
  const section = readme.slice(readme.indexOf('## Components'), readme.indexOf('## Develop'));
  const listed = new Set([...section.matchAll(/`(cm-[a-z-]+)`/g)].map((m) => m[1]));
  assert.deepEqual([...defined].filter((t) => !listed.has(t)), [], 'missing from the README');
  assert.deepEqual([...listed].filter((t) => !defined.has(t)), [], 'in the README but not defined');
  assert.match(section, new RegExp(`All ${defined.size} elements`));
});

test('the package table lists every published package', () => {
  const pkgs = JSON.parse(readFileSync(join(repo, 'package.json'), 'utf8')).workspaces
    .map((w) => JSON.parse(readFileSync(join(repo, w, 'package.json'), 'utf8')))
    .filter((p) => !p.private).map((p) => p.name);
  for (const name of pkgs) assert.match(readme, new RegExp(`\\| \`${name.replace('/', '\\/')}\` \\|`), name);
});

test('the stated version is the shared version', () => {
  const version = JSON.parse(readFileSync(join(repo, 'packages/ui/package.json'), 'utf8')).version;
  assert.match(readme, new RegExp(`current version is \\*\\*${version.replace(/\./g, '\\.')}\\*\\*`));
});

test('relative links point at files that exist', () => {
  for (const m of readme.matchAll(/\]\(([^)#:]+)(?:#[^)]*)?\)/g)) assert.ok(existsSync(join(repo, m[1])), m[1]);
});

test('no deprecated token in the examples', () => {
  const src = JSON.parse(readFileSync(join(repo, 'packages/tokens/src/tokens.source.json'), 'utf8'));
  for (const t of src.color.tokens.filter((x) => x.deprecated)) assert.ok(!readme.includes(`--cm-${t.name})`), t.name);
});

test('the contrast claim names the hand-kept list it rests on', () => {
  assert.doesNotMatch(readme, /Every colour pairing passes/);
  assert.match(readme, /listed in `packages\/tokens\/scripts\/contrast\.mjs`/);
});
