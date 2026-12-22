import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse, tokenize, AmnSyntaxError } from '../src/index.js';

/** Parse a body under an `amn` header. @param {string} body */
const doc = (body) => parse(`amn\n${body}`);
/** @param {Record<string, any>} m @param {string} id */
const el = (m, id) => m.elements.find((e) => e.id === id);

describe('header', () => {
  test('sets the version and title', () => {
    const m = parse('amn "Hello"\n');
    assert.equal(m.amn, '0.2');
    assert.deepEqual(m.meta, { title: 'Hello' });
    assert.equal(m.mode, undefined);
    assert.deepEqual(m.elements, []);
    assert.deepEqual(m.connectors, []);
  });
  test('no title means no meta', () => {
    assert.equal(parse('amn').meta, undefined);
  });
  test('amn run sets run mode; comments and blank lines before the header', () => {
    assert.equal(parse('# hi\n\n  amn run # trailing\n').mode, 'run');
  });
  test('old view headers and a missing header are errors with a hint', () => {
    assert.throws(() => parse('amn flow'), /one diagram instead of views/);
    assert.throws(() => parse('amn sketch'), /unexpected 'sketch'/);
    assert.throws(() => parse('agent a "A"'), /must start with 'amn/);
  });
});

describe('lines, comments and ;', () => {
  test('; separates statements on one line', () => {
    const m = doc('agent a "A"; agent b "B"; a -> b');
    assert.deepEqual(m.elements.map((e) => e.id), ['a', 'b']);
    assert.deepEqual(m.connectors, [{ from: 'a', to: 'b', kind: 'sequence' }]);
  });
  test('# starts a comment outside strings only', () => {
    assert.equal(el(doc('agent a "A # not a comment" # comment'), 'a').label, 'A # not a comment');
  });
  test('string escapes', () => {
    assert.equal(el(doc('agent a "say \\"hi\\" \\\\ bye"'), 'a').label, 'say "hi" \\ bye');
  });
  test('continuation lines start with a clause keyword', () => {
    const m = parse(`amn
  models { model m "M" }
  agent a "A"
    on m

    reads prompt:p, skill:s
    writes store:mem scope=session
  agent b "B"`);
    assert.equal(el(m, 'a').model, 'm');
    assert.deepEqual(m.connectors, [
      { from: 'p', to: 'a', kind: 'read' },
      { from: 's', to: 'a', kind: 'read' },
      { from: 'a', to: 'mem', kind: 'write' },
    ]);
    assert.equal(el(m, 'mem').scope, 'session');
    assert.equal(el(m, 'b').kind, 'agent');
  });
  test('a clause keyword used as an attribute key does not continue a line', () => {
    assert.throws(() => doc('agent a "A"\nloop=3'), AmnSyntaxError);
  });
  test('a clause with nothing before it is an error', () => {
    assert.throws(() => doc('on m'), /must follow a declaration/);
  });
  test('arrows need no spaces', () => {
    const m = doc('agent a "A"; agent b-x "B"\na->b-x\na=>>b-x\na=>b-x');
    assert.deepEqual(m.connectors, [
      { from: 'a', to: 'b-x', kind: 'sequence' },
      { from: 'a', to: 'b-x', kind: 'delegate', returns: false },
      { from: 'a', to: 'b-x', kind: 'delegate' },
    ]);
  });
});

describe('values and attributes', () => {
  test('numbers, booleans, strings and bare words', () => {
    const a = el(doc('agent a "A" n=3 f=0.5 neg=-2 t=true s="4" w=48h list=a,b q="x y"'), 'a');
    assert.equal(a.n, 3);
    assert.equal(a.f, 0.5);
    assert.equal(a.neg, -2);
    assert.equal(a.t, true);
    assert.equal(a.s, '4');
    assert.equal(a.w, '48h');
    assert.equal(a.list, 'a,b');
    assert.equal(a.q, 'x y');
  });
  test('kebab-case keys become camelCase', () => {
    assert.equal(el(doc('agent a "A" max-turns=5'), 'a').maxTurns, 5);
  });
  test('id and kind cannot be attributes; missing values are errors', () => {
    assert.throws(() => doc('agent a "A" id=b'), /'id' cannot be set/);
    assert.throws(() => doc('agent a "A" x='), /expected a value after '='/);
  });
  test('in= overrides the enclosing container', () => {
    const m = doc('env g { }\nenv sandbox s {\n agent a "A" in=g\n}');
    assert.equal(el(m, 'a').in, 'g');
  });
});

describe('declarations', () => {
  test('several declarations share one line and its trailing clauses', () => {
    const m = parse(`amn
  models { model fast "Fast" }
  agent sec "Security", cor "Correctness", sty on fast reads prompt:p`);
    assert.deepEqual(m.elements.map((e) => e.id), ['fast', 'sec', 'cor', 'sty', 'p']);
    assert.equal(el(m, 'sty').label, undefined);
    for (const id of ['sec', 'cor', 'sty']) assert.equal(el(m, id).model, 'fast');
    assert.deepEqual(m.connectors, [
      { from: 'p', to: 'sec', kind: 'read' },
      { from: 'p', to: 'cor', kind: 'read' },
      { from: 'p', to: 'sty', kind: 'read' },
    ]);
  });
  test('on with several models gives a list; no connectors', () => {
    const m = parse('amn\n models { model a "A"; model b "B" }\n agent x "X" on a, b');
    assert.deepEqual(el(m, 'x').model, ['a', 'b']);
    assert.deepEqual(m.connectors, []);
  });
  test('refs are created with their kind, label and the declarer\'s in', () => {
    const m = doc(`env sandbox box {
  agent a "A" readwrites store:history scope=user max-size=10 writes artifact:report
}`);
    assert.deepEqual(el(m, 'history'), { id: 'history', kind: 'store', label: 'history', in: 'box', scope: 'user', maxSize: 10 });
    assert.deepEqual(el(m, 'report'), { id: 'report', kind: 'artifact', label: 'report', in: 'box' });
    assert.equal(el(m, 'a').scope, undefined, 'attributes after refs go to the refs');
    assert.deepEqual(m.connectors, [
      { from: 'a', to: 'history', kind: 'read-write' },
      { from: 'a', to: 'report', kind: 'write' },
    ]);
  });
  test('a ref to an element declared later keeps the declaration but its first-mention position', () => {
    const m = doc('agent a "A" reads store:kb\nenv sandbox box {\n  store kb "KB" scope=shared\n}');
    assert.deepEqual(m.elements.map((e) => e.id), ['a', 'kb', 'box']);
    assert.deepEqual(el(m, 'kb'), { id: 'kb', kind: 'store', label: 'KB', in: 'box', scope: 'shared' });
  });
  test('attributes after a ref list apply to an existing element', () => {
    assert.equal(el(doc('store mem "Mem"\nagent a "A" writes mem scope=project'), 'mem').scope, 'project');
  });
  test('kind names work as ref prefixes too', () => {
    assert.equal(el(doc('agent a "A" reads prompt:k'), 'k').kind, 'prompt');
  });
  test('loop clause', () => {
    const m = doc('agent a "A" loop until=done max=5\nagent b "B" loop');
    assert.deepEqual(el(m, 'a').loop, { until: 'done', max: 5 });
    assert.deepEqual(el(m, 'b').loop, {});
  });
  test('tools on an mcp server', () => {
    const m = doc('env third-party {\n  mcp gh "GitHub" transport=http tools get(read), post(write), raw\n}');
    assert.deepEqual(el(m, 'third-party'), { id: 'third-party', kind: 'environment', trust: 'third-party' });
    assert.deepEqual(m.elements.slice(2), [
      { id: 'gh.get', kind: 'tool', label: 'get', in: 'third-party', side: 'read', server: 'gh' },
      { id: 'gh.post', kind: 'tool', label: 'post', in: 'third-party', side: 'write', server: 'gh' },
      { id: 'gh.raw', kind: 'tool', label: 'raw', in: 'third-party', server: 'gh' },
    ]);
    assert.equal(el(m, 'gh').transport, 'http');
    assert.throws(() => doc('agent a "A" tools x(read)'), /only allowed on an mcp/);
    assert.throws(() => doc('mcp m "M" tools x(maybe)'), /unknown side 'maybe'/);
  });
  test('gates and hooks', () => {
    const m = doc('agent a "A"\ngate g "Check" by=code\nhook h "Block" at a event=pre-tool effect=block');
    assert.deepEqual(el(m, 'g'), { id: 'g', kind: 'gate', label: 'Check', by: 'code' });
    assert.deepEqual(el(m, 'h'), { id: 'h', kind: 'hook', label: 'Block', attachedTo: 'a', event: 'pre-tool', effect: 'block' });
  });
  test('duplicate ids are syntax errors', () => {
    assert.throws(() => doc('agent a "A"\nagent a "B"'), /duplicate id 'a' \(already declared on line 2\)/);
  });
  test('unknown keywords get a helpful message; removed keywords say what to write', () => {
    assert.throws(() => doc('agnt a "A"'), /unknown keyword 'agnt'/);
    assert.throws(() => doc('orchestrator o "O"'), /'orchestrator' is not in AMN 0.2: write 'agent'/);
    assert.throws(() => doc('guardrail g "G"'), /'guardrail' is not in AMN 0.2: write 'gate/);
    assert.throws(() => doc('memory m "M"'), /'memory' is not in AMN 0.2/);
  });
  test('models must be declared in a models block', () => {
    assert.throws(() => doc('model m "M"'), /inside a 'models/);
  });
});

describe('events', () => {
  test('start ids default to start, start-2, …', () => {
    const m = doc('start human "A" via chat\nstart api\nstart a2a in2 "B" caller=x\nstart webhook');
    assert.deepEqual(m.elements.map((e) => [e.id, e.trigger]), [
      ['start', 'human'], ['start-2', 'api'], ['in2', 'a2a'], ['start-3', 'event'],
    ]);
    assert.equal(el(m, 'start').channel, 'chat');
    assert.equal(el(m, 'in2').caller, 'x');
  });
  test('spawn is an alias of parent; unknown triggers are errors', () => {
    assert.equal(el(doc('start spawn'), 'start').trigger, 'parent');
    assert.throws(() => doc('start cron'), /unknown start trigger 'cron'/);
  });
  test('end ids are numbered per outcome and end events are always new', () => {
    const m = doc('agent a "A"\na -> end returned\na -> end result "Again"\na -> end failed\na -> end-returned');
    assert.deepEqual(m.elements.map((e) => e.id), ['a', 'end-returned', 'end-returned-2', 'end-failed']);
    assert.equal(el(m, 'end-returned-2').label, 'Again');
    assert.equal(m.connectors[3].to, 'end-returned');
  });
  test('end outside a flow statement is an error', () => {
    assert.throws(() => doc('end returned'), /only be written inside a flow statement/);
  });
});

describe('environments', () => {
  test('nesting sets in to the innermost environment, models blocks included', () => {
    const m = parse(`amn
  env vendor-hosted cloud "Cloud" region=eu
  {
    models { model local "Local" hosting=local }
    env client inner { agent a "A" on local }
  }`);
    assert.deepEqual(m.elements.map((e) => [e.id, e.in]), [
      ['cloud', undefined], ['local', 'cloud'], ['inner', 'cloud'], ['a', 'inner'],
    ]);
    assert.equal(el(m, 'inner').env, 'client-device');
    assert.equal(el(m, 'cloud').region, 'eu');
  });
  test('the env kind is optional; third-party and untrusted ids set trust', () => {
    const m = doc('env third-party { }\nenv third-party "Again" { }\nenv zone trust=untrusted { }\nenv sandbox box { }');
    assert.deepEqual(m.elements, [
      { id: 'third-party', kind: 'environment', trust: 'third-party' },
      { id: 'third-party-2', kind: 'environment', label: 'Again', trust: 'third-party' },
      { id: 'zone', kind: 'environment', trust: 'untrusted' },
      { id: 'box', kind: 'environment', env: 'sandbox' },
    ]);
  });
  test('inline flow nodes and end events inside a block get its in', () => {
    const m = doc('agent a "A"\nenv sandbox box {\n  a -> gate ok "OK" -> end returned\n}');
    assert.equal(el(m, 'ok').in, 'box');
    assert.equal(el(m, 'end-returned').in, 'box');
  });
  test('unclosed blocks are errors', () => {
    assert.throws(() => doc('env g {\n agent a "A"'), (e) => e instanceof AmnSyntaxError && e.line === 2 && /unclosed block/.test(e.message));
    assert.throws(() => doc('}'), /no open block/);
  });
});

describe('flow statements', () => {
  test('delegate options: count, async and context, each optional', () => {
    const del = (/** @type {string} */ opts) => { const { from, to, kind, ...rest } = doc(`agent a "A"\nagent b "B"\na =>${opts} b`).connectors[0]; return rest; };
    assert.deepEqual(del('[context=brief]'), { context: 'brief' });
    assert.deepEqual(del('[async, context=full]'), { async: true, context: 'full' });
    assert.deepEqual(del('[3, context=brief]'), { count: 3, context: 'brief' });
    assert.deepEqual(del('[*, async, context=full]'), { count: '*', async: true, context: 'full' });
    for (const bad of ['[context=some]', '[context]', '[depth=2]', '[context=brief, async]', '[]']) assert.throws(() => del(bad), AmnSyntaxError, bad);
    assert.throws(() => doc('agent a "A"\nagent b "B"\na ->[context=brief] b'), AmnSyntaxError);
  });

  test('order: last option on a delegate, the only one on -> and ~>', () => {
    const c = (/** @type {string} */ flow) => { const { from, to, kind, ...rest } = doc(`agent a "A"\nagent b "B"\ntool t "T"\nprompt p "P"\n${flow}`).connectors[0]; return rest; };
    assert.deepEqual(c('a =>[order=1] b'), { order: 1 });
    assert.deepEqual(c('a =>[3, async, context=brief, order=2] b'), { count: 3, async: true, context: 'brief', order: 2 });
    assert.deepEqual(c('a =>>[async, order=2] b'), { returns: false, async: true, order: 2 });
    assert.deepEqual(c('a ~>[order=1] t : look up'), { label: 'look up', order: 1 });
    assert.deepEqual(c('a ->[order=12] b'), { order: 12 });
    for (const bad of ['a =>[order=0] b', 'a =>[order=1.5] b', 'a =>[order=x] b', 'a =>[order] b', 'a =>[order=1, async] b', 'a ->[] b', 'a ->[3] b', 'a ~>[async] t', 'p ..>[order=1] a']) {
      assert.throws(() => c(bad), AmnSyntaxError, bad);
    }
  });

  test('untrusted and loop budget', () => {
    const m = doc('start event mail untrusted=true\nagent a "A" loop max=30 budget=$5');
    assert.equal(el(m, 'mail').untrusted, true);
    assert.deepEqual(el(m, 'a').loop, { max: 30, budget: '$5' });
  });

  test('fan-out: every left node to every right node', () => {
    const m = doc('agent a "A"; agent b "B"; agent c "C"; agent d "D"\na, b -> c, d');
    assert.deepEqual(m.connectors.map((c) => `${c.from}>${c.to}`), ['a>c', 'a>d', 'b>c', 'b>d']);
  });
  test('delegate count and async apply to every connector of their arrow', () => {
    const m = doc('agent a "A"; agent x "X"; agent y "Y"\na =>[*, async] x, y\na =>[2] x\na =>[async] y');
    assert.deepEqual(m.connectors.map((c) => [c.count, c.async]), [['*', true], ['*', true], [2, undefined], [undefined, true]]);
    assert.throws(() => doc('agent a "A"\na =>[0] a'), /count/);
    assert.throws(() => doc('agent a "A"\na =>[2, later] a'), /later/);
  });
  test('the label goes on the connectors of the last arrow only', () => {
    const m = doc('agent a "A"; agent b "B"; agent c "C"\na -> b -> c, a : done; b -> c:   "quoted ; label"');
    assert.deepEqual(m.connectors.map((c) => c.label), [undefined, 'done', 'done', 'quoted ; label']);
  });
  test('..> reads from context, writes otherwise (decided after parsing)', () => {
    const m = doc('agent a "A"\nskill s "S"\ns ..> a\na ..> mem\nmem ..> a\nstore mem "Mem"');
    assert.deepEqual(m.connectors.map((c) => c.kind), ['read', 'write', 'read']);
  });
  test('removed arrows say what to write instead', () => {
    assert.throws(() => doc('agent a "A"; agent b "B"\na <= b'), /'<=' was removed/);
    assert.throws(() => doc('agent a "A"; agent b "B"\na --> b'), /'-->'/);
  });
  test('server.tool targets point at the tool element', () => {
    const m = doc('agent a "A"\nmcp gh "GH" tools post(write)\na ~> gh.post');
    assert.deepEqual(m.connectors, [{ from: 'a', to: 'gh.post', kind: 'invoke' }]);
  });
  test('inline declarations inside a flow statement', () => {
    const m = parse('amn\n models { model m "M" }\n start api\n start -> agent a "A" on m -> end silent');
    assert.equal(el(m, 'a').model, 'm');
    assert.deepEqual(m.connectors, [
      { from: 'start', to: 'a', kind: 'sequence' },
      { from: 'a', to: 'end-silent', kind: 'sequence' },
    ]);
  });
  test('undeclared references stay in connectors for the linter', () => {
    const m = doc('start api\nstart -> ghost');
    assert.deepEqual(m.elements.map((e) => e.id), ['start']);
    assert.deepEqual(m.connectors, [{ from: 'start', to: 'ghost', kind: 'sequence' }]);
  });
  test('bad arrows and stray labels are errors with positions', () => {
    assert.throws(() => doc('agent a "A"\na <-> a'), (e) => e instanceof AmnSyntaxError && e.line === 3 && e.column === 3);
    assert.throws(() => doc('agent a "A" : nope'), /can only end a flow statement/);
    assert.throws(() => doc('agent a "A"\na -> a:b'), /typed reference/);
    assert.throws(() => doc('agent a "A"\na ->'), /expected an element after '->'/);
    assert.throws(() => doc('agent a "A"\na b'), /unknown keyword 'a'/);
  });
});

describe('run steps', () => {
  test('step statements build run.steps with n from 1', () => {
    const m = parse(`amn run
  agent a "A"
  store m "M"
  step a "Thinking" tokens=10
  step a ..> m "Saved"
  step m ..> a
  step a => a n=9 status=error`);
    assert.equal(m.mode, 'run');
    assert.deepEqual(m.run.steps, [
      { n: 1, from: 'a', summary: 'Thinking', tokens: 10 },
      { n: 2, from: 'a', to: 'm', kind: 'write', summary: 'Saved' },
      { n: 3, from: 'm', to: 'a', kind: 'read' },
      { n: 9, from: 'a', to: 'a', kind: 'delegate', status: 'error' },
    ]);
  });
  test('a document without steps has no run', () => {
    assert.equal(doc('agent a "A"').run, undefined);
  });
});

describe('tokenize', () => {
  test('produces words, strings, arrows, values and labels', () => {
    const types = tokenize('a ~> b.c "s" k=v : lbl').map((t) => `${t.type}:${t.value}`);
    assert.deepEqual(types, ['word:a', 'arrow:~>', 'word:b.c', 'string:s', 'word:k', 'punct:=', 'value:v', 'label:lbl', 'nl:\n', 'eof:']);
  });
  test('unterminated strings report their line', () => {
    assert.throws(() => tokenize('a\n"oops'), (e) => e instanceof AmnSyntaxError && e.line === 2 && e.column === 1);
  });
});
