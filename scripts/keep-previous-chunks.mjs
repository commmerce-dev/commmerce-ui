// The docs build recopies docs/vendor. A browser with the previous /vendor/commmerce-ui.js cached still asks for that
// build's on-demand files (chunks/<build>/<file>.js and the shared chunks they import), so the build keeps them for one
// release: the files the previous loader reaches, and nothing older (review C5). Used by scripts/build-docs.mjs.
//
// What is kept is written to a manifest, chunks/kept.json (review fix3): { build, previous: { build, files } }. A docs
// build with the same build id (a docs edit, a retry) keeps the same previous build instead of treating its own loader
// as "previous"; the kept folder is dropped only when the build id changes a second time.
import { existsSync, readFileSync, readdirSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';

export const MANIFEST = 'chunks/kept.json';

/** The build id of a loader: the folder its on-demand files are in (./chunks/<build>/<file>.js), or null. */
export function loaderBuildId(text) {
  return text.match(/["']\.\/chunks\/([0-9A-Za-z_-]+)\/[^"'\s]+\.js["']/)?.[1] ?? null;
}

/** Paths (relative to `vendorDir`, under chunks/) of every file the loader in `vendorDir` imports, directly or not. */
export function previousLoaderFiles(vendorDir, loader = 'commmerce-ui.js') {
  if (!existsSync(join(vendorDir, loader))) return [];
  const seen = new Set();
  const queue = [loader];
  while (queue.length) {
    const file = queue.shift();
    const text = readFileSync(join(vendorDir, file), 'utf8');
    // Relative module specifiers, as esbuild writes them: from"./chunks/chunk-X.js", import("./chunks/<build>/ledger.js").
    for (const [, spec] of text.matchAll(/["'](\.\.?\/[^"'\s]+\.js)["']/g)) {
      const path = posix.normalize(posix.join(posix.dirname(file), spec));
      if (!path.startsWith('chunks/') || seen.has(path) || !existsSync(join(vendorDir, path))) continue;
      seen.add(path);
      queue.push(path);
    }
  }
  return [...seen];
}

/** Every file under chunks/ (posix paths relative to `vendorDir`). */
function chunkFiles(vendorDir) {
  const dir = join(vendorDir, 'chunks');
  if (!existsSync(dir)) return [];
  return readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile())
    .map((e) => posix.join('chunks', posix.relative(dir.split('\\').join('/'), join(e.parentPath, e.name).split('\\').join('/'))));
}

function readManifest(vendorDir) {
  try {
    const m = JSON.parse(readFileSync(join(vendorDir, MANIFEST), 'utf8'));
    return m && typeof m.build === 'string' ? m : null;
  } catch { return null; }
}

/**
 * What a docs build with loader build id `nextBuild` keeps of `vendorDir` (read before it is wiped):
 * `files` (paths under chunks/ that exist now) and the `manifest` to write afterwards.
 * - same build id as the current loader: the manifest's previous build, unchanged;
 * - a new build id: the current loader's files become the previous build; the one before is dropped.
 */
export function planKeep(vendorDir, nextBuild, loader = 'commmerce-ui.js') {
  const loaderPath = join(vendorDir, loader);
  const current = existsSync(loaderPath) ? loaderBuildId(readFileSync(loaderPath, 'utf8')) : null;
  const old = readManifest(vendorDir);
  let previous = null;
  if (current && current === nextBuild) {
    // A repeated build: keep what the last build kept (if the manifest is about this build).
    if (old?.build === current) {
      if (old.previous?.build && Array.isArray(old.previous.files)) previous = old.previous;
    } else {
      // No manifest yet (built before it existed): keep every other file in chunks/ for this one more cycle.
      const own = new Set(previousLoaderFiles(vendorDir, loader));
      const others = chunkFiles(vendorDir).filter((p) => !own.has(p) && p !== MANIFEST);
      if (others.length) previous = { build: 'unknown', files: others };
    }
  } else if (current) {
    previous = { build: current, files: previousLoaderFiles(vendorDir, loader) };
  }
  // Only files that are still there (and stay under chunks/): a manifest is not trusted to name anything else.
  const files = (previous?.files ?? []).filter((p) => typeof p === 'string' && p.startsWith('chunks/') && !p.includes('..') && existsSync(join(vendorDir, p)));
  return { files, manifest: { build: nextBuild, previous: previous ? { build: previous.build, files } : null } };
}

/**
 * Reads what to keep from `vendorDir` before the build wipes it. Call `restore()` once the new build is copied in: it
 * puts back the kept files the new build doesn't have (an unchanged shared chunk is the same file), writes the
 * manifest, and returns { kept, manifest }.
 */
export function snapshotPrevious(vendorDir, nextBuild, loader = 'commmerce-ui.js') {
  const { files, manifest } = planKeep(vendorDir, nextBuild, loader);
  const data = files.map((p) => [p, readFileSync(join(vendorDir, p))]);
  return {
    restore() {
      let kept = 0;
      for (const [p, bytes] of data) {
        const to = join(vendorDir, p);
        if (existsSync(to)) continue;
        mkdirSync(dirname(to), { recursive: true });
        writeFileSync(to, bytes);
        kept++;
      }
      mkdirSync(join(vendorDir, 'chunks'), { recursive: true });
      writeFileSync(join(vendorDir, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`);
      return { kept, manifest };
    },
  };
}
