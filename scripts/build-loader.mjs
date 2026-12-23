// Builds the hosted loader, packages/ui/dist/commmerce-ui.js (src/autoload.ts), and the files it loads, in dist/chunks/.
// Each on-demand component is its own entry with a fixed name inside a folder named for the build:
// chunks/<build>/<file>.js. The loader's map names ~100 of them, and a content hash per file was most of what that map
// cost in the first load (scripts/check-size.mjs); one folder name repeated in every path costs almost nothing compressed.
// <build> is a hash of every file the loader can load (the entries and the shared chunks, which keep their own hash),
// so a build that changes any of them moves them all to a new folder. A loader from an older build (cached, or the
// unversioned /vendor/ copy) never loads a newer component file with a second copy of Lit and the localisation
// registry: it asks for its own build's folder, and gets those files or a 404, which load() reports and retries.
//   node scripts/build-loader.mjs     (the ui build runs this after gen-autoload.mjs)
import { createHash } from 'node:crypto';
import { stripCssCommentsPlugin } from './strip-css-comments.mjs';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { join, dirname, relative } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lazyFiles } from './gen-autoload.mjs';

/** The build's folder name: a hash of every output but the loader (path and bytes), in path order. */
export function buildId(files, loaderPath) {
  const sorted = files.filter((f) => f.path !== loaderPath).sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
  const hash = createHash('sha256');
  for (const f of sorted) { hash.update(f.path); hash.update('\0'); hash.update(f.contents); hash.update('\0'); }
  return hash.digest('hex').slice(0, 10);
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();

async function main() {
  const { build } = await import('esbuild'); // loaded here so the tests can import buildId() without esbuild installed
  const ui = join(dirname(fileURLToPath(import.meta.url)), '..', 'packages/ui');
  const dist = join(ui, 'dist');
  const PLACEHOLDER = 'cmbuild0000';
  rmSync(join(dist, 'chunks'), { recursive: true, force: true });
  const { outputFiles } = await build({
    absWorkingDir: ui,
    entryPoints: [
      { in: 'src/autoload.ts', out: 'commmerce-ui' },
      ...lazyFiles().map((f) => ({ in: `src/components/${f}.ts`, out: `chunks/${PLACEHOLDER}/${f}` })),
    ],
    bundle: true, splitting: true, minify: true, format: 'esm', target: 'es2021',
    outdir: 'dist', chunkNames: 'chunks/[name]-[hash]', logLevel: 'warning', logLimit: 10, // as the esbuild CLI did
    plugins: [stripCssCommentsPlugin(readFileSync)], // comments in component styles stay in the source, not in the hosted files
    write: false,
  });
  // Paths relative to dist/, so the folder name is the same on every machine.
  const rel = (p) => relative(dist, p).split('\\').join('/');
  const id = buildId(outputFiles.map((f) => ({ path: rel(f.path), contents: f.contents })), 'commmerce-ui.js');
  for (const f of outputFiles) {
    const out = f.path.replace(PLACEHOLDER, id);
    mkdirSync(dirname(out), { recursive: true });
    writeFileSync(out, f.text.replaceAll(PLACEHOLDER, id));
  }
}
