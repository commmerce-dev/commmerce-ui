// Review R34: the contrast gate's rows follow what components actually pair. These pairs are read from the component
// source, so a component that changes its colours makes this fail until contrast.mjs is updated.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const gate = readFileSync(join(repo, 'packages/tokens/scripts/contrast.mjs'), 'utf8');
const css = (name) => readFileSync(join(repo, 'packages/ui/src/components', name), 'utf8');
const rule = (text, selector, prop) => {
  const m = text.match(new RegExp(`${selector.replace(/[.[\]()]/g, '\\$&')}\\s*\\{[^}]*?\\b${prop}:\\s*var\\(--cm-([a-z-]+)(?:, var\\(--cm-([a-z-]+)\\))?\\)`));
  assert.ok(m, `${selector} { ${prop} } not found`);
  return m[2] ?? m[1]; // a look's own value first, then what every other look uses
};
const listed = (fg, bg) => [...gate.matchAll(/\['([a-z-]+)', \[([^\]]*)\]/g)].some((m) => m[1] === fg && m[2].includes(`'${bg}'`));

test('progress bar: its fill on its track is checked', () => {
  const src = css('progress-bar.ts');
  const track = rule(src, '.track', 'background');
  const fill = rule(src, '.fill', 'background');
  assert.ok(listed(fill, track), `${fill} on ${track} is not in contrast.mjs`);
  assert.ok(listed(fill, 'bg-tag'), `${fill} on bg-tag, the v2 track, is not in contrast.mjs`);
});

test('every enabled text-tertiary/on-dark use named by the review is checked (R30, R31)', () => {
  assert.ok(listed('text-tertiary', 'bg-surface'));
  assert.ok(listed('text-on-dark', 'bg-panel-header'));
});
