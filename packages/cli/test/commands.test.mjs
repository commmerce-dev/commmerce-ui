// docs, doctor, upgrade, manifest and --envelope: results, refusals and the stable error contract.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, writeFileSync, readFileSync, mkdirSync, symlinkSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { spawnSync, execFileSync } from 'node:child_process';
import { docsTopic } from '../lib/docs.mjs';
import { runDoctor, styleProblems, blendsColours, glows, nestedCards } from '../lib/doctor.mjs';
import { runUpgrade } from '../lib/upgrade.mjs';
import { ERROR_CODES, EXIT_CODES } from '../lib/errors.mjs';
import { COMMANDS, manifest, help } from '../lib/cli.mjs';
import { compareVersions, specVersion } from '../lib/project.mjs';

const bin = join(import.meta.dirname, '..', 'bin', 'commmerce.mjs');
const VERSION = JSON.parse(readFileSync(join(import.meta.dirname, '..', 'package.json'), 'utf8')).version;
const run = (args, cwd) => { const r = spawnSync(process.execPath, [bin, ...args], { cwd, encoding: 'utf8' }); return { code: r.status, out: r.stdout, err: r.stderr }; };
const project = (files = {}, { git = false } = {}) => {
  const dir = mkdtempSync(join(tmpdir(), 'cm-cmd-'));
  for (const [f, text] of Object.entries(files)) { mkdirSync(join(dir, f, '..'), { recursive: true }); writeFileSync(join(dir, f), text); }
  if (git) {
    const g = (...a) => execFileSync('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', ...a], { cwd: dir });
    g('init', '-q'); g('add', '-A'); g('commit', '-qm', 'start');
  }
  return dir;
};
const pkg = (deps) => `${JSON.stringify({ name: 'shop', dependencies: deps }, null, 2)}\n`;
// A fake installed package, so doctor sees what npm install would have put there.
const installed = (dir, name, version) => { mkdirSync(join(dir, 'node_modules', ...name.split('/')), { recursive: true }); writeFileSync(join(dir, 'node_modules', ...name.split('/'), 'package.json'), JSON.stringify({ name, version })); };

// ---------- the contract ----------
test('error codes are documented and never removed (append-only)', () => {
  // The codes published in 1.23.0. A later release may add codes, never drop or rename these.
  const published = ['ERR_USAGE', 'ERR_UNKNOWN_COMMAND', 'ERR_UNKNOWN_COMPONENT', 'ERR_UNKNOWN_TOPIC', 'ERR_NO_KEY', 'ERR_AUTH', 'ERR_NOT_FOUND',
    'ERR_INVALID', 'ERR_TOO_LARGE', 'ERR_RATE_LIMITED', 'ERR_NETWORK', 'ERR_SERVICE', 'ERR_SETUP', 'ERR_TIMEOUT', 'ERR_NO_DIR', 'ERR_NOT_A_PROJECT',
    'ERR_OUTSIDE_PROJECT', 'ERR_NOT_MARKDOWN', 'ERR_SYMLINK', 'ERR_NOT_A_FILE', 'ERR_MARKERS', 'ERR_UNKNOWN_STACK', 'ERR_DIRTY_TREE',
    'ERR_BAD_VERSION', 'ERR_INTERNAL'];
  for (const c of published) assert.ok(ERROR_CODES[c], `${c} missing`);
  assert.deepEqual(Object.keys(EXIT_CODES), ['0', '1', '2', '3']);
});

