import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import vm from 'node:vm';
import { fileURLToPath } from 'node:url';
import { build, bundle } from '../scripts/build.mjs';
import { commands, findSecrets, pageHtml } from '../src/cli-render.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const fixtures = path.resolve(here, '../../../conformance/valid');

function runBundle(code) {
  const registry = new Map();
  class HTMLElement {}
  const window = {};
  const ctx = { window, HTMLElement, customElements: { get: (n) => registry.get(n), define: (n, c) => registry.set(n, c) }, console, setTimeout, clearTimeout };
  window.window = window;
  vm.createContext(ctx);
  vm.runInContext(code, ctx, { filename: 'amn.js' });
  return { AMN: window.AMN, registry };
}

test('dist/amn.js is a classic script that exposes window.AMN', () => {
  const file = build();
  const code = fs.readFileSync(file, 'utf8');
  assert.ok(!/^\s*(import|export)\s/m.test(code), 'no module syntax left');
  const { AMN, registry } = runBundle(code);
  for (const k of ['parse', 'print', 'lint', 'render', 'layout', 'load']) assert.equal(typeof AMN[k], 'function', k);
  assert.ok(registry.has('amn-viewer'));
  const model = AMN.load(fs.readFileSync(path.join(fixtures, '08-code-review.amn'), 'utf8'));
  const svg = AMN.render(model);
  assert.match(svg, /^<svg xmlns="http:\/\/www.w3.org\/2000\/svg"/);
  assert.match(svg, /data-id="lead"/);
  assert.ok(Array.isArray(AMN.lint(model)));
  assert.equal(AMN.parse(AMN.print(model)).elements.length, model.elements.length);
});

test('the bundle matches the ES modules', async () => {
  const { render } = await import('../src/render/index.js');
  const { parse } = await import('../src/parse.js');
  const { toDrawio } = await import('../src/drawio.js');
  const { AMN } = runBundle(bundle(path.resolve(here, '../src/browser.js')));
  const text = fs.readFileSync(path.join(fixtures, '09-insurance-claims.amn'), 'utf8');
  assert.equal(AMN.render(AMN.parse(text)), render(parse(text)));
  for (const o of [{}, { collapsed: true }]) assert.equal(AMN.toDrawio(AMN.parse(text), o), toDrawio(parse(text), o));
});

test('the bundler rewrites the module forms the package uses', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'amn-bundle-'));
  fs.writeFileSync(path.join(dir, 'a.js'), "export const x = 1;\nexport function f() { return x + 1; }\nconst h = 3;\nexport { h as hidden };\n");
  fs.writeFileSync(path.join(dir, 'b.js'), "export { x, f as g } from './a.js';\nexport * as ns from './a.js';\nexport * from './a.js';\n");
  fs.writeFileSync(path.join(dir, 'main.js'), "import { x, g, ns, hidden } from './b.js';\nimport * as all from './a.js';\nwindow.out = [x, g(), ns.f(), hidden, all.x];\n");
  const window = {};
  vm.runInNewContext(bundle(path.join(dir, 'main.js')), { window });
  assert.deepEqual([...window.out], [1, 2, 2, 3, 1]);
  fs.writeFileSync(path.join(dir, 'bad.js'), 'export default 1;\n');
  fs.writeFileSync(path.join(dir, 'main2.js'), "import './bad.js';\n");
  assert.throws(() => bundle(path.join(dir, 'main2.js')), /export default/);
  fs.writeFileSync(path.join(dir, 'bad.js'), 'export const a = 1, b = { c: 2 };\n');
  assert.throws(() => bundle(path.join(dir, 'main2.js')), /one name per statement/);
});

function capture() {
  const io = { o: '', e: '', out: (s) => { io.o += s; }, err: (s) => { io.e += s; } };
  return io;
}

