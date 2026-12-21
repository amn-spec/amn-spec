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

test('offers only the views that make sense', () => {
  assert.deepEqual(viewer.availableViews(fixture('11')), ['flow', 'structure', 'deployment', 'run', 'context']);
  assert.deepEqual(viewer.availableViews({ elements: [{ id: 's', kind: 'start' }], connectors: [] }), ['flow', 'structure', 'deployment']);
  assert.equal(viewer.defaultView(fixture('11')), 'run');
  assert.equal(viewer.defaultView(fixture('01')), 'structure');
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
  assert.equal(viewer.loadText('{"amn":"0.1","elements":[],"connectors":[]}').amn, '0.1');
  assert.ok(viewer.loadText('amn flow "x"\n  agent a\n').elements.length);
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
  assert.match(tabs, /data-view="context"/);
  const side = sr.querySelector('.side');
  assert.match(side.innerHTML, /Searched the knowledge base/);
  el._goStep(2);
  assert.match(side.innerHTML, /class="cur"/);
  el._select({ type: 'el', id: 'helper' });
  assert.match(side.innerHTML, /Helper agent/);
  assert.match(side.innerHTML, /Incoming/);
  el._view = 'structure';
  el._update(true);
  assert.match(canvas.innerHTML, /data-view="structure"/);
  el._theme = 'dark';
  el._update(false);
  assert.match(canvas.innerHTML, /amn-dark/);
  el._hideLow = true;
  assert.equal(el._visibleSteps().length, 4);
});

test('a broken model shows an error instead of throwing', () => {
  const el = new viewer.AmnViewer();
  el.connectedCallback();
  el._error = 'bad input';
  el._update(true);
  assert.match(el.shadowRoot.querySelector('.canvas').innerHTML, /bad input/);
});
