// commmerce (and the commmerce-review alias in @commmerce/review): the CLI. Exit codes (errors.mjs EXIT_CODES):
// 0 ok, 1 problems found (check blockers, doctor failures, changes needed), 2 usage, setup or service error or a refusal,
// 3 timed out waiting. Output: text; --json prints the command's data as before; --envelope prints one JSON object
// { apiVersion, type, ok, data, error: { code, message } | null, meta } on stdout, also for errors.
import { parseArgs } from 'node:util';
import { readFileSync, writeFileSync, statSync } from 'node:fs';
import { createClient, waitFor, KEY_HELP, ApiError, keyFormAnswer } from './api.mjs';
import { checkPage, formatCheck } from './check.mjs';
import { prepareSubmission, DEMO_DATA_RULE, SOURCE_EXTS } from './submit.mjs';
import { mask } from './shoot.mjs';
import { SetupError } from './browser.mjs';
import { createMcp, serveStdio } from './mcp-protocol.mjs';
import { localTools, INSTRUCTIONS, ANON_INSTRUCTIONS, ANON_TOOLS } from './tools.mjs';
import { runInit, isDesignFile } from './init.mjs';
import { docsTopic } from './docs.mjs';
import { runDoctor, formatDoctor } from './doctor.mjs';
import { runUpgrade, formatUpgrade } from './upgrade.mjs';
import { CliError, ERROR_CODES, EXIT_CODES, codeForStatus } from './errors.mjs';
import { readableFile } from './project.mjs';
import { UI_VERSION, components } from './components.mjs';
import { search } from './components-index.mjs';
import { runAdd, listTemplates } from './templates.mjs';

const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;
export const API_VERSION = 1;

let PROG = 'commmerce';
// The MCP server name stays the same under both commands (existing agent setups and the remote server use it).
const MCP_NAME = 'commmerce-review';

// Every command and its options: the source for `manifest` (a test checks help and the switch below match it).
// `mcp`: the MCP tools that do the same job, so the CLI and the MCP server stay in step (a test checks both ways);
// [] for commands with no MCP twin (set-up commands that change files, and the MCP server itself).
const opt = (type, extra = {}) => ({ type, ...extra });
const OUTPUT = { json: opt('boolean'), envelope: opt('boolean') };
export const COMMANDS = [
  { name: 'init', summary: 'Write the Commmerce UI rules for coding agents into AGENTS.md / CLAUDE.md, and the look into DESIGN.md.', args: [], options: { file: opt('string', { multiple: true }), stack: opt('string'), 'dry-run': opt('boolean'), dir: opt('string') }, local: true, mcp: [] },
  { name: 'add', summary: 'Write a page template (list, detail, form, settings, dashboard, wizard, shell) into the project, in its stack. Lists them with no name.', args: ['template'], options: { stack: opt('string'), out: opt('string'), force: opt('boolean'), 'dry-run': opt('boolean'), dir: opt('string') }, local: true, mcp: ['get_template'] },
  { name: 'docs', summary: 'Print the docs for a component, pattern, foundation or guide page, a list of them, or the agent rules.', args: ['topic'], options: { detail: opt('string'), stack: opt('string') }, local: true, mcp: ['get_component', 'get_docs'] },
  { name: 'search', summary: 'Find components for what you are building.', args: ['query'], options: { limit: opt('string') }, local: true, mcp: ['search_components'] },
  { name: 'doctor', summary: 'Check a project: one version, tokens and fonts loaded, agent rules current, CSS on the scale. Exits 1 on failures.', args: [], options: { dir: opt('string'), strict: opt('boolean') }, local: true, mcp: [] },
  { name: 'upgrade', summary: 'Move every Commmerce UI package, hosted-build URL and the agent rules to one version. Dry run unless --apply.', args: [], options: { to: opt('string'), apply: opt('boolean'), force: opt('boolean'), 'allow-major': opt('boolean'), dir: opt('string') }, local: true, mcp: [] },
  { name: 'manifest', summary: 'Describe every command, MCP tool, error code and exit code as JSON.', args: [], options: {}, local: true, mcp: [] },
  { name: 'mcp', summary: 'Run the MCP server on stdio.', args: [], options: {}, local: true, mcp: [] },
  { name: 'check', summary: 'Check a running page locally. Exits 1 on blockers.', args: ['url'], options: { strict: opt('boolean'), widths: opt('string'), out: opt('string') }, local: true, mcp: ['check_page'] },
  { name: 'submit', summary: 'Take screenshots locally and send them privately for review (needs a key).', args: ['url'], options: { screen: opt('string', { multiple: true }), images: opt('string', { multiple: true }), app: opt('string'), question: opt('string', { multiple: true }), source: opt('string', { multiple: true }), 'allow-file': opt('string', { multiple: true }), 'resubmission-of': opt('string'), yes: opt('boolean'), wait: opt('boolean'), timeout: opt('string') }, mcp: ['submit_review'] },
  { name: 'status', summary: 'Show a review, component request or feedback item (needs a key).', args: ['id'], options: {}, mcp: ['get_review'] },
  { name: 'wait', summary: 'Poll an item until it is done (needs a key).', args: ['id'], options: { timeout: opt('string') }, mcp: ['get_review'] },
  { name: 'key', summary: 'Print the review key form link, details filled in (`key request`).', args: ['request'], options: { email: opt('string'), name: opt('string'), team: opt('string'), kind: opt('string') }, mcp: ['request_key'] },
  { name: 'request-component', summary: 'Ask for a component Commmerce UI does not have (needs a key).', args: [], options: { name: opt('string'), need: opt('string'), 'need-file': opt('string'), app: opt('string'), example: opt('string'), 'example-file': opt('string') }, mcp: ['request_component'] },
  { name: 'feedback', summary: 'Report a bug, suggest a refinement or ask a question (needs a key).', args: [], options: { kind: opt('string'), title: opt('string'), body: opt('string'), 'body-file': opt('string'), app: opt('string') }, mcp: ['send_feedback'] },
];
const options = (name) => ({ ...OUTPUT, ...COMMANDS.find((c) => c.name === name)?.options });

