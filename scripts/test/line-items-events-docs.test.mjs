// Finance hub feedback (1.32.5): setting cm-line-items' `lines` or `value` from code fires no `cm-change` (events follow
// user edits), so a cm-totals linked with `for` keeps the old totals. Both components and both docs pages must say so
// and show the dispatch snippet.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..', '..');
const read = (p) => readFileSync(join(repo, p), 'utf8');
const SNIPPET = /dispatchEvent\(new CustomEvent\(\\?'cm-change\\?', \{ bubbles: true, detail: \{ lines: lineItems\.lines, totals: lineItems\.totals \} \}\)\)/;
/** The class JSDoc: the last comment before `export class`. */
const classDoc = (src) => { const end = src.indexOf('export class'); return src.slice(src.lastIndexOf('/**', end), end); };
const entry = (slug) => { const c = read('docs/content.js'); const i = c.indexOf(`slug: '${slug}'`); assert.ok(i > 0); return c.slice(i, c.indexOf('slug: ', i + 10)); };

for (const [file, name] of [['line-items.ts', 'cm-line-items'], ['totals.ts', 'cm-totals']]) {
  test(`${name} JSDoc: setting lines or value from code fires no cm-change, with the dispatch snippet`, () => {
    const doc = classDoc(read(`packages/ui/src/components/${file}`));
    assert.match(doc, /`lines` or `value` from code (does not fire `cm-change`|fires nothing)/);
    assert.match(doc, SNIPPET);
    assert.match(doc, /set (this element's|its own) `lines`/);
  });
}

for (const slug of ['line-items', 'totals']) {
  test(`the ${slug} docs page says code-set lines fire no cm-change and shows the snippet`, () => {
    const e = entry(slug);
    assert.match(e, /`lines` or `value` from code (does not|fires nothing)/);
    assert.match(e, SNIPPET);
  });
}
