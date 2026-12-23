// Visual consistency check of every component example: the problems people spot by eye that no other check catches.
// Run after `npm run docs:build`:  node scripts/check-visual.mjs [--json out.json] [--shots dir] [--only slug,slug] [--pages /path,/path]
//
// Opens docs/dev.html in Chromium and, for every example of every component page, in light and dark, at desktop and
// phone preview width, measures the live components (through their shadow roots):
// - touching:  two bordered controls (buttons, fields, tabs…) side by side or stacked with less than 4px between them,
//              so their borders meet in a double line (a joined group, like a segmented control, opts out with
//              data-cm-joined or by sharing one border on purpose: listed in JOINED).
// - off-centre: a filled shape inside a bordered, rounded frame that it nearly fills, with uneven space around it.
// - corners:   that filled shape is rounder than its frame allows (inner radius > outer radius - gap), so the gap
//              is wider at the corners than at the sides.
// - clipped:   text cut off by its box without an ellipsis.
// - escapes:   something that sticks out of the example frame (not inside a scroll area or a popup).
// - header-icon: an icon-only button in the header bar that isn't variant="tertiary" (the header standard).
// Exits 1 on any finding not in ACCEPTED. --shots also saves a screenshot of every example (desktop and phone in
// light, desktop in dark) for a by-eye review.
import { createServer } from 'node:http';
import { readFileSync, existsSync, statSync, writeFileSync, mkdirSync } from 'node:fs';
import { join, extname, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };
const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'docs');
const types = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.json': 'application/json', '.woff2': 'font/woff2' };
const srv = createServer((q, r) => {
  const f = join(root, decodeURIComponent(q.url.split('?')[0]));
  if (!f.startsWith(root) || !existsSync(f) || statSync(f).isDirectory()) { r.statusCode = 404; return r.end(); }
  r.setHeader('content-type', types[extname(f)] ?? 'application/octet-stream');
  r.end(readFileSync(f));
}).listen(0);
const base = `http://localhost:${srv.address().port}/dev.html`;
const shots = arg('--shots');
if (shots) mkdirSync(shots, { recursive: true });

// Reviewed by hand and accepted, with the reason. Matched on component + check + a piece of the description.
const ACCEPTED = [];

const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
// CM_TOUCH=1 gives the page a touch screen, so (pointer: coarse) rules apply: touch sizes are measured, not mouse sizes.
const page = await browser.newPage({ viewport: { width: 1280, height: 900 }, ...(process.env.CM_TOUCH ? { hasTouch: true } : {}) });
// CM_LOOK=v2 (or refined) runs the whole check in that look instead of the one the docs site sets: the attribute is
// put back whenever the site changes it, so every example is measured in the look asked for.
if (process.env.CM_LOOK) {
  await page.addInitScript((look) => {
    const set = () => { if (document.documentElement.dataset.cmLook !== look) document.documentElement.dataset.cmLook = look; };
    const start = () => { new MutationObserver(set).observe(document.documentElement, { attributes: true, attributeFilter: ['data-cm-look'] }); set(); };
    // The init script can run before <html> exists (and in blank frames): wait for it.
    if (document.documentElement) start();
    else new MutationObserver((_, o) => { if (document.documentElement) { o.disconnect(); start(); } }).observe(document, { childList: true });
  }, process.env.CM_LOOK);
}
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
await page.goto(`${base}#components`);
await page.waitForSelector('a.ccard-link', { state: 'attached' });
let slugs = await page.$$eval('a[href^="#/components/"]', (as) => [...new Set(as.map((a) => a.getAttribute('href').slice('#/components/'.length)).filter((s) => s && !s.includes('/')))]);
if (arg('--only')) slugs = slugs.filter((s) => arg('--only').split(',').includes(s));
if (!slugs.length) throw new Error('No component pages found');

