import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from '../src/parse.js';
import { render, layout, viewFilter } from '../src/render/index.js';
import { toMermaid } from '../src/mermaid.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.resolve(here, '../../../conformance/valid');
const VIEWS = ['diagram', 'run'];

function fixtures() {
  return fs.readdirSync(dir).filter((f) => f.endsWith('.amn')).sort().map((f) => {
    const base = f.replace(/\.amn$/, '');
    const json = path.join(dir, base + '.json');
    const model = fs.existsSync(json) ? JSON.parse(fs.readFileSync(json, 'utf8')) : parse(fs.readFileSync(path.join(dir, f), 'utf8'));
    return { name: base, model };
  });
}

/** Minimal XML well-formedness check: balanced tags, quoted attributes, known entities. */
export function checkXml(s) {
  let i = 0;
  const stack = [];
  let roots = 0;
  const entity = /^&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/;
  while (i < s.length) {
    const lt = s.indexOf('<', i);
    const text = s.slice(i, lt < 0 ? s.length : lt);
    for (let k = text.indexOf('&'); k >= 0; k = text.indexOf('&', k + 1)) {
      if (!entity.test(text.slice(k))) throw new Error(`bad entity at ${i + k}`);
    }
    if (text.trim() && !stack.length) throw new Error('text outside the root element');
    if (lt < 0) break;
    if (s.startsWith('<!--', lt)) { const e = s.indexOf('-->', lt); if (e < 0) throw new Error('unclosed comment'); i = e + 3; continue; }
    if (s.startsWith('<?', lt)) { i = s.indexOf('?>', lt) + 2; continue; }
    const gt = s.indexOf('>', lt);
    if (gt < 0) throw new Error('unclosed tag');
    const tag = s.slice(lt + 1, gt);
    if (tag.startsWith('/')) {
      const name = tag.slice(1).trim();
      const open = stack.pop();
      if (open !== name) throw new Error(`</${name}> closes <${open}> at ${lt}`);
    } else {
      const self = tag.endsWith('/');
      const body = self ? tag.slice(0, -1) : tag;
      const m = body.match(/^([A-Za-z][\w:.-]*)([\s\S]*)$/);
      if (!m) throw new Error(`bad tag <${tag}> at ${lt}`);
      let rest = m[2].trim();
      const seen = new Set();
      while (rest) {
        const a = rest.match(/^([A-Za-z_:][\w:.-]*)="([^"<]*)"\s*/);
        if (!a) throw new Error(`bad attribute in <${m[1]}>: ${rest.slice(0, 40)}`);
        if (seen.has(a[1])) throw new Error(`duplicate attribute ${a[1]} in <${m[1]}>`);
        seen.add(a[1]);
        for (let k = a[2].indexOf('&'); k >= 0; k = a[2].indexOf('&', k + 1)) if (!entity.test(a[2].slice(k))) throw new Error('bad entity in attribute');
        rest = rest.slice(a[0].length);
      }
      if (!stack.length) roots++;
      if (!self) stack.push(m[1]);
    }
    i = gt + 1;
  }
  if (stack.length) throw new Error(`unclosed <${stack.join('> <')}>`);
  if (roots !== 1) throw new Error(`expected one root element, found ${roots}`);
  return true;
}

const overlap = (a, b, pad = 0) => a.x < b.x + b.w - pad && b.x < a.x + a.w - pad && a.y < b.y + b.h - pad && b.y < a.y + a.h - pad;
const inside = (a, b) => a.x >= b.x - 0.5 && a.y >= b.y - 0.5 && a.x + a.w <= b.x + b.w + 0.5 && a.y + a.h <= b.y + b.h + 0.5;

test('the XML checker rejects broken documents', () => {
  assert.throws(() => checkXml('<svg><g></svg>'));
  assert.throws(() => checkXml('<svg a=1/>'));
  assert.throws(() => checkXml('<svg>a & b</svg>'));
  assert.ok(checkXml('<svg x="1"><g/><text>a &amp; b</text></svg>'));
});

