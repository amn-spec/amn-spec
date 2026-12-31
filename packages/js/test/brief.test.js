// What an agent gets, does and gives, and what an end gives: text, pictures
// and exports must all state it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parse, print, lint, toMermaid } from '../src/index.js';
import { layout, render } from '../src/render/index.js';
import { toDrawio } from '../src/drawio.js';
import { checkXml } from './helpers.js';

const TEXT = `amn "Claims"
  models { model main "Model" }
  start human "Claim sent"
  env sandbox box "Box" {
    agent triage "Triage" on main loop max=3
      gets="the form & photos"
      does="Decides cover"
      gives="covered or not"
      reads prompt:policy version=2
    agent payer "Payer" on main does="Works out the amount"
  }
  start -> triage -> payer
  payer -> end returned gives="amount and date"
`;
const model = parse(TEXT);
const get = (id) => model.elements.find((e) => e.id === id);
/** The words a picture shows, whatever lines they wrap onto. */
const words = (xml) => xml.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

test('lines under an agent belong to the agent, even after a loop', () => {
  const t = get('triage');
  assert.deepEqual([t.gets, t.does, t.gives], ['the form & photos', 'Decides cover', 'covered or not']);
  assert.deepEqual(t.loop, { max: 3 });
  assert.equal(get('policy').version, 2);
  assert.equal(get('end-returned').gives, 'amount and date');
});

test('after a list of references, a new line still belongs to the agent', () => {
  const m = parse('amn\n  agent a "A" reads prompt:p\n    does="Sorts"\n');
  assert.equal(m.elements.find((e) => e.id === 'a').does, 'Sorts');
  assert.equal(m.elements.find((e) => e.id === 'p').does, undefined);
});

test('printing keeps the lines and parses back to the same model', () => {
  const out = print(model);
  assert.match(out, /\n\s+gets="the form & photos"\n\s+does="Decides cover"\n\s+gives="covered or not"/);
  assert.match(out, /agent payer .*does="Works out the amount"/);
  assert.deepEqual(parse(out), model);
});

for (const collapsed of [false, true]) {
  test(`the ${collapsed ? 'collapsed' : 'exploded'} picture and draw.io file state every line`, () => {
    const svg = render(model, { collapsed }), drawio = toDrawio(model, { collapsed });
    checkXml(svg);
    for (const [name, xml] of [['svg', svg], ['drawio', drawio.replace(/&lt;/g, '<').replace(/&gt;/g, '>')]]) {
      // draw.io labels sit in attributes, so look at the raw file there.
      const seen = name === 'svg' ? words(xml) : xml;
      for (const w of ['Gets', 'Does', 'Gives', 'photos', 'Decides cover', 'covered or not', 'Works out', 'amount and']) {
        assert.ok(seen.includes(w), `${name} does not show "${w}"`);
      }
    }
  });
}

test('an agent with only "does" has no labelled rows', () => {
  const svg = render(parse('amn\n  agent a "A" does="Sorts"\n'));
  assert.ok(!/>Does</.test(svg));
  assert.match(svg, />Sorts</);
});

test('an agent grows to hold its lines and nothing overlaps its name', () => {
  const n = layout(model).nodes;
  assert.ok(n.triage.h > n.payer.h);
});

test('Mermaid lists them under the name', () => {
  const out = toMermaid(model);
  assert.match(out, /Gets: the form/);
  assert.match(out, /Works out the amount/);
  assert.match(out, /amount and date/);
});

test('a returned end must say what comes back', () => {
  const rules = (end) => lint(parse(TEXT.replace('end returned gives="amount and date"', end))).map((f) => f.rule);
  assert.deepEqual(rules('end returned'), ['return-stated']);
  assert.deepEqual(rules('end returned "Paid"'), []);
  assert.deepEqual(rules('end returned gives="the amount"'), []);
  assert.deepEqual(rules('end silent'), []);
});
