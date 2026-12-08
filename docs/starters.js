// The framework starter apps (examples/<dir>/). scripts/build-docs.mjs copies these files into docs/vendor/<dir>/,
// and the Frameworks page links each one for download. Source files only: no node_modules/, dist/ or .next/.
const SPEC = ['tests/app.spec.js', 'Browser tests (the same five for every framework): the table renders, the modal opens and closes from state (also after Esc), the fields are two-way bound, `required` blocks submission, submitting reads FormData and adds a row.'];
const LOCK = ['package-lock.json', 'Exact versions of every dependency, for `npm ci`.'];
const GITIGNORE = ['.gitignore', 'Keeps installed packages and build output out of git.'];

// The Node and PHP app starters (examples/app-starter, examples/app-starter-php): the docs tables and
// scripts/build-docs.mjs both use these lists, so every file the docs offer is copied (review P1).
export const STARTER_FILES = [
  ['README.md', 'How to run it, the settings, and what to change first.'],
  ['package.json', 'Scripts: `vendor`, `start`, `test`. No dependencies.'],
  ['server.mjs', 'Serves the page; verifies the session token (API key and issuer) on every `/api/*` request; serves only installed stores; `frame-ancestors` limited to the admin.'],
  ['public/index.html', 'The app page: Commmerce UI components and App Bridge (theme, `autoResize`, save bar, toast, modal, resource picker).'],
  ['dev-admin.html', 'Development only: a stand-in admin on another origin, running the reference host.'],
  ['fetch-vendor.mjs', 'Downloads one pinned version of the hosted build into `vendor/`, checking every file against `vendor-integrity.json`.'],
  ['vendor-integrity.json', 'The SHA-256 of every hosted file, per version. `fetch-vendor.mjs` writes nothing that does not match.'],
  ['test/server.test.mjs', 'Backend tests: 401 for bad tokens, 403 for stores that did not install the app, the CSP header.'],
  ['test/pattern.test.mjs', 'Backend tests with `COMMMERCE_ADMIN_ORIGIN=https://*.commmerce.com`: any admin subdomain accepted, look-alikes refused. Skipped with an App Bridge build that has no patterns.'],
  ['.gitignore', 'Keeps `vendor/` out of git.'],
];
export const STARTER_PHP_FILES = [
  ['README.md', 'How to run it, the settings, and nginx and Apache set-up.'],
  ['index.php', 'Front controller: serves the page; verifies the session token (API key and issuer) on every `/api/*` request; serves only installed stores; `frame-ancestors` limited to the admin.'],
  ['lib/SessionToken.php', '`SessionToken::verify()`: the same checks as `verifySessionToken`. Copy it into any PHP app.'],
  ['public/index.html', 'The app page (the same as the Node starter\'s).'],
  ['public/dev-admin.html', 'Development only: a stand-in admin on another origin.'],
  ['fetch-vendor.php', 'Downloads one pinned version of the hosted build into `vendor/`, checking every file against `vendor-integrity.json`.'],
  ['vendor-integrity.json', 'The SHA-256 of every hosted file, per version. `fetch-vendor.php` writes nothing that does not match.'],
  ['tests/run.php', 'Session-token tests: wrong secret, app, issuer (exact and `https://*.commmerce.com` patterns, look-alikes included), expired, `alg: none`, malformed, plus the shared vectors.'],
  ['tests/session-token-vectors.json', 'Tokens with the answer both ports must give (the same file as App Bridge\'s). `run.php` fails if it is missing.'],
  ['.htaccess', 'Apache: routes every request to `index.php` and passes the `Authorization` header to PHP.'],
  ['.gitignore', 'Keeps `vendor/` out of git.'],
];

