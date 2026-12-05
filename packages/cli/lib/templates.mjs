// Page templates (docs/templates.js, bundled at build time into dist/templates.json): `commmerce add <template>` writes
// one as a file in the project's stack, and the MCP tool get_template returns the same code. Local only; nothing is sent.
// The rendering is in templates-render.mjs, shared with the remote MCP server.
import { readFileSync } from 'node:fs';
import { CliError } from './errors.mjs';
import { projectRoot, writableTarget, writeAll } from './project.mjs';
import { detectStack } from './init.mjs';
import { TEMPLATE_STACKS, listTemplatesFrom, renderTemplateFrom } from './templates-render.mjs';

export { TEMPLATE_STACKS };

/** @type {{ version: string, templates: any[] } | null} */
let data = null;
export function templatesBundle() {
  data ??= JSON.parse(readFileSync(new URL('../dist/templates.json', import.meta.url), 'utf8'));
  return /** @type {{ version: string, templates: any[] }} */ (data);
}

/** The list for `add` with no name and get_template with no name. */
export const listTemplates = () => listTemplatesFrom(templatesBundle().templates);

/**
 * The template's code for one stack. Errors are CliErrors with the CLI's codes.
 * @param {string} slug @param {{ stack?: string, version: string }} o
 */
export function renderTemplate(slug, o) {
  try { return renderTemplateFrom(templatesBundle().templates, slug, o); }
  catch (e) { const err = /** @type {any} */ (e); throw err.code ? new CliError(err.code, err.message) : e; }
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
