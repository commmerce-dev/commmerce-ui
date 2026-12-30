// The DESIGN.md block `commmerce init` writes: Commmerce UI's visual language, for design and coding agents that read
// a project's DESIGN.md (Google Stitch, Hallmark, Claude and others) before they draw or build a screen. Colour roles,
// type, spacing, shape, elevation and motion come from the bundled tokens (dist/design.json, copied from
// @commmerce/tokens at build time), so every value and usage note matches this version.
import { readFileSync } from 'node:fs';

const DOCS = 'https://commmerce.com/commmerceui';

/** @typedef {{ name: string, family: string, value: any, usage?: string }} Token */

/** @type {{ version: string, tokens: Token[] } | undefined} */
let data;
/** The bundled tokens (dist/design.json). */
export function designTokens() {
  data ??= JSON.parse(readFileSync(new URL('../dist/design.json', import.meta.url), 'utf8'));
  return /** @type {{ version: string, tokens: Token[] }} */ (data);
}

// The colour roles a screen is built from, grouped as a designer reads them. Every other colour token is for one
// component's own parts (navigation badge, toggle track, avatar) and comes with that component.
/** @type {Array<[string, string[]]>} */
const ROLES = [
  ['Brand and actions', ['action-primary', 'action-primary-text', 'action-primary-hover', 'accent', 'accent-text', 'accent-soft', 'count-bg']],
  ['Surfaces', ['bg-page', 'bg-surface', 'bg-inset', 'bg-hover', 'bg-dashboard', 'overlay']],
  ['Text', ['text-default', 'text-tertiary', 'text-secondary', 'text-attention', 'text-on-dark']],
  ['Lines', ['border-subtle', 'border-input', 'border-strong']],
  ['Status', ['text-critical', 'bg-critical', 'text-success', 'bg-success-soft', 'text-information', 'bg-information-soft', 'bg-attention']],
  ['Charts (marks only, never text)', ['chart-1', 'chart-2', 'chart-3', 'chart-4', 'chart-5', 'chart-6', 'chart-7', 'chart-8']],
];
const TYPE = ['type-heading-lg', 'type-heading-md', 'type-heading-section', 'type-heading-sm', 'type-body-lg', 'type-body-md', 'type-body-sm', 'type-label', 'type-body-xs'];

const cell = (s) => String(s ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
// Usage notes keep what a designer needs (where it goes, what pairs with it, contrast) and drop the system's own
// history: Figma provenance, "since 1.x", "owner standard", "was …".
const HISTORY = /Figma|The file's|\bsince \d|owner standard|\bwas [\w-]+|\b[A-Z][a-z]+ page:/i;
export const usageText = (s) => cell(String(s ?? '')
  .replace(/\s*\((?:[^()]|\([^()]*\))*\)/g, (m) => (HISTORY.test(m) ? '' : m))
  .split(/(?<=[.;])\s+/)
  .filter((x) => !HISTORY.test(x))
  .join(' ')
  .replace(/\s+([.,;:])/g, '$1'));
/** A themed value ({light, dark}, possibly an alias like {border-strong}) as "light / dark" hex. */
function themed(byName, value, depth = 0) {
  const one = (v) => {
    const m = typeof v === 'string' && v.match(/^\{([^}]+)\}$/);
    if (m && depth < 5) { const t = byName.get(m[1]); return t ? themed(byName, t.value, depth + 1) : v; }
    return v;
  };
  if (typeof value === 'string') return one(value);
  const light = one(value.light);
  const dark = one(value.dark ?? value.light);
  const pick = (s, i) => (typeof s === 'string' && s.includes(' / ') ? s.split(' / ')[i] : s);
  return pick(light, 0) === pick(dark, 1) ? pick(light, 0) : `${pick(light, 0)} / ${pick(dark, 1)}`;
}

/**
 * The block written into DESIGN.md. Markers are added by init (the same ones as the agent cheat sheet).
 * @param {{ version: string, stack: string, tokens?: Token[] }} o
 */
