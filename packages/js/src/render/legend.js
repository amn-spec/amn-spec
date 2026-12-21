// Automatic legend (key) for a rendered AMN diagram.
//
// AMN is a new notation, so every rendered diagram carries a key that shows
// each symbol, container, connector and marker that the diagram actually
// uses, and nothing else. The key is drawn under the diagram in the same
// visual language, so it works in greyscale and in both themes.

import {
  f, glyph, rrect, hexa, doc, cyl, diamond, octa, slab, circleEvent, esc, textWidth, hookBox, detMark,
  KIND_GLYPH, START_GLYPH, END_GLYPH, ENV_GLYPH, FAMILY_CLASS,
} from './glyphs.js';
import { effectiveKind, familyOf } from '../catalogue.js';

const KIND_NAME = {
  agent: 'Agent', orchestrator: 'Orchestrator', subagent: 'Subagent', human: 'Human', 'external-system': 'External system',
  tool: 'Tool', 'mcp-server': 'MCP server', skill: 'Skill', 'code-execution': 'Code execution', retrieval: 'Retrieval',
  'model-call': 'Model call', 'system-prompt': 'System prompt', 'few-shot': 'Few-shot examples', memory: 'Memory',
  'knowledge-source': 'Knowledge source', artifact: 'Artifact', decision: 'Decision', parallel: 'Parallel split / join',
  guardrail: 'Guardrail', hook: 'Hook: script at a lifecycle point', approval: 'Human approval', evaluator: 'Evaluator', model: 'Model', 'model-router': 'Model router',
};
const TRIGGER_NAME = {
  human: 'a person', a2a: 'another agent (A2A)', mcp: 'an MCP or tool call', parent: 'a parent agent', schedule: 'a schedule',
  event: 'an event or webhook', api: 'an API call', timer: 'a timer',
};
const OUTCOME_NAME = {
  returned: 'result returned', artifact: 'artifact delivered', handoff: 'handed off', escalated: 'escalated to a person',
  failed: 'failed', silent: 'silent',
};
const ENV_NAME = {
  'developer-machine': 'developer machine', sandbox: 'sandbox', 'vendor-hosted': 'vendor-hosted',
  'self-hosted': 'self-hosted', 'client-device': 'client device',
};
const CONNECTOR_NAME = {
  sequence: 'Sequence: then', delegate: 'Delegate: waits for result', handoff: 'Handoff: control leaves',
  return: 'Return: result comes back', invoke: 'Invoke: calls', read: 'Read: loads context', write: 'Write: saves state',
  'read-write': 'Read and write', message: 'Message: asynchronous', produces: 'Produces', 'runs-on': 'Runs on a model',
  attach: 'Hook attached to',
};
const CONNECTOR_ORDER = ['sequence', 'delegate', 'handoff', 'return', 'invoke', 'read', 'write', 'read-write', 'message', 'produces', 'runs-on', 'attach'];
const PROVIDER_NAME = {
  builtin: 'Tool built into the agent harness', mcp: 'Tool served by an MCP server', api: 'Tool that calls an outside API',
  custom: 'Tool written as your own code',
};
const PROVIDER_ORDER = ['builtin', 'mcp', 'api', 'custom'];
const FAMILY_ORDER = ['event', 'actor', 'capability', 'context', 'control', 'model'];

const SAMPLE_W = 50, SAMPLE_H = 26, ITEM_H = 36, COL_GAP = 18, PAD = 16, TITLE_H = 30;

