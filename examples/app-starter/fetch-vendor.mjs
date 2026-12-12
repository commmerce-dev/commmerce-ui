// Downloads one pinned version of the Commmerce UI hosted build into vendor/.
// Pinned files never change; raise VERSION after reading the release notes.
// Every file is checked against vendor-integrity.json (SHA-256 per version) before it is written: a file that doesn't
// match, or a version the manifest doesn't list, stops the download and nothing unchecked lands in vendor/.
// COMMMERCE_UI_CDN points at a mirror of the hosted build (same files, same hashes).
import { mkdir, writeFile, readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';

const VERSION = process.env.COMMMERCE_UI_VERSION || '1.30.2';
const BASE = `${(process.env.COMMMERCE_UI_CDN || 'https://cdn.commmerce.com/commmerceui').replace(/\/+$/, '')}/v/${VERSION}`;
const manifest = JSON.parse(await readFile(new URL('./vendor-integrity.json', import.meta.url), 'utf8'));
const hashes = Object.hasOwn(manifest, VERSION) ? manifest[VERSION] : null;
if (!hashes) {
  console.error(`vendor-integrity.json has no hashes for ${VERSION}; use a listed version (${Object.keys(manifest).join(', ')}) or update the starter.`);
  process.exit(1);
}
const download = async (file) => {
  if (!Object.hasOwn(hashes, file)) throw new Error(`${file}: not listed in vendor-integrity.json for ${VERSION}`);
  const res = await fetch(`${BASE}/${file}`);
  if (!res.ok) throw new Error(`${BASE}/${file}: ${res.status}`);
  const bytes = Buffer.from(await res.arrayBuffer());
  const sum = createHash('sha256').update(bytes).digest('hex');
  if (sum !== hashes[file]) throw new Error(`${BASE}/${file}: SHA-256 ${sum} does not match vendor-integrity.json; not written`);
  return bytes;
};
// Download and check everything first, then write: a bad file leaves vendor/ as it was.
const files = new Map();
for (const file of ['tokens.css', 'cdn.js', 'app-bridge.js', 'fonts.css']) files.set(file, await download(file));
// The Poppins typeface: fonts.css and the font files it points at (fonts/*.woff2, plus the font licence).
const fontFiles = [...files.get('fonts.css').toString().matchAll(/url\(['"]?(fonts\/[\w.-]+)['"]?\)/g)].map((m) => m[1]);
if (fontFiles.length) for (const file of new Set([...fontFiles, 'fonts/OFL.txt'])) files.set(file, await download(file));
await mkdir(new URL('./vendor/fonts/', import.meta.url), { recursive: true });
for (const [file, bytes] of files) {
  await writeFile(new URL(`./vendor/${file}`, import.meta.url), bytes);
  console.log(`vendor/${file} (v${VERSION}, sha256 ok)`);
}
