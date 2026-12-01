// The docs' guide pages as text (get started, apps, patterns, foundations, releases), bundled at build time into
// dist/pages.json by scripts/docs-pages.mjs from the docs site's own page functions.
import { readFileSync } from 'node:fs';
import { findPage as find, pageTopic as topicOf, searchPages as searchIn } from './docs-text.mjs';

export { SECTIONS, pageUrl } from './docs-text.mjs';

/** @type {import('./docs-text.mjs').Page[] | null} */
let data = null;
/** @returns {import('./docs-text.mjs').Page[]} */
export function pages() {
  data ??= JSON.parse(readFileSync(new URL('../dist/pages.json', import.meta.url), 'utf8')).pages;
  return /** @type {import('./docs-text.mjs').Page[]} */ (data);
}
/** @param {string} topic */
export const findPage = (topic) => find(pages(), topic);
/** @param {import('./docs-text.mjs').Page} p */
export const pageTopic = (p) => topicOf(p, pages());
/** @param {string} query @param {number} [limit] */
export const searchPages = (query, limit) => searchIn(pages(), query, limit);
