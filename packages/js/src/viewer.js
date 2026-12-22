// <amn-viewer>: an interactive viewer for AMN models. Self-contained (shadow
// DOM, own styles, no network requests except an explicit `src` URL).

import { render, viewFilter } from './render/index.js';
import { parse } from './parse.js';
import { print } from './print.js';
import { toDrawio } from './drawio.js';
import { coreKind, FAMILY } from './render/kinds.js';
import { displayLabel } from './render/layout.js';

// ---------------------------------------------------------------- pure helpers (exported for tests)

const VIEW_NAMES = { diagram: 'Diagram', run: 'Run' };

/** Modes that make sense for this model: the diagram, plus run when it has steps. */
export function availableViews(model) {
  const out = ['diagram'];
  if (model && model.run && Array.isArray(model.run.steps) && model.run.steps.length) out.push('run');
  return out;
}

/** The mode to open first: run when the header says `amn run`, else the diagram. */
export function defaultView(model) {
  const avail = availableViews(model);
  return model && model.mode === 'run' && avail.includes('run') ? 'run' : 'diagram';
}

/** Low-value run steps: skipped or retried steps, and reads. */
export function isLowValueStep(step) {
  if (!step) return true;
  return step.status === 'skipped' || step.status === 'retried' || step.kind === 'read';
}

const SKIP_FIELDS = new Set(['id', 'kind', 'label', 'description', 'in', 'inferred', 'x', 'y', 'w', 'h']);

function fmtValue(v) {
  if (v == null) return '';
  if (typeof v === 'object') return JSON.stringify(v);
  return String(v);
}

/** Describe one connector in a line, "a -> b". */
export function connectorLine(model, c) {
  const byId = new Map((model.elements || []).map((e) => [e.id, e]));
  const name = (id) => (byId.has(id) ? displayLabel(byId.get(id)) : String(id));
  return `${name(c.from)} → ${name(c.to)}`;
}

/** Fields for the detail panel of an element. */
export function elementDetails(model, id) {
  const els = model.elements || [];
  const el = els.find((e) => e && e.id === id);
  if (!el) return null;
  const k = coreKind(el);
  const attrs = Object.entries(el).filter(([key]) => !SKIP_FIELDS.has(key)).map(([key, v]) => [key, fmtValue(v)]);
  const cons = model.connectors || [];
  const incoming = [], outgoing = [];
  cons.forEach((c, i) => {
    if (!c) return;
    if (c.to === id) incoming.push({ index: i, kind: c.kind, text: connectorLine(model, c), label: c.label || '' });
    if (c.from === id) outgoing.push({ index: i, kind: c.kind, text: connectorLine(model, c), label: c.label || '' });
  });
  const parent = el.in != null ? els.find((e) => e && e.id === el.in) : null;
  return {
    id: el.id, label: displayLabel(el), kind: el.kind, family: FAMILY[k] || '', description: el.description || '',
    inferred: !!el.inferred, container: parent ? displayLabel(parent) : '', attrs, incoming, outgoing,
  };
}

/** Fields for the detail panel of a connector. */
export function connectorDetails(model, index) {
  const c = (model.connectors || [])[index];
  if (!c) return null;
  const attrs = Object.entries(c).filter(([key]) => !['from', 'to', 'kind', 'label', 'inferred'].includes(key)).map(([k, v]) => [k, fmtValue(v)]);
  const steps = viewFilter(model, 'run').steps.filter((s) => s.connector === index).map((s) => s.n);
  return { index, kind: c.kind, label: c.label || '', from: c.from, to: c.to, text: connectorLine(model, c), inferred: !!c.inferred, attrs, steps };
}

/** Load a model from text: JSON when it starts with `{`, AMN text otherwise. */
export function loadText(text) {
  const t = String(text);
  return t.trimStart().startsWith('{') ? JSON.parse(t) : parse(t);
}

function slug(s) {
  return String(s || 'amn-diagram').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'amn-diagram';
}

