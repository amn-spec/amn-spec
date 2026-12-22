// The collapsed view: what an agent works with is listed as rows inside its
// box, instead of being drawn around it with a line to each. This works out
// which elements become rows and what each row says; layout.js makes room for
// the rows and svg.js and drawio.js draw them.
//
// Nothing the drawing states may get lost. An element becomes a row only when
// the row can say all of it, so these keep their own shape and lines:
//  - anything in another environment than the agent that uses it
//  - anything the flow (then, delegate) passes through
//  - a store more than one agent uses, because work passes between them there
//  - external systems, MCP servers and artifacts

import { isDeterministic, modelsOf } from '../catalogue.js';
import { FLOW_CONNECTORS, coreKind } from './kinds.js';
import { textWidth, wrapText } from './glyphs.js';

const ROW_KINDS = new Set(['prompt', 'skill', 'store', 'tool', 'hook']);
const KIND_RANK = { prompt: 0, skill: 1, store: 2, tool: 3, hook: 4 };
const TARGET_KINDS = new Set(['read', 'write', 'read-write']);
const DIRECTION = { read: '←', write: '→', 'read-write': '↔' };

const LINE_H = 15, PAD_Y = 7;
const TEXT_X = 46, SIDE_PAD = 12, SUB_GAP = 14;
const MAX_TEXT = 320; // wrap a name longer than this
const MAX_ROW = 400; // put the small text under the name when the row would be wider
export const ROW_MARK = 22; // room for one mark (order or step number, warning, lock) after the name

/** When a diagram has more than this, the collapsed view is usually easier to read. */
export const BIG = { elements: 30, skills: 4, subagents: 4 };

/** Why a model counts as big, in words, or '' when it does not. */
export function bigReason(model) {
  const els = (model && Array.isArray(model.elements) ? model.elements : []).filter(Boolean);
  const cons = (model && Array.isArray(model.connectors) ? model.connectors : []).filter(Boolean);
  const agents = new Set(els.filter((e) => e.kind === 'agent').map((e) => e.id));
  const skills = els.filter((e) => e.kind === 'skill').length;
  const subagents = new Set(cons.filter((c) => c.kind === 'delegate' && agents.has(c.to)).map((c) => c.to)).size;
  if (els.length > BIG.elements) return `${els.length} elements`;
  if (skills > BIG.skills) return `${skills} skills`;
  return subagents > BIG.subagents ? `${subagents} subagents` : '';
}

/**
 * @param {object[]} els elements to draw
 * @param {{c: object, idx: number}[]} cons connectors to draw
 * @param {{sub: (el: object) => string, label: (el: object) => string, steps: Object<number, number[]>, elementSteps: Object<string, number[]>, order: boolean}} o
 * @returns {{rows: Map<string, object[]>, at: Map<string, {agent: string, row: number}[]>, inRow: Set<number>}}
 *   rows: per agent; at: where each element that lost its shape is listed; inRow: connectors a row already states
 */
