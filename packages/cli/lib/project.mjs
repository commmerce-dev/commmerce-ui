// Reading and writing a user's project safely, for init, doctor and upgrade: nothing outside the project folder, never
// through a symbolic link, skipping dependencies and build output, with limits on file count and size.
import { readFileSync, writeFileSync, readdirSync, lstatSync, existsSync, realpathSync } from 'node:fs';
import { join, resolve, relative, isAbsolute, extname, sep, parse, basename } from 'node:path';
import { homedir } from 'node:os';
import { CliError } from './errors.mjs';

export const MAX_FILE_BYTES = 1024 * 1024;
export const MAX_FILES = 5000;
const SKIP_DIRS = new Set(['node_modules', '.git', 'dist', 'build', 'out', '.next', '.nuxt', '.svelte-kit', '.output', '.angular',
  'coverage', '.turbo', '.cache', '.vercel', 'vendor', '.dart_tool', 'target', '__screenshots__']);

/** The project root (real path). @param {string} [dir] */
export function projectRoot(dir = process.cwd()) {
  const full = resolve(dir);
  if (!existsSync(full)) throw new CliError('ERR_NO_DIR', `${dir}: no such folder.`);
  return realpathSync(full);
}

/** package.json of the project, or null. @param {string} root */
export function readPackageJson(root) {
  const f = join(root, 'package.json');
  if (!existsSync(f)) return null;
  const text = readFileSync(f, 'utf8');
  try { return { text, json: JSON.parse(text) }; } catch { throw new CliError('ERR_NOT_A_PROJECT', 'package.json is not valid JSON.'); }
}

/** Every @commmerce/* dependency declared in package.json: [{ name, spec, field }]. @param {any} pkg */
export function commmerceDeps(pkg) {
  const out = [];
  for (const field of ['dependencies', 'devDependencies', 'peerDependencies', 'optionalDependencies']) {
    for (const [name, spec] of Object.entries(pkg?.[field] ?? {})) if (name.startsWith('@commmerce/')) out.push({ name, spec: String(spec), field });
  }
  return out;
}

/** The installed version of a package in node_modules (no symlink following outside the project), or null. @param {string} root @param {string} name */
export function installedVersion(root, name) {
  const f = join(root, 'node_modules', ...name.split('/'), 'package.json');
  try { return JSON.parse(readFileSync(f, 'utf8')).version ?? null; } catch { return null; }
}

/**
 * Text files in the project with one of the extensions, skipping dependencies, build output, hidden folders and symlinks.
 * @param {string} root @param {string[]} exts like ['.css', '.html'] @returns {{ files: string[], truncated: boolean }}
 */
export function walkFiles(root, exts) {
  const want = new Set(exts.map((e) => e.toLowerCase()));
  const files = [];
  let truncated = false;
  const walk = (d) => {
    if (files.length >= MAX_FILES) { truncated = true; return; }
    let entries;
    try { entries = readdirSync(d, { withFileTypes: true }); } catch { return; }
    for (const e of entries) {
      if (files.length >= MAX_FILES) { truncated = true; return; }
      const p = join(d, e.name);
      if (e.isSymbolicLink()) continue;
      if (e.isDirectory()) { if (!SKIP_DIRS.has(e.name) && !e.name.startsWith('.')) walk(p); continue; }
      if (e.isFile() && want.has(extname(e.name).toLowerCase())) {
        try { if (lstatSync(p).size <= MAX_FILE_BYTES) files.push(p); } catch { /* gone */ }
      }
    }
  };
  walk(root);
  return { files, truncated };
}

/** A path relative to the project, for messages. @param {string} root @param {string} file */
export const rel = (root, file) => relative(root, file) || '.';

/**
 * Checks that a file may be written: inside the project, not a symlink, a regular file (or new), under 1 MB. Every
 * folder on the way must already exist and be a real folder, not a link, so a linked folder can't lead outside.
 * @param {string} root @param {string} file @returns {{ full: string, rel: string, exists: boolean }}
 */
export function writableTarget(root, file) {
  const full = resolve(root, file);
  const r = relative(root, full);
  if (r === '' || r.startsWith('..') || isAbsolute(r)) throw new CliError('ERR_OUTSIDE_PROJECT', `${file}: the CLI only writes inside the project folder.`);
  let dir = root;
  for (const part of r.split(sep).slice(0, -1)) {
    dir = join(dir, part);
    let d;
    try { d = lstatSync(dir); } catch { throw new CliError('ERR_NO_FOLDER', `${file}: the folder ${relative(root, dir)} doesn't exist. Create it first; the CLI never creates folders.`); }
    if (d.isSymbolicLink()) throw new CliError('ERR_SYMLINK', `${file}: ${relative(root, dir)} is a symbolic link; the CLI doesn't follow links.`);
    if (!d.isDirectory()) throw new CliError('ERR_NO_FOLDER', `${file}: ${relative(root, dir)} is not a folder.`);
  }
  let st = null;
  try { st = lstatSync(full); } catch { /* new file */ }
  if (st?.isSymbolicLink()) throw new CliError('ERR_SYMLINK', `${file} is a symbolic link; the CLI doesn't follow links.`);
  if (st && !st.isFile()) throw new CliError('ERR_NOT_A_FILE', `${file} is not a regular file.`);
  if (st && st.size > MAX_FILE_BYTES) throw new CliError('ERR_TOO_LARGE', `${file} is larger than 1 MB; the CLI won't rewrite it.`);
  return { full, rel: r, exists: !!st };
}

