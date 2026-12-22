import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

// ---- a very small DOM stand-in, enough to drive <amn-viewer> without a browser
class FakeClassList {
  constructor() { this.s = new Set(); }
  add(c) { this.s.add(c); } remove(c) { this.s.delete(c); } contains(c) { return this.s.has(c); }
  toggle(c, on) { if (on === undefined ? !this.s.has(c) : on) this.s.add(c); else this.s.delete(c); }
}
class FakeNode {
  constructor(tag = 'div') {
    this.tagName = tag.toUpperCase(); this.attrs = {}; this.children = new Map(); this.listeners = {};
    this.classList = new FakeClassList(); this.style = {}; this.innerHTML = ''; this.textContent = '';
    this.clientWidth = 1000; this.clientHeight = 600; this.value = '0'; this.hidden = false;
  }
  setAttribute(k, v) { this.attrs[k] = String(v); } getAttribute(k) { return k in this.attrs ? this.attrs[k] : null; }
  hasAttribute(k) { return k in this.attrs; } removeAttribute(k) { delete this.attrs[k]; }
  addEventListener(t, f) { (this.listeners[t] = this.listeners[t] || []).push(f); }
  querySelector(sel) {
    if (sel === 'svg' && !this.innerHTML.includes('<svg')) return null;
    if (sel === 'svg') { const n = new FakeNode('svg'); const m = this.innerHTML.match(/width="(\d+)" height="(\d+)"/); n.attrs.width = m[1]; n.attrs.height = m[2]; return n; }
    if (sel.startsWith('script')) return null;
    if (!this.children.has(sel)) this.children.set(sel, new FakeNode());
    return this.children.get(sel);
  }
  querySelectorAll() { return []; }
  getBoundingClientRect() { return { left: 0, top: 0, width: this.clientWidth, height: this.clientHeight }; }
  closest() { return null; }
  dispatchEvent() { return true; }
}
class FakeHTMLElement extends FakeNode {
  attachShadow() { this.shadowRoot = new FakeNode('#shadow'); return this.shadowRoot; }
}
const registry = new Map();
globalThis.HTMLElement = FakeHTMLElement;
globalThis.customElements = { get: (n) => registry.get(n), define: (n, c) => { if (registry.has(n)) throw new Error('already defined'); registry.set(n, c); } };

const viewer = await import('../src/viewer.js');
const { parse } = await import('../src/parse.js');
const here = path.dirname(fileURLToPath(import.meta.url));
const fixture = (n) => {
  const dir = path.resolve(here, '../../../conformance/valid');
  const f = fs.readdirSync(dir).find((x) => x.startsWith(n) && x.endsWith('.amn'));
  return parse(fs.readFileSync(path.join(dir, f), 'utf8'));
};

test('defines <amn-viewer> once', () => {
  assert.equal(registry.get('amn-viewer'), viewer.AmnViewer);
  assert.equal(viewer.defineViewer(), false);
});

test('offers run mode only when there are run steps', () => {
  assert.deepEqual(viewer.availableViews(fixture('11')), ['diagram', 'run']);
  assert.deepEqual(viewer.availableViews({ elements: [{ id: 's', kind: 'start' }], connectors: [] }), ['diagram']);
  assert.equal(viewer.defaultView(fixture('11')), 'run');
  assert.equal(viewer.defaultView(fixture('01')), 'diagram');
});

test('low-value steps are retries, skips and reads', () => {
  assert.ok(viewer.isLowValueStep({ status: 'retried' }));
  assert.ok(viewer.isLowValueStep({ status: 'skipped' }));
  assert.ok(viewer.isLowValueStep({ kind: 'read' }));
  assert.ok(!viewer.isLowValueStep({ status: 'ok', kind: 'invoke' }));
});

