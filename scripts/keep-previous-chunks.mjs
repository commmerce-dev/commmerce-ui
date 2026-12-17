// The docs build recopies docs/vendor. A browser with the previous /vendor/commmerce-ui.js cached still asks for that
// build's on-demand files (chunks/<build>/<file>.js and the shared chunks they import), so the build keeps them for one
// release: the files the previous loader reaches, and nothing older (review C5). Used by scripts/build-docs.mjs.
import { existsSync, readFileSync } from 'node:fs';
import { join, posix } from 'node:path';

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
