// Draws a sheet by asking, for every pixel, where its ink came from.
// WebGL2 when available; otherwise the same question in plain JavaScript.
import { W, H, KIND, MAX_OPS, inkAt } from './marble.js';

const VERT = `#version 300 es
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  gl_Position = vec4(p, 0.0, 1.0);
}`;

// Must agree with inverse() in marble.js; test/gpu.mjs checks that it does.
const FRAG = `#version 300 es
precision highp float;
precision highp int;
uniform highp sampler2D uOps;
uniform int uCount, uSamples;
uniform vec2 uSize;
uniform vec3 uInk[8];
uniform vec3 uPaper;
uniform float uGrain;
out vec4 colour;

float halve(float d, float lam) { return exp2(-d / lam); }
vec2 rot(vec2 p, vec2 c, float a) {
  vec2 d = p - c;
  return c + vec2(cos(a) * d.x - sin(a) * d.y, sin(a) * d.x + cos(a) * d.y);
}

vec3 inkAt(vec2 p) {
  for (int i = uCount - 1; i >= 0; i--) {
    vec4 a = texelFetch(uOps, ivec2(0, i), 0);
    vec4 b = texelFetch(uOps, ivec2(1, i), 0);
    int kind = int(a.x);
    if (kind == ${KIND.drop}) {           // a: kind, x, y, r*r   b: colour
      vec2 d = p - a.yz;
      float d2 = dot(d, d);
      if (d2 <= a.w) { int c = int(b.x); return c < 0 ? uPaper : uInk[c]; }
      p = a.yz + d * sqrt(1.0 - a.w / d2);
    } else if (kind == ${KIND.comb}) {    // a: kind, x, y, angle  b: z, lam, gap
      vec2 m = vec2(cos(a.w), sin(a.w));
      float s = dot(p - a.yz, vec2(-m.y, m.x));
      if (b.z > 0.0) s -= b.z * floor(s / b.z + 0.5);
      p -= m * b.x * halve(abs(s), b.y);
    } else if (kind == ${KIND.circle}) {  // a: kind, x, y, r      b: z, lam
      float rad = length(p - a.yz);
      if (rad > 1e-6) p = rot(p, a.yz, -b.x * halve(abs(rad - a.w), b.y) / rad);
    } else if (kind == ${KIND.swirl}) {   // a: kind, x, y, turn   b: lam
      p = rot(p, a.yz, -a.w * halve(length(p - a.yz), b.x));
    } else {                              // a: kind, angle, amp, len  b: phase
      vec2 m = vec2(cos(a.y), sin(a.y));
      float across = dot(p, vec2(-m.y, m.x));
      p -= m * a.z * sin(6.28318530718 * across / a.w + b.x);
    }
  }
  return uPaper;
}

float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x),
             mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}

void main() {
  vec3 sum = vec3(0.0);
  vec2 frag = vec2(gl_FragCoord.x, uSize.y - gl_FragCoord.y);
  for (int j = 0; j < uSamples; j++)
    for (int i = 0; i < uSamples; i++) {
      vec2 o = (vec2(i, j) + 0.5) / float(uSamples) - 0.5;
      sum += inkAt((frag + o) / uSize * vec2(${W.toFixed(4)}, ${H.toFixed(4)}));
    }
  vec3 c = sum / float(uSamples * uSamples);
  vec2 q = frag / uSize.x;
  float g = noise(q * 420.0) * 0.6 + noise(q * vec2(90.0, 310.0)) * 0.4 - 0.5;
  colour = vec4(c + g * uGrain, 1.0);
}`;

const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);

function pack(ops, amounts, data) {
  let n = 0;
  ops.forEach((op, i) => {
    const t = amounts ? amounts[i] : 1;
    if (t <= 0) return;
    const v =
      op.k === 'drop' ? [KIND.drop, op.x, op.y, t * op.r * op.r, op.c] :
      op.k === 'comb' ? [KIND.comb, op.x, op.y, op.ang, t * op.z, op.lam, op.gap] :
      op.k === 'circle' ? [KIND.circle, op.x, op.y, op.r, t * op.z, op.lam] :
      op.k === 'swirl' ? [KIND.swirl, op.x, op.y, t * op.a, op.lam] :
      [KIND.wave, op.ang, t * op.amp, op.len, op.phase];
    data.fill(0, n * 8, n * 8 + 8);
    data.set(v, n * 8);
    n++;
  });
  return n;
}

function glRenderer(canvas) {
  const gl = canvas.getContext('webgl2', { preserveDrawingBuffer: true, antialias: false });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, src] of [[gl.VERTEX_SHADER, VERT], [gl.FRAGMENT_SHADER, FRAG]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, src);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) {
      console.error(gl.getShaderInfoLog(shader));
      return null;
    }
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return null;
  gl.useProgram(program);
  const at = (name) => gl.getUniformLocation(program, name);
  const data = new Float32Array(MAX_OPS * 8);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.NEAREST);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.NEAREST);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, 2, MAX_OPS);

  return {
    kind: 'webgl',
    draw(ops, amounts, palette, { samples = 1, grain = 0.07 } = {}) {
      const n = pack(ops, amounts, data);
      if (n) gl.texSubImage2D(gl.TEXTURE_2D, 0, 0, 0, 2, n, gl.RGBA, gl.FLOAT, data);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.uniform1i(at('uCount'), n);
      gl.uniform1i(at('uSamples'), samples);
      gl.uniform2f(at('uSize'), canvas.width, canvas.height);
      const inks = Array.from({ length: 8 }, (_, i) => rgb(palette.inks[i % palette.inks.length]));
      gl.uniform3fv(at('uInk'), inks.flat());
      gl.uniform3fv(at('uPaper'), rgb(palette.paper));
      gl.uniform1f(at('uGrain'), grain);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
  };
}

function cpuRenderer(canvas) {
  const ctx = canvas.getContext('2d');
  const small = document.createElement('canvas');
  small.width = 320;
  small.height = 400;
  const sctx = small.getContext('2d');
  return {
    kind: 'cpu',
    draw(ops, amounts, palette) {
      const img = sctx.createImageData(small.width, small.height);
      const inks = palette.inks.map(rgb), paper = rgb(palette.paper);
      for (let j = 0, k = 0; j < small.height; j++)
        for (let i = 0; i < small.width; i++, k += 4) {
          const c = inkAt(ops, ((i + 0.5) / small.width) * W, ((j + 0.5) / small.height) * H, amounts);
          const col = c < 0 ? paper : inks[c % inks.length];
          img.data.set([col[0] * 255, col[1] * 255, col[2] * 255, 255], k);
        }
      sctx.putImageData(img, 0, 0);
      ctx.drawImage(small, 0, 0, canvas.width, canvas.height);
    },
  };
}

export const createRenderer = (canvas) => glRenderer(canvas) || cpuRenderer(canvas);
