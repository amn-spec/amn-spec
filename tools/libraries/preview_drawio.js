#!/usr/bin/env node
// Render every entry of libraries/drawio/amn.drawio.xml with the real draw.io viewer
// (viewer-static.min.js from the jgraph/drawio repository) and save a PNG contact sheet.
//
//   node tools/libraries/preview_drawio.js [--viewer path/to/viewer-static.min.js]
//
// Without --viewer the script downloads viewer-static.min.js from GitHub into the OS temp
// folder once. Each entry is passed to the viewer still compressed, inside <diagram>, so the
// viewer's own Graph.decompress proves the library encoding matches draw.io's.
// Needs Node 18+ and Playwright with Chromium (require('playwright')).
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const LIB = path.join(ROOT, 'libraries', 'drawio', 'amn.drawio.xml');
const OUT = path.join(ROOT, 'libraries', 'preview', 'drawio.png');
// Pinned to a commit (v33.0.7), because this script runs what it downloads.
const DRAWIO_COMMIT = '1c1cfd357f2c81d99dd441adeea50528736f7525';
const VIEWER_URL = `https://raw.githubusercontent.com/jgraph/drawio/${DRAWIO_COMMIT}/src/main/webapp/js/viewer-static.min.js`;

async function viewerPath() {
  const i = process.argv.indexOf('--viewer');
  if (i > 0) return path.resolve(process.argv[i + 1]);
  const p = path.join(os.tmpdir(), `amn-drawio-viewer-${DRAWIO_COMMIT.slice(0, 12)}`, 'viewer-static.min.js');
  if (!fs.existsSync(p)) {
    fs.mkdirSync(path.dirname(p), { recursive: true });
    const r = await fetch(VIEWER_URL);
    if (!r.ok) throw new Error(`download failed: ${r.status}`);
    fs.writeFileSync(p, Buffer.from(await r.arrayBuffer()));
  }
  return p;
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

(async () => {
  const viewer = await viewerPath();
  const text = fs.readFileSync(LIB, 'utf8');
  const entries = JSON.parse(text.replace(/^\s*<mxlibrary>/, '').replace(/<\/mxlibrary>\s*$/, ''));
  const cells = entries.map((e, i) => {
    const xml = `<mxfile><diagram id="d${i}" name="p">${e.xml}</diagram></mxfile>`;
    const cfg = JSON.stringify({ xml, toolbar: '', nav: false, resize: false, border: 30 });
    return `<figure><div class="mxgraph" data-mxgraph="${esc(cfg)}"></div><figcaption>${esc(e.title.replace('AMN · ', ''))}</figcaption></figure>`;
  });
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>
    body{margin:0;padding:20px;background:#fff;font:12px Helvetica,Arial,sans-serif;color:#111;width:1460px}
    h1{font-size:16px;margin:0 0 12px}
    .grid{display:grid;grid-template-columns:repeat(6,236px);gap:8px}
    figure{margin:0;border:1px solid #e3e3e3;border-radius:6px;padding:4px;display:flex;flex-direction:column;align-items:center;justify-content:space-between;min-height:150px}
    figure>div{width:226px;max-width:226px;overflow:hidden}
    figcaption{color:#555;font-size:11px;margin-top:4px;text-align:center}
  </style></head><body><h1>AMN draw.io library: ${entries.length} entries, rendered by the draw.io viewer</h1>
  <div class="grid">${cells.join('')}</div>
  <script src="file://${viewer}"></script></body></html>`;
  const tmp = path.join(os.tmpdir(), 'amn-drawio-preview.html');
  fs.writeFileSync(tmp, html);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('file://' + tmp);
  await page.waitForFunction(() => document.querySelectorAll('.mxgraph svg').length > 0, null, { timeout: 30000 });
  await page.waitForTimeout(1500);
  const rendered = await page.evaluate(() => document.querySelectorAll('.mxgraph svg').length);
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  await page.screenshot({ path: OUT, fullPage: true });
  await browser.close();
  console.log(`rendered ${rendered}/${entries.length} entries -> ${path.relative(ROOT, OUT)}`);
  if (errors.length) console.log('page errors:\n' + errors.join('\n'));
  if (rendered !== entries.length || errors.length) process.exit(1);
})();
