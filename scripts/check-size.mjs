// The JavaScript a page downloads before it shows anything, compressed (gzip -9, close to what the CDN sends):
//   - commmerce-ui.js (the hosted loader) and the chunks it imports statically: the core components;
//   - cdn.js (everything at once), reported for comparison.
// Fails when the loader's first load passes BUDGET, so new components land on demand unless they belong in the core
// (scripts/gen-autoload.mjs, CORE). The docs' performance guidance tells app developers to keep their own first-screen
// JavaScript under 150 KB; the loader has to leave them most of that.
//   node scripts/check-size.mjs          after `npm run build`
//   node scripts/check-size.mjs --json   the numbers as JSON (for the docs)
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { gzipSync } from 'node:zlib';

export const BUDGET_KB = 80;
const dist = join(dirname(fileURLToPath(import.meta.url)), '..', 'packages/ui/dist');
const gz = (f) => gzipSync(readFileSync(f), { level: 9 }).length;
const kb = (n) => Math.round(n / 102.4) / 10;

/** The file and every chunk it imports statically (not `import()`), each once. */
function firstLoad(entry, seen = new Set()) {
  if (seen.has(entry)) return seen;
  seen.add(entry);
  const src = readFileSync(entry, 'utf8');
  for (const m of src.matchAll(/(?:\bfrom\s*|\bimport\s*)["'](\.\.?\/[^"']+)["']/g)) firstLoad(resolve(dirname(entry), m[1]), seen);
  return seen;
}

const loader = [...firstLoad(join(dist, 'commmerce-ui.js'))];
const first = loader.reduce((n, f) => n + gz(f), 0);
// On-demand component files sit in a folder per build (chunks/<build>/, scripts/build-loader.mjs); shared chunks in chunks/.
const chunks = readdirSync(join(dist, 'chunks'), { recursive: true, withFileTypes: true }).filter((d) => d.isFile()).map((d) => join(d.parentPath, d.name));
const onDemand = chunks.filter((f) => !loader.includes(f));
const all = gz(join(dist, 'cdn.js'));
const result = { loaderFirstLoadKB: kb(first), budgetKB: BUDGET_KB, cdnKB: kb(all), onDemandFiles: onDemand.length, onDemandKB: kb(onDemand.reduce((n, f) => n + gz(f), 0)) };

if (process.argv.includes('--json')) { console.log(JSON.stringify(result)); process.exit(0); }
console.log(`commmerce-ui.js first load: ${result.loaderFirstLoadKB} KB compressed (${loader.length} files; budget ${BUDGET_KB} KB)`);
console.log(`on demand: ${onDemand.length} files, ${result.onDemandKB} KB in all; cdn.js (everything): ${result.cdnKB} KB`);
const biggest = onDemand.map((f) => [f.split('/').pop(), gz(f)]).sort((a, b) => b[1] - a[1]).slice(0, 8);
console.log(`largest on demand: ${biggest.map(([f, n]) => `${f.replace(/(-[A-Z0-9]+)?\.js$/, '')} ${kb(n)} KB`).join(', ')}`);
if (first > BUDGET_KB * 1024) {
  console.error(`\ncommmerce-ui.js first load is over budget. Load the new component on demand (leave it out of CORE in scripts/gen-autoload.mjs), or make the core smaller.`);
  process.exit(1);
}
