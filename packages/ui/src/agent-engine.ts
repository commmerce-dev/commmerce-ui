// @ts-nocheck
/* The drawing engine behind <cm-agent> (agent.ts): expressions, props, arms and legs as SVG, animated with
   requestAnimationFrame. Ported from the pitch deck's cm-agent.js (9 Dec 2026). Plain JS with no types: it is a
   tuned table of coordinates and per-frame drawing, and the public, typed API lives in agent.ts. */
const CX = [16, 32], CY = 23;
const EYE = { dx: 0, dy: 0, w: 7.6, h: 14, rot: 0, lidT: 0, lidTA: 0, lidB: 0, arc: 0, op: 1 };
const GL = { dx: 0, dy: 0, rot: 0, s: 1, by: 0 };
const sin = Math.sin, cos = Math.cos, PI = Math.PI, abs = Math.abs, max = Math.max, min = Math.min;
const clamp = (n, a = 0, b = 1) => Math.max(a, Math.min(b, n));
const sipOf = (t) => { const p = (t % 7) / 7; return p > 0.68 && p < 0.94 ? clamp(sin((p - 0.68) / 0.26 * PI) * 1.6) : 0; };
/* new order: the bag falls in for the first 30% of each 1.8 s, then sits in both hands */
const dropOf = (t) => { const c = (t / 1.8) % 1; return c < 0.3 ? { c, y: -16 + (c / 0.3) ** 2 * 60, fall: 1 } : { c, y: 44 - max(0, sin((c - 0.3) * 30)) * 1.6 * (1 - (c - 0.3) / 0.7), fall: 0 }; };
/* payment: a coin drops into the palm every 1.8 s */
const coinOf = (t) => { const c = (t / 1.8) % 1; return { c, y: c < 0.4 ? -6 + (c / 0.4) ** 2 * 42.5 : 36.5, landed: c >= 0.4 }; };
/* moving stock: the parcel goes from one hand to the other, over the front, and back */
const passOf = (t) => { const k = sin(t * 1.5); return { x: 24 + k * 14, y: 45.5 - (1 - k * k) * 5 }; };

/* ---- arms: shoulder on the tile's side, elbow, hand; th = thumb up ---- */
const SH = [[2, 31], [46, 31]];
const ARM_OFF = [{ op: 0, ex: 0, ey: 35, hx: 1, hy: 37, th: 0 }, { op: 0, ex: 48, ey: 35, hx: 47, hy: 37, th: 0 }];
const DOWN = [{ op: 1, ex: -4, ey: 37, hx: -3, hy: 43, th: 0 }, { op: 1, ex: 52, ey: 37, hx: 51, hy: 43, th: 0 }];
const arm = (side, o) => ({ ...DOWN[side], ...o });
const POSES = {
  down: () => [DOWN[0], DOWN[1]],
  wave: (t) => [DOWN[0], arm(1, { ex: 55, ey: 25, hx: 55 + sin(t * 7) * 3.5, hy: 13 })],
  type: (t) => [arm(0, { ex: 0, ey: 41, hx: 15, hy: 31 - max(0, sin(t * 14)) * 1.8 }), arm(1, { ex: 48, ey: 41, hx: 33, hy: 31 - max(0, sin(t * 14 + PI)) * 1.8 })],
  chin: (t) => [ARM_OFF[0], arm(1, { ex: 51, ey: 45, hx: 30.5, hy: 40 + sin(t * 1.2) * 0.4 })],
  carry: () => [arm(0, { ex: -3, ey: 42, hx: 10.5, hy: 45 }), arm(1, { ex: 51, ey: 42, hx: 37.5, hy: 45 })],
  pass: (t) => { const b = passOf(t); return [arm(0, { ex: min(-3, b.x - 14), ey: b.y + 3, hx: b.x - 8, hy: b.y }), arm(1, { ex: max(51, b.x + 14), ey: b.y + 3, hx: b.x + 8, hy: b.y })]; },
  aim: (t) => [DOWN[0], arm(1, { ex: 56, ey: 39, hx: 53.5, hy: 34 + sin(t * 2) * 0.4 })],
  count: (t) => [arm(0, { ex: -3, ey: 41, hx: 12.5, hy: 43 }), arm(1, { ex: 54, ey: 35, hx: 51, hy: 25 + abs(sin(t * 6)) * 3 })],
  dangle: (t) => [DOWN[0], arm(1, { ex: 56, ey: 30, hx: 53, hy: 20 + sin(t * 1.6) * 0.4 })],
  palm: (t) => { const c = coinOf(t); return [DOWN[0], arm(1, { ex: 54, ey: 38, hx: 50, hy: 41 + (c.landed && c.c < 0.5 ? 1.2 : 0) })]; },
  give: () => [arm(0, { ex: -5, ey: 37, hx: -2.5, hy: 42 }), arm(1, { ex: 54, ey: 39, hx: 49, hy: 37 })],
  juggle: (t) => [arm(0, { ex: -6, ey: 27, hx: -3, hy: 21 + sin(t * 6.4) * 2.5 }), arm(1, { ex: 54, ey: 27, hx: 51, hy: 21 - sin(t * 6.4) * 2.5 })],
  present: () => [DOWN[0], arm(1, { ex: 55, ey: 36, hx: 45.5, hy: 28 })],
  catch: (t) => { const d = dropOf(t), y = d.fall ? 36 : d.y; return [arm(0, { ex: -3, ey: 41, hx: 15.5, hy: y }), arm(1, { ex: 51, ey: 41, hx: 32.5, hy: y })]; },
  limp: (t) => { const w = sin(t * 1.1) * 0.6; return [arm(0, { ex: -2, ey: 40, hx: 0 + w, hy: 47.5 }), arm(1, { ex: 50, ey: 40, hx: 48 + w, hy: 47.5 })]; },
  hips: () => [arm(0, { ex: -6, ey: 37, hx: 1, hy: 43 }), arm(1, { ex: 54, ey: 37, hx: 47, hy: 43 })],
  ride: (t) => [arm(0, { ex: -4, ey: 38, hx: -2, hy: 41.5 }), arm(1, { ex: 52, ey: 36 + sin(t * 9) * 0.4, hx: 50, hy: 41 + sin(t * 9) * 0.4 })],
  hold: () => [arm(0, { ex: -3, ey: 41, hx: 12.5, hy: 43 }), arm(1, { ex: 51, ey: 41, hx: 35.5, hy: 43 })],
  shrug: (t) => { const k = max(0, sin(t * 2.4)) * 1.6; return [arm(0, { ex: -7, ey: 30, hx: -9, hy: 23 - k }), arm(1, { ex: 55, ey: 30, hx: 57, hy: 23 - k })]; },
  up: (t) => [arm(0, { ex: -6, ey: 20, hx: -4 + sin(t * 8) * 2, hy: 8 }), arm(1, { ex: 54, ey: 20, hx: 52 + sin(t * 8 + PI) * 2, hy: 8 })],
  thumb: (t) => [DOWN[0], arm(1, { ex: 56, ey: 38, hx: 55, hy: 28 + sin(t * 3) * 0.6, th: 1 })],
  raise: (t) => [DOWN[0], arm(1, { ex: 54, ey: 28, hx: 54, hy: 18 + sin(t * 2) * 0.8 })],
  pointL: () => [arm(0, { ex: -7, ey: 29, hx: -15, hy: 27 }), DOWN[1]],
  pointR: () => [DOWN[0], arm(1, { ex: 55, ey: 29, hx: 63, hy: 27 })],
  mug: (t) => { const s = sipOf(t); return [arm(0, { ex: -2 + s * 2, ey: 42 - s * 3, hx: 4.4 + s * 7, hy: 40.5 - s * 6 }), ARM_OFF[1]]; },
};

/* ---- legs: hips under the tile, feet below it ---- */
const HIP = [[17, 46], [31, 46]];
const LEG_OFF = { op: 0, lx: 17, ly: 47, rx: 31, ry: 47 };
const GAITS = {
  stand: () => ({ op: 1, lx: 16, ly: 55, rx: 32, ry: 55 }),
  run: (t) => { const c = t * 11; return { op: 1, lx: 17 + sin(c) * 4.5, ly: 55 - max(0, cos(c)) * 2.6, rx: 31 + sin(c + PI) * 4.5, ry: 55 - max(0, cos(c + PI)) * 2.6 }; },
  pedal: (t) => { const c = t * 9; return { op: 1, lx: 24 + cos(c) * 3, ly: 55 + sin(c) * 3, rx: 24 + cos(c + PI) * 3, ry: 55 + sin(c + PI) * 3 }; },
  jump: (t) => { const up = abs(sin(t * 6)); return { op: 1, lx: 16 + up, ly: 55 - up * 2.5, rx: 32 - up, ry: 55 - up * 2.5 }; },
};

const STATES: Record<string, any> = {};
/* gaze: 0 = eyes stay where the state puts them; otherwise how far the eyes wander left / right / back */
const def = (name, label, use, L, R, g, opt = {}) => {
  STATES[name] = { name, label, use, L: { ...EYE, ...L }, R: { ...EYE, ...(R || L) }, G: { ...GL, ...g },
    blink: opt.blink ?? 'normal', loop: opt.loop, props: opt.props || [], gaze: opt.gaze ?? 0, gazeFast: !!opt.gazeFast,
    arms: opt.arms || null, legs: opt.legs || null };
};

