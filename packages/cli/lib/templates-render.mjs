// Page templates as code for one stack: the part shared by `commmerce add` / get_template in @commmerce/cli and the
// remote MCP server's get_template. Pure: it reads no files and is handed the templates (dist/templates.json, or
// vendor/templates.json on the docs server). The same file is in the private repo (review-service/lib): keep both
// copies identical.

const DOCS = 'https://commmerce.com/commmerceui';
/** Stacks a template can be written for. Flutter has no web pages: its widgets follow the same layouts by hand. */
export const TEMPLATE_STACKS = ['html', 'react', 'next', 'vue', 'angular', 'svelte'];
const SLUG = /^[a-z][a-z-]{0,39}$/;
/** An Error with a stable code (the CLI's error codes). @param {string} code @param {string} message */
const coded = (code, message) => Object.assign(new Error(message), { code });

/** The list for `add` / get_template with no name. @param {any[]} templates */
export function listTemplatesFrom(templates) {
  return templates.map((t) => ({
    slug: t.slug, name: t.name, use: t.use, examples: t.examples, products_only: !!t.productsOnly, docs: `${DOCS}/#templates--${t.slug}`,
  }));
}

/** A template by slug, or an error (code ERR_UNKNOWN_TEMPLATE) naming the ones there are. @param {any[]} templates @param {string} slug */
export function findTemplateIn(templates, slug) {
  const s = String(slug ?? '').trim().toLowerCase();
  const t = SLUG.test(s) ? templates.find((x) => x.slug === s) : undefined;
  if (!t) throw coded('ERR_UNKNOWN_TEMPLATE', `No template "${String(slug ?? '').slice(0, 40)}". Templates: ${templates.map((x) => x.slug).join(', ')}.`);
  return t;
}

/** @param {string} s @param {number} n */
const indent = (s, n) => s.split('\n').map((l) => (l ? ' '.repeat(n) + l : l)).join('\n');

/**
 * The template's code for one stack, with a header saying where it came from and what to change.
 * @param {any[]} templates @param {string} slug @param {{ stack?: string, version: string }} o
 * @returns {{ slug: string, name: string, stack: string, file: string, code: string, anatomy: string[], docs: string }}
 */
export function renderTemplateFrom(templates, slug, { stack = 'html', version }) {
  const t = findTemplateIn(templates, slug);
  if (stack === 'flutter') throw coded('ERR_UNKNOWN_STACK', `Templates are web pages; Flutter apps build the same layout with commmerce_ui widgets. Read ${DOCS}/#templates--${t.slug} for the layout rules.`);
  if (!TEMPLATE_STACKS.includes(stack)) throw coded('ERR_UNKNOWN_STACK', `unknown --stack "${String(stack).slice(0, 20)}" (use ${TEMPLATE_STACKS.join(', ')}).`);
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
