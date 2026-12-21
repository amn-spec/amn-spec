import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse, tokenize, AmnSyntaxError } from '../src/index.js';

/** Parse a body under an `amn flow` header. @param {string} body */
const flow = (body) => parse(`amn flow\n${body}`);
/** @param {Record<string, any>} m @param {string} id */
const el = (m, id) => m.elements.find((e) => e.id === id);

describe('header', () => {
  test('sets the view and title', () => {
    const m = parse('amn deployment "Hello"\n');
    assert.deepEqual(m.views, [{ type: 'deployment' }]);
    assert.deepEqual(m.meta, { title: 'Hello' });
    assert.deepEqual(m.elements, []);
    assert.deepEqual(m.connectors, []);
  });
  test('no title means no meta', () => {
    assert.equal(parse('amn flow').meta, undefined);
  });
  test('comments and blank lines before the header', () => {
    assert.deepEqual(parse('# hi\n\n  amn run # trailing\n').views, [{ type: 'run' }]);
  });
  test('unknown view and missing header are errors', () => {
    assert.throws(() => parse('amn sketch'), /unknown view 'sketch'/);
    assert.throws(() => parse('agent a "A"'), /must start with 'amn <view>'/);
  });
});

describe('lines, comments and ;', () => {
  test('; separates statements on one line', () => {
    const m = flow('agent a "A"; agent b "B"; a -> b');
    assert.deepEqual(m.elements.map((e) => e.id), ['a', 'b']);
    assert.deepEqual(m.connectors, [{ from: 'a', to: 'b', kind: 'sequence' }]);
  });
  test('# starts a comment outside strings only', () => {
    const m = flow('agent a "A # not a comment" # comment');
    assert.equal(el(m, 'a').label, 'A # not a comment');
  });
  test('string escapes', () => {
    const m = flow('agent a "say \\"hi\\" \\\\ bye"');
    assert.equal(el(m, 'a').label, 'say "hi" \\ bye');
  });
  test('continuation lines start with a clause keyword', () => {
    const m = parse(`amn structure
  models { model m "M" }
  agent a "A"
    on m

    reads prompt:p, fewshot:f
    writes memory:mem scope=session
  agent b "B"`);
    assert.deepEqual(m.connectors, [
      { from: 'a', to: 'm', kind: 'runs-on' },
      { from: 'p', to: 'a', kind: 'read' },
      { from: 'f', to: 'a', kind: 'read' },
      { from: 'a', to: 'mem', kind: 'write' },
    ]);
    assert.equal(el(m, 'mem').scope, 'session');
    assert.equal(el(m, 'b').kind, 'agent');
  });
  test('a clause keyword used as an attribute key does not continue a line', () => {
    assert.throws(() => flow('agent a "A"\nloop=3'), AmnSyntaxError);
  });
  test('a clause with nothing before it is an error', () => {
    assert.throws(() => parse('amn flow\non m'), /must follow a declaration/);
  });
  test('arrows need no spaces', () => {
    const m = flow('agent a "A"; agent b-x "B"\na->b-x\nb-x-->a\na=>>b-x');
    assert.deepEqual(m.connectors.map((c) => [c.from, c.to, c.kind]), [
      ['a', 'b-x', 'sequence'], ['b-x', 'a', 'message'], ['a', 'b-x', 'handoff'],
    ]);
  });
});

describe('values and attributes', () => {
  test('numbers, booleans, strings and bare words', () => {
    const m = flow('agent a "A" n=3 f=0.5 neg=-2 t=true s="4" w=48h list=a,b q="x y"');
    const a = el(m, 'a');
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
    assert.equal(el(flow('agent a "A" max-turns=5'), 'a').maxTurns, 5);
  });
  test('id and kind cannot be attributes; missing values are errors', () => {
    assert.throws(() => flow('agent a "A" id=b'), /'id' cannot be set/);
    assert.throws(() => flow('agent a "A" x='), /expected a value after '='/);
  });
  test('in= overrides the enclosing container', () => {
    const m = flow('group g { }\nenv sandbox s {\n agent a "A" in=g\n}');
    assert.equal(el(m, 'a').in, 'g');
  });
});

