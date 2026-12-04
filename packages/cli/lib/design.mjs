// The DESIGN.md block `commmerce init` writes: Commmerce UI's visual language, for design and coding agents that read
// a project's DESIGN.md (Google Stitch, Hallmark, Claude and others) before they draw or build a screen. Colour roles,
// type, spacing, shape, elevation and motion come from the bundled tokens (dist/design.json, copied from
// @commmerce/tokens at build time), so every value and usage note matches this version.
import { readFileSync } from 'node:fs';

const DOCS = 'https://commmerce.com/commmerceui';

/** @typedef {{ name: string, family: string, value: any, usage?: string }} Token */

/** @type {{ version: string, tokens: Token[] } | undefined} */
let data;
/** The bundled tokens (dist/design.json). */
export function designTokens() {
  data ??= JSON.parse(readFileSync(new URL('../dist/design.json', import.meta.url), 'utf8'));
  return /** @type {{ version: string, tokens: Token[] }} */ (data);
}

// The colour roles a screen is built from, grouped as a designer reads them. Every other colour token is for one
// component's own parts (navigation badge, toggle track, avatar) and comes with that component.
/** @type {Array<[string, string[]]>} */
const ROLES = [
  ['Brand and actions', ['action-primary', 'action-primary-text', 'action-primary-hover', 'accent', 'accent-text', 'accent-soft', 'count-bg']],
  ['Surfaces', ['bg-page', 'bg-surface', 'bg-inset', 'bg-hover', 'bg-dashboard', 'overlay']],
  ['Text', ['text-default', 'text-tertiary', 'text-secondary', 'text-attention', 'text-on-dark']],
  ['Lines', ['border-subtle', 'border-input', 'border-strong']],
  ['Status', ['text-critical', 'bg-critical', 'text-success', 'bg-success-soft', 'text-information', 'bg-information-soft', 'bg-attention']],
  ['Charts (marks only, never text)', ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5', 'chart-6', 'chart-7', 'chart-8']],
];
const TYPE = ['type-heading-lg', 'type-heading-md', 'type-heading-section', 'type-heading-sm', 'type-body-lg', 'type-body-md', 'type-body-sm', 'type-label', 'type-body-xs'];

const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
// Usage notes keep what a designer needs (where it goes, what pairs with it, contrast) and drop the system's own
// history: Figma provenance, "since 1.x", "owner standard", "was …".
const HISTORY = /Figma|The file's|\bsince \d|owner standard|\bwas [\w-]+|\b[A-Z][a-z]+ page:/i;
export const usageText = (s) => cell(String(s ?? '')
  .replace(/\s*\((?:[^()]|\([^()]*\))*\)/g, (m) => (HISTORY.test(m) ? '' : m))
  .split(/(?<=[.;])\s+/)
  .filter((x) => !HISTORY.test(x))
  .join(' ')
  .replace(/\s+([.,;:])/g, '$1'));
/** A themed value ({light, dark}, possibly an alias like {border-strong}) as "light / dark" hex. */
function themed(byName, value, depth = 0) {
  const one = (v) => {
    const m = typeof v === 'string' && v.match(/^\{([^}]+)\}$/);
    if (m && depth < 5) { const t = byName.get(m[1]); return t ? themed(byName, t.value, depth + 1) : v; }
    return v;
  };
  if (typeof value === 'string') return one(value);
  const light = one(value.light);
  const dark = one(value.dark ?? value.light);
  const pick = (s, i) => (typeof s === 'string' && s.includes(' / ') ? s.split(' / ')[i] : s);
  return pick(light, 0) === pick(dark, 1) ? pick(light, 0) : `${pick(light, 0)} / ${pick(dark, 1)}`;
}

/**
 * The block written into DESIGN.md. Markers are added by init (the same ones as the agent cheat sheet).
 * @param {{ version: string, stack: string, tokens?: Token[] }} o
 */
