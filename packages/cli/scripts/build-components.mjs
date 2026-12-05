// Bundles the component data agents look up (search_components, get_component) into dist/components.json,
// and the guide pages (get_docs) into dist/pages.json (scripts/docs-pages.mjs). components.json is
// the docs' written content (docs/content.js) plus the generated API (packages/ui/dist/custom-elements.json).
// Run after the ui build: `npm run build` at the repo root does both.
import { readFileSync, writeFileSync, mkdirSync, copyFileSync, rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { buildIndex } from '../lib/components-index.mjs';
import { renderDocsPages } from './docs-pages.mjs';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..', '..', '..');
const pkg = join(here, '..');
// docs/content.js has no package.json "type" next to it: load a .mjs copy so Node reads it as an ES module.
const tmp = join(pkg, 'dist', '.content.mjs');
mkdirSync(join(pkg, 'dist'), { recursive: true });
copyFileSync(join(root, 'docs', 'content.js'), tmp);
const { components } = await import(pathToFileURL(tmp).href);
rmSync(tmp);
const cem = JSON.parse(readFileSync(join(root, 'packages', 'ui', 'dist', 'custom-elements.json'), 'utf8'));
const index = buildIndex(components, cem);
const missing = index.filter((c) => !c.properties && !c.slots);
if (missing.length) throw new Error(`cli: no API in custom-elements.json for ${missing.map((c) => c.tag).join(', ')}`);
const { version } = JSON.parse(readFileSync(join(pkg, 'package.json'), 'utf8'));
writeFileSync(join(pkg, 'dist', 'components.json'), JSON.stringify({ version, components: index }));
console.log(`cli: dist/components.json, ${index.length} components (Commmerce UI ${version})`);
// The guide pages (patterns, foundations, get started, apps, releases) as text, for `docs <page>` and get_docs.
const pages = await renderDocsPages(root);
// The design tokens for the DESIGN.md block init writes (lib/design.mjs): name, family, light/dark value and usage note.
const tokens = JSON.parse(readFileSync(join(root, 'packages', 'tokens', 'dist', 'tokens.json'), 'utf8')).tokens
  .filter((t) => !t.deprecated && !(t.usage ?? '').startsWith('Deprecated'))
  .map(({ name, family, value, usage }) => ({ name, family, value, usage }));
writeFileSync(join(pkg, 'dist', 'design.json'), JSON.stringify({ version, tokens }));
console.log(`cli: dist/design.json, ${tokens.length} tokens`);
writeFileSync(join(pkg, 'dist', 'pages.json'), JSON.stringify({ version, pages }));
// Page templates (docs/templates.js) for `add` and get_template.
const tmpT = join(pkg, 'dist', '.templates.mjs');
copyFileSync(join(root, 'docs', 'templates.js'), tmpT);
const { templates } = await import(pathToFileURL(tmpT).href);
rmSync(tmpT);
writeFileSync(join(pkg, 'dist', 'templates.json'), JSON.stringify({ version, templates }));
console.log(`cli: dist/templates.json, ${templates.length} templates`);
console.log(`cli: dist/pages.json, ${pages.length} pages`);
