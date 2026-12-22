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
    const edges = out.split('\n').filter((l) => /^\s+\S+ (-->|==>|-\.->|<-\.->|-\.-|--o)/.test(l)).length;
    for (const m of out.matchAll(/linkStyle (\d+)/g)) assert.ok(Number(m[1]) < edges, 'linkStyle index in range');
    assert.doesNotMatch(out, /^\s+end[("[]/m, 'reserved word end is never a node id');
  });
}

test('mcp tools collapse into their server and label the edge', () => {
  const out = toMermaid(parse('amn\n  agent a "A"\n  mcp s "S" tools t(write)\n  a ~> s.t\n'));
  assert.match(out, /a -->\|"t"\| s/);
  assert.doesNotMatch(out, /s_t/);
});

test('models show as "on <model>" in the label, with no lines to them', () => {
  const out = toMermaid(parse('amn\n  models { model m "Opus" }\n  agent a "A" on m\n'));
  assert.match(out, /on Opus/);
  assert.doesNotMatch(out, /a -\.-> m|a --- m/);
});

test('delegated agents are dashed and handoffs are labelled', () => {
  const out = toMermaid(parse('amn\n  agent a "A"; agent b "B"\n  a =>> b\n'));
  assert.match(out, /class b delegated|class .*\bb\b.* delegated/);
  assert.match(out, /handoff/);
});

test('mermaid export carries a key of the symbols used', () => {
  const out = toMermaid(parse('amn\n  models { model m "M" }\n  start api "Go"\n  agent a "A" on m\n  start -> a -> end returned\n'));
  assert.match(out, /subgraph amn_key\["Key: AMN symbols used here"\]/);
  assert.match(out, /amn_key_\d+\("Agent"\)/);
  assert.match(out, /solid arrow: then/);
  assert.doesNotMatch(out, /"Hook"/);
  assert.doesNotMatch(toMermaid(parse('amn\n  agent a "A"\n'), { legend: false }), /amn_key/);
});

test('untrusted input, loop limits and context show in labels and the key', () => {
  const out = toMermaid(parse('amn\n  start event mail "Mail" untrusted=true\n  agent a "A" loop max=30 budget=$5\n  agent b "B"\n  mail -> a\n  a =>[context=brief] b\n'));
  assert.match(out, /⚠ Mail/);
  assert.match(out, /↻ max 30, \$5/);
  assert.match(out, /"brief only"/);
  assert.match(out, /⚠ before a name/);
});

test('any tool or MCP server that names a system is linked to it', () => {
  const out = toMermaid(parse('amn\n  agent a "A"\n  system s "CRM"\n  tool t "Look up" side=read provider=builtin system=s\n  mcp x "X" system=s tools find(read)\n  a ~> t\n  a ~> x.find\n'));
  assert.match(out, /^ {2}t --> s$/m);
  assert.match(out, /^ {2}x --> s$/m);
});

test('a model gateway is linked to the users of the model and to the model', () => {
  const out = toMermaid(parse('amn\n  models { model m "GPT" gateway=g }\n  agent a "A" on m\n  gateway g "Trust layer"\n'));
  assert.match(out, /^ {2}a --> g$/m);
  assert.match(out, /^ {2}g --> m$/m);
  const boxed = toMermaid(parse('amn\n  models { model m "GPT" gateway=g }\n  env vendor-hosted o "Org" {\n    agent a "A" on m\n    gateway g "Trust layer"\n  }\n'));
  assert.match(boxed.split('amn_model_layer[')[1].split('end')[0], /Trust layer<br\/>runs in Org/);
});

test('a box marked deterministic shows the square on its title and in the key', () => {
  const out = toMermaid(parse('amn\n  env self-hosted d "Driver" deterministic=true {\n    agent a "A"\n  }\n'));
  assert.match(out, /■ Driver/);
  assert.match(out, /■ on a box: plain code runs the steps inside/);
  assert.doesNotMatch(out, /■ before a name/);
});

test('turn and spend caps show on an agent and on a box title', () => {
  const out = toMermaid(parse('amn\n  env self-hosted d "Driver" budget=$10 {\n    agent a "A" max-turns=20 budget="200k tokens"\n  }\n'));
  assert.match(out, /A<br\/>max 20 turns · 200k tokens/);
  assert.match(out, /Driver · self-hosted · max \$10 in total/);
});

test('order numbers show in labels and the key', () => {
  const out = toMermaid(parse('amn\n  agent a "A"\n  agent b "B"\n  a =>[order=1] b\n  a ->[order=2] end returned\n'));
  assert.match(out, /\|"step 1"\|/);
  assert.match(out, /\|"step 2"\|/);
  assert.match(out, /intended order; same number, same time/);
});

test('markup in labels and a hostile title stay text', () => {
  const out = toMermaid({
    amn: '0.2', meta: { title: 'x\rconfig:\r  securityLevel: loose' }, connectors: [],
    elements: [{ id: 'a', kind: 'agent', label: '<img src=x onerror=alert(1)>' }],
  });
  assert.doesNotMatch(out, /<img/);
  assert.match(out, /#lt;img src=x/);
  assert.match(out, /^---\ntitle: "x config: {3}securityLevel: loose"\n---\n/);
  assert.match(toMermaid({ amn: '0.2', meta: { title: 'Refunds: v2' }, elements: [], connectors: [] }), /^---\ntitle: "Refunds: v2"\n---\n/);
});
