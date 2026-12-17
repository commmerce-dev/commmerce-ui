// Review B4 (finance batch B): the hosted loader names on-demand component files without a per-file hash, so they sit in
// a folder named for the build. A loader from an older build (cached, or the unversioned /vendor/ copy) must never
// load a newer build's component file, which would pull a second copy of Lit and the localisation registry.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { buildId } from '../build-loader.mjs';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const f = (path, text) => ({ path, contents: new TextEncoder().encode(text) });

test('the build folder name changes when any file the loader can load changes, and only then', () => {
  const files = [f('commmerce-ui.js', 'loader'), f('chunks/X/calendar.js', 'a'), f('chunks/chunk-ABC.js', 'lit')];
  const id = buildId(files, 'commmerce-ui.js');
  assert.match(id, /^[0-9a-f]{10}$/);
  assert.equal(buildId([...files].reverse(), 'commmerce-ui.js'), id, 'order of the outputs does not matter');
  assert.equal(buildId([f('commmerce-ui.js', 'other loader'), files[1], files[2]], 'commmerce-ui.js'), id, 'the loader itself is not hashed');
  assert.notEqual(buildId([files[0], f('chunks/X/calendar.js', 'b'), files[2]], 'commmerce-ui.js'), id, 'a component file changed');
  assert.notEqual(buildId([files[0], files[1], f('chunks/chunk-ABC.js', 'lit 2')], 'commmerce-ui.js'), id, 'a shared chunk changed');
  assert.notEqual(buildId([...files, f('chunks/X/ledger.js', 'c')], 'commmerce-ui.js'), id, 'a component file added');
});

const loader = join(repo, 'packages/ui/dist/commmerce-ui.js');
test('the built loader loads every on-demand component from one build folder that exists', { skip: !existsSync(loader) && 'run npm run build first' }, () => {
  const src = readFileSync(loader, 'utf8');
  const imports = [...src.matchAll(/import\("\.\/(chunks\/[^"]+)"\)/g)].map((m) => m[1]);
  const components = imports.filter((p) => !/\/chunk-[A-Z0-9]+\.js$|-[A-Z0-9]{8}\.js$/.test(p));
  assert.ok(components.length > 50, `found ${components.length} on-demand components`);
  const folders = new Set(components.map((p) => p.split('/').slice(0, -1).join('/')));
  assert.equal(folders.size, 1, `one build folder: ${[...folders].join(', ')}`);
  assert.match([...folders][0], /^chunks\/[0-9a-f]{10}$/);
  for (const p of components) assert.ok(existsSync(join(repo, 'packages/ui/dist', p)), p);
  assert.ok(components.some((p) => p.endsWith('/ledger.js')));
});
