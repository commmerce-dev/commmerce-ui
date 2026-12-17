// The docs build recopies docs/vendor. A browser with the previous /vendor/commmerce-ui.js cached still asks for that
// build's on-demand files (chunks/<build>/<file>.js and the shared chunks they import), so the build keeps them for one
// release: the files the previous loader reaches, and nothing older (review C5). Used by scripts/build-docs.mjs.
//
// What is kept is written to a manifest, chunks/kept.json (review fix3): { build, previous: { build, files } }. A docs
// build with the same build id (a docs edit, a retry) keeps the same previous build instead of treating its own loader
// as "previous"; the kept folder is dropped only when the build id changes a second time.
//
// The new folder is built next to the old one (<vendor>.next) and renamed into place only at the end (review fix4):
// a build that fails before that leaves docs/vendor, its kept.json and its kept folder as they were (buildVendor).
import { existsSync, readFileSync, readdirSync, mkdirSync, writeFileSync, renameSync, rmSync } from 'node:fs';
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
 * Reads what to keep from `vendorDir` before the build replaces it. Call `restore(into)` once the new build is copied
 * into `into` (default `vendorDir`): it puts back the kept files the new build doesn't have (an unchanged shared chunk
 * is the same file), writes the manifest, and returns { kept, manifest }.
 */
export function snapshotPrevious(vendorDir, nextBuild, loader = 'commmerce-ui.js') {
  const { files, manifest } = planKeep(vendorDir, nextBuild, loader);
  const data = files.map((p) => [p, readFileSync(join(vendorDir, p))]);
  return {
    restore(into = vendorDir) {
      let kept = 0;
      for (const [p, bytes] of data) {
        const to = join(into, p);
        if (existsSync(to)) continue;
        mkdirSync(dirname(to), { recursive: true });
        writeFileSync(to, bytes);
        kept++;
      }
      mkdirSync(join(into, 'chunks'), { recursive: true });
      writeFileSync(join(into, MANIFEST), `${JSON.stringify(manifest, null, 2)}\n`);
      return { kept, manifest };
    },
  };
}

/**
 * Builds a new `vendorDir` without touching the old one until the end: `fill(out)` (may be async) writes the new
 * build into the sibling folder `out` (<vendorDir>.next), the previous build's files are restored there, and only then
 * is it swapped in with renames (the old folder goes to <vendorDir>.old and is removed). If `fill` or the keep step
 * throws, `vendorDir` is left as it was and `out` is removed. A run that finds no `vendorDir` but a <vendorDir>.old
 * (a build killed between the renames) first renames .old back. Returns restore()'s { kept, manifest }.
 */
export async function buildVendor(vendorDir, nextBuild, fill, loader = 'commmerce-ui.js') {
  const out = `${vendorDir}.next`, old = `${vendorDir}.old`;
  // A build killed between the two renames below leaves no vendorDir and the previous build only in .old: put it
  // back first, so the cleanup doesn't delete the only copy and its files are kept as usual.
  if (!existsSync(vendorDir) && existsSync(old)) renameSync(old, vendorDir);
  // Left over from a build that was killed (a failed one cleans up after itself).
  rmSync(out, { recursive: true, force: true });
  rmSync(old, { recursive: true, force: true });
  let result;
  try {
    const previous = snapshotPrevious(vendorDir, nextBuild, loader);
    mkdirSync(out, { recursive: true });
    await fill(out);
    result = previous.restore(out);
  } catch (e) {
    rmSync(out, { recursive: true, force: true });
    throw e;
  }
  // The swap: renames only. If the second rename fails, the old folder goes back.
  const had = existsSync(vendorDir);
  if (had) renameSync(vendorDir, old);
  try { renameSync(out, vendorDir); } catch (e) {
    if (had) renameSync(old, vendorDir);
    rmSync(out, { recursive: true, force: true });
    throw e;
  }
  rmSync(old, { recursive: true, force: true });
  return result;
}
