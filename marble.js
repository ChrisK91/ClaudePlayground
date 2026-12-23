// The mathematics of the tray. No DOM in here, so it can be tested on its own.
//
// The sheet is 1 wide and 1.25 tall, y pointing down. Every tool is a map of the
// plane that preserves area and can be undone exactly. After Lu, Jaffer & Jin,
// "Mathematical Marbling", IEEE CG&A 32(6), 2012.

export const W = 1;
export const H = 1.25;

export const KIND = { drop: 0, comb: 1, circle: 2, swirl: 3, wave: 4 };

const half = (d, lam) => Math.pow(2, -d / lam); // 1 at the tine, ½ at distance lam

// Signed distance from (x,y) to the nearest tine of a comb. gap = 0 means one tine.
function combDistance(op, x, y) {
  let s = (x - op.x) * -Math.sin(op.ang) + (y - op.y) * Math.cos(op.ang);
  if (op.gap > 0) s -= op.gap * Math.round(s / op.gap);
  return Math.abs(s);
}

function rotate(op, x, y, a) {
  const dx = x - op.x, dy = y - op.y, c = Math.cos(a), s = Math.sin(a);
  return [op.x + c * dx - s * dy, op.y + s * dx + c * dy];
}

// sign = +1 does the gesture, -1 undoes it. t in [0,1] is how far through it we are.
// Drops are handled separately because undoing one can end the journey.
function move(op, x, y, sign, t) {
  switch (op.k) {
    case 'comb': {
      const m = sign * t * op.z * half(combDistance(op, x, y), op.lam);
      return [x + m * Math.cos(op.ang), y + m * Math.sin(op.ang)];
    }
    case 'circle': {
      const rad = Math.hypot(x - op.x, y - op.y);
      if (rad < 1e-9) return [x, y];
      const arc = t * op.z * half(Math.abs(rad - op.r), op.lam);
      return rotate(op, x, y, sign * arc / rad);
    }
    case 'swirl': {
      const rad = Math.hypot(x - op.x, y - op.y);
      return rotate(op, x, y, sign * t * op.a * half(rad, op.lam));
    }
    case 'wave': {
      const c = Math.cos(op.ang), s = Math.sin(op.ang);
      const across = -x * s + y * c;
      const m = sign * t * op.amp * Math.sin(2 * Math.PI * across / op.len + op.phase);
      return [x + m * c, y + m * s];
    }
  }
  return [x, y];
}

export function forward(op, x, y, t = 1) {
  if (op.k === 'drop') {
    const dx = x - op.x, dy = y - op.y, d2 = dx * dx + dy * dy;
    if (d2 === 0) return [x, y];
    const f = Math.sqrt(1 + (t * op.r * op.r) / d2);
    return [op.x + dx * f, op.y + dy * f];
  }
  return move(op, x, y, 1, t);
}

export function inverse(op, x, y, t = 1) {
  if (op.k === 'drop') {
    const dx = x - op.x, dy = y - op.y, d2 = dx * dx + dy * dy;
    const r2 = t * op.r * op.r;
    if (d2 <= r2) return null; // this point is made of this drop's ink
    const f = Math.sqrt(1 - r2 / d2);
    return [op.x + dx * f, op.y + dy * f];
  }
  return move(op, x, y, -1, t);
}

// Which ink is at (x,y)? Returns a colour index, or -1 for bare water.
// amounts[i] is the progress of ops[i].
export function inkAt(ops, x, y, amounts) {
  for (let i = ops.length - 1; i >= 0; i--) {
    const t = amounts ? amounts[i] : 1;
    if (t <= 0) continue;
    const p = inverse(ops[i], x, y, t);
    if (p === null) return ops[i].c;
    [x, y] = p;
  }
  return -1;
}

// ---- gestures: the short recipe a sheet is stored as --------------------------