test('manifest lists every command (each one runs and is in help) and the MCP tools', () => {
  const m = manifest();
  assert.equal(m.apiVersion, 1);
  assert.equal(m.version, VERSION);
  assert.deepEqual(m.commands.map((c) => c.name), COMMANDS.map((c) => c.name));
  const h = help('commmerce');
  for (const c of COMMANDS) {
    assert.match(h, new RegExp(`\\n  ${c.name}[ <]`), `${c.name} is not in help`);
    if (c.name === 'mcp') continue; // waits on stdin
    const r = run([c.name, '--envelope'], project());
    assert.notEqual(JSON.parse(r.out).error?.code, 'ERR_UNKNOWN_COMMAND', c.name);
  }
  for (const c of m.commands) assert.ok(c.options.some((o) => o.name === '--envelope'), `${c.name} has no --envelope`);
  assert.ok(m.mcp_tools.some((t) => t.name === 'get_component' && !t.needs_key));
  assert.ok(m.mcp_tools.some((t) => t.name === 'submit_review' && t.needs_key));
  const viaCli = JSON.parse(run(['manifest']).out);
  assert.equal(viaCli.commands.length, COMMANDS.length);
});

test('--envelope: one JSON object on stdout for results and for every kind of error, same exit codes', () => {
  const ok = run(['docs', 'button', '--envelope']);
  assert.equal(ok.code, 0);
  const e = JSON.parse(ok.out);
  assert.deepEqual(Object.keys(e), ['apiVersion', 'type', 'ok', 'data', 'error', 'meta']);
  assert.equal(e.type, 'docs'); assert.equal(e.ok, true); assert.equal(e.error, null); assert.equal(e.meta.cli, VERSION);
  const cases = [
    [['nope', '--envelope'], 'ERR_UNKNOWN_COMMAND'],
    [['docs', '--envelope'], 'ERR_USAGE'],
    [['docs', 'no-such-thing-at-all', '--envelope'], 'ERR_UNKNOWN_TOPIC'],
    [['docs', 'button', '--detail', 'huge', '--envelope'], 'ERR_USAGE'],
    [['check', '--envelope'], 'ERR_USAGE'],
    [['status', 'rv_1', '--envelope', '--bogus'], 'ERR_USAGE'],
    [['upgrade', '--to', 'banana', '--envelope'], 'ERR_BAD_VERSION'],
  ];
  for (const [args, code] of cases) {
    const r = run(args, project({ 'package.json': pkg({}) }));
    assert.equal(r.code, 2, args.join(' '));
    const env = JSON.parse(r.out);
    assert.equal(env.ok, false); assert.equal(env.data, null);
    assert.equal(env.error.code, code, args.join(' '));
    assert.ok(ERROR_CODES[env.error.code]);
  }
  const noKey = spawnSync(process.execPath, [bin, 'submit', 'http://localhost:1', '--app', 'x', '--envelope'], { encoding: 'utf8', env: { ...process.env, COMMMERCE_REVIEW_KEY: '' } });
  assert.equal(JSON.parse(noKey.stdout).error.code, 'ERR_NO_KEY');
});

test('plain --json keeps the 1.22 shape (the data itself, no envelope)', () => {
  const r = JSON.parse(run(['docs', 'button', '--json']).out);
  assert.equal(r.kind, 'component');
  assert.equal(r.data.tag, 'cm-button');
  assert.equal(r.apiVersion, undefined);
});

