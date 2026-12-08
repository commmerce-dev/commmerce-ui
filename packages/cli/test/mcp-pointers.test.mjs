// P37 (the parts in this repo): get_docs told an MCP agent to run a terminal command ("commmerce docs /releases
// --detail full") instead of calling get_docs again; its description didn't say the notes are "/releases"; and the
// demo-data warning didn't say which file held the email or phone number.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, realpathSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { mcpPointers } from '../lib/docs-text.mjs';
import { localTools } from '../lib/tools.mjs';
import { prepareSubmission } from '../lib/submit.mjs';
import { PNG } from './harness.mjs';

test('mcpPointers turns terminal commands into get_docs calls', () => {
  assert.equal(mcpPointers('[Cut at 80 of 200 lines. The whole page: commmerce docs /releases --detail full]'),
    '[Cut at 80 of 200 lines. The whole page: get_docs with topic "/releases" and detail "full"]');
  assert.equal(mcpPointers('- Release notes: commmerce docs /releases'), '- Release notes: get_docs with topic "/releases"');
  assert.equal(mcpPointers('Components: commmerce docs components.'), 'Components: get_docs with topic "components".');
  assert.equal(mcpPointers('Details: commmerce docs <tag or name>.'), 'Details: get_docs with a component or page as topic.');
});

test('get_docs answers MCP clients with get_docs pointers, and its description says where the notes are', async () => {
  const tool = localTools(/** @type {any} */ ({})).find((t) => t.name === 'get_docs');
  assert.match(tool.description, /the release notes themselves are "\/releases"/);
  const list = await tool.handler({ topic: 'releases' });
  assert.doesNotMatch(list.text, /commmerce docs/);
  assert.match(list.text, /get_docs with topic "\/releases"/);
  const notes = await tool.handler({ topic: '/releases' });
  // The cut-off pointer is a get_docs call; commands quoted in the notes' own prose stay as written (P54).
  assert.doesNotMatch(notes.text, /get_docs with topic "[^"]*`/);
  if (/\[Cut at/.test(notes.text)) assert.match(notes.text, /The whole page: get_docs with topic "\/releases" and detail "full"\]/);
});

// P54: the rewrite ran over page prose too: `commmerce docs confirm-delete` in a release note became
// `get_docs with topic "confirm-delete`" (the closing backtick swallowed).
test('mcpPointers leaves commands quoted in prose alone and rewrites only its own pointer lines', () => {
  const prose = 'Run `commmerce docs confirm-delete` to read it. The CLI (commmerce docs pages) lists pages.';
  assert.equal(mcpPointers(prose), prose);
  const page = ['Intro', '- Release notes: commmerce docs /releases', 'See `commmerce docs toast` too.', 'Components: commmerce docs components.'].join('\n');
  assert.equal(mcpPointers(page), ['Intro', '- Release notes: get_docs with topic "/releases"', 'See `commmerce docs toast` too.', 'Components: get_docs with topic "components".'].join('\n'));
  assert.equal(mcpPointers('More (content, accessibility, responsive, every example): commmerce docs toast --detail full'),
    'More (content, accessibility, responsive, every example): get_docs with topic "toast" and detail "full"');
});

test('the demo-data warning names the source file that holds the email', async () => {
  const dir = realpathSync(mkdtempSync(join(tmpdir(), 'cm-where-')));
  writeFileSync(join(dir, 'shot.png'), Buffer.from(PNG, 'base64'));
  writeFileSync(join(dir, 'clean.html'), '<p>Orders</p>');
  writeFileSync(join(dir, 'customers.html'), '<p>priya.sharma@gmail.com</p>');
  const prep = await prepareSubmission({ app: 'T', images: [join(dir, 'shot.png')], sourceFiles: [join(dir, 'clean.html'), join(dir, 'customers.html')] });
  assert.deepEqual(prep.personal.where, [join(dir, 'customers.html')]);
  assert.equal(prep.personal.emails.length, 1);
  const tool = localTools(/** @type {any} */ ({ submitReview: async () => ({ id: 'x', poll_after_s: 1 }) })).find((t) => t.name === 'submit_review');
  const cwd = process.cwd();
  process.chdir(dir);
  try {
    await assert.rejects(tool.handler({ app: 'T', images: ['shot.png'], source_files: ['clean.html', 'customers.html'] }), /Found in customers\.html:/);
  } finally { process.chdir(cwd); }
});
