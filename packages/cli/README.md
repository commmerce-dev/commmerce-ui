# @commmerce/cli

The Commmerce UI command line tool and MCP server, for coding agents and CI: set a project up for agents, look
components up, check a page locally, and get a private design and code review from Commmerce.

```sh
npx @commmerce/cli init      # writes the rules for agents into AGENTS.md / CLAUDE.md, and the look into DESIGN.md
```

`init` writes a short section between `<!-- commmerce-ui:start -->` and `<!-- commmerce-ui:end -->` into every
`AGENTS.md` / `CLAUDE.md` in the project (or creates `AGENTS.md`), set for your stack (detected; `--stack` to choose).
It also writes `DESIGN.md`: the system's look for design and coding agents (colour roles with light and dark values,
type, spacing, shape, elevation, motion and voice), generated from the tokens of this version.
Run it again after upgrading. It changes nothing outside its markers, writes only `.md` files inside the project (never
through a symbolic link), asks no questions and sends nothing. `--file <path>`, `--dry-run`, `--json`.
Working with AI: https://commmerce.com/commmerceui/#start--ai

```sh
npx @commmerce/cli add                      # list the page templates
npx @commmerce/cli add list                 # orders.html, or OrdersPage.jsx in a React project
```

`add` starts a new page from a template (list, detail, form, settings, dashboard, wizard; shell is the admin frame for
Commmerce products): a complete page with the standard layout, in your stack (detected; `--stack` to choose). Keep the
layout and change the content. It writes one file inside the project, never replaces one without `--force`, and never
writes through a symbolic link or creates folders. `--out <file>`, `--dry-run`, `--json`. Agents get the same code from
the MCP tool `get_template`. Templates: https://commmerce.com/commmerceui/#templates

```sh
npx @commmerce/cli docs data-table          # a component's reference as text (--detail full for everything)
npx @commmerce/cli docs patterns            # the patterns; also: pages, foundations, components, rules
npx @commmerce/cli docs confirm-delete      # a pattern, foundation (scale, tokens) or guide page as text
npx @commmerce/cli search "date filter"     # find components for what a screen needs
npx @commmerce/cli doctor                   # check the project; exits 1 on failures (--strict: also on warnings)
npx @commmerce/cli@latest upgrade           # what an upgrade would change; --apply to write it (needs a clean git tree)
npx @commmerce/cli manifest                 # every command, option, MCP tool, error code and exit code, as JSON
```

Every command takes `--envelope`: one JSON object on stdout, results and errors alike:
`{ apiVersion, type, ok, data, error: { code, message } | null, meta }`. Error codes keep their meaning (new ones may be
added, none removed). `--json` prints just the result, as before. Exit codes: 0 ok, 1 problems found, 2 error or refusal,
3 `wait` timed out.

This package was called `@commmerce/review` before 1.22.0. That name still works (same commands, as `commmerce-review`)
and stays published for every 1.x release.

**Private by default.** What you send (from here, the MCP server, or the feedback form,
https://commmerce.com/commmerceui/#apps--feedback) is seen only by Commmerce and your team, and never published. Replies come back only to you
(`commmerce status <id>`, `get_review`, or the form's private status link). Screenshots and source are deleted 30 days after
a review is done. Send demo data only. Public GitHub issues are optional, only if you want to report a library bug in public.
This is how Commmerce's review service works. If you set `COMMMERCE_REVIEW_URL` to another address (https only, or http on
localhost), the CLI warns on stderr that the promise doesn't cover it: that service's owner decides.

Docs: https://commmerce.com/commmerceui/#apps--review

## Key

`submit`, `status`, `wait`, `request-component` and `feedback` need a review key in `COMMMERCE_REVIEW_KEY`. Get one by
email from the key form, https://commmerce.com/commmerceui/#apps--key (it has an anti-spam check, so you send it
yourself; `npx @commmerce/cli key request --email you@company.com` prints its link with your details filled in, and so
does the MCP tool `request_key`). `check` and the component lookup need no key.

## Agents

Claude Code, one command, no key needed:

```sh
claude mcp add --transport http commmerce-review https://commmerce.com/commmerceui/api/mcp
```

Then ask Claude for a key ("Get me a Commmerce UI review key: my email is ..., team ..."). Commmerce emails it with the
command that adds it. The local server (also checks pages and takes screenshots on your machine):

```sh
claude mcp add commmerce-review --env COMMMERCE_REVIEW_KEY=cmr_your_key -- npx -y @commmerce/cli mcp
```

Codex (`~/.codex/config.toml`):

```toml
[mcp_servers.commmerce-review]
command = "npx"
args = ["-y", "@commmerce/cli", "mcp"]
env = { COMMMERCE_REVIEW_KEY = "cmr_your_key" }
```

Remote MCP server (Streamable HTTP, same tools; `check_page` there explains how to run the check locally):
`https://commmerce.com/commmerceui/api/mcp` with the header `Authorization: Bearer cmr_your_key`.

Tools: `request_key`, `search_components`, `get_component`, `get_docs`, `check_page`, `submit_review`, `get_review`, `request_component`, `send_feedback`.

## Command line

`check` and `submit` use Playwright (an optional peer dependency): `npm install --save-dev playwright` and
`npx playwright install chromium`.

```sh
npx @commmerce/cli check http://localhost:5173/orders           # exits 1 on blockers; --json, --strict
npx @commmerce/cli submit http://localhost:5173 --app "Orders app" --screen orders=/orders --wait
npx @commmerce/cli submit --images orders@390=phone.png orders@1280=desktop.png --app "Orders app"
npx @commmerce/cli key request --email you@company.com --name "Your name" --team "Orders app"   # prints the key form link
npx @commmerce/cli status rv_abc123
npx @commmerce/cli request-component --name "Swimlanes" --need "Group board columns by owner" --app "CRM"
npx @commmerce/cli feedback --kind bug --title "Select clips at 320px" --body "Steps: ..."
npx @commmerce/cli help
```

`check` looks for: Commmerce UI on the page and its version, `cm-*` tags that aren't defined, axe-core (WCAG 2.2 A and
AA), sideways scroll at 320, 390, 768 and 1280px, text under 12px, targets under 24px, and native controls where a
`cm-*` component exists. Nothing is sent anywhere.

`submit` takes screenshots at 390, 768 and 1280px on your machine (localhost works). It warns when emails or phone
numbers are visible and sends only with `--yes`.

Made and maintained by Commmerce. See LICENSE.md.
