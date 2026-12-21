#!/usr/bin/env node
// Draw every item of libraries/excalidraw/amn.excalidrawlib and save a PNG contact sheet.
//
//   node tools/libraries/preview_excalidraw.js                 # quick built-in SVG renderer
//   node tools/libraries/preview_excalidraw.js --bundle b.js   # real Excalidraw exportToSvg
//
// The built-in renderer draws the raw element geometry (rectangles, ellipses, diamonds,
// lines, arrows, text) with straight strokes, to check sizes and placement. With --bundle,
// pass an IIFE bundle of @excalidraw/excalidraw that sets window.exportToSvg, for example:
//   echo "import {exportToSvg} from '@excalidraw/excalidraw'; window.exportToSvg = exportToSvg;" > entry.js
//   npx esbuild entry.js --bundle --format=iife --outfile=b.js --define:process.env.NODE_ENV='"production"'
// Add --fonts <@excalidraw/excalidraw/dist/prod/fonts> to draw text in the real Virgil font.
// Output: libraries/preview/excalidraw.png (or excalidraw-real.png with --bundle).
// Needs Node 18+ and Playwright with Chromium.
const fs = require('fs');
const os = require('os');
const path = require('path');
const { chromium } = require('playwright');

const ROOT = path.resolve(__dirname, '..', '..');
const LIB = path.join(ROOT, 'libraries', 'excalidraw', 'amn.excalidrawlib');
const bi = process.argv.indexOf('--bundle');
const BUNDLE = bi > 0 ? path.resolve(process.argv[bi + 1]) : null;
const fi = process.argv.indexOf('--fonts');
const FONTS = fi > 0 ? path.resolve(process.argv[fi + 1]) : null; // e.g. node_modules/@excalidraw/excalidraw/dist/prod/fonts
const FONT_CSS = FONTS ? `@font-face{font-family:Virgil;src:url(file://${FONTS}/Virgil/Virgil-Regular.woff2)}` : '';
const OUT = path.join(ROOT, 'libraries', 'preview', BUNDLE ? 'excalidraw-real.png' : 'excalidraw.png');

const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const DASH = { solid: '', dashed: '8 6', dotted: '1.5 5' };

function head(kind, x, y, ang, sw, ink) {
  if (!kind) return '';
  const L = 10 + sw * 2;
  const c = Math.cos(ang), s = Math.sin(ang);
  const P = (dx, dy) => `${x + dx * c - dy * s},${y + dx * s + dy * c}`;
  switch (kind) {
    case 'arrow': return `<path d="M${P(-L, -L * 0.45)}L${P(0, 0)}L${P(-L, L * 0.45)}" fill="none" stroke="${ink}" stroke-width="${sw}"/>`;
    case 'triangle': return `<path d="M${P(0, 0)}L${P(-L, -L * 0.4)}L${P(-L, L * 0.4)}Z" fill="${ink}" stroke="${ink}" stroke-width="${sw}"/>`;
    case 'triangle_outline': return `<path d="M${P(0, 0)}L${P(-L, -L * 0.4)}L${P(-L, L * 0.4)}Z" fill="#fff" stroke="${ink}" stroke-width="${sw}"/>`;
    case 'bar': return `<path d="M${P(0, -L * 0.6)}L${P(0, L * 0.6)}" stroke="${ink}" stroke-width="${sw}"/>`;
    case 'dot': case 'circle': return `<circle cx="${P(-4, 0).split(',')[0]}" cy="${P(-4, 0).split(',')[1]}" r="4" fill="${ink}"/>`;
    case 'circle_outline': { const [cx, cy] = P(-5, 0).split(','); return `<circle cx="${cx}" cy="${cy}" r="5" fill="#fff" stroke="${ink}" stroke-width="${sw}"/>`; }
    default: return `<text x="${x}" y="${y}" fill="red">?${esc(kind)}</text>`;
  }
}

function drawEl(e) {
  const ink = e.strokeColor, sw = e.strokeWidth;
  const fill = e.backgroundColor === 'transparent' ? 'none' : e.backgroundColor;
  const common = `stroke="${ink}" stroke-width="${sw}" stroke-dasharray="${DASH[e.strokeStyle]}" stroke-linecap="round" stroke-linejoin="round"`;
  switch (e.type) {
    case 'rectangle': {
      const r = e.roundness ? Math.min(32, Math.min(e.width, e.height) * 0.25) : 0;
      return `<rect x="${e.x}" y="${e.y}" width="${e.width}" height="${e.height}" rx="${r}" fill="${fill}" ${common}/>`;
    }
    case 'ellipse':
      return `<ellipse cx="${e.x + e.width / 2}" cy="${e.y + e.height / 2}" rx="${e.width / 2}" ry="${e.height / 2}" fill="${fill}" ${common}/>`;
    case 'diamond': {
      const { x, y, width: w, height: h } = e;
      return `<polygon points="${x + w / 2},${y} ${x + w},${y + h / 2} ${x + w / 2},${y + h} ${x},${y + h / 2}" fill="${fill}" ${common}/>`;
    }
    case 'line': case 'arrow': {
      const pts = e.points.map(([px, py]) => [e.x + px, e.y + py]);
      let s = `<polyline points="${pts.map((p) => p.join(',')).join(' ')}" fill="${e.polygon ? fill : 'none'}" ${common}/>`;
      if (e.type === 'arrow') {
        const n = pts.length;
        const a1 = Math.atan2(pts[n - 1][1] - pts[n - 2][1], pts[n - 1][0] - pts[n - 2][0]);
        const a0 = Math.atan2(pts[0][1] - pts[1][1], pts[0][0] - pts[1][0]);
        s += head(e.endArrowhead, pts[n - 1][0], pts[n - 1][1], a1, sw, ink);
        s += head(e.startArrowhead, pts[0][0], pts[0][1], a0, sw, ink);
      }
      return s;
    }
    case 'text':
      return e.text.split('\n').map((t, i) =>
        `<text x="${e.textAlign === 'center' ? e.x + e.width / 2 : e.x}" y="${e.y + e.fontSize * (1.25 * i + 0.95)}" ` +
        `text-anchor="${e.textAlign === 'center' ? 'middle' : 'start'}" font-family="Virgil,'Comic Sans MS','Segoe Print',cursive" ` +
        `font-size="${e.fontSize}" fill="${ink}">${esc(t)}</text>`).join('') +
        `<rect x="${e.x}" y="${e.y}" width="${e.width}" height="${e.height}" fill="none" stroke="#4dabf7" stroke-width=".5" opacity=".5"/>`;
    default:
      return `<text x="${e.x}" y="${e.y}" fill="red">unknown ${esc(e.type)}</text>`;
  }
}

