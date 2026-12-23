import { css, nothing, type PropertyValues } from 'lit';
import { base, define } from '../base.js';
import { CmLocalizedElement, defineStrings } from '../localize.js';
import { AgentEngine, STATES, VERBS, verb as englishVerb, forEvent as eventState, SHAPES, COLORS, PROPS } from '../agent-engine.js';

/** One expression the agent can show. */
export interface AgentStateInfo {
  /** The value for `state`, e.g. `searching`. */
  name: string;
  /** Short English name, e.g. "Searching". */
  label: string;
  /** When to show it. */
  use: string;
  /** Props it brings with it (laptop, glasses, magnifier...). */
  props: string[];
  /** Arm pose, or null when it has no arms. */
  arms: string | null;
  /** Leg gait, or null when it has no legs. */
  legs: string | null;
}

const camel = (s: string) => s.replace(/-([a-z])/g, (_, c: string) => c.toUpperCase());
const stateTable: Record<string, string> = {};
for (const s of Object.values(STATES) as AgentStateInfo[]) {
  stateTable[camel(s.name)] = s.label;
  stateTable[camel(s.name) + 'Verbs'] = ((VERBS as Record<string, string[]>)[s.name] || [s.label]).join('|');
}

const strings = defineStrings('agent', {
  /** The name read out with the expression, e.g. "Commmerce agent: Searching". */
  name: 'Commmerce agent',
  /** How the name and the expression are read together. */
  label: '{name}: {state}',
  ...stateTable,
});
declare module '../localize.js' { interface CmStrings { agent: typeof strings } }

const sizePx = (v: unknown) => { const n = Number(v); return Number.isFinite(n) && n > 0 ? Math.min(n, 1024) : 48; };

/**
 * The Commmerce agent: a black tile with two lime eyes that shows what an AI agent or bot is doing. It changes
 * expression, looks around, picks up props (laptop, glasses, magnifier, clipboard, parcel...) and grows arms and legs
 * when an activity needs them. Use one wherever a product shows a bot at work: a chat, an assistant panel, a task
 * that the bot runs, an empty state.
 *
 * Set `state` from what the bot is doing (`CmAgent.forEvent('tool_call', { kind: 'search' })` maps events to
 * states), `react()` for a moment's expression, `play()` for a short sequence. Black and lime (`color="lime"`) is the
 * default; when one screen shows several agents, give each its own `shape` and `color` so people can tell them apart.
 *
 * Arms and legs are drawn outside the element's box (about a quarter of its size to each side and below): leave
 * room, or set `limbs="off"`. Under reduced motion the expression still changes but nothing loops; it also pauses
 * off screen and in a hidden tab.
 * @element cm-agent
 * @cssprop --cm-agent-bg - The tile colour. Wins over `color`.
 * @cssprop --cm-agent-eye - The eyes, arms, legs and props. Wins over `color`.
 * @csspart svg - The drawing.
 */
export class CmAgent extends CmLocalizedElement {
  static properties = {
    state: { reflect: true },
    size: { type: Number, reflect: true },
    shape: { reflect: true },
    color: { reflect: true },
    prop: {},
    cycle: {},
    limbs: { reflect: true },
    motion: { reflect: true },
    follow: { type: Boolean, reflect: true },
    tile: { reflect: true },
    agentName: { attribute: 'agent-name', string: 'name' },
  };

