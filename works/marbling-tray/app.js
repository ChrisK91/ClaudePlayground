import { W, H, expand, amountsAt, validRecipe, MAX_OPS } from './marble.js';
import { createRenderer } from './render.js';
import { PALETTES, PATTERNS } from './patterns.js';

const $ = (id) => document.getElementById(id);
const canvas = $('sheet');
const renderer = createRenderer(canvas);
const reduceMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

let recipe = [];
let palette = 'winter';
let tool = 'drop';
let ink = 0;
let time = 0; // position in history, 0..recipe.length
let playing = null; // { from, start, ms }
let preview = null; // gesture being dragged
let frame = 0, settle = 0;
let built = { ops: [], gesture: [] };

function rebuild() {
  built = expand(preview ? [...recipe, preview] : recipe);
  draw();
}

function paint(samples) {
  const amounts = amountsAt(built.gesture, preview ? recipe.length + 1 : time);
  renderer.draw(built.ops, amounts, PALETTES[palette], { samples });
}

// Draw quickly now, and properly once things hold still.
function draw() {
  clearTimeout(settle);
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => {
    paint(1);
    if (!playing && !preview) settle = setTimeout(() => paint(3), 140);
  });
  const n = recipe.length;
  $('time').value = n ? Math.round((time / n) * 1000) : 1000;
  $('count').textContent = n ? `${Math.round(time * 10) / 10} of ${n} gestures, ${built.ops.length} moves` : 'Bare water.';
}