export function random(seed) { // mulberry32
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let v = Math.imul(a ^ (a >>> 15), 1 | a);
    v = (v + Math.imul(v ^ (v >>> 7), 61 | v)) ^ v;
    return ((v ^ (v >>> 14)) >>> 0) / 4294967296;
  };
}

// A gesture is an array: [name, ...numbers]. It expands to one or more ops.
export const GESTURES = {
  drop: (x, y, r, c) => [{ k: 'drop', x, y, r, c }],
  // n drops of radius r..r*(1+vary), colours cycling through `count` inks from `first`
  scatter: (seed, n, r, vary, first, count) => {
    const rnd = random(seed), ops = [];
    const cols = Math.ceil(Math.sqrt((n * W) / H)), rows = Math.ceil(n / cols);
    const cells = Array.from({ length: cols * rows }, (_, i) => i);
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(rnd() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    for (let i = 0; i < n; i++) { // jittered grid, so ink lands everywhere
      const cx = cells[i] % cols, cy = Math.floor(cells[i] / cols);
      ops.push({
        k: 'drop',
        x: ((cx + 0.1 + 0.8 * rnd()) / cols) * W,
        y: ((cy + 0.1 + 0.8 * rnd()) / rows) * H,
        r: r * (1 + vary * rnd()),
        c: first + (i % count),
      });
    }
    return ops;
  },
  // suminagashi: ink and clear water touched alternately to the same spot
  rings: (x, y, n, r, c) =>
    Array.from({ length: n }, (_, i) => ({ k: 'drop', x, y, r, c: i % 2 ? -1 : c })),
  comb: (x, y, ang, z, lam, gap) => [{ k: 'comb', x, y, ang, z, lam, gap }],
  circle: (x, y, r, z, lam) => [{ k: 'circle', x, y, r, z, lam }],
  swirl: (x, y, a, lam) => [{ k: 'swirl', x, y, a, lam }],
  wave: (ang, amp, len, phase) => [{ k: 'wave', ang, amp, len, phase }],
};

export function expand(recipe) {
  const ops = [], gesture = [];
  recipe.forEach(([name, ...args], i) => {
    for (const op of GESTURES[name](...args)) {
      ops.push(op);
      gesture.push(i);
    }
  });
  return { ops, gesture };
}

// Progress of every op when the history has been wound to `time` (0..recipe.length).
export function amountsAt(gesture, time) {
  const first = new Map(), size = new Map();
  gesture.forEach((g, i) => {
    if (!first.has(g)) first.set(g, i);
    size.set(g, (size.get(g) || 0) + 1);
  });
  return gesture.map((g, i) => {
    const local = Math.min(1, Math.max(0, time - g));
    return Math.min(1, Math.max(0, local * size.get(g) - (i - first.get(g))));
  });
}

// Recipes come from the address bar, so check them before believing them.
export function validRecipe(recipe) {
  if (!Array.isArray(recipe) || recipe.length > 400) return false;
  let ops = 0;
  for (const g of recipe) {
    if (!Array.isArray(g) || !Object.hasOwn(GESTURES, g[0])) return false;
    const args = g.slice(1);
    if (args.length !== GESTURES[g[0]].length || !args.every(Number.isFinite)) return false;
    const n = g[0] === 'scatter' ? g[2] : g[0] === 'rings' ? g[3] : 1;
    if (!(n >= 0 && n <= MAX_OPS && Number.isInteger(n))) return false;
    const inkArg = { drop: 4, scatter: 5, rings: 5 }[g[0]];
    if (inkArg && !(Number.isInteger(g[inkArg]) && g[inkArg] >= -1 && g[inkArg] < 8)) return false;
    if (g[0] === 'scatter' && !(Number.isInteger(g[6]) && g[6] >= 1 && g[6] <= 8)) return false;
    if (g[0] === 'scatter' && g[5] < 0) return false;
    ops += n;
  }
  return ops <= MAX_OPS;
}

export const MAX_OPS = 2000;