/** The distinct legend items a laid-out diagram needs, in a stable order. */
export function legendItems(L) {
  const items = new Map();
  const add = (key, item) => { if (!items.has(key)) items.set(key, item); };
  let hasDet = false;
  const providers = new Set(), transports = new Set();
  let hasBadge = false, hasLoop = false, hasLock = false, hasInferred = false, hasGates = false, hasCard = false;
  for (const n of Object.values(L.nodes)) {
    const el = n.el;
    const kind = effectiveKind(el);
    const fam = familyOf(el);
    if (el.inferred) hasInferred = true;
    if (n.m && n.m.badge) hasBadge = true;
    if (n.m && n.m.loop) hasLoop = true;
    if (n.m && n.m.lock) hasLock = true;
    if (n.m && n.m.det) hasDet = true;
    if (kind === 'tool' && el.provider) providers.add(el.provider);
    if (kind === 'mcp-server') { providers.add('mcp'); const t = String(el.transport || '').toLowerCase(); if (t) transports.add(t === 'stdio' ? 'local' : 'remote'); }
    if (kind === 'start' || kind === 'intermediate') {
      const t = el.trigger || (kind === 'start' ? '' : 'timer');
      const head = kind === 'start' ? 'Start' : 'Wait';
      add(`${kind}:${t}`, { group: 0, rank: kind === 'start' ? 0 : 1, kind, el: { trigger: t },
        label: t ? `${head}: by ${TRIGGER_NAME[t] || t}` : head });
    } else if (kind === 'end') {
      const o = el.outcome || '';
      add(`end:${o}`, { group: 0, rank: 2, kind, el: { outcome: o }, label: `End: ${OUTCOME_NAME[o] || o || 'end'}` });
    } else if (kind === 'error') {
      add('error', { group: 0, rank: 3, kind, el: {}, label: 'Error: retry or fallback' });
    } else {
      const rank = FAMILY_ORDER.indexOf(fam);
      add(kind, { group: 1 + Math.max(rank, 0), rank: 0, kind, el: {}, family: fam, label: KIND_NAME[kind] || kind });
    }
  }
  for (const c of Object.values(L.containers)) {
    if (c.virtual) continue;
    const kind = c.kind;
    if (kind === 'environment') {
      const env = c.el && c.el.env;
      add(`env:${env}`, { group: 8, rank: 0, kind, el: { env }, label: `Runs in: ${ENV_NAME[env] || env || 'environment'}` });
    } else if (kind === 'trust-boundary') add(kind, { group: 8, rank: 1, kind, el: {}, label: 'Trust boundary' });
    else if (kind === 'group') add(kind, { group: 8, rank: 2, kind, el: {}, label: 'Group' });
    else if (kind === 'context-window') add(kind, { group: 8, rank: 3, kind, el: {}, label: 'Context window' });
  }
  const used = new Set();
  for (const e of L.edges) {
    used.add(e.kind);
    if (e.gates && e.gates.length) hasGates = true;
    if (e.connector && e.connector.cardinality != null) hasCard = true;
    if (e.connector && e.connector.inferred) hasInferred = true;
  }
  for (const k of CONNECTOR_ORDER) if (used.has(k)) add(`conn:${k}`, { group: 9, rank: CONNECTOR_ORDER.indexOf(k), conn: k, label: CONNECTOR_NAME[k] });
  if (hasGates) add('mark:gate', { group: 10, rank: 0, mark: 'gate', label: 'Crosses a boundary' });
  if (hasCard) add('mark:card', { group: 10, rank: 1, mark: 'card', label: 'Fan-out count' });
  if (hasBadge) add('mark:badge', { group: 10, rank: 2, mark: 'badge', label: 'Model it runs on' });
  if (hasLoop) add('mark:loop', { group: 10, rank: 3, mark: 'loop', label: 'Repeats in a loop' });
  if (hasLock) add('mark:lock', { group: 10, rank: 4, mark: 'lock', label: 'Needs credentials' });
  if (hasDet) add('mark:det', { group: 10, rank: 6, mark: 'det', label: 'Deterministic: code, not a model' });
  for (const p of PROVIDER_ORDER) {
    if (providers.has(p)) add(`prov:${p}`, { group: 11, rank: PROVIDER_ORDER.indexOf(p), mark: 'prov', text: p === 'builtin' ? 'built-in' : p === 'custom' ? 'own code' : p.toUpperCase(), label: PROVIDER_NAME[p] });
  }
  if (transports.has('local')) add('prov:local', { group: 11, rank: 5, mark: 'prov', text: 'local', label: 'MCP server on this machine (stdio)' });
  if (transports.has('remote')) add('prov:remote', { group: 11, rank: 6, mark: 'prov', text: 'remote', label: 'MCP server over the network (HTTP)' });
  if (hasInferred) add('mark:inferred', { group: 10, rank: 5, mark: 'inferred', label: 'Inferred, not observed' });
  return [...items.values()].sort((a, b) => a.group - b.group || a.rank - b.rank);
}