/* ---- expressions: what the bot is doing -> how it looks ---- */
def('idle', 'Idle', 'Ready, nothing asked yet', {}, null, {}, { gaze: 1 });
def('waving', 'Hello', 'Opening a chat, first message of the day', { arc: 1 }, null, {}, {
  gaze: 0.4, arms: 'wave', legs: 'stand', loop: (t, L, R, G) => { G.rot += sin(t * 3.5) * 2; } });
def('listening', 'Listening', 'The person is typing', { w: 8.2, h: 15, dy: 1.5 }, null, {}, {
  gaze: 0.5, loop: (t, L, R, G) => { G.dy += sin(t * 3) * 0.6; } });
def('thinking', 'Thinking', 'Working out what was asked', { dx: 2, dy: -3, lidT: 0.22, h: 12.5 }, null, { rot: 5, dx: -1 }, {
  blink: 'slow', props: ['thought'], arms: 'chin', loop: (t, L, R) => { const d = sin(t * 1.2) * 1; L.dx += d; R.dx += d; } });
def('planning', 'Planning', 'Breaking a request into steps', { w: 7, h: 10.5, dy: -5 }, null, {}, {
  props: ['clipboard'], arms: 'hold', loop: (t, L, R) => { const row = Math.floor((t * 0.6) % 4); L.dy += row * 0.6; R.dy += row * 0.6; const d = sin(t * 2) * 1.2; L.dx += d; R.dx += d; } });
def('searching', 'Searching', 'Looking up stock, orders, customers', { w: 6.4, h: 9.5 }, { w: 6.6, h: 6.6 }, {}, {
  blink: 'none', props: ['magnifier'], loop: (t, L, R, G) => { const d = sin(t * 2.2) * 3.6, y = sin(t * 4.4) * 1; L.dx += d; R.dx += d; L.dy += y; R.dy += y; G.dx += d * 0.3; } });
def('working', 'Working', 'Doing a task: creating, updating, sending', { w: 7, h: 10.5, dy: -5 }, null, {}, {
  props: ['laptop'], arms: 'type', loop: (t, L, R, G) => { const d = sin(t * 0.9) * 2.4; L.dx += d; R.dx += d; G.by += abs(sin(t * 14)) * 0.25; } });
def('reading', 'Reading', 'Reading an email, PO or document', { w: 6.6, h: 10.5, lidT: 0.2 }, null, {}, {
  blink: 'slow', props: ['glasses'], loop: (t, L, R) => { const p = (t * 0.8) % 1, line = Math.floor(t * 0.8) % 3; const x = p * 4.6 - 2.3, y = line * 1.4 - 1.6; L.dx += x; R.dx += x; L.dy += y; R.dy += y; } });
def('speaking', 'Speaking', 'Writing or saying the answer', { dy: -2 }, null, {}, {
  gaze: 0.7, props: ['mouth'], loop: (t, L, R, G) => { G.dy += sin(t * 6) * 0.35; } });
def('focused', 'Focused', 'Running a long report or bulk change', { w: 6.6, h: 11, lidT: 0.3, lidB: 0.18 }, null, {}, {
  blink: 'slow', gaze: 0.35, props: ['glasses'] });
def('carrying', 'Moving stock', 'Transferring stock between stores', { w: 7.2, h: 11, dy: -1 }, null, {}, {
  props: ['pass'], arms: 'pass', legs: 'stand', loop: (t, L, R, G) => { const b = passOf(t), d = (b.x - 24) / 14 * 3.4; L.dx += d; R.dx += d; L.dy += 2; R.dy += 2; G.rot += d * 0.7; } });
def('delivering', 'Delivering', 'Shipping an order, out on the delivery bike', { w: 7.6, h: 10.5, dy: -2, dx: 3 }, null, { rot: 3 }, {
  props: ['bike'], arms: 'ride', legs: 'pedal', loop: (t, L, R, G) => { G.by += sin(t * 18) * 0.35 - 3; } });
def('waiting', 'Waiting for you', 'Needs an approval or a choice', { h: 13, dy: 1.2 }, null, {}, {
  blink: 'slow', gaze: 0.6, arms: 'raise', loop: (t, L, R, G) => { G.s *= 1 + sin(t * 1.6) * 0.018; } });
def('happy', 'Done', 'Task finished', { arc: 1 }, null, {}, {
  gaze: 0.8, props: ['tick'], arms: 'hips', loop: (t, L, R, G) => { G.dy -= abs(sin(t * 2.2)) * 0.9; L.dy += sin(t * 7) * 0.5; R.dy += sin(t * 7 + 1.2) * 0.5; } });
def('wink', 'Approved', 'Approval given, change applied', {}, { arc: 1 }, { rot: -4 }, { gaze: 0.5, arms: 'thumb' });
def('excited', 'Celebrating', 'A win: order placed, PO sent, target hit', { arc: 1, w: 8.6 }, null, {}, {
  props: ['sparkles'], arms: 'up', legs: 'jump', loop: (t, L, R, G) => { G.by -= abs(sin(t * 6)) * 4; G.rot += sin(t * 6) * 3; L.dx += sin(t * 3) * 1.2; R.dx += sin(t * 3) * 1.2; } });
def('surprised', 'Surprised', 'Found something unexpected in the data', { w: 10.5, h: 10.5, dy: -1 }, null, { s: 1.03 }, {
  blink: 'double', gaze: 0.8, gazeFast: true });
def('confused', 'Needs more info', 'Asking a clarifying question', { w: 8.4, h: 15.5, dy: -1 }, { h: 10.5, lidT: 0.18, lidTA: -14 }, { rot: 7, dx: -1.5 }, {
  props: ['question'], arms: 'shrug', loop: (t, L, R, G) => { G.rot += sin(t * 1.5) * 1.5; const d = sin(t * 0.9) * 1.6; L.dx += d; R.dx += d; } });
def('skeptical', 'Double-checking', 'Not sure; checking before it answers', { lidT: 0.42 }, {}, {}, { blink: 'slow', gaze: 0.7, arms: 'chin' });
def('alert', 'Alert', 'Something needs attention: late, failed, low stock', { w: 9.2, h: 16.5, dy: -1 }, null, { dx: -1.5 }, {
  blink: 'double', gaze: 0.6, gazeFast: true, props: ['exclaim'], loop: (t, L, R, G) => { G.s *= 1 + 0.035 * Math.pow(max(0, sin(t * 4)), 8); } });
def('sorry', 'Sorry', 'Could not do it: error or no permission', { lidT: 0.34, lidTA: -16, dy: 2 }, { lidT: 0.34, lidTA: 16, dy: 2 }, { dy: 1, dx: -1 }, {
  blink: 'slow', gaze: 0.5, props: ['sweat'], arms: 'shrug' });
def('coffee', 'Chai break', 'Quiet for a while; nothing to do', { w: 7, h: 11.5, dx: 3, dy: -4 }, null, {}, {
  props: ['mug'], arms: 'mug', loop: (t, L, R) => { const s = sipOf(t);
    if (s > 0.05) { L.lidB = R.lidB = 0.5 * s; L.dx -= 2.5 * s; R.dx -= 2.5 * s; L.dy += 2 * s; R.dy += 2 * s; }   // a sip: eyes go to the cup and close a little
    else { const d = sin(t * 0.8) * 2; L.dx += d; R.dx += d; } } });
def('sleeping', 'Offline', 'Switched off, or idle for a long time', { h: 2.2, dy: 2.5, op: 0.8, dx: -2 }, null, {}, {
  blink: 'twitch', props: ['zzz'], loop: (t, L, R, G) => { G.s *= 1 + sin(t * 1.2) * 0.025; G.dy += sin(t * 1.2) * 0.5; const d = sin(t * 0.45) * 1.2; L.dx += d; R.dx += d; } });
/* retail moments */
def('scanning', 'Scanning', 'Barcode or SKU lookup', { w: 8, h: 3.4 }, null, {}, {
  blink: 'none', props: ['scanner', 'scanline'], arms: 'aim', loop: (t, L, R) => { const y = sin(t * 3) * 3.6; L.dy += y; R.dy += y; } });
def('counting', 'Counting stock', 'Stock count or audit running', { w: 7, h: 10, dy: 3 }, null, {}, {
  props: ['tally'], arms: 'count', loop: (t, L, R) => { const d = sin(t * 2.5) * 1.6; L.dx += d; R.dx += d; } });
def('low-stock', 'Low stock', 'An item fell below its reorder level', { lidT: 0.38, dy: 2 }, null, { dy: 1 }, {
  blink: 'slow', props: ['emptybox'], arms: 'carry', loop: (t, L, R) => { const d = sin(t * 0.8) * 1; L.dx += d; R.dx += d; } });
def('price-change', 'Price change', 'MRP or discount updated', { w: 7.4, h: 12, dx: 2.5, dy: -2 }, null, {}, {
  props: ['tag'], arms: 'dangle', loop: (t, L, R) => { const d = sin(t * 1.6) * 1.4; L.dx += d; R.dx += d; } });
def('paid', 'Payment received', 'UPI, card or cash payment confirmed', { arc: 1 }, null, {}, {
  props: ['coin'], arms: 'palm', loop: (t, L, R, G) => { const c = coinOf(t); if (c.landed && c.c < 0.55) G.dy -= sin((c.c - 0.4) / 0.15 * PI) * 1.4; } });
def('refund', 'Refund', 'Return or refund being processed', { lidT: 0.2, h: 12.5 }, null, {}, {
  blink: 'slow', props: ['refund'], arms: 'give', loop: (t, L, R) => { const p = (t * 0.7) % 1, d = -1 + p * 3; L.dx += d; R.dx += d; } });
