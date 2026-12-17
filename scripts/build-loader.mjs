// Builds the hosted loader, packages/ui/dist/commmerce-ui.js (src/autoload.ts), and the files it loads, in dist/chunks/.
// Each on-demand component is its own entry with a fixed name, chunks/<file>.js (no content hash): the loader's map
// names ~100 of them, and random hashes are most of what that map costs in the first load (scripts/check-size.mjs).
// The hosted copies need no hash to bust caches: /commmerceui/v/<version>/ and the docs' /_v/<release>/ folders are
// immutable, so a page never mixes files from two builds. Shared chunks keep their hash.
//   node scripts/build-loader.mjs     (the ui build runs this after gen-autoload.mjs)
import { build } from 'esbuild';
import { rmSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { lazyFiles } from './gen-autoload.mjs';

const ui = join(dirname(fileURLToPath(import.meta.url)), '..', 'packages/ui');
rmSync(join(ui, 'dist/chunks'), { recursive: true, force: true });
await build({
  absWorkingDir: ui,
  entryPoints: [
    { in: 'src/autoload.ts', out: 'commmerce-ui' },
    ...lazyFiles().map((f) => ({ in: `src/components/${f}.ts`, out: `chunks/${f}` })),
  ],
  bundle: true, splitting: true, minify: true, format: 'esm', target: 'es2021',
  outdir: 'dist', chunkNames: 'chunks/[name]-[hash]', logLevel: 'warning', logLimit: 10, // as the esbuild CLI did
});
