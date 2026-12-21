import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse, lint, hasErrors } from '../src/index.js';

/** Rule ids found for AMN text. @param {string} text */
// W14 (tool with no provider) is tested on its own; most tests declare bare tools.
const rules = (text, keepW14 = false) => lint(parse(text)).map((f) => f.rule).filter((r) => keepW14 || r !== 'W14');
const M = 'models { model m "M" }';

describe('lint', () => {
  test('a clean flow has no findings', () => {
    assert.deepEqual(rules(`amn flow\n${M}\nstart api\nagent a "A" on m\nstart -> a -> end returned`), []);
  });

  test('W1: schema essentials', () => {
    const f = lint({
      amn: '0.2',
      views: [{ type: 'sketch' }],
      elements: [
        { id: 's', kind: 'start' },
        { id: 'e', kind: 'end', outcome: 'won' },
        { id: 'v', kind: 'environment', env: 'moon', egress: 'some' },
        { id: 't', kind: 'tool', side: 'maybe', in: 'nowhere' },
        { id: 'x', kind: 'error' },
        { id: 'bad id', kind: 'agent', badge: 'm' },
      ],
      connectors: [{ from: 's', to: 'e', kind: 'teleport', cardinality: 0, mode: 'fast' }],
      run: { steps: [{ from: 'ghost', status: 'meh' }] },
    });
    assert.ok(f.every((x) => ['W1', 'W4', 'W14'].includes(x.rule)));
    assert.ok(hasErrors(f));
    const msgs = f.map((x) => x.message).join('\n');
    for (const s of ['"amn" must be', 'unknown view', 'needs "trigger"', '"outcome": "won"', '"env": "moon"', '"egress"', '"side"', '"in": "nowhere"', 'needs "attachedTo"', 'not a valid identifier', 'unknown connector kind', '"cardinality"', '"mode"', '"from": "ghost"', '"status"']) {
      assert.ok(msgs.includes(s), `expected a message about ${s}`);
    }
    assert.deepEqual(lint(/** @type {any} */ (null)).map((x) => x.rule), ['W1']);
  });

  test('W1: profile kinds need a listed prefix and a core extends', () => {
    const base = { amn: '0.1', connectors: [] };
    assert.deepEqual(lint({ ...base, profiles: [{ prefix: 'x' }], elements: [{ id: 'a', kind: 'x:y', extends: 'knowledge' }] }), []);
    assert.deepEqual(lint({ ...base, profiles: [{ prefix: 'x' }], elements: [{ id: 'a', kind: 'x:y', extends: 'knowledge-source' }] }), []);
    assert.equal(lint({ ...base, profiles: [{ prefix: 'x' }], elements: [{ id: 'a', kind: 'x:y', extends: 'thing' }] })[0].rule, 'W1');
  });

  test('profile kinds act as their extends kind', () => {
    const text = `amn structure\nprofile p\n${M}\np:bot b "B" extends=agent on m\np:res r "R" extends=knowledge\nb ..> r`;
    // b behaves as an agent (runs-on is fine, no W10), r as context (b ..> r is a write).
    assert.deepEqual(rules(text), []);
  });

  test('W2: connector endpoints', () => {
    assert.deepEqual(rules(`amn structure\n${M}\nagent a "A" on m\nprompt p "P"\ntool t "T" side=read\nt => a\na ~> p\np ..> t\nagent b "B" on m produces p`), ['W2', 'W2', 'W2', 'W2']);
    assert.deepEqual(rules(`amn structure\n${M}\nguardrail g "G" on m\nevaluator e "E" on m\ntool t "T" side=read\ng ~> t\ne ~> t`), []);
  });

  test('W3: parent field and delegates count together', () => {
    const base = `amn structure\n${M}\nagent a "A" on m\nagent b "B" on m`;
    assert.deepEqual(rules(`${base}\nsubagent s "S" on m parent=a`), []);
    assert.deepEqual(rules(`${base}\nsubagent s "S" on m parent=a\na => s`), []);
    assert.deepEqual(rules(`${base}\nsubagent s "S" on m parent=a\nb => s`), ['W3']);
  });

  test('W4: only for flow views; error events and message-only humans', () => {
    assert.deepEqual(rules(`amn structure\n${M}\nagent a "A" on m`), []);
    assert.deepEqual(rules(`amn flow\n${M}\nagent a "A" on m`), ['W4', 'W4', 'W4']);
    const ok = `amn flow\n${M}\nstart api\nagent a "A" on m\nagent fix "Fix" on m\nhuman h "Ops"\nerror boom at a\nstart -> a -> end returned\nboom -> fix -> end failed\na --> h`;
    assert.deepEqual(rules(ok), []);
    assert.deepEqual(rules(`${ok}\nhuman lonely "Nobody"`), ['W4']);
  });

  test('W5: a join, or each branch with its own end', () => {
    const head = `amn flow\n${M}\nstart api\nagent a "A" on m\nagent b "B" on m\nparallel p "P"\nstart -> p\np -> a\np -> b`;
    assert.deepEqual(rules(`${head}\nparallel j "J"\na, b -> j -> end returned`), []);
    assert.deepEqual(rules(`${head}\na -> end returned\nb -> end failed`), []);
    assert.deepEqual(rules(`${head}\na, b -> end returned`), ['W5']);
    assert.deepEqual(rules(`${head}\na -> end returned`), ['W5'], 'branch b never ends');
  });

  test('W6: one unlabeled branch counts as approved; labels are case-insensitive', () => {
    const head = `amn flow\n${M}\nstart api\nagent a "A" on m\nstart -> a -> approval ok "OK"`;
    assert.deepEqual(rules(`${head}\nok -> end returned\nok -> end failed : Declined`), []);
    assert.deepEqual(rules(`${head}\nok -> end returned\nok -> end failed`), ['W6']);
    assert.deepEqual(rules(`${head} timeout=1h\nok -> end returned : APPROVED\nok -> end failed : Deny\nok -> end silent : Timed out`), []);
  });

  test('W7: in must name a container', () => {
    const f = lint({ amn: '0.1', elements: [{ id: 'g', kind: 'group' }, { id: 'h', kind: 'group', in: 'g' }, { id: 'x', kind: 'decision', in: 'h' }], connectors: [] });
    assert.deepEqual(f, []);
  });

  test('W8: crossings toward write tools need an upstream guardrail or approval', () => {
    const head = `amn flow\n${M}\nstart api\nenv sandbox box { agent a "A" on m }\nmcp srv "S" tools look(read), send(write)`;
    assert.deepEqual(rules(`${head}\nstart -> a -> end returned\na ~> srv`), ['W8'], 'mcp server takes its strongest tool side');
    assert.deepEqual(rules(`${head}\nstart -> a -> end returned\na ~> srv.look`), []);
    assert.deepEqual(rules(`${head}\nstart -> guardrail g "G" on m -> a -> end returned\na ~> srv.send`), []);
    assert.deepEqual(rules(`amn flow\n${M}\nstart api\nenv sandbox box { agent a "A" on m; tool t "T" side=write }\nstart -> a -> end returned\na ~> t`), [], 'no crossing');
  });

  test('W13: hooks and deterministic elements do not run on a model', () => {
    assert.deepEqual(rules(`amn structure\n${M}\nguardrail g "G" deterministic=true on m`), ['W13']);
    assert.ok(rules(`amn structure\n${M}\nagent a "A" on m\nhook h "H" event=pre-tool`).includes('W1'));
    assert.deepEqual(rules(`amn structure\n${M}\nagent a "A" on m\nhook h "H" at a event=pre-tool effect=block`), []);
  });

  test('W14: every tool says what provides it', () => {
    const r = rules(`amn structure\n${M}\nagent a "A" on m\ntool t "T"\ntool b "B" provider=builtin\ntool c "C" provider=api\nsystem s "S"\ntool d "D" provider=api system=s\nmcp x "X" tools y(read)\na ~> t\na ~> b\na ~> c\na ~> d\na ~> x.y`, true);
    assert.deepEqual(r.filter((x) => x === 'W14'), ['W14', 'W14']);
  });

  test('W12: inferred source of an irreversible invoke', () => {
    assert.deepEqual(rules(`amn structure\n${M}\nagent a "A" on m inferred=true\ntool t "T" side=irreversible\ntool u "U" side=write\na ~> t\na ~> u`), ['W12']);
  });

  test('W10 accepts a badge or model field', () => {
    assert.deepEqual(rules('amn structure\nagent a "A" badge=M\nmodelcall c "C" model=x'), []);
  });

  test('findings are sorted by rule, then element, then connector', () => {
    const f = lint(parse('amn structure\ntool t "T" provider=builtin\nagent a "A" loop\nsubagent s "S"\na ~> s\nt ~> a'));
    assert.deepEqual(f.map((x) => [x.rule, x.element ?? x.connector]), [
      ['W2', 0], ['W2', 1], ['W3', 's'], ['W9', 't'], ['W10', 'a'], ['W10', 's'], ['W11', 'a'],
    ]);
  });
});
