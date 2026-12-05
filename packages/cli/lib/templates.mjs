// Page templates (docs/templates.js, bundled at build time into dist/templates.json): `commmerce add <template>` writes
// one as a file in the project's stack, and the MCP tool get_template returns the same code. Local only; nothing is sent.
import { readFileSync } from 'node:fs';
import { CliError } from './errors.mjs';
import { projectRoot, writableTarget, writeAll } from './project.mjs';
import { detectStack } from './init.mjs';

const DOCS = 'https://commmerce.com/commmerceui';
/** Stacks a template can be written for. Flutter has no web pages: its widgets follow the same layouts by hand. */
export const TEMPLATE_STACKS = ['html', 'react', 'next', 'vue', 'angular', 'svelte'];
const SLUG = /^[a-z][a-z-]{0,39}$/;

/** @type {{ version: string, templates: any[] } | null} */
let data = null;
export function templatesBundle() {
  data ??= JSON.parse(readFileSync(new URL('../dist/templates.json', import.meta.url), 'utf8'));
  return /** @type {{ version: string, templates: any[] }} */ (data);
}

/** The list for `add` with no name and get_template with no name. */
export function listTemplates() {
  return templatesBundle().templates.map((t) => ({
    slug: t.slug, name: t.name, use: t.use, examples: t.examples, products_only: !!t.productsOnly, docs: `${DOCS}/#templates--${t.slug}`,
  }));
}

/** A template by slug, or a CliError naming the ones there are. @param {string} slug */
export function findTemplateOrFail(slug) {
  const s = String(slug ?? '').trim().toLowerCase();
  const t = SLUG.test(s) ? templatesBundle().templates.find((x) => x.slug === s) : undefined;
  if (!t) throw new CliError('ERR_UNKNOWN_TEMPLATE', `No template "${String(slug).slice(0, 40)}". Templates: ${templatesBundle().templates.map((x) => x.slug).join(', ')}.`);
  return t;
}

const indent = (s, n) => s.split('\n').map((l) => (l ? ' '.repeat(n) + l : l)).join('\n');

/**
 * The template's code for one stack, with a header saying where it came from and what to change.
 * @param {string} slug @param {{ stack?: string, version: string }} o
 * @returns {{ slug: string, name: string, stack: string, file: string, code: string, anatomy: string[], docs: string }}
 */
export function renderTemplate(slug, { stack = 'html', version }) {
  const t = findTemplateOrFail(slug);
  if (stack === 'flutter') throw new CliError('ERR_UNKNOWN_STACK', `Templates are web pages; Flutter apps build the same layout with commmerce_ui widgets. Read ${DOCS}/#templates--${t.slug} for the layout rules.`);
  if (!TEMPLATE_STACKS.includes(stack)) throw new CliError('ERR_UNKNOWN_STACK', `unknown --stack "${String(stack).slice(0, 20)}" (use ${TEMPLATE_STACKS.join(', ')}).`);
  const docs = `${DOCS}/#templates--${t.slug}`;
  const about = `Commmerce UI ${version} template "${t.slug}" (${t.name}): ${t.use} Keep the layout; change the content. Rules: ${docs}`;
  const cdn = `https://cdn.commmerce.com/commmerceui/v/${version}`;
  let file, code;
  if (stack === 'react' || stack === 'next') {
    file = `${t.component}.jsx`;
    code = `${stack === 'next' ? "'use client';\n\n" : ''}// ${about}\n${t.productsOnly ? '' : '// Inside the Commmerce admin the admin draws the header and menu; in a Commmerce product, wrap the page in the admin frame (`commmerce add shell`).\n'}// Needs: npm install @commmerce/ui-react @commmerce/tokens, and once in your app: import '@commmerce/tokens/fonts.css'; import '@commmerce/tokens/tokens.css';\n${t.react}\n`;
  } else if (stack === 'html') {
    file = `${t.file}.html`;
    code = `<!doctype html>
<!-- ${about} -->
<html lang="en-IN">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">
  <title>${t.name}</title>
  <link rel="stylesheet" href="${cdn}/fonts.css">
  <link rel="stylesheet" href="${cdn}/tokens.css">
  <script type="module" src="${cdn}/commmerce-ui.js"></script>
  <style>body { margin: 0; background: var(--cm-bg-page); }</style>
</head>
<body>
${indent(t.html, 2)}
${t.script ? indent(t.script, 2) + '\n' : ''}</body>
</html>
`;
  } else {
    // Vue, Angular and Svelte use the cm-* elements directly: the markup goes in a component's template as it is.
    file = `${t.file}.html`;
    code = `<!-- ${about} -->
<!-- ${stack}: paste this markup into a component's template (set-up: ${DOCS}/#start--frameworks). Bind properties the
     framework's way, and do what the script at the end does in your component's code. -->
${t.html}
${t.script ? `<!-- Behaviour, as plain JavaScript:\n${t.script.replace(/--/g, '- -')}\n-->\n` : ''}`;
  }
  return { slug: t.slug, name: t.name, stack, file, code, anatomy: t.anatomy, docs };
}

/**
 * `commmerce add <template>`: writes the template into the project. Refuses to overwrite a file unless `force`, to write
 * outside the project, through a symbolic link, or into a folder that doesn't exist.
 * @param {{ slug: string, dir?: string, stack?: string, out?: string, force?: boolean, dryRun?: boolean, version: string }} o
 */
export function runAdd({ slug, dir = process.cwd(), stack, out, force = false, dryRun = false, version }) {
  const root = projectRoot(dir);
  const useStack = stack ?? detectStack(root);
  const r = renderTemplate(slug, { stack: useStack, version });
  if (out && !/\.(html?|jsx|tsx|vue|svelte)$/i.test(out)) throw new CliError('ERR_USAGE', `${String(out).slice(0, 80)}: write a template to a .html, .jsx, .tsx, .vue or .svelte file.`);
  const target = writableTarget(root, out ?? r.file);
  if (target.exists && !force) throw new CliError('ERR_EXISTS', `${target.rel} already exists. Choose another name with --out, or pass --force to replace it.`);
  if (!dryRun) writeAll([{ full: target.full, text: r.code }]);
  return { ...r, file: target.rel, action: dryRun ? 'dry-run' : target.exists ? 'replaced' : 'created' };
}
