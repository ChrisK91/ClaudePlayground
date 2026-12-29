import { CROSS, makeBoard, trace, join, orbit, rng, forDate } from './kolam.js';

const $ = (id) => document.getElementById(id);
const canvas = $('ground'), ctx = canvas.getContext('2d');
const POWDERS = ['#ffd257', '#7fd0c4', '#ff9d8a', '#c9b3ff', '#a9d977', '#8fc1f5', '#ffb3d5', '#e8e0d0'];
const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
const pad = (v) => String(v).padStart(2, '0');
const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

let day = new Date(); day.setHours(12, 0, 0, 0);
let board, state, loops = [], specks = [], own = false;
let cursor = -1, showCursor = false, frame = 0, busy = false;
let size = 0, scale = 1;

// Page <-> board
const px = (v) => size / 2 + v * scale;
const layout = () => {
  const dpr = Math.min(devicePixelRatio || 1, 2);
  size = Math.round(canvas.clientWidth * dpr);
  canvas.width = canvas.height = size;
  scale = size / (2 * board.n + 0.6);
};

/** Turn the line into grains, in drawing order. A grain knows where it falls,
 *  how soon it goes, and which way it is kicked. */
function grind() {
  const random = rng('flour'), gauss = () => random() + random() + random() - 1.5;
  specks = [];
  const width = Math.max(scale * 0.075, 1.6);
  // Footsteps: soft patches where the day wears hardest.
  const steps = Array.from({ length: 9 }, () => [gauss() * board.n, gauss() * board.n * 1.3, 0.7 + random() * 1.1]);
  const trodden = (x, y) => Math.max(...steps.map(([a, b, r]) => Math.exp(-((x - a) ** 2 * 1.8 + (y - b) ** 2) / (r * r * 2))));
  const fall = (x, y, spread, loop, big) => {
    const t = trodden(x, y);
    specks.push({
      x: px(x) + gauss() * spread, y: px(y) + gauss() * spread, r: big * (0.5 + random() * 0.8), a: 0.45 + random() * 0.55, loop,
      life: 0.12 + random() * 0.85 - t * 0.5, kx: gauss() * scale * (0.1 + t * 0.9), ky: (gauss() + 0.25) * scale * (0.1 + t * 0.7),
    });
  };
  const grain = Math.max(size / 620, 0.8);
  for (const [x, y] of board.dots) for (let i = 0; i < 60; i++) fall(x, y, scale * 0.075, -1, grain);
  const dotGrains = specks.length;
  loops.forEach((loop, l) => {
    for (const s of loop) {
      const h = 0.4 * Math.hypot(s.q[0] - s.p[0], s.q[1] - s.p[1]);
      const len = Math.hypot(s.q[0] - s.p[0], s.q[1] - s.p[1]) * scale;
      const n = Math.ceil(len * width / (grain * grain) * 1.5);
      for (let i = 0; i < n; i++) {
        const t = i / n, u = 1 - t, a = u * u * u, b = 3 * u * u * t, c = 3 * u * t * t, d = t * t * t;
        const at = (k) => a * s.p[k] + b * (s.p[k] + s.tp[k] * h) + c * (s.q[k] - s.tq[k] * h) + d * s.q[k];
        fall(at(0), at(1), width * 0.62, l, grain);
      }
    }
  });
  return dotGrains;
}

function sweep() {
  ctx.globalAlpha = 1;
  ctx.fillStyle = '#682b22';
  ctx.fillRect(0, 0, size, size);
  // Damp ground, darker in the middle, fading into the page.
  const g = ctx.createRadialGradient(size / 2, size / 2, 0, size / 2, size / 2, size / 2);
  g.addColorStop(0, '#54201a'); g.addColorStop(0.7, '#57221b'); g.addColorStop(1, '#682b22');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, size, size);
}

function scatter(from, to, wear) {
  for (let i = from; i < to; i++) {
    const s = specks[i], gone = wear - s.life;
    if (gone > 0.12) continue;
    ctx.fillStyle = s.loop < 0 || loops.length === 1 ? '#fbf6ec' : POWDERS[s.loop % POWDERS.length];
    ctx.globalAlpha = s.a * (gone > 0 ? 0.35 : 1);
    const k = Math.max(0, wear * 1.15 - s.life * 0.9); // kicked aside some time before it is gone
    ctx.fillRect(s.x + s.kx * k, s.y + s.ky * k, s.r * 1.2, s.r * 1.2);
  }
  ctx.globalAlpha = 1;
}

const wear = () => ((+$('hour').value - 5) / 16) ** 1.3;

function paint() {
  cancelAnimationFrame(frame);
  busy = false;
  sweep();
  scatter(0, specks.length, wear());
  if (showCursor && cursor >= 0) {
    const [x, y] = board.edges[cursor];
    ctx.strokeStyle = '#fbf6ec';
    ctx.lineWidth = Math.max(1.5, size / 500);
    ctx.beginPath(); ctx.arc(px(x), px(y), scale * 0.42, 0, 7); ctx.stroke();
  }
}

