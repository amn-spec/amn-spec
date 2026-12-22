import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse, print } from '../src/index.js';

/** @param {string} text */
const roundTrip = (text) => {
  const m = parse(text);
  const out = print(m);
  assert.deepEqual(parse(out), m, out);
  return out;
};

describe('print', () => {
  test('canonical layout: models block, nested containers, clauses, inline ends', () => {
    const out = roundTrip(`amn "T"
models { model m "M" }
start human "Hi" via chat
env sandbox box "Box" egress=none {
  agent a "A" on m loop max=2 reads prompt:p writes store:mem scope=user
}
start -> a -> end returned : done`);
    assert.equal(out, `amn "T"
  models { model m "M" }
  start human "Hi" via chat
  env sandbox box "Box" egress=none {
    agent a "A" on m loop max=2
      reads prompt:p
      writes store:mem scope=user
  }
  start -> a
  a -> end returned : done
`);
  });

  test('round-trips tricky constructs', () => {
    roundTrip(`amn run
models { model a "A"; model b "B" }
start api s1 "S"
start api
tool t "T" side=read provider=builtin untrusted=true
agent ag "Agent" on a, b loop max=30 budget=$5 reads x-ctx, skill:sk writes artifact:out
prompt x-ctx "Ctx" version="4"
env third-party { agent sub "Sub" on b }
env g "G" trust=untrusted { tool u "U" side=write provider=custom }
gate chk "Check" by=code
hook h "Hook" at ag event=pre-tool effect=block
s1 -> ag
ag =>[*, async] sub : "has ; semicolon"
ag =>> sub
ag =>[3] sub
ag =>[context=brief] sub
ag =>>[2, async, context=full, order=1] sub
ag ~>[order=2] t
ag ->[order=3] chk : numbered
sub ..> x-ctx
x-ctx ..> sub
ag -> chk -> end failed "F" code=7
ag -> end failed
step s1 -> ag "go" status=ok
step ag "think"`);
  });

  test('JSON that text cannot order exactly still prints to valid text with every connector', () => {
    const m = {
      amn: '0.2',
      elements: [
        { id: 'box', kind: 'environment', env: 'sandbox' },
        { id: 'a', kind: 'agent' },
        { id: 'b', kind: 'agent', in: 'box' },
        { id: 'm', kind: 'model' },
        { id: 'c', kind: 'agent', model: 'm' },
        { id: 'k', kind: 'store', label: 'k' },
      ],
      connectors: [
        { from: 'a', to: 'b', kind: 'delegate' },
        { from: 'b', to: 'k', kind: 'read-write' },
        { from: 'c', to: 'a', kind: 'delegate', returns: false },
      ],
    };
    const back = parse(print(m));
    assert.deepEqual(new Set(back.elements.map((e) => JSON.stringify(e))), new Set(m.elements.map((e) => JSON.stringify(e))));
    assert.equal(back.connectors.length, 3);
    for (const c of m.connectors) assert.ok(back.connectors.some((x) => x.from === c.from && x.to === c.to && x.kind === c.kind));
  });

  test('quotes values that would read back differently', () => {
    const out = print({
      amn: '0.2',
      elements: [{ id: 'a', kind: 'agent', label: 'Say "hi"', v: '42', t: 'true', s: 'two words', ok: 'kebab-case', n: 1.5, b: false }],
      connectors: [],
    });
    assert.match(out, /agent a "Say \\"hi\\"" v="42" t="true" s="two words" ok=kebab-case n=1.5 b=false/);
  });

  test('elements that have no text form become comments, not errors', () => {
    const out = print({ amn: '0.2', elements: [{ id: 'w', kind: 'wizard' }, { id: 'e', kind: 'end', outcome: 'returned' }], connectors: [] });
    assert.match(out, /# element 'w'/);
    assert.match(out, /# end event 'e'/);
    parse(out);
  });

  test('rejects non-objects', () => {
    assert.throws(() => print(/** @type {any} */ (null)), TypeError);
  });
});

test('an agent keeps its own caps apart from its loop limits', () => {
  const m = parse('amn\n  env sandbox box "Box" max-turns=90 budget=$10 {\n    agent a "A" max-turns=20 budget="200k tokens" loop max=3 budget=$2\n  }\n');
  const a = m.elements.find((e) => e.id === 'a');
  assert.deepEqual([a.maxTurns, a.budget, a.loop], [20, '200k tokens', { max: 3, budget: '$2' }]);
  assert.deepEqual(parse(print(m)), m);
});
