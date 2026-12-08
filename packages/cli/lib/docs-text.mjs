// The docs as plain text: components (from the component index) and guide pages (from pages.json), and the topic
// resolver behind `commmerce docs <topic>` and the MCP tool get_docs. Pure: it reads no files and is handed its data,
// so the remote MCP server can use it too. The same file is in the internal repo (review-service/lib/docs-text.mjs):
// keep both copies identical, like components-index.mjs.
import { find, search, DOCS_BASE } from './components-index.mjs';

export const DETAILS = ['brief', 'full'];
// Section keywords for `docs <section>` (a list of that section's pages).
export const SECTIONS = { start: 'Get started', apps: 'Build an admin app', patterns: 'Patterns', foundations: 'Foundations', releases: 'Releases and support' };
export const TOPICS = ['<component>', '<page>', 'components', 'pages', ...Object.keys(SECTIONS), 'rules'];
// A brief page stops at about this many characters (at a paragraph); full gives all of it.
export const BRIEF_CHARS = 6000;

/** @typedef {{ path: string, title: string, section: string, text: string }} Page */

/** An error with a code from the CLI's ERROR_CODES. */
export class DocsError extends Error {
  /** @param {'ERR_USAGE' | 'ERR_UNKNOWN_TOPIC'} code @param {string} message */
  constructor(code, message) { super(message); this.name = 'DocsError'; this.code = code; }
}

