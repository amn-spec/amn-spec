import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from '../src/parse.js';
import { render, layout } from '../src/render/index.js';
import { legendItems } from '../src/render/legend.js';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'conformance', 'valid');
const fixtures = fs.readdirSync(dir).filter((f) => f.endsWith('.amn')).sort();

for (const f of fixtures) {
  test(`every diagram has a key: ${f}`, () => {
    const model = parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    for (const view of ['diagram', 'run']) {
      const svg = render(model, { view });
      assert.match(svg, /class="amn-legend"/, `${view} has a legend`);
      const items = (svg.match(/class="amn-legend-item"/g) || []).length;
      assert.ok(items > 0, 'legend lists items');
      const L = layout(model, { view });
      assert.equal(items, legendItems(L).length);
    }
  });
}

test('legend lists only what the diagram uses', () => {
  const model = parse('amn\n  models { model m "M" }\n  start human "Ask"\n  agent a "A" on m\n  tool t "T" side=read\n  start -> a\n  a ~> t\n  a -> end returned\n');
  const labels = legendItems(layout(model)).map((i) => i.label);
  assert.ok(labels.includes('Agent'));
  assert.ok(labels.includes('Tool'));
  assert.ok(labels.includes('Start: by a person'));
  assert.ok(labels.includes('End: result returned'));
  assert.ok(labels.includes('Calls'));
  assert.ok(!labels.includes('Agent run by a delegate'));
  assert.ok(!labels.includes('Delegate: waits for result'));
});

test('legend can be turned off and grows the canvas when on', () => {
  const model = parse('amn\n  start api "Go"\n  agent a "A"\n  start -> a -> end returned\n');
  const off = render(model, { legend: false });
  const on = render(model);
  assert.doesNotMatch(off, /amn-legend/);
  const h = (s) => Number(s.match(/viewBox="0 0 \S+ (\S+)"/)[1]);
  assert.ok(h(on) > h(off));
});

test('key is never more than 4 rows deep; extra entries add columns', async () => {
  const { readFileSync, readdirSync } = await import('node:fs');
  const dir = new URL('../../../conformance/valid/', import.meta.url);
  for (const f of readdirSync(dir).filter((n) => n.endsWith('.json') && !n.endsWith('.lint.json'))) {
    const model = JSON.parse(readFileSync(new URL(f, dir), 'utf8'));
    const svg = render(model);
    const ys = new Set([...svg.matchAll(/y="([\d.]+)" class="el">[^<]*<\/text><\/g>/g)].map((m) => m[1]));
    assert.ok(ys.size <= 4, `${f}: key has ${ys.size} rows`);
  }
});

test('store and tool types get their own key entries', () => {
  const model = parse('amn\n  models { model m "M" }\n  start human "Ask"\n  agent a "A" on m reads store:notes, store:kb, store:db\n' +
    '  store notes "Notes" type=memory\n  store kb "Docs" type=knowledge\n  store db "Orders" type=database\n' +
    '  tool run "Run" type=code side=write provider=builtin\n  tool web "Browse" type=computer side=write provider=builtin\n' +
    '  start -> a\n  a ~> run\n  a ~> web\n  a -> end returned\n');
  const labels = legendItems(layout(model)).map((i) => i.label);
  for (const want of ["Store: the agent's own memory", 'Store: knowledge base it searches', 'Store: memory or data',
    'Tool: runs code', 'Tool: drives a screen (computer use)']) assert.ok(labels.includes(want), want);
  assert.ok(!labels.includes('Tool'), 'no plain tool entry when every tool has a type');
});
