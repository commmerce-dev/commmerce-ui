// `commmerce init`: writes a short Commmerce UI cheat sheet for coding agents into the project's AGENTS.md / CLAUDE.md,
// and the system's visual language (colour roles, type, spacing, shape, motion) into DESIGN.md (lib/design.mjs).
// Local only: it sends nothing anywhere. Non-interactive (no prompts), so agents, CI and scripts can run it.
// It only ever replaces its own block between the markers below; the rest of the file is left exactly as it was.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { join } from 'node:path';
import { CliError } from './errors.mjs';
import { projectRoot, writableTarget } from './project.mjs';
import { designSheet } from './design.mjs';

export const START = '<!-- commmerce-ui:start';
export const END = '<!-- commmerce-ui:end -->';
const DOCS = 'https://commmerce.com/commmerceui';

/** init refusals: a CliError with one of the codes in errors.mjs. */
export class InitError extends CliError {
  /** @param {any} code @param {string} message */
  constructor(code, message) { super(code, message); this.name = 'InitError'; }
}

/**
 * Which stack the project uses, from package.json dependencies and pubspec.yaml. Never runs project code.
 * @param {string} dir
 */
export function detectStack(dir) {
  if (existsSync(join(dir, 'pubspec.yaml'))) return 'flutter';
  /** @type {Record<string, string>} */
  let deps = {};
  try {
    const pkg = JSON.parse(readFileSync(join(dir, 'package.json'), 'utf8'));
    deps = { ...pkg.dependencies, ...pkg.devDependencies };
  } catch { return 'html'; }
  if (deps.next) return 'next';
  if (deps.react) return 'react';
  if (deps.vue || deps.nuxt) return 'vue';
  if (deps['@angular/core']) return 'angular';
  if (deps.svelte || deps['@sveltejs/kit']) return 'svelte';
  return 'html';
}

/** @type {Record<string, string>} */
const STACK_LINES = {
  html: `- Plain HTML or server-rendered pages: load the hosted build (pinned version) in \`<head>\` as shown at ${DOCS}/#start--install, then use \`<cm-*>\` elements in markup.`,
  react: `- React: use the wrappers from \`@commmerce/ui-react\` (\`import { Button, TextField } from '@commmerce/ui-react'\`), with \`import '@commmerce/tokens/fonts.css'\` and \`import '@commmerce/tokens/tokens.css'\` once at the entry. Setup: ${DOCS}/#start--install`,
  next: `- Next.js: components are client-only; follow ${DOCS}/#start--frameworks (Next.js section) for the \`'use client'\` wrapper and CSS imports.`,
  vue: `- Vue: treat \`cm-\` tags as custom elements (\`compilerOptions.isCustomElement\`) and bind properties with \`.prop\`; setup in ${DOCS}/#start--frameworks`,
  angular: `- Angular: add \`CUSTOM_ELEMENTS_SCHEMA\` and import \`@commmerce/ui\` once; setup in ${DOCS}/#start--frameworks`,
  svelte: `- Svelte: import \`@commmerce/ui\` once and use \`<cm-*>\` elements directly; setup in ${DOCS}/#start--frameworks`,
  flutter: `- Flutter: use the \`commmerce_ui\` package widgets (\`Cm*\`, e.g. \`CmButton\`, \`CmTextField\`) with \`CmTheme.light()\` / \`CmTheme.dark()\` as the app theme; tokens (\`CmColors\`, \`CmSpace\`, \`CmType\`) come from the package; never hard-code colours or sizes. Setup: ${DOCS}/#start--flutter`,
};

/**
 * The block written into AGENTS.md / CLAUDE.md.
 * @param {{ version: string, stack: string }} o
 */
