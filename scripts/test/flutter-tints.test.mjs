// P32: the web components fill information and success badges, calendar events, the success button hover and the
// success option hover with the solid tint tokens (R48); Flutter still painted the translucent soft colours there.
// Flutter can't run in every CI job, so this reads the widget sources.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const lib = join(dirname(fileURLToPath(import.meta.url)), '..', '..', 'flutter/commmerce_ui/lib/src');
const read = (f) => readFileSync(join(lib, f), 'utf8');

test('badge and calendar event fills use the tint tokens', () => {
  for (const f of ['display.dart', 'calendar.dart']) {
    const src = read(f);
    assert.match(src, /CmTone\.information => \((?:fill: )?c\.bgInformationTint/, f);
    assert.match(src, /CmTone\.success => \((?:fill: )?c\.bgSuccessTint/, f);
  }
  assert.doesNotMatch(read('display.dart').split('class CmBanner')[0], /bg(Information|Success)Soft/);
});

test('the success button hover and the success option hover use bgSuccessTint', () => {
  assert.match(read('button.dart'), /c\.bgSuccessTint/);
  assert.doesNotMatch(read('button.dart'), /bgSuccessSoft/);
  assert.match(read('forms_extra.dart'), /success \? c\.bgSuccessTint/);
});

test('the generated Flutter tokens have both tints', () => {
  const g = readFileSync(join(lib, 'generated/tokens.g.dart'), 'utf8');
  assert.match(g, /final Color bgInformationTint;/);
  assert.match(g, /final Color bgSuccessTint;/);
});