// Runs in the page: measures the example in #frame and returns findings as { check, what }.
// mode 'example': the live example in #frame, bounded by #stage (open popups are skipped). mode 'overlay': the same
// example with a modal, panel, menu or list open: popups are measured too, bounded by the window. mode 'page': the
// whole docs page (header, menu and content) except the example viewer, bounded by the window.
function measure(mode = 'example') {
  const frame = mode === 'page' ? document.body : document.querySelector('#frame');
  // The example viewer is checked in example mode; gallery previews are scaled, cropped copies of the examples.
  const skips = mode === 'page' ? [document.querySelector('#stage'), ...document.querySelectorAll('.ccard .thumb')].filter(Boolean) : [];
  const all = [];
  const walk = (n) => { for (const c of n.children) { if (skips.includes(c)) continue; all.push(c); if (c.shadowRoot) walk(c.shadowRoot); walk(c); } };
  walk(frame);
  const parentOf = (e) => e.assignedSlot ?? e.parentElement ?? e.getRootNode().host ?? null; // the composed tree: slotted elements sit in their slot
  const ancestors = (e) => { const a = []; for (let p = parentOf(e); p && p !== frame; p = parentOf(p)) a.push(p); return a; };
  const cs = (e) => getComputedStyle(e);
  const visible = (e) => {
    const s = cs(e); const r = e.getBoundingClientRect();
    if (s.visibility === 'hidden' || s.display === 'none' || +s.opacity === 0 || r.width < 2 || r.height < 2) return false;
    return !ancestors(e).some((a) => { const t = cs(a); return t.display === 'none' || t.visibility === 'hidden' || +t.opacity === 0; });
  };
  const alpha = (c) => { const m = c.match(/rgba?\(([^)]+)\)/); if (!m) return 0; const p = m[1].split(/[ ,/]+/).filter(Boolean); return p.length > 3 ? +p[3] : 1; };
  const bordered = (s) => ['Top', 'Right', 'Bottom', 'Left'].every((k) => parseFloat(s[`border${k}Width`]) > 0 && alpha(s[`border${k}Color`]) > 0.05);
  const filled = (s) => alpha(s.backgroundColor) > 0.05 || s.backgroundImage !== 'none';
  const inTopLayer = (e) => [e, ...ancestors(e)].some((a) => { try { return a.matches(':popover-open, dialog[open], :modal'); } catch { return false; } }) || [e, ...ancestors(e)].some((a) => cs(a).position === 'fixed');
  const name = (e) => {
    const host = e.getRootNode().host;
    const label = (e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 30);
    return `${host ? `${host.localName} > ` : ''}${e.localName}${e.className && typeof e.className === 'string' ? '.' + e.className.trim().split(/\s+/).slice(0, 2).join('.') : ''}${label ? ` "${label}"` : ''}`;
  };
  const out = [];
  const els = all.filter(visible);

  // touching
  const CONTROL = 'button, a[href], input:not([type=hidden]), select, textarea, [role=button], [role=tab], [role=combobox], [role=switch], [role=checkbox], [role=radio], [role=option], [role=menuitem], [role=link]';
  const popups = mode === 'overlay';
  const controls = els.filter((e) => e.matches(CONTROL) && bordered(cs(e)) && (popups || !inTopLayer(e)) && !e.closest('[data-cm-joined]'));
  for (let i = 0; i < controls.length; i++) for (let j = i + 1; j < controls.length; j++) {
    const a = controls[i], b = controls[j];
    if (a.contains(b) || b.contains(a)) continue;
    const r = a.getBoundingClientRect(), q = b.getBoundingClientRect();
    const vOverlap = Math.min(r.bottom, q.bottom) - Math.max(r.top, q.top);
    const hOverlap = Math.min(r.right, q.right) - Math.max(r.left, q.left);
    const hGap = Math.max(q.left - r.right, r.left - q.right);
    const vGap = Math.max(q.top - r.bottom, r.top - q.bottom);
    if (vOverlap > Math.min(r.height, q.height) * 0.5 && hGap > -2 && hGap < 4) out.push({ check: 'touching', what: `${name(a)} and ${name(b)}: ${Math.round(hGap)}px apart side by side` });
    else if (hOverlap > Math.min(r.width, q.width) * 0.5 && vGap > -2 && vGap < 4) out.push({ check: 'touching', what: `${name(a)} and ${name(b)}: ${Math.round(vGap)}px apart, one above the other` });
  }

  // off-centre and corners
  for (const p of els) {
    const ps = cs(p);
    if (!bordered(ps) || parseFloat(ps.borderTopLeftRadius) < 2) continue;
    const pr = p.getBoundingClientRect();
    const bl = parseFloat(ps.borderLeftWidth), bt = parseFloat(ps.borderTopWidth), br = parseFloat(ps.borderRightWidth), bb = parseFloat(ps.borderBottomWidth);
    const inner = { left: pr.left + bl, top: pr.top + bt, right: pr.right - br, bottom: pr.bottom - bb };
    const iw = inner.right - inner.left, ih = inner.bottom - inner.top;
    for (const c of els) {
      if (c === p || !ancestors(c).includes(p) || ancestors(c).indexOf(p) > 4) continue;
      const s = cs(c);
      if (!filled(s) || s.backgroundColor === ps.backgroundColor) continue;
      const r = c.getBoundingClientRect();
      if (r.width < iw * 0.7 || r.height < ih * 0.7) continue;
      const ins = [r.left - inner.left, r.top - inner.top, inner.right - r.right, inner.bottom - r.bottom];
      if (ins.some((v) => v < -0.5)) continue; // bigger than its frame: an overflow, not an inset
      const spread = Math.max(...ins) - Math.min(...ins);
      if (spread > 1.5 && Math.max(...ins) <= 12) out.push({ check: 'off-centre', what: `${name(c)} inside ${name(p)}: ${ins.map((v) => Math.round(v * 10) / 10).join('/')}px (left/top/right/bottom)` });
      const gap = Math.min(...ins);
      const want = parseFloat(ps.borderTopLeftRadius) - bl - gap;
      const got = parseFloat(s.borderTopLeftRadius);
      if (gap > 0.5 && gap <= 6 && got > 0 && got > want + 2 && got < Math.min(r.width, r.height) / 2 - 1) out.push({ check: 'corners', what: `${name(c)} inside ${name(p)}: radius ${got}px, frame allows ${Math.max(0, Math.round(want))}px` });
    }
  }

  // clipped
  for (const e of els) {
    const s = cs(e);
    if (!['hidden', 'clip'].includes(s.overflowX) || s.textOverflow === 'ellipsis' || s.webkitLineClamp !== 'none' && s.webkitLineClamp) continue;
    if (![...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim())) continue;
    if (s.clip !== 'auto' || s.clipPath !== 'none') continue; // visually hidden text for screen readers
    if (e.scrollWidth > e.clientWidth + 1) out.push({ check: 'clipped', what: `${name(e)}: text ${e.scrollWidth}px wide in a ${e.clientWidth}px box` });
  }

  // escapes
  const sr = mode === 'example' ? document.querySelector('#stage').getBoundingClientRect() : { left: 0, right: document.documentElement.clientWidth };
  for (const e of els) {
    if (mode === 'example' && inTopLayer(e)) continue;
    if (mode === 'overlay' && !inTopLayer(e)) continue; // the closed state was measured already
    const r = e.getBoundingClientRect();
    if (r.right <= sr.right + 1 && r.left >= sr.left - 1) continue;
    if (r.right <= sr.left || r.left >= sr.right) continue; // wholly off-screen on purpose (a skip link until focused)
    if (ancestors(e).some((a) => ['auto', 'scroll', 'hidden', 'clip'].includes(cs(a).overflowX))) continue;
    if (ancestors(e).some((a) => out.some((o) => o.el === a))) continue;
    out.push({ check: 'escapes', what: `${name(e)} sticks out of the ${mode === 'example' ? 'example' : 'window'} by ${Math.round(Math.max(r.right - sr.right, sr.left - r.left))}px`, el: e });
  }

  // header-icon (the site's own header too)
  for (const b of frame.querySelectorAll('cm-header-bar cm-button[icon-only]:not([variant=tertiary])')) out.push({ check: 'header-icon', what: `${name(b)} in the header bar is not variant="tertiary"` });

  return out.map(({ check, what }) => ({ check, what }));
}

