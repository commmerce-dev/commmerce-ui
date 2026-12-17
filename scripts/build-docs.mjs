// Copies built packages into docs/vendor so the docs site is static and self-contained.
import { cpSync, readFileSync, writeFileSync } from 'node:fs';
import { buildVendor, loaderBuildId } from './keep-previous-chunks.mjs';
import { execFileSync } from 'node:child_process';
// Fail the build if the docs content has a syntax error or a component entry is missing a field.
const { components } = await import('../docs/content.js');
for (const c of components) for (const k of ['slug', 'tag', 'name', 'group', 'summary']) {
  if (typeof c[k] !== 'string' || !c[k]) throw new Error(`docs/content.js: ${c.slug ?? '?'} has no ${k}`);
}
// The release notes are a JavaScript template string that app.js imports: one stray backtick (e.g. a commit title with
// `code` in it) makes the module fail to parse and the whole docs site stop rendering (happened with 1.21.4). Importing it
// here fails the build, and so the deploy, instead.
const { releaseNotes } = await import('../docs/releases.js');
if (typeof releaseNotes !== 'string' || !releaseNotes.includes('<h2 id="v')) throw new Error('docs/releases.js: releaseNotes is missing or has no release heading');
const v = 'docs/vendor';
// The previous build's loader files, kept for one release: a cached older /vendor/commmerce-ui.js still loads them.
// chunks/kept.json records them, so a repeated build with the same build id keeps them too (scripts/keep-previous-chunks.mjs).
const nextBuild = loaderBuildId(readFileSync('packages/ui/dist/commmerce-ui.js', 'utf8'));
if (!nextBuild) throw new Error('docs: packages/ui/dist/commmerce-ui.js has no chunks/<build>/ folder. Run npm run build.');
// Everything below is written into a sibling folder (docs/vendor.next) and renamed into place at the end, after the
// previous build's files are restored there: a step that fails leaves the old docs/vendor, with its chunks/kept.json and
// kept folder, as it was (review fix4).
let VERSION; // set inside, logged at the end
const { kept, manifest } = await buildVendor(v, nextBuild, async (out) => {
  const copy = (from, to) => cpSync(from, `${out}/${to}`, { recursive: true });
  copy('packages/tokens/dist/tokens.css', 'tokens.css');
  copy('packages/tokens/dist/fonts.css', 'fonts.css');
  copy('packages/tokens/dist/fonts', 'fonts'); // self-hosted Poppins: fonts.css points at fonts/*.woff2
  copy('packages/tokens/dist/tokens.json', 'tokens.json');
  copy('packages/ui/dist/cdn.js', 'cdn.js');
  copy('packages/ui/dist/commmerce-ui.js', 'commmerce-ui.js'); // the loader: core components now, the rest on demand
  copy('packages/ui/dist/chunks', 'chunks');
  copy('packages/ui/dist/custom-elements.json', 'custom-elements.json');
  copy('packages/app-bridge/dist/app-bridge.js', 'app-bridge.js');
  copy('LICENSE.md', 'LICENSE.txt'); // .txt so the server shows it instead of downloading it
  copy('THIRD_PARTY_NOTICES.txt', 'THIRD_PARTY_NOTICES.txt');
  copy('packages/icons/dist/index.js', 'icons/index.js');
  copy('packages/icons/dist/svg', 'icons/svg');
  // The app starter, so developers outside this (private) repo can download it from the docs.
  // docs/starters.js lists its files (and the PHP starter's) for both this copy and the docs tables.
  const { FRAMEWORK_STARTERS, STARTER_FILES, STARTER_PHP_FILES } = await import('../docs/starters.js');
  for (const [f] of STARTER_FILES) copy(`examples/app-starter/${f}`, `app-starter/${f}`);
  // The React starter: source files only (no node_modules/ or dist/). package-lock.json keeps `npm ci` reproducible.
  for (const f of ['README.md', 'package.json', 'package-lock.json', 'index.html', 'vite.config.mjs', 'playwright.config.js', '.gitignore',
    'src/main.jsx', 'src/App.jsx', 'src/ProductPanel.jsx', 'src/notify.js', 'src/data.js', 'src/app.css', 'tests/app.spec.js']) {
    copy(`examples/react-starter/${f}`, `react-starter/${f}`);
  }
  // The Vue, Angular, Svelte and Next.js starters, the same way. docs/starters.js lists their files (the docs link them).
  for (const s of FRAMEWORK_STARTERS) for (const [f] of s.files) copy(`examples/${s.dir}/${f}`, `${s.dir}/${f}`);
  for (const [f] of STARTER_PHP_FILES) copy(`examples/app-starter-php/${f}`, `app-starter-php/${f}`);
  // One version for every published package, and the newest release note must be for that version.
  // This is what keeps the hosted build's /v/<version>/ addresses moving forward with each release.
  const pkgs = ['tokens', 'icons', 'ui', 'ui-react', 'app-bridge', 'cli', 'review'].map((n) => JSON.parse(readFileSync(`packages/${n}/package.json`, 'utf8')));
  VERSION = pkgs[0].version;
  const mismatch = pkgs.filter((p) => p.version !== VERSION).map((p) => `${p.name}@${p.version}`);
  if (mismatch.length) throw new Error(`docs: package versions differ from ${VERSION}: ${mismatch.join(', ')}`);
  // The Flutter package shares the number (compatibility policy).
  const flutterVersion = readFileSync('flutter/commmerce_ui/pubspec.yaml', 'utf8').match(/^version:\s*(\S+)/m)?.[1];
  if (flutterVersion !== VERSION) throw new Error(`docs: flutter/commmerce_ui/pubspec.yaml is ${flutterVersion}, packages are ${VERSION}. Set the same version.`);
  // Heading ids are the version with dots as dashes: v0-9-0, v1-0-0-rc-1.
  const topId = readFileSync('docs/releases.js', 'utf8').match(/<h2 id="v(\d[\w-]*)"/)?.[1];
  const top = topId?.replace(/-/g, '.');
  if (topId !== VERSION.replace(/\./g, '-')) throw new Error(`docs: newest release note is v${top} but packages are ${VERSION}. Add a release note (docs/releases.js) or bump the versions.`);
  // The loader's first load and cdn.js, compressed, for the docs' performance guidance (scripts/check-size.mjs).
  const SIZES = JSON.parse(execFileSync(process.execPath, ['scripts/check-size.mjs', '--json'], { encoding: 'utf8' }));
  writeFileSync(`${out}/version.js`, `// generated by scripts/build-docs.mjs\nexport const VERSION = '${VERSION}';\nexport const LOADER_KB = ${Math.round(SIZES.loaderFirstLoadKB)}, CDN_KB = ${Math.round(SIZES.cdnKB)};\n`);

  // llms.txt (https://llmstxt.org): a plain map of the docs for coding agents. The deploy serves it at /commmerceui/llms.txt.
  const SITE = 'https://commmerce.com/commmerceui/';
  const route = (path) => `${SITE}#${path.replace(/^\//, '').replace(/\//g, '--')}`;
  const oneLine = (s) => s.replace(/<[^>]+>/g, '').replace(/`/g, '').replace(/\s+/g, ' ').trim();
  writeFileSync(`${out}/llms.txt`, `# Commmerce UI

> Commmerce UI ${VERSION} is the design system for the Commmerce admin and the apps that run inside it: web components named cm-* (any framework, plus React wrappers), design tokens named --cm-*, icons, App Bridge for apps embedded in the admin, and a Flutter package.

Rules for agents: use a cm-* component wherever one exists; style only with --cm-* tokens (4px spacing grid; text 12-30px, 14 for UI text; no hex colours); sentence case; every screen works at 320px and by keyboard; validate every form value again on the server. Set a project up with \`npx @commmerce/cli init\`, look components up with the MCP server (\`npx @commmerce/cli mcp\`: search_components, get_component, get_docs) or as text (\`npx @commmerce/cli docs <component>\`; \`docs patterns\` and \`docs pages\` list the patterns and guides), check pages with \`npx @commmerce/cli check <url>\` and the whole project with \`npx @commmerce/cli doctor\`, and upgrade with \`npx @commmerce/cli@latest upgrade --apply\`. Every command takes --envelope for one JSON result; \`npx @commmerce/cli manifest\` lists commands and error codes.

## Start
- [Working with AI](${route('/start/ai')}): set up your coding agent (init, MCP server, checks)
- [Quickstart](${route('/start')}): the hosted build in one HTML file
- [Install and frameworks](${route('/start/install')}): npm packages, React
- [Vue, Angular, Svelte, Next.js](${route('/start/frameworks')})
- [Themes and tokens](${route('/start/themes')})
- [Flutter](${route('/start/flutter')})
- [Scale](${route('/foundations/scale')}): spacing, type, control heights, radius
- [Tokens](${route('/foundations/tokens')})
- [Apps in the admin](${route('/apps')}) and [App Bridge](${route('/apps/app-bridge')})
- [Review with your agent](${route('/apps/review')}): private reviews, keys, CLI and MCP tools

## Components
${components.map((c) => `- [${c.name}](${route(`/components/${c.slug}`)}): \`<${c.tag}>\`. ${oneLine(c.summary)}`).join('\n')}

## Optional
- [llms-full.txt](${SITE}llms-full.txt): every component and guide page below as plain text, in one file (large)
- [Patterns](${route('/patterns')})
- [Release notes](${route('/releases')})
- [Versioning and stability](${route('/releases/stability')})
`);

  // llms-full.txt: the same docs as text in one file, from the CLI's bundled data (the CLI build renders the guide pages
  // from app.js, so this matches the site). pages.json is also served for the remote MCP server's get_docs.
  const { componentText, pageText } = await import('../packages/cli/lib/docs.mjs');
  const { components: cliComponents } = await import('../packages/cli/lib/components.mjs');
  const { pages: cliPages } = await import('../packages/cli/lib/pages.mjs');
  copy('packages/cli/dist/pages.json', 'pages.json');
  // The page templates, served for the remote MCP server's get_template.
  copy('packages/cli/dist/templates.json', 'templates.json');
  writeFileSync(`${out}/llms-full.txt`, [
    `# Commmerce UI ${VERSION}: full docs as text\n\n> Every component (API, examples, rules) and every guide page (get started, apps, patterns, foundations, releases) of ${SITE}. Map: ${SITE}llms.txt. The same text is in the CLI (npx @commmerce/cli docs <topic>) and the MCP tools get_component and get_docs.`,
    ...cliPages().filter((p) => p.path !== '/releases').map((p) => pageText(p, 'full')),
    ...cliComponents().map((c) => componentText(c, 'full')),
    `# Release notes\n\nSee ${route('/releases')} (not included here: it grows with every release).`,
  ].join('\n\n---\n\n'));
});
if (kept) console.log(`docs: kept ${kept} files of the previous build (${manifest.previous?.build}) in ${v}/chunks for cached loaders`);

// docs/index.html is page content only: claude.ai adds the document skeleton when it is published.
// dev.html wraps it the same way for local testing (standards mode, same as hosted).
const body = readFileSync('docs/index.html', 'utf8');
writeFileSync('docs/dev.html', `<!doctype html>\n<html lang="en">\n<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover"><meta name="robots" content="noindex">\n${body}\n</html>\n`);
console.log(`docs: v${VERSION}, vendor files copied, dev.html written`);
