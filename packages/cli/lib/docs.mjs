// `commmerce docs <topic>`: the docs as plain text for terminals and agents, from the same data as get_component (the
// docs' own content plus the generated API), so it always matches the docs site for this version.
// Topics: a component (tag, slug, name or React name), `components` (the list), `rules` (the agent rules from init).
import { components, UI_VERSION } from './components.mjs';
import { find, search, DOCS_BASE } from './components-index.mjs';
import { cheatSheet, START, END } from './init.mjs';
import { CliError } from './errors.mjs';

export const DETAILS = ['brief', 'full'];
export const TOPICS = ['<component>', 'components', 'rules'];

const clean = (s) => String(s ?? '').replace(/<[^>]+>/g, '').replace(/\s+/g, ' ').trim();
const bullets = (items) => (items ?? []).map((x) => `- ${clean(typeof x === 'string' ? x : JSON.stringify(x))}`).join('\n');

/** Plain-text reference for one component. @param {any} c @param {'brief' | 'full'} detail */
export function componentText(c, detail = 'brief') {
  const full = detail === 'full';
  const out = [`# ${c.name} <${c.tag}>`, '', clean(c.summary)];
  if (full && c.lead) out.push('', clean(c.lead));
  out.push('', `React: ${c.react ?? 'use the element'} (from @commmerce/ui-react) · Group: ${c.group} · Docs: ${c.docs_url}`);
  const attrs = (c.properties ?? []).filter((p) => p.attribute);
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
  if (c.parts?.length) out.push('', '## Parts', ...c.parts.map((p) => `- <${p.tag}>${p.react ? ` (React ${p.react})` : ''}`));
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

/** Plain-text list of every component, grouped. */
export function componentsText() {
  const groups = new Map();
  for (const c of components()) { if (!groups.has(c.group)) groups.set(c.group, []); groups.get(c.group).push(c); }
  const out = [`# Commmerce UI ${UI_VERSION()} components (${components().length})`, ''];
  for (const [g, list] of groups) out.push(`## ${g}`, ...list.map((c) => `- ${c.name} <${c.tag}>: ${clean(c.summary)}`), '');
  out.push(`Details: commmerce docs <tag or name>. Docs: ${DOCS_BASE}#components`);
  return out.join('\n');
}

/** The agent rules, as init writes them, without the markers. @param {string} stack */
export function rulesText(stack = 'html') {
  return cheatSheet({ version: UI_VERSION(), stack }).split('\n').filter((l) => !l.startsWith(START) && l !== END).join('\n').trim();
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
/** Components whose slug is within 2 edits of the topic. @param {string} t */
const closeBySpelling = (t) => components().map((c) => ({ tag: c.tag, d: distance(t, c.slug) })).filter((x) => x.d <= 2).sort((a, b) => a.d - b.d).slice(0, 5).map((x) => x.tag);

/**
 * Resolves a topic. Returns { topic, kind, text, data }.
 * @param {string} topic @param {{ detail?: string, stack?: string }} [o]
 */
export function docsTopic(topic, { detail = 'brief', stack = 'html' } = {}) {
  if (!DETAILS.includes(detail)) throw new CliError('ERR_USAGE', `--detail must be ${DETAILS.join(' or ')}.`);
  const t = String(topic ?? '').trim();
  if (!t) throw new CliError('ERR_USAGE', `usage: commmerce docs <topic> (${TOPICS.join(', ')}) [--detail brief|full]`);
  if (t.length > 200) throw new CliError('ERR_USAGE', 'The topic is too long.');
  if (t === 'components') return { topic: t, kind: 'components', text: componentsText(), data: components().map((c) => ({ tag: c.tag, name: c.name, group: c.group, summary: c.summary, docs_url: c.docs_url })) };
  if (t === 'rules') return { topic: t, kind: 'rules', text: rulesText(stack), data: { stack, version: UI_VERSION(), text: rulesText(stack) } };
  const c = find(components(), t);
  if (c) return { topic: t, kind: 'component', text: componentText(c, /** @type {any} */ (detail)), data: c };
  let close = search(components(), t, 5).map((x) => x.tag);
  if (!close.length) close = closeBySpelling(t.toLowerCase().replace(/^cm-/, ''));
  throw new CliError('ERR_UNKNOWN_TOPIC', `No docs topic "${t}".${close.length ? ` Closest components: ${close.join(', ')}.` : ''} Topics: a component tag or name, components, rules.`);
}