/** @param {string} [prog] */
export const help = (prog = PROG) => `${prog} ${VERSION}: set up, look up, check and review what you build with Commmerce UI, from your coding agent or CI.

PRIVATE BY DEFAULT: everything you send to Commmerce's review service (here, through the MCP server, or the
feedback form) is seen only by Commmerce and your team, never published. (COMMMERCE_REVIEW_URL points the CLI at
another service; then that service's owner decides, and the CLI says so on every run.) Replies come back only to you: \`${prog} status <id>\` / get_review,
or the form's private status link. Screenshots and source are deleted 30 days after a review is done. Send demo data only.
Public GitHub issues are optional, only if you want to report a library bug in public.

Usage: ${prog} <command> [options]

Set up and look up (local, nothing is sent)
  init                        Write a short Commmerce UI cheat sheet for coding agents into AGENTS.md / CLAUDE.md
                              (every one that exists; else a new AGENTS.md), and the look (colour roles, type,
                              spacing, motion) into DESIGN.md. Only its own marked block is changed;
                              run it again after upgrading. No prompts.
      --file <path>           write to this file instead (repeat; .md, inside the project)
      --stack <name>          html, react, next, vue, angular, svelte or flutter (default: detected)
      --dry-run               show what would change, write nothing
  add [template]              Start a new page from a template: writes a complete page with the standard layout in your
                              stack (list, detail, form, settings, dashboard, wizard; shell is the admin frame for
                              Commmerce products). Keep the layout, change the content. No name: list the templates.
      --stack <name>          html, react, next, vue, angular or svelte (default: detected)
      --out <file>            file to write (default: e.g. orders.html or OrdersPage.jsx, in the current folder)
      --force                 replace the file if it exists
      --dry-run               print the code, write nothing
  docs <topic>                The docs as text, the same as the docs site for this version: a component (tag, slug
                              or name, e.g. data-table), a pattern (confirm-delete, record-page), a foundation (scale,
                              tokens, content, accessibility) or a guide page (install, app-bridge); a list: pages,
                              components, patterns, foundations, start, apps, releases; or rules (the agent rules,
                              --stack to choose).
      --detail brief|full     brief (default): a component's API and one example, a long page cut at about 6000
                              characters; full: everything
  search <query>              Find components for what you are building ("orders table with bulk actions").
      --limit <n>             at most this many (default 8, up to 30)
  doctor                      Check this project: Commmerce UI installed, all packages on one version, tokens.css and
                              fonts.css loaded, agent rules current, your CSS on the scale with colour tokens.
                              Exits 1 when a check fails (use it in CI).
      --strict                also exit 1 on warnings
  upgrade                     Move the project to one Commmerce UI version: every @commmerce package in package.json,
                              pinned hosted-build URLs, and the agent rules. Dry run unless --apply; never runs npm install.
      --to <version>          target version (default: this CLI's, ${VERSION})
      --apply                 write the changes (needs a clean git tree, or --force)
      --allow-major           allow a jump to another major version
  manifest                    Every command, option, MCP tool, error code and exit code, as JSON.
  mcp                         Run the MCP server on stdio (for Claude Code, Codex and other agents). Without a key it
                              offers component and docs lookup, check_page and request_key (the key form link).
  check <url>                 Check a running page locally (no AI, nothing is sent): Commmerce UI present and version,
                              axe-core, sideways scroll at 320/390/768/1280px, text under 12px, targets under 24px,
                              native controls where a cm-* component exists. Exits 1 on blockers (use it in CI).
      --strict                also fail on major findings
      --widths 390,1280       widths to check      --out <file>  also write the JSON report to a file

Reviews and feedback (private; need a key)
  submit <url>                Take screenshots locally at 390, 768 and 1280px and send them for review.
      --screen name=/path     a screen (path relative to <url>); repeat, up to 4. Default: the url itself.
      --images <file...>      send image files instead (name@width=path, name=path or path); up to 12.
      --app <name>            your app or product (required)
      --question <text>       what to look at; repeat
      --source <file>         include the screen's markup/code; repeat (200 KB total)
      --allow-file <file>     send this --source file though its name looks like a secrets file (you checked it)
      --resubmission-of <id>  previous review of the same screens
      --yes                   send even though emails/phone numbers are visible (you confirm they are demo data)
      --wait                  wait for the result (like \`wait\`)
  status <id>                 Show a review, component request or feedback item.
  wait <id>                   Poll until done. Exits 0 approved, 1 changes needed / needs a component / failed,
      --timeout <s>           3 timed out (default 1800s).
  key request                 Print the link to the key form, with your details filled in. Send the form (it has an
      [--email <work email>]  anti-spam check); Commmerce emails the key with the command to add it.
      [--name <name>] [--team <team or app>]
  request-component           Ask for a component Commmerce UI doesn't have.
      --name <n> --need <text> | --need-file <path> --app <name> [--example <text> | --example-file <path>]
  feedback                    Report a bug, suggest a refinement or ask a question.
      --kind bug|refinement|question --title <t> --body <text> | --body-file <path> [--app <name>]

Output (every command)
  --json                      the command's result as JSON
  --envelope                  one JSON object for agents and CI, errors included:
                              { apiVersion, type, ok, data, error: { code, message } | null, meta }
                              Error codes never change meaning: \`${prog} manifest\` lists them.
  --dir <path>                (init, add, doctor, upgrade) the project folder (default: the current folder)

Environment
  COMMMERCE_REVIEW_KEY        your key (submit, status, wait, request-component, feedback). Get one with
                              the key form (\`${prog} key request\` prints its link). Everything else needs no key.
  COMMMERCE_REVIEW_URL        API base (default https://commmerce.com/commmerceui/api/v1)

Docs: https://commmerce.com/commmerceui/#start--ai
Feedback form (no key needed): https://commmerce.com/commmerceui/#apps--feedback`;

