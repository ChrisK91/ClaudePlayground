// Renders every pattern in a real browser, compares the shader with marble.js,
// and saves screenshots. Usage: node test/shoot.mjs <output-dir>
import { createServer } from 'node:http';
import { readFile, mkdir } from 'node:fs/promises';
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)('playwright');

const out = process.argv[2] || 'shots';
await mkdir(out, { recursive: true });
const root = new URL('..', import.meta.url);
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css' };
const server = createServer(async (req, res) => {
  const path = new URL(req.url, 'http://x').pathname.slice(1) || 'index.html';
  try {
    const body = await readFile(new URL(path, root));
    res.writeHead(200, { 'content-type': types[path.split('.').pop()] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404).end(); }
}).listen(0);
const url = `http://localhost:${server.address().port}/`;

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 1100, height: 900 }, reducedMotion: 'reduce' });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
await page.goto(url);

const results = await page.evaluate(async () => {
  const { expand, inkAt, W, H } = await import('./marble.js');
  const { createRenderer } = await import('./render.js');
  const { PATTERNS, PALETTES } = await import('./patterns.js');
  return PATTERNS.map((p) => {
    const canvas = document.createElement('canvas');
    canvas.width = 400; canvas.height = 500;
    const r = createRenderer(canvas);
    const { ops } = expand(p.recipe);
    const palette = PALETTES[p.palette];
    r.draw(ops, null, palette, { samples: 1, grain: 0 });
    const copy = document.createElement('canvas');
    copy.width = 400; copy.height = 500;
    const ctx = copy.getContext('2d');
    ctx.drawImage(canvas, 0, 0);
    let same = 0, total = 0;
    for (let j = 3; j < 500; j += 7)
      for (let i = 3; i < 400; i += 7) {
        const c = inkAt(ops, ((i + 0.5) / 400) * W, ((j + 0.5) / 500) * H);
        const hex = c < 0 ? palette.paper : palette.inks[c % palette.inks.length];
        const px = ctx.getImageData(i, j, 1, 1).data;
        total++;
        if ([0, 1, 2].every((k) => Math.abs(px[k] - parseInt(hex.slice(1 + 2 * k, 3 + 2 * k), 16)) <= 2)) same++;
      }
    r.draw(ops, null, palette, { samples: 3 });
    return { id: p.id, kind: r.kind, ops: ops.length, agree: same / total, png: canvas.toDataURL() };
  });
});

const { writeFile } = await import('node:fs/promises');
for (const r of results) {
  await writeFile(`${out}/${r.id}.png`, Buffer.from(r.png.split(',')[1], 'base64'));
  console.log(r.id.padEnd(10), r.kind, String(r.ops).padStart(4), 'ops  shader/JS agree', (r.agree * 100).toFixed(2) + '%');
}
await page.screenshot({ path: `${out}/page.png` });

// Use the tools for real: drop, comb, undo, share, reload.
await page.click('#clear');
const box = await page.locator('#sheet').boundingBox();
const at = (x, y) => [box.x + box.width * x, box.y + box.height * y];
await page.mouse.click(...at(0.5, 0.5));
await page.click('[data-tool=comb]');
await page.mouse.move(...at(0.5, 0.3)); await page.mouse.down();
await page.mouse.move(...at(0.5, 0.6), { steps: 4 }); await page.mouse.up();
console.log('after drop + comb:', await page.textContent('#count'));
await page.click('#link');
const shared = page.url();
await page.click('#undo');
console.log('after undo:', await page.textContent('#count'));
await page.goto('about:blank');
await page.goto(shared);
console.log('reopened link:', await page.textContent('#count'));

await page.setViewportSize({ width: 390, height: 800 });
await page.goto(url);
await page.waitForTimeout(1500);
console.log('phone horizontal overflow:', await page.evaluate(() => document.documentElement.scrollWidth - innerWidth));
await page.screenshot({ path: `${out}/phone.png` });

console.log('errors:', errors.length ? errors : 'none');
await browser.close();
server.close();