def('rush', 'Festive rush', 'Sale-day order surge', { w: 10, h: 10, dy: 1 }, null, {}, {
  blink: 'double', gaze: 0.9, gazeFast: true, props: ['juggle', 'bunting'], arms: 'juggle', legs: 'run', loop: (t, L, R, G) => { G.by -= abs(sin(t * 11)) * 1; } });
def('syncing', 'Syncing stores', 'Stock and orders syncing across stores', { op: 0 }, null, {}, {
  blink: 'none', props: ['synceyes', 'stores'] });
def('report', 'Report ready', 'A scheduled report has finished', { w: 7.4, h: 12.5 }, null, {}, {
  props: ['report'], arms: 'present', loop: (t, L, R) => { if ((t * 0.45) % 1 < 0.6) { L.dx += 3; R.dx += 3; L.dy -= 2.5; R.dy -= 2.5; } } });
def('new-order', 'New order', 'A fresh order just came in', { w: 8.4, h: 14 }, null, {}, {
  props: ['bag'], arms: 'catch', loop: (t, L, R, G) => { const d = dropOf(t);
    if (d.fall) { L.dy -= 4; R.dy -= 4; L.h *= 1.1; R.h *= 1.1; } else if (d.c < 0.42) { G.by += sin((d.c - 0.3) / 0.12 * PI) * 1.5; } } });
def('rejected', 'Rejected', 'Approval declined or PO sent back', { w: 7.5, h: 2.4, dy: -3 }, null, {}, {
  blink: 'none', props: ['xboard'], arms: 'hold', loop: (t, L, R, G) => { const p = t % 2.6; if (p < 0.6) G.dx += sin(p * PI * 6) * 2.2 * (1 - p / 0.6); } });
def('disconnected', 'System down', 'Store system or connection is down', { w: 6, h: 2, dy: 3, op: 0.45 }, null, { dy: 1 }, {
  blink: 'none', props: ['nowifi', 'cord'], arms: 'limp' });
def('look-left', 'Pointing left', 'Points the person to something on the left', { dx: -3.4 }, null, { dx: -1 }, { arms: 'pointL' });
def('look-right', 'Pointing right', 'Points to the right, or sending', { dx: 3.4 }, null, { dx: 1 }, { arms: 'pointR' });
def('look-up', 'Looking up', 'Points up', { dy: -3.2 }, null, { dy: -0.8 }, {});
def('look-down', 'Looking down', 'Points down, at the input', { dy: 3.2 }, null, { dy: 0.8 }, {});

/* short status lines, like a spinner's verbs; retail words, so the bot sounds like it works in a store */
const VERBS = {
  idle: ['Ready when you are'], waving: ['Hello!', 'Namaste'],
  listening: ['Listening', 'All ears'],
  thinking: ['Mulling it over', 'Connecting the dots', 'Weighing it up'],
  planning: ['Making a list', 'Breaking it into steps', 'Ticking things off'],
  searching: ['Rummaging through stock', 'Checking every store', 'Flipping through orders', 'Scanning the shelves'],
  working: ['On it', 'Ringing it up', 'Filling in the PO', 'Typing it up'],
  reading: ['Reading the fine print', 'Going through the invoice'],
  speaking: ['Writing back'], focused: ['Totting up the week', 'Crunching the numbers', 'Balancing the books'],
  carrying: ['Shifting stock', 'Moving boxes'], delivering: ['Out for delivery', 'On the way'],
  waiting: ['Over to you', 'Your call'], happy: ['Done', 'All sorted'], wink: ['Approved'], excited: ['Ka-ching!', 'Sold!'],
  surprised: ['Hang on, look at this'], confused: ['Which one did you mean?'], skeptical: ['Double-checking'],
  scanning: ['Scanning', 'Beep!'], counting: ['Counting stock', 'Tallying the shelves'], 'low-stock': ['Running low', 'Time to reorder'],
  'price-change': ['Updating prices', 'New tags going up'], paid: ['Payment received', 'Ka-ching!'], refund: ['Processing the refund', 'Money on its way back'],
  rush: ['Festive rush!', 'Orders pouring in'], syncing: ['Syncing every store', 'Getting stores in step'], report: ['Report ready', 'Fresh numbers'],
  'new-order': ['New order!', 'One more in the bag'], rejected: ['Sent back', 'Not approved'], disconnected: ['Connection lost', 'Reconnecting'],
  alert: ['Heads up'], sorry: ['That did not work'], coffee: ['Chai break', 'Back in a minute'], sleeping: ['Store closed', 'Back soon'],
};
const verb = (state, i = 0) => { const v = VERBS[state] || [STATES[state] ? STATES[state].label : '']; return v[((i % v.length) + v.length) % v.length]; };

/* what the bot is doing -> state; products call this instead of choosing faces by hand */
const forEvent = (type, d) => { d = d || {}; return ({
  hello: 'waving',                     // chat opened
  typing: 'listening',                 // the person is typing
  sent: 'thinking',                    // message sent, model working out the answer
  plan: 'planning',                    // a multi-step task is being laid out
  tool_call: { read: 'searching', search: 'searching', report: 'focused', write: 'working', send: 'working', file: 'reading',
    transfer: 'carrying', ship: 'delivering', plan: 'planning', scan: 'scanning', count: 'counting', sync: 'syncing', price: 'price-change' }[d.kind] || 'working',
  scan: 'scanning', count: 'counting', low_stock: 'low-stock', price_change: 'price-change', payment: 'paid', refund: 'refund',
  rush: 'rush', sync: 'syncing', report_ready: 'report', new_order: 'new-order', rejected: 'rejected', disconnected: 'disconnected',
  streaming: 'speaking',               // answer arriving
  needs_approval: 'waiting',
  clarify: 'confused',
  unsure: 'skeptical',
  unexpected: 'surprised',
  done: 'happy',
  approved: 'wink',
  win: 'excited',
  warning: 'alert',
  error: 'sorry',
  denied: 'sorry',
  quiet: 'coffee',                     // idle for a few minutes
  offline: 'sleeping',
  idle: 'idle',
}[type] || 'idle'); };

const reduce = typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)');
const still = () => !!(reduce && reduce.matches);
let asked = false;        // the tilt question (iPhones) is put once per page
const live = new Set();   // connected faces, re-kicked when the reduced-motion setting changes
reduce?.addEventListener?.('change', () => live.forEach(el => { el._cur = null; el._kick(); }));
const NS = 'http://www.w3.org/2000/svg';
const mk = (tag, attrs, parent) => { const e = document.createElementNS(NS, tag); for (const k in attrs) e.setAttribute(k, attrs[k]); if (parent) parent.appendChild(e); return e; };
const ease = (cur, tgt, k) => { for (const key in tgt) cur[key] += (tgt[key] - cur[key]) * k; };
const r = (n) => Math.round(n * 100) / 100;
const STAR = 'M0 -3.2Q0 0 3.2 0Q0 0 0 3.2Q0 0 -3.2 0Q0 0 0 -3.2Z';
/* ---- body shapes (all in the 48 box; eyes sit at the same place in each) ---- */
const hexPath = () => { const pts = [0, 1, 2, 3, 4, 5].map(k => { const a = (k * 60 - 90) * PI / 180; return [24 + 25.5 * cos(a), 24.5 + 25.5 * sin(a)]; });
  const rr = 0.24; let d = '';
  pts.forEach((p, i) => { const a = pts[(i + 5) % 6], b = pts[(i + 1) % 6];
    const p1 = [p[0] + (a[0] - p[0]) * rr, p[1] + (a[1] - p[1]) * rr], p2 = [p[0] + (b[0] - p[0]) * rr, p[1] + (b[1] - p[1]) * rr];
    d += `${i ? 'L' : 'M'}${r(p1[0])} ${r(p1[1])}Q${r(p[0])} ${r(p[1])} ${r(p2[0])} ${r(p2[1])}`; });
  return d + 'Z'; };
const SHAPES = {
  square: 'M13 0H35A13 13 0 0 1 48 13V35A13 13 0 0 1 35 48H13A13 13 0 0 1 0 35V13A13 13 0 0 1 13 0Z',
  circle: 'M0.5 24A23.5 23.5 0 1 1 47.5 24A23.5 23.5 0 1 1 0.5 24Z',
  hex: hexPath(),
  bubble: 'M13 0H35A13 13 0 0 1 48 13V30A13 13 0 0 1 35 43H14L4.6 50.5L6.5 41.26A13 13 0 0 1 0 30V13A13 13 0 0 1 13 0Z',
  dot: null,   // drawn every frame: a soft blob that breathes and ripples with what the agent is doing
};
/* how lively the dot is in each state (0 calm .. 1 busy) */
const ENERGY = { idle: 0.25, listening: 0.55, speaking: 1, thinking: 0.45, planning: 0.4, searching: 0.6, working: 0.6, excited: 1, rush: 1, paid: 0.8,
  'new-order': 0.8, alert: 0.85, surprised: 0.7, sleeping: 0.08, disconnected: 0.04, coffee: 0.15, waiting: 0.3, focused: 0.3, reading: 0.3, syncing: 0.6 };
