// P12: the v1.29.0 note left out behaviour changes and said the pickers follow a disabled fieldset "both ways" while
// they still looked enabled. The note and the component pages now cover every change apps must check.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const docs = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'docs');
const releases = readFileSync(join(docs, 'releases.js'), 'utf8');
const note = releases.slice(releases.indexOf('<h2 id="v1-29-0">'), releases.indexOf('<h2 id="v1-28-0">'));
const changes = note.slice(note.indexOf('Behaviour changes to check'));
const content = readFileSync(join(docs, 'content.js'), 'utf8');

test('the behaviour changes list names every change an app must check', () => {
  for (const re of [/submits twice/, /refused file no longer makes/, /call order/, /Status tabs<\/a> <code>value<\/code> reads the first tab/,
    /<code>cm-move<\/code>.*after midnight/, /<code>sms:<\/code>/, /<code>--body @x<\/code> reads only an existing file/, /fractional <code>exp<\/code>/,
    /<code>CmColors<\/code> has two more required constructor parameters/, /TypeScript 5\.0 or later/, /<code>:disabled<\/code>/,
    /not restored/, /browser language/]) assert.match(changes, re);
});

test('the fieldset claim is true now: fields look disabled too, pickers and segmented control included', () => {
  assert.match(note, /is now disabled, and looks disabled, while the fieldset is/);
  assert.match(note, /segmented control/);
});

test('the component pages document the changes', () => {
  const entry = (slug) => content.slice(content.indexOf(`slug: '${slug}',`), content.indexOf("\n    slug: '", content.indexOf(`slug: '${slug}',`) + 10));
  assert.match(entry('text-field'), /form submits twice/);
  assert.match(entry('text-field'), /come back empty/);
  assert.match(entry('file-upload'), /doesn\\?'t make the field invalid/);
  assert.match(entry('toast'), /call order/);
  assert.match(entry('status-tabs'), /reads the first enabled tab/);
  assert.match(entry('calendar'), /`to\.end` can be on the next day/);
  assert.match(entry('data-table'), /never by the visitor\\?'s browser language/);
  assert.match(entry('slider'), /shows as \\"1,234\\" in German|shows as "1,234" in German/);
  assert.match(entry('tooltip'), /Enter or Space/);
  assert.match(entry('toggle'), /on or off as it was/);
});
