// Automatic layout for AMN models: a compound layered layout (left to right
// for control flow), satellites for context and capabilities, a model band,
// and orthogonal connector routing. Pure and deterministic.

import {
  FAMILY, CONTAINER_KINDS, CONTEXT_KINDS, CAPABILITY_KINDS,
  FLOW_CONNECTORS, coreKind,
} from './kinds.js';
import { modelsOf, gatewayPlaces, gateBy, capText, briefOf, internetText, ORDER_KINDS } from '../catalogue.js';
import { unguardedWrites } from '../lint.js';
import { textWidth, wrapText } from './glyphs.js';
import { astar, occupy, simplify, pathHits } from './route.js';
import { LABEL_GAP, LINE_GAP, MAX_STEPS, tidy } from './tidy.js';
import { crowding } from './crowding.js';
import { collapse, placeRows } from './collapse.js';

// ---------------------------------------------------------------- mode

/**
 * The drawing mode: `run` (numbered steps from `run.steps`) when asked for, or
 * when the document says `mode: "run"`; otherwise the one AMN diagram.
 * @param {object} model @param {string|object} [view] `'run'`, `{ type: 'run' }` or nothing
 */
export function normView(model, view) {
  const asked = typeof view === 'string' ? view : view && typeof view === 'object' ? view.type : undefined;
  const run = asked === 'run' || (asked === undefined && model && model.mode === 'run');
  const opts = view && typeof view === 'object' ? view : {};
  return { ...opts, type: run ? 'run' : 'diagram' };
}

/**
 * Decide what to draw. Every element and connector is drawn; this works out
 * the model band and, in run mode, which steps number which lines. Pure.
 * @returns {{type, view, elements: string[], connectors: number[], band: boolean,
 *   steps: object[], connectorSteps: Object<number, number[]>, elementSteps: Object<string, number[]>}}
 */
export function viewFilter(model, view) {
  const v = normView(model, view);
  const els = (model && Array.isArray(model.elements) ? model.elements : []).filter((e) => e && e.id != null);
  const cons = model && Array.isArray(model.connectors) ? model.connectors : [];
  const byId = new Map(els.map((e) => [e.id, e]));
  const famOf = (id) => FAMILY[coreKind(byId.get(id))];
  const type = v.type;
  const show = new Set(els.map((e) => e.id));

  // a gateway is drawn with the models behind it, not where it is declared
  const places = gatewayPlaces(els);
  const inOf = (e) => (places.has(e.id) ? places.get(e.id).home : e.in);

  // environments with nothing inside are dropped
  const hasContent = new Set();
  for (const e of els) {
    if (CONTAINER_KINDS.has(coreKind(e))) continue;
    let p = inOf(e);
    const seen = new Set();
    while (p && byId.has(p) && !seen.has(p)) { seen.add(p); hasContent.add(p); p = byId.get(p).in; }
  }
  for (const e of els) if (CONTAINER_KINDS.has(coreKind(e)) && !hasContent.has(e.id)) show.delete(e.id);

  const connectors = [];
  cons.forEach((c, i) => {
    if (c && show.has(c.from) && show.has(c.to)) connectors.push(i);
  });

  const topModels = els.some((e) => show.has(e.id) && famOf(e.id) === 'model'
    && !(places.has(e.id) ? inOf(e) != null : containerChain(byId, e.id).some((p) => show.has(p))));
  const band = topModels && v.modelLayer !== false;

  // run steps
  const steps = [];
  const connectorSteps = {};
  const elementSteps = {};
  const runSteps = model && model.run && Array.isArray(model.run.steps) ? model.run.steps : [];
  runSteps.forEach((s, i) => {
    if (!s) return;
    const n = s.n != null ? s.n : i + 1;
    let ci = -1;
    if (s.to != null) {
      ci = cons.findIndex((c) => c && c.from === s.from && c.to === s.to && (!s.kind || c.kind === s.kind));
      if (ci < 0) ci = cons.findIndex((c) => c && c.from === s.from && c.to === s.to);
      if (ci < 0) ci = cons.findIndex((c) => c && c.from === s.to && c.to === s.from);
    }
    const elements = [s.from, s.to].filter((x) => x != null && byId.has(x));
    steps.push({ n, index: i, connector: ci >= 0 ? ci : null, elements, step: s });
    if (type === 'run') {
      if (ci >= 0 && connectors.includes(ci)) (connectorSteps[ci] = connectorSteps[ci] || []).push(n);
      else if (byId.has(s.from) && show.has(s.from)) (elementSteps[s.from] = elementSteps[s.from] || []).push(n);
    }
  });

  return {
    type, view: v, focus: null,
    elements: els.filter((e) => show.has(e.id)).map((e) => e.id),
    connectors, band, steps, connectorSteps, elementSteps,
  };
}

function containerChain(byId, id) {
  const out = [];
  let p = byId.get(id) && byId.get(id).in;
  const seen = new Set([id]);
  while (p && byId.has(p) && !seen.has(p)) {
    seen.add(p);
    if (CONTAINER_KINDS.has(coreKind(byId.get(p)))) out.push(p);
    p = byId.get(p).in;
  }
  return out;
}

// ---------------------------------------------------------------- labels

const START_WORD = { human: 'Person starts', a2a: 'A2A request', mcp: 'MCP call', parent: 'Spawned', schedule: 'Schedule',
  event: 'Event', api: 'API call' };
const END_WORD = { returned: 'Result returned', artifact: 'Artifact delivered', handoff: 'Handoff', escalated: 'Escalated',
  failed: 'Failed', silent: 'Silent', result: 'Result returned' };
// What a tool does, in plain words.
export const SIDE_WORD = { read: 'reads', write: 'writes', irreversible: "can't undo" };
// Who provides a tool, as shown under its name.
export const PROVIDER_WORD = { builtin: 'built-in', mcp: 'MCP', api: 'API', custom: 'own code' };
export const TOOL_TYPE_WORD = { code: 'runs code', computer: 'computer use' };
export const STORE_TYPE_WORD = { memory: 'agent memory', knowledge: 'knowledge base', database: 'database', files: 'files' };
// MCP transports: stdio runs a local process, the rest go over the network.
export function transportWord(t) {
  if (t == null || t === '') return '';
  const s = String(t).toLowerCase();
  if (s === 'stdio') return 'local';
  if (/http|sse|ws/.test(s)) return 'remote';
  return String(t);
}
export const HOOK_EVENT_WORD = {
  'session-start': 'at session start', 'user-prompt': 'on each prompt', 'pre-tool': 'before tool call',
  'post-tool': 'after tool call', 'pre-response': 'before reply', stop: 'when it stops', 'subagent-stop': 'when a subagent stops',
  'pre-compact': 'before compaction', notification: 'on notification',
};
export const HOOK_EFFECT_WORD = { block: 'blocks', modify: 'changes', inject: 'adds context', allow: 'allows', log: 'logs' };
const GATE_WORD = { human: 'person approves', code: 'code check', model: 'model check' };
/** True for elements drawn with the deterministic (code, not a model) corner mark. */
export function isDeterministic(el, kind) {
  return kind === 'hook' || (kind === 'gate' && !!el && el.by === 'code') || (!!el && el.deterministic === true);
}
/** Space one order number takes along a line that carries several. */
export const ORDER_STEP = 20;

/** Words drawn on a delegate arrow that says what context it passes. */
export const CONTEXT_WORD = { full: 'full context', brief: 'brief only' };

/** The limits written on a loop badge, for example "max 30 · $5". `until` stays in the tooltip. */
export function loopLimits(loop) {
  if (!loop || typeof loop !== 'object') return '';
  return [loop.max != null ? `max ${loop.max}` : '', loop.budget != null ? String(loop.budget) : ''].filter(Boolean).join(' · ');
}

/** An environment that belongs to someone else: drawn with a dash-dot border and a lock. */
export function isOutside(el) {
  return !!el && (el.trust === 'third-party' || el.trust === 'untrusted');
}

function str(v) {
  if (v == null) return '';
  if (typeof v === 'object') return '';
  return String(v);
}

export function displayLabel(el) {
  if (el.label != null && el.label !== '') return String(el.label);
  const k = coreKind(el);
  if (k === 'start') return START_WORD[el.trigger] || 'Start';
  if (k === 'end') return END_WORD[el.outcome] || 'End';
  return String(el.id);
}

function subLabel(el, kind, tools) {
  switch (kind) {
    case 'agent': return capText(el);
    case 'mcp-server':
    {
      const tw = transportWord(el.transport);
      if (tools && tools.length) {
        return [tw, tools.map((t) => displayLabel(t) + (SIDE_WORD[t.side] ? ` (${SIDE_WORD[t.side]})` : '')).join(' · ')].filter(Boolean).join(' · ');
      }
      return tw || 'MCP server';
    }
    case 'tool': {
      const prov = PROVIDER_WORD[el.provider] || '';
      return [TOOL_TYPE_WORD[el.type] || '', prov, SIDE_WORD[el.side] || ''].filter(Boolean).join(' · ') || 'tool';
    }
    case 'hook': {
      const parts = [HOOK_EFFECT_WORD[el.effect] || str(el.effect), HOOK_EVENT_WORD[el.event] || str(el.event)].filter(Boolean);
      if (el.matcher != null && el.matcher !== '') parts.push(String(el.matcher));
      return parts.join(' · ') || 'hook';
    }
    case 'skill': return 'skill';
    case 'model-call': return str(el.purpose) || 'model call';
    case 'prompt': return el.version != null ? `prompt v${el.version}` : 'prompt';
    case 'store':
      if (STORE_TYPE_WORD[el.type]) return [STORE_TYPE_WORD[el.type], str(el.scope)].filter(Boolean).join(' · ');
      return el.scope ? `${el.scope} store` : 'store';
    case 'artifact': return str(el.format) || 'artifact';
    case 'human': return str(el.role);
    case 'external-system': return str(el.owner) || 'external system';
    case 'start': return el.channel ? `via ${el.channel}` : str(el.caller) || str(el.source) || '';
    case 'decision': return str(el.condition);
    case 'gate': return [GATE_WORD[gateBy(el)], str(el.approver), el.timeout ? `timeout ${el.timeout}` : ''].filter(Boolean).join(' · ');
    case 'gateway': return 'model gateway';
    case 'model': return [str(el.provider), str(el.hosting) || str(el.modelId)].filter(Boolean).join(' · ');
    default: return '';
  }
}

export function containerSub(el, kind) {
  if (kind === 'environment') {
    const parts = [];
    if (isOutside(el) && (el.label != null || el.id !== el.trust)) parts.push(String(el.trust).replace(/-/g, ' '));
    const internet = internetText(el);
    if (internet) parts.push(internet);
    if (el.isolation) parts.push(String(el.isolation));
    if (el.lifetime) parts.push(String(el.lifetime));
    if (el.persistence) parts.push(String(el.persistence));
    if (el.vendor) parts.push(String(el.vendor));
    if (el.region) parts.push(`region ${el.region}`);
    if (el.os) parts.push(String(el.os));
    const cap = capText(el);
    if (cap) parts.push(cap);
    return parts.join(' · ');
  }
  return '';
}