const clean = (/** @type {any} */ s) => String(s ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const bullets = (/** @type {any[]} */ items) => (items ?? []).map((x) => `- ${clean(typeof x === 'string' ? x : JSON.stringify(x))}`).join('\n');

/** Plain-text reference for one component. @param {any} c @param {'brief' | 'full'} detail */
export function componentText(c, detail = 'brief') {
  const full = detail === 'full';
  const out = [`# ${c.name} <${c.tag}>`, '', clean(c.summary)];
  if (full && c.lead) out.push('', clean(c.lead));
  out.push('', `React: ${c.react ?? 'use the element'} (from @commmerce/ui-react) · Group: ${c.group} · Docs: ${c.docs_url}`);
  const attrs = (c.properties ?? []).filter((/** @type {any} */ p) => p.attribute);
  if (attrs.length) {
    out.push('', '## Attributes');
    for (const p of attrs) out.push(`- ${p.attribute}${p.type ? `: ${clean(p.type)}` : ''}${p.default != null ? ` = ${clean(p.default)}` : ''}${full && p.description ? `  ${clean(p.description)}` : ''}`);
  }
  if (c.script_properties?.length) {
    out.push('', '## Properties (set from script)');
    for (const p of c.script_properties) out.push(`- ${p.property}${p.type ? `: ${clean(p.type)}` : ''}${full && p.description ? `  ${clean(p.description)}` : ''}`);
  }
  if (c.slots?.length) { out.push('', '## Slots'); for (const s of c.slots) out.push(`- ${s.name}${full && s.description ? `  ${clean(s.description)}` : ''}`); }
  if (c.events?.length) { out.push('', '## Events'); for (const e of c.events) out.push(`- ${e.name}${full && e.description ? `  ${clean(e.description)}` : ''}`); }
  if (c.methods?.length) { out.push('', '## Methods'); for (const m of c.methods) out.push(`- ${m.name}()${full && m.description ? `  ${clean(m.description)}` : ''}`); }
  if (c.parts?.length) out.push('', '## Parts', ...c.parts.map((/** @type {any} */ p) => `- <${p.tag}>${p.react ? ` (React ${p.react})` : ''}`));
  const ex = c.examples ?? [];
  if (ex.length) {
    out.push('', full ? '## Examples' : '## Example');
    for (const e of full ? ex : ex.slice(0, 1)) out.push('', `### ${e.title}`, ...(full && e.description ? [clean(e.description)] : []), '```html', e.html.trim(), '```');
  }
  if (c.do?.length) out.push('', '## Do', bullets(c.do));
  if (c.dont?.length) out.push('', "## Don't", bullets(c.dont));
  if (full) {
    if (c.content?.length) out.push('', '## Content', bullets(c.content));
    if (c.accessibility?.length) out.push('', '## Accessibility', bullets(c.accessibility));
    if (c.responsive?.length) out.push('', '## Responsive', bullets(c.responsive));
    if (c.related?.length) out.push('', `Related: ${c.related.join(', ')}`);
  } else {
    out.push('', `More (content, accessibility, responsive, every example): commmerce docs ${c.slug} --detail full`);
  }
  return out.join('\n');
}

/** Plain-text list of every component, grouped. @param {any[]} list @param {string} version */
export function componentsText(list, version) {
  const groups = new Map();
  for (const c of list) { if (!groups.has(c.group)) groups.set(c.group, []); groups.get(c.group).push(c); }
  const out = [`# Commmerce UI ${version} components (${list.length})`, ''];
  for (const [g, cs] of groups) out.push(`## ${g}`, ...cs.map((/** @type {any} */ c) => `- ${c.name} <${c.tag}>: ${clean(c.summary)}`), '');
  out.push('', `Details: commmerce docs <tag or name>. Patterns, foundations and guides: commmerce docs pages. Docs: ${DOCS_BASE}#components`);
  return out.join('\n');
}

/** The docs site address of a page (the router turns /patterns/states into #patterns--states). @param {string} path */
export const pageUrl = (path) => `${DOCS_BASE}#${path.replace(/^\//, '').replace(/\//g, '--')}`;

const lastPart = (/** @type {string} */ path) => path.split('/').pop() ?? '';

/** The shortest name that finds the page: its last path segment, or the whole path when that is taken. @param {Page} p @param {Page[]} all */
export function pageTopic(p, all) {
  const last = lastPart(p.path);
  return all.filter((x) => lastPart(x.path) === last).length > 1 || last in SECTIONS ? p.path : last;
}

/** Finds a page by path (/patterns/states, patterns/states, #patterns--states), last segment (states) or title. @param {Page[]} all @param {string} topic */
export function findPage(all, topic) {
  const t = String(topic ?? '').trim().toLowerCase().replace(/^#/, '').replace(/--/g, '/').replace(/^\/?/, '/').replace(/\/$/, '');
  const byPath = all.find((p) => p.path === t);
  if (byPath) return byPath;
  const seg = t.slice(1);
  const bySeg = all.filter((p) => lastPart(p.path) === seg);
  if (bySeg.length === 1) return bySeg[0];
  return all.find((p) => p.title.toLowerCase() === seg) ?? null;
}

/** Pages whose title or path contains every word of the query. @param {Page[]} all @param {string} query @param {number} [limit] */
export function searchPages(all, query, limit = 5) {
  const w = String(query ?? '').toLowerCase().split(/[^a-z0-9]+/).filter((x) => x.length > 2);
  if (!w.length) return [];
  return all.filter((p) => w.every((x) => `${p.title} ${p.path}`.toLowerCase().includes(x.replace(/s$/, '')))).slice(0, limit);
}

/** A guide page as text; brief cuts a long page at a paragraph boundary outside code. @param {Page} p @param {'brief' | 'full'} detail @param {Page[]} all */
export function pageText(p, detail, all) {
  const head = `Docs: ${pageUrl(p.path)} · Section: ${p.section}`;
  if (detail === 'full' || p.text.length <= BRIEF_CHARS) return `${p.text}\n\n${head}`;
  const lines = p.text.split('\n');
  let n = 0, inCode = false, cut = 0;
  for (let i = 0; i < lines.length; i++) {
    if (lines[i].startsWith('```')) inCode = !inCode;
    n += lines[i].length + 1;
    if (n > BRIEF_CHARS) break;
    if (!inCode && lines[i] === '') cut = i;
  }
  return `${lines.slice(0, cut).join('\n').trim()}\n\n[Cut at ${cut} of ${lines.length} lines. The whole page: commmerce docs ${pageTopic(p, all)} --detail full]\n\n${head}`;
}

/** Plain-text list of guide pages, by section. @param {Page[]} all @param {string} [section] a SECTIONS key */
export function pagesText(all, section) {
  const want = section ? SECTIONS[/** @type {keyof typeof SECTIONS} */ (section)] : null;
  const out = [want ? `# ${want}` : '# Guide pages', ''];
  let last = '';
  for (const p of all) {
    if (want && p.section !== want) continue;
    if (!want && p.section !== last) { out.push('', `## ${p.section}`); last = p.section; }
    out.push(`- ${p.title}: commmerce docs ${pageTopic(p, all)}`);
  }
  out.push('', 'Components: commmerce docs components.');
  return out.join('\n').replace(/^\n+/, '').replace(/\n{3,}/g, '\n\n');
}

/** Edit distance, for "did you mean" on typos. @param {string} a @param {string} b */
function distance(a, b) {
  let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    const cur = [i];
    for (let j = 1; j <= b.length; j++) cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    prev = cur;
  }
  return prev[b.length];
}

/**
 * Resolves a topic to { topic, kind, text, data }. Throws DocsError (ERR_USAGE, ERR_UNKNOWN_TOPIC).
 * @param {string} topic
 * @param {{ detail?: string, components: any[], pages: Page[], version: string, rules?: () => { text: string, data: any } }} o
 *   rules: the agent rules (the CLI has them; without it, `rules` points to the CLI)
 */
export function resolveTopic(topic, { detail = 'brief', components, pages, version, rules }) {
  if (!DETAILS.includes(detail)) throw new DocsError('ERR_USAGE', `detail must be ${DETAILS.join(' or ')}.`);
  const t = String(topic ?? '').trim();
  if (!t) throw new DocsError('ERR_USAGE', `usage: commmerce docs <topic> (${TOPICS.join(', ')}) [--detail brief|full]`);
  if (t.length > 200) throw new DocsError('ERR_USAGE', 'The topic is too long.');
  const low = t.toLowerCase();
  const d = /** @type {'brief' | 'full'} */ (detail);
  if (low === 'components') return { topic: t, kind: 'components', text: componentsText(components, version), data: components.map((c) => ({ tag: c.tag, name: c.name, group: c.group, summary: c.summary, docs_url: c.docs_url })) };
  if (low === 'rules') {
    if (!rules) return { topic: t, kind: 'rules', text: 'The agent rules are written for your stack and version by the CLI: run npx @commmerce/cli docs rules (or init to add them to AGENTS.md / CLAUDE.md).', data: null };
    const r = rules();
    return { topic: t, kind: 'rules', text: r.text, data: r.data };
  }
  const info = (/** @type {Page} */ p) => ({ topic: pageTopic(p, pages), path: p.path, title: p.title, section: p.section, docs_url: pageUrl(p.path) });
  if (low === 'pages') return { topic: t, kind: 'pages', text: pagesText(pages), data: pages.map(info) };
  if (low in SECTIONS) {
    const want = SECTIONS[/** @type {keyof typeof SECTIONS} */ (low)];
    return { topic: t, kind: 'section', text: pagesText(pages, low), data: pages.filter((p) => p.section === want).map(info) };
  }
  const c = find(components, t);
  if (c) return { topic: t, kind: 'component', text: componentText(c, d), data: c };
  const p = findPage(pages, t);
  if (p) return { topic: t, kind: 'page', text: pageText(p, d, pages), data: { ...info(p), text: p.text } };
  let close = [...search(components, t, 3).map((x) => x.tag), ...searchPages(pages, t, 3).map((x) => pageTopic(x, pages))];
  if (!close.length) {
    const key = low.replace(/^cm-/, '');
    close = [...components.map((x) => ({ name: x.tag, k: x.slug })), ...pages.map((x) => ({ name: pageTopic(x, pages), k: lastPart(x.path) }))]
      .map((x) => ({ name: x.name, d: distance(key, x.k) })).filter((x) => x.d <= 2).sort((a, b) => a.d - b.d).slice(0, 5).map((x) => x.name);
  }
  throw new DocsError('ERR_UNKNOWN_TOPIC', `No docs topic "${t}".${close.length ? ` Closest: ${close.join(', ')}.` : ''} Topics: a component, a page (commmerce docs pages lists them), components, pages, ${Object.keys(SECTIONS).join(', ')}, rules.`);
}

/**
 * The same text for an MCP client: its pointers say how to call get_docs instead of naming a terminal command the
 * agent may not be able to run (review P37). "commmerce docs x --detail full" becomes get_docs with detail "full".
 * Only the pointer lines this file writes are rewritten (review P54): a `commmerce docs …` command quoted in a page's
 * own prose (the release notes) is left as written.
 * @param {string} text
 */
export function mcpPointers(text) {
  const rewrite = (/** @type {string} */ line) => line
    .replace(/commmerce docs (\S+?) --detail full\b/g, 'get_docs with topic "$1" and detail "full"')
    .replace(/commmerce docs <tag or name>/g, 'get_docs with a component or page as topic')
    .replace(/commmerce docs ([^\s`'"]+?)([.,;:)\]]?)(?=\s|$)/g, 'get_docs with topic "$1"$2');
  return String(text).split('\n').map((line) => (POINTER_LINE.test(line) ? rewrite(line) : line)).join('\n');
}
/** The lines above that carry a pointer: "More (…): …", "Details: …", "[Cut at …]", "- Title: commmerce docs /x", "Components: …". */
const POINTER_LINE = /^(More \(content, accessibility, responsive, every example\): commmerce docs \S+ --detail full$|Details: commmerce docs <tag or name>\.|\[Cut at \d+ of \d+ lines\. The whole page: commmerce docs \S+ --detail full\]$|- [^`\n]*: commmerce docs \S+$|Components: commmerce docs components\.$)/;
