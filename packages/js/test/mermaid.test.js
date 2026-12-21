import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from '../src/parse.js';
import { toMermaid } from '../src/mermaid.js';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'conformance', 'valid');
const fixtures = fs.readdirSync(dir).filter((f) => f.endsWith('.amn')).sort();

for (const f of fixtures) {
  test(`mermaid export: ${f}`, () => {
    const model = parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    const out = toMermaid(model);
    assert.match(out, /^(---\ntitle: .*\n---\n)?flowchart LR\n/);
    assert.equal(toMermaid(model), out, 'deterministic');
    const opens = (out.match(/^\s*subgraph /gm) || []).length;
    const closes = (out.match(/^\s*end$/gm) || []).length;
    assert.equal(opens, closes, 'balanced subgraphs');
    const edges = out.split('\n').filter((l) => /^\s+\S+ (-->|==>|-\.->|<-\.->|-\.-)/.test(l)).length;
    for (const m of out.matchAll(/linkStyle (\d+)/g)) assert.ok(Number(m[1]) < edges, 'linkStyle index in range');
    assert.doesNotMatch(out, /^\s+end[("[]/m, 'reserved word end is never a node id');
  });
}

test('mcp tools collapse into their server and label the edge', () => {
  const out = toMermaid(parse('amn flow\n  agent a "A"\n  mcp s "S" tools t(write)\n  a ~> s.t\n'));
  assert.match(out, /a -->\|"t"\| s/);
  assert.doesNotMatch(out, /s_t/);
});

test('structure view drops events and sequence lines', () => {
  const out = toMermaid(parse('amn flow\n  agent a "A"\n  start api "Go"\n  start -> a -> end returned\n'), { view: 'structure' });
  assert.doesNotMatch(out, /^\s+start|-->/m);
});
