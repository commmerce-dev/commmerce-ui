// P35: the docs said bar-list follows "only http(s), relative and #" links (mailto and tel pass too), no other
// component mentioned refused links, and the App Bridge page left out onError and the TypeError for an unset issuer.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const docs = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs');
const content = readFileSync(join(docs, 'content.js'), 'utf8');
const app = readFileSync(join(docs, 'app.js'), 'utf8');
const entry = (slug) => content.slice(content.indexOf(`slug: '${slug}'`), content.indexOf('slug: ', content.indexOf(`slug: '${slug}'`) + 10));

test('bar list and button state the link rule as the code has it', () => {
  assert.doesNotMatch(content, /Only http\(s\), relative and `#` links/);
  assert.match(entry('bar-list'), /`mailto:` and `tel:` links are followed/);
  assert.match(entry('button'), /Any other scheme \(`javascript:`, `data:`, `blob:`\) is refused/);
  assert.match(app, /Links from data are checked/);
});

test('the App Bridge page documents onError, onReject and the TypeError for an unset issuer', () => {
  assert.match(app, /createHost\(\{ iframe, appOrigin, handlers, onError, onReject \}\)/);
  assert.match(app, /passed to <code>onError\(error, type\)<\/code>/);
  assert.match(app, /present but empty or unset/);
});
