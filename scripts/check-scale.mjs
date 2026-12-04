// Keeps component CSS on the standard scale (1.5.0, docs /foundations/scale). Reads every css`…` block in
// packages/ui/src and fails when a declaration uses a value off the scale:
//   font-size              px only from the type scale (12 13 14 16 18 20 24 30), or a token / inherit / em
//   padding, margin, gap   px only on the 4px grid (0 4 8 12 16 20 24 32 40 48 64), plus 1-2px hairline nudges
//   height, min-/max-      px only in multiples of 4 (control heights come from --cm-control-height-*)
//   border-radius          tokens only (--cm-radius-*), 0 or 50%
//   box-shadow             no raw colours: overlays use --cm-shadow-sm/md/lg; focus rings and rules use colour tokens
//   transition, animation  durations from --cm-duration-* (no raw seconds or ms; looping animations excepted), and a
//                          prefers-reduced-motion rule in every file that moves
//   text-transform         never uppercase (sentence case everywhere)
//   deprecated tokens      --cm-space-10/15/22/30, --cm-shadow-100, --cm-border-default, --cm-border-card, --cm-tracking-caps
// Token and polish rules (Dec 2026, after a review of public design-agent skills: Hallmark, Jakub Krehel's skills):
//   colours                no raw hex, rgb(), hsl(), oklch() or named colour outside a var() fallback (use --cm-* tokens)
//   font-family            --cm-font-* tokens or inherit only
//   transition             never `all`, never a layout property (width, height, inset, margins, padding): transform and opacity
//   :hover                 only inside @media (hover: hover), so a tap on a touch screen never leaves a stuck hover state
// Look rules (owner, 4 Dec 2026; docs Foundations > Colour, Shape and depth, Icons):
//   gradients              none: every fill is one flat token colour. Allowed: a one-colour layer
//                          (linear-gradient(X, X), to tint over the surface), a fade from transparent to a
//                          --cm-bg-* surface or currentColor (scroll edges, drawn dashes and chevrons), and masks
//   glow                   no blurred box-shadow except --cm-shadow-* (rings and rules with 0 blur are fine), no
//                          text-shadow, no filter: drop-shadow()
//   emoji                  none in component source or docs: icons are cm-icon
//   card inside a card     no <cm-card> inside another in the docs, examples and playground
// Also checked: the data table's light-DOM styles (LIGHT_CSS) and docs/docs.css.
// A line can opt out with a comment that says why: /* scale-exempt: typed signature preview */
//   node scripts/check-scale.mjs            exits 1 on any problem
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const srcDir = join(root, 'packages/ui/src');

const TYPE = new Set([12, 13, 14, 16, 18, 20, 24, 30]);
const GRID = new Set([0, 1, 2, 4, 8, 12, 16, 20, 24, 32, 40, 48, 64]);
const DEPRECATED = /--cm-(space-(10|15|22|30)|shadow-100|border-default|border-card|tracking-caps)\b/;