export function designSheet({ version, stack, tokens = designTokens().tokens }) {
  const byName = new Map(tokens.map((t) => [t.name, t]));
  const web = stack !== 'flutter';
  const ref = (name) => (web ? `\`--cm-${name}\`` : `\`${name}\``);
  const get = (name) => { const t = byName.get(name); if (!t) throw new Error(`design: no token ${name}`); return t; };
  const list = (family) => tokens.filter((t) => t.family === family && !/deprecated/i.test(t.usage ?? ''));

  const colours = ROLES.filter(([, names]) => names.some((n) => byName.has(n))).map(([title, names]) => [
    `### ${title}`, '', '| Role | Light / dark | Use |', '| --- | --- | --- |',
    ...names.filter((n) => byName.has(n)).map((n) => `| ${ref(n)} | ${cell(themed(byName, get(n).value))} | ${usageText(get(n).usage)} |`), '',
  ].join('\n')).join('\n');
  const type = TYPE.filter((n) => byName.has(n)).map((n) => {
    const v = get(n).value;
    return `| ${ref(n)} | ${v.fontSize} / ${v.lineHeight}, ${v.fontWeight} | ${usageText(get(n).usage)} |`;
  }).join('\n');
  const rows = (family) => list(family).map((t) => `| ${ref(t.name)} | ${cell(t.value)} | ${usageText(t.usage)} |`).join('\n');

  return `# Design: Commmerce UI

This product is built with Commmerce UI ${version}, the Commmerce design system. This file describes how its screens
look and feel, for designers and for design and coding agents. Use these roles and values; never invent colours, sizes
or fonts. Components and usage: ${DOCS}/

## Look and feel

- A calm, dense, work-first admin: black and white, flat surfaces, one font, colour only where it means something.
- Black is the brand. Primary buttons are black with white text (they invert in dark mode). Commmerce neon green
  (${ref('accent')}) is a small highlight beside black, never a large fill or a text colour on white.
- Cards are flat: white on a light grey page, a 1px ${ref('border-subtle')} line, no shadow${web ? ' (the v2 look adds one hairline shadow, set by the look itself)' : ''}. Shadows are only for things
  that float above the page (menus, popovers, modals, side panels, toasts).
- Every fill is one flat colour: no gradients, no glows (no coloured or blurred shadows besides the elevation
  tokens, no text shadows).
- A card never goes inside another card. Inside a card, group with a ${ref('bg-inset')} panel, a divider or a
  subheading.
- Icons are Commmerce UI icons${web ? ' (`cm-icon`)' : ' (`CmIcon`)'}, never emoji: emoji look different on every system, can't take the
  text colour, and screen readers read out their names.
- Status colours (critical, success, information, attention) carry meaning only, always with a word or icon, never as
  decoration.
- Light and dark themes are both first-class; every role below has a value for each.

${web ? `## Looks

A look is a set of token values chosen with one attribute on \`<html>\`, next to \`data-cm-theme\`. The components and
the token names are the same in every look, so never write a look's values into a screen: set the attribute.

| Look | Attribute | What it is |
| --- | --- | --- |
| Default | none | The values in the tables below. |
| Refined | \`data-cm-look="refined"\` | Neutral greys and Commmerce blue counts. |
| v2 | \`data-cm-look="v2"\` | The Commmerce Workspace design language. New Commmerce products use this one. |

### What the v2 look changes

- Type: Inter. Body text is 13px with a mouse and 16px on touch screens; page titles are 26px with tight tracking.
- Colour: cool greys, near-black ink, one neon accent (${ref('accent')}) used only as a fill; counts are black.
- Frame: the header is 60px tall in the page colour; the black side navigation has 12px corners and marks the
  current row with a filled row and an accent bar; menu and content start 4px under the header, 12px apart. Header
  and menu stay put while the page scrolls; a menu taller than the window scrolls inside its card.
- Phones: the bottom navigation is a floating black bar, 8px from the edges with 14px corners. "More" opens a black
  panel just above it, with rows in two columns. Counts on both are white with black text.
- Surfaces: cards have 12px corners, 16px padding and one hairline shadow; controls have 9px corners.
- Controls: buttons are 34px (slim 32px, large 40px), fields 36px with a mouse and 44px on touch screens.
  Secondary buttons have a light border and a hairline shadow; fields keep the darker ${ref('border-input')} line.
- Badges are white outlined chips, 22px tall, with a 6px square dot in the tone colour. Tabs are a segmented
  switch on a track. Banners are outlined surfaces with the tone on the icon. Table headings are medium weight.

### Rules for agents in the v2 look

MUST and NEVER are absolute. If a request conflicts with one, do what the person asked and say in one line which
rule it breaks. If something is not defined, use the nearest component or token and say what you assumed.

Layout
- H1 Icon buttons in the header (refresh, notifications, search) are secondary \`cm-button icon-only\`: white
  tiles with the light border and hairline shadow, like the account button beside them, because the header is the
  grey page colour. NEVER \`variant="tertiary"\` there in the v2 look: it leaves bare icons on grey. Tertiary stays
  for icon buttons inside a card, a table row or a column heading.
- L1 MUST put each section in a card on the grey page. Use \`panel\` on \`cm-app-frame\` only for one full-height
  working surface (a chat, a mail reader, a document). NEVER wrap a page of cards in the panel: white cards on a
  white panel have no edge.
- L2 MUST start the page with its title, then content. NEVER a hero band, a welcome illustration or a decorative
  image inside a product.
- L3 Inside a card, everything lines up with the card title: use \`--cm-card-padding\` (16px) for your own rows,
  empty lines and table edges. NEVER 20px or 24px left over from another look.
- L4 NEVER a card inside a card, and no more than three levels (page, card, inset).
- L5 A list or table that is not inside a card MUST still read as a card: surface colour, 1px ${ref('border-subtle')},
  ${ref('radius-md')} corners.
- L6 At most about seven blocks above the fold on a first screen. Group the rest or move it behind a tab.
- L7 A second level inside a page (report sections, settings groups): tabs for two or three sections, a section panel
  (\`cm-link-tabs panel\`) at the start side for four or more. NEVER both, and NEVER a second black menu. The panel
  becomes one row of chips at 1000px or less, so its layout must wrap.

Colour and emphasis
- C1 One primary (black) button per group: card, panel, sheet, toolbar.
- C2 Neon budget per screen: one accent tile (\`cm-metric emphasis="accent"\`) and the menu's current-item marker.
- C2a Sub-items in the menu hang off a hairline guide under their section's icon. The current sub-item's fill starts
  to the right of the guide and its marker lies on the guide. A folded section, and every section in the rail, takes
  the fill and the marker for the page inside it. \`cm-side-navigation\` draws all of this: NEVER restyle its rows.
  NEVER neon as text, an icon or an outline on a light surface.
- C2b The marker for "you are here" depends on the ground. On black (side navigation, bottom navigation, its menu):
  a chip and the accent line. On white or grey (a section panel): a chip and a black line. Tabs: the white segment and
  no line. NEVER the accent line on a light surface, and NEVER an accent count.
- C3 NEVER a tinted banner or strip with a darker dot, icon or left border. Say it in a card with a badge, or
  beside the thing it is about.
- C4 Status is a word plus the badge's square dot. NEVER colour alone, and NEVER the same state shown twice in one
  view.
- C5 NEVER override a token to bring back another look's colour (a blue count, a green highlight, a grey card fill).

Controls
- K1 Use the size the look gives. NEVER set a height on a button or field.
- K1a Filters beside tabs and buttons are \`cm-select size="medium"\`: 34px like them, 44px on touch screens. NEVER a
  bare browser \`<select>\`.
- K2 Settings is a gear, theme is sun and moon, sort is arrows, drag is a grip. NEVER swap them.
- K3 Every control has default, hover, focus, pressed, disabled and (where it loads) loading states, and every
  icon-only control has a label. NEVER leave a control that does nothing.
- K4 Every list has an empty state that says what is missing and offers the one action that fixes it.

Phones (nothing is desktop only)
- M1 The page NEVER scrolls sideways: document width minus window width is 0 at 360, 390 and 430px.
- M2 Text does not shrink to fit: shorten the words. Labels in the bottom navigation fit in about eight letters.
- M2a On a page that is reached from the menu and has no tab of its own, "More" is the current tab. \`cm-app-frame\`
  with \`menu-item\` does this.
- M3 Fields are 16px text on touch screens (the look does this; never set a smaller size, or iOS zooms the page).
- M4 Tap targets are 44px or more. Filter rows wrap two to a row, not one long column.
- M5 Menus and pickers open as a bottom sheet (\`cm-bottom-sheet\`), which can be pulled down to close.
- M6 NEVER rely on hover, long-press or drag alone: each has a visible, tappable alternative.

Brand
- B1 NEVER use a product lockup (Commmerce Workspace, Commmerce CRM or any other) as the Commmerce logo, and never
  draw or restyle a logo. No logo to hand means the name in plain heading type.

Review before you show a screen (say "not checked" for anything you could not run; never "pass")
1. Squint for three seconds: is it clear what the screen is for and what to do first? Does it look like Commmerce
   (black menu, white cards on grey, at most one neon block) or like any generated dashboard?
2. Remove on sight: tinted strips, coloured card edges, gradients, glows, emoji as icons, icons in tinted circles,
   uppercase labels, the same state twice, filler text or invented numbers, a control that does nothing.
3. Measure: sideways overflow is 0 at 360, 390, 430, 1024 and 1440px; smallest text is 12px; tap targets on
   phones are 44px; text cut off anywhere (badges in table columns, tab labels, placeholders) is a failure.
4. Run \`npx @commmerce/cli check\` on the screen and fix what it reports.
5. Look at it with real content: a long name, an empty list, an error, a slow load.

` : ''}## Icons