  /** What the agent is doing: one of `CmAgent.states` (idle, listening, thinking, searching, working, reading, speaking, waiting, happy, sorry, scanning, paid, new-order...). An unknown name shows `idle`. */
  state = 'idle';
  /** Width and height in px. The default 48 suits a chat or list row; 24 is the smallest that reads. */
  size = 48;
  /** `square` (default), `circle`, `hex`, `bubble` (a speech bubble) or `dot` (a blob that ripples harder the busier it is). */
  shape: 'square' | 'circle' | 'hex' | 'bubble' | 'dot' = 'square';
  /** `lime` (default: black with lime eyes), `blue`, `green`, `amber`, `violet`, `ink` or `white`. */
  color: 'lime' | 'blue' | 'green' | 'amber' | 'violet' | 'ink' | 'white' = 'lime';
  /** Extra props on top of the state's own, comma-separated: e.g. `glasses` or `laptop,mug`. See `CmAgent.props`. */
  prop = '';
  /** Loops a sequence forever, for demos and empty states: `reading:1600,working:1800,wink:1400` (state:milliseconds). */
  cycle = '';
  /** `off` never draws arms or legs: use it where there is no room around the agent. */
  limbs: 'on' | 'off' = 'on';
  /** `off` shows each expression still, with no looping: use it for a grid of many agents. Reduced motion does this on its own. */
  motion: 'on' | 'off' = 'on';
  /** The eyes follow the pointer while the agent is idle, listening or waiting. Since 1.34 they follow the tilt of a phone too; an iPhone asks the person once, the first time the agent (or the button it sits in) is pressed. */
  follow = false;
  /** `off` hides the tile and draws only the eyes, limbs and props (to put the agent on your own background). */
  tile: 'on' | 'off' = 'on';
  /** The agent's name, read out with its expression ("Stock bot: Searching"). Default: the built-in string `name` ("Commmerce agent"). */
  agentName!: string;

  /** Every state with its English label, when to use it and what it brings. */
  static get states(): AgentStateInfo[] {
    return (Object.values(STATES) as AgentStateInfo[]).map(({ name, label, use, props, arms, legs }) => ({ name, label, use, props: [...props], arms, legs }));
  }
  /** Every prop name for `prop`. */
  static get props(): string[] { return Object.keys(PROPS); }
  /** Every shape name for `shape`. */
  static get shapes(): string[] { return Object.keys(SHAPES); }
  /** Every colour name for `color`. */
  static get colors(): string[] { return Object.keys(COLORS); }
  /** The state for something the bot is doing: `hello`, `typing`, `sent`, `plan`, `tool_call` (with `{ kind: 'search' | 'write' | 'send' | 'file' | 'report' | 'transfer' | 'ship' | 'scan' | 'count' | 'sync' | 'price' }`), `streaming`, `needs_approval`, `clarify`, `done`, `approved`, `win`, `warning`, `error`, `quiet`, `offline`, and retail events (`scan`, `count`, `low_stock`, `price_change`, `payment`, `refund`, `rush`, `sync`, `report_ready`, `new_order`, `rejected`, `disconnected`). Anything else is `idle`. */
  static forEvent(type: string, detail?: Record<string, unknown>): string { return eventState(type, detail); }
  /** A short English status line for a state ("Rummaging through stock"); `i` picks one of several. Use the instance method `verb()` for the page's language. */
  static verb(state: string, i = 0): string { return englishVerb(state, i); }

  static styles = [
    base,
    css`
      :host {
        display: inline-block; vertical-align: middle; line-height: 0;
        inline-size: var(--cm-agent-size, 48px); block-size: var(--cm-agent-size, 48px);
        --bg: var(--cm-agent-bg, #000); --eye: var(--cm-agent-eye, #dcfc5b);
      }
      :host([color='blue']) { --bg: var(--cm-agent-bg, #446beb); --eye: var(--cm-agent-eye, #fff); }
      :host([color='green']) { --bg: var(--cm-agent-bg, #12730f); --eye: var(--cm-agent-eye, #dcfc5b); }
      :host([color='amber']) { --bg: var(--cm-agent-bg, #f5a524); --eye: var(--cm-agent-eye, #131313); }
      :host([color='violet']) { --bg: var(--cm-agent-bg, #6e56cf); --eye: var(--cm-agent-eye, #fff); }
      :host([color='ink']) { --bg: var(--cm-agent-bg, #131313); --eye: var(--cm-agent-eye, #fff); }
      :host([color='white']) { --bg: var(--cm-agent-bg, #fff); --eye: var(--cm-agent-eye, #131313); }
      :host([color='white']) .tile { stroke: var(--cm-border-subtle); stroke-width: 0.7; }
      :host([tile='off']) .tile { display: none; }
      svg { inline-size: 100%; block-size: 100%; overflow: visible; }
      .tile, .lid, .bgf { fill: var(--bg); }
      .pill, .fl, .hand { fill: var(--eye); }
      .arc, .ln, .limb { fill: none; stroke: var(--eye); stroke-linecap: round; stroke-linejoin: round; }
      .bgs { stroke: var(--bg); }
      .ofl { flood-color: var(--bg); }
      .out { filter: url(#outline); }
      /* Motion is drawn from script, which checks prefers-reduced-motion itself: no CSS animation runs here. */
      @media (prefers-reduced-motion: reduce) { svg { animation: none; } }
    `,
  ];

