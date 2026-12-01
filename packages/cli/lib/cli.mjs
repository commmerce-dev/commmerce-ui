// commmerce (and the commmerce-review alias in @commmerce/review): the CLI. Exit codes: 0 ok, 1 blockers / changes needed / failed review, 2 usage or setup error,
// 3 timed out waiting.
import { parseArgs } from 'node:util';
import { readFileSync, writeFileSync } from 'node:fs';
import { createClient, waitFor, KEY_HELP, ApiError } from './api.mjs';
import { checkPage, formatCheck } from './check.mjs';
import { prepareSubmission, DEMO_DATA_RULE } from './submit.mjs';
import { mask } from './shoot.mjs';
import { SetupError } from './browser.mjs';
import { createMcp, serveStdio } from './mcp-protocol.mjs';
import { localTools, INSTRUCTIONS, ANON_INSTRUCTIONS, ANON_TOOLS } from './tools.mjs';
import { runInit, InitError } from './init.mjs';

const VERSION = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')).version;

let PROG = 'commmerce';
// The MCP server name stays the same under both commands (existing agent setups and the remote server use it).
const MCP_NAME = 'commmerce-review';

/** @param {string} [prog] */
export const help = (prog = PROG) => `${prog} ${VERSION}: set up, look up, check and review what you build with Commmerce UI, from your coding agent or CI.

PRIVATE BY DEFAULT: everything you send (here, through the MCP server, or the feedback form) is seen only
by Commmerce and your team, never published. Replies come back only to you: \`${prog} status <id>\` / get_review,
or the form's private status link. Screenshots and source are deleted 30 days after a review is done. Send demo data only.
Public GitHub issues are optional, only if you want to report a library bug in public.

Usage: ${prog} <command> [options]

Commands
  init                        Write a short Commmerce UI cheat sheet for coding agents into AGENTS.md / CLAUDE.md
                              (every one that exists; else a new AGENTS.md). Only its own marked block is changed;
                              run it again after upgrading. Local only, no prompts, nothing is sent.
      --file <path>           write to this file instead (repeat; .md, inside the project)
      --stack <name>          html, react, next, vue, angular, svelte or flutter (default: detected)
      --dry-run               show what would change, write nothing        --json   JSON output
  mcp                         Run the MCP server on stdio (for Claude Code, Codex and other agents). Without a key it
                              offers component lookup, check_page and request_key.
  check <url>                 Check a running page locally (no AI, nothing is sent): Commmerce UI present and version,
                              axe-core, sideways scroll at 320/390/768/1280px, text under 12px, targets under 24px,
                              native controls where a cm-* component exists. Exits 1 on blockers (use it in CI).
      --json                  JSON output          --strict   also fail on major findings
      --widths 390,1280       widths to check      --out <file>  also write the JSON report to a file
  submit <url>                Take screenshots locally at 390, 768 and 1280px and send them for review.
      --screen name=/path     a screen (path relative to <url>); repeat, up to 4. Default: the url itself.
      --images <file...>      send image files instead (name@width=path, name=path or path); up to 12.
      --app <name>            your app or product (required)
      --question <text>       what to look at; repeat
      --source <file>         include the screen's markup/code; repeat (200 KB total)
      --resubmission-of <id>  previous review of the same screens
      --yes                   send even though emails/phone numbers are visible (you confirm they are demo data)
      --wait                  wait for the result (like \`wait\`)
  status <id>                 Show a review, component request or feedback item.
  wait <id>                   Poll until done. Exits 0 approved, 1 changes needed / needs a component / failed,
      --timeout <s>           3 timed out (default 1800s). --json for JSON.
  key request                 Get a review key by email (no key needed). Commmerce emails it with the command to add it.
      --email <work email> --name <name> --team <team or app> [--kind internal|third-party]
  request-component           Ask for a component Commmerce UI doesn't have.
      --name <n> --need <text> --app <name> [--example <text or @file>]
  feedback                    Report a bug, suggest a refinement or ask a question.
      --kind bug|refinement|question --title <t> --body <text or @file> [--app <name>]

Environment
  COMMMERCE_REVIEW_KEY        your key (submit, status, wait, request-component, feedback). Get one with
                              \`${prog} key request\`. check and component lookup need no key.
  COMMMERCE_REVIEW_URL        API base (default https://commmerce.com/commmerceui/api/v1)

Docs: https://commmerce.com/commmerceui/#apps--review
Feedback form (no key needed): https://commmerce.com/commmerceui/#apps--feedback`;

/** @param {string | undefined} v */
const fileOrText = (v) => (v?.startsWith('@') ? readFileSync(v.slice(1), 'utf8') : v);
const out = (/** @type {string} */ s) => process.stdout.write(`${s}\n`);
const err = (/** @type {string} */ s) => process.stderr.write(`${s}\n`);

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

