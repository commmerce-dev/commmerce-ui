// Writes the SHA-256 of every hosted-build file the starters vendor (review R10) into
// examples/app-starter/vendor-integrity.json and examples/app-starter-php/vendor-integrity.json (same content; each
// starter folder stays self-contained). fetch-vendor.mjs / fetch-vendor.php refuse any file whose hash isn't listed.
//
// Run it after `npm run build` for the version being published, before the commit that moves the starters' pinned
// version:   node scripts/vendor-integrity.mjs                (hashes this checkout's build)
//            node scripts/vendor-integrity.mjs --root <dir>   (hashes another checkout's build, e.g. an older tag)
//            node scripts/vendor-integrity.mjs --check        (the two manifests agree; exit 1 if not)
// The build is reproducible: the 1.28.0 entry was made from a rebuild of the v1.28.0 commit and matches the CDN.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const repo = join(dirname(fileURLToPath(import.meta.url)), '..');
export const MANIFESTS = ['examples/app-starter/vendor-integrity.json', 'examples/app-starter-php/vendor-integrity.json'].map((p) => join(repo, p));

// vendor/ name -> file in the build
export function vendorFiles(root) {
  const files = {
    'tokens.css': 'packages/tokens/dist/tokens.css',
    'fonts.css': 'packages/tokens/dist/fonts.css',
    'cdn.js': 'packages/ui/dist/cdn.js',
    'app-bridge.js': 'packages/app-bridge/dist/app-bridge.js',
  };
  for (const f of readdirSync(join(root, 'packages/tokens/dist/fonts')).sort()) files[`fonts/${f}`] = `packages/tokens/dist/fonts/${f}`;
  return files;
}

export function hashBuild(root) {
  const out = {};
  for (const [name, path] of Object.entries(vendorFiles(root))) {
    out[name] = createHash('sha256').update(readFileSync(join(root, path))).digest('hex');
  }
  return out;
}

const read = (p) => (existsSync(p) ? JSON.parse(readFileSync(p, 'utf8')) : {});
const sorted = (o) => Object.fromEntries(Object.keys(o).sort((a, b) => a.localeCompare(b, 'en', { numeric: true })).map((k) => [k, o[k]]));

if (import.meta.url === `file://${process.argv[1]}`) {
  const args = process.argv.slice(2);
  if (args.includes('--check')) {
    const [a, b] = MANIFESTS.map((p) => readFileSync(p, 'utf8'));
    if (a !== b) { console.error('vendor-integrity.json differs between the two starters'); process.exit(1); }
    console.log('vendor-integrity.json: both starters agree');
    process.exit(0);
  }
  const at = args.indexOf('--root');
  const root = at >= 0 ? args[at + 1] : repo;
  const version = JSON.parse(readFileSync(join(root, 'packages/ui/package.json'), 'utf8')).version;
  const merged = sorted({ ...read(MANIFESTS[0]), [version]: hashBuild(root) });
  const text = `${JSON.stringify(merged, null, 2)}\n`;
  for (const p of MANIFESTS) writeFileSync(p, text);
  console.log(`vendor-integrity.json: ${version}, ${Object.keys(merged[version]).length} files`);
}
