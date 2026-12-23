import { test } from 'node:test';
import assert from 'node:assert/strict';
import { stripCssComments } from '../strip-css-comments.mjs';

test('removes comments and indentation inside css templates only', () => {
  const src = "/** JSDoc stays: `image/*` */\nconst s = css`\n      /* gone */\n      .a { color: red; } /* also gone */\n      .b { margin: 0; }\n    `;\nconst t = `/* not css: stays */`;\n";
  const out = stripCssComments(src);
  assert.ok(out.includes('/** JSDoc stays: `image/*` */'));
  assert.ok(out.includes('`/* not css: stays */`'));
  assert.ok(!out.includes('gone'));
  assert.ok(out.includes('.a { color: red; }\n.b { margin: 0; }'));
});

test('keeps ${} expressions, escaped backticks and nested templates', () => {
  const src = "const s = css`\n  /* a \\`tick\\` in a comment */\n  .a { width: ${unsafeCSS(`${x}px`)}; } /* x */\n  .b::after { content: '\\\\2014'; }\n`;\nconst after = 1; /* js comment stays */";
  const out = stripCssComments(src);
  assert.ok(out.includes('${unsafeCSS(`${x}px`)}'));
  assert.ok(out.includes("content: '\\\\2014'"));
  assert.ok(!out.includes('tick'));
  assert.ok(out.endsWith('const after = 1; /* js comment stays */'));
});

test('a file with no css template is returned unchanged', () => {
  const src = 'export const a = 1; /* note */\n';
  assert.equal(stripCssComments(src), src);
});
