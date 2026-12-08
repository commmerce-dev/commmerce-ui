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

// P55: three lines were misleading or incomplete, and the second fix round's changes were missing.
test('the note says what really changed in sort, metric figures and the page header, and covers the second fix round', () => {
  assert.doesNotMatch(note, /no longer depends on the visitor's browser language/);
  assert.match(changes, /the way the rest of its column shows/);
  assert.match(changes, /figure is 24px \(it was 20px\) in tiles 201 to 640px wide/);
  assert.match(changes, /default and <code>narrow<\/code> pages move it in too/);
  assert.match(changes, /starts the day before only when an overnight event's second-day part is dragged/);
  for (const re of [/same text is typed after your code set its value/, /<code>toast\.dismiss\(\)<\/code>, not <code>removeChild<\/code>/,
    /--allow-file/, /\[::ffff:169\.254\.169\.254\]/, /other local servers/, /at most 3 seconds/, /gradient over 8,000/, /from another frame/,
    /<code>compact<\/code> attribute/, /data-align="end"/, /default text colour/, /direction marks/, /async<\/code> one that rejects/,
    /nearest control on screen/, /a second Save can't create a second product/]) assert.match(note, re);
});

// P12 (third fix round): the note must say how many rounds it covers and include P61 (reformatting input listeners
// still fire change) and P62 (a corner toast region keeps sizing to its toasts over an overlay).
test('the note covers the third fix round', () => {
  assert.match(note, /three rounds of follow-up fixes/);
  assert.doesNotMatch(note, /two rounds of follow-up fixes/);
  assert.match(note, /reformats as it is typed .* still fires <code>change<\/code> on Enter or when the field is left/);
  assert.match(changes, /text reformatted by an <code>input<\/code> listener as it is typed still fires it/);
  assert.match(note, /width \(a corner region that grows with its toasts still does\)/);
  const entry = content.slice(content.indexOf("slug: 'toast',"), content.indexOf("\n    slug: '", content.indexOf("slug: 'toast',") + 10));
  assert.match(entry, /a corner region that sizes to its toasts still does/);
});
