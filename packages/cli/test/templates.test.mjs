// Page templates: `commmerce add`, the MCP tool get_template, and the templates themselves (only real components and
// attributes, no inline styles or colours, React imports that exist).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, existsSync, symlinkSync, mkdirSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { runAdd, renderTemplate, listTemplates, templatesBundle, TEMPLATE_STACKS } from '../lib/templates.mjs';
import { components } from '../lib/components.mjs';
import { localTools } from '../lib/tools.mjs';
import { createClient } from '../lib/api.mjs';
import { CliError } from '../lib/errors.mjs';

const ROOT = join(import.meta.dirname, '..', '..', '..');
const bin = join(import.meta.dirname, '..', 'bin', 'commmerce.mjs');
const project = (files = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'cm-add-'));
  for (const [f, text] of Object.entries(files)) { mkdirSync(join(dir, f, '..'), { recursive: true }); writeFileSync(join(dir, f), text); }
  return dir;
};
const refuses = (fn, code) => assert.throws(fn, (e) => e instanceof CliError && e.code === code, code);
const run = (args, cwd) => spawnSync(process.execPath, [bin, ...args], { cwd, encoding: 'utf8' });
const all = templatesBundle().templates;

test('the bundle has every template, each with code for HTML and React and layout rules', () => {
  assert.deepEqual(all.map((t) => t.slug), ['list', 'detail', 'form', 'settings', 'dashboard', 'wizard', 'shell']);
  for (const t of all) {
    assert.ok(t.html.trim().startsWith(t.slug === 'shell' ? '<cm-app-frame' : '<cm-page'), `${t.slug} starts at the page`);
    assert.match(t.react, new RegExp(`export function ${t.component}\\b`), `${t.slug} exports ${t.component}`);
    assert.ok(t.anatomy.length >= 3, `${t.slug} has layout rules`);
  }
  assert.deepEqual(listTemplates().map((t) => t.slug), all.map((t) => t.slug));
  assert.ok(listTemplates().every((t) => t.docs.startsWith('https://commmerce.com/commmerceui/#templates--')));
});

