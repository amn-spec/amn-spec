// Lines must be easy to follow: no line on top of, or hugging, another that is
// not part of the same fan, and no label on a line it does not belong to.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from '../src/parse.js';
import { layout } from '../src/render/index.js';
import { LINE_GAP, sameFan, segmentsOf } from '../src/render/tidy.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../..');
const DIRS = ['conformance/valid', 'examples/simple', 'site/src/lessons', 'skills/design-with-amn/references/examples',
  'skills/document-my-process/references/examples'];
const FILES = DIRS.flatMap((d) => fs.readdirSync(path.join(root, d)).filter((f) => f.endsWith('.amn')).sort().map((f) => path.join(d, f)));

const name = (e) => `${e.from} ${e.kind} ${e.to}`;
const sameLine = (a, b) => a.from === b.from && a.to === b.to && a.kind === b.kind;

/** Every pair of pieces of two different lines. */
function* pairs(L) {
  const lines = L.edges.map((e) => ({ e, segs: segmentsOf(e.points) }));
  for (let i = 0; i < lines.length; i++) for (let j = i + 1; j < lines.length; j++) {
    if (sameLine(lines[i].e, lines[j].e)) continue;
    for (const p of lines[i].segs) for (const q of lines[j].segs) yield { a: lines[i].e, b: lines[j].e, p, q };
  }
}

/** Lines that run on top of, or too close beside, another for more than a few pixels. */
function crowded(L) {
  const out = [];
  for (const { a, b, p, q } of pairs(L)) {
    if (p.h !== q.h) continue;
    const along = Math.min(p.b, q.b) - Math.max(p.a, q.a), gap = Math.abs(p.c - q.c);
    if (along <= 4 || gap > LINE_GAP - 1.5 || (sameFan(a, b) && gap < 0.6)) continue;
    out.push(`${name(a)} and ${name(b)}: ${Math.round(along)}px long, ${Math.round(gap)}px apart`);
  }
  return out;
}

function crossings(L) {
  let n = 0;
  for (const { a, b, p, q } of pairs(L)) {
    if (p.h !== q.h && !sameFan(a, b) && q.c > p.a + 1 && q.c < p.b - 1 && p.c > q.a + 1 && p.c < q.b - 1) n++;
  }
  return n;
}

/** Labels that another line runs through. */
function struck(L) {
  const out = [];
  for (const e of L.edges) {
    if (!e.labelPos) continue;
    const [x, y] = e.labelPos, w = e.labelBox.w / 2 - 3, h = e.labelBox.h / 2 - 3;
    for (const o of L.edges) {
      // lines into one shape may merge before the label when there is no other room
      if (sameLine(o, e) || (o.to === e.to && o.kind === e.kind)) continue;
      for (const s of segmentsOf(o.points)) {
        const hit = s.h ? Math.abs(s.c - y) < h && s.b > x - w && s.a < x + w : Math.abs(s.c - x) < w && s.b > y - h && s.a < y + h;
        if (hit) out.push(`${name(o)} runs through "${e.label || e.context}" on ${name(e)}`);
      }
    }
  }
  return out;
}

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
    assert.deepEqual(crowded(L), []);
    assert.deepEqual(struck(L), []);
    assert.deepEqual(hidden(L), []);
  });
}

test('the collapsed view untangles a big diagram', () => {
  const L = layout(parse(fs.readFileSync(path.join(root, BIG), 'utf8')), { collapsed: true });
  assert.ok(crossings(L) <= 2, `${crossings(L)} crossings`);
});

test('the busiest example stays readable', () => {
  const L = layout(parse(fs.readFileSync(path.join(root, 'conformance/valid/15-claude-code.amn'), 'utf8')));
  assert.ok(crossings(L) <= 8, `${crossings(L)} crossings`);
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
