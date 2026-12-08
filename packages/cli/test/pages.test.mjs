// Guide pages as text (docs <page>, get_docs, llms-full.txt), `search`, and the CLI and MCP tools staying in step.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { spawnSync } from 'node:child_process';
import { htmlToText, tokensText } from '../scripts/docs-pages.mjs';
import { docsTopic, BRIEF_CHARS } from '../lib/docs.mjs';
import { pages, findPage, pageTopic, SECTIONS } from '../lib/pages.mjs';
import { components } from '../lib/components.mjs';
import { find } from '../lib/components-index.mjs';
import { localTools, ANON_TOOLS } from '../lib/tools.mjs';
import { createClient } from '../lib/api.mjs';
import { mcpPointers } from '../lib/docs-text.mjs';
import { COMMANDS, manifest } from '../lib/cli.mjs';

const bin = join(import.meta.dirname, '..', 'bin', 'commmerce.mjs');
const run = (args) => { const r = spawnSync(process.execPath, [bin, ...args], { encoding: 'utf8' }); return { code: r.status, out: r.stdout, err: r.stderr }; };
const repo = join(import.meta.dirname, '..', '..', '..');

// ---------- HTML to text ----------
test('htmlToText keeps code (unescaped), headings, lists and links, and drops controls and hidden tabs', () => {
  const html = `<h1>Confirm delete</h1><div class="code"><div class="code-bar"><div class="tabs"><button>HTML</button><button>React</button></div><button class="copy">Copy</button></div>
    <pre data-i="0"><code><span class="tk-tag">&lt;cm-modal</span><span class="tk-attr"> heading</span>=<span class="tk-str">"Delete?"</span>&gt;&lt;/cm-modal&gt;</code></pre>
    <pre hidden data-i="1"><code>import { Modal } from '@commmerce/ui-react';</code></pre></div>
    <h2 id="x">Layout<a class="anchor" href="#/x">#</a></h2><ul><li>Use <code>&lt;cm-button&gt;</code>, see <a href="#/components/button">Button</a>.</li></ul>
    <p><strong>bg-page</strong>#f6f6f6</p><script>alert(1)</script><cm-option-group><cm-option>One</cm-option></cm-option-group>`;
  const t = htmlToText(html);
  assert.match(t, /^# Confirm delete/);
  assert.match(t, /```\n<cm-modal heading="Delete\?"><\/cm-modal>\n```/);
  assert.match(t, /## Layout\n/);
  assert.match(t, /- Use `<cm-button>`, see Button \(docs \/components\/button\)\./);
  assert.match(t, /\*\*bg-page\*\* #f6f6f6/);
  for (const gone of ['Copy', 'React', '@commmerce/ui-react', 'alert', 'One', '#\n']) assert.ok(!t.includes(gone), `kept "${gone}"`);
});

test('tokensText lists every token with both themes', () => {
  const t = tokensText({ tokens: [{ name: 'bg-page', family: 'color', cssVar: '--cm-bg-page', value: { light: '#fff', dark: '#000' }, usage: 'Page.' }, { name: 'space-4', family: 'spacing', cssVar: '--cm-space-4', value: '4px' }] });
  assert.match(t, /- --cm-bg-page: #fff \(dark #000\)\. Page\./);
  assert.match(t, /### spacing\n- --cm-space-4: 4px/);
});

// ---------- the bundled pages ----------
test('every guide page of the docs site is bundled, with real text', () => {
  const app = readFileSync(join(repo, 'docs', 'app.js'), 'utf8');
  const site = readFileSync(join(repo, 'docs', 'site.js'), 'utf8');
  const paths = new Set(pages().map((p) => p.path));
  for (const m of app.matchAll(/\{ path: '(\/(?:start|apps|foundations|releases|support|contributing)[^']*)'/g)) assert.ok(paths.has(m[1]), `${m[1]} not bundled`);
  for (const m of site.matchAll(/^ {4}slug: '([a-z-]+)', name:/gm)) assert.ok(paths.has(`/patterns/${m[1]}`), `pattern ${m[1]} not bundled`);
  for (const p of pages()) {
    assert.ok(p.text.length > 200, `${p.path} is nearly empty`);
    assert.ok(!/<\/?(div|span|button|cm-[a-z-]+)[\s>]/.test(p.text.replace(/```[\s\S]*?```/g, '').replace(/`[^`\n]*`/g, '')), `${p.path} has HTML outside code`);
  }
  const tokens = JSON.parse(readFileSync(join(repo, 'packages', 'tokens', 'dist', 'tokens.json'), 'utf8')).tokens;
  const tokPage = findPage('tokens')?.text ?? '';
  for (const t of tokens.filter((x) => x.cssVar)) assert.ok(tokPage.includes(t.cssVar), `${t.cssVar} missing from the tokens page`);
});

test('every page has a short topic that finds it, and no page topic is taken by a component', () => {
  for (const p of pages()) {
    const t = pageTopic(p);
    assert.equal(findPage(t), p, `${t} doesn't find ${p.path}`);
    assert.equal(find(components(), t), undefined, `${t} is also a component`);
  }
});

// ---------- docs <page> ----------
test('docs finds a page by slug, path, docs address or title; brief cuts long pages, full does not', () => {
  for (const t of ['confirm-delete', '/patterns/confirm-delete', 'patterns/confirm-delete', '#patterns--confirm-delete', 'Confirm before deleting']) {
    const r = docsTopic(t);
    assert.equal(r.kind, 'page', t);
    assert.equal(r.data.path, '/patterns/confirm-delete', t);
  }
  const long = pages().find((p) => p.text.length > BRIEF_CHARS * 2);
  assert.ok(long);
  const brief = docsTopic(long.path).text, full = docsTopic(long.path, { detail: 'full' }).text;
  assert.ok(brief.length < BRIEF_CHARS + 600, `brief is ${brief.length}`);
  assert.match(brief, /\[Cut at \d+ of \d+ lines\. The whole page: commmerce docs .+ --detail full\]/);
  assert.equal((brief.match(/```/g) ?? []).length % 2, 0, 'brief cut inside a code block');
  assert.ok(full.includes(long.text));
});

test('docs lists pages and sections; an unknown topic suggests pages too', () => {
  const all = docsTopic('pages');
  assert.equal(all.data.length, pages().length);
  for (const s of Object.keys(SECTIONS)) {
    const r = docsTopic(s);
    assert.equal(r.kind, 'section', s);
    assert.ok(r.data.length > 0 && r.data.every((/** @type {any} */ p) => docsTopic(p.topic).data.path === p.path), s);
  }
  assert.throws(() => docsTopic('typograhy'), (e) => e.code === 'ERR_UNKNOWN_TOPIC' && /Closest: typography/.test(e.message));
  const r = run(['docs', 'patterns', '--envelope']);
  assert.equal(r.code, 0);
  const env = JSON.parse(r.out);
  assert.equal(env.type, 'docs');
  assert.ok(env.data.data.some((/** @type {any} */ p) => p.topic === 'record-page'));
});

// ---------- search ----------
test('search finds components, and refuses a bad limit or an overlong query', () => {
  const ok = run(['search', 'date', 'picker', '--envelope']);
  assert.equal(ok.code, 0);
  assert.ok(JSON.parse(ok.out).data.components.some((/** @type {any} */ c) => c.tag === 'cm-date-picker'));
  for (const args of [['search'], ['search', 'x', '--limit', '0'], ['search', 'x', '--limit', '31'], ['search', 'x', '--limit', 'ten'], ['search', 'x'.repeat(201)]]) {
    const r = run([...args, '--envelope']);
    assert.equal(r.code, 2, args.join(' '));
    assert.equal(JSON.parse(r.out).error.code, 'ERR_USAGE', args.join(' '));
  }
});

// ---------- MCP and CLI in step ----------
const tools = localTools(createClient());

test('every MCP tool has a CLI command and every command names real tools', () => {
  const names = new Set(tools.map((t) => t.name));
  const covered = new Set(COMMANDS.flatMap((c) => c.mcp));
  for (const n of names) assert.ok(covered.has(n), `MCP tool ${n} has no CLI command (add it to a command's mcp list)`);
  for (const c of COMMANDS) {
    assert.ok(Array.isArray(c.mcp), `${c.name} has no mcp list`);
    for (const n of c.mcp) assert.ok(names.has(n), `${c.name} names unknown tool ${n}`);
  }
  // Read-only lookups work without a key in both: local commands and keyless tools.
  for (const c of COMMANDS.filter((x) => x.local)) for (const n of c.mcp) assert.ok(ANON_TOOLS.includes(n), `${n} (from local ${c.name}) needs a key`);
  const m = manifest();
  assert.deepEqual(m.commands.map((/** @type {any} */ c) => c.mcp_tools), COMMANDS.map((c) => c.mcp));
  assert.deepEqual(m.mcp_tools.map((/** @type {any} */ t) => t.name), tools.map((t) => t.name));
});

// The same text, except that its pointers name get_docs instead of the terminal command (review P37).
test('get_docs returns the same text as the docs command (pointers for MCP), and the same error', async () => {
  const getDocs = tools.find((t) => t.name === 'get_docs');
  assert.ok(getDocs);
  for (const [topic, detail] of [['confirm-delete', undefined], ['scale', 'full'], ['cm-button', 'brief'], ['patterns', undefined], ['rules', undefined]]) {
    const viaMcp = await getDocs.handler({ topic, detail });
    const viaCli = run(['docs', topic, ...(detail ? ['--detail', detail] : []), '--envelope']);
    assert.equal(viaCli.code, 0, topic);
    assert.equal(viaMcp.text, mcpPointers(JSON.parse(viaCli.out).data.text), topic);
  }
  await assert.rejects(getDocs.handler({ topic: 'nope-nothing' }), (/** @type {any} */ e) => e.code === 'ERR_UNKNOWN_TOPIC');
  await assert.rejects(getDocs.handler({ topic: 'scale', detail: 'everything' }), (/** @type {any} */ e) => e.code === 'ERR_USAGE');
  await assert.rejects(getDocs.handler({ topic: 'x'.repeat(201) }), (/** @type {any} */ e) => e.code === 'ERR_USAGE');
});