const COLOUR_PROPS = /^(color|background(-color)?|border(-(block|inline|top|right|bottom|left)(-(start|end))?)?(-color)?|outline(-color)?|fill|stroke|caret-color|accent-color|text-decoration(-color)?|column-rule(-color)?|stop-color)$/;
const NAMED = /\b(white|black|red|green|blue|gray|grey|silver|orange|yellow|purple|pink|navy|teal)\b/;
const LAYOUT_TRANSITION = /(^|[\s,])(all|width|height|(min|max)-(width|height)|inline-size|block-size|top|right|bottom|left|inset[a-z-]*|margin[a-z-]*|padding[a-z-]*)(?=[\s,]|$)/;
// Template literals: css`…` blocks and the data table's LIGHT_CSS string. Escapes (\`) don't end a block.
const BLOCK = /(?:(?<![\w.])css|const LIGHT_CSS =\s*)`((?:\\[\s\S]|[^\\`])*)`/g;
// Strip var(…) (with nested var fallbacks) so a token's fallback value isn't read as a raw colour.
const withoutVars = (v) => {
  let out = '';
  for (let i = 0; i < v.length; i++) {
    if (!v.startsWith('var(', i)) { out += v[i]; continue; }
    let depth = 0;
    for (; i < v.length; i++) { if (v[i] === '(') depth++; else if (v[i] === ')' && --depth === 0) break; }
  }
  return out;
};
// Gradients in a value that are real colour blends (see the header for what is allowed).
const blends = (value) => {
  const out = [];
  for (const m of value.matchAll(/\b(?:repeating-)?(?:linear|radial|conic)-gradient\(/g)) {
    let depth = 1; let i = m.index + m[0].length; const from = i;
    for (; i < value.length && depth; i++) if (value[i] === '(') depth++; else if (value[i] === ')') depth--;
    const args = splitTop(value.slice(from, i - 1), /,/);
    if (/^(to\s|from\s|at\s|circle|ellipse|-?[\d.]+(deg|turn|rad)\b)/.test(args[0] ?? '')) args.shift();
    const colours = new Set(args.map((a) => splitTop(a, /\s/)[0]));
    const ok = colours.size === 1
      || (colours.size === 2 && colours.has('transparent') && [...colours].every((c) => c === 'transparent' || c === 'currentColor' || /^var\(--cm-bg-[a-z-]+\)$/.test(c)));
    if (!ok) out.push(m[0].slice(0, -1));
  }
  return out;
};
const EMOJI = /\p{Emoji_Presentation}|\p{Extended_Pictographic}\uFE0F/u;
// Splits at top-level commas or spaces (not inside calc() and the like).
const splitTop = (v, sep) => {
  const out = []; let depth = 0; let cur = '';
  for (const ch of v) {
    if (ch === '(') depth++; else if (ch === ')') depth--;
    if (depth === 0 && sep.test(ch)) { if (cur.trim()) out.push(cur.trim()); cur = ''; } else cur += ch;
  }
  if (cur.trim()) out.push(cur.trim());
  return out;
};
// A box-shadow layer with a blur (its third length) that isn't a --cm-shadow-* token: a glow or an off-token shadow.
const glows = (value) => splitTop(withoutVars(value), /,/).some((layer) => {
  const lengths = splitTop(layer, /\s/).filter((t) => /^(-?[\d.]+[a-z%]*|calc\(.*\))$/i.test(t));
  return lengths.length >= 3 && !/^-?0+(\.0+)?[a-z%]*$/i.test(lengths[2]);
});
const positiveHover = (sel) => /:hover\b/.test(sel.replace(/:not\((?:[^()]|\([^()]*\))*\)/g, ''));
// Selectors with :hover that are not inside @media (hover: hover). Comments are blanked (newlines kept) first.
function ungatedHover(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')).replace(/\$\{[^}]*\}/g, (m) => m.replace(/[^\n]/g, ' '));
  const out = []; const stack = []; let start = 0;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (ch === '{') {
      const head = text.slice(start, i).trim();
      if (!head.startsWith('@') && positiveHover(head) && !stack.some((h) => /^@media[^{]*\(\s*hover\s*:\s*hover\s*\)/.test(h))) {
        out.push({ line: text.slice(0, i).split('\n').length - 1, head });
      }
      stack.push(head); start = i + 1;
    } else if (ch === '}') { stack.pop(); start = i + 1; } else if (ch === ';') start = i + 1;
  }
  return out;
}

const files = [];
const walk = (d) => { for (const f of readdirSync(d)) { const p = join(d, f); if (statSync(p).isDirectory()) walk(p); else if (p.endsWith('.ts')) files.push(p); } };
walk(srcDir);
files.push(join(root, 'docs/docs.css'));

const pxs = (v) => [...v.matchAll(/(-?\d*\.?\d+)px/g)].map((m) => Math.abs(Number(m[1])));
const problems = [];
for (const file of files) {
  const rel = file.endsWith('.css') ? relative(root, file) : relative(srcDir, file);
  const text = readFileSync(file, 'utf8');
  const blocks = file.endsWith('.css') ? [{ 1: text, index: 0 }] : [...text.matchAll(BLOCK)];
  const styles = blocks.map((b) => b[1]).join('\n');
  if (/(transition|animation)\s*:\s*(?!none)/.test(styles) && !/prefers-reduced-motion/.test(styles)) {
    problems.push(`${rel}: moves (transition or animation) but has no prefers-reduced-motion rule`);
  }
  for (const block of blocks) {
    const start = text.slice(0, block.index).split('\n').length;
    const lines = block[1].split('\n');
    for (const h of ungatedHover(block[1])) {
      if (!/scale-exempt/.test(lines[h.line])) problems.push(`${rel}:${start + h.line}: :hover outside @media (hover: hover) (${h.head.split('\n').pop().trim().slice(0, 60)})`);
    }
    lines.forEach((line, i) => {
      if (/scale-exempt/.test(line)) return;
      const where = `${rel}:${start + i}`;
      const say = (msg) => problems.push(`${where}: ${msg}`);
      if (DEPRECATED.test(line)) say(`deprecated token ${line.match(DEPRECATED)[0]}`);
      if (/text-transform:\s*uppercase/.test(line)) say('uppercase text (use sentence case)');
      // Declarations on this line: "prop: value" up to ; or }.
      for (const m of line.matchAll(/(?:^|[;{\s])([a-z-]+)\s*:\s*([^;{}]+)/g)) {
        const [, prop, value] = m;
        if (COLOUR_PROPS.test(prop) || prop === 'box-shadow') {
          const v = withoutVars(value);
          if (/#[0-9a-f]{3,8}\b|\b(rgba?|hsla?|oklch|oklab|lab|lch)\(/i.test(v) && prop !== 'box-shadow') say(`${prop}: raw colour (use a --cm-* colour token)`);
          else if (NAMED.test(v.replace(/[a-z-]*-(white|black|red|green|blue|gray|grey|orange|yellow|purple|pink)\b/g, ''))) say(`${prop}: named colour (use a --cm-* colour token)`);
        }
        if (!/^(-webkit-)?mask/.test(prop) && blends(value).length) say(`${prop}: ${blends(value)[0]} blends colours (fills are one flat token colour)`);
        if (prop === 'box-shadow' && glows(value)) say('box-shadow: a blurred shadow that is not --cm-shadow-* (no glows; rings and rules have 0 blur)');
        if (prop === 'text-shadow' && !/^\s*none\s*$/.test(value)) say('text-shadow (no glows or text shadows)');
        if (prop.endsWith('filter') && /drop-shadow\(/.test(value)) say(`${prop}: drop-shadow() (no glows; overlays use --cm-shadow-*)`);
        if (prop === 'font-family' && !/^\s*(var\(--cm-[a-z0-9-]+[,)]|inherit\s*$|initial\s*$)/.test(value)) say(`font-family: ${value.trim()} (use a --cm-font-* token or inherit)`);
        if (/^transition(-property)?$/.test(prop) && LAYOUT_TRANSITION.test(withoutVars(value).replace(/(^|,)\s*/g, '$1 '))) say(`${prop}: ${value.trim()} (animate transform and opacity, never all or layout)`);
        if (prop === 'font-size') {
          const bad = pxs(value).filter((n) => n !== 0 && !TYPE.has(n));
          if (bad.length) say(`font-size ${bad.join(', ')}px is off the type scale`);
        } else if (/^(padding|margin|gap|row-gap|column-gap)(-|$)/.test(prop)) {
          const bad = pxs(value).filter((n) => !GRID.has(n));
          if (bad.length) say(`${prop} ${bad.join(', ')}px is off the 4px grid`);
        } else if (/^(min-|max-)?(height|block-size|min-block-size|max-block-size)$/.test(prop)) {
          const bad = pxs(value).filter((n) => n > 2 && n % 4);
          if (bad.length) say(`${prop} ${bad.join(', ')}px is not a multiple of 4`);
        } else if (/^border(-[a-z-]+)?-radius$/.test(prop)) {
          if (pxs(value).some((n) => n !== 0)) say(`${prop}: ${value.trim()} (use --cm-radius-*)`);
        } else if (prop === 'box-shadow') {
          if (/rgba?\(|#[0-9a-f]{3,8}\b/i.test(value)) say('box-shadow with a raw colour (use --cm-shadow-* or a colour token)');
        } else if (/^(transition|transition-duration|animation|animation-duration)$/.test(prop)) {
          // Loops (spinners, skeleton shimmer) keep their own pace; everything that moves once uses the motion tokens.
          if (!/infinite/.test(line) && !/^animation-duration$/.test(prop) && /(^|[\s,])\.?\d*\.?\d+m?s\b/.test(value)) say(`${prop}: raw duration (use --cm-duration-fast/base)`);
        }
      }
    });
  }
}
// Emoji anywhere in component source or the docs and examples (icons are cm-icon), and a card inside a card in markup.
const { execFileSync } = await import('node:child_process');
const tracked = execFileSync('git', ['ls-files', 'packages/ui/src', 'docs', 'examples', 'playground'], { cwd: root, encoding: 'utf8' })
  .split('\n').filter((f) => /\.(ts|js|mjs|html|vue|svelte|tsx|jsx|php|css)$/.test(f) && !/(^|\/)(vendor|node_modules|dist)\//.test(f));
for (const f of tracked) {
  let text;
  try { text = readFileSync(join(root, f), 'utf8'); } catch { continue; }
  const lines = text.split('\n');
  lines.forEach((line, i) => { if (EMOJI.test(line) && !/scale-exempt/.test(line)) problems.push(`${f}:${i + 1}: emoji ${line.match(EMOJI)[0]} (use cm-icon for icons)`); });
  let depth = 0;
  for (const m of text.matchAll(/<(\/?)(cm-card|Card)\b[^>]*?(\/?)>/g)) {
    if (m[1]) { depth = Math.max(0, depth - 1); continue; }
    if (m[3]) continue;
    if (++depth > 1) {
      const n = text.slice(0, m.index).split('\n').length;
      if (!/scale-exempt/.test(lines[n - 1])) problems.push(`${f}:${n}: a card inside a card (inside a card, group with a divider, spacing or a subheading)`);
    }
  }
}
for (const p of problems) console.error(p);
if (problems.length) { console.error(`check-scale: ${problems.length} problem(s) in ${files.length} files`); process.exit(1); }
console.log(`check-scale: ${files.length} files on the scale`);
