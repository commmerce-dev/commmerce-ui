// `commmerce doctor`: checks a project that uses Commmerce UI. Local only: reads files, sends nothing, changes nothing.
// Each check is pass, warn or fail. Exit 1 when any check fails (and with --strict, when any warns), so it can gate CI.
import { readFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { projectRoot, readPackageJson, commmerceDeps, installedVersion, walkFiles, rel, specVersion, compareVersions } from './project.mjs';
import { CliError } from './errors.mjs';

// The 1.5 scale (docs /foundations/scale): the same numbers the library's own CSS is checked against.
const TYPE = new Set([12, 13, 14, 16, 18, 20, 24, 30]);
const GRID = new Set([0, 1, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64]);
const STYLE_EXTS = ['.css', '.scss', '.sass', '.less', '.vue', '.svelte'];
const SOURCE_EXTS = ['.js', '.jsx', '.ts', '.tsx', '.mjs', '.vue', '.svelte', '.html', '.htm', '.css', '.scss', '.php', '.ejs', '.hbs', '.njk', '.astro'];
const MAX_FINDINGS = 50;

// The look rules (docs Foundations > Colour, Shape and depth): flat fills, no glows. A gradient is allowed only as a
// one-colour layer (linear-gradient(X, X)) or a fade between transparent and one colour (scroll edges, drawn patterns).
const splitTop = (v, sep) => {
  const out = []; let depth = 0; let cur = '';
  for (const ch of v) {
    if (ch === '(') depth++; else if (ch === ')') depth--;
    if (depth === 0 && sep.test(ch)) { if (cur.trim()) out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
};
/** True when a CSS value has a gradient that blends two or more colours. @param {string} value */
export function blendsColours(value) {
  for (const m of value.matchAll(/\b(?:repeating-)?(?:linear|radial|conic)-gradient\(/g)) {
    let depth = 1; let i = m.index + m[0].length; const from = i;
    for (; i < value.length && depth; i++) if (value[i] === '(') depth++; else if (value[i] === ')') depth--;
    const args = splitTop(value.slice(from, i - 1), /,/);
    if (/^(to\s|from\s|at\s|circle|ellipse|-?[\d.]+(deg|turn|rad)\b)/.test(args[0] ?? '')) args.shift();
    const colours = new Set(args.map((a) => splitTop(a, /\s/)[0]));
    if (!(colours.size === 1 || (colours.size === 2 && colours.has('transparent')))) return true;
  }
  return false;
}
/** True when a box-shadow has a blurred layer that isn't a --cm-shadow-* token (a glow). @param {string} value */
export function glows(value) {
  const noVar = value.replace(/var\((?:[^()]|\([^()]*\))*\)/g, '');
  return splitTop(noVar, /,/).some((layer) => {
    const lengths = splitTop(layer, /\s/).filter((t) => /^(-?[\d.]+[a-z%]*|calc\(.*\))$/i.test(t));
    return lengths.length >= 3 && !/^-?0+(\.0+)?[a-z%]*$/i.test(lengths[2]);
  });
}
const MARKUP_EXTS = ['.html', '.htm', '.jsx', '.tsx', '.vue', '.svelte', '.php', '.ejs', '.hbs', '.njk', '.astro'];
/**
 * Lines where a card opens inside another card (<cm-card> or the React <Card>). @param {string} text
 * @returns {number[]}
 */
export function nestedCards(text) {
  const out = []; let depth = 0;
  for (const m of text.matchAll(/<(\/?)(cm-card|Card)\b[^>]*?(\/?)>/g)) {
    if (m[1]) { depth = Math.max(0, depth - 1); continue; }
    if (m[3]) continue;
    if (++depth > 1) out.push(text.slice(0, m.index ?? 0).split('\n').length);
  }
  return out;
}

const pxs = (v) => [...v.matchAll(/(-?\d*\.?\d+)px/g)].map((m) => Math.abs(Number(m[1])));

/**
 * Style lines off the scale in one file's text. Only looks inside <style> blocks of .vue/.svelte files.
 * @param {string} text @param {string} ext @returns {{ line: number, problem: string }[]}
 */
export function styleProblems(text, ext) {
  const out = [];
  const lines = text.split('\n');
  let inStyle = !['.vue', '.svelte'].includes(ext);
  lines.forEach((line, i) => {
    if (!['.css', '.scss', '.sass', '.less'].includes(ext)) {
      if (/<style[\s>]/i.test(line)) { inStyle = true; return; }
      if (/<\/style>/i.test(line)) { inStyle = false; return; }
    }
    if (!inStyle || /scale-exempt/.test(line)) return;
    const say = (problem) => out.push({ line: i + 1, problem });
    if (/text-transform\s*:\s*uppercase/.test(line)) say('uppercase text: use sentence case');
    for (const m of line.matchAll(/(?:^|[;{\s])([a-z-]+)\s*:\s*([^;{}]+)/g)) {
      const [, prop, value] = m;
      if (prop.startsWith('--')) continue; // defining a custom property is fine
      const noVar = value.replace(/var\([^)]*\)/g, '');
      if (/#[0-9a-f]{3,8}\b/i.test(noVar) || /\b(rgba?|hsla?|oklch|lab|lch)\(/i.test(noVar)) say(`${prop}: a raw colour; use a --cm-* colour token`);
      if (!/^(-webkit-)?mask/.test(prop) && blendsColours(value)) say(`${prop}: a gradient; fills are one flat token colour`);
      if (prop === 'box-shadow' && glows(value)) say('box-shadow: a glow or a shadow of your own; use --cm-shadow-sm/md/lg on things that float');
      if (prop === 'text-shadow' && !/^\s*none\s*$/.test(value)) say('text-shadow: no glows or text shadows');
      if (prop === 'font-size') {
        const bad = pxs(noVar).filter((n) => n !== 0 && !TYPE.has(n));
        if (bad.length) say(`font-size ${bad.join(', ')}px is off the type scale (12, 13, 14, 16, 18, 20, 24, 30)`);
      } else if (/^(padding|margin|gap|row-gap|column-gap)(-|$)/.test(prop)) {
        const bad = pxs(noVar).filter((n) => !GRID.has(n));
        if (bad.length) say(`${prop} ${bad.join(', ')}px is off the 4px grid`);
      }
    }
  });
  return out;
}

/** @typedef {{ id: string, status: 'pass' | 'warn' | 'fail' | 'skip', title: string, detail?: string, fix?: string, findings?: string[] }} Check */

/**
 * Runs every check. @param {{ dir?: string, cliVersion: string }} o
 * @returns {{ ok: boolean, counts: Record<string, number>, checks: Check[] }}
 */
export function runDoctor({ dir, cliVersion }) {
  const root = projectRoot(dir);
  const pkg = readPackageJson(root);
  const flutter = existsSync(join(root, 'pubspec.yaml'));
  if (!pkg && !flutter) throw new CliError('ERR_NOT_A_PROJECT', `${dir ?? '.'}: no package.json (or pubspec.yaml) here. Run doctor in your project folder, or pass --dir.`);
  /** @type {Check[]} */
  const checks = [];
  const add = (c) => checks.push(c);
  const deps = pkg ? commmerceDeps(pkg.json) : [];

  // 1. Commmerce UI is a dependency (or loaded from the hosted build).
  const sources = walkFiles(root, SOURCE_EXTS);
  const read = (f) => { try { return readFileSync(f, 'utf8'); } catch { return ''; } };
  const texts = sources.files.map((f) => ({ f, ext: f.slice(f.lastIndexOf('.')).toLowerCase(), text: read(f) }));
  const hosted = texts.filter((t) => /commmerceui\/(v\/[^/'"]+|vendor)\/(cdn\.js|tokens\.css)|@commmerce\/(ui|tokens)@/.test(t.text));
  if (flutter && !pkg) {
    add({ id: 'flutter', status: 'skip', title: 'Flutter project', detail: 'doctor checks web projects; for Flutter, use the commmerce_ui widgets and CmTheme (commmerce docs rules --stack flutter).' });
  } else if (!deps.length && !hosted.length) {
    add({ id: 'installed', status: 'fail', title: 'Commmerce UI is not in this project', detail: 'No @commmerce/* dependency in package.json and no hosted build link found.', fix: 'npm install @commmerce/tokens @commmerce/ui (or @commmerce/ui-react). See https://commmerce.com/commmerceui/#start--install' });
  } else {
    add({ id: 'installed', status: 'pass', title: 'Commmerce UI is in this project', detail: deps.length ? deps.map((d) => `${d.name} ${d.spec}`).join(', ') : `hosted build in ${hosted.map((t) => rel(root, t.f)).slice(0, 3).join(', ')}` });
  }

  // 2. One version for every @commmerce package, declared and installed.
  if (deps.length) {
    const declared = new Map(deps.filter((d) => d.field !== 'peerDependencies').map((d) => [d.name, specVersion(d.spec)]));
    const installed = new Map([...declared.keys()].map((n) => [n, installedVersion(root, n)]));
    const vers = new Set([...declared.values()].filter(Boolean));
    const inst = new Set([...installed.values()].filter(Boolean));
    const missing = [...installed].filter(([, v]) => !v).map(([n]) => n);
    if (vers.size > 1 || inst.size > 1) {
      add({ id: 'versions', status: 'fail', title: 'Commmerce UI packages are on different versions', findings: [...declared.keys()].map((n) => `${n}: package.json ${declared.get(n) ?? '?'}, installed ${installed.get(n) ?? 'not installed'}`), fix: 'All @commmerce packages are released together; keep them on one version: commmerce upgrade --apply' });
    } else if (missing.length) {
      add({ id: 'versions', status: 'warn', title: 'Some Commmerce UI packages are not installed', findings: missing, fix: 'npm install' });
    } else {
      add({ id: 'versions', status: 'pass', title: 'All Commmerce UI packages are on one version', detail: [...inst][0] ?? [...vers][0] });
    }
    const current = [...inst][0] ?? [...vers][0];
    if (current && compareVersions(current, cliVersion) < 0) {
      add({ id: 'latest', status: 'warn', title: `A newer Commmerce UI is available: ${cliVersion} (you have ${current})`, fix: `Read https://commmerce.com/commmerceui/#releases, then: npx @commmerce/cli@${cliVersion} upgrade --apply` });
    }
  }

  // 3. Tokens and fonts are loaded (components need tokens.css; text needs fonts.css).
  const usesUi = deps.some((d) => /^@commmerce\/(ui|ui-react)$/.test(d.name)) || hosted.length > 0;
  if (usesUi) {
    const tokens = texts.some((t) => /tokens\.css/.test(t.text));
    const fonts = texts.some((t) => /fonts\.css/.test(t.text));
    add(tokens
      ? { id: 'tokens', status: 'pass', title: 'tokens.css is loaded' }
      : { id: 'tokens', status: 'fail', title: 'tokens.css is not loaded anywhere', detail: 'Without it, components have no colours or sizes.', fix: "import '@commmerce/tokens/tokens.css' once at your entry (or link the hosted tokens.css)." });
    add(fonts
      ? { id: 'fonts', status: 'pass', title: 'fonts.css is loaded' }
      : { id: 'fonts', status: 'warn', title: 'fonts.css is not loaded anywhere', detail: 'Text falls back to the system font.', fix: "import '@commmerce/tokens/fonts.css' once at your entry (or link the hosted fonts.css)." });
  }

  // 4. The agent rules from init are there and match the version.
  const agentFiles = ['AGENTS.md', 'CLAUDE.md'].filter((f) => existsSync(join(root, f)));
  const blocks = agentFiles.map((f) => ({ f, m: read(join(root, f)).match(/<!-- commmerce-ui:start v(\S+?):/) }));
  const version = (deps.length ? installedVersion(root, deps[0].name) ?? specVersion(deps[0].spec) : null) ?? cliVersion;
  if (!blocks.some((b) => b.m)) {
    add({ id: 'agents', status: 'warn', title: 'No Commmerce UI rules for coding agents', detail: agentFiles.length ? `${agentFiles.join(' and ')} have no Commmerce UI section.` : 'No AGENTS.md or CLAUDE.md.', fix: 'npx @commmerce/cli init' });
  } else {
    // DESIGN.md (the look, also from init) is checked for its version too, but doesn't count as agent rules.
    const design = existsSync(join(root, 'DESIGN.md')) ? [{ f: 'DESIGN.md', m: read(join(root, 'DESIGN.md')).match(/<!-- commmerce-ui:start v(\S+?):/) }] : [];
    const stale = [...blocks, ...design].filter((b) => b.m && b.m[1] !== version);
    add(stale.length
      ? { id: 'agents', status: 'warn', title: 'The Commmerce UI rules for agents are for another version', findings: stale.map((b) => `${b.f}: v${b.m?.[1]}, project ${version}`), fix: 'npx @commmerce/cli init' }
      : { id: 'agents', status: 'pass', title: 'Commmerce UI rules for coding agents are up to date', detail: blocks.filter((b) => b.m).map((b) => b.f).join(', ') });
  }

  // 5. Your own CSS stays on the scale and uses colour tokens.
  const styleFiles = texts.filter((t) => STYLE_EXTS.includes(t.ext));
  const found = [];
  let total = 0;
  for (const t of styleFiles) for (const p of styleProblems(t.text, t.ext)) { total++; if (found.length < MAX_FINDINGS) found.push(`${rel(root, t.f)}:${p.line}: ${p.problem}`); }
  add(total
    ? { id: 'styles', status: 'warn', title: `${total} style line${total === 1 ? '' : 's'} off the Commmerce UI scale or with raw colours`, findings: total > found.length ? [...found, `…and ${total - found.length} more`] : found, fix: 'Use --cm-* tokens (https://commmerce.com/commmerceui/#foundations--scale). A line can opt out with a comment: /* scale-exempt: reason */' }
    : { id: 'styles', status: 'pass', title: styleFiles.length ? `Your CSS is on the scale (${styleFiles.length} file${styleFiles.length === 1 ? '' : 's'})` : 'No CSS files of your own to check' });

  // 6. No card inside a card (docs Foundations > Shape and depth).
  const nested = [];
  for (const t of texts.filter((x) => MARKUP_EXTS.includes(x.ext))) for (const n of nestedCards(t.text)) nested.push(`${rel(root, t.f)}:${n}`);
  add(nested.length
    ? { id: 'cards', status: 'warn', title: `${nested.length} card${nested.length === 1 ? '' : 's'} inside another card`, findings: nested.slice(0, MAX_FINDINGS), fix: 'Inside a card, group with a bg-inset panel, a divider or a subheading (https://commmerce.com/commmerceui/#foundations--shape).' }
    : { id: 'cards', status: 'pass', title: 'No card inside another card' });
  if (sources.truncated) add({ id: 'limits', status: 'warn', title: `Only the first ${sources.files.length} files were read`, detail: 'Run doctor in a smaller folder with --dir.' });

  const counts = { pass: 0, warn: 0, fail: 0, skip: 0 };
  for (const c of checks) counts[c.status]++;
  return { ok: counts.fail === 0, counts, checks };
}

/** Text report. @param {ReturnType<typeof runDoctor>} r */
export function formatDoctor(r) {
  const mark = { pass: 'ok  ', warn: 'warn', fail: 'FAIL', skip: 'skip' };
  const out = [];
  for (const c of r.checks) {
    out.push(`${mark[c.status]}  ${c.title}${c.detail ? `: ${c.detail}` : ''}`);
    for (const f of c.findings ?? []) out.push(`        ${f}`);
    if (c.fix && c.status !== 'pass') out.push(`        fix: ${c.fix}`);
  }
  out.push('', `${r.counts.fail} failed, ${r.counts.warn} warnings, ${r.counts.pass} passed.`);
  return out.join('\n');
}