for (const { name, model } of fixtures()) {
  for (const view of VIEWS) {
    test(`${name} renders a well-formed ${view} view with a clean layout`, () => {
      const svg = render(model, { view });
      assert.ok(svg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
      checkXml(svg);
      assert.match(svg, /<title>[^<]+<\/title>/);
      assert.match(svg, /role="img"/);
      assert.match(svg, /aria-label="[^"]+"/);
      const L = layout(model, { view });
      const nodes = Object.values(L.nodes).filter((n) => n.kind !== 'error');
      // node boxes, and their footprints (labels, badges), never overlap
      for (let i = 0; i < nodes.length; i++) for (let j = i + 1; j < nodes.length; j++) {
        assert.ok(!overlap(nodes[i], nodes[j]), `${nodes[i].id} overlaps ${nodes[j].id}`);
        assert.ok(!overlap(nodes[i].fp, nodes[j].fp, 1), `labels of ${nodes[i].id} and ${nodes[j].id} overlap`);
      }
      // every element lies inside its container; containers nest strictly
      for (const n of nodes) if (n.parent != null) assert.ok(inside(n.fp, L.containers[n.parent]), `${n.id} outside ${n.parent}`);
      const cs = Object.values(L.containers);
      for (const c of cs) if (c.parent != null) assert.ok(inside({ ...c, y: c.y - c.tab, h: c.h + c.tab }, L.containers[c.parent]), `${c.id} outside ${c.parent}`);
      for (let i = 0; i < cs.length; i++) for (let j = i + 1; j < cs.length; j++) {
        const a = cs[i], b = cs[j];
        const nested = (x, y) => { let p = x.parent; while (p != null) { if (p === y.id) return true; p = L.containers[p].parent; } return false; };
        if (nested(a, b) || nested(b, a)) continue;
        assert.ok(!overlap({ ...a, y: a.y - a.tab, h: a.h + a.tab }, { ...b, y: b.y - b.tab, h: b.h + b.tab }), `${a.id} overlaps ${b.id}`);
      }
      // nodes outside a container do not sit on it
      for (const n of nodes) for (const c of cs) {
        let p = n.parent, inC = false;
        while (p != null) { if (p === c.id) inC = true; p = L.containers[p].parent; }
        if (!inC) assert.ok(!overlap(n, c), `${n.id} sits on container ${c.id}`);
      }
      // everything is on the canvas, and every edge is an orthogonal polyline
      for (const n of nodes) assert.ok(n.x >= 0 && n.y >= 0 && n.x + n.w <= L.width && n.y + n.h <= L.height, `${n.id} off canvas`);
      for (const e of L.edges) {
        assert.ok(e.points.length >= 2);
        for (let k = 0; k + 1 < e.points.length; k++) {
          const [x1, y1] = e.points[k], [x2, y2] = e.points[k + 1];
          assert.ok(Math.abs(x1 - x2) < 0.01 || Math.abs(y1 - y2) < 0.01, `edge ${e.connectorIndex} has a diagonal segment`);
        }
      }
      // one group per drawn connector, with its index
      const vf = viewFilter(model, view);
      const real = L.edges.filter((e) => !(e.connector && e.connector.synthetic));
      for (const e of real) assert.ok(vf.connectors.includes(e.connectorIndex));
      for (const e of real) assert.ok(svg.includes(`class="amn-conn" data-index="${e.connectorIndex}"`));
      // lines the model implies (hook attachments, API tools to their system) carry no index
      for (const e of L.edges.filter((x) => !real.includes(x))) assert.ok(e.connectorIndex < 0 && svg.includes(`class="amn-implied" data-kind="${e.kind}" data-from="${e.from}"`));
    });
  }
  test(`${name} renders deterministically`, () => {
    assert.equal(render(model), render(model));
    assert.equal(render(structuredClone(model), { view: 'run', theme: 'dark' }), render(model, { view: 'run', theme: 'dark' }));
  });
}

const byName = Object.fromEntries(fixtures().map((f) => [f.name.slice(0, 2), f.model]));

test('every element is drawn with its id and kind', () => {
  const m = byName['08'];
  const svg = render(m, {});
  for (const e of m.elements) {
    if (e.kind === 'tool' && e.server) continue; // collapsed into the MCP server
    assert.ok(svg.includes(`data-id="${e.id}" data-kind="${e.kind}"`), e.id);
  }
});

test('MCP tools collapse into their server, and connectors take the tool name', () => {
  const m = byName['01'];
  const L = layout(m, {});
  assert.ok(L.nodes.orders);
  assert.ok(!L.nodes['orders.lookup_order']);
  const e = L.edges.find((x) => x.connector.to === 'orders.lookup_order');
  assert.equal(e.to, 'orders');
  assert.equal(e.label, 'lookup_order · issue_refund', 'calls on the same line share one label');
  assert.match(L.nodes.orders.m.sub.join(' '), /issue_refund/);
});

test('satellites: context above its actor, capabilities below', () => {
  const L = layout(byName['08'], {});
  const lead = L.nodes.lead;
  for (const id of ['sys', 'checklist']) assert.ok(L.nodes[id].y + L.nodes[id].h <= lead.y, `${id} above lead`);
  for (const [a, cap] of [['sec', 'adv'], ['cor', 'run'], ['sty', 'lint']]) {
    assert.ok(L.nodes[cap].y >= L.nodes[a].y + L.nodes[a].h, `${cap} below ${a}`);
  }
});

test('satellites: what a tool reaches is stacked under it, when only that tool uses it', () => {
  const L = layout(parse('amn\n  start api\n  agent a "A"\n  tool t "Notes" side=write provider=custom readwrites store:s\n  tool u "Look up" side=read provider=builtin system=crm\n  system crm "CRM"\n  start -> a -> end returned\n  a ~> t\n  a ~> u\n'));
  const below = (x, y) => assert.ok(L.nodes[x].y >= L.nodes[y].y + L.nodes[y].h, `${x} below ${y}`);
  below('t', 'a'); below('s', 't'); below('u', 'a'); below('crm', 'u');
  const two = layout(parse('amn\n  start api\n  agent a "A" reads store:s\n  tool t "Notes" side=write provider=custom writes s\n  start -> a -> end returned\n  a ~> t\n'));
  assert.ok(two.nodes.s, 'a store with two users is still drawn');
});

test('control flow runs left to right', () => {
  const L = layout(byName['08'], {});
  const order = ['pr', 'scan', 'lead', 'sec', 'judge_step', 'verdict'];
  for (let i = 0; i + 1 < order.length; i++) assert.ok(L.nodes[order[i]].x < L.nodes[order[i + 1]].x, `${order[i]} before ${order[i + 1]}`);
});

test('top-level models sit in the model band, models in a container stay inside', () => {
  const L = layout(byName['09'], {});
  assert.ok(L.band);
  for (const id of ['large', 'vision']) assert.ok(L.nodes[id].y >= L.band.y, id);
  assert.equal(L.nodes.fraud_model.parent, 'insurer');
  assert.ok(L.nodes.fraud_model.y < L.band.y);
});

test('gate marks only on unguarded writes that cross an environment edge', () => {
  const m = byName['07'];
  const L = layout(m);
  const risky = L.edges.filter((x) => x.gates && x.gates.length);
  assert.ok(risky.length >= 1);
  for (const e of risky) assert.equal(e.connector.kind, 'invoke');
  const L8 = layout(byName['08']);
  assert.ok(L8.edges.every((x) => !x.gates || !x.gates.length), 'reads across a boundary get no marks');
});

test('agents that something delegates to are drawn dashed', () => {
  const L = layout(byName['08']);
  for (const id of ['sec', 'cor', 'sty']) assert.equal(L.nodes[id].delegated, true, id);
  assert.ok(!L.nodes.lead.delegated);
});

test('models: badge on the element, model band below, no lines to models', () => {
  const m = byName['08'];
  const L = layout(m);
  assert.ok(L.band);
  assert.ok(!L.edges.some((e) => e.kind === 'runs-on'));
  const d = viewFilter(m, 'diagram');
  assert.equal(d.type, 'diagram');
  assert.equal(viewFilter(byName['11']).type, 'run', 'amn run opens in run mode');
});

test('fan-out count is drawn once at the fork', () => {
  const m = parse('amn\n  agent a "A"; agent x "X"; agent y "Y"\n  a =>[3] x, y\n');
  const L = layout(m);
  assert.equal(L.edges.filter((e) => e.card).length, 1);
});

test('run mode numbers the connectors used by run steps', () => {
  const m = byName['11'];
  const vf = viewFilter(m, 'run');
  assert.equal(vf.steps.length, 4);
  const ci = m.connectors.findIndex((c) => c.from === 'helper' && c.to === 'kb.search');
  assert.deepEqual(vf.connectorSteps[ci], [2]);
  assert.deepEqual(vf.elementSteps.helper, [3]);
  const svg = render(m, { view: 'run' });
  assert.match(svg, /class="step" data-step="2"/);
});

test('render options: theme, tint and id prefix', () => {
  const m = byName['04'];
  const dark = render(m, { theme: 'dark', tint: false, idPrefix: 'x1' });
  assert.match(dark, /id="x1" class="amn amn-dark"/);
  assert.match(dark, /url\(#x1-fill\)/);
  assert.ok(!dark.includes('.sh.f-actor'));
  assert.match(render(m), /amn-light amn-tint/);
});

test('handles odd input without throwing', () => {
  checkXml(render({ amn: '0.2', elements: [], connectors: [] }));
  checkXml(render({ amn: '0.2', elements: [{ id: 'a', kind: 'agent', label: '<b> & "q"', model: 'nope' }, { id: 'r', kind: 'orchestrator' },
    { id: 'w', kind: 'whatever' }],
  connectors: [{ from: 'a', to: 'missing', kind: 'sequence' }, { from: 'r', to: 'a', kind: 'runs-on' }, { from: 'a', to: 'a', kind: 'sequence' }] }));
  // cycles in containers do not hang
  checkXml(render({ amn: '0.2', elements: [{ id: 'g1', kind: 'environment', in: 'g2' }, { id: 'g2', kind: 'environment', in: 'g1' }, { id: 'a', kind: 'agent', in: 'g1' }], connectors: [] }));
});

test('hooks attach to their agent and carry the deterministic mark; API tools link to their system', () => {
  const svg = render(parse('amn\n  models { model m "M" }\n  start human "Ask"\n  agent a "Agent" on m\n  hook h "No force push" at a event=pre-tool effect=block\n' +
    '  system s "Payments"\n  tool t "Charge" side=irreversible provider=api system=s\n  gate g "Regex" by=code\n  start -> g -> a -> end returned\n  a ~> t\n'));
  assert.match(svg, /class="amn-implied" data-kind="attach" data-from="a" data-to="h"/);
  assert.match(svg, /class="amn-implied" data-kind="invoke" data-from="t" data-to="s"/);
  assert.equal((svg.match(/class="amn-det"/g) || []).length, 5, 'hook, code gate, and the hook, code gate and deterministic key samples');
  assert.match(svg, /blocks · before tool call/);
  assert.match(svg, /API · can.t undo/);
  assert.match(svg, /Hook attached to/);
  assert.match(svg, /Deterministic: code, not a model/);
});

test('any tool or MCP server that names a system is linked to it', () => {
  const svg = render(parse('amn\n  agent a "A"\n  system s "CRM"\n  tool t "Look up" side=read provider=builtin system=s\n  mcp x "X" system=s tools find(read)\n  a ~> t\n  a ~> x.find\n'));
  assert.match(svg, /class="amn-implied" data-kind="invoke" data-from="t" data-to="s"/);
  assert.match(svg, /class="amn-implied" data-kind="invoke" data-from="x" data-to="s"/);
});

test('untrusted input, delegate context and loop limits are drawn and explained in the key', () => {
  const svg = render(parse('amn\n  start event mail "Mail" untrusted=true\n  agent a "A" loop max=30 budget=$5\n  agent b "B"\n  mail -> a\n  a =>[context=brief] b\n'));
  assert.equal((svg.match(/class="amn-untrusted"/g) || []).length, 2, 'one mark on the start, one in the key');
  assert.match(svg, />max 30 · \$5</);
  assert.match(svg, />brief only</);
  for (const l of ['Untrusted text gets in here', 'Context the caller passes on', 'Repeats, up to a limit']) assert.ok(svg.includes(l), l);
});

test('an MCP server carries the untrusted mark of a tool inside it', () => {
  const m = parse('amn\n  agent a "A"\n  mcp s "S" tools t(read)\n  a ~> s.t\n');
  assert.equal(layout(m).nodes.s.m.untrusted, undefined);
  m.elements.find((e) => e.id === 's.t').untrusted = true;
  assert.equal(layout(m).nodes.s.m.untrusted, true);
});

test('a gateway sits between the users of a model and the model', () => {
  const text = (gw) => `amn\n  models { model m "GPT"${gw}; model n "Direct" }\n  env vendor-hosted org "Org" {\n    agent a "A" on m\n    agent b "B" on n\n    gateway g "Trust layer"\n  }\n  start human "Ask"\n  start -> a -> b -> end returned\n`;
  const L = layout(parse(text(' gateway=g')));
  const links = L.edges.filter((e) => e.kind === 'runs-on').map((e) => `${e.from}>${e.to}`).sort();
  assert.deepEqual(links, ['a>g', 'g>m'], 'only the model behind the gateway gets lines');
  assert.ok(L.nodes.g.y >= L.band.y && L.containers.org.y + L.containers.org.h < L.band.y, 'the gateway is in the model layer');
  for (const id of ['m', 'n']) assert.ok(L.nodes[id].y >= L.nodes.g.y + L.nodes.g.h, 'above every model');
  assert.match(render(parse(text(' gateway=g'))), /runs in Org/);
  assert.equal(L.nodes.a.m.badge, 'GPT', 'the agent still shows its model');
  const svg = render(parse(text(' gateway=g')));
  assert.match(svg, /Gateway in front of a model/);
  assert.equal(layout(parse(text(''))).edges.some((e) => e.kind === 'runs-on'), false);
});

test('a gateway stays with models that run inside an environment, and leaves no empty box behind', () => {
  const local = layout(parse('amn\n  env self-hosted h "Host" {\n    models { model m "Llama" gateway=g }\n    agent a "A" on m\n    gateway g "Proxy"\n  }\n  start human "Ask"\n  start -> a -> end returned\n'));
  assert.equal(local.band, null);
  assert.equal(local.nodes.g.parent, 'h');
  assert.ok(local.nodes.a.y < local.nodes.g.y && local.nodes.g.y + local.nodes.g.h <= local.nodes.m.y);
  const alone = layout(parse('amn\n  models { model m "GPT" gateway=g }\n  agent a "A" on m\n  env vendor-hosted p "Proxy vendor" {\n    gateway g "Proxy"\n  }\n  start human "Ask"\n  start -> a -> end returned\n'));
  assert.equal(alone.containers.p, undefined);
  assert.ok(alone.nodes.g.y >= alone.band.y);
});

test('a box marked deterministic carries the square and its own key line', () => {
  const box = (attrs) => render(parse(`amn\n  models { model m "M" }\n  start api "Go"\n  env self-hosted d "Driver"${attrs} {\n    agent a "A" on m\n  }\n  start -> a -> end returned\n`));
  const marked = box(' deterministic=true');
  checkXml(marked);
  assert.equal((marked.match(/class="amn-det"/g) || []).length, 2, 'the box and its key sample');
  assert.match(marked, /Code runs the steps inside/);
  assert.doesNotMatch(box(''), /amn-det"|Code runs the steps inside/);
});

test('turn and spend caps are written on any agent, loop or not', () => {
  const sub = (attrs) => layout(parse(`amn\n  agent a "A" ${attrs}\n`)).nodes.a.m.sub.join(' ');
  assert.equal(sub('max-turns=20 budget="200k tokens"'), 'max 20 turns · 200k tokens');
  assert.equal(sub('max-turns=1'), 'max 1 turn');
  assert.equal(sub('budget=$5'), 'max $5');
  assert.equal(sub(''), '');
  const both = render(parse('amn\n  agent a "A" max-turns=20 loop max=3 budget=$2\n'));
  assert.match(both, />max 20 turns</);
  assert.match(both, />max 3 · \$2</);
});

test('a box says in plain words what it can reach on the internet', () => {
  const sub = (attrs) => {
    const m = parse(`amn\nmodels { model m "M" }\nenv sandbox box "Box" ${attrs} { agent a "A" on m }`);
    return { sub: layout(m).containers.box.sub, svg: render(m), mermaid: toMermaid(m) };
  };
  for (const [attrs, want] of [
    ['egress=none', 'no internet'],
    ['egress=open', 'open internet'],
    ['egress=allowlist', 'internet: approved sites only'],
    ['egress=allowlist sites="github.com, npm"', 'internet: only github.com, npm'],
    ['egress=allowlist sites="a.com, b.com, c.com, d.com, e.com"', 'internet: only a.com, b.com, c.com +2 more'],
  ]) {
    const got = sub(attrs);
    assert.equal(got.sub, want);
    assert.ok(got.svg.includes(want), `drawn: ${want}`);
    assert.ok(got.mermaid.includes(want), `in Mermaid: ${want}`);
  }
  assert.equal(sub('isolation=microVM egress=none lifetime=ephemeral').sub, 'no internet · microVM · ephemeral', 'internet access comes first');
  assert.equal(sub('').sub, '', 'nothing is claimed when it is not stated');
});

test('a cap on a box covers everything that runs inside it', () => {
  const svg = render(parse('amn\n  env self-hosted d "Driver" isolation=container max-turns=120 budget=$10 {\n    agent a "A"\n  }\n'));
  checkXml(svg);
  assert.match(svg, />container · max 120 turns · \$10 in total</);
});

test('order numbers sit on their own lines and are explained in the key', () => {
  const m = parse('amn\n  agent lead "Lead"\n  agent a "A", b "B"\n  lead =>[order=1] a, b\n  lead ->[order=2] end artifact "Report"\n');
  const svg = render(m);
  assert.deepEqual([...svg.matchAll(/data-order="(\d+)"/g)].map((x) => x[1]), ['1', '1', '2', '1'], 'three lines, then the key');
  assert.ok(svg.includes('Intended order; same number, same time'));
  const pos = layout(m).edges.map((e) => e.orderPos);
  for (let i = 0; i < pos.length; i++) for (let j = 0; j < i; j++) assert.ok(Math.hypot(pos[i][0] - pos[j][0], pos[i][1] - pos[j][1]) > 20, 'numbers do not touch');
  assert.doesNotMatch(render(parse('amn\n  agent a "A"\n  a -> end returned\n')), /amn-order/);
});

test('two calls to one MCP server share a line and show each number once', () => {
  const orders = (/** @type {number} */ second) => layout(parse(`amn\n  agent a "A"\n  mcp s "S" tools t(read), u(read)\n  a ~>[order=1] s.t\n  a ~>[order=${second}] s.u\n`)).edges.map((e) => e.order);
  assert.deepEqual(orders(1), [[1], []]);
  assert.deepEqual(orders(2), [[1, 2], []]);
});

test('a run shows what happened, not the intended order', () => {
  const svg = render(parse('amn run\n  agent a "A"\n  tool t "T" side=read provider=builtin\n  a ~>[order=1] t\n  step a ~> t\n'));
  assert.doesNotMatch(svg, /amn-order/);
  assert.match(svg, /data-step="1"/);
});