/** @param {string | undefined} v */
// Text options that can come from a file (review R26). --<name>-file <path> reads a file (Markdown, text or source; the
// same refusals as `submit --source`: no hidden files, no links, 64 KB). The older `--<name> @path` form still reads
// path, but only when it is an existing file; any other text that starts with @ ("@commmerce/ui 1.28.0: …") is sent
// as typed.
const TEXT_FILE_EXTS = ['.md', '.markdown', '.txt', ...SOURCE_EXTS];
/** @param {Record<string, unknown>} v @param {string} name @returns {string | undefined} */
export function textOption(v, name) {
  const text = v[name], file = v[`${name}-file`];
  if (text !== undefined && file !== undefined) throw new CliError('ERR_USAGE', `use --${name} or --${name}-file, not both`);
  const read = (/** @type {string} */ p) => readFileSync(readableFile(p, { exts: TEXT_FILE_EXTS, maxBytes: 64 * 1024 }), 'utf8');
  if (file !== undefined) return read(String(file));
  if (typeof text === 'string' && text.length > 1 && text.startsWith('@')) {
    let isFile = false;
    try { isFile = statSync(text.slice(1)).isFile(); } catch { /* not a file: plain text */ }
    if (isFile) return read(text.slice(1));
  }
  return text === undefined ? undefined : String(text);
}
const out = (/** @type {string} */ s) => process.stdout.write(`${s}\n`);
const err = (/** @type {string} */ s) => process.stderr.write(`${s}\n`);

