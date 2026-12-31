import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { parse, lint, hasErrors, unguardedWrites } from '../src/index.js';

/** Rule names found for AMN text. tool-provider and environment-stated are tested on their own; most tests declare bare tools and agents. */
const rules = (text, keepProvider = false) => lint(parse(text)).map((f) => f.rule)
  .filter((r) => r !== 'environment-stated' && (keepProvider || r !== 'tool-provider'));
const M = 'models { model m "M" }';

describe('lint', () => {
  test('a clean flow has no findings', () => {
    assert.deepEqual(rules(`amn\n${M}\nstart api\nagent a "A" on m\nstart -> a -> end returned "Done"`), []);
  });

  test('invalid: schema essentials', () => {
    const f = lint({
      amn: '0.2',
      mode: 'replay',
      elements: [
        { id: 's', kind: 'start' },
        { id: 'e', kind: 'end', outcome: 'won' },
        { id: 'v', kind: 'environment', env: 'moon', trust: 'maybe' },
        { id: 't', kind: 'tool', side: 'maybe', in: 'nowhere' },
        { id: 'x', kind: 'orchestrator' },
        { id: 'h', kind: 'hook' },
        { id: 'g', kind: 'gate', by: 'magic' },
        { id: 'st', kind: 'store', type: 'vector' },
        { id: 'tt', kind: 'tool', type: 'robot', side: 'read', provider: 'custom' },
        { id: 'bad id', kind: 'agent', model: 'ghost' },
      ],
      connectors: [{ from: 's', to: 'e', kind: 'teleport', count: 0 }, { from: 's', to: 'e', kind: 'sequence', returns: false }],
      run: { steps: [{ from: 'ghost', status: 'meh' }] },
    });
    assert.ok(hasErrors(f));
    assert.ok(f.every((x) => ['invalid', 'flow-complete', 'gate-reject-path', 'tool-side-effect', 'tool-provider', 'model-stated', 'environment-stated', 'deterministic-no-model'].includes(x.rule)), JSON.stringify(f.map((x) => x.rule)));
    const msgs = f.filter((x) => x.rule === 'invalid').map((x) => x.message).join('\n');
    for (const s of ['"mode"', 'needs "trigger"', '"outcome"', '"env"', '"trust"', '"side"', '"in": "nowhere"', 'unknown kind "orchestrator"', 'needs "attachedTo"', '"by"', 'not a valid identifier', '"model": "ghost"', '"type": "vector"', '"type": "robot"', 'unknown connector kind', '"count"', 'belong on a delegate', '"from": "ghost"', '"status"']) {
      assert.ok(msgs.includes(s), `expected a message about ${s}`);
    }
    assert.deepEqual(lint(/** @type {any} */ (null)).map((x) => x.rule), ['invalid']);
    assert.deepEqual(lint({ amn: '0.1', elements: [], connectors: [] }).map((x) => x.rule).slice(0, 1), ['invalid']);
  });

  test('invalid: connector endpoints', () => {
    assert.deepEqual(rules(`amn\n${M}\nagent a "A" on m\nprompt p "P"\ntool t "T" side=read\nt => a\na ~> p\np ..> t`).filter((r) => r === 'invalid'), ['invalid', 'invalid', 'invalid']);
    assert.ok(!rules(`amn\n${M}\nagent a "A" on m\ngate g "G" by=model on m\ntool t "T" side=read\ng ~> t\na ..> store s "S"`).includes('invalid'));
  });

  test('invalid: model names a model; hooks attach to agents', () => {
    assert.ok(rules(`amn\n${M}\nagent a "A" on m\nagent b "B" model=a`).includes('invalid'));
    assert.ok(rules(`amn\n${M}\ntool t "T" side=read\nhook h "H" at t event=pre-tool`).includes('invalid'));
  });

  test('flow-complete: start, end, and reachability; people who only talk are fine', () => {
    assert.deepEqual(rules(`amn\n${M}\nagent a "A" on m`), ['flow-complete', 'flow-complete']);
    const ok = `amn\n${M}\nstart api\nagent a "A" on m\nhuman h "Ops"\nstart -> a -> end returned "Done"`;
    assert.deepEqual(rules(ok), []);
    assert.deepEqual(rules(`${ok}\nagent lost "Lost" on m`), ['flow-complete']);
    assert.deepEqual(rules(`${ok}\nagent w "Worker" on m\na => w`), [], 'delegates are reached through the delegate arrow');
  });

  test('gate-reject-path: approval gates need approved and rejected branches', () => {
    const head = `amn\n${M}\nstart api\nagent a "A" on m\nstart -> a -> gate ok "OK"`;
    assert.deepEqual(rules(`${head}\nok -> end returned "Done"\nok -> end failed : Declined`), []);
    assert.deepEqual(rules(`${head}\nok -> end returned "Done"\nok -> end failed`), ['gate-reject-path']);
    assert.deepEqual(rules(`${head} timeout=1h\nok -> end returned "Done" : APPROVED\nok -> end failed : Deny\nok -> end silent : Timed out`), []);
    assert.deepEqual(rules(`amn\n${M}\nstart api\nagent a "A" on m\nstart -> a -> gate c "Check" by=code -> end returned "Done"`), [], 'code gates need no reject branch');
  });

  test('unguarded-write: crossings toward write tools need a gate or a blocking hook', () => {
    const head = `amn\n${M}\nstart api\nenv sandbox box { agent a "A" on m }\nmcp srv "S" tools look(read), send(write)`;
    assert.deepEqual(rules(`${head}\nstart -> a -> end returned "Done"\na ~> srv`), ['unguarded-write'], 'mcp server takes its strongest tool side');
    assert.deepEqual(rules(`${head}\nstart -> a -> end returned "Done"\na ~> srv.look`), []);
    assert.deepEqual(rules(`${head}\nstart -> gate g "G" by=code -> a -> end returned "Done"\na ~> srv.send`), []);
    assert.deepEqual(rules(`${head}\nhook h "H" at a event=pre-tool effect=block\nstart -> a -> end returned "Done"\na ~> srv.send`), []);
    assert.deepEqual(rules(`amn\n${M}\nstart api\nenv sandbox box { agent a "A" on m; tool t "T" side=write }\nstart -> a -> end returned "Done"\na ~> t`), [], 'no crossing');
    const model = parse(`${head}\nstart -> a -> end returned "Done"\na ~> srv.send`);
    assert.deepEqual(unguardedWrites(model).map((x) => [x.from, x.to, x.side]), [['a', 'srv.send', 'write']]);
  });

  test('tools and MCP servers reach stores, artifacts and systems', () => {
    const head = `amn\n${M}\nstart api\nagent a "A" on m\nstart -> a -> end returned "Done"`;
    assert.deepEqual(rules(`${head}\ntool t "T" side=read provider=builtin reads store:s\na ~> t`, true), []);
    assert.deepEqual(rules(`${head}\ntool t "T" side=write provider=custom writes artifact:f readwrites store:s\na ~> t`, true), []);
    assert.deepEqual(rules(`${head}\nmcp x "X" tools find(read), save(write) readwrites store:s\na ~> x`, true), []);
    assert.deepEqual(rules(`${head}\nmcp x "X" tools find(read)\nstore s "S"\ns ..> x.find\na ~> x.find`, true), []);
    assert.deepEqual(rules(`${head}\nsystem crm "CRM"\ntool t "T" side=read provider=builtin system=crm\na ~> t`, true), []);
    assert.deepEqual(rules(`${head}\ntool t "T" side=read provider=builtin reads prompt:p\na ~> t`, true), ['invalid'], 'a prompt is given to an agent, not to a tool');
    assert.deepEqual(rules(`${head}\ntool t "T" side=read provider=builtin reads skill:k\na ~> t`, true), ['invalid']);
  });

  test('direct-store-write: agents and model calls change a store only through a tool', () => {
    const head = `amn\n${M}\nstart api\nagent a "A" on m\nstart -> a -> end returned "Done"`;
    assert.deepEqual(rules(`${head}\na ..> store s "S"`), ['direct-store-write']);
    assert.deepEqual(rules(`${head}\nagent b "B" on m readwrites store:s\na => b`), ['direct-store-write']);
    assert.deepEqual(rules(`amn\n${M}\nstart api\nmodelcall c "C" on m writes store:s\nstart -> c -> end returned "Done"`), ['direct-store-write']);
    assert.deepEqual(rules(`${head}\nstore s "S"\ns ..> a`), [], 'a direct read is context the agent was given');
    assert.deepEqual(rules(`${head}\na ..> artifact f "F"`), [], 'an artifact is what the agent produces');
    assert.deepEqual(rules(`${head}\nhuman h "Clerk" writes store:s`), [], 'a person needs no tool');
    const f = lint(parse(`${head}\na ..> store s "S"`))[0];
    assert.equal(f.severity, 'warning');
    assert.equal(f.connector, 2);
  });

  test('tool-side-effect and tool-provider', () => {
    assert.deepEqual(rules(`amn\n${M}\nstart api\nagent a "A" on m\nstart -> a -> end returned "Done"\ntool t "T" provider=builtin\na ~> t`), ['tool-side-effect']);
    const r = rules(`amn\n${M}\nstart api\nagent a "A" on m\nstart -> a -> end returned "Done"\ntool t "T" side=read\ntool b "B" side=read provider=builtin\ntool c "C" side=read provider=api\nsystem s "S"\ntool d "D" side=read provider=api system=s\nmcp x "X" tools y(read)\na ~> t\na ~> b\na ~> c\na ~> d\na ~> x.y`, true);
    assert.deepEqual(r, ['tool-provider', 'tool-provider']);
  });

  test('model-stated and deterministic-no-model', () => {
    assert.deepEqual(rules(`amn\n${M}\nstart api\nagent a "A"\nstart -> a -> end returned "Done"`), ['model-stated']);
    assert.deepEqual(rules(`amn\n${M}\nstart api\nagent a "A" on m\nstart -> a -> gate g "G" by=model -> end returned "Done"`), ['model-stated']);
    assert.deepEqual(rules(`amn\n${M}\nstart api\nagent a "A" on m\nstart -> a -> gate g "G" by=code on m -> end returned "Done"`), ['deterministic-no-model']);
    assert.deepEqual(rules(`amn\n${M}\nstart api\nagent a "A" on m\nhook h "H" at a event=pre-tool effect=block\nstart -> a -> end returned "Done"`), []);
  });

  test('environment-stated: every agent sits in a box that says what it is', () => {
    const where = (decl) => lint(parse(`amn\n${M}\nstart api\n${decl}\nstart -> a -> end returned "Done"`)).filter((f) => f.rule === 'environment-stated').map((f) => f.element);
    assert.deepEqual(where('agent a "A" on m'), ['a']);
    assert.deepEqual(where('env box "Box" { agent a "A" on m }'), ['a'], 'a box with no kind does not say where');
    assert.deepEqual(where('env sandbox box { agent a "A" on m }'), []);
    assert.deepEqual(where('env sandbox box { env inner "Inner" { agent a "A" on m } }'), [], 'an outer box says it');
    assert.deepEqual(where('env third-party { agent a "A" on m }'), []);
    assert.deepEqual(where('modelcall a "A" on m'), [], 'only agents need a box');
  });

  test('sites: a list of approved sites belongs on a box with egress=allowlist', () => {
    const f = (attrs) => lint(parse(`amn\n${M}\nstart api\nenv sandbox box ${attrs} { agent a "A" on m }\nstart -> a -> end returned "Done"`)).map((x) => [x.rule, x.element]);
    assert.deepEqual(f('egress=allowlist sites="github.com, npm"'), []);
    assert.deepEqual(f('egress=none sites="github.com"'), [['invalid', 'box']]);
    assert.deepEqual(f('sites="github.com"'), [['invalid', 'box']], 'say egress=allowlist too');
    const el = (extra) => lint({ amn: '0.2', elements: [{ id: 'x', ...extra }], connectors: [] }).filter((x) => x.rule === 'invalid').length;
    assert.equal(el({ kind: 'environment', egress: 'allowlist', sites: ['github.com'] }), 1, 'text, not a list');
    assert.equal(el({ kind: 'tool', sites: 'github.com' }), 1, 'only on an environment');
  });

  test('no-internet: nothing in a box with egress=none calls an outside service', () => {
    const at = (inside, rest, egress = 'none') => lint(parse(`amn\n${M}\nstart api\nenv sandbox box egress=${egress} {\nagent a "A" on m\n${inside}\n}\nstart -> a -> end returned "Done"\n${rest}`))
      .filter((f) => f.rule === 'no-internet').map((f) => f.element ?? f.connector);
    const host = 'env third-party { mcp x "X" transport=http tools look(read) }';
    assert.deepEqual(at('', `${host}\na ~> x.look`), [2], 'a call into someone else\'s place');
    assert.deepEqual(at('', `${host}\na ~> x.look`, 'allowlist'), []);
    assert.deepEqual(at('', `${host}\na ~> x.look`, 'open'), []);
    assert.deepEqual(at('', 'env vendor-hosted v { agent b "B" on m }\na => b'), [2], 'delegating counts too');
    assert.deepEqual(at('gate g "G"', `${host}\na -> g -> x.look`), [3], 'an arrow into a tool is a call');
    assert.deepEqual(at('env inner "Inner" { agent b "B" on m }\na => b', `${host}\nb ~> x.look`), [3], 'the outer box holds everything in it');
    assert.deepEqual(at('tool t "T" side=read provider=api system=s\na ~> t', 'system s "S"'), ['t'], 'a tool that reaches an outside system');
    assert.deepEqual(at('tool t "T" side=read provider=api system=s\na ~> t', 'env self-hosted h { system s "S" }'), [], 'a system on your own server');
    assert.deepEqual(at('tool t "T" side=write provider=builtin\na ~> t', 'env third-party { store s "S" }\nt ..> s'), [3]);
    assert.deepEqual(at('tool t "T" side=read provider=builtin\na ~> t', 'env third-party { store s "S" }\ns ..> t'), [3], 'the tool fetches it');
    assert.deepEqual(at('', 'env third-party { store s "S" }\ns ..> a'), [], 'context the agent was given');
    assert.deepEqual(at('', 'env self-hosted h { tool t "Proxy" side=read provider=custom }\na ~> t'), [], 'your own server is not the internet');
    assert.deepEqual(at('', 'env third-party { agent b "B" on m }\nb => a'), [], 'a call into the box');
    const shared = `amn\n${M}\nstart api\nenv vendor-hosted v { env sandbox box egress=none { agent a "A" on m }\ntool t "T" side=read provider=builtin }\nstart -> a -> end returned "Done"\na ~> t`;
    assert.deepEqual(lint(parse(shared)), [], 'both ends sit on the same platform');
  });

  test('loop-limit', () => {
    assert.deepEqual(rules(`amn\n${M}\nstart api\nagent a "A" on m loop\nstart -> a -> end returned "Done"`), ['loop-limit']);
    assert.deepEqual(rules(`amn\n${M}\nstart api\nagent a "A" on m loop max=5\nstart -> a -> end returned "Done"`), []);
    assert.deepEqual(rules(`amn\n${M}\nstart api\nagent a "A" on m loop budget=$5\nstart -> a -> end returned "Done"`), []);
  });

  test('findings are sorted by rule order, then element, then connector', () => {
    const f = lint(parse('amn\ntool t "T" provider=builtin\nagent a "A" loop\nagent s "S"\na ~> s\nt ~> a'));
    assert.deepEqual(f.map((x) => x.rule), [...f.map((x) => x.rule)].sort((p, q) => RULE_ORDER.indexOf(p) - RULE_ORDER.indexOf(q)));
    assert.equal(f[0].rule, 'invalid');
  });
});

