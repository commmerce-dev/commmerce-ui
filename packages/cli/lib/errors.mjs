// Error codes the CLI reports (`--envelope` puts them in `error.code`; `manifest` lists them). APPEND-ONLY: a code, once
// published, keeps its meaning and is never removed or renamed, so agents and CI can branch on it.
export const ERROR_CODES = {
  ERR_USAGE: 'Wrong or missing arguments or options for the command.',
  ERR_UNKNOWN_COMMAND: 'No such command. Run `commmerce help` or `commmerce manifest`.',
  ERR_UNKNOWN_COMPONENT: 'No component with that tag, slug or name.',
  ERR_UNKNOWN_TOPIC: 'No docs topic with that name.',
  ERR_NO_KEY: 'The command needs a review key in COMMMERCE_REVIEW_KEY (key form: https://commmerce.com/commmerceui/#apps--key; `commmerce key request` prints its link).',
  ERR_AUTH: 'The review key was refused (401 or 403).',
  ERR_NOT_FOUND: 'The review service has no item with that id (404).',
  ERR_INVALID: 'The review service refused the request as invalid (400).',
  ERR_TOO_LARGE: 'The request or file is too large.',
  ERR_RATE_LIMITED: 'Too many requests; wait for the time in the message (429).',
  ERR_NETWORK: 'The review service could not be reached.',
  ERR_SERVICE: 'The review service failed (5xx).',
  ERR_SETUP: 'Something the command needs is not installed (for example Playwright and Chromium).',
  ERR_TIMEOUT: '`wait` gave up before the item was done.',
  ERR_NO_DIR: 'The project folder does not exist.',
  ERR_NOT_A_PROJECT: 'The folder has no package.json (doctor and upgrade work on npm projects).',
  ERR_OUTSIDE_PROJECT: 'A path points outside the project folder.',
  ERR_NOT_MARKDOWN: 'init only writes Markdown (.md) files.',
  ERR_SYMLINK: 'The file is a symbolic link; the CLI never writes through one.',
  ERR_NOT_A_FILE: 'The path is not a regular file.',
  ERR_MARKERS: 'The Commmerce UI markers in the file are broken.',
  ERR_UNKNOWN_STACK: 'Unknown --stack value.',
  ERR_DIRTY_TREE: 'upgrade --apply needs a clean git working tree (commit or stash first, or pass --force).',
  ERR_BAD_VERSION: 'The version is not a valid release number, or crosses a major version without --allow-major.',
  ERR_INTERNAL: 'An unexpected error in the CLI. Please report it (`commmerce feedback --kind bug`).',
  ERR_NO_FOLDER: 'A folder in the file\'s path does not exist, or is not a folder (the CLI never creates folders).',
  ERR_UNKNOWN_TEMPLATE: 'No page template with that name. Run `commmerce add` to list them.',
  ERR_EXISTS: 'The file already exists; `add` replaces it only with --force.',
  ERR_REFUSED_FILE: 'A file that is never sent for review: hidden (such as .env), or not markup, code or an image.',
  ERR_INSECURE_URL: 'An address is not http(s) or is link-local, a screen leaves the url\'s origin (also by a redirect), the MCP tool was given a url off this machine without confirm_remote_url, or COMMMERCE_REVIEW_URL is not https or answers with a redirect.',
};

// Exit codes, the same for every command.
export const EXIT_CODES = {
  0: 'Success.',
  1: 'The check found problems: blockers (check), failed checks (doctor), changes needed (review).',
  2: 'Usage, setup or service error, or a refusal (see the error code).',
  3: '`wait` timed out, or the item waits for a decision at Commmerce.',
};

/** An error with a code from ERROR_CODES. */
export class CliError extends Error {
  /** @param {keyof typeof ERROR_CODES} code @param {string} message */
  constructor(code, message) { super(message); this.name = 'CliError'; this.code = code; }
}

/** The error code for an HTTP status from the review service. @param {number} status */
export function codeForStatus(status) {
  if (status === 0) return 'ERR_NETWORK';
  if (status === 400) return 'ERR_INVALID';
  if (status === 401 || status === 403) return 'ERR_AUTH';
  if (status === 404) return 'ERR_NOT_FOUND';
  if (status === 413) return 'ERR_TOO_LARGE';
  if (status === 429) return 'ERR_RATE_LIMITED';
  return 'ERR_SERVICE';
}