/** The --envelope object. @param {string} type @param {any} data @param {{ code: string, message: string } | null} error @param {boolean} ok */
export function envelope(type, data, error, ok) {
  let ui = null;
  try { ui = UI_VERSION(); } catch { /* component data not bundled */ }
  return { apiVersion: API_VERSION, type, ok, data: data ?? null, error, meta: { cli: VERSION, ui } };
}

/** The `manifest` data. */
export function manifest() {
  const tools = localTools(createClient()).map((t) => ({ name: t.name, title: t.title, needs_key: !ANON_TOOLS.includes(t.name) }));
  return {
    name: '@commmerce/cli', bin: 'commmerce', version: VERSION, apiVersion: API_VERSION,
    commands: COMMANDS.map((c) => ({ name: c.name, summary: c.summary, args: c.args, mcp_tools: c.mcp, options: Object.entries({ ...c.options, ...OUTPUT }).map(([name, o]) => ({ name: `--${name}`, ...o })), needs_key: !c.local && c.name !== 'key' })),
    mcp_tools: tools, error_codes: ERROR_CODES, exit_codes: EXIT_CODES,
    docs: 'https://commmerce.com/commmerceui/#start--ai',
  };
}

/** @param {any} item */
function formatItem(item) {
  const lines = [`${item.id} (${item.type}${item.app ? `, ${item.app}` : ''}): ${item.status}${item.verdict ? `, ${item.verdict}` : ''}`];
  if (item.summary) lines.push('', item.summary);
  for (const f of item.findings ?? []) {
    lines.push('', `[${f.severity}] ${f.id} ${f.screen} @${f.width}px: ${f.element}`, `  problem: ${f.problem}`, `  fix: ${f.fix}`);
    if (f.snippet) lines.push(`  snippet:\n${f.snippet.split('\n').map((/** @type {string} */ l) => `    ${l}`).join('\n')}`);
    if (f.docs_url) lines.push(`  docs: ${f.docs_url}`);
  }
  if (item.resolved?.length) lines.push('', `Resolved from the previous review: ${item.resolved.join(', ')}`);
  if (item.reply) lines.push('', item.reply);
  if (item.poll_after_s) lines.push('', `Not finished yet: check again in ${item.poll_after_s}s (${PROG} wait ${item.id}).`);
  return lines.join('\n');
}
/** @param {any} item */
const exitFor = (item) => (item.status === 'done' && item.verdict !== 'changes-needed' && item.verdict !== 'needs-component' ? 0 : 1);

/** The error code and message for anything thrown. @param {unknown} e */
function classify(e) {
  if (e instanceof CliError) return { code: e.code, message: e.message };
  if (e instanceof SetupError) return { code: 'ERR_SETUP', message: e.message };
  if (e instanceof ApiError) return { code: e.code === 'insecure_base' || e.code === 'redirect' ? 'ERR_INSECURE_URL' : codeForStatus(e.status), message: e.message };
  if (e instanceof Error && /** @type {any} */ (e).code?.startsWith?.('ERR_PARSE_ARGS')) return { code: 'ERR_USAGE', message: e.message };
  return { code: 'ERR_INTERNAL', message: e instanceof Error ? e.message : String(e) };
}

