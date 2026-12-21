import { test } from 'node:test';
import assert from 'node:assert/strict';
import { AMN_NAME, SITE_URL } from '../src/catalogue.js';
import { parse } from '../src/parse.js';
import { render } from '../src/render/index.js';
import { toMermaid } from '../src/mermaid.js';
import { pageHtml } from '../src/cli-render.js';

const model = parse('amn "Tiny"\n  start human "Ask"\n  agent a "A"\n  start -> a\n  a -> end returned\n');
const size = (svg) => svg.match(/viewBox="0 0 (\S+) (\S+)"/).slice(1).map(Number);

test('every SVG links back to the notation, by full name', () => {
  for (const opts of [{}, { theme: 'dark' }, { view: 'run' }, { legend: false }]) {
    const svg = render(model, opts);
    const link = svg.match(/<a class="amn-credit" href="([^"]+)"[^>]*><text x="(\S+)" y="(\S+)"[^>]*>([^<]+)<\/text><\/a>/);
    assert.ok(link, JSON.stringify(opts));
    assert.equal(link[1], SITE_URL);
    assert.ok(link[4].includes(AMN_NAME) && link[4].includes(new URL(SITE_URL).host));
    const [w, h] = size(svg);
    assert.ok(Number(link[2]) < w && Number(link[3]) < h, 'inside the canvas');
  }
});

test('credit: false leaves the line out and gives its space back', () => {
  const svg = render(model, { credit: false });
  assert.doesNotMatch(svg, /amn-credit"/);
  assert.ok(size(svg)[1] < size(render(model))[1]);
});

test('Mermaid and HTML exports name and link the notation', () => {
  assert.ok(toMermaid(model).includes(`%% Made with ${AMN_NAME}: ${SITE_URL}`));
  assert.ok(pageHtml(model, '').includes(`<a href="${SITE_URL}">${AMN_NAME}</a>`));
});
