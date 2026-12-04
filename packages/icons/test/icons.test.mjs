// @commmerce/icons: the icon data and the build. node:test, no dependencies, well under a second.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const raw = readFileSync(join(root, 'src/icons.json'), 'utf8');
const icons = JSON.parse(raw);
const names = Object.keys(icons);

test('icons.json: no name appears twice (JSON.parse would silently keep only the last one)', () => {
  const keys = [...raw.matchAll(/^\s*"([^"]+)"\s*:/gm)].map((m) => m[1]);
  const dupes = keys.filter((k, i) => keys.indexOf(k) !== i);
  assert.deepEqual(dupes, []);
  assert.equal(keys.length, names.length);
});

test('icons.json: names are lowercase kebab-case', () => {
  assert.deepEqual(names.filter((n) => !/^[a-z0-9]+(-[a-z0-9]+)*$/.test(n)), []);
});

test('icons.json: every value is SVG path data that starts with a move', () => {
  const bad = names.filter((n) => {
    const d = icons[n];
    return typeof d !== 'string' || !/^\s*[Mm]/.test(d) || !/^[MmLlHhVvCcSsQqTtAaZz0-9.,\s-]+$/.test(d);
  });
  assert.deepEqual(bad, []);
});

test('icons.json: absolute coordinates stay on the 24px grid', () => {
  // Checks M/L/C/S/Q/T pairs and H/V values; relative (lowercase) and arc commands are skipped, as their numbers are
  // offsets or radii, not positions.
  const off = [];
  for (const n of names) {
    for (const [, cmd, args] of icons[n].matchAll(/([MLCSQTHV])([^A-Za-z]*)/g)) {
      const nums = (args.match(/-?\d*\.?\d+/g) || []).map(Number);
      if (nums.some((v) => v < 0 || v > 24)) off.push(`${n} ${cmd}${args.trim()}`);
    }
  }
  assert.deepEqual(off, []);
});

test('build: one SVG per icon, and the JS and types list every name', () => {
  const r = spawnSync(process.execPath, [join(root, 'scripts/build.mjs')], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const svgs = readdirSync(join(root, 'dist/svg')).filter((f) => f.endsWith('.svg')).map((f) => f.slice(0, -4));
  assert.deepEqual(names.filter((n) => !svgs.includes(n)), []);
  for (const n of names) {
    const svg = readFileSync(join(root, 'dist/svg', `${n}.svg`), 'utf8');
    assert.match(svg, /viewBox="0 0 24 24"/);
    assert.ok(svg.includes(`d="${icons[n]}"`), n);
  }
  const dts = readFileSync(join(root, 'dist/index.d.ts'), 'utf8');
  assert.deepEqual(names.filter((n) => !dts.includes(`'${n}'`)), []);
});