// ---------- docs ----------
test('docs: a component by tag, slug, name or React name; brief and full; the list; the rules', () => {
  for (const t of ['cm-data-table', 'data-table', 'Data table', 'DataTable']) assert.equal(docsTopic(t).data.tag, 'cm-data-table', t);
  const brief = docsTopic('button').text;
  const full = docsTopic('button', { detail: 'full' }).text;
  assert.match(brief, /^# Button <cm-button>/);
  assert.match(brief, /## Attributes\n- variant/);
  assert.match(brief, /--detail full/);
  assert.ok(full.length > brief.length);
  assert.match(full, /## Accessibility/);
  const list = docsTopic('components');
  assert.ok(list.data.length > 50);
  assert.match(list.text, /<cm-button>/);
  assert.match(docsTopic('rules', { stack: 'react' }).text, /@commmerce\/ui-react/);
  assert.doesNotMatch(docsTopic('rules').text, /commmerce-ui:start/);
});

test('docs: unknown topics suggest the closest components; overlong topics are refused', () => {
  assert.throws(() => docsTopic('buton'), (e) => e.code === 'ERR_UNKNOWN_TOPIC' && /cm-button/.test(e.message));
  assert.throws(() => docsTopic('x'.repeat(201)), (e) => e.code === 'ERR_USAGE');
});

// ---------- doctor ----------
test('doctor: a healthy project passes and exits 0', () => {
  const dir = project({
    'package.json': pkg({ '@commmerce/tokens': VERSION, '@commmerce/ui': VERSION }),
    'src/main.js': "import '@commmerce/tokens/fonts.css';\nimport '@commmerce/tokens/tokens.css';\nimport '@commmerce/ui';\n",
    'src/app.css': '.x { padding: var(--cm-space-16); gap: 8px; color: var(--cm-text-default); }\n',
  });
  installed(dir, '@commmerce/tokens', VERSION); installed(dir, '@commmerce/ui', VERSION);
  run(['init'], dir);
  const r = runDoctor({ dir, cliVersion: VERSION });
  assert.deepEqual(r.checks.filter((c) => c.status !== 'pass'), []);
  assert.equal(run(['doctor'], dir).code, 0);
});

test('doctor: fails on mixed versions and missing tokens, warns on fonts, rules and CSS; --strict fails on warnings', () => {
  const dir = project({
    'package.json': pkg({ '@commmerce/tokens': '1.21.0', '@commmerce/ui': VERSION }),
    'src/app.css': '.a { color: #ff0000; padding: 10px; font-size: 15px; text-transform: uppercase; }\n.b { margin: 7px; } /* scale-exempt: legacy */\n',
    'src/App.vue': '<template><p>x</p></template>\n<style>\n.c { gap: 6px; }\n</style>\n',
  });
  const r = runDoctor({ dir, cliVersion: VERSION });
  const by = Object.fromEntries(r.checks.map((c) => [c.id, c]));
  assert.equal(r.ok, false);
  assert.equal(by.versions.status, 'fail');
  assert.equal(by.tokens.status, 'fail');
  assert.equal(by.fonts.status, 'warn');
  assert.equal(by.agents.status, 'warn');
  assert.equal(by.styles.status, 'warn');
  assert.equal(by.styles.findings.length, 5); // colour, padding, font-size, uppercase, Vue gap; the exempt line is skipped
  assert.ok(by.styles.findings.some((f) => f.startsWith('src/App.vue:3:')));
  assert.equal(run(['doctor'], dir).code, 1);
  const warnOnly = project({ 'package.json': pkg({ '@commmerce/tokens': VERSION }), 'src/a.css': '.a { padding: 10px; }\n' });
  installed(warnOnly, '@commmerce/tokens', VERSION);
  assert.equal(run(['doctor'], warnOnly).code, 0);
  assert.equal(run(['doctor', '--strict'], warnOnly).code, 1);
});

test('doctor: no project, no Commmerce UI, and folders it must not read', () => {
  assert.equal(JSON.parse(run(['doctor', '--envelope'], project()).out).error.code, 'ERR_NOT_A_PROJECT');
  const none = runDoctor({ dir: project({ 'package.json': pkg({ react: '19.0.0' }) }), cliVersion: VERSION });
  assert.equal(none.checks[0].status, 'fail');
  // node_modules, build output and symlinked folders are never scanned.
  const outside = project({ 'evil.css': '.x { color: #000; }\n' });
  const dir = project({ 'package.json': pkg({ '@commmerce/tokens': VERSION }), 'node_modules/x/a.css': '.x { color: #000; }\n', 'dist/a.css': '.x { color: #000; }\n' });
  symlinkSync(outside, join(dir, 'linked'));
  const r = runDoctor({ dir, cliVersion: VERSION });
  assert.equal(r.checks.find((c) => c.id === 'styles').status, 'pass');
  assert.equal(JSON.stringify(r).includes(dir), false, 'no absolute paths in the result');
});

test('styleProblems: custom properties and var() fallbacks are fine; only <style> in .vue/.svelte', () => {
  assert.deepEqual(styleProblems('.a { --brand: #123456; margin: var(--cm-space-8, 7px); }', '.css'), []);
  assert.deepEqual(styleProblems('<p style="color: #fff">x</p>', '.vue'), []);
  assert.equal(styleProblems('a { background: rgb(1, 2, 3); }', '.css').length, 1);
});

test('doctor: gradients, glows and text shadows in your CSS; a card inside a card in your markup', () => {
  assert.equal(blendsColours('linear-gradient(90deg, var(--cm-accent), var(--cm-chart-2))'), true);
  assert.equal(blendsColours('radial-gradient(circle, red, blue)'), true);
  assert.equal(blendsColours('linear-gradient(var(--cm-bg-critical), var(--cm-bg-critical)), var(--cm-bg-surface)'), false);
  assert.equal(blendsColours('linear-gradient(to left, var(--cm-bg-surface), transparent)'), false);
  assert.equal(glows('0 0 12px var(--cm-accent)'), true);
  assert.equal(glows('0 0 0 1px var(--cm-border-strong), var(--cm-shadow-md)'), false);
  assert.equal(glows('inset 0 calc(-1 * var(--cm-border-1)) 0 var(--cm-border-subtle)'), false);
  const css = '.a { background: linear-gradient(#fff, #000); }\n.b { box-shadow: 0 0 8px var(--cm-accent); }\n.c { text-shadow: 0 1px 0 var(--cm-text-default); }\n.d { mask-image: linear-gradient(black, transparent); }\n';
  assert.deepEqual(styleProblems(css, '.css').map((p) => p.line).filter((n, i, a) => a.indexOf(n) === i), [1, 2, 3]);
  assert.deepEqual(nestedCards('<cm-card>\n  <cm-card heading="x"></cm-card>\n</cm-card>\n<cm-card></cm-card>'), [2]);
  assert.deepEqual(nestedCards('<Card><p/></Card><Card><Card /></Card>'), []);
  const dir = project({ 'package.json': pkg({ '@commmerce/tokens': VERSION }), 'src/App.jsx': 'export default () => <Card>\n<Card title="Inner" />\n<Card>\nx</Card></Card>;\n' });
  const r = runDoctor({ dir, cliVersion: VERSION }).checks.find((c) => c.id === 'cards');
  assert.equal(r.status, 'warn');
  assert.deepEqual(r.findings, ['src/App.jsx:3']);
});

// ---------- upgrade ----------
test('upgrade: dry run by default; --apply moves package.json, hosted URLs and the agent rules together', () => {
  const dir = project({
    'package.json': pkg({ '@commmerce/tokens': '^1.20.0', '@commmerce/ui': '1.21.4', '@commmerce/ui-react': 'latest', react: '19.0.0' }),
    'index.html': '<link href="https://cdn.commmerce.com/commmerceui/v/1.20.0/tokens.css"><script type="module" src="https://cdn.jsdelivr.net/npm/@commmerce/ui@1.20.0/dist/cdn.js"></script>\n',
    'AGENTS.md': '# Team\n',
  }, { git: true });
  run(['init', '--file', 'AGENTS.md'], dir);
  execFileSync('git', ['-c', 'user.email=t@example.com', '-c', 'user.name=t', 'commit', '-qam', 'rules'], { cwd: dir });
  const before = readFileSync(join(dir, 'package.json'), 'utf8');
  const dry = runUpgrade({ dir, to: '1.99.0' });
  assert.equal(dry.dryRun, true);
  assert.equal(readFileSync(join(dir, 'package.json'), 'utf8'), before);
  const files = Object.fromEntries(dry.files.map((f) => [f.file, f.changes]));
  assert.deepEqual(files['package.json'], ['@commmerce/tokens: ^1.20.0 -> ^1.99.0', '@commmerce/ui: 1.21.4 -> 1.99.0', '@commmerce/ui-react: "latest" left as is (not a plain version; change it by hand)']);
  assert.equal(files['index.html'].length, 2);
  assert.ok(files['AGENTS.md']);
  const done = runUpgrade({ dir, to: '1.99.0', apply: true });
  assert.equal(done.applied, true);
  const pj = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
  assert.deepEqual(pj.dependencies, { '@commmerce/tokens': '^1.99.0', '@commmerce/ui': '1.99.0', '@commmerce/ui-react': 'latest', react: '19.0.0' });
  assert.match(readFileSync(join(dir, 'index.html'), 'utf8'), /commmerceui\/v\/1\.99\.0\/tokens\.css.*@commmerce\/ui@1\.99\.0\/dist/);
  assert.match(readFileSync(join(dir, 'AGENTS.md'), 'utf8'), /^# Team\n\n<!-- commmerce-ui:start v1\.99\.0/);
  assert.equal(runUpgrade({ dir, to: '1.99.0' }).files.filter((f) => !f.changes[0].includes('left as is')).length, 0);
});

test('upgrade --apply refuses a dirty tree, a folder outside git, and a major jump, and changes nothing', () => {
  const dir = project({ 'package.json': pkg({ '@commmerce/ui': '1.21.0' }) }, { git: true });
  writeFileSync(join(dir, 'notes.txt'), 'uncommitted');
  assert.throws(() => runUpgrade({ dir, to: '1.30.0', apply: true }), (e) => e.code === 'ERR_DIRTY_TREE');
  assert.match(readFileSync(join(dir, 'package.json'), 'utf8'), /1\.21\.0/);
  const r = run(['upgrade', '--to', '1.30.0', '--apply'], dir);
  assert.equal(r.code, 2);
  assert.match(r.err, /uncommitted changes/);
  assert.equal(runUpgrade({ dir, to: '1.30.0', apply: true, force: true }).applied, true);
  const loose = project({ 'package.json': pkg({ '@commmerce/ui': '1.21.0' }) });
  assert.throws(() => runUpgrade({ dir: loose, to: '1.30.0', apply: true }), (e) => e.code === 'ERR_DIRTY_TREE' && /not in a git repository/.test(e.message));
  assert.throws(() => runUpgrade({ dir: loose, to: '2.0.0' }), (e) => e.code === 'ERR_BAD_VERSION');
  assert.equal(runUpgrade({ dir: loose, to: '2.0.0', allowMajor: true }).files.length, 1);
  assert.throws(() => runUpgrade({ dir: loose, to: '0.9.0' }), (e) => e.code === 'ERR_BAD_VERSION');
  assert.throws(() => runUpgrade({ dir: project(), to: '1.30.0' }), (e) => e.code === 'ERR_NOT_A_PROJECT');
});

test('upgrade never writes through a symlink or outside the project', () => {
  const outside = project({ 'page.html': '<link href="https://cdn.commmerce.com/commmerceui/v/1.20.0/tokens.css">\n' });
  const dir = project({ 'package.json': pkg({ '@commmerce/ui': '1.21.0' }) }, { git: true });
  symlinkSync(join(outside, 'page.html'), join(dir, 'page.html'));
  symlinkSync(outside, join(dir, 'site'));
  const r = runUpgrade({ dir, to: '1.30.0', apply: true, force: true });
  assert.deepEqual(r.files.map((f) => f.file), ['package.json']);
  assert.match(readFileSync(join(outside, 'page.html'), 'utf8'), /v\/1\.20\.0\//);
});

test('version helpers', () => {
  assert.equal(specVersion('^1.2.3'), '1.2.3');
  assert.equal(specVersion('latest'), null);
  assert.equal(compareVersions('1.10.0', '1.9.0'), 1);
  assert.equal(compareVersions('1.0.0-rc.1', '1.0.0'), -1);
});

test('the docs page lists every error code', () => {
  const app = readFileSync(join(import.meta.dirname, '..', '..', '..', 'docs', 'app.js'), 'utf8');
  for (const code of Object.keys(ERROR_CODES)) assert.ok(app.includes(`<code>${code}</code>`), `${code} is not in the Working with AI page`);
});
