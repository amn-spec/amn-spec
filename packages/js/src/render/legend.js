// Automatic legend (key) for a rendered AMN diagram.
//
// AMN is a new notation, so every rendered diagram carries a key that shows
// each symbol, container, connector and marker that the diagram actually
// uses, and nothing else. The key is drawn under the diagram in the same
// visual language, so it works in greyscale and in both themes.

import {
  f, glyph, rrect, hexa, doc, cyl, diamond, octa, slab, circleEvent, esc, textWidth, hookBox, detMark, warnMark,
  KIND_GLYPH, START_GLYPH, END_GLYPH, ENV_GLYPH, FAMILY_CLASS, orderMark,
} from './glyphs.js';
import { effectiveKind, familyOf, GATE_GLYPHS, TYPE_GLYPHS, gateBy } from '../catalogue.js';

const KIND_NAME = {
  agent: 'Agent', human: 'Human', 'external-system': 'External system',
  tool: 'Tool', 'mcp-server': 'MCP server', 'model-call': 'Model call', prompt: 'Prompt', skill: 'Skill',
  store: 'Store: memory or data', artifact: 'Artifact', decision: 'Decision',
  hook: 'Hook: script at a lifecycle point', gateway: 'Gateway in front of a model', model: 'Model',
};
const TYPE_NAME = {
  store: { memory: "Store: the agent's own memory", knowledge: 'Store: knowledge base it searches' },
  tool: { code: 'Tool: runs code', computer: 'Tool: drives a screen (computer use)' },
};
const GATE_NAME = { human: 'Gate: a person approves', code: 'Gate: a code check', model: 'Gate: a model check' };
const TRIGGER_NAME = {
  human: 'a person', a2a: 'another agent (A2A)', mcp: 'an MCP or tool call', parent: 'a parent agent', schedule: 'a schedule',
  event: 'an event or webhook', api: 'an API call',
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
  sequence: 'Then', delegate: 'Delegate: waits for result', handoff: 'Handoff: control leaves',
  invoke: 'Calls', read: 'Reads', write: 'Writes', 'read-write': 'Reads and writes', attach: 'Hook attached to',
};
const CONNECTOR_ORDER = ['sequence', 'delegate', 'handoff', 'invoke', 'read', 'write', 'read-write', 'attach'];
const FAMILY_ORDER = ['event', 'actor', 'capability', 'context', 'control', 'model'];

export const SAMPLE_W = 50;
export const SAMPLE_H = 26;
export const ITEM_H = 36;
export const COL_GAP = 18;
export const PAD = 16;
export const TITLE_H = 30;

