// Builds a review submission (shared by the CLI and the stdio MCP server's submit_review).
import { readFileSync } from 'node:fs';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';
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
  // Cloud metadata services (169.254.169.254 and friends) are never an app screen (review P10).
  if (isLinkLocal(u.hostname)) throw new CliError('ERR_INSECURE_URL', `${what} must not be a link-local or cloud metadata address (${u.hostname}).`);
  return u;
}

/**
 * A host name as compared: no brackets, lower case, no trailing dot ("metadata.google.internal." is the same host), and
 * an IPv4-mapped IPv6 address (::ffff:a9fe:a9fe, as URL writes [::ffff:169.254.169.254]) as its IPv4 (review P53).
 * @param {string} host
 */
function plainHost(host) {
  const h = host.replace(/^\[|\]$/g, '').toLowerCase().replace(/\.+$/, '');
  const dotted = /^(?:0{0,4}:){0,5}:?ffff:(\d{1,3}(?:\.\d{1,3}){3})$/.exec(h);
  if (dotted) return dotted[1];
  const hex = /^(?:0{0,4}:){0,5}:?ffff:([0-9a-f]{1,4}):([0-9a-f]{1,4})$/.exec(h);
  if (hex) {
    const a = parseInt(hex[1], 16), b = parseInt(hex[2], 16);
    return `${a >> 8}.${a & 255}.${b >> 8}.${b & 255}`;
  }
  return h;
}

/** 169.254.0.0/16, fe80::/10 and the metadata host names. @param {string} host */
export function isLinkLocal(host) {
  const h = plainHost(host);
  return /^169\.254\.\d{1,3}\.\d{1,3}$/.test(h) || /^fe[89ab][0-9a-f]:/.test(h) || h === 'fd00:ec2::254'
    || h === 'metadata.google.internal' || h === 'metadata' || h === '100.100.100.200';
}

/**
 * A host name that resolves to a link-local or metadata address (review P53): checked before the browser starts.
 * A name that doesn't resolve is left to the browser, which will fail to load it.
 * @param {string} host
 */
export async function resolvesLinkLocal(host) {
  const h = plainHost(host);
  if (isIP(h) || isLoopback(h)) return false;
  try {
    const all = await lookup(h, { all: true, verbatim: true });
    return all.some((a) => isLinkLocal(a.address));
  } catch { return false; }
}

/** localhost, *.localhost, 127.0.0.0/8 and ::1: the developer's own machine. @param {string} host */
export function isLoopback(host) {
  const h = plainHost(host);
  return h === 'localhost' || h.endsWith('.localhost') || /^127\.\d{1,3}\.\d{1,3}\.\d{1,3}$/.test(h) || h === '::1';
}

/**
 * @param {{ app: string, url?: string, screens?: { name: string, path: string }[], images?: string[], questions?: string[],
 *   sourceFiles?: string[], allowFiles?: string[], resubmissionOf?: string, uiVersion?: string, root?: string, localOnly?: boolean,
 *   confirmRemoteUrl?: boolean }} input
 *   `allowFiles`: source files to send though their name looks like a secret (the person checked them).
 *   `root`: when set (the MCP server sets the project root), source files and images must be inside it. Either way, hidden
 *   files (.env, .aws/…) and symbolic links are refused, sources must be markup or code and images PNG, JPEG or WebP,
 *   `url` must be http(s), never link-local, and every screen must be (and stay, after redirects) on the same origin as
 *   `url`. `localOnly` (the MCP tool): a `url` off this machine also needs `confirmRemoteUrl`.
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
    if (await resolvesLinkLocal(base.hostname)) throw new CliError('ERR_INSECURE_URL', `url must not be a link-local or cloud metadata address (${base.hostname} resolves to one).`);
    // An agent can be steered into screenshotting an internal site and sending it: off this machine, the MCP tool
    // needs the user's say-so (review P10).
    if (input.localOnly && !isLoopback(base.hostname) && input.confirmRemoteUrl !== true) {
      throw new CliError('ERR_INSECURE_URL', `Not sent: ${base.origin} is not on this machine (localhost). Ask the user to confirm this address is their app's, then call again with confirm_remote_url: true.`);
    }
    // A screen path is relative to url. An absolute address (https://elsewhere/, file:///…) would replace it: refused.
    const screens = input.screens?.length
      ? input.screens.map((s) => {
        const u = new URL(String(s.path ?? ''), base);
        if (u.origin !== base.origin) throw new CliError('ERR_INSECURE_URL', `Screen "${s.name}": its path must stay on ${base.origin} (got ${u.protocol}//${u.host}).`);
        return { name: s.name, url: u.href };
      })
      : [{ name: 'page', url: base.href }];
    if (screens.length * SHOT_WIDTHS.length > MAX_IMAGES) throw new Error(`At most ${MAX_IMAGES / SHOT_WIDTHS.length} screens per review (each is taken at ${SHOT_WIDTHS.join(', ')}px).`);
    // Every screen must also end up on that origin after redirects and script navigation (review P10).
    const shot = await shoot(screens, { origin: base.origin });
    images = shot.images; text = shot.text; uiVersion ??= shot.uiVersion;
  }
  if (images.length > MAX_IMAGES) throw new Error(`At most ${MAX_IMAGES} images per review.`);
  const source_files = (input.sourceFiles ?? []).map((path) => ({ path, text: readFileSync(readableFile(path, { root: input.root, exts: SOURCE_EXTS, maxBytes: MAX_SOURCE, allow: input.allowFiles ?? [] }), 'utf8') }));
  const srcBytes = source_files.reduce((n, f) => n + Buffer.byteLength(f.text) + Buffer.byteLength(f.path), 0);
  if (srcBytes > MAX_SOURCE) throw new Error('Source files are over 200 KB together: send only the screens\' markup.');
  // Where each email or phone number was seen, so the warning can name the file or screen (review P37).
  /** @type {string[]} */
  const where = [];
  if (text && (findPersonalData(text).emails.length || findPersonalData(text).phones.length)) where.push(fromFiles ? 'images' : 'the screens');
  for (const f of source_files) {
    const found = findPersonalData(f.text);
    if (found.emails.length || found.phones.length) where.push(f.path);
    text += `\n${f.text}`;
  }
  const personal = { ...findPersonalData(text), where };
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