describe('declarations', () => {
  test('several declarations share one line and its trailing clauses', () => {
    const m = parse(`amn structure
  models { model fast "Fast" }
  subagent sec "Security", cor "Correctness", sty on fast reads prompt:p`);
    assert.deepEqual(m.elements.map((e) => e.id), ['fast', 'sec', 'cor', 'sty', 'p']);
    assert.equal(el(m, 'sty').label, undefined);
    assert.deepEqual(m.connectors, [
      { from: 'sec', to: 'fast', kind: 'runs-on' },
      { from: 'p', to: 'sec', kind: 'read' },
      { from: 'cor', to: 'fast', kind: 'runs-on' },
      { from: 'p', to: 'cor', kind: 'read' },
      { from: 'sty', to: 'fast', kind: 'runs-on' },
      { from: 'p', to: 'sty', kind: 'read' },
    ]);
  });
  test('on with several models numbers them', () => {
    const m = parse('amn structure\n models { model a "A"; model b "B"; router r "R" strategy=fallback on a, b }\n agent x "X" on r');
    assert.deepEqual(m.connectors, [
      { from: 'r', to: 'a', kind: 'runs-on', order: 1 },
      { from: 'r', to: 'b', kind: 'runs-on', order: 2 },
      { from: 'x', to: 'r', kind: 'runs-on' },
    ]);
    assert.equal(el(m, 'r').kind, 'model-router');
  });
  test('refs are created with their kind, label and the declarer\'s in', () => {
    const m = flow(`env sandbox box {
  agent a "A" readwrites memory:history scope=user max-size=10 produces artifact:report
}`);
    assert.deepEqual(el(m, 'history'), { id: 'history', kind: 'memory', label: 'history', in: 'box', scope: 'user', maxSize: 10 });
    assert.deepEqual(el(m, 'report'), { id: 'report', kind: 'artifact', label: 'report', in: 'box' });
    assert.equal(el(m, 'a').scope, undefined, 'attributes after refs go to the refs');
    assert.deepEqual(m.connectors, [
      { from: 'a', to: 'history', kind: 'read-write' },
      { from: 'a', to: 'report', kind: 'produces' },
    ]);
  });
  test('a ref to an element declared later keeps the declaration but its first-mention position', () => {
    const m = flow('agent a "A" reads knowledge:kb\nenv sandbox box {\n  knowledge kb "KB" type=docs\n}');
    assert.deepEqual(m.elements.map((e) => e.id), ['a', 'kb', 'box']);
    assert.deepEqual(el(m, 'kb'), { id: 'kb', kind: 'knowledge-source', label: 'KB', in: 'box', type: 'docs' });
  });
  test('attributes after a ref list apply to an existing element', () => {
    const m = flow('memory mem "Mem"\nagent a "A" writes mem scope=project');
    assert.equal(el(m, 'mem').scope, 'project');
  });
  test('kind names work as ref prefixes too', () => {
    assert.equal(el(flow('agent a "A" reads knowledge-source:k'), 'k').kind, 'knowledge-source');
  });
  test('loop clause', () => {
    const m = flow('agent a "A" loop until=done max=5\nagent b "B" loop\ngroup g "G" loop max=2 { }');
    assert.deepEqual(el(m, 'a').loop, { until: 'done', max: 5 });
    assert.deepEqual(el(m, 'b').loop, {});
    assert.deepEqual(el(m, 'g').loop, { max: 2 });
  });
  test('tools on an mcp server', () => {
    const m = flow('boundary untrusted {\n  mcp gh "GitHub" transport=http tools get(read), post(write), raw\n}');
    assert.deepEqual(m.elements.slice(2), [
      { id: 'gh.get', kind: 'tool', label: 'get', in: 'untrusted', side: 'read', server: 'gh' },
      { id: 'gh.post', kind: 'tool', label: 'post', in: 'untrusted', side: 'write', server: 'gh' },
      { id: 'gh.raw', kind: 'tool', label: 'raw', in: 'untrusted', server: 'gh' },
    ]);
    assert.equal(el(m, 'gh').transport, 'http');
    assert.throws(() => flow('agent a "A" tools x(read)'), /only allowed on an mcp/);
    assert.throws(() => flow('mcp m "M" tools x(maybe)'), /unknown side 'maybe'/);
  });
  test('profile kinds and profiles', () => {
    const m = parse('amn structure\nprofile mcp "0.1"\nprofile a2a\nmcp:resource h "Handbook" extends=knowledge');
    assert.deepEqual(m.profiles, [{ prefix: 'mcp', version: '0.1' }, { prefix: 'a2a' }]);
    assert.deepEqual(el(m, 'h'), { id: 'h', kind: 'mcp:resource', label: 'Handbook', extends: 'knowledge' });
  });
  test('duplicate ids are syntax errors', () => {
    assert.throws(() => flow('agent a "A"\nagent a "B"'), /duplicate id 'a' \(already declared on line 2\)/);
  });
  test('unknown keywords get a helpful message', () => {
    assert.throws(() => flow('agnt a "A"'), /unknown keyword 'agnt'/);
  });
  test('models must be declared in a models block', () => {
    assert.throws(() => flow('model m "M"'), /inside a 'models/);
  });
});

describe('events', () => {
  test('start ids default to start, start-2, …', () => {
    const m = flow('start human "A" via chat\nstart api\nstart a2a in2 "B" caller=x\nstart webhook');
    assert.deepEqual(m.elements.map((e) => [e.id, e.trigger]), [
      ['start', 'human'], ['start-2', 'api'], ['in2', 'a2a'], ['start-3', 'event'],
    ]);
    assert.equal(el(m, 'start').channel, 'chat');
    assert.equal(el(m, 'in2').caller, 'x');
  });
  test('spawn is an alias of parent; unknown triggers are errors', () => {
    assert.equal(el(flow('start spawn'), 'start').trigger, 'parent');
    assert.throws(() => flow('start cron'), /unknown start trigger 'cron'/);
  });
  test('end ids are numbered per outcome and end events are always new', () => {
    const m = flow('agent a "A"\na -> end returned\na -> end result "Again"\na -> end failed\na -> end-returned');
    assert.deepEqual(m.elements.map((e) => e.id), ['a', 'end-returned', 'end-returned-2', 'end-failed']);
    assert.equal(el(m, 'end-returned-2').label, 'Again');
    assert.equal(m.connectors[3].to, 'end-returned');
  });
  test('end outside a flow statement is an error', () => {
    assert.throws(() => flow('end returned'), /only be written inside a flow statement/);
  });
  test('wait and error events', () => {
    const m = flow('agent a "A"\nwait timer "Later"\nwait human w2\nerror "Boom" at a\nerror e2 at a retry=2');
    assert.deepEqual(m.elements.slice(1), [
      { id: 'wait', kind: 'intermediate', label: 'Later', trigger: 'timer' },
      { id: 'w2', kind: 'intermediate', trigger: 'human' },
      { id: 'error', kind: 'error', label: 'Boom', attachedTo: 'a' },
      { id: 'e2', kind: 'error', attachedTo: 'a', retry: 2 },
    ]);
  });
});

describe('containers', () => {
  test('nesting sets in to the innermost container, models blocks included', () => {
    const m = parse(`amn deployment
  env vendor-hosted cloud "Cloud" region=eu
  {
    models { model local "Local" hosting=local }
    env client inner { agent a "A" on local }
    window ctx budget=1000 { prompt p "P" }
  }`);
    assert.deepEqual(m.elements.map((e) => [e.id, e.in]), [
      ['cloud', undefined], ['local', 'cloud'], ['inner', 'cloud'], ['a', 'inner'], ['ctx', 'cloud'], ['p', 'ctx'],
    ]);
    assert.equal(el(m, 'inner').env, 'client-device');
    assert.equal(el(m, 'ctx').budget, 1000);
  });
  test('boundary ids are deduplicated and take their level from a trust-level id', () => {
    const m = flow('boundary third-party { }\nboundary third-party "Again" { }\nboundary zone level=untrusted { }\nboundary internal level=untrusted { }');
    assert.deepEqual(m.elements, [
      { id: 'third-party', kind: 'trust-boundary', level: 'third-party' },
      { id: 'third-party-2', kind: 'trust-boundary', label: 'Again', level: 'third-party' },
      { id: 'zone', kind: 'trust-boundary', level: 'untrusted' },
      { id: 'internal', kind: 'trust-boundary', level: 'untrusted' },
    ]);
  });
  test('inline flow nodes and end events inside a block get its in', () => {
    const m = flow('agent a "A"\nenv sandbox box {\n  a -> approval ok "OK" -> end returned\n}');
    assert.equal(el(m, 'ok').in, 'box');
    assert.equal(el(m, 'end-returned').in, 'box');
  });
  test('unknown environment kinds and unclosed blocks are errors', () => {
    assert.throws(() => flow('env laptop x { }'), /unknown environment kind 'laptop'/);
    assert.throws(() => flow('group g {\n agent a "A"'), (e) => e instanceof AmnSyntaxError && e.line === 2 && /unclosed block/.test(e.message));
    assert.throws(() => flow('}'), /no open block/);
  });
});

describe('flow statements', () => {
  test('fan-out: every left node to every right node', () => {
    const m = flow('agent a "A"; agent b "B"; agent c "C"; agent d "D"\na, b -> c, d');
    assert.deepEqual(m.connectors.map((c) => `${c.from}>${c.to}`), ['a>c', 'a>d', 'b>c', 'b>d']);
  });
  test('cardinality and mode apply to every connector of their arrow', () => {
    const m = flow('agent a "A"; subagent x "X"; subagent y "Y"\na =>[*, async] x, y\na =>[2] x');
    assert.deepEqual(m.connectors.map((c) => [c.cardinality, c.mode]), [['*', 'async'], ['*', 'async'], [2, undefined]]);
    assert.throws(() => flow('agent a "A"\na =>[0] a'), /expected a count/);
    assert.throws(() => flow('agent a "A"\na =>[2, later] a'), /unknown mode 'later'/);
  });
  test('the label goes on the connectors of the last arrow only', () => {
    const m = flow('agent a "A"; agent b "B"; agent c "C"\na -> b -> c, a : done; b -> c:   "quoted ; label"');
    assert.deepEqual(m.connectors.map((c) => c.label), [undefined, 'done', 'done', 'quoted ; label']);
  });
  test('..> reads from context and skills, writes otherwise (decided after parsing)', () => {
    const m = flow('agent a "A"\nskill s "S"\ns ..> a\na ..> mem\nmem ..> a\nmemory mem "Mem"');
    assert.deepEqual(m.connectors.map((c) => c.kind), ['read', 'write', 'read']);
  });
  test('<= is a return from the right node to the left node', () => {
    const m = flow('agent lead "L"; subagent s "S"\nlead <= s');
    assert.deepEqual(m.connectors, [{ from: 's', to: 'lead', kind: 'return' }]);
  });
  test('server.tool targets point at the tool element', () => {
    const m = flow('agent a "A"\nmcp gh "GH" tools post(write)\na ~> gh.post');
    assert.deepEqual(m.connectors, [{ from: 'a', to: 'gh.post', kind: 'invoke' }]);
  });
  test('inline declarations, with their clause connectors first', () => {
    const m = parse('amn flow\n models { model m "M" }\n start api\n start -> agent a "A" on m -> end silent');
    assert.deepEqual(m.connectors, [
      { from: 'a', to: 'm', kind: 'runs-on' },
      { from: 'start', to: 'a', kind: 'sequence' },
      { from: 'a', to: 'end-silent', kind: 'sequence' },
    ]);
  });
  test('undeclared references stay in connectors for the linter', () => {
    const m = flow('start api\nstart -> ghost');
    assert.deepEqual(m.elements.map((e) => e.id), ['start']);
    assert.deepEqual(m.connectors, [{ from: 'start', to: 'ghost', kind: 'sequence' }]);
  });
  test('bad arrows and stray labels are errors with positions', () => {
    assert.throws(() => flow('agent a "A"\na <-> a'), (e) => e instanceof AmnSyntaxError && e.line === 3 && e.column === 3);
    assert.throws(() => flow('agent a "A" : nope'), /can only end a flow statement/);
    assert.throws(() => flow('agent a "A"\na -> a:b'), /typed reference/);
    assert.throws(() => flow('agent a "A"\na ->'), /expected an element after '->'/);
    assert.throws(() => flow('agent a "A"\na b'), /unknown keyword 'a'/);
  });
});

describe('run steps', () => {
  test('step statements build run.steps with n from 1', () => {
    const m = parse(`amn run
  agent a "A"
  memory m "M"
  step a "Thinking" tokens=10
  step a ..> m "Saved"
  step m ..> a
  step a <= a n=9 status=error`);
    assert.deepEqual(m.run.steps, [
      { n: 1, from: 'a', summary: 'Thinking', tokens: 10 },
      { n: 2, from: 'a', to: 'm', kind: 'write', summary: 'Saved' },
      { n: 3, from: 'm', to: 'a', kind: 'read' },
      { n: 9, from: 'a', to: 'a', kind: 'return', status: 'error' },
    ]);
  });
  test('a document without steps has no run', () => {
    assert.equal(flow('agent a "A"').run, undefined);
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
