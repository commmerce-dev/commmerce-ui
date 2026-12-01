// `commmerce upgrade`: moves a project to one Commmerce UI version. Dry run by default; --apply writes.
// What it changes: every @commmerce/* version in package.json (keeping ^ or ~), pinned hosted-build URLs
// (cdn.commmerce.com/commmerceui/v/<version>/, commmerce.com/commmerceui/v/<version>/, jsDelivr @commmerce/<pkg>@<version>),
// the AGENTS.md / CLAUDE.md section from init, and codemods for renamed attributes when a release has any (none yet).
// It never runs npm install and sends nothing. --apply refuses a dirty git tree (or a folder outside git) without --force,
// and a jump across a major version without --allow-major.
import { readFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { projectRoot, readPackageJson, commmerceDeps, walkFiles, writableTarget, writeAll, rel, parseVersion, specVersion, compareVersions } from './project.mjs';
import { runInit } from './init.mjs';
import { CliError } from './errors.mjs';

const URL_EXTS = ['.html', '.htm', '.php', '.ejs', '.hbs', '.njk', '.twig', '.erb', '.astro', '.jsx', '.tsx', '.js', '.mjs', '.ts', '.vue', '.svelte', '.liquid'];
const HOSTED = /((?:cdn\.commmerce\.com|commmerce\.com|blog\.commmerce\.com\/blog)\/commmerceui\/v\/)(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)(\/)/g;
const JSDELIVR = /(cdn\.jsdelivr\.net\/npm\/@commmerce\/[a-z-]+@)(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)(\/)/g;

// Attribute and tag renames by release, applied in order to markup when upgrading across them. Append-only.
// Shape: { version: '2.0.0', replace: [[/regex/g, 'replacement', 'what changed']] }. Empty: no release has renamed anything.
export const CODEMODS = [];

/** The indentation package.json uses ("  ", "    " or tab). @param {string} text */
const indentOf = (text) => (/^\{\r?\n([ \t]+)"/.exec(text)?.[1] ?? '  ');

/** @param {string} spec @param {string} to */
function newSpec(spec, to) {
  const m = /^([\^~]?)\s*\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?$/.exec(spec.trim());
  return m ? `${m[1]}${to}` : null;
}

/** Is the folder a git work tree with no uncommitted changes? @param {string} root */
function gitState(root) {
  const r = spawnSync('git', ['status', '--porcelain'], { cwd: root, encoding: 'utf8' });
  if (r.error || r.status !== 0) return 'not-git';
  return r.stdout.trim() ? 'dirty' : 'clean';
}

/**
 * Plans (and with apply, makes) the upgrade.
 * @param {{ dir?: string, to: string, apply?: boolean, force?: boolean, allowMajor?: boolean }} o
 */
export function runUpgrade({ dir, to, apply = false, force = false, allowMajor = false }) {
  const root = projectRoot(dir);
  const target = parseVersion(to);
  if (!target || Number(target[0]) < 1) throw new CliError('ERR_BAD_VERSION', `"${to}" is not a Commmerce UI release number (like 1.22.0).`);
  const pkg = readPackageJson(root);
  if (!pkg) throw new CliError('ERR_NOT_A_PROJECT', `${dir ?? '.'}: no package.json. upgrade works on npm projects; for the hosted build, change the version in your <script> and <link> URLs.`);
  const deps = commmerceDeps(pkg.json);
  const from = [...new Set(deps.map((d) => specVersion(d.spec)).filter(Boolean))];
  const majors = new Set(from.map((v) => parseVersion(v)?.[0]));
  if (!allowMajor && [...majors].some((m) => m !== target[0])) {
    throw new CliError('ERR_BAD_VERSION', `Upgrading from ${from.join(', ')} to ${to} crosses a major version, which can break your app. Read the release notes first, then pass --allow-major.`);
  }

  /** @type {{ file: string, changes: string[], full: string, text: string }[]} */
  const edits = [];
  // package.json
  const pj = JSON.parse(pkg.text);
  const pjChanges = [];
  for (const d of deps) {
    const next = newSpec(d.spec, to);
    if (!next) { pjChanges.push(`${d.name}: "${d.spec}" left as is (not a plain version; change it by hand)`); continue; }
    if (next !== d.spec) { pj[d.field][d.name] = next; pjChanges.push(`${d.name}: ${d.spec} -> ${next}`); }
  }
  if (pjChanges.some((c) => c.includes('->'))) {
    const t = writableTarget(root, 'package.json');
    edits.push({ file: 'package.json', changes: pjChanges, full: t.full, text: `${JSON.stringify(pj, null, indentOf(pkg.text))}\n` });
  } else if (pjChanges.length) {
    edits.push({ file: 'package.json', changes: pjChanges, full: '', text: '' });
  }
  // Hosted build URLs and codemods in source files.
  const mods = CODEMODS.filter((m) => from.some((v) => compareVersions(v, m.version) < 0) && compareVersions(m.version, to) <= 0);
  for (const f of walkFiles(root, URL_EXTS).files) {
    let text;
    try { text = readFileSync(f, 'utf8'); } catch { continue; }
    const changes = [];
    let next = text.replace(HOSTED, (m, a, v, b) => { if (v === to) return m; changes.push(`${a}${v}/ -> ${to}`); return `${a}${to}${b}`; })
      .replace(JSDELIVR, (m, a, v, b) => { if (v === to) return m; changes.push(`${a}${v} -> ${to}`); return `${a}${to}${b}`; });
    for (const m of mods) for (const [re, rep, what] of m.replace) { const after = next.replace(re, rep); if (after !== next) { next = after; changes.push(`${m.version}: ${what}`); } }
    if (next !== text) { const t = writableTarget(root, rel(root, f)); edits.push({ file: t.rel, changes, full: t.full, text: next }); }
  }
  // The agent rules from init, only where they already are.
  const init = runInit({ dir: root, version: to, dryRun: true });
  const agentEdits = init.files.filter((f) => f.action === 'updated');

  const writes = edits.filter((e) => e.full);
  const nothing = !writes.length && !agentEdits.length;
  if (apply && !nothing) {
    const state = gitState(root);
    if (state !== 'clean' && !force) {
      throw new CliError('ERR_DIRTY_TREE', state === 'dirty'
        ? 'The git working tree has uncommitted changes. Commit or stash them first, so the upgrade is easy to review and undo (or pass --force).'
        : 'This folder is not in a git repository, so the upgrade could not be undone easily. Pass --force to upgrade anyway.');
    }
    writeAll(writes);
    if (agentEdits.length) runInit({ dir: root, version: to, files: agentEdits.map((f) => f.file) });
  }
  return {
    from, to, applied: apply && !nothing, dryRun: !apply,
    files: [...edits.map((e) => ({ file: e.file, changes: e.changes })), ...agentEdits.map((f) => ({ file: f.file, changes: [`Commmerce UI rules for agents -> v${to}`] }))],
    codemods: mods.map((m) => m.version),
    next: nothing ? [] : ['npm install', 'commmerce doctor', 'Test your app, then read https://commmerce.com/commmerceui/#releases for what changed.'],
  };
}

/** Text report. @param {ReturnType<typeof runUpgrade>} r */
export function formatUpgrade(r) {
  if (!r.files.length) return `Already on ${r.to}: nothing to change.`;
  const out = [r.dryRun ? `Dry run: upgrading to ${r.to} would change (run again with --apply):` : `Upgraded to ${r.to}:`];
  for (const f of r.files) { out.push(`  ${f.file}`); for (const c of f.changes) out.push(`    ${c}`); }
  if (!r.dryRun && r.next.length) out.push('', 'Next:', ...r.next.map((n) => `  ${n}`));
  return out.join('\n');
}