/** The distinct legend items a laid-out diagram needs, in a stable order. */
export function legendItems(L) {
  const items = new Map();
  const add = (key, item) => { if (!items.has(key)) items.set(key, item); };
  let hasDet = false, hasUntrusted = false, hasLimits = false, hasContext = false;
  let hasBadge = false, hasLoop = false, hasLock = false, hasInferred = false, hasGates = false, hasCard = false, hasOrder = false, hasStoreRow = false;
  const addShape = (kind, fam, el) => {
    const group = 1 + Math.max(FAMILY_ORDER.indexOf(fam), 0);
    if ((kind === 'store' || kind === 'tool') && TYPE_GLYPHS[kind][el.type]) add(`${kind}:${el.type}`, { group, rank: 1, kind, el: { type: el.type }, family: fam, label: TYPE_NAME[kind][el.type] });
    else add(kind, { group, rank: 0, kind, el: {}, family: fam, label: KIND_NAME[kind] || kind });
  };
  for (const n of Object.values(L.nodes)) {
    const el = n.el;
    const kind = effectiveKind(el);
    const fam = familyOf(el);
    if (el.inferred) hasInferred = true;
    if (n.m && n.m.badge) hasBadge = true;
    if (n.m && n.m.loop) hasLoop = true;
    if (n.m && n.m.loopText) hasLimits = true;
    if (n.m && n.m.untrusted) hasUntrusted = true;
    if (n.m && n.m.lock) hasLock = true;
    if (n.m && n.m.det) hasDet = true;
    for (const r of (n.m && n.m.rows) || []) {
      if (r.det) hasDet = true;
      if (r.targets.length) hasStoreRow = true;
      if (r.untrusted) hasUntrusted = true;
      if (r.lock) hasLock = true;
      if (r.inferred) hasInferred = true;
      if (r.order.length) hasOrder = true;
      addShape(r.kind, familyOf(r.el), r.el);
    }
    if (kind === 'start') {
      const t = el.trigger || '';
      add(`start:${t}`, { group: 0, rank: 0, kind, el: { trigger: t }, label: t ? `Start: by ${TRIGGER_NAME[t] || t}` : 'Start' });
    } else if (kind === 'end') {
      const o = el.outcome || '';
      add(`end:${o}`, { group: 0, rank: 2, kind, el: { outcome: o }, label: `End: ${OUTCOME_NAME[o] || o || 'end'}` });
    } else if (kind === 'gate') {
      const by = el.by === 'code' || el.by === 'model' ? el.by : 'human';
      add(`gate:${by}`, { group: 1 + FAMILY_ORDER.indexOf('control'), rank: 1, kind, el: { by }, family: fam, label: GATE_NAME[by] });
    } else if (kind === 'agent' && n.delegated) {
      add('agent:delegated', { group: 1 + FAMILY_ORDER.indexOf('actor'), rank: 1, kind, el: {}, delegated: true, family: fam, label: 'Agent run by a delegate' });
    } else addShape(kind, fam, el);
  }
  for (const c of Object.values(L.containers)) {
    if (c.virtual || c.kind !== 'environment') continue;
    const env = c.el && c.el.env;
    const outside = c.el && (c.el.trust === 'third-party' || c.el.trust === 'untrusted');
    if (c.el && c.el.deterministic === true) add('env:code', { group: 8, rank: 2, kind: 'environment', el: { code: true }, label: 'Code runs the steps inside' });
    if (outside) add('env:outside', { group: 8, rank: 1, kind: 'environment', el: { env: null, outside: true }, label: "Someone else's system" });
    if (env) add(`env:${env}`, { group: 8, rank: 0, kind: 'environment', el: { env }, label: `Runs in: ${ENV_NAME[env] || env}` });
  }
  const used = new Set();
  for (const e of L.edges) {
    used.add(e.kind === 'runs-on' ? 'invoke' : e.kind);
    if (e.gates && e.gates.length) hasGates = true;
    if (e.card != null) hasCard = true;
    if (e.context) hasContext = true;
    if (e.order && e.order.length) hasOrder = true;
    if (e.connector && e.connector.inferred) hasInferred = true;
  }
  for (const k of CONNECTOR_ORDER) if (used.has(k)) add(`conn:${k}`, { group: 9, rank: CONNECTOR_ORDER.indexOf(k), conn: k, label: CONNECTOR_NAME[k] });
  if (hasGates) add('mark:gate', { group: 10, rank: 0, mark: 'gate', label: 'Risky call with no gate' });
  if (hasOrder) add('mark:order', { group: 10, rank: -1, mark: 'order', label: 'Intended order; same number, same time' });
  if (hasStoreRow) add('mark:row-store', { group: 10, rank: 0.7, mark: 'row-store', label: 'In a list: reads from, writes to' });
  if (hasCard) add('mark:card', { group: 10, rank: 1, mark: 'card', label: 'How many run' });
  if (hasContext) add('mark:context', { group: 10, rank: 1.5, mark: 'context', label: 'Context the caller passes on' });
  if (hasUntrusted) add('mark:untrusted', { group: 10, rank: 0.5, mark: 'untrusted', label: 'Untrusted text gets in here' });
  if (hasBadge) add('mark:badge', { group: 10, rank: 2, mark: 'badge', label: 'Model it uses' });
  if (hasLoop) add('mark:loop', { group: 10, rank: 3, mark: hasLimits ? 'limits' : 'loop', label: hasLimits ? 'Repeats, up to a limit' : 'Repeats in a loop' });
  if (hasLock) add('mark:lock', { group: 10, rank: 4, mark: 'lock', label: 'Needs credentials' });
  if (hasDet) add('mark:det', { group: 10, rank: 6, mark: 'det', label: 'Deterministic: code, not a model' });
  if (hasInferred) add('mark:inferred', { group: 10, rank: 5, mark: 'inferred', label: 'Assumed, not confirmed' });
  return [...items.values()].sort((a, b) => a.group - b.group || a.rank - b.rank);
}

