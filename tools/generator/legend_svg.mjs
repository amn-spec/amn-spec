// Prints {svg, width, height} for a key-only SVG of an AMN model, laid out for a given width,
// using the reference renderer's own legend, styles and markers.
// Usage: node legend_svg.mjs <model.json> <width> <idPrefix>
// Every AMN diagram must carry a key; the hand-placed examples on the reference page get theirs here.
import { readFileSync } from 'node:fs';
import { layout, render } from '../../packages/js/src/index.js';
import { drawLegend } from '../../packages/js/src/render/legend.js';

const [file, width, prefix = 'k'] = process.argv.slice(2);
const W = Number(width);
const model = JSON.parse(readFileSync(file, 'utf8'));
const L = layout(model, {});
// Untinted, to match the stroke-only hand-placed diagrams.
const full = render(model, { idPrefix: prefix, tint: false });
const key = drawLegend(L, W, 0, prefix); // also sets the marker prefix it uses; at most 4 rows, so it may be wider than W
const head = full.slice(0, full.indexOf('<rect class="bg"'))
  .replace(/viewBox="[^"]*" width="[^"]*" height="[^"]*"/, `viewBox="0 0 ${key.width} ${key.height}" width="${key.width}" height="${key.height}"`)
  .replace(/aria-label="[^"]*"/, 'aria-label="Key: AMN symbols used in this diagram"');
const svg = `${head}<rect class="bg" x="0" y="0" width="${key.width}" height="${key.height}"/>${key.svg}</svg>`;
process.stdout.write(JSON.stringify({ svg, width: key.width, height: key.height }));