function prettyWord(s) {
  const t = String(s).replace(/[-_]+/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
}

function modelShort(label) {
  return String(label).replace(/\s+model$/i, '');
}

// ---------------------------------------------------------------- metrics

const INSIDE = {
  act: { h: 56, tx: 44, min: 156 },
  cap: { h: 46, tx: 46, min: 150 },
  doc: { h: 54, tx: 36, min: 128 },
  cyl: { h: 58, tx: 36, min: 128 },
  slab: { h: 40, tx: 46, min: 170 },
  hook: { h: 46, tx: 40, min: 150 },
};

const PLATE = 5; // how far an MCP server's second plate sits up and to the right (drawn in svg.js)

function shapeOf(kind) {
  const fam = FAMILY[kind];
  if (fam === 'actor') return 'act';
  if (fam === 'capability') return 'cap';
  if (kind === 'store') return 'cyl';
  if (fam === 'context') return 'doc';
  if (kind === 'hook') return 'hook';
  if (kind === 'gate') return 'oct';
  if (fam === 'control') return 'dia';
  if (fam === 'event') return 'ev';
  if (fam === 'model') return 'slab';
  return 'act';
}

export const BRIEF = { x: 14, textX: 54, line: 14 }; // the labelled lines of an agent: word, text, line height

/** Put what an agent gets, does and gives under its name, and make the box fit. */
function placeBrief(m, brief) {
  m.nameH = m.h;
  let y = m.h + 6;
  m.brief = brief.map(([word, text]) => {
    const lines = wrapText(text, 230, 11.5);
    const row = { word, lines, y };
    y += lines.length * BRIEF.line + 5;
    m.w = Math.max(m.w, Math.ceil(BRIEF.textX + Math.max(...lines.map((l) => textWidth(l, 11.5))) + 14));
    return row;
  });
  m.h = y + 3;
}

function metrics(el, kind, extra) {
  const shape = shapeOf(kind);
  const label = displayLabel(el);
  const sub = extra.sub;
  const m = { shape, label, fp: { l: 0, t: 0, r: 0, b: 0 } };
  if (INSIDE[shape]) {
    const d = INSIDE[shape];
    const maxText = 210;
    m.lines = wrapText(label, maxText, 13, true).slice(0, 3);
    m.sub = sub ? wrapText(sub, maxText + 20, 11.5).slice(0, 2) : [];
    // an agent that only says what it does gets a plain line under its name; more than that gets labelled lines
    const brief = briefOf(el);
    const plain = brief.length === 1 && brief[0][0] === 'Does';
    if (plain) m.sub = [...wrapText(brief[0][1], maxText + 20, 11.5), ...m.sub];
    const tw = Math.max(...m.lines.map((l) => textWidth(l, 13, true)), ...m.sub.map((l) => textWidth(l, 11.5)), 0);
    m.w = Math.max(d.min, Math.ceil(d.tx + tw + (shape === 'cap' ? 24 : shape === 'slab' ? 28 : 16)));
    const nl = m.lines.length + m.sub.length;
    m.h = d.h + Math.max(0, nl - 2) * 14;
    m.inside = true;
    m.tx = d.tx;
    if (brief.length && !plain) placeBrief(m, brief);
  } else {
    const size = shape === 'ev' ? 38 : 54;
    m.w = size; m.h = size;
    m.lines = label ? wrapText(label, 130, 13, true) : [];
    const gives = briefOf(el).map(([word, text]) => `${word} ${text}`).join(' ');
    m.sub = [...(sub ? wrapText(sub, 140, 11.5) : []), ...(gives ? wrapText(gives, 140, 11.5) : [])];
    m.inside = false;
    const lw = Math.max(0, ...m.lines.map((l) => textWidth(l, 13, true)), ...m.sub.map((l) => textWidth(l, 11.5)));
    const n = m.lines.length + m.sub.length;
    m.labelH = n ? 15 * n + 4 : 0;
    m.fp.b = m.labelH;
    const ext = Math.max(0, (lw - size) / 2 + 2);
    m.fp.l = ext; m.fp.r = ext;
  }
  if (extra.rows) {
    // the name (and what the agent gets, does and gives) keeps its height; the rows go under it, clear of a loop badge
    m.head = m.h;
    m.rows = extra.rows;
    const list = placeRows(m.rows, m.head);
    m.w = Math.max(m.w, list.w);
    m.h = list.bottom;
  }
  if ((m.rows || m.brief) && extra.loop) m.h += m.rows ? 6 : 8;
  // badges
  if (extra.badge) {
    m.badge = extra.badge;
    m.badgeW = textWidth(extra.badge, 10.5, true) + 14;
    if (m.inside) { m.fp.t = Math.max(m.fp.t, 9); m.fp.r = Math.max(m.fp.r, 6); } else {
      m.fp.t = Math.max(m.fp.t, 6); m.fp.r = Math.max(m.fp.r, m.badgeW - 8);
    }
  }
  if (extra.loop) {
    m.loop = true;
    m.loopText = loopLimits(extra.loop);
    m.loopW = m.loopText ? 28 + textWidth(m.loopText, 10.5, true) : 20;
    if (m.inside) m.fp.b = Math.max(m.fp.b, 10); else m.fp.r = Math.max(m.fp.r, m.loopW - 10);
  }
  if (extra.lock) { m.lock = true; m.fp.l = Math.max(m.fp.l, 8); m.fp.t = Math.max(m.fp.t, 8); }
  if (extra.untrusted) { m.untrusted = true; m.fp.l = Math.max(m.fp.l, 8); m.fp.t = Math.max(m.fp.t, 8); }
  if (extra.det) { m.det = true; m.fp.l = Math.max(m.fp.l, 5); m.fp.t = Math.max(m.fp.t, 5); }
  if (kind === 'mcp-server') { m.stacked = true; m.fp.t = Math.max(m.fp.t, PLATE); m.fp.r = Math.max(m.fp.r, PLATE); }
  return m;
}

// ---------------------------------------------------------------- graph

const rowLine = (e) => e.fromRow != null || e.toRow != null; // an end sits at a row of a collapsed agent
const TRACK = LINE_GAP;
const ROOMS = [1, 1.3, 1.6]; // space between shapes, on each try at a crowded drawing
const PAD = { x: 26, top: 26, bottom: 26 };
const MARGIN = 24;
const GATEWAY_GAP = 36; // between a gateway and the models below it

function buildGraph(model, vf, collapsed) {
  const els = (Array.isArray(model.elements) ? model.elements : []).filter((e) => e && e.id != null);
  const cons = Array.isArray(model.connectors) ? model.connectors : [];
  const byId = new Map(els.map((e) => [e.id, e]));
  const shown = new Set(vf.elements);
  const kind = new Map(els.map((e) => [e.id, coreKind(e)]));
  const isCont = (id) => CONTAINER_KINDS.has(kind.get(id));

  const virtualWindow = null;
  const places = gatewayPlaces(els);

  const parent = new Map();
  for (const id of shown) {
    let p = places.has(id) ? places.get(id).home : byId.get(id).in;
    let found = null;
    const seen = new Set([id]);
    while (p != null && byId.has(p) && !seen.has(p)) {
      seen.add(p);
      if (shown.has(p) && isCont(p)) { found = p; break; }
      p = byId.get(p).in;
    }
    parent.set(id, found);
  }

  // break container cycles (invalid models)
  for (const id of shown) {
    const seen = new Set([id]);
    let p = parent.get(id);
    while (p != null) {
      if (seen.has(p)) { parent.set(id, null); break; }
      seen.add(p);
      p = parent.get(p);
    }
  }

  // MCP tools collapse into their server
  const alias = new Map();
  const serverTools = new Map();
  for (const id of shown) {
    const e = byId.get(id);
    if (kind.get(id) === 'tool' && e.server != null && shown.has(e.server) && kind.get(e.server) === 'mcp-server') {
      alias.set(id, e.server);
      if (!serverTools.has(e.server)) serverTools.set(e.server, []);
      serverTools.get(e.server).push(e);
    }
  }
  const draw = (id) => alias.get(id) || id;
  const errorHost = new Map();

  // model badges: the first model an element names
  const badge = new Map();
  for (const e of els) {
    const ms = modelsOf(e).filter((m) => byId.has(m));
    if (ms.length && FAMILY[kind.get(e.id)] !== 'model') badge.set(e.id, { text: modelShort(displayLabel(byId.get(ms[0]))) });
  }

  // the collapsed view lists what an agent works with inside its box
  const folded = collapsed ? collapse(els.filter((e) => shown.has(e.id) && !alias.has(e.id)),
    vf.connectors.map((idx) => ({ idx, c: { ...cons[idx], from: draw(cons[idx].from), to: draw(cons[idx].to) } })),
    { sub: (e) => subLabel(e, kind.get(e.id)), label: displayLabel, steps: vf.connectorSteps, elementSteps: vf.elementSteps, order: vf.type !== 'run' })
    : { rows: new Map(), at: new Map(), inRow: new Set() };
  /** Where lines to an element go: its own shape, or the row of each agent it is listed under. */
  const spots = (id) => (folded.at.has(id) ? folded.at.get(id).map((p) => ({ id: p.agent, row: p.row })) : [{ id }]);

  const nodes = new Map();
  const containers = new Map();
  const errorsOf = new Map();
  for (const [eid, h] of errorHost) { if (!errorsOf.has(h)) errorsOf.set(h, []); errorsOf.get(h).push(eid); }
  const order = [...(virtualWindow ? [virtualWindow] : []), ...els].filter((e) => shown.has(e.id));
  for (const e of order) {
    const id = e.id;
    if (alias.has(id) || folded.at.has(id)) continue;
    const k = kind.get(id);
    if (isCont(id)) {
      const lab = e.label == null && isOutside(e) && e.id === e.trust ? prettyWord(e.trust) : displayLabel(e);
      containers.set(id, { id, el: e, kind: k, parent: parent.get(id), label: lab, sub: containerSub(e, k) });
      continue;
    }
    const b = e.badge != null ? String(e.badge) : badge.has(id) ? badge.get(id).text : null;
    const m = metrics(e, k, {
      sub: places.get(id)?.runsIn ? `runs in ${displayLabel(places.get(id).runsIn)}` : subLabel(e, k, serverTools.get(id)),
      badge: FAMILY[k] === 'model' || FAMILY[k] === 'event' ? null : b,
      loop: e.loop && typeof e.loop === 'object' ? e.loop : null,
      lock: !!(e.lock || e.credentials),
      // an MCP server carries the mark for the tools drawn inside it
      untrusted: e.untrusted === true || (serverTools.get(id) || []).some((t) => t.untrusted === true),
      det: isDeterministic(e, k),
      rows: folded.rows.get(id),
    });
    nodes.set(id, { id, el: e, kind: k, fam: FAMILY[k], parent: parent.get(id), m, order: nodes.size });
  }

  const edges = [];
  const risky = new Set(unguardedWrites(model).map((u) => u.connector));
  for (const idx of vf.connectors) {
    const c = cons[idx];
    if (folded.inRow.has(idx)) continue;
    for (const [i, [p, q]] of spots(draw(c.from)).flatMap((x) => spots(draw(c.to)).map((y) => [x, y])).entries()) {
    const a = p.id, b = q.id;
    if (a === b || !(nodes.has(a) || containers.has(a)) || !(nodes.has(b) || containers.has(b))) continue;
    if (containers.has(a) || containers.has(b)) continue;
    let label = c.label != null ? String(c.label) : '';
    if (!label && alias.has(c.to)) label = displayLabel(byId.get(c.to));
    else if (!label && alias.has(c.from)) label = displayLabel(byId.get(c.from));
    const k = c.kind === 'delegate' && c.returns === false ? 'handoff' : c.kind;
    edges.push({ idx, c, kind: k, from: a, to: b, fromRow: p.row, toRow: q.row, again: i > 0, label, context: c.kind === 'delegate' ? CONTEXT_WORD[c.context] || '' : '', card: c.count, risky: risky.has(idx),
      // a run numbers what happened, so the intended order is left off it
      order: vf.type !== 'run' && ORDER_KINDS.has(c.kind) && c.order != null ? [c.order] : [] });
    }
  }
  // Drawn-only lines that the model implies: a hook to the agent it is attached
  // to, and a tool or MCP server to the system it reaches. They carry no connector index.
  let synth = 0;
  const linked = (a, b, ra, rb) => edges.some((e) => (e.from === a && e.to === b && e.fromRow === ra && e.toRow === rb)
    || (e.from === b && e.to === a && e.fromRow === rb && e.toRow === ra));
  for (const e of els) {
    const id = e.id, ek = kind.get(id);
    if (!nodes.has(id) && !(folded.at.get(id) || []).length) continue;
    let from = null, to = null, k = null;
    if (nodes.has(id) && ek === 'hook' && typeof e.attachedTo === 'string' && shown.has(e.attachedTo)) {
      from = draw(e.attachedTo); to = id; k = 'attach';
    } else if ((ek === 'tool' || ek === 'mcp-server') && typeof e.system === 'string' && shown.has(e.system)) {
      from = id; to = draw(e.system); k = 'invoke';
    }
    if (!k || from === to) continue;
    for (const p of spots(from)) for (const q of spots(to)) {
      if (!nodes.has(p.id) || !nodes.has(q.id) || linked(p.id, q.id, p.row, q.row)) continue;
      synth += 1;
      edges.push({ idx: -synth, c: { kind: k, from, to, synthetic: true }, kind: k, from: p.id, to: q.id, fromRow: p.row, toRow: q.row, label: '', synthetic: true });
    }
  }
  // who uses each model, for placing models under their users
  const modelUsers = new Map();
  const uses = (m, id) => {
    if (!modelUsers.has(m)) modelUsers.set(m, []);
    if (!modelUsers.get(m).includes(id)) modelUsers.get(m).push(id);
  };
  // A model reached through a gateway is the one case with lines to the models:
  // from each user to the gateway, and from the gateway to the model.
  const gatewayOf = (m) => {
    const g = byId.has(m) ? byId.get(m).gateway : null;
    return nodes.has(m) && nodes.has(g) && kind.get(g) === 'gateway' ? g : null;
  };
  const viaGateway = (from, to) => {
    if (linked(from, to)) return;
    synth += 1;
    edges.push({ idx: -synth, c: { kind: 'invoke', from, to, synthetic: true }, kind: 'runs-on', from, to, label: '', synthetic: true });
  };
  for (const e of els) {
    if (!nodes.has(e.id)) continue;
    for (const m of modelsOf(e)) {
      uses(m, e.id);
      const g = gatewayOf(m);
      if (g) { uses(g, e.id); viaGateway(e.id, g); }
    }
  }
  for (const m of nodes.keys()) {
    const g = gatewayOf(m);
    if (g) viaGateway(g, m);
  }
  // several calls along the same line (one agent, two tools of one MCP server) share one label and one set of numbers
  const sameLine = new Map();
  for (const e of edges) {
    if (e.synthetic) continue;
    const key = `${e.from}|${e.to}|${e.kind}|${e.fromRow}|${e.toRow}`;
    const first = sameLine.get(key);
    if (!first) { sameLine.set(key, e); continue; }
    if (e.label && !first.label.split(' · ').includes(e.label)) first.label = first.label ? `${first.label} · ${e.label}` : e.label;
    e.label = '';
    first.order = [...new Set([...first.order, ...(e.order || [])])].sort((p, q) => p - q);
    e.order = [];
  }
  // a fan-out count is drawn once, at the fork: on the first delegate from that source
  const seenFork = new Set();
  for (const e of edges) {
    if (e.card == null) continue;
    const key = `${e.from}|${e.card}`;
    if (seenFork.has(key)) e.card = undefined; else seenFork.add(key);
  }
  const delegated = new Set(cons.filter((c) => c && c.kind === 'delegate').map((c) => draw(c.to)));
  return { els, byId, kind, nodes, containers, edges, parent, alias, errorHost, errorsOf, virtualWindow, draw, modelUsers, delegated };
}

// ---------------------------------------------------------------- helpers

/** Isotonic placement: keep order, keep gaps, stay as close as possible to the desired starts. */
function pava(desired, sizes, gap) {
  const n = desired.length;
  const off = new Array(n);
  let acc = 0;
  for (let i = 0; i < n; i++) { off[i] = acc; acc += sizes[i] + gap; }
  const blocks = [];
  for (let i = 0; i < n; i++) {
    blocks.push({ sum: desired[i] - off[i], cnt: 1, start: i });
    while (blocks.length > 1) {
      const b = blocks[blocks.length - 1], a = blocks[blocks.length - 2];
      if (a.sum / a.cnt <= b.sum / b.cnt) break;
      a.sum += b.sum; a.cnt += b.cnt; blocks.pop();
    }
  }
  const out = new Array(n);
  for (let bi = 0; bi < blocks.length; bi++) {
    const b = blocks[bi];
    const end = bi + 1 < blocks.length ? blocks[bi + 1].start : n;
    for (let i = b.start; i < end; i++) out[i] = b.sum / b.cnt + off[i];
  }
  return out;
}

const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;

// ---------------------------------------------------------------- layout

/**
 * Lay out a model for one view.
 * @returns {{width, height, view, nodes: Object, containers: Object, edges: object[], band: object|null}}
 */
export function layout(model, opts = {}) {
  const busy = new Set(); // agents whose lines do not fit on a plain box
  let best = null, steps = 0;
  for (const room of ROOMS) {
    const { steps: took, ...L } = layoutOnce(model, opts, room, busy);
    steps += took;
    const c = crowding(L);
    const score = c.score + c.crossings;
    // a roomier drawing has to be clearer, not just bigger
    if (!best || score < best.score) best = { L, score };
    // very big drawings get fewer tries, so that they still draw quickly
    if (!c.score || steps > 2 * MAX_STEPS) break;
    for (const { a, b } of c.lines) for (const id of [a.from, a.to]) if (id === b.from || id === b.to) busy.add(id);
  }
  return best.L;
}

/** Make the boxes of busy agents big enough for each kind of line to have a place of its own. */
function growBusy(nodes, edges, busy) {
  for (const id of busy) {
    const n = nodes.get(id);
    if (!n || n.m.shape !== 'act' || n.m.rows) continue;
    const kinds = new Set();
    let under = 0;
    for (const e of edges) {
      if ((e.from !== id && e.to !== id) || e.kind === 'runs-on') continue;
      const other = e.from === id ? e.to : e.from;
      const own = edges.filter((q) => q.from === other || q.to === other).length <= 2;
      // what only this agent uses sits above or below it, so those lines take width, not height
      if (own && ['context', 'capability'].includes(nodes.get(other).fam)) under++;
      else kinds.add(e.from === id ? `out ${e.kind}` : `in ${e.kind === 'sequence' ? e.from : e.kind}`);
    }
    n.m.h = Math.max(n.m.h, Math.min(150, (LINE_GAP + 4) * (kinds.size + 1)));
    n.m.w = Math.max(n.m.w, Math.min(260, 30 * (kinds.size + Math.min(3, under) + 1)));
  }
}

/** One try: `room` stretches the space between shapes, and the agents in `busy` get bigger boxes. */
function layoutOnce(model, opts, room, busy) {
  const GAP_RANK_Y = 30 * room, SAT_GAP_Y = Math.round(36 * room), SAT_GAP_X = Math.round(30 * room), MIN_CHANNEL = 56 * room;
  const vf = viewFilter(model, opts.view);
  const G = buildGraph(model, vf, opts.collapsed === true);
  const { nodes, containers, edges } = G;
  growBusy(nodes, edges, busy);
  const contextView = vf.type === 'context';

  // children per container (null = root)
  const children = new Map();
  const addChild = (p, id) => { if (!children.has(p)) children.set(p, []); children.get(p).push(id); };
  const bandModels = [];
  const localModels = new Map();
  for (const [id, c] of containers) addChild(c.parent, id);
  for (const [id, n] of nodes) {
    if (G.errorHost.has(id)) continue;
    if (n.fam === 'model') {
      if (n.parent == null && vf.band) { bandModels.push(id); continue; }
      if (n.parent != null) {
        if (!localModels.has(n.parent)) localModels.set(n.parent, []);
        localModels.get(n.parent).push(id);
        continue;
      }
    }
    addChild(n.parent, id);
  }
  const orderKey = new Map();
  { let i = 0; for (const id of containers.keys()) orderKey.set(id, i++); for (const id of nodes.keys()) orderKey.set(id, i++); }
  // keep model order within each container
  for (const list of children.values()) {
    const pos = new Map(G.els.map((e, i) => [e.id, i]));
    list.sort((a, b) => (pos.has(a) ? pos.get(a) : -1) - (pos.has(b) ? pos.get(b) : -1));
  }

  // chain helpers
  const parentOf = (id) => (nodes.has(id) ? nodes.get(id).parent : containers.has(id) ? containers.get(id).parent : null);
  const host = (id) => G.errorHost.get(id) || id;
  /** The item at level L containing node id, or undefined if id is not inside L. */
  const itemAt = (L, id) => {
    let cur = host(id);
    const seen = new Set();
    while (cur != null && !seen.has(cur)) {
      seen.add(cur);
      const p = parentOf(cur);
      if (p === L) return cur;
      cur = p;
    }
    return undefined;
  };
  const insideOf = (id, C) => { let p = parentOf(host(id)); const seen = new Set(); while (p != null && !seen.has(p)) { if (p === C) return true; seen.add(p); p = parentOf(p); } return false; };

  // positions relative to the parent's content origin (for containers: the container footprint's top-left)
  const pos = new Map(); // id -> {x, y} of footprint top-left
  const size = new Map(); // id -> {w, h} footprint
  const shapeOff = new Map(); // node id -> {x, y} of shape top-left inside footprint
  const boxOf = new Map(); // container id -> {tab, bw, bh}
  const satEdges = new Set(); // edge objects routed inside blocks
  const satInfo = new Map(); // edge -> {kind: 'above'|'below', main, sat, slot, of}
  const levelEdges = []; // {edge, L, back, hops: [...]} for structured routing
  const levelOff = new Map(); // L -> offset of the level's content origin inside the container footprint

  for (const [id, n] of nodes) {
    const m = n.m;
    size.set(id, { w: m.w + m.fp.l + m.fp.r, h: m.h + m.fp.t + m.fp.b });
    shapeOff.set(id, { x: m.fp.l, y: m.fp.t });
  }

  // relative anchor (shape centre) of node id inside item X (both at the same level)
  const relAnchor = (id, X) => {
    let x = 0, y = 0;
    let cur = id;
    const so = shapeOff.get(id);
    const n = nodes.get(id);
    x += so.x + n.m.w / 2; y += so.y + (n.m.rows ? n.m.head : n.m.h) / 2;
    const seen = new Set();
    while (cur !== X && cur != null && !seen.has(cur)) {
      seen.add(cur);
      const p = pos.get(cur) || { x: 0, y: 0 };
      x += p.x; y += p.y;
      cur = parentOf(cur);
      if (cur === X) break;
    }
    return { x, y };
  };

  // global flow order over all nodes, used to place items whose predecessors sit outside their container
  const grank = new Map();
  {
    const ids = [...nodes.keys()];
    const outF = new Map(ids.map((i) => [i, []]));
    for (const e of edges) if (FLOW_CONNECTORS.has(e.kind)) { const a = host(e.from), b = host(e.to); if (a !== b && outF.has(a) && outF.has(b)) outF.get(a).push(b); }
    const st = new Map();
    const fwd = [];
    const roots = [...ids.filter((i) => nodes.get(i).kind === 'start'), ...ids];
    for (const r of roots) {
      if (st.get(r)) continue;
      const stack = [[r, 0]]; st.set(r, 1);
      while (stack.length) {
        const top = stack[stack.length - 1];
        const list = outF.get(top[0]);
        if (top[1] >= list.length) { st.set(top[0], 2); stack.pop(); continue; }
        const t = list[top[1]++];
        if (st.get(t) === 1) continue;
        fwd.push([top[0], t]);
        if (!st.get(t)) { st.set(t, 1); stack.push([t, 0]); }
      }
    }
    for (const i of ids) grank.set(i, 0);
    for (let it = 0; it <= ids.length; it++) {
      let ch = false;
      for (const [a, b] of fwd) if (grank.get(b) < grank.get(a) + 1) { grank.set(b, grank.get(a) + 1); ch = true; }
      if (!ch) break;
    }
  }
  const gOf = (item) => {
    let best = Infinity;
    for (const [id] of nodes) if (grank.has(id) && (id === item || insideOf(id, item))) best = Math.min(best, grank.get(id));
    return best;
  };

  function layoutLevel(L) {
    const items = (children.get(L) || []).slice();
    // lay out child containers first
    for (const id of items) if (containers.has(id)) layoutContainer(id);

    // edges touching this level
    const lev = [];
    for (const e of edges) {
      if (e.kind === 'runs-on') continue;
      const a = itemAt(L, e.from), b = itemAt(L, e.to);
      if (a === undefined || b === undefined || a === b) continue;
      lev.push({ e, a, b });
    }
    // satellites
    const sat = new Map(); // item -> {main, side}
    const tail = new Map(); // tool -> the one store, artifact or system only it reaches, stacked under it
    if (!contextView) {
      const flowTouch = new Set();
      for (const e of edges) {
        if (FLOW_CONNECTORS.has(e.kind) || e.kind === 'return') { flowTouch.add(host(e.from)); flowTouch.add(host(e.to)); }
      }
      const external = new Map(); // item -> outside-level links count
      for (const e of edges) {
        if (e.kind === 'runs-on') continue;
        const a = itemAt(L, e.from), b = itemAt(L, e.to);
        if ((a === undefined) !== (b === undefined)) {
          const it = a === undefined ? b : a;
          external.set(it, (external.get(it) || 0) + 1);
        }
      }
      // a tool that reaches exactly one thing nobody else touches carries it along as its tail
      const linksOf = (id) => lev.filter((l) => l.a === id || l.b === id);
      const isTool = (id) => nodes.has(id) && !flowTouch.has(id) && !external.get(id)
        && (nodes.get(id).kind === 'tool' || nodes.get(id).kind === 'mcp-server');
      const reached = new Map(); // tool -> its private targets
      for (const X of items) {
        if (!nodes.has(X) || flowTouch.has(X) || external.get(X)) continue;
        if (!['store', 'artifact', 'external-system'].includes(nodes.get(X).kind)) continue;
        const partners = new Set(linksOf(X).map((l) => (l.a === X ? l.b : l.a)));
        const T = [...partners][0];
        if (partners.size !== 1 || !isTool(T)) continue;
        reached.set(T, [...(reached.get(T) || []), X]);
      }
      for (const [T, xs] of reached) {
        const callers = new Set(linksOf(T).map((l) => (l.a === T ? l.b : l.a)).filter((id) => !xs.includes(id)));
        if (xs.length === 1 && callers.size === 1 && linksOf(T).every((l) => l.a === xs[0] || l.b === xs[0] || (l.e.kind === 'invoke' && l.b === T))) tail.set(T, xs[0]);
      }
      const tails = new Set(tail.values());
      for (const X of items) {
        if (external.get(X) || tails.has(X)) continue;
        const mine = linksOf(X).filter((l) => !tails.has(l.a) && !tails.has(l.b));
        if (!mine.length) continue;
        const partners = new Set(mine.map((l) => (l.a === X ? l.b : l.a)));
        if (partners.size !== 1) continue;
        const S = [...partners][0];
        if (mine.some((l) => FLOW_CONNECTORS.has(l.e.kind) || l.e.kind === 'return')) continue;
        if (nodes.has(X)) {
          if (flowTouch.has(X)) continue;
          const k = nodes.get(X).kind;
          const ctxKinds = new Set(['read', 'write', 'read-write', 'produces']);
          if (CONTEXT_KINDS.has(k) || (k === 'skill' && mine.every((l) => l.e.kind === 'read'))) {
            if (!mine.every((l) => ctxKinds.has(l.e.kind))) continue;
            sat.set(X, { main: S, side: 'above' });
          } else if (k === 'hook') {
            if (!mine.every((l) => l.e.kind === 'attach')) continue;
            sat.set(X, { main: S, side: 'below' });
          } else if (CAPABILITY_KINDS.has(k)) {
            if (!mine.every((l) => l.e.kind === 'invoke' && itemAt(L, l.e.to) === X)) continue;
            sat.set(X, { main: S, side: containers.has(S) ? 'above' : 'below' });
          }
        } else if (containers.has(X)) {
          // a container all of whose links go to one sibling and carry no control flow
          let flow = false;
          for (const e of edges) if ((FLOW_CONNECTORS.has(e.kind) || e.kind === 'return') && (insideOf(e.from, X) || insideOf(e.to, X))) flow = true;
          if (flow) continue;
          sat.set(X, { main: S, side: 'above' });
        }
      }
      for (const [X, s] of [...sat]) if (sat.has(s.main)) sat.delete(X);
      for (const [T, X] of [...tail]) {
        if (sat.has(T) && sat.get(T).side === 'below') sat.set(X, { main: sat.get(T).main, side: 'tail' });
        else { tail.delete(T); sat.delete(T); sat.set(X, { main: T, side: 'above' }); }
      }
    }
    /** Footprint of a satellite with its tail. */
    const stack = (id) => {
      const s = size.get(id);
      if (!tail.has(id)) return s;
      const t = size.get(tail.get(id));
      return { w: Math.max(s.w, t.w), h: s.h + SAT_GAP_Y + t.h };
    };

    // blocks
    const blocks = items.filter((id) => !sat.has(id));
    const blockOf = new Map(items.map((id) => [id, sat.has(id) ? sat.get(id).main : id]));
    const blk = new Map();
    for (const B of blocks) {
      const above = items.filter((id) => sat.has(id) && sat.get(id).main === B && sat.get(id).side === 'above');
      const below = items.filter((id) => sat.has(id) && sat.get(id).main === B && sat.get(id).side === 'below');
      const ms = size.get(B);
      // horizontal: main centre at 0
      const rowPlace = (row) => {
        if (!row.length) return { xs: [], w: 0, h: 0 };
        const ws = row.map((id) => stack(id).w);
        // desired centre: mean x of partner anchors relative to main centre
        const desired = row.map((id, i) => {
          const xs = [];
          for (const l of lev) {
            if (l.a === id || l.b === id) {
              const other = l.a === id ? l.e.to : l.e.from;
              const ow = l.a === id ? l.b : l.a;
              if (ow === B) xs.push(relAnchor(host(other), B).x - ms.w / 2);
            }
          }
          const c = xs.length ? mean(xs) : 0;
          return c - ws[i] / 2;
        });
        // order by desired position for containers on the main, else keep model order
        const idx = row.map((_, i) => i);
        if (containers.has(B)) idx.sort((p, q) => desired[p] - desired[q] || p - q);
        const total = ws.reduce((s, w) => s + w, 0) + SAT_GAP_X * (row.length - 1);
        let xsRow;
        if (containers.has(B)) {
          const placed = pava(idx.map((i) => desired[i]), idx.map((i) => ws[i]), SAT_GAP_X);
          xsRow = new Array(row.length);
          idx.forEach((i, k) => { xsRow[i] = placed[k]; });
        } else {
          xsRow = [];
          let x = -total / 2;
          for (const i of idx) { xsRow[i] = x; x += ws[i] + SAT_GAP_X; }
        }
        return { xs: xsRow, w: total, h: Math.max(...row.map((id) => stack(id).h)) };
      };
      const A = rowPlace(above), Bw = rowPlace(below);
      // a hub with many other lines needs room for some of them to pass between it and its satellites
      const passing = lev.filter((l) => (l.a === B || l.b === B) && !above.includes(l.a) && !above.includes(l.b) && !below.includes(l.a) && !below.includes(l.b)).length;
      const extra = containers.has(B) ? 0 : 12 * Math.max(0, Math.min(3, passing - 4));
      // between two boxes a label, and any order numbers, need clear space of their own
      const across = lev.filter((l) => above.includes(l.a) || above.includes(l.b)).map((l) => l.e)
        .map((e) => (e.label ? labelBox(e.label).h + (e.order && e.order.length ? 62 : 10) : 0));
      const gapA = above.length ? (containers.has(B) ? Math.max(30, ...across) : SAT_GAP_Y + extra) : 0;
      // calls share a trunk under the agent, so a labelled one needs room for its label and arrowhead after the fork;
      // so does a lone one that also carries a run step number
      const labelled = lev.filter((l) => l.e.label && (below.includes(l.a) || below.includes(l.b))
        && (below.length > 1 || (vf.connectorSteps[l.e.idx] || []).length));
      const gapB = below.length ? SAT_GAP_Y + extra + Math.max(0, ...labelled.map((l) => labelBox(l.e.label).h + 18)) : 0;
      const mainY = A.h + gapA;
      const lefts = [-ms.w / 2, ...A.xs, ...Bw.xs];
      const rights = [ms.w / 2, ...A.xs.map((x, i) => x + size.get(above[i]).w), ...Bw.xs.map((x, i) => x + stack(below[i]).w)];
      const minX = Math.min(...lefts), maxX = Math.max(...rights);
      const rel = new Map();
      rel.set(B, { x: -ms.w / 2 - minX, y: mainY });
      above.forEach((id, i) => rel.set(id, { x: A.xs[i] - minX, y: A.h - size.get(id).h }));
      below.forEach((id, i) => {
        const x = Bw.xs[i] - minX, y = mainY + ms.h + gapB, w = stack(id).w;
        rel.set(id, { x: x + (w - size.get(id).w) / 2, y });
        const t = tail.get(id);
        if (t !== undefined) rel.set(t, { x: x + (w - size.get(t).w) / 2, y: y + size.get(id).h + SAT_GAP_Y });
      });
      const h = mainY + ms.h + (below.length ? gapB + Bw.h : 0);
      blk.set(B, { id: B, w: maxX - minX, h, rel, above, below, mainY });
    }
    // satellite edges are routed inside the block
    for (const l of lev) {
      if (blockOf.get(l.a) === blockOf.get(l.b)) {
        const T = [l.a, l.b].find((id) => tail.has(id) && (tail.get(id) === l.a || tail.get(id) === l.b));
        if (T !== undefined) {
          satEdges.add(l.e);
          satInfo.set(l.e, { side: 'below', main: T, sat: tail.get(T), slot: 0, of: 1 });
          continue;
        }
        const X = sat.has(l.a) ? l.a : l.b;
        const M = sat.has(l.a) ? l.b : l.a;
        if (nodes.has(X) && nodes.has(M) && nodes.has(l.e.from) && nodes.has(l.e.to) && !G.errorHost.has(l.e.from) && !G.errorHost.has(l.e.to)) {
          const side = sat.get(X).side;
          const b = blk.get(M);
          const list = side === 'above' ? b.above : b.below;
          satEdges.add(l.e);
          satInfo.set(l.e, { side, main: M, sat: X, slot: list.indexOf(X), of: list.length });
        }
      }
    }

    // block-level edges
    const bedges = [];
    for (const l of lev) {
      const A = blockOf.get(l.a), B = blockOf.get(l.b);
      if (A === B) continue;
      const strong = FLOW_CONNECTORS.has(l.e.kind) || (contextView && (l.e.kind === 'read' || l.e.kind === 'read-write'));
      bedges.push({ e: l.e, A, B, strong, ignore: l.e.kind === 'return' });
    }
    // ranking edges: strong ones, plus weak ones for blocks with no strong edges
    const hasStrong = new Set();
    for (const be of bedges) if (be.strong) { hasStrong.add(be.A); hasStrong.add(be.B); }
    const rankEdges = [];
    for (const be of bedges) {
      if (be.ignore) continue;
      if (be.strong || !hasStrong.has(be.A) || !hasStrong.has(be.B)) {
        let [s, t] = [be.A, be.B];
        if (!be.strong && (be.e.kind === 'read')) { /* read: context -> actor, keep direction */ }
        rankEdges.push({ be, s, t });
      }
    }
    // break cycles with a DFS in block order, sources first
    const out = new Map(blocks.map((b) => [b, []]));
    const indeg = new Map(blocks.map((b) => [b, 0]));
    for (const r of rankEdges) { out.get(r.s).push(r); indeg.set(r.t, indeg.get(r.t) + 1); }
    const state = new Map();
    const dfsOrder = [];
    const visit = (b) => {
      const stack = [[b, 0]];
      state.set(b, 1);
      dfsOrder.push(b);
      while (stack.length) {
        const top = stack[stack.length - 1];
        const list = out.get(top[0]);
        if (top[1] >= list.length) { state.set(top[0], 2); stack.pop(); continue; }
        const r = list[top[1]++];
        const st = state.get(r.t);
        if (st === 1) r.back = true;
        else if (!st) { state.set(r.t, 1); dfsOrder.push(r.t); stack.push([r.t, 0]); }
      }
    };
    for (const b of blocks) if (indeg.get(b) === 0 && !state.get(b)) visit(b);
    for (const b of blocks) if (!state.get(b)) visit(b);
    // longest path ranks
    const rank = new Map(blocks.map((b) => [b, 0]));
    const fwd = rankEdges.filter((r) => !r.back && r.s !== r.t);
    for (let it = 0; it < blocks.length + 1; it++) {
      let changed = false;
      for (const r of fwd) {
        if (rank.get(r.t) < rank.get(r.s) + 1) { rank.set(r.t, rank.get(r.s) + 1); changed = true; }
      }
      if (!changed) break;
    }
    // pull sources towards their successors
    const preds = new Map(blocks.map((b) => [b, 0]));
    for (const r of fwd) preds.set(r.t, preds.get(r.t) + 1);
    for (const b of blocks) {
      if (preds.get(b)) continue;
      const succ = fwd.filter((r) => r.s === b).map((r) => rank.get(r.t));
      if (succ.length) rank.set(b, Math.max(rank.get(b), Math.min(...succ) - 1));
    }
    // items entered only from outside this container go after the items that come before them overall
    if (L != null) {
      const extIn = new Set();
      for (const e of edges) {
        if (!FLOW_CONNECTORS.has(e.kind)) continue;
        const a = itemAt(L, e.from), b = itemAt(L, e.to);
        if (a === undefined && b !== undefined) extIn.add(blockOf.get(b));
      }
      const gm = new Map(blocks.map((b) => [b, gOf(b)]));
      let moved = false;
      for (const b of blocks) {
        if (preds.get(b) || !extIn.has(b) || !isFinite(gm.get(b))) continue;
        let r = rank.get(b);
        for (const o of blocks) if (o !== b && gm.get(o) < gm.get(b) && hasStrong.has(o)) r = Math.max(r, rank.get(o) + 1);
        if (r !== rank.get(b)) { rank.set(b, r); moved = true; }
      }
      if (moved) {
        for (let it = 0; it < blocks.length + 1; it++) {
          let changed = false;
          for (const r of fwd) if (rank.get(r.t) < rank.get(r.s) + 1) { rank.set(r.t, rank.get(r.s) + 1); changed = true; }
          if (!changed) break;
        }
      }
    }
    // normalise
    const minR = Math.min(0, ...rank.values());
    for (const b of blocks) rank.set(b, rank.get(b) - minR);
    const nR = blocks.length ? Math.max(...rank.values()) + 1 : 0;

    // vertices per rank: blocks and dummies
    const verts = new Map(); // vid -> {id, rank, block?, w, h, anchor}
    for (const b of blocks) verts.set(b, { id: b, rank: rank.get(b), w: blk.get(b).w, h: blk.get(b).h, block: true });
    const chains = []; // per bedge: {be, path: [vids], back}
    let dcount = 0;
    const backSet = new Set(rankEdges.filter((r) => r.back).map((r) => r.be));
    for (const be of bedges) {
      const ra = rank.get(be.A), rb = rank.get(be.B);
      const back = backSet.has(be) || ra >= rb;
      if (back) { chains.push({ be, back: true }); continue; }
      const path = [be.A];
      for (let r = ra + 1; r < rb; r++) {
        const vid = `\u0000d${dcount++}`;
        verts.set(vid, { id: vid, rank: r, w: 0, h: 12, dummy: true });
        path.push(vid);
      }
      path.push(be.B);
      chains.push({ be, back: false, path });
    }
    // vertical offsets of endpoints inside blocks
    const endOff = (chain, which) => {
      const nid = which === 'from' ? chain.be.e.from : chain.be.e.to;
      const B = which === 'from' ? chain.be.A : chain.be.B;
      const b = blk.get(B);
      const item = itemAt(L, nid);
      const r = b.rel.get(item);
      const a = relAnchor(host(nid), item);
      return { x: r.x + a.x, y: r.y + a.y };
    };
    // adjacency for ordering
    const links = []; // [u, v, wu(offset at u), wv]
    for (const ch of chains) {
      if (ch.back) continue;
      for (let i = 0; i + 1 < ch.path.length; i++) {
        const u = ch.path[i], v = ch.path[i + 1];
        const ou = i === 0 ? endOff(ch, 'from').y : 6;
        const ov = i + 1 === ch.path.length - 1 ? endOff(ch, 'to').y : 6;
        links.push({ u, v, ou, ov, ch });
      }
    }
    const layers = Array.from({ length: nR }, () => []);
    // initial order: DFS order, dummies after their predecessor
    const dpos = new Map(dfsOrder.map((b, i) => [b, i]));
    for (const [vid, v] of verts) layers[v.rank].push(vid);
    const initKey = (vid) => {
      if (verts.get(vid).block) return dpos.get(vid);
      const l = links.find((k) => k.v === vid);
      return l ? initKey(l.u) + 0.5 : 0;
    };
    for (const layer of layers) layer.sort((a, b) => initKey(a) - initKey(b) || orderKey.get(a) - orderKey.get(b));
    const nb = new Map([...verts.keys()].map((v) => [v, { up: [], down: [] }]));
    for (const l of links) { nb.get(l.v).up.push(l.u); nb.get(l.u).down.push(l.v); }
    const crossings = () => {
      let c = 0;
      const idx = new Map();
      layers.forEach((layer) => layer.forEach((v, i) => idx.set(v, i)));
      for (let r = 0; r + 1 < nR; r++) {
        const ls = links.filter((l) => verts.get(l.u).rank === r);
        for (let i = 0; i < ls.length; i++) for (let j = i + 1; j < ls.length; j++) {
          const a = ls[i], b = ls[j];
          if ((idx.get(a.u) - idx.get(b.u)) * (idx.get(a.v) - idx.get(b.v)) < 0) c++;
        }
      }
      return c;
    };
    let best = layers.map((l) => l.slice()), bestC = crossings();
    for (let it = 0; it < 8 && bestC > 0; it++) {
      const down = it % 2 === 0;
      const range = down ? [...Array(nR).keys()].slice(1) : [...Array(nR).keys()].reverse().slice(1);
      for (const r of range) {
        const ref = layers[down ? r - 1 : r + 1];
        const ri = new Map(ref.map((v, i) => [v, i]));
        const cur = layers[r];
        const bc = new Map(cur.map((v, i) => {
          const ns = (down ? nb.get(v).up : nb.get(v).down).filter((u) => ri.has(u));
          return [v, ns.length ? mean(ns.map((u) => ri.get(u))) : i];
        }));
        const ci = new Map(cur.map((v, i) => [v, i]));
        cur.sort((a, b) => bc.get(a) - bc.get(b) || ci.get(a) - ci.get(b));
      }
      const c = crossings();
      if (c < bestC) { bestC = c; best = layers.map((l) => l.slice()); }
    }
    for (let r = 0; r < nR; r++) layers[r] = best[r];

    // y coordinates
    const Y = new Map();
    for (const layer of layers) {
      let y = 0;
      for (const v of layer) { Y.set(v, y); y += verts.get(v).h + GAP_RANK_Y; }
    }
    const anchorOf = (vid) => (verts.get(vid).block ? blk.get(vid).mainY + (size.get(vid).h / 2) : 6);
    const neigh = new Map([...verts.keys()].map((v) => [v, { up: [], down: [] }]));
    for (const l of links) {
      neigh.get(l.v).up.push({ o: l.u, own: l.ov, other: l.ou });
      neigh.get(l.u).down.push({ o: l.v, own: l.ou, other: l.ov });
    }
    // light pull between a block's satellites' partner (back edges) is ignored
    for (let it = 0; it < 13; it++) {
      const down = it % 2 === 0;
      const range = down ? [...Array(nR).keys()] : [...Array(nR).keys()].reverse();
      for (const r of range) {
        const layer = layers[r];
        if (!layer.length) continue;
        const desired = layer.map((v) => {
          let ns = down ? neigh.get(v).up : neigh.get(v).down;
          if (!ns.length) ns = [...neigh.get(v).up, ...neigh.get(v).down];
          if (!ns.length) return Y.get(v);
          return mean(ns.map((n) => Y.get(n.o) + n.other - n.own));
        });
        const placed = pava(desired, layer.map((v) => verts.get(v).h), GAP_RANK_Y);
        layer.forEach((v, i) => Y.set(v, placed[i]));
      }
    }
    // straighten: snap a vertex onto its single neighbour when the gaps allow
    for (let r = 0; r < nR; r++) {
      const layer = layers[r];
      layer.forEach((v, i) => {
        const ns = neigh.get(v).up.length === 1 ? neigh.get(v).up : neigh.get(v).up.length === 0 && neigh.get(v).down.length === 1 ? neigh.get(v).down : null;
        if (!ns) return;
        const n0 = ns[0];
        const want = Y.get(n0.o) + n0.other - n0.own;
        const lo = i > 0 ? Y.get(layer[i - 1]) + verts.get(layer[i - 1]).h + GAP_RANK_Y : -Infinity;
        const hi = i + 1 < layer.length ? Y.get(layer[i + 1]) - GAP_RANK_Y - verts.get(v).h : Infinity;
        if (Math.abs(want - Y.get(v)) < 40 && want >= lo && want <= hi) Y.set(v, want);
      });
    }
    void anchorOf;
    let minY = Infinity;
    for (const v of verts.keys()) minY = Math.min(minY, Y.get(v));
    if (!isFinite(minY)) minY = 0;
    for (const v of verts.keys()) Y.set(v, Math.round(Y.get(v) - minY));

    // column widths and channels
    const colW = Array.from({ length: nR }, (_, r) => Math.max(0, ...layers[r].map((v) => verts.get(v).w)));
    const hops = Array.from({ length: Math.max(0, nR - 1) }, () => []);
    for (const l of links) {
      const r = verts.get(l.u).rank;
      const y1 = Y.get(l.u) + l.ou, y2 = Y.get(l.v) + l.ov;
      hops[r].push({ l, y1, y2, src: verts.get(l.u).block ? `${l.ch.be.e.from}@${Math.round(y1)}@${l.ch.be.e.kind}` : null,
        tgt: verts.get(l.v).block ? `${l.ch.be.e.to}@${Math.round(y2)}@${l.ch.be.e.kind}` : null, last: !verts.get(l.v).dummy });
    }
    const gaps = [], bases = []; // bases: where the first track of each gap starts
    const trackOf = new Map(); // hop -> track index
    for (let r = 0; r + 1 < nR; r++) {
      const hs = hops[r];
      // groups: by shared source point, then shared target point
      const gid = new Map();
      const groups = [];
      const bySrc = new Map();
      for (const h of hs) {
        if (h.src) {
          if (!bySrc.has(h.src)) { bySrc.set(h.src, groups.length); groups.push([]); }
          gid.set(h, bySrc.get(h.src)); groups[bySrc.get(h.src)].push(h);
        }
      }
      const byTgt = new Map();
      for (const h of hs) {
        if (gid.has(h) && groups[gid.get(h)].length > 1) continue;
        if (gid.has(h)) { const g = gid.get(h); groups[g] = groups[g].filter((x) => x !== h); }
        const key = h.tgt || `\u0000${groups.length}`;
        if (!byTgt.has(key)) { byTgt.set(key, groups.length); groups.push([]); }
        gid.set(h, byTgt.get(key)); groups[byTgt.get(key)].push(h);
      }
      const G2 = groups.filter((g) => g.length).map((g) => {
        const ys = g.flatMap((h) => [h.y1, h.y2]);
        const lo = Math.min(...ys), hi = Math.max(...ys);
        const dirSum = g.reduce((s, h) => s + Math.sign(h.y2 - h.y1), 0);
        const y1 = mean(g.map((h) => h.y1));
        return { g, lo, hi, dir: dirSum > 0 && g.every((h) => h.y2 >= h.y1) ? 1 : dirSum < 0 && g.every((h) => h.y2 <= h.y1) ? -1 : 0, y1 };
      }).filter((g) => g.hi - g.lo > 1);
      G2.sort((a, b) => {
        const ka = a.dir === 1 ? 0 : a.dir === 0 ? 1 : 2, kb = b.dir === 1 ? 0 : b.dir === 0 ? 1 : 2;
        if (ka !== kb) return ka - kb;
        if (a.dir === 1) return b.y1 - a.y1;
        return a.y1 - b.y1;
      });
      const tr = [];
      for (let i = 0; i < G2.length; i++) {
        let t = 0;
        for (let j = 0; j < i; j++) if (G2[j].lo < G2[i].hi + 8 && G2[i].lo < G2[j].hi + 8) t = Math.max(t, tr[j] + 1);
        tr.push(t);
        for (const h of G2[i].g) trackOf.set(h, t);
      }
      const nT = tr.length ? Math.max(...tr) + 1 : 0;
      let need = MIN_CHANNEL;
      // a fan-out count is written on the piece before the first turn
      const base = hs.some((h) => h.src && h.l.ch.be.e.card === '*') ? 32 : 22;
      bases.push(base);
      const trackSpan = nT ? base + (nT - 1) * TRACK : 0;
      for (const h of hs) {
        const lab = h.last && (h.l.ch.be.e.label || h.l.ch.be.e.context) ? labelBox(h.l.ch.be.e.label, h.l.ch.be.e.context) : null;
        const orders = h.last && h.l.ch.be.e.order ? h.l.ch.be.e.order.length : 0;
        const extra = (h.last && h.l.ch.be.e.card != null ? 30 : 0) + (orders ? 30 + ORDER_STEP * orders : 0);
        if (Math.abs(h.y1 - h.y2) > 1) {
          const t = trackOf.get(h) || 0;
          need = Math.max(need, base + t * TRACK + (lab ? lab.w + 30 : 30) + extra);
          // lines to rows cannot leave by the top or bottom, so keep the label clear of every track
          if (lab && hs.some((q) => rowLine(q.l.ch.be.e))) need = Math.max(need, trackSpan + lab.w + 40 + extra);
        } else if (lab) need = Math.max(need, trackSpan + lab.w + 40 + extra);
      }
      need = Math.max(need, trackSpan + 30);
      gaps.push(Math.ceil(need));
    }
    const colX = [];
    let x = 0;
    for (let r = 0; r < nR; r++) { colX.push(x); x += colW[r] + (r < nR - 1 ? gaps[r] : 0); }
    const W = x;
    let H = 0;
    for (const v of verts.keys()) H = Math.max(H, Y.get(v) + verts.get(v).h);
    // place blocks and their items
    for (const b of blocks) {
      const r = rank.get(b);
      const bx = colX[r] + (colW[r] - blk.get(b).w) / 2;
      const by = Y.get(b);
      for (const [id, rel] of blk.get(b).rel) pos.set(id, { x: Math.round(bx + rel.x), y: Math.round(by + rel.y) });
    }
    const backCount = chains.filter((c) => c.back).length;
    if (backCount) H += 14 + backCount * 14;
    // structured routes for forward chains
    for (const ch of chains) {
      if (ch.back) { levelEdges.push({ e: ch.be.e, L, back: true }); continue; }
      const pts = [];
      for (let i = 0; i + 1 < ch.path.length; i++) {
        const l = links.find((k) => k.ch === ch && k.u === ch.path[i]);
        const r = verts.get(l.u).rank;
        const h = hops[r].find((q) => q.l === l);
        const t = trackOf.get(h) || 0;
        pts.push({ r, y1: h.y1, y2: h.y2, tx: colX[r] + colW[r] + bases[r] + t * TRACK, dummyX: verts.get(l.v).dummy ? [colX[r + 1], colX[r + 1] + colW[r + 1]] : null });
      }
      levelEdges.push({ e: ch.be.e, L, back: false, hops: pts });
    }
    // local models row (containers only)
    const lm = L != null ? localModels.get(L) || [] : [];
    if (lm.length) {
      const top = H + (H ? 44 : 0);
      const rows = modelRows(lm, W / 2, 28, (u) => {
        const it = itemAt(L, u);
        return it === undefined ? null : pos.get(it).x + relAnchor(host(u), it).x;
      });
      const shift = Math.min(0, rows.left);
      for (const [id, p] of rows.at) pos.set(id, { x: Math.round(p.x - shift), y: Math.round(top + p.y) });
      const right = rows.right - shift;
      if (shift < 0) { for (const id of items) { const p = pos.get(id); if (p) p.x -= shift; } levelOff.set(L, { x: -shift, y: 0 }); }
      H = top + rows.h;
      return { w: Math.max(W - shift, right), h: H, items, lm, backCount };
    }
    return { w: W, h: H, items, lm, backCount };
  }

  /**
   * Models in one row, with any gateways in a row above them. Gateways sit
   * under their users, and a model behind a gateway sits under the gateway.
   * @param {(id: string) => number|null} centreOf the x centre of an element already placed
   */
  function modelRows(ids, fallback, gap, centreOf) {
    const gateways = ids.filter((id) => nodes.get(id).kind === 'gateway');
    const models = ids.filter((id) => !gateways.includes(id));
    const at = new Map();
    let y = 0, left = Infinity, right = -Infinity;
    for (const row of [gateways, models]) {
      if (!row.length) continue;
      const ws = row.map((id) => size.get(id).w);
      const desired = row.map((id, i) => {
        const g = at.get(nodes.get(id).el.gateway);
        if (g) return g.x + g.w / 2 - ws[i] / 2;
        const xs = (G.modelUsers.get(id) || []).filter((u) => nodes.has(u) && !ids.includes(u)).map(centreOf).filter((x) => x != null);
        return (xs.length ? mean(xs) : fallback) - ws[i] / 2;
      });
      const idx = row.map((_, i) => i).sort((a, b) => desired[a] - desired[b] || a - b);
      const placed = pava(idx.map((i) => desired[i]), idx.map((i) => ws[i]), gap);
      idx.forEach((i, k) => at.set(row[i], { x: placed[k], y, w: ws[i] }));
      left = Math.min(left, ...placed);
      right = Math.max(right, ...idx.map((i, k) => placed[k] + ws[i]));
      y += Math.max(...row.map((id) => size.get(id).h)) + GATEWAY_GAP;
    }
    return { at, left, right, h: y - GATEWAY_GAP };
  }

  function layoutContainer(C) {
    const c = containers.get(C);
    const res = layoutLevel(C);
    const env = c.kind === 'environment';
    const tab = env ? 28 : 22;
    const subW = c.sub ? textWidth(c.sub, 11.5) + 2 * 12 : 0;
    const outside = c.el && (c.el.trust === 'third-party' || c.el.trust === 'untrusted');
    const tabW = textWidth(c.label, 13, true) + 42 + (outside && c.el.env ? 18 : 0);
    const padTop = PAD.top + (c.sub ? 22 : 0);
    const bw = Math.max(res.w + 2 * PAD.x, tabW + 24, subW + 10, 120);
    const bh = Math.max(res.h + padTop + PAD.bottom, 70);
    const ox = Math.round((bw - res.w) / 2);
    for (const id of [...res.items, ...res.lm]) {
      const p = pos.get(id);
      if (p) pos.set(id, { x: Math.round(p.x + ox), y: Math.round(p.y + tab + padTop) });
    }
    const lo = levelOff.get(C) || { x: 0, y: 0 };
    levelOff.set(C, { x: lo.x + ox, y: lo.y + tab + padTop });
    boxOf.set(C, { tab, bw: Math.round(bw), bh: Math.round(bh), tabW, padTop });
    size.set(C, { w: Math.round(bw), h: Math.round(bh + tab) });
  }

  const root = layoutLevel(null);

  // ---------- absolute positions
  const abs = new Map();
  const absOf = (id) => {
    if (abs.has(id)) return abs.get(id);
    const p = pos.get(id) || { x: 0, y: 0 };
    const par = parentOf(id);
    let r;
    if (par == null || bandModels.includes(id)) r = { x: p.x + MARGIN, y: p.y + MARGIN };
    else { const q = absOf(par); r = { x: q.x + p.x, y: q.y + p.y }; }
    abs.set(id, r);
    return r;
  };
  const outNodes = {};
  const outContainers = {};
  let width = root.w + 2 * MARGIN, height = root.h + 2 * MARGIN;

  // band
  let band = null;
  if (bandModels.length) {
    const top = MARGIN + root.h + 46;
    const rows = modelRows(bandModels, MARGIN + root.w / 2, 30, (u) => {
      const h = host(u);
      return absOf(h).x + shapeOff.get(h).x + nodes.get(h).m.w / 2;
    });
    // keep clear of the layer's own label
    const shift = Math.max(0, MARGIN + 100 - rows.left);
    for (const [id, p] of rows.at) pos.set(id, { x: Math.round(p.x + shift - MARGIN), y: Math.round(top + 34 + p.y - MARGIN) });
    const right = rows.right + shift;
    width = Math.max(width, right + MARGIN);
    band = { x: 0, y: top, w: width, h: rows.h + 34 + 26, label: 'Model layer' };
    height = top + band.h;
  }

  for (const [id, n] of nodes) {
    if (G.errorHost.has(id)) continue;
    const a = absOf(id), so = shapeOff.get(id), s = size.get(id);
    outNodes[id] = { id, x: a.x + so.x, y: a.y + so.y, w: n.m.w, h: n.m.h, kind: n.kind, family: n.fam,
      fp: { x: a.x, y: a.y, w: s.w, h: s.h }, m: n.m, el: n.el, parent: n.parent, delegated: G.delegated.has(id) };
  }
  for (const [id, c] of containers) {
    const a = absOf(id), b = boxOf.get(id);
    outContainers[id] = { id, x: a.x, y: a.y + b.tab, w: b.bw, h: b.bh, tab: b.tab, tabW: b.tabW, kind: c.kind,
      label: c.label, sub: c.sub, el: c.el, parent: c.parent, virtual: c.el === G.virtualWindow };
  }

  // ---------- routing
  const nodeRects = Object.values(outNodes).filter((n) => n.kind !== 'error').map((n) => ({ id: n.id, x: n.fp.x, y: n.fp.y, w: n.fp.w, h: n.fp.h }));
  const tabRects = Object.values(outContainers).filter((c) => c.tab).map((c) => ({ id: 'tab:' + c.id, x: c.x, y: c.y - c.tab, w: c.tabW, h: c.tab }));
  const chainOf = (id) => { const out = []; let p = parentOf(host(id)); const seen = new Set(); while (p != null && !seen.has(p)) { seen.add(p); out.push(p); p = parentOf(p); } return out; };
  const crossed = (e) => {
    const a = chainOf(e.from), b = chainOf(e.to);
    return [...a.filter((x) => !b.includes(x)), ...b.filter((x) => !a.includes(x))];
  };
  const occ = { h: new Map(), v: new Map() };
  const routed = new Map();
  const used = new Map(); // node -> side -> [fractions]
  const usedGroup = new Map(); // id|side|group -> fraction
  const useFrac = (id, side, f, group) => {
    if (!used.has(id)) used.set(id, { l: [], r: [], u: [], d: [] });
    used.get(id)[side].push(f);
    if (group) usedGroup.set(id + '|' + side + '|' + group, f);
  };
  const tips = (n) => ['dia', 'ev', 'error'].includes(n.m.shape);
  // On a box with rows, lines of the agent itself join beside its name, and a row's lines beside that row.
  const headFrac = (n) => n.m.head / 2 / n.h;
  const rowFrac = (n, i) => (n.m.rows[i].y + n.m.rows[i].h / 2) / n.h;
  const port = (n, side, frac = n.m.rows && (side === 'l' || side === 'r') ? headFrac(n) : 0.5) => {
    const { x, y, w, h } = n;
    if (tips(n) || ((side === 'l' || side === 'r') && n.m.shape === 'cap')) frac = 0.5;
    if (side === 'l') return { x, y: y + h * frac };
    if (side === 'r') return { x: x + w, y: y + h * frac };
    if (side === 'u') return { x: x + w * frac, y };
    // bottom: below the label for shapes labelled underneath
    if (!n.m.inside && n.m.labelH) return { x: x + w * frac, y: y + h + n.m.labelH, below: true };
    return { x: x + w * frac, y: y + h };
  };
  const pickFrac = (id, side, n, group) => {
    if (tips(n)) return 0.5;
    if (n.m.rows && (side === 'l' || side === 'r')) return headFrac(n);
    if (group && usedGroup.has(id + '|' + side + '|' + group)) return usedGroup.get(id + '|' + side + '|' + group);
    const u = (used.get(id) || { l: [], r: [], u: [], d: [] })[side];
    const cands = side === 'u' || side === 'd' ? [0.5, 0.72, 0.28, 0.6, 0.4, 0.84, 0.16] : [0.5, 0.3, 0.7];
    if (side === 'd' && n.m.loop) {
      // keep clear of the loop badge in the middle of the bottom edge
      const clear = cands.filter((c) => Math.abs(c - 0.5) * n.w > n.m.loopW / 2);
      if (clear.length) cands.splice(0, cands.length, ...clear); else cands.splice(0, 1);
    }
    if (side === 'u' && n.m.inside) {
      const lim = n.m.badge ? (n.w - n.m.badgeW - 4) / n.w : 0.9;
      const lo = n.m.untrusted && (n.m.lock || n.m.det) ? 40 / n.w : n.m.lock || n.m.untrusted ? 16 / n.w : 0.1;
      for (let i = cands.length - 1; i >= 0; i--) if (cands[i] > lim || cands[i] < lo) cands.splice(i, 1);
      if (!cands.length) cands.push(Math.max(lo, Math.min(0.5, lim)));
    }
    let best = cands[0], bd = -1;
    for (const c of cands) {
      const d = u.length ? Math.min(...u.map((f) => Math.abs(f - c))) : 1;
      if (d >= 0.11) return c;
      if (d > bd) { bd = d; best = c; }
    }
    return best;
  };

  const minXAll = 0, minYAll = 0;
  const bounds = { x0: minXAll - 10, y0: minYAll - 10, x1: width + 10, y1: height + 10 };
  const containerRects = Object.values(outContainers);

  const routeAstar = (e, srcSides, tgtSides, group) => {
    if (e.fromRow != null) srcSides = ['r', 'l'];
    if (e.toRow != null) tgtSides = ['r', 'l'];
    const a = outNodes[e.from], b = outNodes[e.to];
    const allowed = new Set(crossed(e));
    const borders = containerRects.map((c) => ({ x: c.x, y: c.y, w: c.w, h: c.h, allowed: allowed.has(c.id) }));
    const obstacles = [...nodeRects, ...tabRects].map((r) => ({ ...r, x: r.x - 6, y: r.y - 6, w: r.w + 12, h: r.h + 12 }));
    let best = null;
    for (const [si, ss] of srcSides.entries()) for (const [ti, ts] of tgtSides.entries()) {
      const fa = e.fromRow != null ? rowFrac(a, e.fromRow) : pickFrac(a.id, ss, a, 'src:' + group), fb = e.toRow != null ? rowFrac(b, e.toRow) : pickFrac(b.id, ts, b, 'tgt:' + e.to + e.kind);
      const p1 = port(a, ss, fa), p2 = port(b, ts, fb);
      const inDir = { l: 'r', r: 'l', u: 'd', d: 'u' }[ts];
      const stub = (n, side, p) => {
        const f = n.fp;
        const ext = side === 'r' ? f.x + f.w - p.x : side === 'l' ? p.x - f.x : side === 'u' ? p.y - f.y : f.y + f.h - p.y;
        return Math.max(0, ext) + 14;
      };
      const r = astar({ start: { x: p1.x, y: p1.y, dir: ss }, end: { x: p2.x, y: p2.y, dir: inDir },
        startStub: stub(a, ss, p1), endStub: stub(b, ts, p2), obstacles, borders, occupied: occ, group, bounds, shareDiscount: 0.5 });
      if (r) r.cost += (si + ti) * 60;
      if (r && (!best || r.cost < best.cost)) best = { ...r, ss, ts, fa, fb };
    }
    if (!best) return null;
    useFrac(a.id, best.ss, best.fa, 'src:' + group); useFrac(b.id, best.ts, best.fb, 'tgt:' + e.to + e.kind);
    return best.points;
  };

  const groupOf = (e) => (e.kind === 'runs-on' ? 'runs:' + e.to : e.from + (e.fromRow != null ? '#' + e.fromRow : '') + '>' + e.kind);
  const finish = (e, points, how) => {
    occupy(occ, points, groupOf(e));
    routed.set(e, { points, how });
  };

  // Calls of one kind that fan out to the same side of a shape share a port and a trunk.
  const trunkPorts = new Map(); // satellite edge -> fraction along the bottom of its main shape
  {
    const byMain = new Map();
    for (const e of edges) {
      const info = satInfo.get(e);
      if (!satEdges.has(e) || rowLine(e) || info.side !== 'below' || info.of < 2) continue;
      const M = outNodes[info.main], S = outNodes[info.sat];
      const dx = S.x + S.w / 2 - (M.x + M.w / 2);
      const key = `${e.kind}|${Math.abs(dx) < 10 ? 0 : Math.sign(dx)}`;
      if (!byMain.has(M.id)) byMain.set(M.id, new Map());
      const groups = byMain.get(M.id);
      if (!groups.has(key)) groups.set(key, { es: [], xs: [] });
      groups.get(key).es.push(e); groups.get(key).xs.push(dx);
    }
    for (const groups of byMain.values()) {
      const list = [...groups.values()].sort((p, q) => mean(p.xs) - mean(q.xs));
      list.forEach((g, i) => { for (const e of g.es) trunkPorts.set(e, list.length === 1 ? (Math.sign(mean(g.xs)) + 2) / 4 : (i + 1) / (list.length + 1)); });
    }
  }

  // 1. satellite edges (straight or one elbow)
  for (const e of edges) {
    if (!satEdges.has(e) || rowLine(e)) continue;
    const info = satInfo.get(e);
    const M = outNodes[info.main], S = outNodes[info.sat];
    const frac = trunkPorts.has(e) ? trunkPorts.get(e) : (info.slot + 1) / (info.of + 1);
    const fm = info.of === 1 && info.side === 'below' && M.m.loop ? Math.max(0.75, Math.min(0.9, 0.5 + (M.m.loopW / 2 + 6) / M.w)) : frac;
    let pm, ps;
    if (info.side === 'above') { pm = port(M, 'u', fm); ps = port(S, 'd', 0.5); } else { pm = port(M, 'd', fm); ps = port(S, 'u', 0.5); }
    if (info.side === 'above' && S.m.shape === 'doc') ps.y -= 2;
    // nearly in line: join the shape where the line runs straight
    if (M.m.inside && Math.abs(pm.x - ps.x) < 10) pm.x = ps.x;
    useFrac(M.id, info.side === 'above' ? 'u' : 'd', (pm.x - M.x) / M.w);
    const midY = Math.round((pm.y + ps.y) / 2);
    const fromMain = e.from === M.id;
    const p1 = fromMain ? pm : ps, p2 = fromMain ? ps : pm;
    const pts = Math.abs(p1.x - p2.x) < 1 ? [[p2.x, p1.y], [p2.x, p2.y]] : [[p1.x, p1.y], [p1.x, midY], [p2.x, midY], [p2.x, p2.y]];
    finish(e, simplify(pts), 'sat');
  }

  // 2. forward level edges through channels
  const obstacleRects = [...nodeRects, ...tabRects];
  const levelOf = new Map(levelEdges.map((l) => [l.e, l]));
  for (const e of edges) {
    const l = levelOf.get(e);
    if (!l || l.back || routed.has(e) || rowLine(e)) continue;
    if (G.errorHost.has(e.from) || G.errorHost.has(e.to)) continue;
    const a = outNodes[e.from], b = outNodes[e.to];
    // the level's origin in absolute coordinates
    const lo = levelOff.get(l.L) || { x: 0, y: 0 };
    const base = l.L == null ? { x: MARGIN, y: MARGIN } : absOf(l.L);
    const origin = { x: base.x + lo.x, y: base.y + lo.y };
    const p1 = port(a, 'r'), p2 = port(b, 'l');
    const pts = [[p1.x, p1.y]];
    let y = p1.y;
    l.hops.forEach((h, i) => {
      const tx = origin.x + h.tx;
      const ny = i === l.hops.length - 1 ? p2.y : origin.y + h.y2;
      if (Math.abs(ny - y) > 0.5) { pts.push([tx, y], [tx, ny]); y = ny; }
    });
    pts.push([p2.x, y]);
    if (Math.abs(y - p2.y) > 0.5) pts.push([p2.x - 14, y], [p2.x - 14, p2.y], [p2.x, p2.y]);
    let path = simplify(pts);
    const others = obstacleRects.filter((r) => r.id !== a.id && r.id !== b.id);
    const backwards = path.some((p, i) => i > 0 && p[0] < path[i - 1][0] - 0.5);
    if (pathHits(path, others.map((r) => ({ ...r, x: r.x - 2, y: r.y - 2, w: r.w + 4, h: r.h + 4 }))) || backwards || p2.x < p1.x) {
      const alt = routeAstar(e, ['r', 'd', 'u'], ['l', 'u', 'd'], groupOf(e));
      if (alt) path = alt;
    }
    finish(e, path, 'level');
  }

  // 3. everything else except runs-on
  for (const e of edges) {
    if (routed.has(e) || e.kind === 'runs-on') continue;
    const a = outNodes[e.from], b = outNodes[e.to];
    if (!a || !b) continue;
    let ss, ts;
    const l = levelOf.get(e);
    if (a.kind === 'error') { ss = ['d', 'r']; ts = ['l', 'u', 'd']; } else if (l && l.back) {
      ss = ['d', 'r', 'u']; ts = ['d', 'l', 'u'];
    } else if (b.y + b.h < a.y) { ss = ['u', 'r', 'l']; ts = ['d', 'l', 'r']; } else if (b.y > a.y + a.h) {
      ss = ['d', 'r', 'l']; ts = ['u', 'l', 'r'];
    } else if (b.x >= a.x + a.w) { ss = ['r', 'u', 'd']; ts = ['l', 'u', 'd']; } else { ss = ['l', 'u', 'd']; ts = ['r', 'u', 'd']; }
    if (!b.m.inside && b.m.labelH && ts.includes('d')) ts = [...ts.filter((x) => x !== 'd'), 'd'];
    let path = routeAstar(e, ss, ts, groupOf(e));
    if (!path) {
      const p1 = port(a, ss[0]), p2 = port(b, ts[0]);
      path = simplify([[p1.x, p1.y], [p1.x, p2.y], [p2.x, p2.y]]);
    }
    finish(e, path, 'astar');
  }

  // 4. runs-on lines down to the models
  const runs = edges.filter((e) => e.kind === 'runs-on' && !routed.has(e));
  // spread ports on each model's top by source x
  const byModel = new Map();
  for (const e of runs) { if (!byModel.has(e.to)) byModel.set(e.to, []); byModel.get(e.to).push(e); }
  for (const [mid, list] of byModel) {
    const mn = outNodes[mid];
    if (!mn) continue;
    list.sort((p, q) => (outNodes[p.from].x - outNodes[q.from].x) || (p.idx - q.idx));
    list.forEach((e, i) => { e.modelFrac = list.length === 1 ? 0.5 : 0.25 + (0.5 * i) / (list.length - 1); });
    void mn;
  }
  for (const e of runs) {
    const a = outNodes[e.from], b = outNodes[e.to];
    if (!a || !b) continue;
    let path;
    if (b.y > a.y + a.h) {
      used.set(b.id, used.get(b.id) || { l: [], r: [], u: [], d: [] });
      const save = pickFrac;
      void save;
      path = routeRuns(e, a, b);
    } else {
      path = routeAstar(e, ['r', 'l', 'u', 'd'], ['l', 'r', 'u', 'd'], groupOf(e));
    }
    if (!path) {
      const p1 = port(a, 'd'), p2 = port(b, 'u');
      path = simplify([[p1.x, p1.y], [p1.x, p2.y - 20], [p2.x, p2.y - 20], [p2.x, p2.y]]);
    }
    finish(e, path, 'runs');
  }

  function routeRuns(e, a, b) {
    const allowed = new Set(crossed(e));
    const borders = containerRects.map((c) => ({ x: c.x, y: c.y, w: c.w, h: c.h, allowed: true || allowed.has(c.id) }));
    const obstacles = [...nodeRects, ...tabRects].map((r) => ({ ...r, x: r.x - 6, y: r.y - 6, w: r.w + 12, h: r.h + 12 }));
    const tb = port(b, 'u', e.modelFrac);
    let best = null;
    for (const f of [0.3, 0.2, 0.5, 0.7, 0.8]) {
      const p1 = port(a, 'd', a.m.inside ? f : 0.5);
      const stub = Math.max(0, a.fp.y + a.fp.h - p1.y) + 12;
      const r = astar({ start: { x: p1.x, y: p1.y, dir: 'd' }, end: { x: tb.x, y: tb.y, dir: 'd' }, startStub: stub, endStub: 12,
        obstacles, borders, occupied: occ, group: groupOf(e), bounds, extraXs: [p1.x], shareDiscount: 0.7 });
      // keep off the ports the satellite lines use, and do not start outside one and cross it
      const clash = (u) => Math.abs(u - f) < 0.11 || (f < u && u < 0.5) || (f > u && u > 0.5);
      if (r && ((used.get(a.id) || {}).d || []).some(clash)) r.cost += 80;
      if (r && (!best || r.cost < best.cost - 0.5)) best = { ...r, f };
      if (!a.m.inside) break;
    }
    if (!best) return null;
    useFrac(a.id, 'd', best.f);
    return best.points;
  }

  // 5. take up lines that overlap, crowd or cross others and route them again
  let steps;
  {
    const flat = { act: [0, 0], cap: [22, 22], doc: [4, 4], cyl: [8, 8], slab: [20, 20], hook: [14, 4] };
    /** Every port a line may use on a shape, with sides in order of preference. */
    const portsOf = (n, sides, towards, label, arrow, row) => {
      const out = [];
      if (row != null) sides = ['r', 'l'];
      const f = n.fp;
      sides.forEach((side, rank) => {
        const across = side === 'l' || side === 'r';
        const add = (frac) => {
          const p = port(n, side, frac);
          if (side === 'd' && n.m.shape === 'doc') p.y -= 2;
          const ext = side === 'r' ? f.x + f.w - p.x : side === 'l' ? p.x - f.x : side === 'u' ? p.y - f.y : f.y + f.h - p.y;
          // the middle is the natural place to join a shape
          const at = { x: p.x, y: p.y, dir: side, stub: Math.max(0, ext) + (arrow ? 20 : 14), cost: rank * 60 + Math.abs(frac - 0.5) * (across ? 80 : 16) };
          // a labelled line may also ask for a straight run to carry its label
          if (label) out.push({ ...at, own: true, stub: at.stub + (across ? label.w + 16 : label.h + 10) });
          out.push(at);
        };
        if (row != null) { add(rowFrac(n, row)); return; }
        if (n.m.rows && across) { for (const d of [0, -13, 13]) if (!d || side === 'l' || !n.m.badge || d > 0) add((n.m.head / 2 + d) / n.h); return; }
        if (tips(n) || !flat[n.m.shape] || (across && ['cap', 'slab', 'hook'].includes(n.m.shape))) { add(0.5); return; }
        const len = across ? n.h : n.w;
        let lo = across ? 8 : flat[n.m.shape][0] + 12, hi = len - (across ? 8 : flat[n.m.shape][1] + 12);
        if (side === 'u') {
          if (n.m.badge) hi = Math.min(hi, n.w - n.m.badgeW - 2);
          if (n.m.lock || n.m.untrusted || n.m.det) lo = Math.max(lo, n.m.untrusted && (n.m.lock || n.m.det) ? 44 : 20);
        }
        if (across && side === 'r' && n.m.badge) lo = Math.max(lo, 18);
        const loop = side === 'd' && n.m.loop ? n.m.loopW / 2 + 6 : 0;
        const spots = [len / 2, lo, hi];
        for (let d = LINE_GAP; d <= len / 2; d += LINE_GAP) spots.push(len / 2 - d, len / 2 + d);
        // in line with the other end, so the line can run straight
        for (const v of towards) spots.push(across ? v.y - n.y : v.x - n.x);
        const seen = [];
        for (const v of spots) {
          if (v < lo || v > hi || (loop && Math.abs(v - len / 2) < loop) || seen.some((w) => Math.abs(w - v) < 0.5)) continue;
          seen.push(v);
          add(v / len);
        }
      });
      return out;
    };
    const centre = (n) => ({ x: n.x + n.w / 2, y: n.y + n.h / 2 });
    const lines = new Map();
    for (const e of edges) {
      const r = routed.get(e);
      if (!r) continue;
      const key = `${e.from}|${e.to}|${e.kind}|${e.fromRow}|${e.toRow}`;
      if (lines.has(key)) { lines.get(key).all.push(e); continue; }
      const a = outNodes[e.from], b = outNodes[e.to];
      const allowed = new Set(crossed(e));
      let ss, ts;
      if (r.how === 'runs') { ss = ['d']; ts = ['u']; }
      else if (r.how === 'sat') { ss = b.y > a.y ? ['d'] : ['u']; ts = b.y > a.y ? ['u'] : ['d']; }
      else {
        // leave and arrive in the direction of travel; the far sides come last
        const dx = b.x >= a.x + a.w ? 1 : a.x >= b.x + b.w ? -1 : 0, dy = b.y >= a.y + a.h ? 1 : a.y >= b.y + b.h ? -1 : 0;
        const v = dy >= 0 ? ['d', 'u'] : ['u', 'd'];
        if (dx > 0) { ss = ['r', ...v]; ts = ['l', v[1], v[0]]; }
        else if (dx < 0) { ss = [...v, 'l']; ts = [v[1], v[0], 'r']; }
        else { ss = [v[0], 'r', 'l']; ts = [v[1], 'l', 'r']; }
      }
      const others = (n) => edges.filter((o) => routed.has(o) && (o.from === n.id || o.to === n.id)).flatMap((o) => {
        const p = routed.get(o).points; return [o.from === n.id ? p[0] : p[p.length - 1]];
      }).map(([x, y]) => ({ x, y }));
      let label = e.label || e.context ? labelBox(e.label, e.context) : null;
      // order numbers sit on the line too, between the label and the arrowhead
      const marks = (e.order || []).length * ORDER_STEP;
      if (marks) label = label ? { w: label.w + marks + 12, h: label.h } : { w: marks, h: 20 };
      const line = { e, all: [e], points: r.points, label,
        borders: [...containerRects.map((c) => ({ x: c.x, y: c.y, w: c.w, h: c.h, allowed: r.how === 'runs' || allowed.has(c.id) })),
          ...(band ? [{ x: band.x, y: band.y, w: band.w, h: band.h, allowed: true }] : [])],
        starts: () => portsOf(a, ss, [centre(b), ...others(b)], null, false, e.fromRow), ends: () => portsOf(b, ts, [centre(a), ...others(a)], label, true, e.toRow) };
      lines.set(key, line);
    }
    // the caption under a box's tab: a line must not run through its words
    const captions = Object.values(outContainers).filter((c) => c.sub).map((c) => ({ x: c.x + 12, y: c.y + 14, w: textWidth(c.sub, 11.5), h: 12 }));
    const obstacles = [...nodeRects, ...tabRects, ...captions].map((r) => ({ x: r.x - 8, y: r.y - 8, w: r.w + 16, h: r.h + 16 }));
    steps = tidy({ captions, lines: [...lines.values()], obstacles, bounds: { x0: 0, y0: 0, x1: width, y1: height } });
    for (const l of lines.values()) if (l.moved) for (const e of l.all) routed.set(e, { points: l.points, how: routed.get(e).how === 'sat' ? 'sat' : 'tidy' });
  }

  // An MCP server is drawn with a second plate behind it, up and to the right. Stop lines
  // at that plate: it is drawn over them, and would hide the arrowhead.
  for (const e of edges) {
    const r = routed.get(e);
    if (!r) continue;
    const pts = r.points.map((p) => [...p]);
    for (const [id, i, j] of [[e.from, 0, 1], [e.to, pts.length - 1, pts.length - 2]]) {
      const n = outNodes[id];
      if (!n || !n.m.stacked) continue;
      const p = pts[i], q = pts[j];
      if (p[0] === q[0] && Math.abs(p[1] - n.y) < 0.5 && q[1] < p[1] - PLATE) p[1] = n.y - PLATE;
      else if (p[1] === q[1] && Math.abs(p[0] - n.x - n.w) < 0.5 && q[0] > p[0] + PLATE) p[0] = n.x + n.w + 2;
    }
    routed.set(e, { ...r, points: pts });
  }

  // ---------- labels, gates, numbers
  const placedLabels = [];
  // a shape named underneath is narrower than its name, which leaves room beside it
  const labelObstacles = Object.values(outNodes).flatMap((n) => (n.m.inside || !n.m.labelH ? [n.fp]
    : [{ x: n.x, y: n.fp.y, w: n.w, h: n.y + n.h - n.fp.y }, { x: n.fp.x, y: n.y + n.h, w: n.fp.w, h: n.m.labelH }]));
  for (const c of Object.values(outContainers)) {
    labelObstacles.push({ x: c.x, y: c.y - 3, w: c.w, h: 6 }, { x: c.x, y: c.y + c.h - 3, w: c.w, h: 6 },
      { x: c.x - 3, y: c.y, w: 6, h: c.h }, { x: c.x + c.w - 3, y: c.y, w: 6, h: c.h });
    if (c.tab) labelObstacles.push({ x: c.x, y: c.y - c.tab, w: c.tabW, h: c.tab });
    if (c.sub) labelObstacles.push({ x: c.x, y: c.y + 8, w: textWidth(c.sub, 11.5) + 16, h: 20 });
  }
  if (band) labelObstacles.push({ x: 0, y: band.y - 2, w: width, h: 4 });
  const outEdges = [];
  for (const e of edges) {
    const r = routed.get(e);
    const ns = e.again ? [] : vf.connectorSteps[e.idx] || [];
    if (r && ns.length) {
      const sp = pointAlongPath(r.points, 0.32);
      e.stepPos = sp;
      labelObstacles.push({ x: sp[0] - 12, y: sp[1] - 10, w: 24 * ns.length, h: 20 });
    }
  }
  // The intended order sits near the arrowhead: lines from one caller share a trunk near its start.
  for (const e of edges) {
    const r = routed.get(e);
    if (!r || !e.order || !e.order.length) continue;
    const w = ORDER_STEP * e.order.length, h = 20;
    const others = edges.filter((o) => o !== e && routed.has(o) && !(o.from === e.from && o.to === e.to)).map((o) => routed.get(o).points);
    const back = [...r.points].reverse();
    let total = 0;
    for (let i = 0; i + 1 < back.length; i++) total += Math.abs(back[i + 1][0] - back[i][0]) + Math.abs(back[i + 1][1] - back[i][1]);
    let least = Infinity;
    for (let d = Math.min(26, total / 2); d <= Math.max(26, total - 14); d += 6) {
      const c = pointAlongPath(back, d / total);
      const box = { x: c[0] - w / 2, y: c[1] - h / 2, w, h };
      let cost = d / 100;
      // on a bend a number hides which way the line turns
      if (back.slice(1, -1).some((p) => Math.abs(p[0] - c[0]) < 13 && Math.abs(p[1] - c[1]) < 13)) cost += 30;
      for (const q of labelObstacles) {
        const ox = Math.min(box.x + w, q.x + q.w) - Math.max(box.x, q.x), oy = Math.min(box.y + h, q.y + q.h) - Math.max(box.y, q.y);
        if (ox > 0 && oy > 0) cost += ox * oy;
      }
      for (const p of others) if (pathHits(p, [box])) cost += 60;
      if (cost < least) { least = cost; e.orderPos = c; }
    }
    if (e.orderPos) labelObstacles.push({ x: e.orderPos[0] - w / 2 - 2, y: e.orderPos[1] - h / 2 - 1, w: w + 4, h: h + 2 });
  }
  for (const e of edges) {
    const r = routed.get(e);
    if (!r) continue;
    const pts = r.points;
    let labelPos = null, lb = null;
    if (e.label || e.context) {
      lb = labelBox(e.label, e.context);
      const segs = [];
      for (let i = 0; i + 1 < pts.length; i++) {
        const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
        const len = Math.abs(x2 - x1) + Math.abs(y2 - y1);
        const horiz = Math.abs(y1 - y2) < 0.5;
        const fits = horiz ? len >= lb.w + 20 : len >= lb.h + 16;
        // prefer the last horizontal segment for structured edges, else the longest
        let score = len + (fits ? 1000 : 0) + (horiz ? 200 : 0) + (r.how === 'level' && i === pts.length - 2 ? 600 : 0);
        segs.push({ i, x: (x1 + x2) / 2, y: (y1 + y2) / 2, score, horiz, x1, x2, y1, y2 });
      }
      segs.sort((p, q) => q.score - p.score || p.i - q.i);
      // on the best piece of line first: its middle, then nearer the ends, then anywhere along it
      const cands = [];
      for (const s of segs) {
        const L2 = Math.abs(s.x2 - s.x1) + Math.abs(s.y2 - s.y1);
        const along = [0.5, 0.3, 0.7];
        for (let d = 10; d < L2; d += 8) along.push(d / L2);
        for (const t of along) cands.push([s.x1 + (s.x2 - s.x1) * t, s.y1 + (s.y2 - s.y1) * t]);
      }
      const otherLines = edges.filter((o) => routed.has(o) && !(o.from === e.from && o.to === e.to && o.kind === e.kind)).map((o) => routed.get(o).points);
      // how much of the label at c would cover something else; on another line, or on a
      // trunk several lines share, nobody could tell whose label it is
      const overlap = (c) => {
        const x = c[0] - lb.w / 2, y = c[1] - lb.h / 2;
        let sum = 0;
        for (const q of [...labelObstacles, ...placedLabels]) {
          const w = Math.min(x + lb.w, q.x + q.w) - Math.max(x, q.x), h = Math.min(y + lb.h, q.y + q.h) - Math.max(y, q.y);
          if (w > 0 && h > 0) sum += w * h;
        }
        // a bend hidden behind the label makes the line look broken
        for (let i = 1; i + 1 < pts.length; i++) if (Math.abs(pts[i][0] - c[0]) < lb.w / 2 + 6 && Math.abs(pts[i][1] - c[1]) < lb.h / 2 + 6) sum += 150;
        // a covered arrowhead hides which way the line goes
        const tip = pts[pts.length - 1];
        if (Math.abs(tip[0] - c[0]) < lb.w / 2 + 10 && Math.abs(tip[1] - c[1]) < lb.h / 2 + 10) sum += 300;
        // close is not as bad as covered, but the label still looks like someone else's
        const wide = { x: x - LABEL_GAP, y: y - LABEL_GAP, w: lb.w + 2 * LABEL_GAP, h: lb.h + 2 * LABEL_GAP };
        for (const p of otherLines) if (pathHits(p, [wide])) sum += 40;
        for (const q of [...labelObstacles, ...placedLabels]) if (Math.min(wide.x + wide.w, q.x + q.w) > Math.max(wide.x, q.x) && Math.min(wide.y + wide.h, q.y + q.h) > Math.max(wide.y, q.y)) sum += 12;
        for (const p of otherLines) if (pathHits(p, [{ x: x + 2, y: y + 2, w: lb.w - 4, h: lb.h - 4 }])) sum += 600;
        return sum;
      };
      let least = Infinity;
      for (const c of cands) {
        const o = overlap(c);
        if (o < least) { least = o; labelPos = c; }
        if (!o) break;
      }
      if (labelPos) {
        labelPos = [Math.round(labelPos[0]), Math.round(labelPos[1])];
        placedLabels.push({ x: labelPos[0] - lb.w / 2, y: labelPos[1] - lb.h / 2, w: lb.w, h: lb.h });
      }
    }
    // gate marks only where a risky call crosses into another environment unguarded
    const gates = [];
    if (e.risky) {
      for (const cid of crossed(e)) {
        const c = outContainers[cid];
        if (!c || c.kind !== 'environment') continue;
        for (let i = 0; i + 1 < pts.length; i++) {
          const [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
          if (Math.abs(y1 - y2) < 0.5) {
            for (const X of [c.x, c.x + c.w]) if (Math.min(x1, x2) < X && X < Math.max(x1, x2) && c.y < y1 && y1 < c.y + c.h) gates.push({ x: X, y: y1, o: 'v', container: cid });
          } else {
            for (const Y of [c.y, c.y + c.h]) if (Math.min(y1, y2) < Y && Y < Math.max(y1, y2) && c.x < x1 && x1 < c.x + c.w) gates.push({ x: x1, y: Y, o: 'h', container: cid });
          }
        }
      }
    }
    outEdges.push({ connectorIndex: e.idx, kind: e.kind, from: e.from, to: e.to, points: pts, label: e.label || '', context: e.context || '',
      labelPos, labelBox: lb, stepPos: e.stepPos || null, card: e.card, gates, steps: e.again ? [] : vf.connectorSteps[e.idx] || [], ...(rowLine(e) ? { fromRow: e.fromRow, toRow: e.toRow } : {}),
      order: e.order || [], orderPos: e.orderPos || null, connector: e.c });
  }
  outEdges.sort((p, q) => p.connectorIndex - q.connectorIndex);

  return { steps, width: Math.ceil(width), height: Math.ceil(height), view: vf, nodes: outNodes, containers: outContainers, edges: outEdges, band, collapsed: opts.collapsed === true };
}

export function pointAlongPath(pts, t) {
  let total = 0;
  for (let i = 0; i + 1 < pts.length; i++) total += Math.abs(pts[i + 1][0] - pts[i][0]) + Math.abs(pts[i + 1][1] - pts[i][1]);
  let target = total * t;
  for (let i = 0; i + 1 < pts.length; i++) {
    const L = Math.abs(pts[i + 1][0] - pts[i][0]) + Math.abs(pts[i + 1][1] - pts[i][1]);
    if (target <= L && L > 0) {
      const k = target / L;
      return [Math.round(pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k), Math.round(pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k)];
    }
    target -= L;
  }
  const l = pts[pts.length - 1];
  return [l[0], l[1]];
}

export function labelBox(text, context = '') {
  const lines = [...(text ? wrapText(text, 150, 11.5) : []), ...(context ? [context] : [])];
  const w = Math.max(...lines.map((l) => textWidth(l, 11.5))) + 10;
  return { w: Math.ceil(w), h: 15 * lines.length + 4, lines };
}