test('amn render writes an SVG', async () => {
  const io = capture();
  const code = await commands.render.run([path.join(fixtures, '11-run.amn'), '--theme', 'dark', '--no-tint'], io);
  assert.equal(code, 0);
  assert.match(io.o, /amn-dark/);
  assert.match(io.o, /data-view="run"/);
  const forced = capture();
  assert.equal(await commands.render.run([path.join(fixtures, '04-router-handoffs.amn'), '--run'], forced), 0);
  assert.match(forced.o, /data-view="run"/);
  const bad = capture();
  assert.equal(await commands.render.run([path.join(fixtures, '04-router-handoffs.amn'), '--view', 'flow'], bad), 2);
  const shut = capture();
  assert.equal(await commands.render.run([path.join(fixtures, '15-claude-code.amn'), '--view', 'collapsed'], shut), 0);
  assert.match(shut.o, /data-collapsed="true"/);
});

test('amn page inlines the viewer and the model', async () => {
  const io = capture();
  const code = await commands.page.run([path.join(fixtures, '11-run.json'), '--title', 'My run', '--summary', 'What happened.'], io);
  assert.equal(code, 0);
  assert.match(io.o, /^<!DOCTYPE html>/);
  assert.match(io.o, /<title>My run<\/title>/);
  assert.match(io.o, /<amn-viewer src="#amn-model">/);
  assert.match(io.o, /<script type="application\/json" id="amn-model">\{/);
  assert.ok(!/<script[^>]+src=/.test(io.o), 'no external scripts');
  // the inline script never closes early
  const body = io.o.slice(io.o.indexOf('<script>\n') + 9, io.o.lastIndexOf('</script>'));
  assert.ok(!/<\/script/i.test(body));
});

test('amn page refuses models that contain secrets', async () => {
  const secrets = [
    'AKIAABCDEFGHIJKLMNOP', 'ghp_abcdefghijklmnopqrstuvwxyz0123', 'github_pat_11ABCDEFG0123456789_abcdef', 'xoxb-1234567890-abcdef',
    'sk-ant-api03-abcdefghijklmnop', 'sk-abcdefghijklmnopqrstuv', '-----BEGIN RSA PRIVATE KEY-----',
    'eyJhbGciOiJIUzI1NiJ9.eyJzdWIiOiIxMjM0NTY3ODkwIn0.abc', 'Bearer abcdefghijklmnopqrstuvwxyz012345',
  ];
  for (const s of secrets) {
    const model = { amn: '0.2', elements: [{ id: 'a', kind: 'agent', description: `uses ${s}` }], connectors: [] };
    assert.equal(findSecrets(model).length, 1, s);
  }
  assert.equal(findSecrets({ amn: '0.2', elements: [{ id: 'sk-learn', kind: 'agent', label: 'Ask the desk' }], connectors: [] }).length, 0);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'amn-page-'));
  const f = path.join(dir, 'm.json');
  fs.writeFileSync(f, JSON.stringify({ amn: '0.2', elements: [{ id: 'a', kind: 'agent', token: 'ghp_abcdefghijklmnopqrstuvwxyz0123' }], connectors: [] }));
  const io = capture();
  assert.equal(await commands.page.run([f, '-o', path.join(dir, 'out.html')], io), 1);
  assert.match(io.e, /look like secrets/);
  assert.ok(!fs.existsSync(path.join(dir, 'out.html')));
  assert.match(pageHtml({ amn: '0.2', meta: { title: '</script><b>' }, elements: [], connectors: [] }, ''), /&lt;\/script&gt;/);
});

test('amn page also checks the title and summary, and knows more kinds of key', async () => {
  const f = path.join(fixtures, '11-run.json');
  for (const flag of ['--title', '--summary']) {
    const io = capture();
    assert.equal(await commands.page.run([f, flag, 'key ghp_abcdefghijklmnopqrstuvwxyz0123'], io), 1, flag);
    assert.match(io.e, /look like secrets/);
  }
  // split so that secret scanners do not mistake these for real keys
  const more = ['AIza' + 'Sy0123456789abcdefghijklmnopqrstuvw', 'sk_' + 'live_0123456789abcdefghij', 'glpat-' + '0123456789abcdefghij',
    'npm_' + '0123456789abcdefghijklmnopqrstuvwxyz', 'password=hunter2hunter2'];
  for (const s of more) assert.equal(findSecrets({ note: `uses ${s}` }).length, 1, s);
  for (const s of ['password=<redacted>', 'token: ${TOKEN_VALUE}', 'npm_config_registry']) assert.equal(findSecrets({ note: s }).length, 0, s);
});
