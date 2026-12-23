// node --test test/math.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { forward, inverse, expand, amountsAt, inkAt, random, validRecipe, W, H } from '../marble.js';
import { PATTERNS } from '../patterns.js';

const samples = [
  { k: 'drop', x: 0.5, y: 0.6, r: 0.1, c: 0 },
  { k: 'comb', x: 0.3, y: 0.2, ang: 0.7, z: 0.2, lam: 0.05, gap: 0 },
  { k: 'comb', x: 0.3, y: 0.2, ang: -1.9, z: 0.2, lam: 0.03, gap: 0.2 },
  { k: 'circle', x: 0.5, y: 0.6, r: 0.25, z: 0.4, lam: 0.05 },
  { k: 'swirl', x: 0.5, y: 0.6, a: 5, lam: 0.08 },
  { k: 'wave', ang: 0.4, amp: 0.04, len: 0.3, phase: 1 },
];

test('every tool can be undone exactly', () => {
  const rnd = random(1);
  for (const op of samples)
    for (let i = 0; i < 2000; i++) {
      const x = rnd() * W, y = rnd() * H, t = rnd();
      const back = inverse(op, ...forward(op, x, y, t), t);
      assert.ok(Math.hypot(back[0] - x, back[1] - y) < 1e-9, op.k);
    }
});

test('every tool preserves area (Jacobian determinant 1)', () => {
  const rnd = random(2), e = 1e-6;
  for (const op of samples) {
    let checked = 0;
    for (let i = 0; i < 2000; i++) {
      const x = rnd() * W, y = rnd() * H;
      const det = () => {
        const [a, b] = forward(op, x + e, y), [c, d] = forward(op, x - e, y);
        const [f, g] = forward(op, x, y + e), [h, k] = forward(op, x, y - e);
        return ((a - c) * (g - k) - (f - h) * (b - d)) / (4 * e * e);
      };
      // Skip the creases (under a tine, at a drop's centre) where there is no derivative.
      const v = det();
      if (Math.abs(v - 1) > 1e-3) continue;
      checked++;
    }
    assert.ok(checked > 1990, `${op.k}: only ${checked}/2000 points had determinant 1`);
  }
});

test('unstirring all the way leaves bare water', () => {
  const { ops, gesture } = expand(PATTERNS[2].recipe);
  assert.equal(inkAt(ops, 0.5, 0.5, amountsAt(gesture, 0)), -1);
  assert.deepEqual(amountsAt(gesture, PATTERNS[2].recipe.length), ops.map(() => 1));
});

test('patterns are valid recipes, hostile ones are not', () => {
  for (const p of PATTERNS) assert.ok(validRecipe(p.recipe), p.id);
  for (const bad of [null, [['nope']], [['drop', 1, 2, 3]], [['drop', 1, 2, 3, NaN]],
    [['scatter', 1, 1e9, 0.1, 0, 0, 1]], [['constructor']], [['drop', 0, 0, 0.1, -5]], [['drop', 0, 0, 0.1, 0.5]], [['rings', 0, 0, -1, 0.1, 0]]])
    assert.equal(validRecipe(bad), false, JSON.stringify(bad));
});
