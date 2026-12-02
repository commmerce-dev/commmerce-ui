// The `pin` icon's head outline was left open (the second stroke stopped short of where the first began),
// so the push pin looked clipped. The head and body must form a closed outline.
import { describe, it, expect, beforeEach } from 'vitest';
import '../src/index.js';
import source from '../../icons/src/icons.json';

const settle = () => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

type Pt = [number, number];
interface Sub { points: Pt[]; closed: boolean }

/** Parses a path using only M/L/H/V/Z (absolute or relative) into subpaths of absolute points. */
function parse(d: string): Sub[] {
  const tokens = d.match(/[a-zA-Z]|-?\d*\.?\d+(?:e-?\d+)?/g) ?? [];
  const subs: Sub[] = [];
  let cmd = '';
  let x = 0;
  let y = 0;
  let cur: Sub | null = null;
  let i = 0;
  const num = () => Number(tokens[i++]);
  while (i < tokens.length) {
    if (/[a-zA-Z]/.test(tokens[i])) cmd = tokens[i++];
    const rel = cmd === cmd.toLowerCase();
    switch (cmd.toUpperCase()) {
      case 'M': {
        const nx = num(); const ny = num();
        x = rel ? x + nx : nx; y = rel ? y + ny : ny;
        cur = { points: [[x, y]], closed: false };
        subs.push(cur);
        cmd = rel ? 'l' : 'L';
        break;
      }
      case 'L': {
        const nx = num(); const ny = num();
        x = rel ? x + nx : nx; y = rel ? y + ny : ny;
        cur!.points.push([x, y]);
        break;
      }
      case 'H': { const n = num(); x = rel ? x + n : n; cur!.points.push([x, y]); break; }
      case 'V': { const n = num(); y = rel ? y + n : n; cur!.points.push([x, y]); break; }
      case 'Z': {
        cur!.closed = true;
        [x, y] = cur!.points[0];
        break;
      }
      default: throw new Error(`unexpected command ${cmd}`);
    }
  }
  return subs;
}

const near = (a: Pt, b: Pt) => Math.abs(a[0] - b[0]) < 0.01 && Math.abs(a[1] - b[1]) < 0.01;

describe('pin icon is a closed push pin', () => {
  beforeEach(() => { document.body.innerHTML = ''; });

  it('draws the head and body as a closed outline', () => {
    const d = (source as Record<string, string>).pin;
    const subs = parse(d);
    // The head outline is the subpath with the most points; the needle is a short separate line.
    const head = [...subs].sort((a, b) => b.points.length - a.points.length)[0];
    const last = head.points[head.points.length - 1];
    const closed = head.closed || near(last, head.points[0]);
    expect(closed).toBe(true);
    expect(head.points.length).toBeGreaterThanOrEqual(6);
  });

  it('cm-icon renders the same path as the source', async () => {
    document.body.innerHTML = '<cm-icon name="pin"></cm-icon>';
    await customElements.whenDefined('cm-icon');
    await settle();
    const path = document.querySelector('cm-icon')!.shadowRoot!.querySelector('path')!;
    expect(path.getAttribute('d')).toBe((source as Record<string, string>).pin);
  });
});