test('detail panels list fields and connectors', () => {
  const m = fixture('08');
  const d = viewer.elementDetails(m, 'lead');
  assert.equal(d.label, 'Review lead');
  assert.equal(d.family, 'actor');
  assert.equal(d.container, 'CI microVM');
  assert.ok(d.incoming.some((c) => c.kind === 'sequence'));
  assert.ok(d.outgoing.some((c) => c.kind === 'delegate'));
  assert.ok(d.attrs.some(([k]) => k === 'loop'));
  const i = m.connectors.findIndex((c) => c.kind === 'delegate');
  const c = viewer.connectorDetails(m, i);
  assert.equal(c.kind, 'delegate');
  assert.equal(c.text, 'Review lead → Security');
  assert.equal(viewer.elementDetails(m, 'nope'), null);
});

test('loadText reads JSON and AMN text', () => {
  assert.equal(viewer.loadText('{"amn":"0.2","elements":[],"connectors":[]}').amn, '0.2');
  assert.ok(viewer.loadText('amn "x"\n  agent a\n').elements.length);
});

test('the element renders the model, details, and the run panel', () => {
  const el = new viewer.AmnViewer();
  el.connectedCallback();
  const sr = el.shadowRoot;
  assert.match(sr.innerHTML, /<style>/);
  el.model = fixture('11');
  const canvas = sr.querySelector('.canvas');
  assert.match(canvas.innerHTML, /^<svg /);
  assert.match(canvas.innerHTML, /data-view="run"/);
  const tabs = sr.querySelector('.tabs').innerHTML;
  assert.match(tabs, /data-view="diagram"/);
  const side = sr.querySelector('.side');
  assert.match(side.innerHTML, /Searched the knowledge base/);
  el._goStep(2);
  assert.match(side.innerHTML, /class="cur"/);
  el._select({ type: 'el', id: 'helper' });
  assert.match(side.innerHTML, /Helper agent/);
  assert.match(side.innerHTML, /Incoming/);
  el._view = 'diagram';
  el._update(true);
  assert.match(canvas.innerHTML, /data-view="diagram"/);
  el._theme = 'dark';
  el._update(false);
  assert.match(canvas.innerHTML, /amn-dark/);
  el._hideLow = true;
  assert.equal(el._visibleSteps().length, 4);
});

test('the viewer opens in the view it is told to, and a button switches', () => {
  const el = new viewer.AmnViewer();
  el.connectedCallback();
  el.model = fixture('15');
  const canvas = el.shadowRoot.querySelector('.canvas'), shut = () => canvas.innerHTML.includes('data-collapsed="true"');
  assert.equal(shut(), false);
  el.setAttribute('collapsed', '');
  el.attributeChangedCallback('collapsed', null, '');
  assert.equal(shut(), true);
  assert.equal(el.collapsed, true);
  const button = el.shadowRoot.querySelector('[data-act=collapse]');
  assert.equal(button.textContent, 'Explode');
  el._collapsed = false;
  el._update(true);
  assert.equal(shut(), false);
  assert.equal(button.textContent, 'Collapse');
});

test('a broken model shows an error instead of throwing', () => {
  const el = new viewer.AmnViewer();
  el.connectedCallback();
  el._error = 'bad input';
  el._update(true);
  assert.match(el.shadowRoot.querySelector('.canvas').innerHTML, /bad input/);
});

test('no field of a model can put markup into the diagram or the panels', () => {
  const evil = '"><img src=x>';
  const paths = (o, p = []) => (o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => [[...p, k], ...paths(v, [...p, k])]) : []);
  const leaked = new Set();
  const src = JSON.stringify(fixture('11'));
  for (const p of paths(JSON.parse(src))) {
    const m = JSON.parse(src);
    p.slice(0, -1).reduce((o, k) => o[k], m)[p.at(-1)] = evil;
    if (!Array.isArray(m.elements) || !Array.isArray(m.connectors)) continue;
    const el = new viewer.AmnViewer();
    el.connectedCallback();
    el.model = m;
    const sr = el.shadowRoot;
    const check = () => { if (['.canvas', '.side', '.tabs'].some((s) => sr.querySelector(s).innerHTML.includes('<img'))) leaked.add(p.join('.')); };
    check();
    m.elements.forEach((e) => { el._select({ type: 'el', id: e.id }); check(); });
    m.connectors.forEach((c, index) => { el._select({ type: 'conn', index }); check(); });
  }
  assert.deepEqual([...leaked], []);
});
