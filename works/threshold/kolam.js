// The mathematics of a looped kolam, with no drawing in it.
//
// Dots sit on a grid. Halfway between two neighbouring dots the line passes, and there
// it does one of three things:
//   CROSS  two strands cross
//   WALL   both strands turn back, so the dots are kept apart
//   OPEN   both strands run past side by side, so the dots share a room
// Coordinates are doubled and centred: neighbouring dots are 2 apart, and every quarter
// turn or reflection of the board is just a swap or a change of sign.

export const CROSS = 0, WALL = 1, OPEN = 2;
export const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]]; // N E S W
const back = (d) => (d + 2) % 4;
const key = (x, y) => `${x},${y}`;

export function makeBoard(shape, n) {
  const dots = [], dotAt = new Map(), edges = [], edgeAt = new Map();
  for (let y = 1 - n; y < n; y += 2) for (let x = 1 - n; x < n; x += 2) {
    if (shape === 'diamond' && Math.abs(x) + Math.abs(y) > n - 1) continue;
    dotAt.set(key(x, y), dots.length);
    dots.push([x, y]);
  }
  for (const [x, y] of dots) for (const [dx, dy] of [DIRS[1], DIRS[2]]) {
    if (!dotAt.has(key(x + 2 * dx, y + 2 * dy))) continue;
    edgeAt.set(key(x + dx, y + dy), edges.length);
    edges.push([x + dx, y + dy]);
  }
  return { shape, n, dots, dotAt, edges, edgeAt };
}

const TURNS = [(x, y) => [x, y], (x, y) => [-y, x], (x, y) => [-x, -y], (x, y) => [y, -x]];
const FLIPS = TURNS.map((t) => (x, y) => t(-x, y));
const GROUPS = { none: TURNS.slice(0, 1), turn: TURNS, mirror: [...TURNS, ...FLIPS] };

/** Every edge that the symmetry carries edge e to, e included. */
export function orbit(board, e, symmetry) {
  return [...new Set(GROUPS[symmetry].map((g) => board.edgeAt.get(key(...g(...board.edges[e])))))];
}

/** Follow the line. Returns closed loops; each is a list of strands
 *  { p, tp, q, tq, e }: from p to q with unit tangents, ending at edge e (-1 at the rim). */
export function trace(board, state) {
  const seen = new Set(), loops = [];
  const edgeOf = (d, side) => {
    const [x, y] = board.dots[d], [dx, dy] = DIRS[side];
    return board.edgeAt.get(key(x + dx, y + dy)) ?? -1;
  };
  // Where a strand of dot d that runs from side a arrives at side b.
  const arrive = (d, a, b, gap = 0.27) => {
    const e = edgeOf(d, b), s = e < 0 ? WALL : state[e];
    const [x, y] = board.dots[d], A = DIRS[a], B = DIRS[b], r = Math.SQRT1_2;
    if (s === CROSS) return { e, s, at: [x + B[0], y + B[1]], t: [(B[0] - A[0]) * r, (B[1] - A[1]) * r] };
    if (s === WALL) return { e, s, at: [x + B[0] * (1 - gap), y + B[1] * (1 - gap)], t: [-A[0], -A[1]] };
    return { e, s, at: [x + B[0] + A[0] * gap, y + B[1] + A[1] * gap], t: [B[0], B[1]] };
  };
  // Strand id ignores direction: corner c joins sides c and c+1.
  const id = (d, a, b) => d * 4 + ((a + 1) % 4 === b ? a : b);
  for (let d0 = 0; d0 < board.dots.length; d0++) for (let c = 0; c < 4; c++) {
    if (seen.has(id(d0, c, (c + 1) % 4))) continue;
    const loop = [];
    let d = d0, a = c, b = (c + 1) % 4;
    while (!seen.has(id(d, a, b))) {
      seen.add(id(d, a, b));
      const end = arrive(d, a, b), start = arrive(d, b, a); // the same strand, run backwards
      loop.push({ p: start.at, tp: start.t.map((v) => -v), q: end.at, tq: end.t, e: end.e });
      if (end.s === WALL) [a, b] = [b, back(a)];
      else {
        const [x, y] = board.dots[d], [dx, dy] = DIRS[b];
        d = board.dotAt.get(key(x + 2 * dx, y + 2 * dy));
        [a, b] = [back(b), end.s === CROSS ? back(a) : a];
      }
    }
    loops.push(loop);
  }
  return loops;
}

export const countLoops = (board, state) => trace(board, state).length;

/** Undo crossings where two different loops meet. Each one joins the two, so this
 *  always ends with a single line. Returns a new state. */
export function join(board, state, random) {
  const next = [...state];
  for (;;) {
    const loops = trace(board, next);
    if (loops.length === 1) return next;
    const owner = new Map(), meets = [];
    loops.forEach((loop, i) => loop.forEach(({ e }) => {
      if (e < 0) return;
      if (owner.has(e) && owner.get(e) !== i) meets.push(e); else owner.set(e, i);
    }));
    const crossings = meets.filter((e) => next[e] === CROSS);
    // With no crossing left between loops, turn a wall into an opening or back.
    if (crossings.length) next[crossings[Math.floor(random() * crossings.length)]] = random() < 0.5 ? WALL : OPEN;
    else next[meets[0]] = CROSS;
  }
}

export function rng(seed) {
  let h = 2166136261;
  for (const c of String(seed)) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = (h + 0x6d2b79f5) | 0;
    let t = Math.imul(h ^ (h >>> 15), 1 | h);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** The kolam of one date: symmetric, and a single unbroken line. */
export function forDate(date) {
  const random = rng(`threshold ${date}`);
  const pick = (list) => list[Math.floor(random() * list.length)];
  const [shape, n] = pick([['square', 5], ['square', 7], ['diamond', 7], ['diamond', 9]]); // odd: see the test on parity
  const board = makeBoard(shape, n);
  const symmetry = 'turn';
  const orbits = [...new Map(board.edges.map((_, e) => orbit(board, e, symmetry)).map((o) => [Math.min(...o), o])).values()];
  const crossing = 0.5 + random() * 0.25;
  let state;
  for (let tries = 0; tries < 3000; tries++) {
    state = board.edges.map(() => CROSS);
    for (const o of orbits) {
      const s = random() < crossing ? CROSS : random() < 0.5 ? WALL : OPEN;
      for (const e of o) state[e] = s;
    }
    if (countLoops(board, state) === 1) return { board, state, symmetry, tries };
  }
  return { board, state: join(board, state, random), symmetry: 'none', tries: 3000 };
}