function bbox(els) {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const e of els) {
    const pts = e.points ? e.points.map(([px, py]) => [e.x + px, e.y + py]) : [[e.x, e.y], [e.x + e.width, e.y + e.height]];
    for (const [px, py] of pts) {
      x0 = Math.min(x0, px); y0 = Math.min(y0, py); x1 = Math.max(x1, px); y1 = Math.max(y1, py);
    }
  }
  return [x0, y0, x1, y1];
}

(async () => {
  const lib = JSON.parse(fs.readFileSync(LIB, 'utf8'));
  const items = lib.libraryItems;
  let figs;
  if (!BUNDLE) {
    figs = items.map((it) => {
      const [x0, y0, x1, y1] = bbox(it.elements);
      const pad = 12;
      const vb = `${x0 - pad} ${y0 - pad} ${x1 - x0 + 2 * pad} ${y1 - y0 + 2 * pad}`;
      return `<figure><svg viewBox="${vb}" width="210" height="150" preserveAspectRatio="xMidYMid meet">${it.elements.map(drawEl).join('')}</svg>` +
        `<figcaption>${esc(it.name.replace('AMN · ', ''))}</figcaption></figure>`;
    });
  } else {
    figs = items.map((it, i) => `<figure><div id="f${i}" class="real"></div><figcaption>${esc(it.name.replace('AMN · ', ''))}</figcaption></figure>`);
  }
  const html = `<!doctype html><html><head><meta charset="utf-8"><style>${FONT_CSS}
    body{margin:0;padding:20px;background:#fff;font:12px Helvetica,Arial,sans-serif;color:#111;width:1460px}
    h1{font-size:16px;margin:0 0 12px}
    .grid{display:grid;grid-template-columns:repeat(6,236px);gap:8px}
    figure{margin:0;border:1px solid #e3e3e3;border-radius:6px;padding:6px;display:flex;flex-direction:column;align-items:center}
    .real{width:210px;height:150px;display:flex;align-items:center;justify-content:center}
    .real svg{max-width:210px;max-height:150px;width:auto;height:auto}
    figcaption{color:#555;font-size:11px;margin-top:4px;text-align:center}
  </style></head><body><h1>AMN Excalidraw library: ${items.length} items (${BUNDLE ? 'rendered by Excalidraw exportToSvg' : 'geometry preview, no roughness'})</h1>
  <div class="grid">${figs.join('')}</div>${BUNDLE ? `<script src="file://${BUNDLE}"></script>` : ''}</body></html>`;
  const tmp = path.join(os.tmpdir(), 'amn-excalidraw-preview.html');
  fs.writeFileSync(tmp, html);
  const browser = await chromium.launch();
  const page = await browser.newPage({ viewport: { width: 1500, height: 900 }, deviceScaleFactor: 1 });
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto('file://' + tmp);
  if (FONTS) { await page.evaluate(() => document.fonts.load('16px Virgil')); }
  if (BUNDLE) {
    const res = await page.evaluate(async (items) => {
      const out = [];
      for (let i = 0; i < items.length; i++) {
        try {
          const svg = await window.exportToSvg({
            elements: items[i].elements, files: {}, skipInliningFonts: true,
            appState: { exportBackground: true, viewBackgroundColor: '#ffffff', exportPadding: 10 },
          });
          document.getElementById('f' + i).appendChild(svg);
          out.push(null);
        } catch (e) { out.push(items[i].name + ': ' + e); }
      }
      return out.filter(Boolean);
    }, items);
    errors.push(...res);
    await page.waitForTimeout(500);
  }
  fs.mkdirSync(path.dirname(OUT), { recursive: true });
  await page.screenshot({ path: OUT, fullPage: true });
  await browser.close();
  console.log(`drew ${items.length} items -> ${path.relative(ROOT, OUT)}`);
  if (errors.length) { console.log('errors:\n' + errors.join('\n')); process.exit(1); }
})();