/** @param {string[]} argv @param {{ prog?: string }} [opts] prog: the command name shown in help and messages @returns {Promise<number>} */
export async function main(argv, opts = {}) {
  PROG = opts.prog ?? 'commmerce';
  const [cmd, ...rest] = argv;
  const wantsEnvelope = rest.includes('--envelope');
  /** @type {(name: string) => { values: any, positionals: string[] }} */
  const parse = (name) => parseArgs({ args: rest, options: options(name), allowPositionals: true });
  // Prints a result in the requested form and returns the exit code.
  const show = (/** @type {any} */ v, /** @type {string} */ type, /** @type {any} */ data, /** @type {string} */ text, code = 0) => {
    out(v.envelope ? JSON.stringify(envelope(type, data, null, code === 0)) : v.json ? JSON.stringify(data, null, 2) : text);
    return code;
  };
  const fail = (/** @type {keyof typeof ERROR_CODES} */ code, /** @type {string} */ message) => { throw new CliError(code, message); };
  try {
    switch (cmd) {
      case undefined: case 'help': case '--help': case '-h': out(help()); return 0;
      case '--version': case '-v': case 'version': out(VERSION); return 0;
      case 'init': {
        const { values: v } = parse('init');
        const r = runInit({ dir: v.dir, files: v.file, stack: v.stack, dryRun: !!v['dry-run'], version: VERSION });
        const say = r.dryRun
          ? { created: 'Would create', added: 'Would add the cheat sheet to', updated: 'Would update', unchanged: 'Already up to date:' }
          : { created: 'Created', added: 'Added the cheat sheet to', updated: 'Updated', unchanged: 'Already up to date:' };
        const lines = r.files.map((f) => `${f.action === 'added' && isDesignFile(f.file) ? say.added.replace('the cheat sheet', 'the design block') : say[f.action]} ${f.file} (Commmerce UI ${r.version}, ${r.stack})`);
        if (r.dryRun) lines.push('', r.block, ...(r.design ? ['', r.design] : []));
        if (r.hint) lines.push(r.hint);
        return show(v, 'init', r, lines.join('\n'));
      }
      case 'add': {
        const { values: v, positionals } = parse('add');
        if (!positionals.length) {
          const list = listTemplates();
          return show(v, 'add', { templates: list }, ['Page templates (commmerce add <name>):', ...list.map((t) => `  ${t.slug.padEnd(10)} ${t.name}: ${t.use}${t.products_only ? ' Commmerce products only.' : ''}`)].join('\n'));
        }
        if (positionals.length > 1) fail('ERR_USAGE', `usage: ${PROG} add <template> [--stack name] [--out file] [--force] [--dry-run]`);
        const r = runAdd({ slug: positionals[0], dir: v.dir, stack: v.stack, out: v.out, force: !!v.force, dryRun: !!v['dry-run'], version: VERSION });
        const text = r.action === 'dry-run' ? r.code
          : [`${r.action === 'created' ? 'Created' : 'Replaced'} ${r.file}: ${r.name} (${r.stack}). Keep the layout, change the content:`, ...r.anatomy.map((a) => `- ${a.replace(/\x60/g, '')}`), `Docs: ${r.docs}`].join('\n');
        return show(v, 'add', r, text);
      }
      case 'docs': {
        const { values: v, positionals } = parse('docs');
        const r = docsTopic(positionals.join(' '), { detail: v.detail ?? 'brief', stack: v.stack ?? 'html' });
        return show(v, 'docs', { topic: r.topic, kind: r.kind, data: r.data, text: r.text }, r.text);
      }
      case 'search': {
        const { values: v, positionals } = parse('search');
        const q = positionals.join(' ').trim();
        if (!q) fail('ERR_USAGE', `usage: ${PROG} search <what the screen needs> [--limit n]`);
        if (q.length > 200) fail('ERR_USAGE', 'The query is too long.');
        const limit = v.limit === undefined ? 8 : Number(v.limit);
        if (!Number.isInteger(limit) || limit < 1 || limit > 30) fail('ERR_USAGE', '--limit must be a whole number from 1 to 30.');
        const found = search(components(), q, limit);
        const text = found.length ? found.map((c) => `${c.tag}  ${c.name}: ${c.summary}`).join('\n') + `\n\nDetails: ${PROG} docs <tag>. Patterns: ${PROG} docs patterns.`
          : `No component matches "${q}". Try other words, or ${PROG} docs pages for patterns and guides.`;
        return show(v, 'search', { query: q, components: found }, text);
      }
      case 'doctor': {
        const { values: v } = parse('doctor');
        const r = runDoctor({ dir: v.dir, cliVersion: VERSION });
        return show(v, 'doctor', r, formatDoctor(r), r.counts.fail || (v.strict && r.counts.warn) ? 1 : 0);
      }
      case 'upgrade': {
        const { values: v } = parse('upgrade');
        const r = runUpgrade({ dir: v.dir, to: v.to ?? VERSION, apply: !!v.apply, force: !!v.force, allowMajor: !!v['allow-major'] });
        return show(v, 'upgrade', r, formatUpgrade(r));
      }
      case 'manifest': {
        const { values: v } = parse('manifest');
        const m = manifest();
        return show({ ...v, json: !v.envelope }, 'manifest', m, '');
      }
      case 'mcp': {
        const client = createClient();
        // Without a key: look components and docs up, check pages locally, and get the key form link.
        const tools = localTools(client).filter((t) => client.hasKey || ANON_TOOLS.includes(t.name));
        const handle = createMcp({ name: MCP_NAME, version: VERSION, instructions: client.hasKey ? INSTRUCTIONS : ANON_INSTRUCTIONS, tools });
        await serveStdio(handle);
        return 0;
      }
      case 'check': {
        const { values: v, positionals: [url] } = parse('check');
        if (!url) fail('ERR_USAGE', `usage: ${PROG} check <url> [--json] [--strict] [--widths 390,1280]`);
        const widths = v.widths ? String(v.widths).split(',').map(Number) : undefined;
        const r = await checkPage(url, { widths });
        if (v.out) writeFileSync(String(v.out), JSON.stringify(r, null, 2));
        return show(v, 'check', r, formatCheck(r), r.counts.blocker || (v.strict && r.counts.major) ? 1 : 0);
      }
      case 'submit': {
        const { values: v, positionals } = parse('submit');
        // --images a.png b.png: the extra files arrive as positionals after the first.
        const url = positionals[0];
        const images = v.images ? [...v.images, ...positionals] : undefined;
        const base = images ? undefined : url;
        if (!v.app || (!base && !images)) fail('ERR_USAGE', `usage: ${PROG} submit <url> --app <name> [--screen name=/path ...] | submit --images <file...> --app <name>`);
        const client = createClient();
        if (!client.hasKey) fail('ERR_NO_KEY', KEY_HELP);
        const screens = (v.screen ?? []).map((/** @type {string} */ x) => { const i = x.indexOf('='); if (i < 1) fail('ERR_USAGE', `--screen ${x}: use name=/path`); return { name: x.slice(0, i), path: x.slice(i + 1) }; });
        err(images ? `Reading ${images.length} image(s)...` : `Taking screenshots of ${screens.length || 1} screen(s) at 390, 768 and 1280px...`);
        const prep = await prepareSubmission({ app: String(v.app), url: base, screens, images, questions: v.question, sourceFiles: v.source, allowFiles: v['allow-file'], resubmissionOf: v['resubmission-of'] });
        const { emails, phones } = prep.personal;
        if (prep.fromFiles) err(`Reminder: ${DEMO_DATA_RULE} (the text inside image files isn't checked; source files are.)`);
        if (emails.length || phones.length) {
          err(`Warning: ${DEMO_DATA_RULE}\nFound in ${prep.personal.where.join(', ') || 'the submission'}: ${[...emails, ...phones].slice(0, 10).map(mask).join(', ')}`);
          if (!v.yes) fail('ERR_USAGE', 'Not sent. Replace them with demo data (e.g. name@example.com), or re-run with --yes if they are fake.');
        }
        for (const x of prep.summary) err(`  ${x}`);
        const res = await client.submitReview(prep.body);
        if (!v.wait) return show(v, 'submit', res, `Submitted privately: ${res.id}\nOnly Commmerce and your team see it. Result: ${PROG} wait ${res.id}`);
        err(`Submitted privately: ${res.id}. Waiting for the review...`);
        return await doWait(client, res.id, Number(v.timeout ?? 1800), v, show);
      }
      case 'key': {
        const { values: v, positionals: [sub] } = parse('key');
        // --kind is still accepted (1.22 to 1.24 scripts pass it); the form decides the kind from the email.
        if (sub !== 'request') fail('ERR_USAGE', `usage: ${PROG} key request [--email <work email>] [--name <name>] [--team <team or app>]`);
        const res = keyFormAnswer(v);
        return show(v, 'key', res, `${res.message}\n${res.form_url}`);
      }
      case 'status': {
        const { values: v, positionals: [id] } = parse('status');
        if (!id) fail('ERR_USAGE', `usage: ${PROG} status <id>`);
        const item = await createClient().getItem(id);
        return show(v, 'status', item, formatItem(item));
      }
      case 'wait': {
        const { values: v, positionals: [id] } = parse('wait');
        if (!id) fail('ERR_USAGE', `usage: ${PROG} wait <id> [--timeout seconds]`);
        return await doWait(createClient(), id, Number(v.timeout ?? 1800), v, show);
      }
      case 'request-component': {
        const { values: v } = parse('request-component');
        const need = textOption(v, 'need'), example = textOption(v, 'example');
        if (!v.name || !need || !v.app) fail('ERR_USAGE', `usage: ${PROG} request-component --name <name> --need <text> | --need-file <path> --app <app> [--example <text> | --example-file <path>]`);
        const res = await createClient().requestComponent({ name: String(v.name), need, app: String(v.app), ...(example ? { example } : {}) });
        return show(v, 'request-component', res, `Requested privately: ${res.id}. The reply comes back here: ${PROG} status ${res.id}`);
      }
      case 'feedback': {
        const { values: v } = parse('feedback');
        const body = textOption(v, 'body');
        if (!v.kind || !v.title || !body) fail('ERR_USAGE', `usage: ${PROG} feedback --kind bug|refinement|question --title <title> --body <text> | --body-file <path> [--app <app>]`);
        const res = await createClient().sendFeedback({ kind: String(v.kind), title: String(v.title), body, ...(v.app ? { app: String(v.app) } : {}) });
        return show(v, 'feedback', res, `Sent privately: ${res.id}. The reply comes back here: ${PROG} status ${res.id}`);
      }
      default:
        fail('ERR_UNKNOWN_COMMAND', `Unknown command "${cmd}". Run ${PROG} help.`);
        return 2;
    }
  } catch (e) {
    const { code, message } = classify(e);
    if (wantsEnvelope) { out(JSON.stringify(envelope(cmd ?? 'help', null, { code, message }, false))); return 2; }
    if (code === 'ERR_UNKNOWN_COMMAND' || code === 'ERR_USAGE' && /** @type {any} */ (e).code?.startsWith?.('ERR_PARSE_ARGS')) { err(`${message}\n\n${help()}`); return 2; }
    err(cmd === 'init' && e instanceof CliError ? `init: ${message}` : message);
    return 2;
  }
}

/**
 * @param {ReturnType<typeof createClient>} client @param {string} id @param {number} timeoutS @param {any} v
 * @param {(v: any, type: string, data: any, text: string, code?: number) => number} show
 */
async function doWait(client, id, timeoutS, v, show) {
  let last = '';
  const quiet = v.json || v.envelope;
  const { item, timedOut } = await waitFor(client, id, { timeoutS, onPoll: (i) => { if (!quiet && i.status !== last) { err(`${id}: ${i.status}`); last = i.status; } } });
  const code = timedOut || item.status === 'needs-owner' ? 3 : exitFor(item);
  show(v, 'wait', item, formatItem(item), code);
  if (timedOut) err(`Still ${item.status} after ${timeoutS}s. Check later: ${PROG} status ${id}`);
  else if (item.status === 'needs-owner') err(`Waiting for a decision at Commmerce; you will get the reply here (${PROG} status).`);
  return code;
}