const blobPath = (p1, p2, p0, e) => {
  /* 10 points round a circle, each pushed in and out by two slow waves; joined with a smooth closed curve */
  const n = 10, pts = [];
  for (let i = 0; i < n; i++) {
    const a = i / n * 2 * PI, w = sin(p1 + i * 1.7) * 0.6 + sin(p2 - i * 2.9) * 0.4;
    const rad = 22.6 * (1 + 0.012 * sin(p0 * 1.4)) + w * (0.4 + e * 1.25);
    pts.push([24 + rad * cos(a), 24 + rad * sin(a)]);
  }
  let d = `M${r(pts[0][0])} ${r(pts[0][1])}`;
  for (let i = 0; i < n; i++) {
    const a0 = pts[(i + n - 1) % n], a1 = pts[i], a2 = pts[(i + 1) % n], a3 = pts[(i + 2) % n];
    d += `C${r(a1[0] + (a2[0] - a0[0]) / 6)} ${r(a1[1] + (a2[1] - a0[1]) / 6)} ${r(a2[0] - (a3[0] - a1[0]) / 6)} ${r(a2[1] - (a3[1] - a1[1]) / 6)} ${r(a2[0])} ${r(a2[1])}`;
  }
  return d + 'Z';
};
/* colour presets: [body, eyes]; --cm-agent-bg / --cm-agent-eye still win */
const COLORS = { lime: ['#000', '#dcfc5b'], blue: ['#446beb', '#fff'], green: ['#12730f', '#dcfc5b'], amber: ['#f5a524', '#131313'],
  violet: ['#6e56cf', '#fff'], ink: ['#131313', '#fff'], white: ['#fff', '#131313'] };
const RUPEE = 'M-1.6 -2.1h3.2M-1.6 -0.7h3.2M-0.7 -2.1c2 0 2 2.8 0 2.8h-0.9l2.6 2.4';
const MINI_EYES = (x, y, w = 1.6, h = 3) => `M${x - 2.2} ${y - h / 2}h${w}v${h}h-${w}zM${x + 0.6} ${y - h / 2}h${w}v${h}h-${w}z`;

