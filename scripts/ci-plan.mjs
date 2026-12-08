// Decides what a CI run must test (owner's fast-CI rules, 17 Nov 2026).
// - Pushes to main, tags and manual runs test everything.
// - Pull requests test only what the change can reach: a package's own changed tests (vitest --changed follows the
//   import graph), every test of the packages downstream of it, and only the starters whose folder changed.
// - Lockfiles, package.json, configs, CI files, scripts and the generated packages (tokens, icons) force a full run.
// Writes `tests` (JSON: suite -> "full" | "changed" | "skip"), `starters` (JSON array) and `review` ("true" when the
// @commmerce/cli suite (and the @commmerce/review wrapper) can be reached: packages/cli, packages/review, the docs content
// it bundles, or packages/ui) and `a11y` ("true" when the accessibility audit can be reached: the components, tokens,
// icons or anything under docs/, where the examples it audits live) to $GITHUB_OUTPUT.
// Locally: node scripts/ci-plan.mjs [base-ref]  (prints the plan for the diff against base-ref).
import { execFileSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

export const STARTERS = ['react-starter', 'vue-starter', 'svelte-starter', 'angular-starter', 'next-starter'];
export const PACKAGES = ['ui', 'ui-react', 'app-bridge'];
// Packages whose tests import another package's build: a change upstream runs all of their tests.
const DOWNSTREAM = { ui: ['ui-react', 'app-bridge'], 'ui-react': [], 'app-bridge': [] };

const FORCE_FULL = [
  /(^|\/)package-lock\.json$/,
  /^package\.json$/, /^packages\/[^/]+\/package\.json$/,
  /^\.github\//, /^scripts\//, /^\.oxlintrc\.json$/,
  /(^|\/)tsconfig[^/]*\.json$/, /(^|\/)[^/]+\.config\.[cm]?[jt]s$/,
  /^packages\/(tokens|icons)\//, // generated CSS, JSON and icon modules every component builds on
];

// What the @commmerce/cli and @commmerce/review tests depend on: the packages, the docs content and router (the docs pages
// are opened in a browser), the docs pages the cli bundles as text (app.js, site.js, releases.js, starters.js, templates.js) and the ui API.
const REVIEW_INPUTS = [/^packages\/(cli|review)\//, /^docs\/(content|app|site|releases|starters|templates)\.js$/, /^packages\/ui\//];
// What scripts/a11y-audit.mjs checks: every docs example of every component, styled by the tokens, with the icons.
const A11Y_INPUTS = [/^packages\/(ui|tokens|icons)\//, /^docs\//];

export function plan({ event, changed }) {
  const all = { tests: Object.fromEntries(PACKAGES.map((p) => [p, 'full'])), starters: STARTERS, review: true, a11y: true, reason: '' };
  if (event !== 'pull_request') return { ...all, reason: `${event}: everything runs` };
  const forced = changed.find((f) => FORCE_FULL.some((re) => re.test(f)));
  if (forced) return { ...all, reason: `${forced} changed: everything runs` };
  const tests = Object.fromEntries(PACKAGES.map((p) => [p, 'skip']));
  for (const p of PACKAGES) {
    if (!changed.some((f) => f.startsWith(`packages/${p}/`))) continue;
    if (tests[p] === 'skip') tests[p] = 'changed';
    for (const d of DOWNSTREAM[p]) tests[d] = 'full';
  }
  const starters = STARTERS.filter((s) => changed.some((f) => f.startsWith(`examples/${s}/`)));
  const review = changed.some((f) => REVIEW_INPUTS.some((re) => re.test(f)));
  const a11y = changed.some((f) => A11Y_INPUTS.some((re) => re.test(f)));
  return { tests, starters, review, a11y, reason: `pull request: ${changed.length} files changed` };
}

// The files a pull request changes. `base` comes from the environment (GITHUB_BASE_REF is a branch name, which anyone
// opening a pull request against a branch they named can shape), so it is checked as a ref and passed as an argument,
// never through a shell (review R39).
export function changedFiles(base, run = execFileSync) {
  if (typeof base !== 'string' || !/^[A-Za-z0-9][\w./-]*$/.test(base) || base.includes('..')) {
    throw new Error(`ci-plan: not a usable base ref: ${JSON.stringify(base)}`);
  }
  return run('git', ['diff', '--name-only', `${base}...HEAD`]).toString().split('\n').filter(Boolean);
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const event = process.env.GITHUB_EVENT_NAME ?? (process.argv[2] ? 'pull_request' : 'push');
  const base = process.env.GITHUB_BASE_REF ? `origin/${process.env.GITHUB_BASE_REF}` : process.argv[2];
  const changed = event === 'pull_request'
    ? changedFiles(base)
    : [];
  const p = plan({ event, changed });
  console.log(p.reason);
  console.log(JSON.stringify({ tests: p.tests, starters: p.starters, review: p.review, a11y: p.a11y }, null, 2));
  if (process.env.GITHUB_OUTPUT) {
    appendFileSync(process.env.GITHUB_OUTPUT,
      `tests=${JSON.stringify(p.tests)}\nstarters=${JSON.stringify(p.starters)}\nreview=${p.review}\na11y=${p.a11y}\n` +
      `any_tests=${Object.values(p.tests).some((m) => m !== 'skip')}\n`);
  }
}
