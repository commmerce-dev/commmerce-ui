# Commmerce UI

The design system for Commmerce platforms, used by Commmerce's own products and by
developers building apps that run inside the Commmerce admin.

| Package | What it is |
| --- | --- |
| `@commmerce/tokens` | Colours, type, spacing, radii and shadows as CSS custom properties (`--cm-*`), JSON and typed JS. |
| `@commmerce/icons` | Line icons (24px grid, 1.6px stroke) as SVG files and path data; the [Icons page](https://commmerce.com/commmerceui/#icons) lists every name. |
| `@commmerce/ui` | Web components (`<cm-button>`, `<cm-text-field>`, …). Work in any framework, server-rendered pages and plain HTML. |
| `@commmerce/ui-react` | React wrappers for the web components (`<Button>`, `<TextField>`, …), written with `@lit/react` in `packages/ui-react/src/index.ts`; a test checks there is one for every element. Re-exports every public type. |
| `@commmerce/app-bridge` | Connects an app embedded in the admin to the admin: toasts, modals, save bar, loading bar, resource picker, navigation, and session tokens (sign/verify) for the app's backend. |
| `@commmerce/cli` | The `commmerce` command and MCP server for coding agents and CI: set a project up for agents (`init`), look components up, check pages locally, and send private design reviews and feedback to Commmerce (needs a key). |
| `@commmerce/review` | The earlier name of `@commmerce/cli` (`commmerce-review`), kept so existing setups keep working. New projects use `@commmerce/cli`. |

Docs: https://commmerce.com/commmerceui/

`packages/tokens/src/tokens.source.json` is a copy of the `tokens.json` in Commmerce's design system; refresh it from
there, never edit generated output.

## Use it

### Plain HTML, PHP, EJS, Vue, anything

```html
<link rel="stylesheet" href="https://cdn.commmerce.com/commmerceui/v/VERSION/fonts.css">
<link rel="stylesheet" href="https://cdn.commmerce.com/commmerceui/v/VERSION/tokens.css">
<script type="module" src="https://cdn.commmerce.com/commmerceui/v/VERSION/commmerce-ui.js"></script>

<form>
  <cm-text-field name="title" label="Title" required></cm-text-field>
  <cm-checkbox name="track" label="Track quantity" checked></cm-checkbox>
  <cm-button type="submit" variant="primary">Save</cm-button>
</form>
```

Form controls are form-associated: their values appear in `FormData`, `required` blocks submit,
and `form.reset()` restores them.

### React

```tsx
import '@commmerce/tokens/fonts.css';  // the Poppins typeface (self-hosted, ships with @commmerce/tokens)
import '@commmerce/tokens/tokens.css';
import { Button, TextField } from '@commmerce/ui-react';

<TextField label="Title" value={title} onInput={(e) => setTitle(e.currentTarget.value)} />
<Button variant="primary" onClick={save}>Save</Button>
```

### Themes

Set `data-cm-theme` on `<html>` (or any container): `light` (default), `dark`, or `auto` to follow the OS.
Every foreground/background pairing listed in `packages/tokens/scripts/contrast.mjs` passes WCAG AA in both themes and
both looks, and `npm run build` fails if one stops passing. The list is kept by hand: a pairing a component uses but the
list doesn't name is not checked, so add a row whenever a component pairs two colour tokens.

### Looks

Next to the theme, `data-cm-look` on `<html>` picks an opt-in look; with no attribute the default look applies.

| Look | What it is |
| --- | --- |
| `refined` | Neutral greys, Commmerce blue counts and selected rows, dots on toned badges. Commmerce products use it. |
| `v2` | The CommmerceUI v2 language: cool greys and near-black ink, Inter for interface text, one neon accent used as a fill, black counts, 9px controls, 12px cards with a hairline shadow, white outlined badges with a square dot, a marked current row in the side navigation, a header and page title that sit on the page, tabs drawn as a segmented switch, board columns as a darker well, and banners as outlined surfaces. Side sheets float 12px from the window's edges with a black title bar, the highlighted menu row is light grey, tags are plain grey, field names are small and quiet, and table headings have no fill. Body text is 13px with a mouse and 16px on touch screens. |

A look only overrides tokens, so every component works in every look. `packages/ui/test/look-refined.test.ts` and
`look-v2.test.ts` check that the default look does not change.

### Tokens in your own CSS

```css
.my-panel { background: var(--cm-bg-surface); border: 1px solid var(--cm-border-subtle); border-radius: var(--cm-radius-md); }
```

## Components

All 112 elements, by what they are for. Each one's attributes, events, slots, keyboard behaviour and examples are on its
docs page (https://commmerce.com/commmerceui/), in `packages/ui/dist/custom-elements.json`, and through
`npx @commmerce/cli docs <name>`.

| Group | Elements |
| --- | --- |
| Actions | `cm-button`, `cm-button-group`, `cm-action-menu` + `cm-menu-item`, `cm-segmented-control`, `cm-option-group` |
| Form fields | `cm-text-field`, `cm-checkbox`, `cm-radio-group` + `cm-radio`, `cm-toggle`, `cm-select`, `cm-combobox`, `cm-search`, `cm-slider`, `cm-code-field`, `cm-file-upload`, `cm-media-gallery`, `cm-color-field`, `cm-color-picker`, `cm-signature-field`, `cm-date-picker`, `cm-date-range-picker`, `cm-time-picker` |
| Forms and pages | `cm-page`, `cm-page-header`, `cm-layout` + `cm-layout-section`, `cm-stack`, `cm-grid`, `cm-card`, `cm-save-bar`, `cm-action-bar`, `cm-info-panel` + `cm-info-item`, `cm-accordion`, `cm-stepper`, `cm-setup-guide` + `cm-setup-step` |
| Lists and data | `cm-resource-list` + `cm-resource-item`, `cm-data-table`, `cm-table-header`, `cm-pagination`, `cm-status-tabs`, `cm-nested-list` + `cm-nested-item`, `cm-board` + `cm-board-column` + `cm-board-card`, `cm-calendar` + `cm-calendar-event`, `cm-timeline` + `cm-timeline-item`, `cm-report-tiles` + `cm-report-tile`, `cm-metric` |
| Charts | `cm-chart`, `cm-donut-chart`, `cm-bar-list`, `cm-sparkline` |
| Finance (experimental, web only) | `cm-amount`, `cm-money-tile`, `cm-aging-bar`, `cm-ledger`, `cm-report-table`, `cm-line-items`, `cm-totals`, `cm-document-view`, `cm-match-panel` |
| Admin frame and navigation | `cm-app-frame`, `cm-header-bar`, `cm-side-navigation` + `cm-nav-item`, `cm-bottom-navigation`, `cm-mobile-menu`, `cm-link-tabs`, `cm-account-menu`, `cm-global-search`, `cm-command-palette`, `cm-notification-panel` + `cm-notification-item`, `cm-flash-offer-bar` |
| Overlays | `cm-modal`, `cm-side-panel`, `cm-filter-panel`, `cm-bottom-sheet`, `cm-tooltip` |
| Feedback and status | `cm-banner`, `cm-toast` + `cm-toast-region` (`showToast()`), `cm-badge`, `cm-tag`, `cm-spinner`, `cm-agent`, `cm-progress-bar`, `cm-skeleton`, `cm-skeleton-display`, `cm-empty-state` |
| Content and conversation | `cm-icon`, `cm-avatar`, `cm-thumbnail`, `cm-app-card`, `cm-smart-tips` + `cm-smart-tip`, `cm-comment-box` + `cm-comment`, `cm-message-thread` + `cm-message` + `cm-message-activity`, `cm-message-composer`, `cm-confirmation` |

The current version is **1.34.4**; every package shares it (release notes: the docs' Releases page,
`docs/releases.js`). It is published on npm under the Commmerce UI Licence (LICENSE.md). `examples/app-starter` is a
complete app to copy (also downloadable from the docs). The React wrappers have their own tests, run with React 18 and
React 19, and an automated accessibility audit covers every component example. The component, React wrapper and App
Bridge tests run in Chromium, Firefox and WebKit in CI.

## Develop

```sh
npm install
npm run build        # tokens -> icons -> ui -> ui-react -> app-bridge -> cli (tokens first runs the contrast gate)
npm test             # every package: components, React wrappers and App Bridge in headless Chromium (CHROMIUM_PATH=… to reuse an installed one), the CLI, the review wrapper, icons
npm run test:react19 # the React wrapper tests again with React 19 (installs it into packages/ui-react/react19)
node --test scripts/test/*.test.mjs  # the deploy script, Cloudflare Worker, CI plan, starters' vendor checks, README and docs facts
npm run typecheck && npm run lint
npm run a11y         # after docs:build: axe-core + keyboard audit of every component example, light and dark
npm run playground   # builds and opens playground/index.html
npm run docs         # builds and opens the docs site (docs/) on port 4600
```

Bun works too: `bun install`, then `bun run build`, `bun run test` and so on. Use `bun run test`, not `bun test`: the tests need Vitest, and `bun test` starts Bun's own test runner.

Rules for components:
- Style only with `--cm-*` tokens. No raw hex values in components.
- Every interactive part is keyboard reachable, has a visible focus ring and a correct ARIA role.
- Native events (`input`, `change`, `click`) keep working; custom events are prefixed `cm-`.
- Register with `define()` from `src/base.ts` so loading the library twice is harmless.
