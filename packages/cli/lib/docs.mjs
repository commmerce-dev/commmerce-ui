// `commmerce docs <topic>` and the MCP tool get_docs: the docs as plain text for terminals and agents, from the data
// bundled with this version (dist/components.json and dist/pages.json, built from the docs site's own content), so it
// always matches the docs site for this version. The text and topic rules are in docs-text.mjs (shared with the
// remote MCP server); this file adds the bundled data, the agent rules and the CLI's error type.
import { components, UI_VERSION } from './components.mjs';
import { pages } from './pages.mjs';
import { cheatSheet, START, END } from './init.mjs';
import { CliError } from './errors.mjs';
import { resolveTopic, componentText, pageText as sharedPageText, DocsError, DETAILS, TOPICS, BRIEF_CHARS } from './docs-text.mjs';

export { componentText, DETAILS, TOPICS, BRIEF_CHARS };

/** A guide page as text (see docs-text.mjs). @param {import('./docs-text.mjs').Page} p @param {'brief' | 'full'} [detail] */
export const pageText = (p, detail = 'brief') => sharedPageText(p, detail, pages());

/** The agent rules, as init writes them, without the markers. @param {string} stack */
export function rulesText(stack = 'html') {
  return cheatSheet({ version: UI_VERSION(), stack }).split('\n').filter((l) => !l.startsWith(START) && l !== END).join('\n').trim();
}

/**
 * Resolves a topic. Returns { topic, kind, text, data }.
 * @param {string} topic @param {{ detail?: string, stack?: string }} [o]
 */
export function docsTopic(topic, { detail = 'brief', stack = 'html' } = {}) {
  try {
    return resolveTopic(topic, { detail, components: components(), pages: pages(), version: UI_VERSION(),
      rules: () => ({ text: rulesText(stack), data: { stack, version: UI_VERSION(), text: rulesText(stack) } }) });
  } catch (e) {
    if (e instanceof DocsError) throw new CliError(/** @type {any} */ (e).code, e.message.replace(/^detail must/, '--detail must'));
    throw e;
  }
}
