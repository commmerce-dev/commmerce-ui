// Programmatic use: the same pieces the CLI uses.
export { createClient, waitFor, DEFAULT_BASE } from './api.mjs';
export { checkPage, formatCheck, WIDTHS } from './check.mjs';
export { prepareSubmission } from './submit.mjs';
export { findPersonalData } from './shoot.mjs';
export { search, find, docsUrl } from './components-index.mjs';
export { components } from './components.mjs';
export { createMcp } from './mcp-protocol.mjs';
export { localTools, INSTRUCTIONS } from './tools.mjs';
export { runInit, cheatSheet, detectStack, upsertBlock, InitError } from './init.mjs';