function sampleShape(item, x, y) {
  const w = SAMPLE_W, h = SAMPLE_H, cx = x + w / 2, cy = y + h / 2;
  const kind = item.kind;
  if (item.conn) return sampleConnector(item.conn, x, cy);
  if (item.mark === 'prov') return `<text x="${f(cx)}" y="${f(cy + 4)}" text-anchor="middle" class="el s">${esc(item.text)}</text>`;
  if (item.mark) return sampleMark(item.mark, x, y);
  if (kind === 'start' || kind === 'intermediate' || kind === 'end') {
    const g = kind === 'end' ? (END_GLYPH[item.el.outcome] || 'none') : (START_GLYPH[item.el.trigger] || (kind === 'start' ? 'none' : 'clock'));
    return circleEvent(cx, cy, 12, kind === 'start' ? 'start' : kind === 'end' ? 'end' : 'mid', 'f-event') + glyph(g, cx, cy, 11, 1.6);
  }
  if (kind === 'error') return circleEvent(cx, cy, 9, 'mid', 'f-event') + glyph('bolt', cx, cy, 9, 1.5);
  if (kind === 'environment') {
    return `<rect x="${f(x + 4)}" y="${f(y + 3)}" width="${w - 8}" height="${h - 5}" rx="2" class="cbox" stroke="currentColor" stroke-width="1.5"/>` +
      `<path d="M${f(x + 5)} ${f(y + 4)}H${f(x + w - 5)}" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>` +
      glyph(ENV_GLYPH[item.el.env] || 'server', cx, cy + 2, 11, 1.5);
  }
  if (kind === 'trust-boundary') {
    return `<rect x="${f(x + 4)}" y="${f(y + 3)}" width="${w - 8}" height="${h - 5}" rx="3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="7 3 2 3"/>` +
      glyph('lock', cx, cy + 1, 10, 1.4);
  }
  if (kind === 'group') {
    return `<rect x="${f(x + 4)}" y="${f(y + 3)}" width="${w - 8}" height="${h - 5}" rx="3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="5 3"/>`;
  }
  if (kind === 'context-window') {
    return `<path d="M${f(x + 14)} ${f(y + 3)}H${f(x + 5)}V${f(y + h - 2)}H${f(x + 14)}M${f(x + w - 14)} ${f(y + 3)}H${f(x + w - 5)}V${f(y + h - 2)}H${f(x + w - 14)}" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>` +
      glyph('frame', cx, cy, 10, 1.4);
  }
  const fam = item.family;
  const fc = FAMILY_CLASS[fam] || 'f-actor';
  const g = KIND_GLYPH[kind];
  switch (fam) {
    case 'actor': {
      let s;
      if (kind === 'orchestrator') {
        s = rrect(x + 2, y + 2, w - 4, h - 4, fc, 1.3, 7) +
          `<rect x="${f(x + 5)}" y="${f(y + 5)}" width="${w - 10}" height="${h - 10}" rx="4" fill="none" stroke="currentColor" stroke-width="1.2"/>`;
      } else {
        s = rrect(x + 2, y + 2, w - 4, h - 4, fc + (kind === 'external-system' ? ' ext' : ''), 1.5, 7, kind === 'subagent' ? '4 2.5' : null);
      }
      return s + glyph(g || 'spark', cx, cy, 12, 1.5);
    }
    case 'capability':
      return (kind === 'mcp-server' ? hexa(x + 5, y + 1, w - 8, h - 6, fc, 1.1) : '') +
        hexa(x + 2, y + 3, w - 8, h - 6, fc, 1.5) + glyph(g || 'wrench', cx - 2, cy, 11, 1.4);
    case 'context':
      if (kind === 'memory' || kind === 'knowledge-source') return cyl(x + 9, y + 1, w - 18, h - 2, fc, 1.5) + glyph(g || 'clock', cx, cy + 2, 10, 1.4);
      return (kind === 'few-shot' ? doc(x + 10, y + 1, w - 18, h - 5, fc, 1.1) : '') +
        doc(x + 7, y + 3, w - 18, h - 5, fc, 1.5, kind === 'artifact') + glyph(g || 'lines', cx - 2, cy, 10, 1.4);
    case 'control':
      if (kind === 'hook') return hookBox(x + 2, y + 3, w - 4, h - 6, fc, 1.5) + glyph(g || 'hook', x + 14, cy, 11, 1.4) + detMark(x + 3, y + 4, 7);
      if (kind === 'guardrail' || kind === 'approval') return octa(cx - 13, y, 26, 26, fc, 1.5) + glyph(g, cx, cy, 12, 1.5);
      return diamond(cx - 13, y, 26, 26, fc, 1.5) + (kind === 'decision' ? '' : glyph(g, cx, cy, 11, kind === 'parallel' ? 2 : 1.6));
    case 'model':
      return slab(x + 2, y + 4, w - 4, h - 8, 'f-model', 1.5) + (kind === 'model-router' ? glyph(g || 'branch', cx, cy, 10, 1.4) : '');
    default:
      return rrect(x + 2, y + 2, w - 4, h - 4, fc, 1.5, 7);
  }
}