/** @param {string[]} argv @param {{ prog?: string }} [opts] prog: the command name shown in help and messages @returns {Promise<number>} */
export async function main(argv, opts = {}) {
  PROG = opts.prog ?? 'commmerce';
  const [cmd, ...rest] = argv;
  /** @type {(options: any) => { values: any, positionals: string[] }} */
  const parse = (options) => parseArgs({ args: rest, options: { json: { type: 'boolean' }, ...options }, allowPositionals: true });
  try {
    switch (cmd) {
      case undefined: case 'help': case '--help': case '-h': out(help()); return 0;
      case '--version': case '-v': case 'version': out(VERSION); return 0;
      case 'init': {
        const { values: v } = parse({ file: { type: 'string', multiple: true }, stack: { type: 'string' }, 'dry-run': { type: 'boolean' } });
        const r = runInit({ files: v.file, stack: v.stack, dryRun: !!v['dry-run'], version: VERSION });
        if (v.json) { out(JSON.stringify(r, null, 2)); return 0; }
        const say = r.dryRun
          ? { created: 'Would create', added: 'Would add the cheat sheet to', updated: 'Would update', unchanged: 'Already up to date:' }
          : { created: 'Created', added: 'Added the cheat sheet to', updated: 'Updated', unchanged: 'Already up to date:' };
        for (const f of r.files) out(`${say[f.action]} ${f.file} (Commmerce UI ${r.version}, ${r.stack})`);
        if (r.dryRun) out(`\n${r.block}`);
        if (r.hint) out(r.hint);
        return 0;
      }
      case 'mcp': {
        const client = createClient();
        // Without a key: look components up, check pages locally, and request a key.
        const tools = localTools(client).filter((t) => client.hasKey || ANON_TOOLS.includes(t.name));
        const handle = createMcp({ name: MCP_NAME, version: VERSION, instructions: client.hasKey ? INSTRUCTIONS : ANON_INSTRUCTIONS, tools });
        await serveStdio(handle);
        return 0;
      }
      case 'check': {
        const { values: v, positionals: [url] } = parse({ strict: { type: 'boolean' }, widths: { type: 'string' }, out: { type: 'string' } });
        if (!url) { err(`usage: ${PROG} check <url> [--json] [--strict] [--widths 390,1280]`); return 2; }
        const widths = v.widths ? String(v.widths).split(',').map(Number) : undefined;
        const r = await checkPage(url, { widths });
        if (v.out) writeFileSync(String(v.out), JSON.stringify(r, null, 2));
        out(v.json ? JSON.stringify(r, null, 2) : formatCheck(r));
        return r.counts.blocker || (v.strict && r.counts.major) ? 1 : 0;
      }
      case 'submit': {
        const { values: v, positionals } = parse({
          screen: { type: 'string', multiple: true }, images: { type: 'string', multiple: true }, app: { type: 'string' },
          question: { type: 'string', multiple: true }, source: { type: 'string', multiple: true }, 'resubmission-of': { type: 'string' },
          yes: { type: 'boolean' }, wait: { type: 'boolean' }, timeout: { type: 'string' },
        });
        // --images a.png b.png: the extra files arrive as positionals after the first.
        const url = positionals[0];
        const images = v.images ? [...v.images, ...positionals] : undefined;
        const base = images ? undefined : url;
        if (!v.app || (!base && !images)) { err(`usage: ${PROG} submit <url> --app <name> [--screen name=/path ...] | submit --images <file...> --app <name>`); return 2; }
        const client = createClient();
        if (!client.hasKey) { err(KEY_HELP); return 2; }
        const screens = (v.screen ?? []).map((/** @type {string} */ s) => { const i = s.indexOf('='); if (i < 1) throw new Error(`--screen ${s}: use name=/path`); return { name: s.slice(0, i), path: s.slice(i + 1) }; });
        err(images ? `Reading ${images.length} image(s)...` : `Taking screenshots of ${screens.length || 1} screen(s) at 390, 768 and 1280px...`);
        const prep = await prepareSubmission({ app: String(v.app), url: base, screens, images, questions: v.question, sourceFiles: v.source, resubmissionOf: v['resubmission-of'] });
        const { emails, phones } = prep.personal;
        if (prep.fromFiles) err(`Reminder: ${DEMO_DATA_RULE} (image files can't be scanned.)`);
        if (emails.length || phones.length) {
          err(`Warning: ${DEMO_DATA_RULE}\nVisible on the page: ${[...emails, ...phones].slice(0, 10).map(mask).join(', ')}`);
          if (!v.yes) { err('Not sent. Replace them with demo data (e.g. name@example.com), or re-run with --yes if they are fake.'); return 2; }
        }
        for (const s of prep.summary) err(`  ${s}`);
        const res = await client.submitReview(prep.body);
        if (!v.wait) { out(v.json ? JSON.stringify(res, null, 2) : `Submitted privately: ${res.id}\nOnly Commmerce and your team see it. Result: ${PROG} wait ${res.id}`); return 0; }
        err(`Submitted privately: ${res.id}. Waiting for the review...`);
        return await doWait(client, res.id, Number(v.timeout ?? 1800), !!v.json);
      }
      case 'key': {
        const { values: v, positionals: [sub] } = parse({ email: { type: 'string' }, name: { type: 'string' }, team: { type: 'string' }, kind: { type: 'string' } });
        if (sub !== 'request' || !v.email || !v.name || !v.team) { err(`usage: ${PROG} key request --email <work email> --name <name> --team <team or app> [--kind internal|third-party]`); return 2; }
        const res = await createClient().requestKey({ email: String(v.email), name: String(v.name), team: String(v.team), ...(v.kind ? { kind: String(v.kind) } : {}) });
        out(v.json ? JSON.stringify(res, null, 2) : `${res.message}\nKind: ${res.kind}, team ${res.team}, ${res.daily_quota} submissions a day.`);
        return 0;
      }
      case 'status': {
        const { values: v, positionals: [id] } = parse({});
        if (!id) { err(`usage: ${PROG} status <id>`); return 2; }
        const item = await createClient().getItem(id);
        out(v.json ? JSON.stringify(item, null, 2) : formatItem(item));
        return 0;
      }
      case 'wait': {
        const { values: v, positionals: [id] } = parse({ timeout: { type: 'string' } });
        if (!id) { err(`usage: ${PROG} wait <id> [--timeout seconds]`); return 2; }
        return await doWait(createClient(), id, Number(v.timeout ?? 1800), !!v.json);
      }
      case 'request-component': {
        const { values: v } = parse({ name: { type: 'string' }, need: { type: 'string' }, app: { type: 'string' }, example: { type: 'string' } });
        if (!v.name || !v.need || !v.app) { err(`usage: ${PROG} request-component --name <name> --need <text> --app <app> [--example <text or @file>]`); return 2; }
        const res = await createClient().requestComponent({ name: String(v.name), need: String(fileOrText(String(v.need))), app: String(v.app), ...(v.example ? { example: fileOrText(String(v.example)) } : {}) });
        out(v.json ? JSON.stringify(res, null, 2) : `Requested privately: ${res.id}. The reply comes back here: ${PROG} status ${res.id}`);
        return 0;
      }
      case 'feedback': {
        const { values: v } = parse({ kind: { type: 'string' }, title: { type: 'string' }, body: { type: 'string' }, app: { type: 'string' } });
        if (!v.kind || !v.title || !v.body) { err(`usage: ${PROG} feedback --kind bug|refinement|question --title <title> --body <text or @file> [--app <app>]`); return 2; }
        const res = await createClient().sendFeedback({ kind: String(v.kind), title: String(v.title), body: String(fileOrText(String(v.body))), ...(v.app ? { app: String(v.app) } : {}) });
        out(v.json ? JSON.stringify(res, null, 2) : `Sent privately: ${res.id}. The reply comes back here: ${PROG} status ${res.id}`);
        return 0;
      }
      default:
        err(`Unknown command "${cmd}".\n\n${help()}`);
        return 2;
    }
  } catch (e) {
    if (e instanceof InitError) { err(`init: ${e.message}`); return 2; }
    if (e instanceof SetupError || (e instanceof ApiError && [0, 400, 401, 403, 404, 413, 429].includes(e.status))) { err(e.message); return 2; }
    if (e instanceof Error && e.name === 'TypeError' && /** @type {any} */ (e).code?.startsWith?.('ERR_PARSE_ARGS')) { err(`${e.message}\n\n${help()}`); return 2; }
    err(e instanceof Error ? e.message : String(e));
    return 2;
  }
}

/** @param {ReturnType<typeof createClient>} client @param {string} id @param {number} timeoutS @param {boolean} json */
async function doWait(client, id, timeoutS, json) {
  let last = '';
  const { item, timedOut } = await waitFor(client, id, { timeoutS, onPoll: (i) => { if (!json && i.status !== last) { err(`${id}: ${i.status}`); last = i.status; } } });
  out(json ? JSON.stringify(item, null, 2) : formatItem(item));
  if (timedOut) { err(`Still ${item.status} after ${timeoutS}s. Check later: ${PROG} status ${id}`); return 3; }
  if (item.status === 'needs-owner') { err(`Waiting for a decision at Commmerce; you will get the reply here (${PROG} status).`); return 3; }
  return exitFor(item);
}