const findings = new Map(); // component|check|what -> where[]
let views = 0;
async function measureOpen(slug, example, theme, width, what, i) {
  views++;
  for (const f of await page.evaluate(measure, 'overlay')) {
    const key = `${slug}|${f.check}|${f.what}`;
    findings.set(key, [...(findings.get(key) ?? []), `${example}, ${what} open (${theme}, ${width === 'wide' ? 'desktop' : 'phone'})`]);
  }
  if (shots && theme === 'light') await page.screenshot({ path: join(shots, `${slug}--${i}--${theme}-${width}--open-${what.replace(/[^a-z0-9]+/gi, '-')}.png`) }).catch(() => {});
}
for (const slug of slugs) {
  await page.goto(`${base}#components--${slug}`);
  await page.waitForSelector('#exsel');
  // The API tables fill in once custom-elements.json has loaded (docs/app.js fillApi): audit the full page.
  await page.waitForFunction(() => !document.querySelector('[data-api-tag]'));
  const examples = await page.$$eval('#exsel option', (os) => os.map((o) => o.textContent));
  for (const [theme, width] of [['light', 'wide'], ['light', 'narrow'], ['dark', 'wide']]) {
    await page.click(`#viewer [data-theme="${theme}"]`);
    await page.click(`#viewer [data-w="${width}"]`);
    for (let i = 0; i < examples.length; i++) {
      await page.selectOption('#exsel', String(i));
      await page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));
      await page.waitForTimeout(120);
      views++;
      for (const f of await page.evaluate(measure)) {
        const key = `${slug}|${f.check}|${f.what}`;
        findings.set(key, [...(findings.get(key) ?? []), `${examples[i]} (${theme}, ${width === 'wide' ? 'desktop' : 'phone'})`]);
      }
      if (shots) await page.locator('#stage').screenshot({ path: join(shots, `${slug}--${i}--${theme}-${width}.png`) }).catch(() => {});
      // Open each overlay the example can open (as the a11y audit does), measure it open, then close it.
      for (const o of await page.$$('#frame [data-opens]')) {
        const id = await o.getAttribute('data-opens');
        if ((await o.evaluate((e) => e.localName)) === 'cm-search') continue;
        await o.click().catch(() => {});
        await page.waitForTimeout(300);
        await measureOpen(slug, examples[i], theme, width, id, i);
        await page.evaluate((openId) => document.querySelector(`#frame #${openId}`)?.close?.(), id);
        await page.waitForTimeout(250);
      }
      const pops = await page.$$('#frame cm-select, #frame cm-combobox, #frame cm-date-picker, #frame cm-date-range-picker, #frame cm-time-picker, #frame cm-action-menu, #frame cm-account-menu');
      for (const [k, p] of pops.entries()) {
        const tag = await p.evaluate((e) => (e.disabled ? '' : e.localName));
        if (!tag) continue;
        await p.evaluate((e) => (e.show ? e.show() : (e.open = true)));
        await page.waitForTimeout(250);
        await measureOpen(slug, examples[i], theme, width, `${tag} ${k + 1}`, i);
        await p.evaluate((e) => (e.hide ? e.hide() : (e.open = false)));
        await page.waitForTimeout(150);
      }
    }
  }
}
// Docs pages: every page in the menu, light and dark at desktop width, light at phone width. --shots saves every guide
// page in full (as window-height pieces) and the first window of each component page (the rest of a component page
// is the same template, and its examples are covered above).
if (!arg('--only') || arg('--pages')) {
  const toHash = (path) => (path === '/' ? '' : path.slice(1).replace(/\//g, '--'));
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto(base);
  await page.waitForFunction(() => document.querySelector('#sidenav')?.items?.length);
  let routes = await page.evaluate(() => {
    const walk = (items) => items.flatMap((it) => [it.href, ...walk(it.items ?? [])]);
    return ['/', ...walk(document.querySelector('#sidenav').items).filter(Boolean).map((h) => h.slice(1))];
  });
  routes = [...new Set(routes)];
  if (arg('--pages')) routes = routes.filter((r) => arg('--pages').split(',').includes(r));
  const pageShots = shots && join(shots, 'pages');
  if (pageShots) mkdirSync(pageShots, { recursive: true });
  for (const [theme, width] of [['light', 1440], ['dark', 1440], ['light', 390]]) {
    await page.setViewportSize({ width, height: width > 600 ? 900 : 844 });
    await page.evaluate((t) => { try { localStorage.setItem('cm-docs-theme', t); } catch {} document.documentElement.dataset.cmTheme = t; }, theme);
    for (const path of routes) {
      await page.evaluate((h) => { location.hash = h; }, toHash(path) || '#');
      await page.waitForFunction((h) => location.hash.slice(1) === h && document.querySelector('#main .page') && !document.querySelector('[data-api-tag]'), toHash(path)).catch(() => {});
      await page.evaluate(() => document.fonts.ready.then(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)))));
      await page.waitForTimeout(250);
      views++;
      const where = `${path} (${theme}, ${width > 600 ? 'desktop' : 'phone'})`;
      for (const f of await page.evaluate(measure, 'page')) {
        const key = `page ${path.split('/')[1] || 'home'}|${f.check}|${f.what}`;
        findings.set(key, [...(findings.get(key) ?? []), where]);
      }
      if (!pageShots) continue;
      const isComponent = path.startsWith('/components/');
      if (isComponent && theme !== 'light') continue;
      const h = await page.evaluate(() => document.documentElement.scrollHeight);
      const step = width > 600 ? 900 : 844;
      const pieces = isComponent ? 1 : Math.min(8, Math.ceil(h / step));
      for (let k = 0; k < pieces; k++) {
        await page.evaluate((y) => window.scrollTo(0, y), k * step);
        await page.waitForTimeout(120);
        await page.screenshot({ path: join(pageShots, `${(toHash(path) || 'home')}--${theme}-${width > 600 ? 'desktop' : 'phone'}--${k}.png`) });
      }
      await page.evaluate(() => window.scrollTo(0, 0));
    }
  }
  await page.evaluate(() => { try { localStorage.removeItem('cm-docs-theme'); } catch {} });
}

await browser.close();
srv.close();

const list = [...findings].map(([k, where]) => { const [component, check, what] = k.split('|'); return { component, check, what, where }; });
const isAccepted = (f) => ACCEPTED.some((a) => a.component === f.component && a.check === f.check && f.what.includes(a.what));
const open = list.filter((f) => !isAccepted(f));
const out = arg('--json');
if (out) writeFileSync(out, JSON.stringify({ components: slugs.length, views, findings: open, accepted: list.filter(isAccepted), errors }, null, 2));
console.log(`Visual check: ${slugs.length} components and the docs pages, ${views} views (light and dark, desktop and phone).`);
for (const f of open) console.log(`✗ ${f.component}: ${f.check}: ${f.what}\n  in: ${f.where.slice(0, 4).join('; ')}${f.where.length > 4 ? ` and ${f.where.length - 4} more` : ''}`);
if (errors.length) console.log(`\nPage errors:\n${[...new Set(errors)].join('\n')}`);
console.log(open.length ? `\n${open.length} finding(s).` : '\nNo findings.');
process.exit(open.length || errors.length ? 1 : 0);