export function cheatSheet({ version, stack }) {
  const web = stack !== 'flutter';
  return `${START} v${version}: written by \`npx @commmerce/cli init\`. Run it again to update; edit outside these markers. -->
## Commmerce UI

This project uses Commmerce UI, the Commmerce design system${web ? ' (web components named `cm-*`, design tokens named `--cm-*`)' : ''}. Docs: ${DOCS}/

${STACK_LINES[stack] ?? STACK_LINES.html}
${web ? `- Start every new page from a template: \`npx @commmerce/cli add <list|detail|form|settings|dashboard|wizard>\` (MCP tool \`get_template\`) writes a complete page with the standard layout. Keep the layout; change the content.
` : ''}- Look components up before writing UI: run \`npx @commmerce/cli mcp\` as an MCP server (tools \`search_components\`, \`get_component\`, \`get_docs\`), or \`npx @commmerce/cli docs <component>\` in a terminal, or read ${DOCS}/#components. Before a whole screen, read its pattern (\`npx @commmerce/cli docs patterns\` lists them: lists, record pages, confirm delete, unsaved changes, search and filter). Use a Commmerce UI component wherever one exists; don't rebuild buttons, fields, selects, menus, dialogs, tables or tabs with native elements or custom CSS.
- Style only with tokens: no hex colours, no font sizes or spacing off the scale. Spacing is a 4px grid (4, 8, 12, 16, 20, 24, 32, 40, 48, 64); text is 12, 13, 14, 16, 18, 20, 24 or 30px, 14 for UI text, nothing under 12. Use the Commmerce palette only.
- Flat and plain: no gradients, no glows or text shadows, no card inside a card (inside a card, group with a \`bg-inset\` panel, a divider or a subheading), and icons from Commmerce UI${web ? ' (`cm-icon`)' : ' (`CmIcon`)'}, never emoji. Every icon comes from the Commmerce UI icon library: never paste an SVG or import another icon set; if an icon is missing, add it to the library (free and open licence only; DESIGN.md, Icons). The same thing has the same name and icon in every product (DESIGN.md, Shared names)${web ? ', and universal search opens with `/` everywhere' : ''}.
- Sentence case for every label, title and button. Write short, plain words.
- The look (colour roles with light and dark values, type, spacing, shape, motion, voice) is in DESIGN.md, written by init next to this file. Read it before designing a screen.${web ? ' If the project sets `data-cm-look="v2"`, its "Rules for agents in the v2 look" (layout, colour, controls, phones, review) are binding.' : ''}
- Every screen must work at 320px wide with no sideways scroll, and by keyboard alone.
- Forms: browser validation is only for the user's convenience. Check every value again on the server.
${web ? `- Tables: in a \`<table>\` you write inside \`cm-data-table\`, set every column up. \`<th data-type="date|numeric|money">\` for dates and numbers (they never wrap), \`<div data-lines="2">\` around names and titles (comments 3 or 4, emails and IDs 1) so one long value can't squeeze the other columns to one word per line, and "—" for a missing value. Leave out a column that is blank in every row.
` : ''}- Look at every screen with real data before calling it done: the longest names and comments, missing values, hundreds of rows. Numbers shown together must add up (a total and its parts). Test, demo or scanner junk must not show as if it were real.
- Before you finish a screen, run \`npx @commmerce/cli check http://localhost:<port>/<path>\` and fix every blocker and major finding (needs Playwright: \`npm install --save-dev playwright && npx playwright install chromium\`).
- Check the whole project with \`npx @commmerce/cli doctor\` (versions, tokens and fonts loaded, CSS on the scale). Upgrade all Commmerce UI packages together: \`npx @commmerce/cli@latest upgrade --apply\`.
- Need a component that doesn't exist, or found a bug? \`npx @commmerce/cli request-component\` / \`feedback\` (private; needs a free key from ${DOCS}/#apps--key). Agents: ${DOCS}/#start--ai
${END}`;
}

/** Whether a target gets the DESIGN.md block (by file name) rather than the agent cheat sheet. */
export const isDesignFile = (file) => /(^|[\\/])DESIGN\.md$/i.test(file);

/**
 * The block written into DESIGN.md, between the same markers as the cheat sheet.
 * @param {{ version: string, stack: string, tokens?: any[] }} o
 */
export function designBlock({ version, stack, tokens }) {
  return `${START} v${version}: written by \`npx @commmerce/cli init\`. Run it again to update; edit outside these markers. -->
${designSheet({ version, stack, tokens }).trimEnd()}
${END}`;
}

