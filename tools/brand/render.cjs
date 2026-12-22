// Renders avatar.png and social-preview.png from the sources in this folder.
// Needs Playwright with Chromium, and the Inter font installed.
const path = require('node:path');
const { pathToFileURL } = require('node:url');
const { chromium } = require('playwright');

const JOBS = [
  ['avatar.svg', 'avatar.png', 1000, 1000],
  ['social-preview.html', 'social-preview.png', 1280, 640],
];

(async () => {
  const browser = await chromium.launch();
  for (const [source, output, width, height] of JOBS) {
    const page = await browser.newPage({ viewport: { width, height } });
    await page.goto(pathToFileURL(path.join(__dirname, source)).href);
    await page.screenshot({ path: path.join(__dirname, output) });
    await page.close();
  }
  await browser.close();
})();
