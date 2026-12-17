// Review C3: cm-report-table's group toggles fire `cm-toggle`, the same bubbling event cm-accordion, cm-action-menu,
// cm-nested-list and cm-setup-guide fire. The name is kept (owner decision), so the component and its docs page must
// tell listeners on an ancestor to check `event.target`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');

test('the @fires cm-toggle line on cm-report-table says to check event.target', () => {
  const src = readFileSync(join(repo, 'packages/ui/src/components/report-table.ts'), 'utf8');
  const line = src.split('\n').find((l) => l.includes('@fires cm-toggle'));
  assert.ok(line, 'no @fires cm-toggle');
  assert.match(line, /event\.target/);
});

test('the report table docs page says to check event.target', () => {
  const content = readFileSync(join(repo, 'docs/content.js'), 'utf8');
  const start = content.indexOf("slug: 'report-table'");
  assert.ok(start > 0);
  const entry = content.slice(start, content.indexOf('slug: ', start + 10));
  assert.match(entry, /`cm-toggle`[^']*`event\.target`/);
});