export function collapse(els, cons, { sub, label, steps, elementSteps, order }) {
  const byId = new Map(els.map((e) => [e.id, e]));
  const kindOf = (id) => coreKind(byId.get(id));
  const links = new Map(els.map((e) => [e.id, []]));
  for (const l of cons) for (const id of new Set([l.c.from, l.c.to])) if (links.has(id)) links.get(id).push(l);
  const other = (l, id) => (l.c.from === id ? l.c.to : l.c.from);
  const isAgent = (id) => byId.has(id) && kindOf(id) === 'agent';
  const sameBox = (a, b) => byId.get(a).in === byId.get(b).in;

  /** The agents an element is listed under, or null when it keeps its own shape. */
  const usersOf = (e) => {
    const k = coreKind(e), ls = links.get(e.id);
    if (!ROW_KINDS.has(k) || e.server != null || e.loop || modelsOf(e).length) return null;
    if (ls.some((l) => FLOW_CONNECTORS.has(l.c.kind))) return null;
    if (k === 'hook') return !ls.length && isAgent(e.attachedTo) ? [e.attachedTo] : null;
    const users = new Set();
    for (const l of ls) {
      const o = other(l, e.id);
      if (k === 'tool') {
        if (l.c.kind === 'invoke' && l.c.to === e.id && isAgent(o)) users.add(o);
        else if (!TARGET_KINDS.has(l.c.kind) || isAgent(o)) return null;
      } else if (isAgent(o) && (k === 'store' ? TARGET_KINDS.has(l.c.kind) : l.c.kind === 'read')) users.add(o);
      else if (k !== 'store' || kindOf(o) !== 'tool') return null;
    }
    return users.size && [...users].every((a) => sameBox(a, e.id)) ? [...users] : null;
  };
  const users = new Map();
  for (const e of els) { const u = usersOf(e); if (u) users.set(e.id, u); }
  // a store counts everyone who reaches it, directly or through a tool
  const reach = (id) => {
    const out = new Set();
    for (const l of links.get(id)) {
      const o = other(l, id);
      if (kindOf(o) !== 'tool') out.add(o);
      else if (users.has(o)) users.get(o).forEach((a) => out.add(a));
      else return null; // a tool with its own shape has a line to it
    }
    return out;
  };
  const stores = els.filter((e) => coreKind(e) === 'store');
  const own = new Set(stores.filter((s) => { const r = reach(s.id); return r && r.size === 1 && isAgent([...r][0]) && sameBox([...r][0], s.id); }).map((s) => s.id));
  for (const s of stores) if (!own.has(s.id)) users.delete(s.id);
  // a store only one agent's tool reaches is named on the tool's row, unless it has more to say than its name, type and scope
  const plain = (e) => !e.untrusted && !e.inferred && !e.lock && !e.credentials && !(elementSteps[e.id] || []).length;
  const named = new Set(stores.filter((s) => own.has(s.id) && !users.has(s.id) && plain(s)).map((s) => s.id));

  const rows = new Map(), at = new Map(), inRow = new Set();
  const parts = els.filter((e) => users.has(e.id)).map((e, i) => ({ e, i }))
    .sort((p, q) => KIND_RANK[coreKind(p.e)] - KIND_RANK[coreKind(q.e)] || p.i - q.i);
  for (const { e } of parts) {
    const k = coreKind(e), list = users.get(e.id);
    for (const agent of list) {
      if (!rows.has(agent)) rows.set(agent, []);
      const mine = links.get(e.id).filter((l) => other(l, e.id) === agent);
      const row = { id: e.id, el: e, kind: k, targets: [], order: [], steps: [...(elementSteps[e.id] || [])],
        untrusted: e.untrusted === true, lock: !!(e.lock || e.credentials), det: isDeterministic(e, k),
        inferred: !!e.inferred || (mine.length > 0 && mine.every((l) => l.c.inferred)) };
      const extra = [];
      for (const l of mine) {
        inRow.add(l.idx);
        if (l.c.label) extra.push(String(l.c.label));
        if (order && l.c.order != null) row.order.push(l.c.order);
        row.steps.push(...(steps[l.idx] || []));
      }
      let text = [label(e), [...new Set(extra)].join(', ')].filter(Boolean).join(': ');
      if (k === 'tool') {
        for (const l of links.get(e.id)) {
          const t = other(l, e.id);
          if (!named.has(t) && !(users.has(t) && kindOf(t) === 'store')) continue;
          inRow.add(l.idx);
          row.targets.push(t);
          row.steps.push(...(steps[l.idx] || []));
          const s = byId.get(t);
          text += ` ${DIRECTION[l.c.kind]} ${label(s)}${users.has(t) ? '' : ` (${sub(s)})`}${l.c.label ? `: ${l.c.label}` : ''}`;
        }
      }
      // a direct write by the agent; a read is what every other listed store means
      const writes = k === 'store' && mine.some((l) => l.c.kind !== 'read') ? 'writes' : '';
      const small = [sub(e), writes, list.length > 1 ? `used by ${list.length}` : ''].filter(Boolean).join(' · ');
      row.steps = [...new Set(row.steps)].sort((a, b) => a - b);
      row.order = [...new Set(row.order)].sort((a, b) => a - b);
      Object.assign(row, { text, small });
      if (!at.has(e.id)) at.set(e.id, []);
      at.get(e.id).push({ agent, row: rows.get(agent).length });
      rows.get(agent).push(row);
    }
  }
  for (const t of named) at.set(t, at.get(t) || []);
  return { rows, at, inRow };
}

/** Give rows their lines of text and their place under a heading `top` high. Returns the space they need. */
export function placeRows(rows, top) {
  let y = top + 4, w = 0;
  for (const r of rows) {
    const marks = (r.order.length + r.steps.length + (r.untrusted ? 1 : 0) + (r.lock ? 1 : 0)) * ROW_MARK;
    r.lines = wrapText(r.text, MAX_TEXT, 12);
    r.textW = Math.max(...r.lines.map((l) => textWidth(l, 12)));
    const lastW = textWidth(r.lines[r.lines.length - 1], 12);
    r.markX = TEXT_X + lastW + (marks ? 9 : 0);
    const subW = r.small ? textWidth(r.small, 11) : 0;
    const wide = TEXT_X + Math.max(r.textW, lastW + marks + (marks ? 9 : 0)) + SUB_GAP + subW + SIDE_PAD;
    r.under = wide > MAX_ROW && r.small ? wrapText(r.small, MAX_TEXT, 11) : [];
    r.beside = r.under.length ? '' : r.small;
    r.y = y;
    r.h = (r.lines.length + r.under.length) * LINE_H + PAD_Y;
    y += r.h;
    w = Math.max(w, r.under.length ? TEXT_X + Math.max(r.textW, lastW + marks + 9, ...r.under.map((l) => textWidth(l, 11))) + SIDE_PAD : wide);
  }
  return { w: Math.ceil(w), bottom: y + 4 };
}

/** Where line `i` of a row's text sits, from the top of the agent's box (text baseline). */
export const rowLineY = (r, i) => r.y + PAD_Y / 2 + LINE_H * i + 11.5;
export const ROW_TEXT_X = TEXT_X;
export const ROW_ICON = { x: 12, w: 26, h: 16 };
export const ROW_SIDE = SIDE_PAD;
