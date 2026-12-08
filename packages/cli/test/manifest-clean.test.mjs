// P33: get_component listed `{"attribute":"aria-label"}` with no description, the internal cm-toast-closed event,
// formStateRestoreCallback as a public method, and the token docs said "(review R48)". Run after `npm run build`.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'dist');
const { components } = JSON.parse(readFileSync(join(dist, 'components.json'), 'utf8'));

test('every listed attribute, event and method has a description; no browser callbacks or internal events', () => {
  for (const c of components) {
    for (const p of c.properties ?? []) assert.ok(p.description, `${c.tag} attribute ${p.attribute}`);
    for (const e of c.events ?? []) assert.ok(e.description, `${c.tag} event ${e.name}`);
    for (const m of c.methods ?? []) assert.doesNotMatch(m.name, /Callback$/, `${c.tag} ${m.name}`);
  }
  const toast = components.find((c) => c.tag === 'cm-toast');
  assert.ok(!(toast.events ?? []).some((e) => e.name === 'cm-toast-closed'));
  const field = components.find((c) => c.tag === 'cm-text-field');
  assert.match(field.properties.find((p) => p.attribute === 'aria-label').description, /Accessible name/);
  // The plain `change` after cm-change is described in cm-change's own entry (a separate @fires would give the React
  // wrapper two events for one onChange).
  const sig = components.find((c) => c.tag === 'cm-signature-field');
  assert.match(sig.events.find((e) => e.name === 'cm-change').description, /plain `change` event/);
});

test('no review ids in public text (components, tokens, guides, templates)', () => {
  for (const f of ['components.json', 'design.json', 'pages.json', 'templates.json']) {
    assert.doesNotMatch(readFileSync(join(dist, f), 'utf8'), /\breview [RP]\d+\b/, f);
  }
});

// P34: cm-account-menu listed its `align` default as `start` (the action menu's); it is `end`. The action-menu
// properties it ignores (it draws its own trigger and header) stay out of its entry on purpose.
test('cm-account-menu: align defaults to end; ignored inherited properties are not listed', () => {
  const menu = components.find((c) => c.tag === 'cm-account-menu');
  const align = menu.properties.find((p) => p.attribute === 'align');
  assert.equal(align.default, "'end'");
  assert.match(align.description, /`end` \(default here/);
  for (const a of ['trigger-label', 'icon-only', 'icon', 'heading', 'subheading']) assert.ok(!menu.properties.some((p) => p.attribute === a), a);
  // The action menu itself still documents them, with its own default.
  const action = components.find((c) => c.tag === 'cm-action-menu');
  assert.equal(action.properties.find((p) => p.attribute === 'align').default, "'start'");
});
