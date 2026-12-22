// The collapsed view: what an agent works with becomes rows in its box. The
// rule that matters is that nothing the exploded view states goes missing.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from '../src/parse.js';
import { bigReason, layout, render } from '../src/render/index.js';
import { toDrawio } from '../src/drawio.js';
import { main } from '../src/cli.js';
import { checkXml } from './helpers.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.resolve(here, '../../../conformance/valid');
const BIG = path.join(here, 'data', 'product-launch.amn');
const files = [...fs.readdirSync(dir).filter((f) => f.endsWith('.amn')).sort().map((f) => path.join(dir, f)), BIG];
const load = (f) => parse(fs.readFileSync(f, 'utf8'));
const rowsOf = (L, id) => L.nodes[id].m.rows || [];
const collapsed = (text) => layout(parse(text), { collapsed: true });

for (const f of files) {
  test(`collapsed ${path.basename(f)}: every element and line is still stated`, () => {
    const model = load(f), open = layout(model), L = layout(model, { collapsed: true });
    const rows = Object.values(L.nodes).flatMap((n) => (n.m.rows || []).map((r) => ({ ...r, agent: n.id })));
    const stated = new Set([...Object.keys(L.nodes), ...rows.flatMap((r) => [r.id, ...r.targets])]);
    for (const id of Object.keys(open.nodes)) assert.ok(stated.has(id), `${id} is missing`);
    const lines = new Set(L.edges.map((e) => `${e.from}>${e.to}`));
    for (const e of open.edges) {
      const inRow = rows.some((r) => (r.id === e.to && r.agent === e.from) || (r.id === e.from && (r.agent === e.to || r.targets.includes(e.to))) || (r.id === e.to && r.targets.includes(e.from)));
      const at = (id) => (L.nodes[id] ? [id] : rows.filter((r) => r.id === id || r.targets.includes(id)).map((r) => r.agent));
      const drawn = at(e.from).some((a) => at(e.to).some((b) => lines.has(`${a}>${b}`)));
      assert.ok(inRow || drawn, `${e.from} ${e.kind} ${e.to} is missing`);
    }
    const svg = render(model, { collapsed: true });
    checkXml(svg);
    for (const r of rows) assert.ok(svg.includes(`data-id="${r.id}"`), r.id);
  });
}

test('the exploded view is the default', () => {
  const model = load(path.join(dir, '15-claude-code.amn'));
  assert.equal(render(model), render(model, { collapsed: false }));
  assert.doesNotMatch(render(model), /amn-row|data-collapsed/);
  assert.match(render(model, { collapsed: true }), /data-collapsed="true"/);
});

const HEAD = 'amn\n  env vendor-hosted here "Here" {\n    agent a "A"\n    agent b "B"\n';

test('a store one agent uses is named on the row; a shared one keeps its shape and its lines', () => {
  const own = collapsed(`${HEAD}    tool t "T" side=write provider=own-code\n    store s "Notes" type=memory scope=user\n  }\n  a => b\n  a ~> t\n  t ..> s\n`);
  assert.equal(own.nodes.s, undefined);
  assert.match(rowsOf(own, 'a')[0].text, /^T → Notes \(.*user.*\)$/);
  const shared = collapsed(`${HEAD}    tool t "T" side=write provider=own-code\n    tool u "U" side=read provider=own-code\n    store s "Notes" type=files\n  }\n  a => b\n  a ~> t\n  b ~> u\n  t ..> s\n  s ..> u\n`);
  assert.ok(shared.nodes.s);
  assert.equal(rowsOf(shared, 'a')[0].text, 'T');
  assert.ok(shared.edges.some((e) => e.from === 'a' && e.to === 's'));
});

test('a tool in another environment keeps its shape', () => {
  const L = collapsed(`${HEAD}  }\n  env third-party "Out" {\n    tool t "T" side=irreversible provider=api\n  }\n  a => b\n  a ~> t\n`);
  assert.ok(L.nodes.t);
  assert.equal(rowsOf(L, 'a').length, 0);
});

test('shared tools say how many agents use them, and rows keep order numbers and marks', () => {
  const L = collapsed(`${HEAD}    tool t "T" side=read provider=builtin untrusted=true\n    tool u "U" side=read provider=builtin\n  }\n  a => b\n  a ~>[order=1] t\n  a ~>[order=2] u\n  b ~> t\n`);
  const [t, u] = rowsOf(L, 'a');
  assert.match(t.small, /used by 2/);
  assert.deepEqual([t.order, u.order], [[1], [2]]);
  assert.equal(t.untrusted, true);
  assert.equal(rowsOf(L, 'b')[0].id, 't');
});

test('run steps land on rows', () => {
  const model = load(path.join(dir, '11-run.amn'));
  const drawn = (o) => [...render(model, { view: 'run', legend: false, ...o }).matchAll(/data-step="(\d+)"/g)].map((m) => m[1]).sort();
  assert.ok(drawn({}).length);
  assert.deepEqual([...new Set(drawn({ collapsed: true }))], [...new Set(drawn({}))]);
});

test('the key explains the symbols and arrows on rows', () => {
  const svg = render(load(path.join(dir, '15-claude-code.amn')), { collapsed: true });
  for (const t of ['Skill', 'Tool: runs code', 'In a list: reads from, writes to']) assert.ok(svg.includes(`>${t}<`), t);
});

test('row text is escaped', () => {
  const src = `${HEAD}    tool t "<img src=x>" side=read provider=builtin\n  }\n  a => b\n  a ~> t\n`;
  assert.doesNotMatch(render(parse(src), { collapsed: true }), /<img/);
  assert.doesNotMatch(toDrawio(parse(src), { collapsed: true }), /<img|&lt;img/);
});

test('draw.io gets the rows, inside their agent', () => {
  const model = load(path.join(dir, '15-claude-code.amn'));
  const xml = toDrawio(model, { collapsed: true });
  for (const r of rowsOf(layout(model, { collapsed: true }), 'claude')) assert.ok(xml.includes(r.lines[0].replace('&', '&amp;amp;')), r.text);
  assert.ok(!toDrawio(model).includes('In a list'));
});

test('a big model suggests the collapsed view, unless a view was chosen', async () => {
  assert.equal(bigReason(load(path.join(dir, '01-support-agent.amn'))), '');
  assert.match(bigReason(load(BIG)), /^\d+ elements$/);
  const err = async (...args) => {
    let e = '';
    assert.equal(await main(['render', BIG, ...args], { out: () => {}, err: (s) => { e += s; } }), 0);
    return e;
  };
  assert.match(await err(), /--view collapsed may be easier/);
  assert.equal(await err('--view', 'collapsed'), '');
  assert.equal(await err('--view', 'exploded'), '');
});