function play(from, perStep = 260) {
  playing = null;
  if (reduceMotion || from >= recipe.length) {
    time = recipe.length;
    return draw();
  }
  const run = (playing = { from, start: performance.now(), ms: Math.min(7000, Math.max(500, (recipe.length - from) * perStep)) });
  const step = (now) => {
    if (playing !== run) return;
    const f = Math.min(1, Math.max(0, (now - run.start) / run.ms));
    time = run.from + (recipe.length - run.from) * f;
    if (f >= 1) playing = null;
    draw();
    if (playing === run) requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
}

// Before changing a sheet: let a replay finish, or, if it has been wound back by
// hand, start a new history from where it stands.
function takeHold() {
  if (playing) time = recipe.length;
  playing = null;
  recipe.length = Math.ceil(time - 1e-6);
  time = recipe.length;
}

function add(...gestures) {
  takeHold();
  const next = [...recipe, ...gestures];
  if (!validRecipe(next)) return say(`The tray is full (${MAX_OPS} moves). Clear it or undo.`);
  const from = recipe.length;
  recipe = next;
  time = from;
  rebuild();
  play(from, 450);
  dirty();
}

function load(pattern, animate = true) {
  recipe = structuredClone(pattern.recipe);
  setPalette(pattern.palette);
  $('about').textContent = pattern.note;
  time = 0;
  preview = null;
  rebuild();
  animate ? play(0) : ((time = recipe.length), draw());
  for (const b of $('patterns').children) b.setAttribute('aria-pressed', b.dataset.id === pattern.id);
}

function dirty() {
  for (const b of $('patterns').children) b.setAttribute('aria-pressed', false);
  $('about').textContent = '';
  if (location.hash) history.replaceState(null, '', location.pathname + location.search);
}

const say = (text) => ($('said').textContent = text);
const round = (v) => Math.round(v * 1000) / 1000;
const seed = () => 1 + Math.floor(Math.random() * 1e6);

// ---- inks ---------------------------------------------------------------------

function setPalette(name) {
  palette = name;
  $('palette').value = name;
  const { inks, paper } = PALETTES[name];
  $('inks').replaceChildren(...[...inks, paper].map((colour, i) => {
    const b = document.createElement('button');
    const index = i < inks.length ? i : -1;
    b.style.background = colour;
    b.title = index < 0 ? 'Clear water' : `Ink ${i + 1}`;
    b.setAttribute('aria-label', b.title);
    b.setAttribute('aria-pressed', index === ink);
    b.onclick = () => {
      ink = index;
      for (const other of $('inks').children) other.setAttribute('aria-pressed', other === b);
      choose('drop');
    };
    return b;
  }));
}

for (const [id, p] of Object.entries(PALETTES)) $('palette').add(new Option(p.name, id));
$('palette').onchange = (e) => { setPalette(e.target.value); draw(); dirty(); };

// ---- tools ---------------------------------------------------------------------

const HINTS = {
  drop: 'Click to touch ink to the water. Hold longer for a bigger drop.',
  stylus: 'Drag to pull a single point through the ink.',
  comb: 'Drag to pull a whole row of teeth.',
  swirl: 'Press where the centre should be, then drag sideways.',
};

function choose(name) {
  tool = name;
  for (const b of $('tools').children) b.setAttribute('aria-pressed', b.dataset.tool === name);
  $('hint').textContent = HINTS[name];
  $('gapRow').hidden = name !== 'comb';
}
for (const b of $('tools').children) b.onclick = () => choose(b.dataset.tool);

const where = (e) => {
  const box = canvas.getBoundingClientRect();
  return [((e.clientX - box.left) / box.width) * W, ((e.clientY - box.top) / box.height) * H];
};

function gestureFor(start, end, held) {
  const [x, y] = start.map(round);
  const dx = end[0] - start[0], dy = end[1] - start[1], length = Math.hypot(dx, dy);
  if (tool === 'drop') return ['drop', x, y, round(0.03 + Math.min(0.13, held / 9000)), ink];
  if (tool === 'swirl') return Math.abs(dx) < 0.01 ? null : ['swirl', x, y, round(dx * 12), 0.09];
  if (length < 0.01) return null;
  const gap = tool === 'comb' ? Number($('gap').value) : 0;
  const lam = tool === 'comb' ? round(Math.min(0.045, gap / 5)) : 0.035;
  return ['comb', x, y, round(Math.atan2(dy, dx)), round(length), lam, gap];
}

let drag = null;
canvas.onpointerdown = (e) => {
  if (e.button !== 0) return;
  canvas.setPointerCapture(e.pointerId);
  takeHold();
  drag = { id: e.pointerId, at: where(e), since: performance.now() };
  rebuild();
};
canvas.onpointermove = (e) => {
  if (drag?.id !== e.pointerId || tool === 'drop') return;
  preview = gestureFor(drag.at, where(e), 0);
  rebuild();
};
canvas.onpointerup = (e) => {
  if (drag?.id !== e.pointerId) return;
  const gesture = gestureFor(drag.at, where(e), performance.now() - drag.since);
  const dragged = preview;
  drag = preview = null;
  if (!gesture) return rebuild();
  if (!dragged) return add(gesture);
  // Already seen under the finger, so keep it without animating it again.
  if (!validRecipe([...recipe, gesture])) return rebuild();
  recipe.push(gesture);
  time = recipe.length;
  rebuild();
  dirty();
};
canvas.onpointercancel = () => { drag = preview = null; rebuild(); };
canvas.onkeydown = (e) => {
  if (e.key !== 'Enter' && e.key !== ' ') return;
  e.preventDefault();
  add(['drop', round(0.15 + Math.random() * 0.7), round(0.15 + Math.random() * 0.95), 0.08, ink]);
};

$('throw').onclick = () => {
  const count = PALETTES[palette].inks.length;
  add(['scatter', seed(), 45, 0.055, 0.6, Math.max(0, ink), 1],
    ['scatter', seed(), 35, 0.035, 0.6, (Math.max(0, ink) + 1) % count, 1]);
};
$('rock').onclick = () => add(['wave', round(Math.random() < 0.5 ? 0 : Math.PI / 2), 0.03, round(0.25 + Math.random() * 0.4), round(Math.random() * 6)]);
$('time').oninput = (e) => { playing = null; time = (e.target.value / 1000) * recipe.length; draw(); };
$('replay').onclick = () => { time = 0; play(0); };
$('undo').onclick = () => {
  takeHold();
  recipe.length = Math.max(0, recipe.length - 1);
  time = recipe.length;
  rebuild();
  dirty();
};
$('clear').onclick = () => { playing = null; recipe = []; time = 0; rebuild(); dirty(); };

for (const p of PATTERNS) {
  const b = document.createElement('button');
  b.textContent = p.name;
  b.dataset.id = p.id;
  b.onclick = () => {
    history.replaceState(null, '', location.pathname + location.search);
    load(p);
  };
  $('patterns').append(b);
}

// ---- keeping -------------------------------------------------------------------

// One spare canvas, kept: browsers only allow a handful of WebGL contexts.
const out = Object.assign(document.createElement('canvas'), { width: 1600, height: 2000 });
let press = null;

$('print').onclick = () => {
  press ??= createRenderer(out);
  const shown = recipe.length ? amountsAt(expand(recipe).gesture, time) : [];
  press.draw(expand(recipe).ops, shown, PALETTES[palette], { samples: 3 });
  out.toBlob((blob) => {
    if (!blob) return say('This browser could not make the print.');
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = 'marbled.png';
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    say('Print pulled.');
  });
};

const encode = () => btoa(JSON.stringify([palette, recipe.slice(0, playing ? recipe.length : Math.ceil(time - 1e-6))]))
  .replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');

function fromHash() {
  try {
    const [name, saved] = JSON.parse(atob(location.hash.slice(3).replaceAll('-', '+').replaceAll('_', '/')));
    if (!Object.hasOwn(PALETTES, name) || !validRecipe(saved)) return false;
    load({ recipe: saved, palette: name, note: 'A sheet someone sent you.' });
    return true;
  } catch {
    return false;
  }
}

$('link').onclick = async () => {
  history.replaceState(null, '', `#s=${encode()}`);
  try {
    await navigator.clipboard.writeText(location.href);
    say('Link copied. It holds the whole recipe.');
  } catch {
    say('The recipe is now in the address bar.');
  }
};
addEventListener('hashchange', fromHash);

// ---- open ------------------------------------------------------------------------

new ResizeObserver(() => {
  const width = Math.min(1600, Math.round(canvas.clientWidth * devicePixelRatio));
  if (!width || width === canvas.width) return;
  canvas.width = width;
  canvas.height = Math.round((width * H) / W);
  draw();
}).observe(canvas);

choose('drop');
if (!(location.hash.startsWith('#s=') && fromHash())) load(PATTERNS.at(-1));