export function designSheet({ version, stack, tokens = designTokens().tokens }) {
  const byName = new Map(tokens.map((t) => [t.name, t]));
  const web = stack !== 'flutter';
  const ref = (name) => (web ? `\`--cm-${name}\`` : `\`${name}\``);
  const get = (name) => { const t = byName.get(name); if (!t) throw new Error(`design: no token ${name}`); return t; };
  const list = (family) => tokens.filter((t) => t.family === family && !/deprecated/i.test(t.usage ?? ''));

  const colours = ROLES.filter(([, names]) => names.some((n) => byName.has(n))).map(([title, names]) => [
    `### ${title}`, '', '| Role | Light / dark | Use |', '| --- | --- | --- |',
    ...names.filter((n) => byName.has(n)).map((n) => `| ${ref(n)} | ${cell(themed(byName, get(n).value))} | ${usageText(get(n).usage)} |`), '',
  ].join('\n')).join('\n');
  const type = TYPE.filter((n) => byName.has(n)).map((n) => {
    const v = get(n).value;
    return `| ${ref(n)} | ${v.fontSize} / ${v.lineHeight}, ${v.fontWeight} | ${usageText(get(n).usage)} |`;
  }).join('\n');
  const rows = (family) => list(family).map((t) => `| ${ref(t.name)} | ${cell(t.value)} | ${usageText(t.usage)} |`).join('\n');

  return `# Design: Commmerce UI

This product is built with Commmerce UI ${version}, the Commmerce design system. This file describes how its screens
look and feel, for designers and for design and coding agents. Use these roles and values; never invent colours, sizes
or fonts. Components and usage: ${DOCS}/

## Look and feel

- A calm, dense, work-first admin: black and white, flat surfaces, one font, colour only where it means something.
- Black is the brand. Primary buttons are black with white text (they invert in dark mode). Commmerce neon green
  (${ref('accent')}) is a small highlight beside black, never a large fill or a text colour on white.
- Cards are flat: white on a light grey page, a 1px ${ref('border-subtle')} line, no shadow. Shadows are only for things
  that float above the page (menus, popovers, modals, side panels, toasts).
- Every fill is one flat colour: no gradients, no glows (no coloured or blurred shadows besides the elevation
  tokens, no text shadows).
- A card never goes inside another card. Inside a card, group with a ${ref('bg-inset')} panel, a divider or a
  subheading.
- Icons are Commmerce UI icons${web ? ' (`cm-icon`)' : ' (`CmIcon`)'}, never emoji: emoji look different on every system, can't take the
  text colour, and screen readers read out their names.
- Status colours (critical, success, information, attention) carry meaning only, always with a word or icon, never as
  decoration.
- Light and dark themes are both first-class; every role below has a value for each.

## Colour roles

${colours}
## Type

One family: ${cell(get('font-sans').value)}, in both looks${web ? ' (Commmerce products set `data-cm-look="refined"` on `<html>`: neutral greys and Commmerce blue counts; the same tokens)' : ''}. UI text is 14px; nothing is smaller than 12px. Headings are semibold (600);
body text is regular. Sentence case everywhere: no all-caps labels, no letter-spaced capitals. Numbers in tables and
counts use tabular figures. Headings balance their lines.

| Style | Size / line, weight | Use |
| --- | --- | --- |
${type}

## Spacing and size

A 4px grid. Fields are 40px tall (44px on touch screens), buttons 36px, slim buttons and filter fields 32px. Page
padding is 24px (16px on phones); pages are at most 1600px wide; 24px between sections. Screens work from 320px wide.

| Token | Value | Use |
| --- | --- | --- |
${rows('spacing')}

## Shape and elevation

| Token | Value | Use |
| --- | --- | --- |
${rows('radius')}
${rows('shadow')}

## Motion

Short and functional: hover and press ${cell(get('duration-fast').value)}, opening and closing ${cell(get('duration-base').value)}, one easing
(${cell(get('easing-standard').value)}). Animate colour, opacity and transform; never layout (width, height or
position), except a progress bar's length. Hover effects apply only on devices that can hover. Under reduced motion,
transitions are turned off.

## Voice

Short, plain words in sentence case. Buttons name the action with a verb ("Delete product", never "OK"), and the same
verb is kept through a flow. Errors say what to do ("Enter a price above 0", not "Invalid input"). No exclamation marks.

## Never

- Colours, fonts or sizes that are not tokens.
- Shadows on cards; glows, coloured shadows or text shadows.
- Gradients (a fill is one token colour).
- A card inside a card.
- Emoji as icons.
- Scrollbars drawn on scroll areas (they scroll, but no bar is shown).
- All-caps or letter-spaced labels; text under 12px.
- Rebuilding a component that exists (buttons, fields, selects, menus, dialogs, tables, tabs).
`;
}
