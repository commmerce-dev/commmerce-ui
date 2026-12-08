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
  const sig = components.find((c) => c.tag === 'cm-signature-field');
  assert.ok((sig.events ?? []).some((e) => e.name === 'change'));
});

test('no review ids in public text (components, tokens, guides, templates)', () => {
  for (const f of ['components.json', 'design.json', 'pages.json', 'templates.json']) {
    assert.doesNotMatch(readFileSync(join(dist, f), 'utf8'), /\breview [RP]\d+\b/, f);
  }
});
