// The parts test/shoot.mjs skips: animation, printing, and life without WebGL.
// Usage: node test/behaviour.mjs <output-dir>
import { createServer } from 'node:http';
import { readFile, stat } from 'node:fs/promises';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
const { chromium } = createRequire(import.meta.url)('playwright');

const out = process.argv[2] || 'shots';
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

async function open(init) {
  const page = await browser.newPage({ viewport: { width: 1100, height: 900 } });
  const errors = [];
  page.on('pageerror', (e) => errors.push(e.message));
  if (init) await page.addInitScript(init);
  await page.goto(url);
  return { page, errors };
}

const { page, errors } = await open();
// A click during the opening replay must not throw away the rest of the history.
await page.click('#sheet', { position: { x: 200, y: 200 } });
await page.waitForFunction(() => document.querySelector('#count').textContent.startsWith('11 of 11'), null, { timeout: 60000 });
assert.equal(await page.isHidden('#gapRow'), true);
await page.fill('#time', '550');
assert.match(await page.textContent('#count'), /^6(\.\d)? of 11/);
await page.screenshot({ path: `${out}/unstirred.png` });
for (let i = 0; i < 2; i++) {
  const [download] = await Promise.all([page.waitForEvent('download', { timeout: 120000 }), page.click('#print')]);
  await download.saveAs(`${out}/print.png`);
}
assert.ok((await stat(`${out}/print.png`)).size > 100_000);
assert.deepEqual(errors, []);
console.log('animation, scrubbing and printing: ok');

const plain = await open(() => {
  const real = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, o) { return kind === 'webgl2' ? null : real.call(this, kind, o); };
});
await plain.page.waitForTimeout(12000);
await plain.page.screenshot({ path: `${out}/no-webgl.png` });
assert.deepEqual(plain.errors, []);
console.log('without WebGL: ok');

await browser.close();
server.close();
