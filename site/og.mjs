// Redraw the share image, src/assets/og.png, with the current renderer.
//
//   node site/og.mjs
//
// Puts examples/simple/1-agent-with-tools.amn into og.html, then takes a
// 1200 x 630 screenshot of it. Needs Playwright with Chromium. Run it after a
// change to the renderer or to that example; the site build does not run it.
import fs from 'node:fs';
import { createRequire } from 'node:module';
import { parse } from '../packages/js/src/parse.js';
import { render } from '../packages/js/src/render/index.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const page = new URL('og.html', import.meta.url);
const model = parse(fs.readFileSync(new URL('../examples/simple/1-agent-with-tools.amn', import.meta.url), 'utf8'));
const full = render(model, { idPrefix: 'og', legend: false });
// Stop above the model layer, so the picture shows whole shapes at a size that reads.
const bandTop = Number(full.match(/class="amn-band"><rect x="[^"]*" y="([\d.]+)"/)[1]);
const svg = full.replace(/viewBox="0 0 ([\d.]+) [\d.]+" width="[^"]*" height="[^"]*"/, `viewBox="0 0 $1 ${bandTop - 30}"`);
const html = fs.readFileSync(page, 'utf8').replace(/<svg[\s\S]*<\/svg>/, () => svg);
fs.writeFileSync(page, html);

const browser = await chromium.launch();
const tab = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await tab.goto(page.href);
await tab.screenshot({ path: new URL('src/assets/og.png', import.meta.url).pathname });
await browser.close();