// Attributes any element may carry.
const GLOBAL = /^(slot|id|hidden|role|lang|dir|title|tabindex|style|aria-[a-z-]+|data-[a-z-]+)$/; // style: checked below
test('templates use only Ready components and their documented attributes, and no inline styles or colours', () => {
  const api = new Map();
  for (const c of components()) for (const x of [c, ...(c.parts ?? [])]) if (x.tag) api.set(x.tag, new Set((x.properties ?? []).map((p) => p.attribute)));
  for (const t of all) {
    for (const m of t.html.matchAll(/<(cm-[a-z-]+)\b([^>]*)>/g)) {
      const [, tag, attrs] = m;
      assert.ok(api.has(tag), `${t.slug}: <${tag}> is not a Ready component`);
      for (const a of attrs.matchAll(/([a-z][a-z0-9-]*)(?:=(?:"[^"]*"|'[^']*'))?/g)) {
        assert.ok(GLOBAL.test(a[1]) || api.get(tag).has(a[1]), `${t.slug}: <${tag}> has no attribute "${a[1]}"`);
      }
    }
    for (const code of [t.html, t.react]) {
      for (const m of code.matchAll(/\sstyle=(?:"([^"]*)"|\{\{([^}]*)\}\})/g)) {
        const decls = (m[1] ?? m[2]).split(/[;,]/).map((d) => d.trim()).filter(Boolean);
        assert.ok(decls.every((d) => /^['"]?--cm-[a-z0-9-]+['"]?\s*:/.test(d)), `${t.slug}: inline styles only set --cm-* custom properties: ${m[0]}`);
      }
      assert.doesNotMatch(code, /(color|background|fill|stroke)\s*[:=]\s*['"]?#[0-9a-f]{3,8}\b/i, `${t.slug}: no hex colours`);
      assert.doesNotMatch(code, /\b(SUBMIT|SAVE|CANCEL)\b/, `${t.slug}: sentence case`);
    }
  }
});

test('React templates import only components @commmerce/ui-react exports', () => {
  const src = readFileSync(join(ROOT, 'packages', 'ui-react', 'src', 'index.ts'), 'utf8');
  const exported = new Set([...src.matchAll(/export const (\w+)\s*=/g)].map((m) => m[1]));
  for (const t of all) {
    const m = /import \{([^}]+)\} from '@commmerce\/ui-react'/.exec(t.react);
    assert.ok(m, `${t.slug} imports from @commmerce/ui-react`);
    for (const name of m[1].split(',').map((s) => s.trim().split(/\s+as\s+/)[0]).filter(Boolean)) {
      assert.ok(exported.has(name), `${t.slug}: @commmerce/ui-react has no ${name}`);
      assert.match(t.react.slice(m.index + m[0].length), new RegExp(`<${m[1].includes(`${name} as `) ? m[1].split(`${name} as `)[1].split(/[,\s]/)[0] : name}\\b`), `${t.slug}: ${name} imported but not used`);
    }
  }
});

test('add writes an HTML page that pins this version of the hosted build, and lists the layout rules', () => {
  const dir = project();
  const r = runAdd({ slug: 'list', dir, version: '9.9.9' });
  assert.equal(r.action, 'created'); assert.equal(r.file, 'orders.html'); assert.equal(r.stack, 'html');
  const page = readFileSync(join(dir, 'orders.html'), 'utf8');
  assert.match(page, /^<!doctype html>/);
  assert.match(page, /https:\/\/cdn\.commmerce\.com\/commmerceui\/v\/9\.9\.9\/commmerce-ui\.js/);
  assert.match(page, /<cm-page>/); assert.match(page, /<script type="module">/);
  assert.match(page, /#templates--list/);
});

test('add detects React and Next.js, and writes a component', () => {
  const react = project({ 'package.json': JSON.stringify({ dependencies: { react: '19.0.0' } }) });
  const r = runAdd({ slug: 'detail', dir: react, version: '1.0.0' });
  assert.equal(r.file, 'OrderPage.jsx');
  assert.match(readFileSync(join(react, 'OrderPage.jsx'), 'utf8'), /from '@commmerce\/ui-react'/);
  const next = project({ 'package.json': JSON.stringify({ dependencies: { next: '15.0.0', react: '19.0.0' } }) });
  runAdd({ slug: 'form', dir: next, version: '1.0.0' });
  assert.ok(readFileSync(join(next, 'AddProductPage.jsx'), 'utf8').startsWith("'use client';"));
  for (const stack of ['vue', 'angular', 'svelte']) assert.match(renderTemplate('settings', { stack, version: '1.0.0' }).code, /<cm-page width="form">/);
});

test('add refuses to overwrite, to write outside the project or through a link, unknown names, stacks and file types', () => {
  const dir = project({ 'orders.html': 'mine' });
  refuses(() => runAdd({ slug: 'list', dir, version: '1' }), 'ERR_EXISTS');
  assert.equal(readFileSync(join(dir, 'orders.html'), 'utf8'), 'mine');
  assert.equal(runAdd({ slug: 'list', dir, version: '1', force: true }).action, 'replaced');
  refuses(() => runAdd({ slug: 'list', dir, version: '1', out: '../x.html' }), 'ERR_OUTSIDE_PROJECT');
  refuses(() => runAdd({ slug: 'list', dir, version: '1', out: 'missing/x.html' }), 'ERR_NO_FOLDER');
  refuses(() => runAdd({ slug: 'list', dir, version: '1', out: 'x.sh' }), 'ERR_USAGE');
  refuses(() => runAdd({ slug: 'nope', dir, version: '1' }), 'ERR_UNKNOWN_TEMPLATE');
  refuses(() => runAdd({ slug: '../list', dir, version: '1' }), 'ERR_UNKNOWN_TEMPLATE');
  refuses(() => runAdd({ slug: 'list', dir, version: '1', stack: 'flutter' }), 'ERR_UNKNOWN_STACK');
  refuses(() => runAdd({ slug: 'list', dir, version: '1', stack: 'cobol' }), 'ERR_UNKNOWN_STACK');
  const outside = project();
  symlinkSync(outside, join(dir, 'linked'));
  refuses(() => runAdd({ slug: 'list', dir, version: '1', out: 'linked/x.html' }), 'ERR_SYMLINK');
  assert.equal(existsSync(join(outside, 'x.html')), false);
});

test('add --dry-run writes nothing; the command lists templates and reports refusals with exit code 2', () => {
  const dir = project();
  const dry = run(['add', 'wizard', '--dry-run'], dir);
  assert.equal(dry.status, 0); assert.match(dry.stdout, /cm-stepper/); assert.equal(existsSync(join(dir, 'import.html')), false);
  const list = run(['add'], dir);
  assert.equal(list.status, 0); assert.match(list.stdout, /list\s+List page/); assert.match(list.stdout, /shell .*Commmerce products only/);
  const made = run(['add', 'settings', '--envelope'], dir);
  assert.equal(made.status, 0); assert.equal(JSON.parse(made.stdout).data.file, 'settings.html');
  const again = run(['add', 'settings', '--envelope'], dir);
  assert.equal(again.status, 2); assert.equal(JSON.parse(again.stdout).error.code, 'ERR_EXISTS');
  assert.equal(run(['add', 'a', 'b'], dir).status, 2);
});

test('get_template returns the same code as add, and lists templates without a name', async () => {
  const tool = localTools(createClient()).find((t) => t.name === 'get_template');
  assert.ok(tool);
  assert.deepEqual(tool.inputSchema.properties.stack.enum, TEMPLATE_STACKS);
  const listed = await tool.handler({});
  assert.equal(listed.templates.length, all.length);
  const r = await tool.handler({ name: 'dashboard', stack: 'react' });
  assert.equal(r.file, 'HomePage.jsx'); assert.match(r.code, /SetupGuide/);
  await assert.rejects(tool.handler({ name: 'x' }), (e) => e.code === 'ERR_UNKNOWN_TEMPLATE');
});
