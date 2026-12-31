// Lines must be easy to follow: no line on top of, or hugging, another that is
// not part of the same fan, and clear space around every label.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from '../src/parse.js';
import { layout } from '../src/render/index.js';
import { crowding } from '../src/render/crowding.js';
import { textWidth } from '../src/render/glyphs.js';
import { segmentsOf } from '../src/render/tidy.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const DIRS = ['conformance/valid', 'examples/simple', 'site/src/lessons', 'skills/design-with-amn/references/examples',
  'skills/document-my-process/references/examples'];
const FILES = DIRS.flatMap((d) => fs.readdirSync(path.join(root, d)).filter((f) => f.endsWith('.amn')).sort().map((f) => path.join(d, f)));

const name = (e) => `${e.from} ${e.kind} ${e.to}`;

const near = ({ a, b, gap }) => `${name(a)} and ${name(b)}: ${Math.round(gap)}px apart`;
const tight = ({ e, near: o, gap }) => `"${e.label || e.context}" on ${name(e)}: ${Math.round(gap)}px from ${o.id || name(o)}`;

/** Labels that cover the arrowhead of their own line. */
function hidden(L) {
  return L.edges.filter((e) => {
    if (!e.labelPos) return false;
    const [x, y] = e.points.at(-1);
    return Math.abs(x - e.labelPos[0]) < e.labelBox.w / 2 + 8 && Math.abs(y - e.labelPos[1]) < e.labelBox.h / 2 + 8;
  }).map(name);
}

const BIG = 'packages/js/test/data/product-launch.amn';
for (const [collapsed, files] of [[false, FILES], [true, [...FILES, BIG]]]) for (const f of files) {
  test(`${f}${collapsed ? ' collapsed' : ''}: lines keep apart and labels stay clear`, () => {
    const L = layout(parse(fs.readFileSync(path.join(root, f), 'utf8')), { collapsed });
    const c = crowding(L);
    assert.deepEqual(c.lines.map(near), []);
    assert.deepEqual(c.labels.map(tight), []);
    assert.deepEqual(hidden(L), []);
  });
}

test('the collapsed view untangles a big diagram', () => {
  const L = layout(parse(fs.readFileSync(path.join(root, BIG), 'utf8')), { collapsed: true });
  assert.ok(crowding(L).crossings <= 2, `${crowding(L).crossings} crossings`);
});

test('the busiest example stays readable', () => {
  const L = layout(parse(fs.readFileSync(path.join(root, 'conformance/valid/15-claude-code.amn'), 'utf8')));
  assert.ok(crowding(L).crossings <= 3, `${crowding(L).crossings} crossings`);
});

test('lines of different kinds leave a shape from different places', () => {
  const L = layout(parse('amn\n  agent a "A"\n  agent b "B"\n  tool t "T" side=read provider=builtin\n  a => b\n  a ~> t\n  b ~> t\n  a -> end returned\n'));
  const starts = new Map(L.edges.filter((e) => e.from === 'a').map((e) => [e.kind, e.points[0].join()]));
  assert.equal(starts.size, 3);
  assert.equal(new Set(starts.values()).size, 3);
});

test('a line runs straight into a shape it is nearly in line with', () => {
  const L = layout(parse('amn\n  agent a "A"\n  tool t "A tool with a name" side=read provider=builtin\n  a ~> t\n'));
  assert.equal(L.edges[0].points.length, 2);
});

test('a very dense model still renders, the same way every time', () => {
  const elements = [], connectors = [];
  for (let i = 0; i < 60; i++) elements.push({ id: `n${i}`, kind: ['agent', 'tool', 'gate'][i % 3] });
  for (let i = 0; i < 84; i++) connectors.push({ from: `n${(i * 7) % 60}`, to: `n${(i * 13 + 5) % 60}`, kind: ['sequence', 'invoke', 'delegate'][i % 3], label: `l${i}` });
  const points = () => layout({ amn: '0.2', elements, connectors }).edges.map((e) => e.points);
  assert.deepEqual(points(), points());
});

test('an arrow into an MCP server stops at its back plate, so the head shows', () => {
  const L = layout(parse('amn\n  agent a "A"\n  mcp s "Server" transport=http tools find(read)\n  a ~> s.find\n'));
  const line = L.edges.find((e) => e.kind === 'invoke');
  assert.equal(line.points.at(-1)[1], L.nodes.s.y - 5);
});

test('an agent box grows only when its lines do not fit', () => {
  const plain = layout(parse('amn\n  agent a "A"\n  tool t "T" side=read provider=builtin\n  a ~> t\n'));
  // Without what each agent gets, does and gives, only the lines set the height.
  const model = parse(fs.readFileSync(path.join(root, 'conformance/valid/15-claude-code.amn'), 'utf8'));
  for (const el of model.elements) for (const k of ['gets', 'does', 'gives']) delete el[k];
  const busy = layout(model);
  assert.equal(plain.nodes.a.h, 56);
  assert.ok(busy.nodes.claude.h > 100);
  assert.equal(busy.nodes.reviewer.h, 56);
});

test('lines into one shape merge, unless a label says which is which', () => {
  const ends = (label) => new Set(layout(parse(`amn\n  agent a "A"\n  agent b "B"\n  agent c "C"\n  a -> c${label}\n  b -> c\n`)).edges.map((e) => e.points.at(-1).join())).size;
  assert.equal(ends(''), 1);
  assert.equal(ends(' : approved'), 2);
});

test('no line runs through the caption of a box', () => {
  for (const f of FILES) {
    const L = layout(parse(fs.readFileSync(path.join(root, f), 'utf8')));
    const through = [];
    for (const c of Object.values(L.containers)) {
      if (!c.sub) continue;
      const x0 = c.x + 12, x1 = x0 + textWidth(c.sub, 11.5), y0 = c.y + 14, y1 = c.y + 26;
      for (const e of L.edges) for (const s of segmentsOf(e.points)) {
        const [l, r, t, b] = s.h ? [s.a, s.b, s.c, s.c] : [s.c, s.c, s.a, s.b];
        if (l < x1 && r > x0 && t < y1 && b > y0) through.push(`${name(e)} through "${c.sub}"`);
      }
    }
    assert.deepEqual(through, [], f);
  }
});
