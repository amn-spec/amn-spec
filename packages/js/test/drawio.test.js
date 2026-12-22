import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { parse } from '../src/parse.js';
import { layout } from '../src/render/index.js';
import { drawioEncode, toDrawio } from '../src/drawio.js';
import { main } from '../src/cli.js';

const dir = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'conformance', 'valid');
const fixtures = fs.readdirSync(dir).filter((f) => f.endsWith('.amn')).sort();
const load = (f) => parse(fs.readFileSync(path.join(dir, f), 'utf8'));

const decode = (b64) => decodeURIComponent(zlib.inflateRawSync(Buffer.from(b64, 'base64')).toString('latin1'));

/** Check tags nest properly and attribute text is escaped. */
function wellFormed(xml) {
  const open = [];
  const rest = xml.replace(/<(\/?)([A-Za-z]+)((?:\s+[\w-]+="[^"<]*")*)\s*(\/?)>/g, (all, close, name, attrs, self) => {
    if (close) assert.equal(open.pop(), name, 'tags nest');
    else if (!self) open.push(name);
    return '';
  });
  assert.equal(rest.trim(), '', 'nothing outside tags');
  assert.deepEqual(open, []);
  assert.doesNotMatch(xml, /&(?!(amp|lt|gt|quot);)/);
}

/** Cells as {id, parent, source, target, vertex, edge, style, label, amn}, in file order. */
function cells(xml) {
  const at = (s, n) => { const m = s.match(new RegExp(`\\s${n}="([^"]*)"`)); return m ? m[1] : undefined; };
  return [...xml.matchAll(/(?:<UserObject([^>]*)>)?<mxCell([^>]*)>/g)].map(([, o = '', c]) => ({
    id: at(o, 'id') || at(c, 'id'), label: at(o, 'label') ?? at(c, 'value'), amn: at(o, 'amn'), amnId: at(o, 'amnId'), implied: at(o, 'amnImplied'),
    parent: at(c, 'parent'), source: at(c, 'source'), target: at(c, 'target'), vertex: at(c, 'vertex'), edge: at(c, 'edge'), style: at(c, 'style') || '',
  }));
}

for (const f of fixtures) {
  for (const icons of ['shape', 'image']) {
    test(`draw.io export: ${f} (${icons})`, () => {
      const model = load(f);
      const xml = toDrawio(model, { icons });
      assert.equal(toDrawio(model, { icons }), xml, 'deterministic');
      wellFormed(xml);
      assert.doesNotMatch(xml, /NaN|undefined|Infinity/);

      const all = cells(xml);
      const byId = new Map(all.map((c) => [c.id, c]));
      assert.equal(byId.size, all.length, 'ids are unique');
      const seen = new Set();
      for (const c of all) {
        if (c.id !== '0') assert.ok(seen.has(c.parent), `${c.id} comes after its parent`);
        seen.add(c.id);
        for (const m of c.style.matchAll(/stencil\(([^)]*)\)/g)) wellFormed(decode(m[1]));
      }

      // every laid-out element, box and connector is there, and lines are attached to what they join
      const L = layout(model);
      for (const id of [...Object.keys(L.nodes), ...Object.keys(L.containers)]) assert.ok(byId.has(`amn-${id}`), id);
      for (const n of Object.values(L.nodes)) assert.equal(byId.get(`amn-${n.id}`).parent, n.parent == null ? '1' : `amn-${n.parent}`);
      L.edges.forEach((e, i) => {
        const c = byId.get(`line-${i}`);
        assert.deepEqual([c.source, c.target], [`amn-${e.from}`, `amn-${e.to}`]);
      });
      assert.ok(byId.has('key') && byId.has('credit'));
    });
  }
}

test('inline shapes use the encoding draw.io reads', () => {
  const text = '<shape name="é ✓">' + 'x'.repeat(70000) + '</shape>'; // longer than one stored block
  assert.equal(decode(drawioEncode(text)), text);
});

test('labels cannot break out of the file or its HTML labels', () => {
  const xml = toDrawio(parse('amn "A <b> & \\"q\\""\n  agent a "<img src=x onerror=alert(1)> & co"\n  tool t "T" side=read\n  a ~> t : <i>x</i>\n'));
  wellFormed(xml);
  assert.match(xml, /&amp;lt;img/);
  assert.doesNotMatch(xml, /&lt;img|&lt;i&gt;x/);
});

test('legend, credit, tint and run steps follow the options', () => {
  const model = load('11-run.amn');
  const bare = cells(toDrawio(model, { legend: false, credit: false }));
  assert.ok(!bare.some((c) => c.id === 'key' || c.id === 'credit'));
  assert.match(toDrawio(model), /fillColor=#eef3ff/);
  assert.doesNotMatch(toDrawio(model, { tint: false }), /fillColor=#eef3ff/);
  const steps = (o) => cells(toDrawio(model, { legend: false, ...o })).filter((c) => /fontColor=#fff/.test(c.style)).map((c) => c.label);
  assert.deepEqual(steps({ view: 'diagram' }), []);
  assert.deepEqual(steps({ view: 'run' }).sort(), ['1', '2', '3', '4']);
});

test('names match the draw.io library', () => {
  const lib = JSON.parse(fs.readFileSync(path.join(dir, '../../libraries/drawio/amn.drawio.xml'), 'utf8').replace(/^\s*<mxlibrary>|<\/mxlibrary>\s*$/g, ''));
  const known = new Set(lib.flatMap((e) => [...decode(e.xml).matchAll(/\samn="([^"]*)"/g)].map((m) => m[1])));
  const extra = new Set();
  for (const f of fixtures) for (const c of cells(toDrawio(load(f)))) if (c.amn && !c.implied && !known.has(c.amn)) extra.add(c.amn);
  assert.deepEqual([...extra].sort(), ['key', 'read', 'write']); // one-way halves of the library's read-write line
});

test('amn drawio writes a file and checks --icons', async () => {
  const out = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'amn-drawio-')), 'x.drawio');
  let err = '';
  const io = { out: () => {}, err: (s) => { err += s; } };
  const src = path.join(dir, '01-support-agent.amn');
  assert.equal(await main(['drawio', src, '-o', out, '--icons', 'image'], io), 0);
  assert.equal(fs.readFileSync(out, 'utf8'), toDrawio(load('01-support-agent.amn'), { icons: 'image' }));
  assert.equal(await main(['drawio', src, '--icons=png'], io), 2);
  assert.match(err, /unknown icons 'png'/);
});

test('markup in any field of a JSON model stays text', () => {
  const bad = '"><script>x</script>';
  const src = JSON.parse(fs.readFileSync(path.join(dir, '08-code-review.json'), 'utf8'));
  let tried = 0;
  const visit = (o) => {
    for (const k of Object.keys(o)) {
      const was = o[k];
      if (was && typeof was === 'object') { visit(was); continue; }
      o[k] = bad;
      let xml = null;
      try { xml = toDrawio(src); } catch { /* a model this broken is refused */ }
      if (xml) {
        wellFormed(xml);
        // draw.io reads these three as HTML, so text in them is escaped twice
        assert.doesNotMatch(xml, /\s(?:label|value|tooltip)="[^"]*&lt;script/);
        tried++;
      }
      o[k] = was;
    }
  };
  visit({ elements: src.elements.slice(0, 40), connectors: src.connectors });
  assert.ok(tried > 50, `${tried} fields`);
});
