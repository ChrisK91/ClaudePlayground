// node --test works/threshold/test/kolam.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { CROSS, WALL, OPEN, makeBoard, trace, countLoops, join, orbit, rng, forDate } from '../kolam.js';

const random = rng('test');
const randomState = (b) => b.edges.map(() => Math.floor(random() * 3));
const gcd = (a, b) => (b ? gcd(b, a % b) : a);
const boards = [makeBoard('square', 4), makeBoard('square', 5), makeBoard('diamond', 7)];

test('all crossings on an n by n square need n lines', () => {
  for (let n = 1; n < 9; n++) { const b = makeBoard('square', n); assert.equal(countLoops(b, b.edges.map(() => CROSS)), n); }
});
test('all walls put a ring round every dot; all open leaves rings outside and in', () => {
  for (const b of boards) assert.equal(countLoops(b, b.edges.map(() => WALL)), b.dots.length);
  assert.equal(countLoops(makeBoard('square', 2), [OPEN, OPEN, OPEN, OPEN]), 2);
});
test('every strand is drawn once, and loops are closed and smooth', () => {
  for (const b of boards) for (let i = 0; i < 100; i++) {
    const loops = trace(b, randomState(b));
    assert.equal(loops.flat().length, b.dots.length * 4);
    for (const loop of loops) loop.forEach((s, k) => {
      const next = loop[(k + 1) % loop.length];
      for (const c of [0, 1]) {
        assert.ok(Math.abs(s.q[c] - next.p[c]) < 1e-9);
        assert.ok(Math.abs(s.tq[c] - next.tp[c]) < 1e-9);
      }
    });
  }
});
test('one change alters the count by at most one', () => {
  for (const b of boards) for (let i = 0; i < 200; i++) {
    const s = randomState(b), before = countLoops(b, s);
    s[Math.floor(random() * s.length)] = Math.floor(random() * 3);
    assert.ok(Math.abs(countLoops(b, s) - before) <= 1);
  }
});
test('join always ends in a single line', () => {
  for (const b of boards) for (let i = 0; i < 100; i++) assert.equal(countLoops(b, join(b, randomState(b), random)), 1);
});
test('four years of dates: one line each, quarter-turn symmetric, repeatable', () => {
  let most = 0;
  for (let i = 0; i < 1461; i++) {
    const date = new Date(Date.UTC(2026, 0, 1 + i)).toISOString().slice(0, 10);
    const k = forDate(date);
    most = Math.max(most, k.tries);
    assert.equal(k.symmetry, 'turn', date);
    assert.equal(countLoops(k.board, k.state), 1);
    k.board.edges.forEach((_, e) => orbit(k.board, e, 'turn').forEach((f) => assert.equal(k.state[f], k.state[e])));
  }
  assert.deepEqual(forDate('2026-12-29').state, forDate('2026-12-29').state);
  console.log('most tries', most);
});
test('parity: quarter-turn symmetry on an even square always leaves an even number of lines', () => {
  for (const n of [2, 4, 6]) {
    const b = makeBoard('square', n);
    for (let i = 0; i < 1000; i++) {
      const s = randomState(b);
      b.edges.forEach((_, e) => orbit(b, e, 'turn').forEach((f) => { s[f] = s[Math.min(...orbit(b, e, 'turn'))]; }));
      assert.equal(countLoops(b, s) % 2, 0);
    }
  }
});