function tell() {
  const n = loops.length;
  $('count').textContent = n === 1 ? 'One unbroken line' : `${n} separate lines`;
  $('join').disabled = n === 1;
  $('day').textContent = own ? 'Your own' : day.toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  const h = +$('hour').value;
  $('clock').textContent = `${Math.floor(h)}:${pad((h % 1) * 60)}`;
}

function refresh() { loops = trace(board, state); layout(); const d = grind(); tell(); paint(); return d; }

function draw() {
  $('hour').value = 5;
  const dots = refresh();
  if (calm) return;
  sweep();
  busy = true;
  let done = 0, start;
  const lineTime = Math.min(9000, 2500 + board.dots.length * 130);
  const step = (now) => {
    start ??= now;
    const t = now - start;
    const upTo = t < 900 ? Math.floor(dots * t / 900) : Math.min(specks.length, dots + Math.floor((specks.length - dots) * (t - 900) / lineTime));
    scatter(done, upTo, 0);
    done = upTo;
    if (done < specks.length) frame = requestAnimationFrame(step); else paint();
  };
  frame = requestAnimationFrame(step);
}

const share = () => history.replaceState(null, '', own ? `#${board.shape}-${board.n}-${state.join('')}` : `#${iso(day)}`);

function showDay() {
  own = false; cursor = -1; $('board').value = '';
  const k = forDate(iso(day));
  board = k.board; state = [...k.state];
  draw();
}

function change(e) {
  const next = (state[e] + 1) % 3;
  for (const f of orbit(board, e, $('symmetry').value)) state[f] = next;
  own = true;
  if (wear() > 0.3) $('hour').value = 5;
  refresh(); share();
}

const nearest = (event) => {
  const box = canvas.getBoundingClientRect(), k = size / box.width;
  const x = ((event.clientX - box.left) * k - size / 2) / scale, y = ((event.clientY - box.top) * k - size / 2) / scale;
  let best = -1, far = 0.9;
  board.edges.forEach(([a, b], e) => { const d = Math.hypot(a - x, b - y); if (d < far) { far = d; best = e; } });
  return best;
};

canvas.addEventListener('click', (e) => { const n = nearest(e); if (n >= 0) { cursor = n; showCursor = e.detail === 0 || matchMedia('(hover: hover)').matches; change(n); } });
canvas.addEventListener('pointermove', (e) => {
  if (e.pointerType !== 'mouse') return;
  const n = nearest(e);
  canvas.style.cursor = n < 0 ? 'default' : 'pointer';
  if (n !== cursor && !busy) { cursor = n; showCursor = true; paint(); }
});
canvas.addEventListener('pointerleave', () => { if (!busy && showCursor) { showCursor = false; paint(); } });
canvas.addEventListener('keydown', (e) => {
  const way = { ArrowUp: [0, -1], ArrowRight: [1, 0], ArrowDown: [0, 1], ArrowLeft: [-1, 0] }[e.key];
  if (way) {
    e.preventDefault();
    showCursor = true;
    if (cursor < 0) cursor = Math.floor(board.edges.length / 2);
    else {
      const [x, y] = board.edges[cursor];
      let best = cursor, far = Infinity;
      board.edges.forEach(([a, b], i) => {
        const along = (a - x) * way[0] + (b - y) * way[1], off = Math.abs((a - x) * way[1]) + Math.abs((b - y) * way[0]);
        if (along > 0 && off <= along && along + off * 0.6 < far) { far = along + off * 0.6; best = i; }
      });
      cursor = best;
    }
    paint();
  } else if ((e.key === 'Enter' || e.key === ' ') && cursor >= 0) { e.preventDefault(); showCursor = true; change(cursor); }
});

$('hour').addEventListener('input', () => { tell(); paint(); });
$('draw').addEventListener('click', draw);
$('join').addEventListener('click', () => { state = join(board, state, Math.random); own = true; draw(); share(); });
for (const [id, by] of [['prev', -1], ['next', 1]]) $(id).addEventListener('click', () => { day.setDate(day.getDate() + by); showDay(); share(); });
$('board').addEventListener('change', () => {
  const [shape, n] = $('board').value.split(' ');
  if (!n) { showDay(); share(); return; }
  board = makeBoard(shape, +n); state = board.edges.map(() => CROSS);
  own = true; cursor = -1; draw(); share();
});

function arrive() {
  const h = location.hash.slice(1);
  const mine = /^(square|diamond)-([3-9])-([012]+)$/.exec(h);
  if (mine) {
    const b = makeBoard(mine[1], +mine[2]);
    if (b.edges.length === mine[3].length) { board = b; state = [...mine[3]].map(Number); own = true; cursor = -1; return draw(); }
  }
  const d = /^\d{4}-\d\d-\d\d$/.test(h) && new Date(`${h}T12:00:00`);
  if (d && !Number.isNaN(+d)) day = d;
  showDay();
}
addEventListener('hashchange', arrive);
let resize; addEventListener('resize', () => { clearTimeout(resize); resize = setTimeout(() => { if (Math.abs(canvas.clientWidth * Math.min(devicePixelRatio || 1, 2) - size) > 1) refresh(); }, 150); });
arrive();
