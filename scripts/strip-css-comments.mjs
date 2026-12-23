// Removes CSS comments and line indentation from css`...` templates in component source, for the hosted loader
// build (scripts/build-loader.mjs). esbuild minifies the JavaScript but leaves template text as written, so every
// explanatory comment in a component's styles was shipped to the browser: about 12 KB of the core before this
// (1.33.2). The source keeps its comments; only the built files lose them. Nothing else in the file is touched.

/** Index just past the template literal that starts at `start` (the character after the opening backtick). */
function templateEnd(src, start) {
  let i = start;
  while (i < src.length) {
    const c = src[i];
    if (c === '\\') { i += 2; continue; }
    if (c === '`') return i;
    if (c === '$' && src[i + 1] === '{') { i = expressionEnd(src, i + 2); continue; }
    i++;
  }
  return -1;
}
/** Index just past the `}` that closes a `${` expression starting at `start`. */
function expressionEnd(src, start) {
  let depth = 1, i = start;
  while (i < src.length && depth) {
    const c = src[i];
    if (c === '\\') { i += 2; continue; }
    if (c === '`') { const e = templateEnd(src, i + 1); if (e < 0) return src.length; i = e + 1; continue; }
    if (c === "'" || c === '"') { i++; while (i < src.length && src[i] !== c) i += src[i] === '\\' ? 2 : 1; i++; continue; }
    if (c === '{') depth++;
    else if (c === '}') depth--;
    i++;
  }
  return i;
}

/** The text of one css template with comments and indentation removed; `${...}` expressions are kept as written. */
function cleanTemplate(text) {
  let out = '', i = 0;
  while (i < text.length) {
    if (text[i] === '\\') { out += text.slice(i, i + 2); i += 2; continue; }
    if (text[i] === '$' && text[i + 1] === '{') { const e = expressionEnd(text, i + 2); out += text.slice(i, e); i = e; continue; }
    if (text[i] === '/' && text[i + 1] === '*') { const e = text.indexOf('*/', i + 2); if (e < 0) { out += text.slice(i); break; } i = e + 2; continue; }
    out += text[i++];
  }
  return out.replace(/[ \t]*\n\s*/g, '\n');
}

export function stripCssComments(source) {
  let out = '', i = 0;
  const re = /\bcss`/g;
  for (let m; (m = re.exec(source));) {
    const open = m.index + m[0].length, close = templateEnd(source, open);
    if (close < 0) break;
    out += source.slice(i, open) + cleanTemplate(source.slice(open, close));
    i = close; re.lastIndex = close + 1;
  }
  return out + source.slice(i);
}

/** esbuild plugin: applies stripCssComments to the UI package's TypeScript source as it is loaded. */
export const stripCssCommentsPlugin = (readFileSync) => ({
  name: 'strip-css-comments',
  setup(build) {
    build.onLoad({ filter: /packages[\\/]ui[\\/]src[\\/].*\.ts$/ }, (args) => {
      const source = readFileSync(args.path, 'utf8');
      return { contents: source.includes('css`') ? stripCssComments(source) : source, loader: 'ts' };
    });
  },
});
