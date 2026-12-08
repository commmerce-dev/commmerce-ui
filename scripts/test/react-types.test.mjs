// @commmerce/ui-react re-exports the element package's public types (review R50): event details such as MenuItem,
// CloseReason, NavItem, FilterValues and ToastDismissReason type-check when imported from the React package alone.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtempSync, writeFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

test('event detail and option types come from @commmerce/ui-react', () => {
  // Inside the package folder, so '@commmerce/ui' resolves as it does for the wrapper's own source.
  const dir = mkdtempSync(join(repo, 'packages/ui-react/.types-check-'));
  try {
    writeFileSync(join(dir, 'use.ts'), `import type { MenuItem, CloseReason, NavItem, FilterValues, ToastDismissReason, SelectOption,
  DataTableColumn, ChartSeries, StatusTab, Breadcrumb, CmButton } from '../src/index';
export const item: MenuItem = { label: 'Edit', value: 'edit' } as MenuItem;
export const reason: CloseReason | undefined = undefined;
export type T = [NavItem, FilterValues, ToastDismissReason, SelectOption, DataTableColumn, ChartSeries, StatusTab, Breadcrumb, CmButton];
`);
    writeFileSync(join(dir, 'tsconfig.json'), JSON.stringify({ extends: '../tsconfig.json', compilerOptions: { noEmit: true, rootDir: '..' }, include: ['use.ts'] }));
    const r = spawnSync(process.execPath, [join(repo, 'node_modules/typescript/bin/tsc'), '-p', join(dir, 'tsconfig.json')], { encoding: 'utf8' });
    assert.equal(r.status, 0, r.stdout + r.stderr);
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
});

// P31: `export type *` needs TypeScript 5.0 or later; the package now says so (peer dependency, optional) and so do
// its README and the docs.
import { readFileSync } from 'node:fs';
test('the TypeScript 5.0 requirement of the React types is stated', () => {
  const dts = readFileSync(join(repo, 'packages/ui-react/src/index.ts'), 'utf8');
  if (!/export type \*/.test(dts)) return; // the requirement goes with the syntax
  const pkg = JSON.parse(readFileSync(join(repo, 'packages/ui-react/package.json'), 'utf8'));
  assert.equal(pkg.peerDependencies.typescript, '>=5.0');
  assert.equal(pkg.peerDependenciesMeta?.typescript?.optional, true);
  assert.match(readFileSync(join(repo, 'packages/ui-react/README.md'), 'utf8'), /TypeScript 5\.0 or later/);
  assert.match(readFileSync(join(repo, 'docs/app.js'), 'utf8'), /types need TypeScript 5\.0 or later/);
});