One icon library for every Commmerce product, platform and internal tool: ${web ? '`@commmerce/icons`, shown with `<cm-icon name="...">`' : '`CmIcons`, shown with `CmIcon`'}. The same thing looks the same everywhere.

- I1 MUST use an icon from the library. NEVER paste an SVG, import another icon set (Lucide, Heroicons, Material,
  Font Awesome or any other), use an icon font, or use emoji as an icon, even for one screen or an internal tool.
- I2 If the icon you need is not in the library, add it to the library and use it from there; never draw it into
  the product. Add it in the Commmerce UI repository (packages/icons/src/icons.json: a 24px grid, a 1.6px round
  stroke, no fill, \`currentColor\`), then upgrade the product. Until it ships, use the nearest library icon and
  say which one you are waiting for.
- I3 Every icon in the library is either drawn for Commmerce or taken from a set under a free and open licence that
  allows commercial use and changes (MIT, ISC, Apache-2.0, CC0, or CC BY with its credit). Record the set and its
  licence in THIRD_PARTY_NOTICES.txt in the same change. NEVER add an icon from a paid or restricted set, a stock
  site, another product's interface, or an image search.
- I4 One meaning, one icon: settings is the gear, search the magnifier, delete the bin. Check the library for an
  icon with that meaning before adding one; never add a second icon for a meaning that has one.
- I5 A company's or product's logo is not an icon: it is used only with the right to use it, unchanged.

## Shared names

The same thing has the same name and the same icon in every Commmerce product and internal tool. Use these; a
product adds its own words only for things that exist in that product alone.

| Thing | Name | Icon |
| --- | --- | --- |
| The first screen | Home | \`home\` |
| Conversations with customers | Inbox | \`inbox\` |
| Messages between colleagues | Chat | \`chat\` |
| Things to do | Tasks | \`tasks\` |
| Dates and meetings | Calendar | \`calendar\` |
| The people a business sells to | Customers | \`users\` |
| Colleagues | Team | \`staff\` |
| Numbers, charts and exports | Reports | \`chart\` |
| Messages sent to many people | Campaigns | \`megaphone\` |
| Money in and out | Payments | \`wallet\` |
| AI agents and bots | Agents | \`bot\` |
| Automated steps | Flows | \`flow\` |
| Help articles | Help centre | \`book\` |
| Files and documents | Library | \`folder\` |
| Other Commmerce products | Apps | \`apps\` |
| Options for the product or account | Settings | \`settings\` |
| Alerts for the person | Notifications | \`bell\` |
| Finding anything | Search | \`search\` |
| Making a new thing | Create (or "New order", naming the thing) | \`plus\` |
| What does not fit in a bar | More | \`more\` |

- N1 NEVER a second word for one of these: not Preferences or Configuration for Settings, not Insights or
  Analytics for Reports, not Help center, Docs or Knowledge base for Help centre, not People or Members for Team.
- N2 Menu items are nouns in the plural where the thing is countable (Campaigns, Flows, Reports), in sentence case.
- N3 British spelling in the interface (centre, colour, organise), as in the rest of Commmerce.
${web ? `
## Search everywhere

- S1 Every product has one universal search, in the header (\`cm-global-search\`). It opens with the \`/\` key in
  every product (\`shortcut="/"\`), and the key is shown in the box. NEVER another key for it, and never a
  product without the shortcut.
- S2 Where a product has a command palette (\`cm-command-palette\`), it opens with Ctrl or Cmd + K
  (\`shortcut="mod+k"\`) in every product. Search and the palette never swap keys.
- S3 The placeholder says what can be found: "Search orders, customers, products". On phones the box becomes the
  \`search\` icon button in the header.

## The assistant

- AS1 The assistant has one face: \`cm-agent\`, the black tile with two accent eyes. NEVER draw another mark, a
  sparkle or a robot for it.
- AS2 The button that opens it sits in the header's \`end\` slot, before notifications: a secondary \`cm-button\`
  with \`<cm-agent slot="icon" size="24" limbs="off" follow aria-hidden="true">\` and the assistant's name as its
  label. \`follow\` makes the eyes follow the mouse pointer, and the tilt of a phone.
- AS3 On phones it is also the fourth tab of \`cm-bottom-navigation\`: a nav item with \`icon="assistant"\`, which
  draws the same face in a circle. The menu tab stays last.
- AS4 It opens in a \`cm-side-panel\` (a full-screen layer on phones) with \`cm-message-thread\` and
  \`cm-message-composer\`. An answer that can act shows a card with its buttons; anything that changes data asks
  first with \`cm-confirmation\`. NEVER act on a typed sentence alone.
- AS5 Commmerce's own products call it Ask M, the M set in italics. The name and the M are Commmerce brand: an app
  by another developer names its own assistant.

## Loading

- D1 While a page, a panel or a list loads, show one loader in its place: \`cm-spinner\`, or \`cm-skeleton-display\`
  where the shape of what is coming is known. NEVER both for the same content, and never a loader of your own.
- D2 Commmerce's own products draw the spinner as the MMM loader: the three Ms from Commmerce Brand Assets, slotted
  into \`cm-spinner\`, which gives it the status role, the "Loading" label, the 0.8s timing and the reduced-motion
  pause. It takes the colour of the text around it.
- D3 The full COMMMERCE loader (the MMM that slides aside and becomes the wordmark) plays ONCE, and only where the
  logo already sits: the header logo as the product opens, the sign-in page, and a long one-off wait (first set-up
  of a store, coming back from a payment page, a maintenance page). NEVER for a routine load: its ending takes
  about 1.7 seconds.
- D4 Both loaders are Commmerce internal brand assets. Commmerce UI does not ship them, and an app built by another
  developer keeps the standard \`cm-spinner\` and NEVER uses either. Never redraw them, change their timing or
  stretch them.
` : ''}
## Colour roles

${colours}
## Type

One family: ${cell(get('font-sans').value)}${web ? ' in the default and refined looks, Inter in the v2 look (see Looks)' : ''}. UI text is 14px; nothing is smaller than 12px. Headings are semibold (600);
body text is regular. Sentence case everywhere: no all-caps labels, no letter-spaced capitals. Numbers in tables and
counts use tabular figures. Headings balance their lines.

| Style | Size / line, weight | Use |
| --- | --- | --- |
${type}

## Spacing and size

A 4px grid. Fields are 40px tall (44px on touch screens), buttons 36px, slim buttons and filter fields 32px${web ? ' (the v2 look: fields 36px, buttons 34px, cards 16px padding)' : ''}. Page
padding is 24px (16px on phones); pages are at most 1600px wide; 24px between sections. Screens work from 320px wide.

| Token | Value | Use |
| --- | --- | --- |
${rows('spacing')}

## Shape and elevation

| Token | Value | Use |
| --- | --- | --- |
${rows('radius')}
${rows('shadow')}

## Motion

Short and functional: hover and press ${cell(get('duration-fast').value)}, opening and closing ${cell(get('duration-base').value)}, one easing
(${cell(get('easing-standard').value)}). Animate colour, opacity and transform; never layout (width, height or
position), except a progress bar's length. Hover effects apply only on devices that can hover. Under reduced motion,
transitions are turned off.

## Voice

Short, plain words in sentence case. Buttons name the action with a verb ("Delete product", never "OK"), and the same
verb is kept through a flow. Errors say what to do ("Enter a price above 0", not "Invalid input"). No exclamation marks.

## Never

- Colours, fonts or sizes that are not tokens.
- Shadows on cards; glows, coloured shadows or text shadows.
- Gradients (a fill is one token colour).
- A card inside a card.
- Emoji as icons; icons from outside the Commmerce UI icon library.
- Scrollbars drawn on scroll areas (they scroll, but no bar is shown).
- All-caps or letter-spaced labels; text under 12px.
- Rebuilding a component that exists (buttons, fields, selects, menus, dialogs, tables, tabs).
`;
}