/* ---- props: built once per face, faded in and out, animated each frame. out: drawn outside the tile ---- */
const PROPS = {
  glasses: { build(g) {
    const s = { fill: 'none', class: 'ln', 'stroke-width': 1.5 };
    mk('rect', { ...s, x: CX[0] - 6.6, y: CY - 7.2, width: 13.2, height: 14.4, rx: 4.2 }, g);
    mk('rect', { ...s, x: CX[1] - 6.6, y: CY - 7.2, width: 13.2, height: 14.4, rx: 4.2 }, g);
    mk('path', { ...s, d: `M${CX[0] + 6.6} ${CY - 2.4}q${(CX[1] - CX[0] - 13.2) / 2} -2 ${CX[1] - CX[0] - 13.2} 0M${CX[0] - 6.6} ${CY - 3}h-3.6M${CX[1] + 6.6} ${CY - 3}h3.6` }, g);
    const glint = mk('path', { ...s, d: `M${CX[1] + 1.5} ${CY - 5}l2.6 -0.2`, 'stroke-width': 1.1, opacity: 0.8 }, g);
    return (t) => glint.setAttribute('opacity', r(0.25 + 0.6 * Math.pow(max(0, sin(t * 1.3)), 6)));
  } },
  laptop: { build(g) {
    /* the back of the lid, facing us, with a tiny agent mark; keys clack above the edge */
    mk('rect', { class: 'fl', x: 9, y: 30, width: 30, height: 19, rx: 2.6 }, g);
    mk('path', { class: 'bgf', d: MINI_EYES(24, 39.5) }, g);
    const clack = [0, 1, 2, 3].map(() => mk('path', { class: 'ln', fill: 'none', 'stroke-width': 1 }, g));
    return (t) => clack.forEach((el, i) => {
      const p = (t * 2.2 + i * 0.37) % 1, x = 13 + ((i * 7 + Math.floor(t * 2.2 + i * 0.37) * 5) % 22);
      el.setAttribute('d', `M${x} ${r(28.6 - p * 3)}v-1.4`); el.setAttribute('opacity', r(sin(p * PI) * 0.9));
    });
  } },
  clipboard: { out: true, build(g) {
    mk('rect', { class: 'bgf', x: 12.5, y: 31, width: 23, height: 21, rx: 2 }, g);
    mk('rect', { class: 'ln', fill: 'none', 'stroke-width': 1.4, x: 12.5, y: 31, width: 23, height: 21, rx: 2 }, g);
    mk('rect', { class: 'fl', x: 19.5, y: 29.4, width: 9, height: 3.4, rx: 1.2 }, g);
    const ticks = [36, 41, 46].map(y => {
      mk('rect', { class: 'ln', fill: 'none', 'stroke-width': 1, x: 15.5, y: y - 1.7, width: 3.4, height: 3.4, rx: 0.8 }, g);
      mk('path', { class: 'ln', fill: 'none', 'stroke-width': 1.2, d: `M21.5 ${y}h10` , opacity: 0.6 }, g);
      return mk('path', { class: 'ln', fill: 'none', 'stroke-width': 1.3, d: `M16 ${y}l1.3 1.3 2.6 -3` }, g);
    });
    return (t) => { const n = (t * 0.6) % 4; ticks.forEach((el, i) => el.setAttribute('opacity', n > i + 1 ? 1 : 0)); };
  } },
  parcel: { out: true, build(g) {
    mk('rect', { class: 'fl', x: 11, y: 36.5, width: 26, height: 15.5, rx: 1.6 }, g);
    mk('path', { class: 'bgf', d: 'M22.6 36.5h2.8v15.5h-2.8z', opacity: 0.55 }, g);
    mk('path', { class: 'bgf', d: MINI_EYES(17.5, 45.5, 1.3, 2.6) }, g);
    return () => {};
  } },
  mug: { build(g) {
    const m = mk('g', {}, g);
    mk('rect', { class: 'fl', x: 4.6, y: 34.5, width: 10.4, height: 8.6, rx: 1.8 }, m);
    mk('path', { class: 'ln', fill: 'none', 'stroke-width': 1.5, d: 'M15 36.4h1a2.2 2.2 0 0 1 0 4.4h-1' }, m);
    mk('rect', { class: 'bgf', x: 6.2, y: 36.2, width: 7.2, height: 1.1, rx: 0.5, opacity: 0.35 }, m);
    const steam = [6.8, 9.8, 12.8].map(() => mk('path', { class: 'ln', fill: 'none', 'stroke-width': 1.15 }, m));
    return (t) => {
      const sip = sipOf(t);
      m.setAttribute('transform', `translate(${r(sip * 7)} ${r(-sip * 6)})`);   // lifted straight up to the face, never tipped
      steam.forEach((el, i) => {
        const x = [6.8, 9.8, 12.8][i], f = (t * 0.7 + i / 3) % 1, rise = f * 3.5, s = sin(t * 3.2 + i * 1.9) * 1.6;
        el.setAttribute('d', `M${x} ${r(32.5 - rise)}c${r(s)} -2 ${r(-s)} -3.4 0 ${r(-5.4)}`);
        el.setAttribute('opacity', r(sin(f * PI) * 0.9));
      });
    };
  } },
  thought: { build(g) {
    const c = [[34.6, 12, 1.1], [37.8, 8.8, 1.5], [41.6, 5.6, 2.1]].map(([cx, cy, rr]) => mk('circle', { class: 'fl', cx, cy, r: rr }, g));
    return (t) => c.forEach((el, i) => el.setAttribute('opacity', r(clamp(sin(t * 2.6 - i * 0.9) * 0.9 + 0.35))));
  } },
  zzz: { build(g) {
    const z = [0, 1, 2].map(() => mk('path', { class: 'ln', fill: 'none', 'stroke-width': 1.3, d: 'M-2 -2h4l-4 4h4' }, g));
    return (t) => z.forEach((el, i) => {
      const p = (t * 0.42 + i / 3) % 1;
      el.setAttribute('transform', `translate(${r(33 + p * 7)} ${r(18 - p * 12.5)}) scale(${r(0.6 + p * 0.65)}) rotate(${r(-10 + p * 18)})`);
      el.setAttribute('opacity', r(sin(p * PI)));
    });
  } },
  magnifier: { build(g, self) {
    const m = mk('g', {}, g);
    mk('circle', { class: 'ln', fill: 'none', 'stroke-width': 1.7, cx: 0, cy: 0, r: 6.4 }, m);
    mk('path', { class: 'ln', fill: 'none', 'stroke-width': 2.6, 'stroke-linecap': 'butt', d: 'M5.9 5.9L9.6 9.6' }, m);   // handle starts outside the ring
    return () => { const E = self._cur.R; m.setAttribute('transform', `translate(${r(CX[1] + E.dx)} ${r(CY + E.dy)})`); };
  } },
  question: { build(g) {
    const q = mk('g', {}, g);
    mk('path', { class: 'ln', fill: 'none', 'stroke-width': 1.7, d: 'M-2.3 -2.4a2.5 2.5 0 1 1 3.4 2.3c-1 .5-1.1 1.1-1.1 2.3' }, q);
    mk('circle', { class: 'fl', cx: 0, cy: 5, r: 1.05 }, q);
    return (t) => q.setAttribute('transform', `translate(41.5 9.5) rotate(${r(sin(t * 2) * 12)})`);
  } },
  exclaim: { build(g) {
    const q = mk('g', {}, g);
    mk('path', { class: 'ln', fill: 'none', 'stroke-width': 2.2, d: 'M0 -4.2v5' }, q);
    mk('circle', { class: 'fl', cx: 0, cy: 4.4, r: 1.2 }, q);
    return (t) => q.setAttribute('transform', `translate(41.5 9.5) scale(${r(1 + 0.18 * Math.pow(max(0, sin(t * 4)), 6))}) rotate(${r(sin(t * 18) * 3 * max(0, sin(t * 4)))})`);
  } },
  sweat: { build(g) {
    const d = mk('path', { class: 'fl', d: 'M0 -3C1.9 -.4 2.5 1.3 0 3C-2.5 1.3 -1.9 -.4 0 -3Z' }, g);
    return (t) => { const p = (t * 0.45) % 1; d.setAttribute('transform', `translate(40 ${r(9 + p * 7)}) scale(${r(0.7 + p * 0.3)})`); d.setAttribute('opacity', r(sin(p * PI) * 0.95)); };
  } },
  sparkles: { build(g) {
    const at = [[6, 8, 0], [42, 7, 1.7], [7.5, 40, 3.1]];
    const s = at.map(([x, y]) => mk('path', { class: 'fl', d: STAR, transform: `translate(${x} ${y})` }, g));
    return (t) => s.forEach((el, i) => { const [x, y, ph] = at[i]; const k = max(0.05, sin(t * 4 + ph)); el.setAttribute('transform', `translate(${x} ${y}) scale(${r(k * 1.1)}) rotate(${r(t * 60 + ph * 30)})`); });
  } },
  mouth: { build(g) {
    /* talking: a mouth that opens and closes in syllables */
    const m = mk('rect', { class: 'fl', x: 20.5, width: 7, rx: 1.6 }, g);
    return (t) => { const o = 0.9 + 3.4 * abs(sin(t * 8.5) * sin(t * 3.1 + 0.6)); m.setAttribute('y', r(37.5 - o / 2)); m.setAttribute('height', r(o)); m.setAttribute('width', r(7.4 - o * 0.35)); m.setAttribute('x', r(24 - (7.4 - o * 0.35) / 2)); };
  } },
  scanner: { out: true, build(g) {
    /* barcode gun in the right hand, faint beam towards the face */
    const m = mk('g', { transform: 'translate(52 31)' }, g);
    const beam = mk('path', { class: 'fl', d: 'M-11 -4.6L-24 -11V5L-11 -1Z', opacity: 0.3 }, m);
    mk('path', { class: 'fl', d: 'M-1.4 -1L2.6 -1L3.6 7.5Q3.6 8.6 2.5 8.6H0.6Q-0.5 8.6 -0.6 7.5Z' }, m);
    mk('rect', { class: 'fl', x: -11.5, y: -6.4, width: 15, height: 6.6, rx: 2 }, m);
    mk('rect', { class: 'bgf', x: -10.8, y: -5.2, width: 1.6, height: 4.2, rx: 0.5 }, m);
    mk('path', { class: 'bgs', fill: 'none', 'stroke-width': 0.6, d: 'M-6.5 -4.6v3M-5.2 -4.6v3M-3.6 -4.6v3M-2.6 -4.6v3M-1.2 -4.6v3' }, m);
    return (t) => beam.setAttribute('opacity', r(0.15 + 0.3 * abs(sin(t * 6))));
  } },
  scanline: { build(g) {
    const l = mk('path', { class: 'ln', fill: 'none', 'stroke-width': 1.2, d: 'M5 0H43' }, g);
    return (t) => { l.setAttribute('transform', `translate(0 ${r(23 + sin(t * 3) * 14)})`); l.setAttribute('opacity', r(0.55 + 0.35 * abs(cos(t * 3)))); };
  } },
  tally: { out: true, build(g) {
    mk('rect', { class: 'bgf', x: 12.5, y: 31, width: 23, height: 21, rx: 2 }, g);
    mk('rect', { class: 'ln', fill: 'none', 'stroke-width': 1.4, x: 12.5, y: 31, width: 23, height: 21, rx: 2 }, g);
    mk('rect', { class: 'fl', x: 19.5, y: 29.4, width: 9, height: 3.4, rx: 1.2 }, g);
    const marks = [];
    [15.8, 25.4].forEach(x0 => { for (let i = 0; i < 4; i++) marks.push(mk('path', { class: 'ln', fill: 'none', 'stroke-width': 1.2, d: `M${x0 + i * 2.2} 37v10` }, g));
      marks.push(mk('path', { class: 'ln', fill: 'none', 'stroke-width': 1.2, d: `M${x0 - 1.2} 45.5L${x0 + 7.8} 38.5` }, g)); });
    return (t) => { const n = Math.floor(t * 2.6) % 12; marks.forEach((el, i) => el.setAttribute('opacity', i < n ? 1 : 0)); };
  } },
  emptybox: { out: true, build(g) {
    /* an open box with one item left, and a down arrow */
    mk('rect', { class: 'bgf', x: 12, y: 37, width: 24, height: 14, rx: 1 }, g);
    mk('path', { class: 'ln', fill: 'none', 'stroke-width': 1.6, d: 'M12 37V51H36V37M12 37l-3.4 -3.4M36 37l3.4 -3.4' }, g);
    mk('circle', { class: 'fl', cx: 24, cy: 47.5, r: 1.5 }, g);
    const a = mk('path', { class: 'ln', fill: 'none', 'stroke-width': 1.8, d: 'M0 -4v7.4M-3 0.4l3 3.2 3 -3.2' }, g);
    return (t) => a.setAttribute('transform', `translate(41.5 ${r(8 + abs(sin(t * 2.4)) * 2)})`);
  } },
  tag: { out: true, build(g) {
    /* price tag on a string; it flips from the old price (struck through) to the new one */
    const str = mk('path', { class: 'ln', fill: 'none', 'stroke-width': 0.8 }, g);
    const tg = mk('g', {}, g);
    mk('path', { class: 'fl', d: 'M-4.6 2.6L0 -0.8 4.6 2.6V13.4Q4.6 14.4 3.6 14.4H-3.6Q-4.6 14.4 -4.6 13.4Z' }, tg);
    mk('circle', { class: 'bgf', cx: 0, cy: 2.6, r: 0.9 }, tg);
    const front = mk('g', {}, tg), back = mk('g', {}, tg);
    mk('path', { class: 'bgs', fill: 'none', 'stroke-width': 1, 'stroke-linecap': 'round', d: 'M-2.6 6.6h5.2M-2.6 9.4h3.6M-3 10.6L3 5.6' }, front);
    mk('path', { class: 'bgs', fill: 'none', 'stroke-width': 1.6, 'stroke-linecap': 'round', d: 'M-2.4 8h4.8M-2.4 11h2.8' }, back);
    return (t) => {
      const sway = sin(t * 1.6) * 1.2, f = cos(t * 1.2);
      str.setAttribute('d', `M53 20.5L${r(53 + sway)} 25.4`);
      tg.setAttribute('transform', `translate(${r(53 + sway)} 25.4) rotate(${r(sway * 4)}) scale(${r(1.45 * max(0.08, abs(f)))} 1.45)`);
      front.setAttribute('opacity', f > 0 ? 1 : 0); back.setAttribute('opacity', f > 0 ? 0 : 1);
    };
  } },
  coin: { out: true, build(g) {
    const c = mk('g', {}, g);
    mk('circle', { class: 'fl', cx: 0, cy: 0, r: 4.4 }, c);
    mk('path', { class: 'bgs', fill: 'none', 'stroke-width': 1, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', d: RUPEE, transform: 'scale(1.25)' }, c);
    const sp = mk('path', { class: 'fl', d: STAR }, g);
    return (t) => { const k = coinOf(t);
      c.setAttribute('transform', `translate(50 ${r(k.y)}) rotate(${r(k.landed ? 0 : k.c * 900)})`);
      c.setAttribute('opacity', r(k.c > 0.9 ? (1 - k.c) * 10 : 1));
      const s = k.landed ? max(0, sin((k.c - 0.4) / 0.3 * PI)) : 0;
      sp.setAttribute('transform', `translate(55.5 32) scale(${r(s * 0.8)})`); };
  } },
  refund: { out: true, build(g) {
    /* parcel back in one hand, money arcing back out on a dotted path */
    mk('rect', { class: 'fl', x: -8, y: 36.5, width: 10, height: 8.5, rx: 1.2 }, g);
    mk('path', { class: 'bgf', d: 'M-3.7 36.5h1.4v8.5h-1.4z', opacity: 0.55 }, g);
    const P = [[49, 34], [58, 20], [64, 31]];
    mk('path', { class: 'ln', fill: 'none', 'stroke-width': 1, 'stroke-dasharray': '0.4 2', d: `M${P[0]}Q${P[1]} ${P[2]}`, opacity: 0.7 }, g);
    const c = mk('g', {}, g);
    mk('circle', { class: 'fl', cx: 0, cy: 0, r: 3 }, c);
    mk('path', { class: 'bgs', fill: 'none', 'stroke-width': 0.8, 'stroke-linecap': 'round', 'stroke-linejoin': 'round', d: RUPEE, transform: 'scale(0.9)' }, c);
    return (t) => { const p = (t * 0.7) % 1, q = 1 - p;
      const x = q * q * P[0][0] + 2 * q * p * P[1][0] + p * p * P[2][0], y = q * q * P[0][1] + 2 * q * p * P[1][1] + p * p * P[2][1];
      c.setAttribute('transform', `translate(${r(x)} ${r(y)})`); c.setAttribute('opacity', r(min(1, sin(p * PI) * 2))); };
  } },
  juggle: { out: true, build(g) {
    const b = [0, 1, 2].map(() => { const e = mk('g', {}, g); mk('rect', { class: 'fl', x: -3.2, y: -2.6, width: 6.4, height: 5.2, rx: 0.8 }, e); mk('path', { class: 'bgf', d: 'M-0.5 -2.6h1v5.2h-1z', opacity: 0.55 }, e); return e; });
    return (t) => b.forEach((e, i) => { const a = t * 3.2 + i * 2.094; e.setAttribute('transform', `translate(${r(24 + cos(a) * 26)} ${r(19 - abs(sin(a)) * 28)}) rotate(${r((a * 57) % 360)})`); });
  } },
  bunting: { build(g) {
    mk('path', { class: 'ln', fill: 'none', 'stroke-width': 0.8, d: 'M3 4Q24 12 45 4' }, g);
    const f = [8, 16, 24, 32, 40].map(x => { const y = 4 + (1 - ((x - 24) / 21) ** 2) * 4; return [mk('path', { class: 'fl', d: 'M-2 0H2L0 3.6Z' }, g), x, y]; });
    return (t) => f.forEach(([el, x, y], i) => el.setAttribute('transform', `translate(${x} ${r(y)}) rotate(${r(sin(t * 5 + i) * 10)})`));
  } },
  synceyes: { build(g) {
    /* each eye becomes a turning sync arrow */
    const rr = 4.8, a0 = -PI / 3, a1 = a0 + PI * 1.5, ex = rr * cos(a1), ey = rr * sin(a1), tx = -sin(a1), ty = cos(a1);
    const head = `M${r(ex + tx * 2.4)} ${r(ey + ty * 2.4)}L${r(ex - ty * 2.2)} ${r(ey + tx * 2.2)}L${r(ex + ty * 2.2)} ${r(ey - tx * 2.2)}Z`;
    const e = CX.map(() => { const w = mk('g', {}, g);
      mk('path', { class: 'ln', fill: 'none', 'stroke-width': 2.2, d: `M${r(rr * cos(a0))} ${r(rr * sin(a0))}A${rr} ${rr} 0 1 1 ${r(ex)} ${r(ey)}` }, w);
      mk('path', { class: 'fl', d: head }, w); return w; });
    return (t) => e.forEach((w, i) => w.setAttribute('transform', `translate(${CX[i]} ${CY}) rotate(${r((t * 220 + i * 40) % 360)})`));
  } },
  stores: { out: true, build(g) {
    const at = [[-7, 13], [24, -8], [55, 13]];
    const s = at.map(([x, y]) => { const e = mk('g', { transform: `translate(${x} ${y})` }, g);
      mk('path', { class: 'ln', fill: 'none', 'stroke-width': 1.3, d: 'M-4.2 0.4L0 -3.4 4.2 0.4M-3 0V4.6H3V0' }, e);
      mk('rect', { class: 'fl', x: -1, y: 1.6, width: 2, height: 3 }, e); return e; });
    return (t) => { const on = Math.floor(t * 2.4) % 3; s.forEach((e, i) => e.setAttribute('opacity', i === on ? 1 : 0.3)); };
  } },
  report: { out: true, build(g) {
    const m = mk('g', { transform: 'translate(45.5 17) rotate(-6)' }, g);
    mk('rect', { class: 'bgf', x: -8, y: -10, width: 16, height: 20, rx: 1.6 }, m);
    mk('rect', { class: 'ln', fill: 'none', 'stroke-width': 1.3, x: -8, y: -10, width: 16, height: 20, rx: 1.6 }, m);
    mk('path', { class: 'ln', fill: 'none', 'stroke-width': 1, d: 'M-5 -6.5h6', opacity: 0.6 }, m);
    const bars = [0, 1, 2].map(i => mk('rect', { class: 'fl', x: -5.2 + i * 3.8, width: 2.6, rx: 0.5 }, m));
    const sp = mk('path', { class: 'fl', d: STAR }, g);
    return (t) => { const c = (t * 0.45) % 1;
      bars.forEach((b, i) => { const h = (4 + i * 3.6) * clamp(c * 4 - i * 0.5); b.setAttribute('y', r(7 - h)); b.setAttribute('height', r(h)); });
      sp.setAttribute('transform', `translate(55 4) scale(${r(max(0, sin(t * 3)) * 0.7)}) rotate(${r(t * 50)})`); };
  } },
  bag: { out: true, build(g) {
    const m = mk('g', {}, g);
    mk('path', { class: 'ln', fill: 'none', 'stroke-width': 1.3, d: 'M-3 -5v-2.2a3 3 0 0 1 6 0v2.2' }, m);
    mk('path', { class: 'fl', d: 'M-7 -5H7L8 7.5Q8 8.5 7 8.5H-7Q-8 8.5 -8 7.5Z' }, m);
    mk('path', { class: 'bgf', d: MINI_EYES(0, 2, 1.3, 2.6) }, m);
    return (t) => { const d = dropOf(t); m.setAttribute('transform', `translate(24 ${r(d.y)})`); m.setAttribute('opacity', r(d.c > 0.92 ? (1 - d.c) * 12.5 : 1)); };
  } },
  xboard: { out: true, build(g) {
    mk('rect', { class: 'bgf', x: 12.5, y: 31, width: 23, height: 21, rx: 2 }, g);
    mk('rect', { class: 'ln', fill: 'none', 'stroke-width': 1.4, x: 12.5, y: 31, width: 23, height: 21, rx: 2 }, g);
    mk('rect', { class: 'fl', x: 19.5, y: 29.4, width: 9, height: 3.4, rx: 1.2 }, g);
    [37, 41, 45].forEach(y => mk('path', { class: 'ln', fill: 'none', 'stroke-width': 1, d: `M16 ${y}h16`, opacity: 0.4 }, g));
    const x = mk('path', { class: 'ln', fill: 'none', 'stroke-width': 2.6, d: 'M-5 -5L5 5M5 -5L-5 5' }, g);
    return (t) => { const p = t % 2.6, k = p < 0.3 ? 1.6 - p / 0.3 * 0.6 : 1; x.setAttribute('transform', `translate(24 41.5) scale(${r(k)})`); };
  } },
  nowifi: { build(g) {
    const m = mk('g', { transform: 'translate(24 13)' }, g);
    [2.6, 4.9, 7.2].forEach(rr => mk('path', { class: 'ln', fill: 'none', 'stroke-width': 1.3, d: `M${r(-rr * 0.71)} ${r(-rr * 0.71)}A${rr} ${rr} 0 0 1 ${r(rr * 0.71)} ${r(-rr * 0.71)}` }, m));
    mk('circle', { class: 'fl', cx: 0, cy: 0, r: 1 }, m);
    mk('path', { class: 'ln', fill: 'none', 'stroke-width': 1.5, d: 'M-6 -8L5.5 2.5' }, m);
    return (t) => m.setAttribute('opacity', r(0.45 + 0.4 * Math.pow(max(0, sin(t * 2)), 4)));
  } },
  cord: { out: true, build(g) {
    /* the unplugged cord dangling off the side */
    const c = mk('path', { class: 'ln', fill: 'none', 'stroke-width': 1.4 }, g);
    const plug = mk('g', {}, g);
    mk('rect', { class: 'fl', x: -2, y: 0, width: 4, height: 4.6, rx: 0.8 }, plug);
    mk('path', { class: 'ln', fill: 'none', 'stroke-width': 0.9, d: 'M-1 4.6v2M1 4.6v2' }, plug);
    return (t) => { const sw = sin(t * 1.5) * 1.8, x = 54 + sw;
      c.setAttribute('d', `M46.5 36C53 37 ${r(x - 3)} 45 ${r(x)} 49.5`);
      plug.setAttribute('transform', `translate(${r(x)} 49.5) rotate(${r(-sw * 6)})`); };
  } },
  tick: { out: true, build(g) {
    const c = mk('g', {}, g);
    mk('circle', { class: 'fl', cx: 0, cy: 0, r: 5.4 }, c);
    mk('path', { class: 'ln bgs', fill: 'none', 'stroke-width': 1.8, d: 'M-2.4 0.2l1.7 1.8 3.2 -3.6' }, c);
    return (t) => c.setAttribute('transform', `translate(44 5) scale(${r(1 + 0.08 * max(0, sin(t * 3)))})`);
  } },
  pass: { out: true, build(g) {
    const m = mk('g', {}, g);
    mk('rect', { class: 'fl', x: -7, y: -5, width: 14, height: 10, rx: 1.4 }, m);
    mk('path', { class: 'bgf', d: 'M-1 -5h2v10h-2z', opacity: 0.55 }, m);
    return (t) => { const b = passOf(t); m.setAttribute('transform', `translate(${r(b.x)} ${r(b.y)}) rotate(${r(cos(t * 1.5) * -6)})`); };
  } },
  bike: { out: true, build(g) {
    /* delivery bike: rear box with the agent mark, wheels that turn, speed lines; pedals are the legs */
    const wheels = [6, 42].map(cx => { const w = mk('g', {}, g);
      mk('circle', { class: 'ln', fill: 'none', 'stroke-width': 2, cx: 0, cy: 0, r: 5 }, w);
      mk('path', { class: 'ln', fill: 'none', 'stroke-width': 1, d: 'M-5 0h10M0 -5v10' }, w); return [w, cx]; });
    mk('path', { class: 'ln', fill: 'none', 'stroke-width': 2, d: 'M6 55L14 49H34L42 55M34 49L38.5 40.5H43.5M24 55L19 49M24 55L32 49.5' }, g);
    mk('rect', { class: 'fl', x: -6, y: 36.5, width: 13, height: 11, rx: 1.4 }, g);
    mk('path', { class: 'bgf', d: MINI_EYES(0.5, 42, 1.3, 2.6) }, g);
    const lines = [0, 1, 2].map(() => mk('path', { class: 'ln', fill: 'none', 'stroke-width': 1.2 }, g));
    return (t) => {
      wheels.forEach(([w, cx]) => w.setAttribute('transform', `translate(${cx} 55) rotate(${r((t * 540) % 360)})`));
      lines.forEach((el, i) => { const p = (t * 2.4 + i / 3) % 1; el.setAttribute('d', `M${r(-9 - p * 8)} ${38 + i * 6}h${r(-3 - (1 - p) * 3)}`); el.setAttribute('opacity', r(sin(p * PI) * 0.8)); });
    };
  } },
};

/** What the agent element gives the engine: its options, read on every frame. */
export interface AgentHost extends HTMLElement {
  follow: boolean;
  prop: string;
  limbs: string;
  motion: string;
}

/* Draws one agent face into a shadow root and animates it. The element (agent.ts) owns the API; this owns the SVG. */
export class AgentEngine {
  constructor(host, root) {
    this.host = host;
    const svg = mk('svg', { viewBox: '0 0 48 48', 'aria-hidden': 'true', part: 'svg' }, root);
    const defs = mk('defs', {}, svg);
    const clip = mk('clipPath', { id: 'tile' }, defs);
    this._clipP = mk('path', { d: SHAPES.square }, clip);
    /* a thin tile-coloured outline round everything outside the tile, so lime arms read on a white page */
    const f = mk('filter', { id: 'outline', x: '-50%', y: '-50%', width: '200%', height: '200%' }, defs);
    mk('feMorphology', { in: 'SourceAlpha', operator: 'dilate', radius: 0.9, result: 'w' }, f);
    mk('feFlood', { class: 'ofl', result: 'c' }, f);
    mk('feComposite', { in: 'c', in2: 'w', operator: 'in', result: 'o' }, f);
    const fm = mk('feMerge', {}, f); mk('feMergeNode', { in: 'o' }, fm); mk('feMergeNode', { in: 'SourceGraphic' }, fm);
    this._body = mk('g', {}, svg);                                    // tile + everything on it; hops and runs together
    const legsG = mk('g', { class: 'out' }, this._body);
    this._legs = [0, 1].map(() => ({ leg: mk('path', { class: 'limb', 'stroke-width': 3 }, legsG), foot: mk('path', { class: 'limb', 'stroke-width': 3 }, legsG) }));
    this._tileP = mk('path', { class: 'tile', d: SHAPES.square }, this._body);
    /* everything on the face is clipped to the tile, so eyelids (drawn in the tile colour) never show outside it */
    const clipped = mk('g', { 'clip-path': 'url(#tile)' }, this._body);
    this._g = mk('g', {}, clipped);
    this._eyes = [0, 1].map(() => {
      const g = mk('g', {}, this._g);
      const pill = mk('rect', { class: 'pill' }, g);
      const arc = mk('path', { class: 'arc' }, g);
      const top = mk('g', {}, g), bot = mk('g', {}, g);
      return { g, pill, arc, top, bot, lt: mk('rect', { class: 'lid' }, top), lb: mk('rect', { class: 'lid' }, bot) };
    });
    /* props on the face are not clipped: on a circle, hex or dot the tile's corners are gone, and they would be cut */
    this._gp = mk('g', { class: 'out' }, this._body);
    const outer = mk('g', { class: 'out' }, this._body);
    this._props = {};
    for (const name in PROPS) {
      const g = mk('g', { opacity: 0, style: 'display:none' }, PROPS[name].out ? outer : this._gp);
      this._props[name] = { g, op: 0, update: PROPS[name].build(g, this) };
    }
    const armsG = mk('g', { class: 'out' }, this._body);
    this._arms = [0, 1].map(() => {
      const g = mk('g', { opacity: 0 }, armsG);
      const path = mk('path', { class: 'limb', 'stroke-width': 3.2 }, g), hand = mk('circle', { class: 'hand', r: 2.4 }, g);
      /* thumbs-up: a sideways fist with curled fingers and the thumb on top, not a lone raised digit */
      const fist = mk('g', { opacity: 0 }, g);
      mk('rect', { class: 'fl', x: -3.4, y: -2.6, width: 6.8, height: 6, rx: 1.8 }, fist);
      mk('path', { class: 'bgs', fill: 'none', 'stroke-width': 0.7, 'stroke-linecap': 'round', d: 'M-0.6 -0.6h3.2M-0.6 1.4h3.2' }, fist);
      mk('path', { class: 'limb', 'stroke-width': 2.6, d: 'M-2 -2.4v-4.4' }, fist);
      return { g, path, hand, fist };
    });
    this._state = 'idle';
    this._shape = 'square';
    this._cur = null;
    this._blink = { next: 0, start: -1, dur: 140, again: false };
    this._gaze = { x: 0, y: 0, next: 0, i: 0 };
    this._look = { x: 0, y: 0 };
    this._visible = true;
    this._tick = this._tick.bind(this);
  }

  connect() {
    const host = this.host;
    live.add(this);
    this._io = typeof IntersectionObserver === 'function' && new IntersectionObserver(es => { this._visible = es[es.length - 1].isIntersecting; this._kick(); });
    this._io?.observe(host);
    this._onVis = () => this._kick();
    document.addEventListener('visibilitychange', this._onVis);
    this._onMove = (e) => {
      if (!host.follow) return;
      const b = host.getBoundingClientRect();
      const x = (e.clientX - (b.left + b.width / 2)) / 260, y = (e.clientY - (b.top + b.height / 2)) / 260;
      this._look = { x: clamp(x, -1, 1) * 3, y: clamp(y, -1, 1) * 2.2, at: performance.now() };
    };
    addEventListener('pointermove', this._onMove, { passive: true });
    // 1.34: on a phone the eyes follow the way it is tilted (no pointer there). The first reading is "straight ahead".
    // iPhones share tilt only after a tap and a yes: askTilt() below, called from a press on the agent or its button.
    this._onTilt = (e) => {
      if (!host.follow || e.gamma == null || e.beta == null) return;
      if (this._tilt0 == null) this._tilt0 = e.beta;
      this._look = { x: clamp(e.gamma / 22, -1, 1) * 3, y: clamp((e.beta - this._tilt0) / 22, -1, 1) * 2.2, at: performance.now() };
      this._kick();
    };
    addEventListener('deviceorientation', this._onTilt, { passive: true });
    this._onPress = (e) => {
      if (!host.follow || asked) return;
      const D = globalThis.DeviceOrientationEvent;
      if (!D || typeof D.requestPermission !== 'function') return;
      // A press on the agent, or on the button or link it sits in.
      const ctl = host.closest('button, a, cm-button, [role="button"]') || host;
      if (!e.composedPath().includes(ctl)) return;
      asked = true;
      try { D.requestPermission().then((answer) => { if (answer === 'granted') addEventListener('deviceorientation', this._onTilt, { passive: true }); }).catch(() => {}); } catch { /* not allowed here */ }
    };
    document.addEventListener('click', this._onPress, true);
    this._t0 = performance.now() - Math.random() * 4000; this._last = performance.now();
    this._kick();
  }

  disconnect() {
    cancelAnimationFrame(this._raf); this._raf = 0;
    this._io?.disconnect();
    document.removeEventListener('visibilitychange', this._onVis);
    if (this._onMove) removeEventListener('pointermove', this._onMove);
    if (this._onTilt) removeEventListener('deviceorientation', this._onTilt);
    if (this._onPress) document.removeEventListener('click', this._onPress, true);
    live.delete(this);
  }

  /* no looping: the person asked for reduced motion, or the page set motion="off" (e.g. a grid of many static faces) */
  _calm() { return still() || this.host.motion === 'off'; }

  /** Draw again on the next frame, after an option changed. */
  kick() { this._kick(); }

  /** Redraw from scratch on the next frame, e.g. after `motion` changes. */
  reset() { this._cur = null; this._kick(); }

  setShape(v) {
    this._shape = v in SHAPES ? v : 'square';
    const d = SHAPES[this._shape] || blobPath(0, 0, 0, 0.3);
    this._tileP.setAttribute('d', d); this._clipP.setAttribute('d', d);
    this._kick();
  }

  setState(name) {
    this._state = STATES[name] ? name : 'idle';
    this._blink.next = performance.now() + 500 + Math.random() * 900;
    this._gaze.next = 0;
    this._kick();
  }

  _kick() {
    const run = this._visible && !document.hidden && this.host.isConnected;
    if (run && !this._raf) {
      const now = performance.now();
      /* waking up (scrolled into view, tab shown): no overdue blink or glance on the first frames */
      this._blink.start = -1; this._blink.next = max(this._blink.next, now + 500 + Math.random() * 1500);
      this._gaze.next = max(this._gaze.next, now + 300 + Math.random() * 700);
      this._last = now; this._raf = requestAnimationFrame(this._tick);
    }
  }

  /* the eyes wander: centre, left, right, a little up or down, back; quick moves, short holds */
  _gazeAt(now, st) {
    const z = this._gaze;
    if (!st.gaze || this._calm()) { z.x = z.y = 0; return z; }
    if (now >= z.next) {
      const SPOTS = [[0, 0], [-1, 0], [1, 0], [0, 0], [-0.8, -0.45], [0.8, -0.45], [0, 0.4], [1, 0.2], [-1, 0.2]];
      let i; do { i = Math.floor(Math.random() * SPOTS.length); } while (i === z.i);
      z.i = i; z.x = SPOTS[i][0] * 3.2 * st.gaze; z.y = SPOTS[i][1] * 2.4 * st.gaze;
      z.next = now + (st.gazeFast ? 350 + Math.random() * 600 : 700 + Math.random() * 1500);
    }
    return z;
  }

  _target(now) {
    const st = STATES[this._state];
    const L = { ...st.L }, R = { ...st.R }, G = { ...st.G };
    const t = this._calm() ? 0.6 : (now - this._t0) / 1000;
    if (!this._calm() && st.loop) st.loop(t, L, R, G);
    const following = this.host.follow && /^(idle|listening|waiting)$/.test(this._state) && this._look.at && now - this._look.at < 2500;
    const z = following ? this._look : this._gazeAt(now, st);
    for (const E of [L, R]) { E.dx += z.x; E.dy += z.y; }
    G.dx += z.x * 0.3; G.dy += z.y * 0.25;                 // the face turns a little with the eyes
    const want = new Set(st.props);
    String(this.host.prop || '').split(',').map(s => s.trim()).filter(s => PROPS[s]).forEach(p => want.add(p));
    const limbs = this.host.limbs !== 'off';
    const A = limbs && st.arms ? POSES[st.arms](t) : ARM_OFF;
    const LG = limbs && st.legs ? GAITS[st.legs](t) : LEG_OFF;
    return { L, R, G, st, t, want, A: [{ ...A[0] }, { ...A[1] }], LG: { ...LG } };
  }

  _blinkAmt(now, kind) {
    const b = this._blink;
    if (kind === 'none' || this._calm()) return 0;
    if (b.start < 0 && now >= b.next) { b.start = now; b.dur = kind === 'slow' ? 260 : kind === 'twitch' ? 420 : 140; }
    if (b.start >= 0) {
      const p = (now - b.start) / b.dur;
      if (p >= 1) {
        b.start = -1;
        if (kind === 'double' && !b.again) { b.again = true; b.next = now + 120; }
        else { b.again = false; b.next = now + (kind === 'slow' || kind === 'twitch' ? 4000 + Math.random() * 4000 : 2200 + Math.random() * 3800); }
        return 0;
      }
      return sin(PI * p);
    }
    return 0;
  }

  _tick(now) {
    this._raf = 0;
    const dt = Math.min(0.05, (now - this._last) / 1000); this._last = now;
    const { L, R, G, st, t, want, A, LG } = this._target(now);
    const k = this._calm() ? 1 : 1 - Math.exp(-dt * 13);
    if (!this._cur) this._cur = { L: { ...L }, R: { ...R }, G: { ...G }, A: [{ ...A[0] }, { ...A[1] }], LG: { ...LG } };
    ease(this._cur.L, L, k); ease(this._cur.R, R, k); ease(this._cur.G, G, k);
    ease(this._cur.A[0], A[0], k); ease(this._cur.A[1], A[1], k); ease(this._cur.LG, LG, k);
    const bl = this._blinkAmt(now, st.blink);
    if (this._shape === 'dot') {
      this._en = (this._en ?? 0.3) + ((ENERGY[this._state] ?? 0.35) - (this._en ?? 0.3)) * (this._calm() ? 1 : 1 - Math.exp(-dt * 3));
      /* phases accumulate, so a change of speed never jumps; ~30 fps is plenty for the outline */
      if (!this._calm()) { const e = this._en; this._p1 = (this._p1 || 0) + dt * (1.1 + e * 2.6); this._p2 = (this._p2 || 0) + dt * (0.7 + e * 1.9); this._p0 = (this._p0 || 0) + dt; }
      if (this._calm() || now - (this._blobAt || 0) > 30) { this._blobAt = now;
      const d = blobPath(this._p1 || 0, this._p2 || 0, this._p0 || 0, this._calm() ? 0 : this._en);
      this._tileP.setAttribute('d', d); this._clipP.setAttribute('d', d); }
    }
    const g = this._cur.G;
    this._body.setAttribute('transform', `translate(0 ${r(g.by)})`);
    const ft = `translate(24 24) scale(${r(g.s)}) rotate(${r(g.rot)}) translate(${r(-24 + g.dx)} ${r(-24 + g.dy)})`;
    this._g.setAttribute('transform', ft); this._gp.setAttribute('transform', ft);
    [this._cur.L, this._cur.R].forEach((E, i) => {
      const P = this._eyes[i];
      const arc = clamp(E.arc);
      /* open eyes blink; closed eyes (curves, thin lines) squeeze and hop instead, so they move too */
      const shut = E.h < 4;
      const h = shut ? E.h * (1 + bl * 0.9) : max(1.4, E.h * (1 - 0.9 * bl * (1 - arc)));
      const lift = arc * bl * 1.8 + (shut ? bl * 0.8 : 0);
      const w = E.w * (1 + arc * bl * 0.12), rx = Math.min(w, h) / 2;
      P.g.setAttribute('transform', `translate(${r(CX[i] + E.dx)} ${r(CY + E.dy - lift)}) rotate(${r(E.rot)})`);
      P.g.setAttribute('opacity', r(E.op));
      P.pill.setAttribute('x', r(-w / 2)); P.pill.setAttribute('y', r(-h / 2));
      P.pill.setAttribute('width', r(w)); P.pill.setAttribute('height', r(h)); P.pill.setAttribute('rx', r(rx));
      P.pill.setAttribute('transform', `scale(1 ${r(max(0.001, 1 - arc))})`);
      P.pill.setAttribute('opacity', r(1 - arc));
      P.arc.setAttribute('d', `M${r(-w * 0.72)} ${r(w * 0.32)}Q0 ${r(-w * 0.7)} ${r(w * 0.72)} ${r(w * 0.32)}`);
      P.arc.setAttribute('stroke-width', r(E.w * 0.36));
      P.arc.setAttribute('transform', `scale(1 ${r(max(0.001, arc * (1 + bl * 0.25)))})`);
      P.arc.setAttribute('opacity', r(arc));
      const lt = max(0, E.lidT), lb = max(0, E.lidB);
      P.top.setAttribute('transform', `rotate(${r(E.lidTA)})`);
      P.lt.setAttribute('x', r(-w)); P.lt.setAttribute('width', r(w * 2));
      P.lt.setAttribute('y', -30); P.lt.setAttribute('height', r(lt > 0.005 ? max(0, 30 - h / 2 + lt * h) : 0));
      P.lb.setAttribute('x', r(-w)); P.lb.setAttribute('width', r(w * 2));
      P.lb.setAttribute('y', r(h / 2 - lb * h)); P.lb.setAttribute('height', lb > 0.005 ? 30 : 0);
    });
    /* arms: shoulder -> elbow -> hand, fading in from the tile's sides */
    this._cur.A.forEach((a, i) => {
      const P = this._arms[i], [sx, sy] = SH[i];
      if (a.op < 0.01) { P.g.setAttribute('opacity', 0); return; }
      P.g.setAttribute('opacity', r(clamp(a.op)));
      P.path.setAttribute('d', `M${sx} ${sy}Q${r(a.ex)} ${r(a.ey)} ${r(a.hx)} ${r(a.hy)}`);
      P.hand.setAttribute('cx', r(a.hx)); P.hand.setAttribute('cy', r(a.hy));
      const th = clamp(a.th);
      P.hand.setAttribute('opacity', r(1 - th));
      P.fist.setAttribute('opacity', r(th)); P.fist.setAttribute('transform', `translate(${r(a.hx)} ${r(a.hy)})`);
    });
    const lg = this._cur.LG;
    [[lg.lx, lg.ly], [lg.rx, lg.ry]].forEach(([fx, fy], i) => {
      const P = this._legs[i], hx = HIP[i][0], hy = this._shape === 'bubble' ? 42.5 : HIP[i][1];
      P.leg.setAttribute('opacity', r(clamp(lg.op))); P.foot.setAttribute('opacity', r(clamp(lg.op)));
      if (lg.op < 0.01) return;
      P.leg.setAttribute('d', `M${hx} ${hy}L${r(fx)} ${r(fy)}`);
      P.foot.setAttribute('d', `M${r(fx)} ${r(fy)}h${i ? 2.6 : -2.6}`);
    });
    for (const name in this._props) {
      const p = this._props[name], on = want.has(name);
      p.op += ((on ? 1 : 0) - p.op) * (this._calm() ? 1 : 1 - Math.exp(-dt * 10));
      if (p.op < 0.01 && !on) { if (p.shown) { p.g.style.display = 'none'; p.shown = false; } continue; }
      if (!p.shown) { p.g.style.display = ''; p.shown = true; }
      p.g.setAttribute('opacity', r(p.op));
      p.update(t);
    }
    /* reduced motion: one frame settles everything; state and prop changes kick a new one */
    if (!this._calm() && this._visible && !document.hidden && this.host.isConnected) this._raf = requestAnimationFrame(this._tick);
  }
}

export { STATES, VERBS, verb, forEvent, SHAPES, COLORS, PROPS };