/**
 * Checks that a file may be read and sent somewhere (review source files and images): a regular file under 1 MB (or
 * `maxBytes`) with one of `exts`, reached without a symbolic link and without any hidden part (`.env`, `.aws/…`,
 * `.git/…`). With `root`, it must also be inside that folder: the MCP server passes the project root, so an agent can
 * only send the project's own files. @param {string} file @param {{ root?: string, exts: string[], maxBytes?: number }} opts
 * @returns {string} the full path
 */
export function readableFile(file, { root, exts, maxBytes = MAX_FILE_BYTES }) {
  const name = String(file ?? '');
  // A server started in the home folder (or /) would treat everything under it as "the project" (review P28).
  if (root && tooWideRoot(root)) {
    throw new CliError('ERR_OUTSIDE_PROJECT', `${name}: the project folder is ${root}, which is your home folder or the top of the disk. Start the MCP server (or run the command) in the project's own folder to send files.`);
  }
  const base = root ?? realpathSync(process.cwd());
  const full = resolve(base, name);
  const r = relative(base, full);
  const inside = r !== '' && !r.startsWith('..') && !isAbsolute(r);
  if (root && !inside) throw new CliError('ERR_OUTSIDE_PROJECT', `${name}: only files inside the project folder can be sent.`);
  // Hidden parts are judged on the path as given from the base, so a project that itself lives in a hidden folder works.
  if (r.split(sep).some((p) => p.startsWith('.') && p !== '..')) throw new CliError('ERR_REFUSED_FILE', `${name}: hidden files and folders (such as .env) are never sent.`);
  if (!exts.includes(extname(full).toLowerCase())) throw new CliError('ERR_REFUSED_FILE', `${name}: only ${exts.join(', ')} files can be sent.`);
  if (secretLooking(r)) throw new CliError('ERR_REFUSED_FILE', `${name}: looks like a configuration or secrets file (wp-config.php, secrets.*, credentials.*, a secrets/ folder); it is never sent.`);
  // Inside the base every folder on the way must be a real folder; outside it (a path a person typed), the file itself.
  const steps = inside ? r.split(sep).map((_, i, a) => join(base, ...a.slice(0, i + 1))) : [full];
  let st;
  for (const p of steps) {
    try { st = lstatSync(p); } catch { throw new CliError('ERR_NOT_A_FILE', `${name}: no such file.`); }
    if (st.isSymbolicLink()) throw new CliError('ERR_SYMLINK', `${name}: ${relative(base, p) || p} is a symbolic link; files are not sent through links.`);
  }
  if (!st?.isFile()) throw new CliError('ERR_NOT_A_FILE', `${name} is not a regular file.`);
  if (st.size > maxBytes) throw new CliError('ERR_TOO_LARGE', `${name} is over ${Math.round(maxBytes / 1024)} KB.`);
  return full;
}

/** The home folder or a filesystem root: too wide to be "the project". @param {string} root */
export function tooWideRoot(root) {
  const r = resolve(root);
  let home = '';
  try { home = realpathSync(homedir()); } catch { home = resolve(homedir()); }
  return r === parse(r).root || r === home || r === resolve(homedir());
}

/**
 * Source files that usually hold credentials, though they have a code extension: wp-config.php, secrets.ts,
 * credentials.js, settings.local.php, and anything in a secrets/ or credentials/ folder (review P28).
 * @param {string} path relative path
 */
export function secretLooking(path) {
  const parts = String(path).split(/[\\/]/);
  const stem = basename(parts.at(-1) ?? '').replace(/\.[^.]*$/, '').toLowerCase();
  if (/^(wp-config|secrets?|credentials?|private[-_.]?keys?|service[-_.]?account|settings\.local|local\.settings|config\.secrets?|database\.secrets?)$/.test(stem)) return true;
  return parts.slice(0, -1).some((d) => /^(secrets?|credentials?|private)$/i.test(d));
}

/** Writes files that were all checked first (so a refusal leaves everything untouched). @param {{ full: string, text: string }[]} planned */
export function writeAll(planned) { for (const p of planned) writeFileSync(p.full, p.text); }

/** Release number parts, or null. @param {string} v */
export function parseVersion(v) {
  const m = /^(\d+)\.(\d+)\.(\d+)(?:-([0-9A-Za-z.-]+))?$/.exec(String(v ?? '').trim());
  return m ? [Number(m[1]), Number(m[2]), Number(m[3]), m[4] ?? ''] : null;
}

/** The version a dependency spec points at ("1.21.0", "^1.21.0", "~1.21.0", "1.21.x" -> 1.21.0), or null. @param {string} spec */
export function specVersion(spec) {
  const m = /^[\^~=v]*\s*(\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?)$/.exec(String(spec).trim());
  return m ? m[1] : null;
}

/** -1, 0 or 1. Pre-releases sort before their release. @param {string} a @param {string} b */
export function compareVersions(a, b) {
  const x = parseVersion(a), y = parseVersion(b);
  if (!x || !y) return 0;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] < y[i] ? -1 : 1;
  if (x[3] === y[3]) return 0;
  if (!x[3]) return 1;
  if (!y[3]) return -1;
  return x[3] < y[3] ? -1 : 1;
}
