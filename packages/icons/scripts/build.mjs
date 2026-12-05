// icons.json (name -> path data on a 24px grid) -> dist/index.js, index.d.ts, svg/<name>.svg
// illustrations.json (name -> [role, path data] layers on a 120px grid) -> dist/illustrations.js, illustrations.d.ts,
// illustrations/<name>.svg. The illustrations are a separate module so apps that never show one don't download them.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const icons = JSON.parse(readFileSync(join(root, 'src/icons.json'), 'utf8'));
const illustrations = JSON.parse(readFileSync(join(root, 'src/illustrations.json'), 'utf8'));
const DOTTED = new Set(['more', 'drag']); // dot glyphs use a heavier stroke so the dots read
mkdirSync(join(root, 'dist/svg'), { recursive: true });
for (const [name, d] of Object.entries(icons)) {
  const sw = DOTTED.has(name) ? 3 : 1.6;
  writeFileSync(join(root, 'dist/svg', `${name}.svg`),
    `<svg xmlns="http://www.w3.org/2000/svg" width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="${sw}" stroke-linecap="round" stroke-linejoin="round"><path d="${d}"/></svg>\n`);
}
const names = Object.keys(icons);
const illustrationNames = Object.keys(illustrations);
writeFileSync(join(root, 'dist/index.js'),
  `// generated\nexport const icons = ${JSON.stringify(icons, null, 1)};\nexport const dotted = ${JSON.stringify([...DOTTED])};\nexport const iconNames = Object.keys(icons);\n` +
  `/** Names of the empty-state illustrations; the drawings themselves are in '@commmerce/icons/illustrations'. */\nexport const illustrationNames = ${JSON.stringify(illustrationNames)};\n`);
writeFileSync(join(root, 'dist/index.d.ts'),
  `// generated\nexport type IconName = ${names.map((n) => `'${n}'`).join(' | ')};\nexport declare const icons: Record<IconName, string>;\nexport declare const dotted: IconName[];\nexport declare const iconNames: IconName[];\n` +
  `export type IllustrationName = ${illustrationNames.map((n) => `'${n}'`).join(' | ')};\nexport declare const illustrationNames: IllustrationName[];\n`);

// Illustrations: a 120px square, drawn in layers. Each role has one colour token and one stroke weight, so the
// drawings follow the light and dark themes and every look. The SVG files carry the tokens with plain fallbacks for
// pages without the Commmerce tokens (or an <img>, where CSS variables don't reach).
const ROLES = {
  fill: { attrs: '', style: 'fill:var(--cm-illustration-fill,var(--cm-bg-tag,#f1f3fa))' },
  line: { attrs: ' stroke-width="2"', style: 'stroke:var(--cm-illustration-line,var(--cm-icon-selected,#000))' },
  detail: { attrs: ' stroke-width="1.5"', style: 'stroke:var(--cm-illustration-detail,var(--cm-icon-default,#8b8b8b))' },
  accent: { attrs: ' stroke-width="2"', style: 'stroke:var(--cm-illustration-accent,var(--cm-nav-badge,#446beb))' },
};
for (const [name, layers] of Object.entries(illustrations)) {
  for (const [role] of layers) if (!ROLES[role]) throw new Error(`illustration ${name}: unknown role ${role}`);
}
const toSvg = (layers, size = 120) => `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 120 120" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${
  layers.map(([role, d]) => `<path d="${d}"${ROLES[role].attrs} style="${ROLES[role].style}"/>`).join('')}</svg>`;
mkdirSync(join(root, 'dist/illustrations'), { recursive: true });
for (const [name, layers] of Object.entries(illustrations)) writeFileSync(join(root, 'dist/illustrations', `${name}.svg`), toSvg(layers) + '\n');
writeFileSync(join(root, 'dist/illustrations.js'), `// generated
/** Empty-state illustrations: name -> layers of [role, SVG path data] on a 120px grid. */
export const illustrations = ${JSON.stringify(illustrations, null, 1)};
export const illustrationNames = Object.keys(illustrations);
/** Stroke width of each role on the 120px grid ('fill' has none). */
export const illustrationStrokes = { line: 2, detail: 1.5, accent: 2 };
const styles = ${JSON.stringify(Object.fromEntries(Object.entries(ROLES).map(([r, v]) => [r, v.attrs + ` style="${v.style}"`])))};
/** The illustration as an SVG string (decorative: aria-hidden), coloured by the --cm-* tokens on the page. */
export function illustrationSvg(name, size = 120) {
  const layers = illustrations[name];
  if (!layers) return '';
  return \`<svg xmlns="http://www.w3.org/2000/svg" width="\${size}" height="\${size}" viewBox="0 0 120 120" fill="none" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">\${layers.map(([role, d]) => \`<path d="\${d}"\${styles[role]}/>\`).join('')}</svg>\`;
}
`);
writeFileSync(join(root, 'dist/illustrations.d.ts'), `// generated
import type { IllustrationName } from './index.js';
export type { IllustrationName } from './index.js';
/** How a layer is drawn: a soft fill, the main line, a lighter detail line, or the one accent. */
export type IllustrationRole = 'fill' | 'line' | 'detail' | 'accent';
export declare const illustrations: Record<IllustrationName, [IllustrationRole, string][]>;
export declare const illustrationNames: IllustrationName[];
export declare const illustrationStrokes: Record<Exclude<IllustrationRole, 'fill'>, number>;
export declare function illustrationSvg(name: IllustrationName | (string & {}), size?: number): string;
`);
console.log(`icons: ${names.length}, illustrations: ${illustrationNames.length} -> dist/`);
