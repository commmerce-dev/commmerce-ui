// Review R50: hand-written token values in the docs match the tokens, and the playground pins no old version.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const src = JSON.parse(readFileSync(join(repo, 'packages/tokens/src/tokens.source.json'), 'utf8'));
const values = (name) => {
  const tok = src.color.tokens.find((t) => t.name === name);
  const own = tok ? (typeof tok.value === 'string' ? [tok.value] : Object.values(tok.value)) : [];
  const looks = (src.looks ?? []).flatMap((l) => Object.values(l.values).map((v) => v[name]).filter(Boolean));
  return [...own, ...looks].map((v) => String(v).toLowerCase());
};

test('every "`token` (#hex)" in the docs is a value of that token', () => {
  for (const file of ['docs/content.js', 'docs/app.js']) {
    const text = readFileSync(join(repo, file), 'utf8');
    for (const m of text.matchAll(/`([a-z][a-z0-9-]+)` \((#[0-9a-f]{6})/gi)) {
      if (!src.color.tokens.some((t) => t.name === m[1])) continue;
      assert.ok(values(m[1]).includes(m[2].toLowerCase()), `${file}: ${m[1]} is not ${m[2]} (values: ${values(m[1]).join(', ')})`);
    }
  }
});

test('the playground pins no package version', () => {
  const html = readFileSync(join(repo, 'playground/index.html'), 'utf8');
  assert.doesNotMatch(html, /@commmerce\/[a-z-]+@\d+\.\d+\.\d+/);
});