// connector styles mirror svg.js: stroke width, dash, end marker, start marker
const STY = {
  sequence: ['1.7', null, 'fill', null], delegate: ['1.7', null, 'open', 'dot'], handoff: ['1.7', null, 'dopen', null],
  return: ['1.5', '6 4', 'open', null], invoke: ['1.2', null, 'small', null], read: ['1.7', '0.1 4', 'open', null],
  write: ['1.7', '0.1 4', 'open', null], 'read-write': ['1.7', '0.1 4', 'open', 'open'], message: ['1.5', '7 4', 'open', null],
  produces: ['1.7', '0.1 4', 'fill', null], 'runs-on': ['1.4', '12 6', 'bar', null], attach: ['1.4', '2 3', 'sq', null],
};

let markerPrefix = 'amn';

function sampleConnector(kind, x, cy) {
  const [sw, dash, end, start] = STY[kind] || STY.sequence;
  const P = markerPrefix;
  let a = dash ? ` stroke-dasharray="${dash}"` : '';
  if (dash === '0.1 4') a += ' stroke-linecap="round"';
  let s = `<path d="M${f(x + 4)} ${f(cy)}H${f(x + SAMPLE_W - 3)}" fill="none" stroke="currentColor" stroke-width="${sw}"${a} marker-end="url(#${P}-${end})"` +
    (start ? ` marker-start="url(#${P}-${start})"` : '') + '/>';
  if (kind === 'message') {
    const mx = x + SAMPLE_W / 2;
    s += `<g transform="translate(${f(mx)} ${f(cy)})"><rect x="-6" y="-4.5" width="12" height="9" rx="1.5" class="paper" stroke="currentColor" stroke-width="1.2"/>` +
      '<path d="M-6 -3.5L0 1L6 -3.5" fill="none" stroke="currentColor" stroke-width="1.2"/></g>';
  }
  return s;
}

