import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import '@commmerce/tokens/tokens.css';
import '../src/index.js';
import { CmAgent, setStrings, resetStrings, getDefaultStrings } from '../src/index.js';

const frames = (n = 3) => new Promise<void>((r) => { const s = (k: number) => (k <= 0 ? r() : requestAnimationFrame(() => s(k - 1))); s(n); });
const mount = async (markup: string): Promise<CmAgent> => {
  document.body.innerHTML = markup;
  const el = document.querySelector('cm-agent') as CmAgent;
  await el.updateComplete;
  await frames();
  return el;
};
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const svg = (el: CmAgent) => el.shadowRoot!.querySelector('svg')!;

beforeEach(() => { document.body.innerHTML = ''; resetStrings(); });
afterEach(() => { resetStrings(); document.documentElement.removeAttribute('lang'); document.documentElement.removeAttribute('dir'); });

describe('cm-agent', () => {
  it('is an image named by its state; the drawing is hidden from screen readers', async () => {
    const el = await mount('<cm-agent></cm-agent>');
    expect(el.getAttribute('role')).toBe('img');
    expect(el.getAttribute('aria-label')).toBe('Commmerce agent: Idle');
    expect(svg(el).getAttribute('aria-hidden')).toBe('true');
    el.state = 'searching';
    await el.updateComplete;
    expect(el.getAttribute('aria-label')).toBe('Commmerce agent: Searching');
    expect(el.getAttribute('state')).toBe('searching');
  });

  it('an unknown state shows idle; agent-name renames it', async () => {
    const el = await mount('<cm-agent state="nope" agent-name="Stock bot"></cm-agent>');
    expect(el.getAttribute('aria-label')).toBe('Stock bot: Idle');
  });

  it('defaults to a 48px black tile with lime eyes; size and color change it', async () => {
    const el = await mount('<cm-agent></cm-agent>');
    expect(el.getBoundingClientRect().width).toBe(48);
    const tile = el.shadowRoot!.querySelector('.tile') as SVGPathElement;
    const pill = el.shadowRoot!.querySelector('.pill') as SVGRectElement;
    expect(getComputedStyle(tile).fill).toBe('rgb(0, 0, 0)');
    expect(getComputedStyle(pill).fill).toBe('rgb(220, 252, 91)');
    el.size = 96; el.color = 'blue';
    await el.updateComplete;
    expect(el.getBoundingClientRect().width).toBe(96);
    expect(getComputedStyle(tile).fill).toBe('rgb(68, 107, 235)');
    el.style.setProperty('--cm-agent-bg', 'rgb(1, 2, 3)');
    expect(getComputedStyle(tile).fill).toBe('rgb(1, 2, 3)');
  });

  it('a state brings its props and arms; limbs="off" leaves the arms out', async () => {
    const el = await mount('<cm-agent state="working" motion="off"></cm-agent>');
    await frames(4);
    const shown = () => [...el.shadowRoot!.querySelectorAll<SVGGElement>('g[style]')].filter((g) => g.style.display !== 'none').length;
    expect(shown()).toBeGreaterThan(0); // the laptop
    const armOp = () => Number((el.shadowRoot!.querySelector('.hand') as SVGElement).parentElement!.getAttribute('opacity'));
    expect(armOp()).toBeGreaterThan(0.5);
    el.limbs = 'off';
    await el.updateComplete; await frames(4);
    expect(armOp()).toBe(0);
  });

  it('each shape changes the tile outline', async () => {
    const el = await mount('<cm-agent></cm-agent>');
    const d = () => el.shadowRoot!.querySelector('.tile')!.getAttribute('d');
    const seen = new Set<string | null>();
    for (const s of CmAgent.shapes) { el.shape = s as CmAgent['shape']; await el.updateComplete; seen.add(d()); }
    expect(seen.size).toBe(CmAgent.shapes.length);
  });

  it('react() shows a state for a moment, then goes back', async () => {
    const el = await mount('<cm-agent state="listening"></cm-agent>');
    el.react('wink', 60);
    expect(el.state).toBe('wink');
    el.react('happy', 60); // overlapping: still goes back to listening
    await wait(120);
    expect(el.state).toBe('listening');
  });

  it('play() runs steps in order and resolves on the last', async () => {
    const el = await mount('<cm-agent></cm-agent>');
    const seen: string[] = [];
    const p = el.play([['searching', 30], ['working', 30], 'happy']);
    seen.push(el.state);
    await p;
    seen.push(el.state);
    expect(seen).toEqual(['searching', 'happy']);
  });

  it('cycle loops a sequence and stops when removed', async () => {
    const el = await mount('<cm-agent cycle="reading:200,working:200"></cm-agent>');
    expect(el.state).toBe('reading');
    await wait(260);
    expect(el.state).toBe('working');
    el.remove();
    await wait(260);
    expect(el.state).toBe('working');
  });

  it('static helpers: states, forEvent, verb', () => {
    expect(CmAgent.states.find((s) => s.name === 'searching')).toMatchObject({ label: 'Searching', props: ['magnifier'] });
    expect(CmAgent.forEvent('tool_call', { kind: 'search' })).toBe('searching');
    expect(CmAgent.forEvent('payment')).toBe('paid');
    expect(CmAgent.forEvent('anything else')).toBe('idle');
    expect(CmAgent.verb('searching')).toBe('Rummaging through stock');
    expect(CmAgent.colors).toContain('lime');
    expect(CmAgent.props).toContain('laptop');
  });
});

describe('cm-agent built-in text', () => {
  it('registers its strings under "agent"', () => {
    const d = getDefaultStrings().agent as Record<string, string>;
    expect(d.name).toBe('Commmerce agent');
    expect(d.lowStock).toBe('Low stock');
    expect(d.searchingVerbs.split('|')).toContain('Checking every store');
  });

  it('translated name, state and verbs', async () => {
    setStrings({ agent: { name: 'सहायक', searching: 'खोज रहा है', searchingVerbs: 'स्टॉक देख रहा है|हर स्टोर देख रहा है' } });
    const el = await mount('<cm-agent state="searching"></cm-agent>');
    expect(el.getAttribute('aria-label')).toBe('सहायक: खोज रहा है');
    expect(el.verb()).toBe('स्टॉक देख रहा है');
    expect(el.verb('searching', 1)).toBe('हर स्टोर देख रहा है');
  });

  it('draws the same in right-to-left pages (a face, not text)', async () => {
    document.documentElement.setAttribute('dir', 'rtl');
    const el = await mount('<cm-agent></cm-agent>');
    expect(el.getBoundingClientRect().width).toBe(48);
    expect(svg(el)).toBeTruthy();
  });
});