function sampleShape(item, x, y) {
  const w = SAMPLE_W, h = SAMPLE_H, cx = x + w / 2, cy = y + h / 2;
  const kind = item.kind;
  if (item.conn) return sampleConnector(item.conn, x, cy);
  if (item.mark) return sampleMark(item.mark, x, y);
  if (kind === 'start' || kind === 'end') {
    const g = kind === 'end' ? (END_GLYPH[item.el.outcome] || 'none') : (START_GLYPH[item.el.trigger] || 'none');
    return circleEvent(cx, cy, 12, kind === 'start' ? 'start' : 'end', 'f-event') + glyph(g, cx, cy, 11, 1.6);
  }
  if (kind === 'environment') {
    if (item.el.outside) {
      return `<rect x="${f(x + 4)}" y="${f(y + 3)}" width="${w - 8}" height="${h - 5}" rx="3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-dasharray="7 3 2 3"/>` +
        glyph('lock', cx, cy + 1, 10, 1.4);
    }
    return `<rect x="${f(x + 4)}" y="${f(y + 3)}" width="${w - 8}" height="${h - 5}" rx="2" class="cbox" stroke="currentColor" stroke-width="1.5"/>` +
      `<path d="M${f(x + 5)} ${f(y + 4)}H${f(x + w - 5)}" stroke="currentColor" stroke-width="4" stroke-linecap="round"/>` +
      (item.el.code ? detMark(x + 5, y + 4, 8) : glyph(ENV_GLYPH[item.el.env] || 'server', cx, cy + 2, 11, 1.5));
  }
  const fam = item.family;
  const fc = FAMILY_CLASS[fam] || 'f-actor';
  const g = (TYPE_GLYPHS[kind] && TYPE_GLYPHS[kind][item.el.type]) || KIND_GLYPH[kind];
  switch (fam) {
    case 'actor':
      return rrect(x + 2, y + 2, w - 4, h - 4, fc + (kind === 'external-system' ? ' ext' : ''), 1.5, 7, item.delegated ? '4 2.5' : null) +
        glyph(g || 'spark', cx, cy, 12, 1.5);
    case 'capability':
      return (kind === 'mcp-server' ? hexa(x + 5, y + 1, w - 8, h - 6, fc, 1.1) : '') +
        hexa(x + 2, y + 3, w - 8, h - 6, fc, 1.5) + glyph(g || 'wrench', cx - 2, cy, 11, 1.4);
    case 'context':
      if (kind === 'store') return cyl(x + 9, y + 1, w - 18, h - 2, fc, 1.5) + glyph(g || 'clock', cx, cy + 2, 10, 1.4);
      return doc(x + 7, y + 3, w - 18, h - 5, fc, 1.5, kind === 'artifact') + glyph(g || 'lines', cx - 2, cy, 10, 1.4);
    case 'control':
      if (kind === 'hook') return hookBox(x + 2, y + 3, w - 4, h - 6, fc, 1.5) + glyph(g || 'hook', x + 14, cy, 11, 1.4) + detMark(x + 3, y + 4, 7);
      if (kind === 'gate') {
        const s = octa(cx - 13, y, 26, 26, fc, 1.5) + glyph(GATE_GLYPHS[gateBy(item.el)], cx, cy, 12, 1.5);
        return item.el.by === 'code' ? s + detMark(cx - 12, y + 1, 7) : s;
      }
      return diamond(cx - 13, y, 26, 26, fc, 1.5);
    case 'model':
      return slab(x + 2, y + 4, w - 4, h - 8, 'f-model', 1.5) + (kind === 'gateway' ? glyph(g, cx, cy, 11, 1.4) : '');
    default:
      return rrect(x + 2, y + 2, w - 4, h - 4, fc, 1.5, 7);
  }
}