/**
 * Replaces the marked block in `text`, or appends it. Refuses a file whose markers are broken.
 * @param {string} text @param {string} block
 * @returns {{ text: string, action: 'added' | 'updated' | 'unchanged' }}
 */
export function upsertBlock(text, block) {
  const starts = text.split(START).length - 1;
  const ends = text.split(END).length - 1;
  if (starts === 0 && ends === 0) {
    const sep = text.length === 0 ? '' : text.endsWith('\n\n') ? '' : text.endsWith('\n') ? '\n' : '\n\n';
    return { text: `${text}${sep}${block}\n`, action: 'added' };
  }
  const a = text.indexOf(START);
  const b = text.indexOf(END);
  if (starts !== 1 || ends !== 1 || b < a) throw new InitError('ERR_MARKERS', 'the Commmerce UI markers in this file are broken (a start without an end, or more than one block). Fix or remove them by hand, then run init again.');
  const next = text.slice(0, a) + block + text.slice(b + END.length);
  return { text: next, action: next === text ? 'unchanged' : 'updated' };
}

/**
 * A target path must be inside the project, and a regular file (or not exist yet). Symlinks are refused, so init can
 * never write outside the project through one.
 * @param {string} dir @param {string} file
 */
function safeTarget(dir, file) {
  if (!/\.md$/i.test(file)) throw new InitError('ERR_NOT_MARKDOWN', `${file}: init only writes Markdown files (.md).`);
  try { return writableTarget(dir, file); } catch (e) { throw new InitError(/** @type {any} */ (e).code, `${/** @type {any} */ (e).message}`.replace('the CLI only writes', 'init only writes')); }
}

/**
 * Plans (and, unless dryRun, writes) the cheat sheet and the design block. Default targets: every existing AGENTS.md /
 * CLAUDE.md in the project root (if neither exists, a new AGENTS.md), and DESIGN.md. With `files`, only those; a file
 * named DESIGN.md gets the design block, any other the cheat sheet.
 * @param {{ dir?: string, files?: string[], version: string, stack?: string, dryRun?: boolean, tokens?: any[] }} o
 */
export function runInit({ dir = process.cwd(), files, version, stack, dryRun = false, tokens }) {
  let root;
  try { root = projectRoot(dir); } catch (e) { throw new InitError('ERR_NO_DIR', /** @type {any} */ (e).message); }
  const useStack = stack ?? detectStack(root);
  if (!STACK_LINES[useStack]) throw new InitError('ERR_UNKNOWN_STACK', `unknown --stack "${useStack}" (use ${Object.keys(STACK_LINES).join(', ')}).`);
  const block = cheatSheet({ version, stack: useStack });
  let targets = files?.length ? files : ['AGENTS.md', 'CLAUDE.md'].filter((f) => existsSync(join(root, f)));
  if (!targets.length) targets = ['AGENTS.md'];
  if (!files?.length) targets.push('DESIGN.md');
  /** @type {string | undefined} */
  let design;
  const blockFor = (f) => (isDesignFile(f) ? (design ??= designBlock({ version, stack: useStack, tokens })) : block);
  // Check every target before writing any, so a refusal leaves the project untouched.
  const planned = targets.map((f) => {
    const t = safeTarget(root, f);
    const before = t.exists ? readFileSync(t.full, 'utf8') : '';
    return { ...t, ...upsertBlock(before, blockFor(f)), created: !t.exists };
  });
  if (!dryRun) for (const p of planned) if (p.action !== 'unchanged') writeFileSync(p.full, p.text);
  const claudeHint = !files?.length && !planned.some((p) => /(^|\/)CLAUDE\.md$/i.test(p.rel))
    ? 'Claude Code reads CLAUDE.md: add the line @AGENTS.md to it, or run init again with --file CLAUDE.md.' : undefined;
  return {
    stack: useStack, version, dryRun,
    files: planned.map((p) => ({ file: p.rel, action: p.created && p.action === 'added' ? 'created' : p.action })),
    block, ...(design && { design }), hint: claudeHint,
  };
}
