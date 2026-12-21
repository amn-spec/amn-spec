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
    const out = roundTrip(`amn flow "T"
models { model m "M" }
start human "Hi" via chat
env sandbox box "Box" egress=none {
  agent a "A" on m loop max=2 reads prompt:p writes memory:mem scope=user
}
start -> a -> end returned : done`);
    assert.equal(out, `amn flow "T"
  models { model m "M" }
  start human "Hi" via chat
  env sandbox box "Box" egress=none {
    agent a "A" on m loop max=2
      reads prompt:p
      writes memory:mem scope=user
  }
  start -> a
  a -> end returned : done
`);
  });

  test('round-trips tricky constructs', () => {
    roundTrip(`amn run
profile x "1"
models { model a "A"; model b "B"; router r "R" on a, b }
start api s1 "S"
start api
x:thing t "T" extends=tool side=read
agent ag "Agent" on r reads x-ctx, skill:sk produces artifact:out
prompt x-ctx "Ctx" version="4"
group g "G" { subagent sub "Sub" parent=ag on b }
error "Oops" at ag
wait timer w "Wait"
s1 -> ag
ag =>[*, async] sub : "has ; semicolon"
sub <= ag
ag ~> t
sub ..> x-ctx
x-ctx ..> sub
ag -> end failed "F" code=7
ag -> end failed
step s1 -> ag "go" status=ok
step ag "think"`);
  });

  test('JSON that text cannot order exactly still prints to valid text with every connector', () => {
    const m = {
      amn: '0.1',
      views: [{ type: 'structure' }],
      elements: [
        { id: 'box', kind: 'environment', env: 'sandbox' },
        { id: 'a', kind: 'agent' },
        { id: 'b', kind: 'agent', in: 'box' },
        { id: 'm', kind: 'model' },
        { id: 'k', kind: 'memory', label: 'k' },
      ],
      connectors: [
        { from: 'a', to: 'b', kind: 'delegate' },
        { from: 'b', to: 'k', kind: 'read-write' },
        { from: 'a', to: 'm', kind: 'runs-on' },
      ],
    };
    const back = parse(print(m));
    assert.deepEqual(new Set(back.elements.map((e) => JSON.stringify(e))), new Set(m.elements.map((e) => JSON.stringify(e))));
    assert.equal(back.connectors.length, 3);
    for (const c of m.connectors) assert.ok(back.connectors.some((x) => x.from === c.from && x.to === c.to && x.kind === c.kind));
  });

  test('quotes values that would read back differently', () => {
    const out = print({
      amn: '0.1',
      views: [{ type: 'flow' }],
      elements: [{ id: 'a', kind: 'agent', label: 'Say "hi"', v: '42', t: 'true', s: 'two words', ok: 'kebab-case', n: 1.5, b: false }],
      connectors: [],
    });
    assert.match(out, /agent a "Say \\"hi\\"" v="42" t="true" s="two words" ok=kebab-case n=1.5 b=false/);
  });

  test('elements that have no text form become comments, not errors', () => {
    const out = print({ amn: '0.1', elements: [{ id: 'w', kind: 'wizard' }, { id: 'e', kind: 'end', outcome: 'returned' }], connectors: [] });
    assert.match(out, /# element 'w'/);
    assert.match(out, /# end event 'e'/);
    parse(out);
  });

  test('rejects non-objects', () => {
    assert.throws(() => print(/** @type {any} */ (null)), TypeError);
  });
});