// connector styles mirror svg.js: stroke width, dash, end marker, start marker
const STY = {
  sequence: ['1.7', null, 'fill', null], delegate: ['1.7', null, 'open', 'dot'], handoff: ['1.7', null, 'dopen', null],
  invoke: ['1.2', null, 'vee', null], read: ['1.7', '0.1 4', 'open', null],
  write: ['1.7', '0.1 4', 'open', null], 'read-write': ['1.7', '0.1 4', 'open', 'open'], attach: ['1.4', '2 3', 'sq', null],
};

let markerPrefix = 'amn';

function sampleConnector(kind, x, cy) {
  const [sw, dash, end, start] = STY[kind] || STY.sequence;
  const P = markerPrefix;
  let a = dash ? ` stroke-dasharray="${dash}"` : '';
  if (dash === '0.1 4') a += ' stroke-linecap="round"';
  const s = `<path d="M${f(x + 4)} ${f(cy)}H${f(x + SAMPLE_W - 3)}" fill="none" stroke="currentColor" stroke-width="${sw}"${a} marker-end="url(#${P}-${end})"` +
    (start ? ` marker-start="url(#${P}-${start})"` : '') + '/>';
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
    case 'row-store':
      return `<text x="${f(cx)}" y="${f(cy + 5)}" text-anchor="middle" class="el">← →</text>`;
    case 'card':
      return `<text x="${f(cx)}" y="${f(cy + 4)}" text-anchor="middle" class="card">×n</text>`;
    case 'badge':
      return `<rect x="${f(cx - 21)}" y="${f(cy - 8)}" width="42" height="16" rx="8" class="badge"/>` +
        `<text x="${f(cx)}" y="${f(cy + 3.5)}" text-anchor="middle" class="bl">Model</text>`;
    case 'loop':
      return `<circle cx="${f(cx)}" cy="${f(cy)}" r="10" class="paper" stroke="currentColor" stroke-width="1.4"/>` + glyph('loop', cx, cy, 12, 1.5);
    case 'limits':
      return `<rect x="${f(cx - 23)}" y="${f(cy - 10)}" width="46" height="20" rx="10" class="paper" stroke="currentColor" stroke-width="1.4"/>` +
        glyph('loop', cx - 12, cy, 11, 1.5) + `<text x="${f(cx - 3)}" y="${f(cy + 3.8)}" class="lim">max</text>`;
    case 'order':
      return `<path d="M${f(x + 2)} ${f(cy)}H${f(x + SAMPLE_W - 2)}" stroke="currentColor" stroke-width="1.7"/>` + orderMark(cx, cy, 1);
    case 'untrusted':
      return warnMark(cx, cy, 22);
    case 'context':
      return `<path d="M${f(x + 2)} ${f(cy)}H${f(x + SAMPLE_W - 2)}" stroke="currentColor" stroke-width="1.7"/>` +
        `<rect x="${f(cx - 15)}" y="${f(cy - 8)}" width="30" height="16" class="paper"/><text x="${f(cx)}" y="${f(cy + 4)}" text-anchor="middle" class="el i">brief</text>`;
    case 'lock':
      return `<circle cx="${f(cx)}" cy="${f(cy)}" r="10" class="paper" stroke="currentColor" stroke-width="1.4"/>` + glyph('lock', cx, cy + 0.5, 11, 1.4);
    case 'det':
      return rrect(x + 6, y + 3, SAMPLE_W - 12, SAMPLE_H - 6, 'f-ctl', 1.5, 2) + detMark(x + 7, y + 4, 8);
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

export function keyColumnWidth(items) {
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