const RULE_ORDER = ['invalid', 'flow-complete', 'gate-reject-path', 'unguarded-write', 'direct-store-write', 'tool-side-effect', 'tool-provider', 'model-stated', 'environment-stated', 'no-internet', 'deterministic-no-model', 'loop-limit'];

test('the examples in the README, spec, lessons and skill have no warnings', () => {
  const root = new URL('../../../', import.meta.url);
  const read = (p) => fs.readFileSync(new URL(p, root), 'utf8');
  const texts = [];
  for (const dir of ['examples/simple/', 'site/src/lessons/']) {
    for (const f of fs.readdirSync(new URL(dir, root))) if (f.endsWith('.amn')) texts.push([dir + f, read(dir + f)]);
  }
  for (const f of ['README.md', 'spec/amn-spec-v0.2.md', 'skills/document-my-process/SKILL.md', 'skills/document-my-process/references/cheatsheet.md', 'skills/design-with-amn/SKILL.md']) {
    for (const [, body] of read(f).matchAll(/```(?:amn|text)\n(amn[ \n][\s\S]*?)```/g)) texts.push([f, body]);
  }
  assert.ok(texts.length >= 20, `found only ${texts.length} examples`);
  for (const [name, text] of texts) assert.deepEqual(lint(parse(text)).map((x) => `${x.rule}: ${x.message}`), [], `${name}\n${text}`);
});