function escHtml(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

function fmtMs(ms) {
  if (ms == null || isNaN(ms)) return '';
  return ms >= 1000 ? `${(ms / 1000).toFixed(ms >= 10000 ? 0 : 1)} s` : `${Math.round(ms)} ms`;
}

// ---------------------------------------------------------------- styles

const STYLE = `
:host{display:block;position:relative;height:var(--amn-height,640px);min-height:320px;font:14px/1.4 Inter,system-ui,-apple-system,'Segoe UI',Roboto,sans-serif;--ink:#111;--paper:#fff;--muted:#5d6470;--line:#d9dce1;--chip:#f3f4f6;--accent:#0b5cff;--accent-ink:#fff}
.root{position:absolute;inset:0;display:flex;flex-direction:column;color:var(--ink);background:var(--paper);border:1px solid var(--line);border-radius:10px;overflow:hidden}
.root.dark{--ink:#e6e6e6;--paper:#15171b;--muted:#a1a8b3;--line:#30343b;--chip:#22262c;--accent:#7aa7ff;--accent-ink:#0b0d10}
.bar{display:flex;flex-wrap:wrap;align-items:center;gap:6px 12px;padding:8px 10px;border-bottom:1px solid var(--line)}
.title{font-weight:650;margin-right:auto;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:40ch}
.tabs{display:flex;gap:2px;background:var(--chip);border-radius:8px;padding:2px}
button,select,.btn{font:inherit;font-size:13px;color:var(--ink);background:transparent;border:1px solid transparent;border-radius:6px;padding:4px 9px;cursor:pointer}
button:hover{background:var(--chip)}
.tabs button[aria-selected=true]{background:var(--paper);border-color:var(--line);font-weight:600}
.tools{display:flex;gap:2px;align-items:center}
.tools button{border-color:var(--line);min-width:30px}
:focus-visible{outline:2px solid var(--accent);outline-offset:2px}
.main{flex:1;display:flex;min-height:0;position:relative}
.stage{flex:1;position:relative;overflow:hidden;cursor:grab;touch-action:none;background:var(--paper)}
.stage.dragging{cursor:grabbing}
.canvas{position:absolute;left:0;top:0;transform-origin:0 0}
.canvas svg{display:block}
.canvas .amn-el[data-id],.canvas .amn-conn{cursor:pointer}
.canvas .amn-el[data-id]:focus,.canvas .amn-conn:focus{outline:none}
.canvas .amn-el.sel,.canvas .amn-conn.sel,.canvas .amn-conn-label.sel{color:var(--accent)}
.side{width:320px;max-width:45%;border-left:1px solid var(--line);overflow:auto;padding:12px 14px;background:var(--paper)}
.side[hidden]{display:none}
.side h2{font-size:15px;margin:0 0 2px}
.side h3{font-size:12px;text-transform:uppercase;letter-spacing:.04em;color:var(--muted);margin:14px 0 4px}
.side .kind{color:var(--muted);font-size:12.5px}
.side dl{display:grid;grid-template-columns:auto 1fr;gap:2px 10px;margin:0;font-size:13px}
.side dt{color:var(--muted)}.side dd{margin:0;word-break:break-word}
.side ul{list-style:none;margin:0;padding:0}
.side li button{display:block;width:100%;text-align:left;padding:3px 6px;font-size:13px}
.tag{display:inline-block;font-size:11px;padding:0 6px;border-radius:9px;border:1px solid var(--line);margin-left:6px;color:var(--muted)}
.close{float:right;font-size:16px;line-height:1;padding:2px 7px}
.steps{list-style:none;margin:8px 0 0;padding:0}
.steps li button{display:grid;grid-template-columns:28px 1fr;gap:2px 6px;padding:6px}
.steps .n{font-weight:700;background:var(--ink);color:var(--paper);border-radius:9px;text-align:center;font-size:11px;height:18px;line-height:18px;grid-row:span 2}
.steps .meta{color:var(--muted);font-size:12px}
.steps li.cur button{background:var(--chip);outline:1px solid var(--accent)}
.steps li.err .meta{color:#d33}
.timeline{display:flex;align-items:center;gap:8px;padding:6px 10px;border-top:1px solid var(--line)}
.timeline[hidden]{display:none}
.timeline input[type=range]{flex:1}
.timeline .pos{font-size:12px;color:var(--muted);min-width:9ch;text-align:right}
label.chk{font-size:12.5px;color:var(--muted);display:flex;gap:4px;align-items:center}
.msg{padding:24px;color:var(--muted)}
.msg.error{color:#c22}
.desc{font-size:13px;margin:6px 0 0}
@media (max-width:720px){.main{flex-direction:column}.side{width:auto;max-width:none;max-height:45%;border-left:0;border-top:1px solid var(--line)}.title{max-width:100%;flex-basis:100%}}
`;

// ---------------------------------------------------------------- element

const Base = typeof HTMLElement !== 'undefined' ? HTMLElement : class {};
let counter = 0;

export class AmnViewer extends Base {
  static get observedAttributes() { return ['src', 'view', 'theme', 'collapsed']; }

  constructor() {
    super();
    this._model = null;
    this._view = null;
    this._theme = null;
    this._sel = null; // {type:'el'|'conn'|'step', id|index}
    this._step = 0; // current run step position (0 = none)
    this._hideLow = false;
    this._zoom = { s: 1, x: 0, y: 0 };
    this._timer = null;
    this._id = 'amnv' + (++counter);
    this._built = false;
  }

  get model() { return this._model; }
  set model(m) {
    this._model = m && typeof m === 'object' ? m : null;
    this._error = null;
    this._view = null;
    this._sel = null;
    this._step = 0;
    this._update(true);
  }

  connectedCallback() {
    this._build();
    if (!this._model) this._loadInput();
    else this._update(true);
  }

  disconnectedCallback() { this._stop(); }

  attributeChangedCallback(name, oldV, newV) {
    if (!this._built || oldV === newV) return;
    if (name === 'src') this._loadInput();
    else if (name === 'view') { this._view = newV; this._update(true); } else if (name === 'theme') { this._theme = newV; this._update(false); }
    else if (name === 'collapsed') { this._collapsed = null; this._update(true); }
  }

  // ----- input
  async _loadInput() {
    try {
      const src = this.getAttribute && this.getAttribute('src');
      if (src) {
        if (src.startsWith('#')) {
          const root = this.getRootNode ? this.getRootNode() : null;
          const node = (root && root.getElementById ? root.getElementById(src.slice(1)) : null) ||
            (typeof document !== 'undefined' ? document.getElementById(src.slice(1)) : null);
          if (!node) throw new Error(`no element ${src}`);
          this._setLoaded(loadText(node.textContent));
        } else {
          const res = await fetch(src);
          if (!res.ok) throw new Error(`could not load ${src}: ${res.status}`);
          this._setLoaded(loadText(await res.text()));
        }
        return;
      }
      const script = this.querySelector && (this.querySelector('script[type="text/amn"]') || this.querySelector('script[type="application/json"]'));
      if (script) this._setLoaded(loadText(script.textContent));
    } catch (e) {
      this._error = e && e.message ? e.message : String(e);
      this._update(true);
    }
  }

  _setLoaded(m) { this.model = m; }

  // ----- structure
  _build() {
    if (this._built) return;
    this._built = true;
    const root = this.shadowRoot || this.attachShadow({ mode: 'open' });
    root.innerHTML = `<style>${STYLE}</style>
<div class="root" part="root">
  <div class="bar">
    <div class="title" part="title"></div>
    <div class="tabs" role="tablist" aria-label="Diagram mode"></div>
    <div class="tools">
      <button type="button" data-act="collapse" title="Switch between the exploded and the collapsed view"></button>
      <button type="button" data-act="zoom-out" title="Zoom out" aria-label="Zoom out">−</button>
      <button type="button" data-act="zoom-in" title="Zoom in" aria-label="Zoom in">+</button>
      <button type="button" data-act="fit" title="Fit to view" aria-label="Fit to view">Fit</button>
      <button type="button" data-act="theme" title="Toggle light or dark" aria-label="Toggle light or dark">Theme</button>
      <button type="button" data-act="dl-json" title="Download the model as JSON">JSON</button>
      <button type="button" data-act="dl-amn" title="Download the model as AMN text">AMN</button>
      <button type="button" data-act="dl-svg" title="Download the current diagram as SVG">SVG</button>
      <button type="button" data-act="dl-drawio" title="Download an editable diagram for draw.io (Lucid can import it too)">draw.io</button>
    </div>
  </div>
  <div class="main">
    <div class="stage" tabindex="0" aria-label="Diagram. Drag to pan, use the mouse wheel or plus and minus to zoom."><div class="canvas"></div></div>
    <aside class="side" hidden aria-live="polite"></aside>
  </div>
  <div class="timeline" hidden>
    <button type="button" data-act="play" aria-label="Play the run">▶</button>
    <input type="range" min="0" max="0" value="0" aria-label="Run step">
    <span class="pos"></span>
  </div>
</div>`;
    const q = (s) => root.querySelector(s);
    this._els = {
      root: q('.root'), title: q('.title'), tabs: q('.tabs'), stage: q('.stage'), canvas: q('.canvas'), side: q('.side'),
      timeline: q('.timeline'), range: q('.timeline input'), pos: q('.timeline .pos'), play: q('[data-act=play]'), collapse: q('[data-act=collapse]'),
    };
    root.addEventListener('click', (ev) => this._onClick(ev));
    root.addEventListener('keydown', (ev) => this._onKey(ev));
    const st = this._els.stage;
    st.addEventListener('wheel', (ev) => this._onWheel(ev), { passive: false });
    st.addEventListener('pointerdown', (ev) => this._onDown(ev));
    st.addEventListener('pointermove', (ev) => this._onMove(ev));
    st.addEventListener('pointerup', (ev) => this._onUp(ev));
    st.addEventListener('pointercancel', (ev) => this._onUp(ev));
    this._els.range.addEventListener('input', () => { this._stop(); this._goStep(Number(this._els.range.value)); });
    if (typeof window !== 'undefined' && window.matchMedia) {
      try {
        this._mq = window.matchMedia('(prefers-color-scheme: dark)');
        const fn = () => { if (!this._theme) this._update(false); };
        if (this._mq.addEventListener) this._mq.addEventListener('change', fn);
      } catch (e) { this._mq = null; }
    }
  }

  _themeNow() {
    if (this._theme) return this._theme;
    const attr = this.getAttribute && this.getAttribute('theme');
    if (attr === 'dark' || attr === 'light') return attr;
    return this._mq && this._mq.matches ? 'dark' : 'light';
  }

  /** True while the collapsed view is showing. */
  get collapsed() { return this._isCollapsed(); }

  /** The collapsed view lists tools, skills and stores inside each agent; the exploded view draws each one. */
  _isCollapsed() {
    if (this._collapsed != null) return this._collapsed;
    return !!(this.hasAttribute && this.hasAttribute('collapsed'));
  }

  _views() { return this._model ? availableViews(this._model) : []; }

  _currentView() {
    const avail = this._views();
    let v = this._view || (this.getAttribute && this.getAttribute('view'));
    if (!avail.includes(v)) v = defaultView(this._model);
    return v;
  }

  _steps() {
    if (!this._model) return [];
    return viewFilter(this._model, 'run').steps;
  }

  _visibleSteps() {
    const all = this._steps();
    return this._hideLow ? all.filter((s) => !isLowValueStep(s.step)) : all;
  }

  // ----- render
  _update(refit) {
    if (!this._built) return;
    const E = this._els;
    const dark = this._themeNow() === 'dark';
    E.root.classList.toggle('dark', dark);
    if (this._error || !this._model) {
      E.title.textContent = 'AMN';
      E.tabs.innerHTML = '';
      E.canvas.innerHTML = `<div class="msg${this._error ? ' error' : ''}">${escHtml(this._error || 'No model loaded.')}</div>`;
      E.side.hidden = true;
      E.timeline.hidden = true;
      return;
    }
    const m = this._model;
    const view = this._currentView();
    E.title.textContent = (m.meta && m.meta.title) || 'AMN diagram';
    E.tabs.innerHTML = this._views().map((v) => `<button type="button" role="tab" data-view="${v}" aria-selected="${v === view}" tabindex="${v === view ? 0 : -1}">${VIEW_NAMES[v]}</button>`).join('');
    const collapsed = this._isCollapsed();
    E.collapse.textContent = collapsed ? 'Explode' : 'Collapse';
    E.collapse.setAttribute('aria-label', collapsed ? 'Show the exploded view' : 'Show the collapsed view');
    let svg;
    try {
      svg = render(m, { view, collapsed, theme: dark ? 'dark' : 'light', idPrefix: this._id });
    } catch (e) {
      E.canvas.innerHTML = `<div class="msg error">Could not draw this diagram: ${escHtml(e.message || e)}</div>`;
      return;
    }
    this._svg = svg;
    E.canvas.innerHTML = svg;
    const svgEl = E.canvas.querySelector('svg');
    if (svgEl) {
      this._size = { w: Number(svgEl.getAttribute('width')) || 800, h: Number(svgEl.getAttribute('height')) || 600 };
      for (const g of E.canvas.querySelectorAll('.amn-el[data-id]')) {
        g.setAttribute('tabindex', '0');
        g.setAttribute('role', 'button');
        const d = elementDetails(m, g.getAttribute('data-id'));
        g.setAttribute('aria-label', d ? `${d.label}, ${d.kind}` : g.getAttribute('data-id'));
      }
      for (const g of E.canvas.querySelectorAll('.amn-conn')) {
        g.setAttribute('tabindex', '0');
        g.setAttribute('role', 'button');
        const c = (m.connectors || [])[Number(g.getAttribute('data-index'))];
        if (c) g.setAttribute('aria-label', `${c.kind} connector: ${connectorLine(m, c)}${c.label ? ', ' + c.label : ''}`);
      }
    }
    const isRun = view === 'run';
    E.timeline.hidden = !isRun;
    if (isRun) {
      const vs = this._visibleSteps();
      E.range.max = String(vs.length);
      if (this._step > vs.length) this._step = 0;
      E.range.value = String(this._step);
      const cur = vs[this._step - 1];
      E.pos.textContent = cur ? `step ${cur.n} of ${this._steps().length}` : `${vs.length} steps`;
    }
    if (refit) this._fit();
    else this._applyZoom();
    this._renderSide();
    this._applyHighlight();
  }

  _renderSide() {
    const E = this._els;
    const view = this._currentView();
    const m = this._model;
    let html = '';
    if (this._sel && this._sel.type === 'el') {
      const d = elementDetails(m, this._sel.id);
      if (d) html = this._elementHtml(d);
    } else if (this._sel && this._sel.type === 'conn') {
      const d = connectorDetails(m, this._sel.index);
      if (d) html = this._connHtml(d);
    }
    if (!html && view === 'run') html = this._runHtml();
    else if (html && view === 'run') html += '<hr style="border:0;border-top:1px solid var(--line);margin:14px 0">' + this._runHtml();
    E.side.hidden = !html;
    E.side.innerHTML = html;
  }

  _elementHtml(d) {
    const conList = (list) => list.length ? `<ul>${list.map((c) => `<li><button type="button" data-conn="${c.index}">${escHtml(c.kind)}: ${escHtml(c.text)}${c.label ? ` <span class="kind">(${escHtml(c.label)})</span>` : ''}</button></li>`).join('')}</ul>` : '<div class="kind">none</div>';
    return `<button type="button" class="close" data-act="close" aria-label="Close details">×</button>
<h2>${escHtml(d.label)}${d.inferred ? '<span class="tag">assumed</span>' : ''}</h2>
<div class="kind">${escHtml(d.kind)} · ${escHtml(d.family)}${d.container ? ` · in ${escHtml(d.container)}` : ''}</div>
${d.description ? `<p class="desc">${escHtml(d.description)}</p>` : ''}
<h3>Attributes</h3><dl><dt>id</dt><dd>${escHtml(d.id)}</dd>${d.attrs.map(([k, v]) => `<dt>${escHtml(k)}</dt><dd>${escHtml(v)}</dd>`).join('')}</dl>
<h3>Incoming</h3>${conList(d.incoming)}
<h3>Outgoing</h3>${conList(d.outgoing)}`;
  }

  _connHtml(d) {
    const el = (id) => `<button type="button" data-el="${escHtml(id)}" style="padding:0 4px">${escHtml(id)}</button>`;
    return `<button type="button" class="close" data-act="close" aria-label="Close details">×</button>
<h2>${escHtml(d.kind)} connector${d.inferred ? '<span class="tag">assumed</span>' : ''}</h2>
<div class="kind">${escHtml(d.text)}</div>
<h3>Fields</h3><dl><dt>from</dt><dd>${el(d.from)}</dd><dt>to</dt><dd>${el(d.to)}</dd>${d.label ? `<dt>label</dt><dd>${escHtml(d.label)}</dd>` : ''}${d.attrs.map(([k, v]) => `<dt>${escHtml(k)}</dt><dd>${escHtml(v)}</dd>`).join('')}${d.steps.length ? `<dt>run steps</dt><dd>${escHtml(d.steps.join(', '))}</dd>` : ''}</dl>`;
  }

  _runHtml() {
    const vs = this._visibleSteps();
    const all = this._steps();
    const cur = vs[this._step - 1];
    const items = vs.map((s, i) => {
      const st = s.step;
      const meta = [fmtMs(st.durationMs), st.tokens != null ? `${st.tokens} tokens` : '', st.cost != null ? `cost ${st.cost}` : '', st.status || '', st.inferred ? 'inferred' : ''].filter(Boolean).join(' · ');
      const what = st.summary || [st.from, st.kind, st.to].filter(Boolean).join(' ');
      return `<li class="${cur === s ? 'cur' : ''}${st.status === 'error' ? ' err' : ''}"><button type="button" data-step="${i + 1}" aria-current="${cur === s}"><span class="n">${escHtml(s.n)}</span><span>${escHtml(what)}</span><span class="meta">${escHtml(meta)}</span></button></li>`;
    }).join('');
    return `<h2>Run</h2><div class="kind">${all.length} steps${this._hideLow ? `, ${all.length - vs.length} hidden` : ''}</div>
<label class="chk"><input type="checkbox" data-act="lowvalue" ${this._hideLow ? 'checked' : ''}> Hide low-value steps (retries, skips, reads)</label>
<ol class="steps">${items}</ol>`;
  }

  _applyHighlight() {
    const E = this._els;
    const all = E.canvas.querySelectorAll('.amn-el, .amn-conn, .amn-conn-label, .amn-el-steps');
    for (const g of all) { g.classList.remove('sel'); g.classList.remove('dim'); g.classList.remove('hl'); }
    const view = this._currentView();
    let els = [], conns = [];
    if (view === 'run' && this._step > 0) {
      const s = this._visibleSteps()[this._step - 1];
      if (s) { els = s.elements; if (s.connector != null) conns = [s.connector]; }
    } else if (this._sel && this._sel.type === 'el') els = [this._sel.id];
    else if (this._sel && this._sel.type === 'conn') conns = [this._sel.index];
    if (!els.length && !conns.length) return;
    const m = this._model;
    // tools collapsed into their MCP server highlight the server
    const alias = (id) => {
      const e = (m.elements || []).find((x) => x && x.id === id);
      // in the collapsed view a store may be named only on the row of the tool that reaches it
      const row = E.canvas.querySelector(`.amn-row[data-holds~="${cssEsc(id)}"]`);
      if (row && !E.canvas.querySelector(`.amn-el[data-id="${cssEsc(id)}"]`)) return row.getAttribute('data-id');
      return e && e.server != null && !E.canvas.querySelector(`.amn-el[data-id="${cssEsc(id)}"]`) ? e.server : id;
    };
    const elSet = new Set(els.map(alias));
    const conSet = new Set(conns.map(String));
    for (const c of conns) {
      const cc = (m.connectors || [])[c];
      if (cc) { elSet.add(alias(cc.from)); elSet.add(alias(cc.to)); }
    }
    const dimOthers = view === 'run' && this._step > 0;
    for (const g of all) {
      const id = g.getAttribute('data-id'), idx = g.getAttribute('data-index');
      const on = (id != null && elSet.has(id)) || (idx != null && conSet.has(idx));
      if (on) g.classList.add('sel');
      else if (dimOthers && !g.classList.contains('amn-container')) g.classList.add('dim');
    }
  }

  // ----- interaction
  _onClick(ev) {
    if (this._dragged) { this._dragged = false; return; }
    const t = ev.target;
    const btn = t.closest && t.closest('button, input');
    if (btn) {
      const act = btn.getAttribute('data-act');
      if (btn.hasAttribute('data-view')) { this._view = btn.getAttribute('data-view'); this._sel = null; this._step = 0; this._stop(); this._update(true); return; }
      if (act === 'zoom-in') return this._zoomBy(1.25);
      if (act === 'zoom-out') return this._zoomBy(0.8);
      if (act === 'fit') return this._fit();
      if (act === 'theme') { this._theme = this._themeNow() === 'dark' ? 'light' : 'dark'; this._update(false); return; }
      if (act === 'collapse') { this._collapsed = !this._isCollapsed(); this._update(true); return; }
      if (act === 'dl-json') return this._download(JSON.stringify(this._model, null, 2) + '\n', 'json', 'application/json');
      if (act === 'dl-amn') { let txt; try { txt = print(this._model); } catch (e) { txt = '# could not print: ' + e.message + '\n'; } return this._download(txt, 'amn', 'text/plain'); }
      if (act === 'dl-drawio') return this._download(toDrawio(this._model, { view: this._currentView(), collapsed: this._isCollapsed() }), 'drawio', 'application/xml');
      if (act === 'dl-svg') return this._download(this._svg || '', 'svg', 'image/svg+xml');
      if (act === 'close') { this._sel = null; this._renderSide(); this._applyHighlight(); return; }
      if (act === 'play') return this._timer ? this._stop() : this._play();
      if (act === 'lowvalue') { this._hideLow = btn.checked; this._step = 0; this._update(false); return; }
      if (btn.hasAttribute('data-step')) { this._stop(); this._goStep(Number(btn.getAttribute('data-step'))); return; }
      if (btn.hasAttribute('data-conn')) { this._select({ type: 'conn', index: Number(btn.getAttribute('data-conn')) }); return; }
      if (btn.hasAttribute('data-el')) { this._select({ type: 'el', id: btn.getAttribute('data-el') }); return; }
      return;
    }
    const g = t.closest && t.closest('.amn-el[data-id], .amn-conn, .amn-conn-label');
    if (!g) return;
    if (g.classList.contains('amn-el')) this._select({ type: 'el', id: g.getAttribute('data-id') });
    else this._select({ type: 'conn', index: Number(g.getAttribute('data-index')) });
  }

  _select(sel) {
    this._sel = sel;
    if (this._currentView() === 'run') this._step = 0;
    this._renderSide();
    this._applyHighlight();
    this.dispatchEvent && typeof CustomEvent !== 'undefined' && this.dispatchEvent(new CustomEvent('amn-select', { detail: sel }));
  }

  _goStep(i) {
    const vs = this._visibleSteps();
    this._step = Math.max(0, Math.min(vs.length, i));
    this._sel = null;
    this._els.range.value = String(this._step);
    const s = vs[this._step - 1];
    this._els.pos.textContent = s ? `step ${s.n} of ${this._steps().length}` : `${vs.length} steps`;
    this._renderSide();
    this._applyHighlight();
    const cur = this._els.side.querySelector('li.cur');
    if (cur && cur.scrollIntoView) cur.scrollIntoView({ block: 'nearest' });
  }

  _play() {
    const vs = this._visibleSteps();
    if (!vs.length) return;
    if (this._step >= vs.length) this._step = 0;
    this._els.play.textContent = '❚❚';
    this._els.play.setAttribute('aria-label', 'Pause');
    const tick = () => {
      if (this._step >= this._visibleSteps().length) { this._stop(); return; }
      this._goStep(this._step + 1);
    };
    tick();
    this._timer = setInterval(tick, 1100);
  }

  _stop() {
    if (this._timer) clearInterval(this._timer);
    this._timer = null;
    if (this._els && this._els.play) { this._els.play.textContent = '▶'; this._els.play.setAttribute('aria-label', 'Play the run'); }
  }

  _onKey(ev) {
    const t = ev.composedPath ? ev.composedPath()[0] : ev.target;
    if (ev.key === 'Escape') {
      if (this._sel || this._step) { this._sel = null; this._step = 0; this._stop(); this._renderSide(); this._applyHighlight(); ev.preventDefault(); }
      return;
    }
    if ((ev.key === 'Enter' || ev.key === ' ') && t && t.closest) {
      const g = t.closest('.amn-el[data-id], .amn-conn');
      if (g) {
        ev.preventDefault();
        if (g.classList.contains('amn-el')) this._select({ type: 'el', id: g.getAttribute('data-id') });
        else this._select({ type: 'conn', index: Number(g.getAttribute('data-index')) });
        return;
      }
    }
    if (t && t.getAttribute && t.getAttribute('role') === 'tab' && (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft')) {
      const tabs = [...this._els.tabs.querySelectorAll('button')];
      const i = tabs.indexOf(t);
      const n = tabs[(i + (ev.key === 'ArrowRight' ? 1 : tabs.length - 1)) % tabs.length];
      if (n) { n.click(); const again = this._els.tabs.querySelector(`[data-view="${n.getAttribute('data-view')}"]`); if (again) again.focus(); }
      ev.preventDefault();
      return;
    }
    const inStage = t && t.closest && t.closest('.stage');
    if (inStage && !(t.tagName === 'INPUT')) {
      if (ev.key === '+' || ev.key === '=') { this._zoomBy(1.25); ev.preventDefault(); } else if (ev.key === '-') { this._zoomBy(0.8); ev.preventDefault(); } else if (ev.key === '0') { this._fit(); ev.preventDefault(); }
    }
    if (this._currentView() === 'run' && (ev.key === 'ArrowRight' || ev.key === 'ArrowLeft') && !(t && t.getAttribute && t.getAttribute('role') === 'tab') && !(t && t.tagName === 'INPUT')) {
      this._stop();
      this._goStep(this._step + (ev.key === 'ArrowRight' ? 1 : -1));
      ev.preventDefault();
    }
  }

  // ----- pan and zoom
  _applyZoom() {
    const z = this._zoom;
    if (this._els && this._els.canvas) this._els.canvas.style.transform = `translate(${z.x}px, ${z.y}px) scale(${z.s})`;
  }

  _fit() {
    const st = this._els.stage;
    const W = st.clientWidth || 800, H = st.clientHeight || 500;
    const size = this._size || { w: 800, h: 600 };
    const s = Math.min(W / size.w, H / size.h, 1.5) * 0.96;
    this._zoom = { s, x: (W - size.w * s) / 2, y: (H - size.h * s) / 2 };
    this._applyZoom();
  }

  _zoomBy(k, cx, cy) {
    const st = this._els.stage;
    const W = st.clientWidth || 800, H = st.clientHeight || 500;
    if (cx == null) { cx = W / 2; cy = H / 2; }
    const z = this._zoom;
    const s = Math.max(0.1, Math.min(6, z.s * k));
    const r = s / z.s;
    this._zoom = { s, x: cx - (cx - z.x) * r, y: cy - (cy - z.y) * r };
    this._applyZoom();
  }

  _onWheel(ev) {
    ev.preventDefault();
    const rect = this._els.stage.getBoundingClientRect();
    const k = Math.exp(-ev.deltaY * (ev.deltaMode === 1 ? 0.05 : 0.0015));
    this._zoomBy(k, ev.clientX - rect.left, ev.clientY - rect.top);
  }

  _onDown(ev) {
    if (ev.button !== 0) return;
    this._drag = { x: ev.clientX, y: ev.clientY, zx: this._zoom.x, zy: this._zoom.y, moved: false, id: ev.pointerId };
  }

  _onMove(ev) {
    const d = this._drag;
    if (!d) return;
    const dx = ev.clientX - d.x, dy = ev.clientY - d.y;
    if (!d.moved && Math.abs(dx) + Math.abs(dy) > 4) {
      d.moved = true;
      this._els.stage.classList.add('dragging');
      try { this._els.stage.setPointerCapture(d.id); } catch (e) { /* ignore */ }
    }
    if (d.moved) { this._zoom.x = d.zx + dx; this._zoom.y = d.zy + dy; this._applyZoom(); }
  }

  _onUp() {
    const d = this._drag;
    this._drag = null;
    if (d && d.moved) { this._dragged = true; setTimeout(() => { this._dragged = false; }, 0); }
    this._els.stage.classList.remove('dragging');
  }

  // ----- downloads
  _download(text, ext, type) {
    if (typeof document === 'undefined' || typeof Blob === 'undefined') return;
    const name = slug(this._model && this._model.meta && this._model.meta.title) + (ext === 'svg' ? '-' + this._currentView() : '') + '.' + ext;
    const url = URL.createObjectURL(new Blob([text], { type }));
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    a.style.display = 'none';
    this.shadowRoot.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
}

function cssEsc(s) {
  return String(s).replace(/["\\]/g, '\\$&');
}

/** Register <amn-viewer> once. */
export function defineViewer(name = 'amn-viewer') {
  if (typeof customElements === 'undefined' || !customElements) return false;
  if (customElements.get(name)) return false;
  customElements.define(name, AmnViewer);
  return true;
}

defineViewer();
