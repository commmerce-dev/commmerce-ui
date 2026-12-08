// Builds a review submission (shared by the CLI and the stdio MCP server's submit_review).
import { readFileSync } from 'node:fs';
import { shoot, readImages, findPersonalData, SHOT_WIDTHS } from './shoot.mjs';
import { readableFile } from './project.mjs';
import { CliError } from './errors.mjs';

export const MAX_IMAGES = 12;
const MAX_SOURCE = 200 * 1024;
/** Markup and code of the screens; nothing else (no .json, .env, keys or databases) is sent as a source file. */
export const SOURCE_EXTS = ['.html', '.htm', '.js', '.mjs', '.cjs', '.jsx', '.ts', '.tsx', '.mts', '.cts', '.vue', '.svelte', '.astro',
  '.css', '.scss', '.sass', '.less', '.php', '.twig', '.erb', '.hbs', '.liquid', '.njk', '.md', '.mdx', '.dart'];

/** An http(s) address, or an error naming `what`. @param {string} what @param {string} value */
function httpUrl(what, value) {
  let u;
  try { u = new URL(value); } catch { throw new CliError('ERR_INSECURE_URL', `${what} must be a full http(s) address, e.g. http://localhost:5173.`); }
  if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new CliError('ERR_INSECURE_URL', `${what} must be an http(s) address, not ${u.protocol}`);
  return u;
}

/**
 * @param {{ app: string, url?: string, screens?: { name: string, path: string }[], images?: string[], questions?: string[],
 *   sourceFiles?: string[], resubmissionOf?: string, uiVersion?: string, root?: string }} input
 *   `root`: when set (the MCP server sets the project root), source files and images must be inside it. Either way, hidden
 *   files (.env, .aws/…) and symbolic links are refused, sources must be markup or code and images PNG, JPEG or WebP,
 *   `url` must be http(s) and every screen must be on the same origin as `url`.
 */
export async function prepareSubmission(input) {
  if (!input.app) throw new Error('app is required (your app or product name).');
  /** @type {{ name: string, width: number, image: string, bytes: number }[]} */
  let images = [];
  let text = '';
  let uiVersion = input.uiVersion ?? null;
  const fromFiles = !!input.images?.length;
  if (fromFiles) {
    images = readImages(/** @type {string[]} */ (input.images), { root: input.root });
  } else {
    if (!input.url) throw new Error('Give a url (screenshots are taken locally at 390, 768 and 1280px) or images.');
    const base = httpUrl('url', input.url);
    // A screen path is relative to url. An absolute address (https://elsewhere/, file:///…) would replace it: refused.
    const screens = input.screens?.length
      ? input.screens.map((s) => {
        const u = new URL(String(s.path ?? ''), base);
        if (u.origin !== base.origin) throw new CliError('ERR_INSECURE_URL', `Screen "${s.name}": its path must stay on ${base.origin} (got ${u.protocol}//${u.host}).`);
        return { name: s.name, url: u.href };
      })
      : [{ name: 'page', url: base.href }];
    if (screens.length * SHOT_WIDTHS.length > MAX_IMAGES) throw new Error(`At most ${MAX_IMAGES / SHOT_WIDTHS.length} screens per review (each is taken at ${SHOT_WIDTHS.join(', ')}px).`);
    const shot = await shoot(screens);
    images = shot.images; text = shot.text; uiVersion ??= shot.uiVersion;
  }
  if (images.length > MAX_IMAGES) throw new Error(`At most ${MAX_IMAGES} images per review.`);
  const source_files = (input.sourceFiles ?? []).map((path) => ({ path, text: readFileSync(readableFile(path, { root: input.root, exts: SOURCE_EXTS, maxBytes: MAX_SOURCE }), 'utf8') }));
  const srcBytes = source_files.reduce((n, f) => n + Buffer.byteLength(f.text) + Buffer.byteLength(f.path), 0);
  if (srcBytes > MAX_SOURCE) throw new Error('Source files are over 200 KB together: send only the screens\' markup.');
  for (const f of source_files) text += `\n${f.text}`;
  const personal = findPersonalData(text);
  const body = {
    app: input.app,
    ...(input.url && /^https?:\/\//.test(input.url) ? { url: input.url } : {}),
    screens: images.map(({ name, width, image }) => ({ name, width, image })),
    questions: input.questions ?? [],
    ...(uiVersion ? { ui_version: uiVersion } : {}),
    ...(source_files.length ? { source_files } : {}),
    ...(input.resubmissionOf ? { resubmission_of: input.resubmissionOf } : {}),
  };
  return { body, personal, fromFiles, summary: images.map((i) => `${i.name} @${i.width}px (${Math.round(i.bytes / 1024)} KB)`) };
}

export const DEMO_DATA_RULE = 'Submissions must show demo data only: no real customer names, emails, phone numbers or addresses.';