export const FRAMEWORK_STARTERS = [
  { id: 'vue', name: 'Vue 3', dir: 'vue-starter', stack: 'Vite 6 and Vue 3.5', files: [
    ['README.md', 'How to run and test it, and a table of how each binding works.'],
    ['package.json', 'Scripts: `dev`, `build`, `preview`, `test`. Commmerce packages pinned to one version.'], LOCK,
    ['index.html', 'The page Vite serves.'],
    ['vite.config.mjs', 'The Vue plugin with `isCustomElement` for `cm-` tags.'],
    ['playwright.config.js', 'Runs the tests in Chromium against the built app.'],
    ['src/main.js', 'Loads fonts and tokens, registers the elements, mounts the app.'],
    ['src/App.vue', 'The orders table, the modal and the form.'],
    ['src/data.js', 'Sample orders and the row built from `FormData`.'],
    ['src/app.css', 'Page background and type from the tokens.'],
    SPEC, GITIGNORE,
  ] },
  { id: 'angular', name: 'Angular', dir: 'angular-starter', stack: 'Angular 22 (standalone, zoneless, signals)', files: [
    ['README.md', 'How to run and test it, and a table of how each binding works.'],
    ['package.json', 'Scripts: `dev`, `build`, `preview`, `test`. Commmerce packages pinned to one version.'], LOCK,
    ['angular.json', 'Build config: fonts and tokens in `styles`.'],
    ['tsconfig.json', 'Strict TypeScript and strict templates.'],
    ['serve.mjs', 'Serves the built app for the tests (no extra packages).'],
    ['playwright.config.js', 'Runs the tests in Chromium against the built app.'],
    ['src/index.html', 'The page.'],
    ['src/main.ts', 'Registers the elements and bootstraps the app.'],
    ['src/styles.css', 'Page background and type from the tokens.'],
    ['src/app/app.component.ts', 'The component: `CUSTOM_ELEMENTS_SCHEMA`, signals, the submit handler.'],
    ['src/app/app.component.html', 'The orders table, the modal and the form.'],
    ['src/app/data.ts', 'Sample orders (typed with the package\'s `DataTableColumn`, `SelectOption`).'],
    SPEC, GITIGNORE,
  ] },
  { id: 'svelte', name: 'Svelte 5', dir: 'svelte-starter', stack: 'Vite 6 and Svelte 5.57', files: [
    ['README.md', 'How to run and test it, and a table of how each binding works.'],
    ['package.json', 'Scripts: `dev`, `build`, `preview`, `test`. Commmerce packages pinned to one version.'], LOCK,
    ['index.html', 'The page Vite serves.'],
    ['vite.config.mjs', 'The Svelte plugin; silences two a11y warnings for `cm-button` only.'],
    ['playwright.config.js', 'Runs the tests in Chromium against the built app.'],
    ['src/main.js', 'Loads fonts and tokens, registers the elements, mounts the app.'],
    ['src/App.svelte', 'The orders table, the modal and the form.'],
    ['src/data.js', 'Sample orders and the row built from `FormData`.'],
    ['src/app.css', 'Page background and type from the tokens.'],
    SPEC, GITIGNORE,
  ] },
  { id: 'next', name: 'Next.js', dir: 'next-starter', stack: 'Next.js 16 App Router, React 19 and `@commmerce/ui-react`', files: [
    ['README.md', 'How to run and test it, and exactly what server rendering needs.'],
    ['package.json', 'Scripts: `dev`, `build`, `start`, `test`. Commmerce packages pinned to one version.'], LOCK,
    ['next.config.mjs', 'Empty: nothing special is needed.'],
    ['playwright.config.js', 'Runs the tests in Chromium against `next start`.'],
    ['app/layout.jsx', 'Loads fonts and tokens; the `<html>` element.'],
    ['app/page.jsx', 'Server component: renders the client component.'],
    ['app/Orders.jsx', '`\'use client\'`: the table, the modal and the form, with the React wrappers.'],
    ['app/data.js', 'Sample orders and the row built from `FormData`.'],
    ['app/app.css', 'Page background and type from the tokens.'],
    SPEC, GITIGNORE,
  ] },
];
