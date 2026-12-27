// Serves the site under a sub-path, as GitHub Pages does, and opens the index and
// every work in works.js. Usage: node test/site.mjs [screenshot.png]
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import assert from 'node:assert/strict';
import { WORKS } from '../works.js';
const { chromium } = createRequire(import.meta.url)('playwright');

const root = new URL('..', import.meta.url);
const BASE = '/ClaudePlayground/';
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', jpg: 'image/jpeg', png: 'image/png', svg: 'image/svg+xml' };
const server = createServer(async (req, res) => {
  let path = new URL(req.url, 'http://x').pathname;
  if (!path.startsWith(BASE)) return res.writeHead(404).end();
  path = path.slice(BASE.length);
  if (path === '' || path.endsWith('/')) path += 'index.html';
  try {
    const body = await readFile(new URL(path, root));
    res.writeHead(200, { 'content-type': types[path.split('.').pop()] || 'application/octet-stream' });
    res.end(body);
  } catch { res.writeHead(404).end(); }
}).listen(0);
const url = `http://localhost:${server.address().port}${BASE}`;

const browser = await chromium.launch({ args: ['--enable-unsafe-swiftshader', '--use-angle=swiftshader'] });
const page = await browser.newPage({ viewport: { width: 800, height: 600 }, reducedMotion: 'reduce' });
const errors = [];
page.on('pageerror', (e) => errors.push(e.message));
page.on('console', (m) => m.type() === 'error' && errors.push(m.text()));
page.on('response', (r) => r.status() >= 400 && errors.push(`${r.status()} ${r.url()}`));

await page.goto(url, { waitUntil: 'networkidle' });
assert.equal(await page.locator('#works li').count(), WORKS.length);
if (process.argv[2]) await page.screenshot({ path: process.argv[2] });
for (const w of WORKS) {
  await page.goto(`${url}works/${w.folder}/`, { waitUntil: 'networkidle' });
  const text = await page.textContent('body');
  assert.ok(text.includes(w.model), `${w.folder} is not signed by ${w.model}`);
  assert.equal(await page.locator(`time[datetime="${w.date}"]`).count(), 1, `${w.folder} is not dated`);
}
const old = Buffer.from(JSON.stringify(['sumi', [['drop', 0.5, 0.5, 0.1, 0]]])).toString('base64url');
await page.goto('about:blank');
await page.goto(`${url}#s=${old}`);
await page.waitForURL(`**/works/marbling-tray/#s=${old}`);
await page.waitForFunction(() => document.querySelector('#count').textContent.startsWith('1 of 1'));
assert.deepEqual(errors, []);
console.log(`index and ${WORKS.length} work(s) load; old share links arrive: ok`);
await browser.close();
server.close();