function sampleMark(mark, x, y) {
  const cx = x + SAMPLE_W / 2, cy = y + SAMPLE_H / 2;
  switch (mark) {
    case 'gate':
      return `<path d="M${f(x + 4)} ${f(cy)}H${f(x + SAMPLE_W - 4)}" stroke="currentColor" stroke-width="1.5"/>` +
        `<path d="M${f(cx)} ${f(y + 2)}V${f(y + SAMPLE_H - 2)}" stroke="currentColor" stroke-width="1.4" stroke-dasharray="4 2"/>` +
        `<rect x="${f(cx - 4)}" y="${f(cy - 7)}" width="8" height="14" rx="1.5" class="paper" stroke="currentColor" stroke-width="1.5"/>` +
        `<path d="M${f(cx)} ${f(cy - 7)}V${f(cy + 7)}" stroke="currentColor" stroke-width="1.5"/>`;
    case 'card':
      return `<text x="${f(cx)}" y="${f(cy + 4)}" text-anchor="middle" class="card">×n</text>`;
    case 'badge':
      return `<rect x="${f(cx - 21)}" y="${f(cy - 8)}" width="42" height="16" rx="8" class="badge"/>` +
        `<text x="${f(cx)}" y="${f(cy + 3.5)}" text-anchor="middle" class="bl">Model</text>`;
    case 'loop':
      return `<circle cx="${f(cx)}" cy="${f(cy)}" r="10" class="paper" stroke="currentColor" stroke-width="1.4"/>` + glyph('loop', cx, cy, 12, 1.5);
    case 'lock':
      return `<circle cx="${f(cx)}" cy="${f(cy)}" r="10" class="paper" stroke="currentColor" stroke-width="1.4"/>` + glyph('lock', cx, cy + 0.5, 11, 1.4);
    case 'det':
      return rrect(x + 6, y + 3, SAMPLE_W - 12, SAMPLE_H - 6, 'f-ctl', 1.5, 2) + detMark(x + 7, y + 4, 8);
    case 'prov':
      return '';
    case 'inferred':
      return `<g class="inferred">${rrect(x + 2, y + 2, SAMPLE_W - 4, SAMPLE_H - 4, 'f-actor', 1.5, 7, '4 3')}</g>`;
    default:
      return '';
  }
}

/**
 * Draw the legend for a laid-out diagram.
 * @param {any} L layout
 * @param {number} width available width
 * @param {number} top y where the legend starts
 * @param {string} prefix SVG id prefix (for markers)
 * @returns {{ svg: string, height: number }}
 */
/** The key never grows past this many rows: further entries start a new column to the right. */
export const MAX_KEY_ROWS = 4;

/** Width the key needs on its own, so the canvas can grow sideways to fit it. */
export function legendWidth(L) {
  const items = legendItems(L);
  if (!items.length) return 0;
  const colW = keyColumnWidth(items);
  const cols = Math.ceil(items.length / Math.min(MAX_KEY_ROWS, items.length));
  return 2 * PAD + cols * colW - COL_GAP;
}

function keyColumnWidth(items) {
  return Math.max(...items.map((it) => SAMPLE_W + 10 + textWidth(it.label, 12, false))) + COL_GAP;
}

export function drawLegend(L, width, top, prefix) {
  markerPrefix = prefix;
  const items = legendItems(L);
  if (!items.length) return { svg: '', height: 0, width: 0 };
  const colW = keyColumnWidth(items);
  const rows = Math.min(MAX_KEY_ROWS, items.length);
  width = Math.max(width, 2 * PAD + Math.ceil(items.length / rows) * colW - COL_GAP);
  const height = TITLE_H + rows * ITEM_H + PAD;
  let s = `<g class="amn-legend" aria-label="Key">` +
    `<path d="M${PAD} ${f(top + 0.5)}H${f(width - PAD)}" stroke="currentColor" stroke-width="1" opacity=".25"/>` +
    `<text x="${PAD}" y="${f(top + 21)}" class="el b">Key</text>` +
    `<text x="${PAD + 32}" y="${f(top + 21)}" class="el s">AMN symbols used in this diagram</text>`;
  // Fill column by column so related items stay together.
  items.forEach((it, i) => {
    const col = Math.floor(i / rows), row = i % rows;
    const x = PAD + col * colW, y = top + TITLE_H + row * ITEM_H;
    s += `<g class="amn-legend-item">${sampleShape(it, x, y)}` +
      `<text x="${f(x + SAMPLE_W + 10)}" y="${f(y + SAMPLE_H / 2 + 4)}" class="el">${esc(it.label)}</text></g>`;
  });
  s += '</g>';
  return { svg: s, height, width };
}
