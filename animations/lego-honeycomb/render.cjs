// Renders index.html frame-by-frame (deterministic loop phase) and encodes an MP4.
// usage: node render.cjs <outDir> [width] [height] [frames] [onlyFrames(comma list)]
// Requests to cdn.jsdelivr.net/npm/three@0.160.0 are served from THREE_DIR when set
// (useful where the CDN is unreachable); otherwise they go to the network.
const { chromium } = require('playwright');
const fs = require('fs');
const path = require('path');
const http = require('http');

const outDir = path.resolve(process.argv[2] || 'frames');
const W = +(process.argv[3] || 1080), H = +(process.argv[4] || 1920);
const N = +(process.argv[5] || 120);
const only = process.argv[6] ? process.argv[6].split(',').map(Number) : null;
const THREE_DIR = process.env.THREE_DIR;

(async () => {
  fs.mkdirSync(outDir, { recursive: true });
  const html = fs.readFileSync(path.join(__dirname, 'index.html'));
  const server = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/html' }); res.end(html); });
  await new Promise(r => server.listen(0, r));
  const port = server.address().port;

  const browser = await chromium.launch({ args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist'] });
  const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
  page.on('console', m => console.log('[page]', m.text()));
  page.on('pageerror', e => { console.log('[pageerror]', e.message); process.exit(1); });
  if (THREE_DIR) {
    await page.route('https://cdn.jsdelivr.net/npm/three@0.160.0/**', route => {
      const rel = route.request().url().split('three@0.160.0/')[1];
      route.fulfill({ path: path.join(THREE_DIR, rel), contentType: 'application/javascript', headers: { 'Access-Control-Allow-Origin': '*' } });
    });
  }
  await page.goto(`http://127.0.0.1:${port}/?capture`);
  await page.waitForFunction(() => window.__ready === true, null, { timeout: 180000 });

  const list = only || [...Array(N).keys()];
  const t0 = Date.now();
  for (const f of list) {
    const url = await page.evaluate(u => window.__renderAt(u), f / N);
    fs.writeFileSync(path.join(outDir, `f_${String(f).padStart(4, '0')}.png`), Buffer.from(url.split(',')[1], 'base64'));
    if (f % 10 === 0) console.log(`frame ${f} (${((Date.now() - t0) / 1000).toFixed(1)}s)`);
  }
  await browser.close();
  server.close();
})();