  private engine?: AgentEngine;
  private reactTimer = 0;
  private reactBack = 'idle';
  private cycleTimer = 0;
  private playToken: object | null = null;

  /** A status line for the current (or given) state in the page's language; `i` picks one of several. */
  verb(state: string = this.state, i = 0): string {
    const key = camel(STATES[state] ? state : 'idle') + 'Verbs';
    const list = this.t(key).split('|');
    return list[((i % list.length) + list.length) % list.length];
  }

  /** Shows `state` for `ms` milliseconds, then goes back to the state from before. Overlapping calls go back to the first one's. */
  react(state: string, ms = 1400) {
    if (this.reactTimer) clearTimeout(this.reactTimer); else this.reactBack = this.state;
    this.state = state;
    const shown = STATES[state] ? state : 'idle';
    this.reactTimer = window.setTimeout(() => {
      this.reactTimer = 0;
      if ((STATES[this.state] ? this.state : 'idle') === shown) this.state = this.reactBack;
    }, ms);
  }

  /** Plays steps in order: `[['searching', 1200], ['working', 1500], 'happy']` (a bare name is the last state). Resolves when done; a new `play()` or `cycle` stops it. */
  play(steps: Array<string | [string, number]>): Promise<void> {
    this.stopCycle();
    const token = (this.playToken = {});
    const run = async () => {
      for (const s of steps) {
        if (this.playToken !== token) return;
        const [name, ms] = Array.isArray(s) ? s : [s, 0];
        this.state = name; // the first step shows at once: an async function runs up to its first await
        if (ms) await new Promise((res) => window.setTimeout(res, ms));
      }
    };
    return run();
  }

  private stopCycle() { clearTimeout(this.cycleTimer); this.cycleTimer = 0; }

  private startCycle() {
    this.stopCycle(); this.playToken = null;
    const steps = String(this.cycle || '').split(',').map((x) => x.trim()).filter(Boolean)
      .map((x) => { const [n, ms] = x.split(':'); return [n, Math.max(200, Number(ms) || 1500)] as [string, number]; });
    if (!steps.length || !this.isConnected) return;
    let i = 0;
    const next = () => { const [n, ms] = steps[i++ % steps.length]; this.state = n; this.cycleTimer = window.setTimeout(next, ms); };
    next();
  }

  connectedCallback() {
    super.connectedCallback();
    if (!this.hasAttribute('role')) this.setAttribute('role', 'img');
    this.engine?.connect();
    if (this.cycle && !this.cycleTimer) this.startCycle();
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.engine?.disconnect();
    this.stopCycle();
    if (this.reactTimer) { clearTimeout(this.reactTimer); this.reactTimer = 0; this.state = this.reactBack; }
  }

  protected firstUpdated() {
    this.engine = new AgentEngine(this, this.renderRoot);
    this.engine.setShape(this.shape);
    this.engine.setState(this.state);
    if (this.isConnected) this.engine.connect();
  }

  protected updated(changed: PropertyValues<this>) {
    const e = this.engine;
    if (!e) return;
    if (changed.has('size')) this.style.setProperty('--cm-agent-size', sizePx(this.size) + 'px');
    if (changed.has('shape')) e.setShape(this.shape);
    if (changed.has('state')) e.setState(this.state);
    if (changed.has('motion')) e.reset();
    if (changed.has('cycle') && changed.get('cycle') !== undefined) this.startCycle();
    if (changed.has('cycle') && changed.get('cycle') === undefined && this.cycle && !this.cycleTimer) this.startCycle();
    if (changed.has('prop') || changed.has('limbs') || changed.has('color') || changed.has('follow')) e.kick();
    const shown = STATES[this.state] ? this.state : 'idle';
    this.setAttribute('aria-label', this.t('label', { name: this.agentName, state: this.t(camel(shown)) }));
  }

  render() { return nothing; }
}
define('cm-agent', CmAgent);

declare global { interface HTMLElementTagNameMap { 'cm-agent': CmAgent } }
