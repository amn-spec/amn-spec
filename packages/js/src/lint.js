// @ts-check
/**
 * The AMN linter: well-formedness rules W1–W12 exactly as docs/model.md
 * section 6 defines them, plus a light structural check of the schema's
 * essentials (required fields, enum values), reported as W1.
 *
 * @module lint
 */

import {
  TOOL_PROVIDERS, AMN_VERSION, VIEWS, CORE_KINDS, CONNECTOR_KINDS, ACTOR_KINDS, REASONING_KINDS,
  CAPABILITY_KINDS, CONTEXT_KINDS, CONTAINER_KINDS, FLOW_KINDS, FLOW_CONNECTORS,
  START_TRIGGERS, WAIT_TRIGGERS, END_OUTCOMES, ENV_KINDS, EGRESS, TRUST_LEVELS, MEMORY_SCOPES,
  JOIN_RULES, SIDES, SIDE_RANK, CONNECTOR_MODES, STEP_STATUSES, KIND_TO_ARROW,
  coreKind, isProfileKind,
} from './catalogue.js';

/**
 * @typedef {object} Finding
 * @property {string} rule  `W1` … `W12`
 * @property {'error'|'warning'} severity
 * @property {string} message
 * @property {string} [element]  id of the element the finding is about
 * @property {number} [connector]  0-based index into `connectors`
 * @property {number} [step]  0-based index into `run.steps`
 */

const IDENT = /^[A-Za-z][A-Za-z0-9_-]*$/;
const ELEMENT_ID = /^[A-Za-z][A-Za-z0-9_-]*(\.[A-Za-z][A-Za-z0-9_-]*)?$/;

/** @param {string} rule */
const severityOf = (rule) => (Number(rule.slice(1)) <= 7 ? 'error' : 'warning');

/** @param {unknown} v @returns {v is Record<string, any>} */
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** Short description of a connector for messages: `a ~> pay`. @param {Record<string, any>} c */
export function describeConnector(c) {
  const arrow = /** @type {Record<string,string>} */ (KIND_TO_ARROW)[c.kind];
  if (c.kind === 'return') return `${c.to} <= ${c.from}`;
  return arrow ? `${c.from} ${arrow} ${c.to}` : `${c.from} ${c.kind} ${c.to}`;
}

/**
 * Check a model against W1–W12. Findings are sorted by rule number, then
 * document-level findings, then element order, then connector order, then
 * run-step order.
 *
 * @param {Record<string, any>} model
 * @returns {Finding[]}
 */
export function lint(model) {
  /** @type {{ f: Finding, group: number, index: number, seq: number }[]} */
  const out = [];
  /**
   * @param {string} rule @param {string} message
   * @param {{ element?: number, connector?: number, step?: number }} [where]
   */
  const report = (rule, message, where = {}) => {
    /** @type {Finding} */
    const f = { rule, severity: severityOf(rule), message };
    let group = 0;
    let index = 0;
    if (where.element !== undefined) {
      group = 1;
      index = where.element;
      const el = elements[index];
      f.element = isObject(el) && typeof el.id === 'string' ? el.id : `#${index}`;
    } else if (where.connector !== undefined) {
      group = 2;
      index = where.connector;
      f.connector = index;
    } else if (where.step !== undefined) {
      group = 3;
      index = where.step;
      f.step = index;
    }
    out.push({ f, group, index, seq: out.length });
  };

  if (!isObject(model)) {
    report('W1', 'the document is not a JSON object');
    return out.map((o) => o.f);
  }

  // -- W1: document structure -------------------------------------------------
  if (model.amn !== AMN_VERSION) report('W1', `"amn" must be "${AMN_VERSION}"`);
  if (!Array.isArray(model.elements)) report('W1', '"elements" must be an array');
  if (!Array.isArray(model.connectors)) report('W1', '"connectors" must be an array');
  /** @type {any[]} */
  const elements = Array.isArray(model.elements) ? model.elements : [];
  /** @type {any[]} */
  const connectors = Array.isArray(model.connectors) ? model.connectors : [];
  /** @type {any[]} */
  const steps = isObject(model.run) && Array.isArray(model.run.steps) ? model.run.steps : [];
  const views = Array.isArray(model.views) ? model.views : [];
  if (model.views !== undefined && !Array.isArray(model.views)) report('W1', '"views" must be an array');
  for (const v of views) {
    if (!isObject(v) || !VIEWS.includes(v.type)) report('W1', `unknown view type ${JSON.stringify(isObject(v) ? v.type : v)}; expected one of ${VIEWS.join(', ')}`);
  }
  const prefixes = new Set();
  if (model.profiles !== undefined && !Array.isArray(model.profiles)) report('W1', '"profiles" must be an array');
  for (const p of Array.isArray(model.profiles) ? model.profiles : []) {
    if (isObject(p) && typeof p.prefix === 'string' && IDENT.test(p.prefix)) prefixes.add(p.prefix);
    else report('W1', `profile ${JSON.stringify(p)} needs a "prefix" identifier`);
  }

  // -- W1: elements -------------------------------------------------------------
  /** @type {Map<string, Record<string, any>>} */
  const byId = new Map();
  /** @type {Map<string, number>} */
  const indexOf = new Map();
  /** @type {Map<string, string | undefined>} core kind each element behaves as */
  const kindOf = new Map();
  elements.forEach((el, i) => {
    if (!isObject(el)) { report('W1', 'element is not an object', { element: i }); return; }
    const id = el.id;
    if (typeof id !== 'string' || !id) report('W1', 'element has no "id"', { element: i });
    else if (!ELEMENT_ID.test(id)) report('W1', `id "${id}" is not a valid identifier`, { element: i });
    if (typeof id === 'string' && id) {
      if (byId.has(id)) report('W1', `duplicate id "${id}"`, { element: i });
      else { byId.set(id, el); indexOf.set(id, i); }
    }
    const k = checkKind(el, i);
    if (typeof id === 'string' && indexOf.get(id) === i) kindOf.set(id, k);
    checkFields(el, i);
  });

  /** @param {Record<string, any>} el @param {number} i @returns {string | undefined} */
  function checkKind(el, i) {
    const kind = el.kind;
    if (typeof kind !== 'string' || !kind) { report('W1', 'element has no "kind"', { element: i }); return undefined; }
    if (CORE_KINDS.includes(kind)) return kind;
    if (isProfileKind(kind)) {
      const prefix = kind.split(':')[0];
      if (!prefixes.has(prefix)) report('W1', `profile kind "${kind}" uses prefix "${prefix}", which is not listed in "profiles"`, { element: i });
      const ext = coreKind(el.extends);
      if (!ext) {
        report('W1', el.extends === undefined
          ? `profile kind "${kind}" needs "extends", the core kind to fall back to`
          : `"extends": ${JSON.stringify(el.extends)} is not a core kind`, { element: i });
      }
      return ext;
    }
    report('W1', `unknown kind "${kind}"`, { element: i });
    return undefined;
  }

  /**
   * @param {Record<string, any>} el @param {number} i @param {string} field
   * @param {readonly unknown[]} allowed @param {boolean} [required]
   */
  function checkEnum(el, i, field, allowed, required = false) {
    const v = el[field];
    if (v === undefined) { if (required) report('W1', `${el.kind} needs "${field}" (one of ${allowed.join(', ')})`, { element: i }); return; }
    if (!allowed.includes(v)) report('W1', `"${field}": ${JSON.stringify(v)} is not one of ${allowed.join(', ')}`, { element: i });
  }

  /** Schema essentials for one element. @param {Record<string, any>} el @param {number} i */
  function checkFields(el, i) {
    for (const f of ['label', 'description', 'badge', 'extends']) {
      if (el[f] !== undefined && typeof el[f] !== 'string') report('W1', `"${f}" must be a string`, { element: i });
    }
    for (const f of ['x', 'y', 'w', 'h']) {
      if (el[f] !== undefined && typeof el[f] !== 'number') report('W1', `"${f}" must be a number`, { element: i });
    }
    if (el.inferred !== undefined && typeof el.inferred !== 'boolean') report('W1', '"inferred" must be true or false', { element: i });
    if (el.deterministic !== undefined && typeof el.deterministic !== 'boolean') report('W1', '"deterministic" must be true or false', { element: i });
    if (el.loop !== undefined) {
      if (!isObject(el.loop)) report('W1', '"loop" must be an object', { element: i });
      else if (el.loop.max !== undefined && typeof el.loop.max !== 'number') report('W1', '"loop.max" must be a number', { element: i });
    }
    if (el.side !== undefined) checkEnum(el, i, 'side', SIDES);
    switch (el.kind) {
      case 'start': checkEnum(el, i, 'trigger', START_TRIGGERS, true); break;
      case 'end': checkEnum(el, i, 'outcome', END_OUTCOMES, true); break;
      case 'intermediate': checkEnum(el, i, 'trigger', WAIT_TRIGGERS); break;
      case 'error': if (el.attachedTo === undefined) report('W1', 'error event needs "attachedTo"', { element: i }); break;
      case 'hook': if (el.attachedTo === undefined) report('W1', 'hook needs "attachedTo" (write: hook id "Label" at <element>)', { element: i }); break;
      case 'tool': checkEnum(el, i, 'provider', TOOL_PROVIDERS); break;
      case 'environment': checkEnum(el, i, 'env', ENV_KINDS, true); checkEnum(el, i, 'egress', EGRESS); break;
      case 'trust-boundary': checkEnum(el, i, 'level', TRUST_LEVELS); break;
      case 'memory': checkEnum(el, i, 'scope', MEMORY_SCOPES); break;
      case 'parallel': checkEnum(el, i, 'join', JOIN_RULES); break;
      default: break;
    }
  }

  // References from elements.
  elements.forEach((el, i) => {
    if (!isObject(el)) return;
    for (const f of ['in', 'parent', 'server', 'attachedTo']) {
      if (el[f] !== undefined && !byId.has(el[f])) report('W1', `"${f}": "${el[f]}" names no element`, { element: i });
    }
  });

  // -- W1: connectors and steps -----------------------------------------------
  connectors.forEach((c, i) => {
    if (!isObject(c)) { report('W1', 'connector is not an object', { connector: i }); return; }
    for (const end of ['from', 'to']) {
      if (typeof c[end] !== 'string') report('W1', `connector has no "${end}"`, { connector: i });
      else if (!byId.has(c[end])) report('W1', `"${end}": "${c[end]}" names no element`, { connector: i });
    }
    if (!CONNECTOR_KINDS.includes(c.kind)) report('W1', `unknown connector kind ${JSON.stringify(c.kind)}`, { connector: i });
    if (c.label !== undefined && typeof c.label !== 'string') report('W1', '"label" must be a string', { connector: i });
    if (c.cardinality !== undefined && c.cardinality !== '*' && !(Number.isInteger(c.cardinality) && c.cardinality >= 1)) {
      report('W1', '"cardinality" must be a whole number from 1, or "*"', { connector: i });
    }
    if (c.mode !== undefined && !CONNECTOR_MODES.includes(c.mode)) report('W1', `"mode" must be one of ${CONNECTOR_MODES.join(', ')}`, { connector: i });
    if (c.order !== undefined && !(Number.isInteger(c.order) && c.order >= 1)) report('W1', '"order" must be a whole number from 1', { connector: i });
    if (c.inferred !== undefined && typeof c.inferred !== 'boolean') report('W1', '"inferred" must be true or false', { connector: i });
  });
  steps.forEach((s, i) => {
    if (!isObject(s)) { report('W1', 'run step is not an object', { step: i }); return; }
    if (typeof s.from !== 'string') report('W1', 'run step has no "from"', { step: i });
    else if (!byId.has(s.from)) report('W1', `"from": "${s.from}" names no element`, { step: i });
    if (s.to !== undefined && !byId.has(s.to)) report('W1', `"to": "${s.to}" names no element`, { step: i });
    if (s.kind !== undefined && !CONNECTOR_KINDS.includes(s.kind)) report('W1', `unknown step kind ${JSON.stringify(s.kind)}`, { step: i });
    if (s.status !== undefined && !STEP_STATUSES.includes(s.status)) report('W1', `"status" must be one of ${STEP_STATUSES.join(', ')}`, { step: i });
    if (s.n !== undefined && !(Number.isInteger(s.n) && s.n >= 1)) report('W1', '"n" must be a whole number from 1', { step: i });
  });

  // -- Shared helpers for the semantic rules -----------------------------------
  /** Valid connectors (both ends exist, core kind) with their index. */
  const conns = connectors
    .map((c, index) => ({ c, index }))
    .filter(({ c }) => isObject(c) && byId.has(c.from) && byId.has(c.to) && CONNECTOR_KINDS.includes(c.kind));
  /** @param {string} id */
  const kind = (id) => kindOf.get(id);
  /** @param {string} id @param {Set<string>} set */
  const kindIn = (id, set) => { const k = kind(id); return !!k && set.has(k); };
  /** @param {string} id */
  const label = (id) => `${kind(id) || 'element'} "${id}"`;
  const ids = [...byId.keys()];

  // -- W2: connector endpoints ---------------------------------------------------
  for (const { c, index } of conns) {
    const from = c.from;
    const to = c.to;
    let ok = true;
    let expect = '';
    switch (c.kind) {
      case 'delegate': case 'handoff': case 'return':
        ok = kindIn(from, ACTOR_KINDS) && kindIn(to, ACTOR_KINDS);
        expect = 'from an actor to an actor';
        break;
      case 'invoke':
        ok = (kindIn(from, ACTOR_KINDS) || kind(from) === 'evaluator' || kind(from) === 'guardrail') && kindIn(to, CAPABILITY_KINDS);
        expect = 'from an actor, evaluator or guardrail to a capability';
        break;
      case 'runs-on':
        ok = (kindIn(from, REASONING_KINDS) || kind(from) === 'guardrail' || kind(from) === 'model-router')
          && (kind(to) === 'model' || kind(to) === 'model-router');
        expect = 'from a reasoning element, guardrail or model router to a model or model router';
        break;
      case 'read':
        ok = (kindIn(from, CONTEXT_KINDS) || kind(from) === 'skill') && (kindIn(to, ACTOR_KINDS) || kindIn(to, REASONING_KINDS));
        expect = 'from a context element or skill to an actor or reasoning element';
        break;
      case 'write': case 'read-write':
        ok = (kindIn(from, ACTOR_KINDS) || kindIn(from, REASONING_KINDS)) && kindIn(to, CONTEXT_KINDS);
        expect = 'from an actor or reasoning element to a context element';
        break;
      case 'produces':
        ok = (kindIn(from, ACTOR_KINDS) || kindIn(from, REASONING_KINDS)) && kind(to) === 'artifact';
        expect = 'from an actor or reasoning element to an artifact';
        break;
      default: break;
    }
    if (!ok) report('W2', `${c.kind} connector goes from ${label(from)} to ${label(to)}; it must go ${expect}`, { connector: index });
  }

  // -- W3: one parent per subagent -------------------------------------------------
  for (const id of ids) {
    if (kind(id) !== 'subagent') continue;
    const parents = new Set(conns.filter(({ c }) => c.kind === 'delegate' && c.to === id).map(({ c }) => c.from));
    const el = /** @type {Record<string, any>} */ (byId.get(id));
    if (el.parent !== undefined) parents.add(el.parent);
    if (parents.size !== 1) {
      report('W3', parents.size === 0
        ? `subagent "${id}" has no parent: add a delegate connector into it or a "parent" field`
        : `subagent "${id}" has ${parents.size} parents (${[...parents].join(', ')}); it must have exactly one`,
      { element: /** @type {number} */ (indexOf.get(id)) });
    }
  }

  // -- W4: flow reachability -------------------------------------------------------
  const hasFlowView = views.some((v) => isObject(v) && v.type === 'flow');
  const touchedBySequence = new Set(conns.filter(({ c }) => c.kind === 'sequence').flatMap(({ c }) => [c.from, c.to]));
  /** @param {string} id */
  const isFlowNode = (id) => kindIn(id, FLOW_KINDS) || touchedBySequence.has(id);
  if (hasFlowView) {
    const starts = ids.filter((id) => kind(id) === 'start');
    if (!starts.length) report('W4', 'a flow view needs at least one start event');
    if (!ids.some((id) => kind(id) === 'end')) report('W4', 'a flow view needs at least one end event');
    /** @type {Map<string, string[]>} */
    const forward = new Map();
    for (const { c } of conns) {
      if (!FLOW_CONNECTORS.has(c.kind)) continue;
      if (!forward.has(c.from)) forward.set(c.from, []);
      /** @type {string[]} */ (forward.get(c.from)).push(c.to);
    }
    /** @type {Map<string, string[]>} */
    const errorsOn = new Map();
    for (const id of ids) {
      if (kind(id) !== 'error') continue;
      const at = /** @type {Record<string, any>} */ (byId.get(id)).attachedTo;
      if (!errorsOn.has(at)) errorsOn.set(at, []);
      /** @type {string[]} */ (errorsOn.get(at)).push(id);
    }
    const reached = new Set(starts);
    const queue = [...starts];
    while (queue.length) {
      const id = /** @type {string} */ (queue.shift());
      for (const next of [...(forward.get(id) || []), ...(errorsOn.get(id) || [])]) {
        if (!reached.has(next)) { reached.add(next); queue.push(next); }
      }
    }
    for (const id of ids) {
      if (!isFlowNode(id) || reached.has(id) || kind(id) === 'error') continue;
      if (kind(id) === 'human') {
        const touching = conns.filter(({ c }) => c.from === id || c.to === id);
        if (touching.length && touching.every(({ c }) => c.kind === 'message')) continue;
      }
      if (kind(id) === 'external-system' && ids.some((t) => kind(t) === 'tool' && /** @type {any} */ (byId.get(t)).system === id)
        && !conns.some(({ c }) => (c.from === id || c.to === id) && FLOW_CONNECTORS.has(c.kind))) continue;
      report('W4', `${label(id)} cannot be reached from a start event`, { element: /** @type {number} */ (indexOf.get(id)) });
    }
  }

  // -- W5: parallel splits ---------------------------------------------------------
  /** @type {Map<string, string[]>} */
  const seqOut = new Map();
  /** @type {Map<string, number>} */
  const seqInCount = new Map();
  for (const { c } of conns) {
    if (c.kind !== 'sequence') continue;
    if (!seqOut.has(c.from)) seqOut.set(c.from, []);
    /** @type {string[]} */ (seqOut.get(c.from)).push(c.to);
    seqInCount.set(c.to, (seqInCount.get(c.to) || 0) + 1);
  }
  for (const id of ids) {
    if (kind(id) !== 'parallel') continue;
    const branches = seqOut.get(id) || [];
    if (branches.length < 2) continue;
    // A matching join: another parallel with two or more incoming sequences, reachable along sequences.
    const seen = new Set([id]);
    const queue = [...branches];
    let joined = false;
    while (queue.length) {
      const n = /** @type {string} */ (queue.shift());
      if (seen.has(n)) continue;
      seen.add(n);
      if (kind(n) === 'parallel' && (seqInCount.get(n) || 0) >= 2) { joined = true; break; }
      queue.push(...(seqOut.get(n) || []));
    }
    if (joined) continue;
    // Otherwise every branch must end in its own end event(s), without passing another parallel.
    const endSets = branches.map((b) => {
      const ends = new Set();
      const seenB = new Set();
      const q = [b];
      while (q.length) {
        const n = /** @type {string} */ (q.shift());
        if (seenB.has(n)) continue;
        seenB.add(n);
        if (kind(n) === 'parallel') continue;
        if (kind(n) === 'end') ends.add(n);
        q.push(...(seqOut.get(n) || []));
      }
      return ends;
    });
    const ownEnds = endSets.every((s, i) => s.size > 0 && endSets.every((t, k) => k === i || ![...s].some((e) => t.has(e))));
    if (!ownEnds) {
      report('W5', `parallel split "${id}" has no matching join, and its branches do not each end in their own end event`,
        { element: /** @type {number} */ (indexOf.get(id)) });
    }
  }

  // -- W6: approval branches -------------------------------------------------------
  for (const id of ids) {
    if (kind(id) !== 'approval') continue;
    const outs = conns.filter(({ c }) => c.kind === 'sequence' && c.from === id).map(({ c }) => c);
    const labels = outs.map((c) => (typeof c.label === 'string' ? c.label.toLowerCase() : ''));
    const unlabeled = outs.filter((c) => typeof c.label !== 'string' || c.label === '').length;
    const approved = labels.some((l) => l.includes('approv')) || unlabeled === 1;
    const rejected = labels.some((l) => l.includes('reject') || l.includes('declin') || l.includes('deny'));
    const el = /** @type {Record<string, any>} */ (byId.get(id));
    const needsTimeout = el.timeout !== undefined && el.timeout !== null;
    const timedOut = labels.some((l) => l.includes('time'));
    const missing = [];
    if (!approved) missing.push('approved');
    if (!rejected) missing.push('rejected');
    if (needsTimeout && !timedOut) missing.push('timed out');
    if (missing.length) {
      report('W6', `approval "${id}" has no ${missing.join(', ')} branch${missing.length > 1 ? 'es' : ''}`,
        { element: /** @type {number} */ (indexOf.get(id)) });
    }
  }

  // -- W7: containers ----------------------------------------------------------------
  elements.forEach((el, i) => {
    if (!isObject(el) || el.in === undefined || !byId.has(el.in)) return;
    if (!CONTAINER_KINDS.has(/** @type {string} */ (kind(el.in)))) {
      report('W7', `"in": "${el.in}" is a ${kind(el.in) || 'non-container'}, not a container`, { element: i });
      return;
    }
    const seen = new Set([el.id]);
    let cur = el.in;
    while (cur !== undefined && byId.has(cur)) {
      if (seen.has(cur)) { report('W7', `the "in" chain of "${el.id}" loops back to "${cur}"`, { element: i }); return; }
      seen.add(cur);
      cur = /** @type {Record<string, any>} */ (byId.get(cur)).in;
    }
  });

  // -- W8: guarded crossings ------------------------------------------------------------
  /** Environment and trust-boundary containers around an element. @param {string} id */
  const boundaryChain = (id) => {
    const out = new Set();
    const seen = new Set([id]);
    let cur = /** @type {Record<string, any>} */ (byId.get(id)).in;
    while (cur !== undefined && byId.has(cur) && !seen.has(cur)) {
      seen.add(cur);
      const k = kind(cur);
      if (k === 'environment' || k === 'trust-boundary') out.add(cur);
      cur = /** @type {Record<string, any>} */ (byId.get(cur)).in;
    }
    return out;
  };
  /** The side of an invoke target. @param {string} id */
  const sideOf = (id) => {
    const el = /** @type {Record<string, any>} */ (byId.get(id));
    if (el.side !== undefined) return SIDES.includes(el.side) ? el.side : undefined;
    if (kind(id) !== 'mcp-server') return undefined;
    let best;
    for (const t of byId.values()) {
      if (t.server !== id || !SIDES.includes(t.side) || (kindOf.get(t.id) !== 'tool')) continue;
      if (!best || /** @type {Record<string,number>} */ (SIDE_RANK)[t.side] > /** @type {Record<string,number>} */ (SIDE_RANK)[best]) best = t.side;
    }
    return best;
  };
  /** @type {Map<string, string[]>} */
  const backward = new Map();
  for (const { c } of conns) {
    if (!FLOW_CONNECTORS.has(c.kind)) continue;
    if (!backward.has(c.to)) backward.set(c.to, []);
    /** @type {string[]} */ (backward.get(c.to)).push(c.from);
  }
  /** Is there a guardrail or approval at or upstream of `id` along flow connectors? @param {string} id */
  const guarded = (id) => {
    const seen = new Set();
    const queue = [id];
    while (queue.length) {
      const n = /** @type {string} */ (queue.shift());
      if (seen.has(n)) continue;
      seen.add(n);
      if (kind(n) === 'guardrail' || kind(n) === 'approval') return true;
      queue.push(...(backward.get(n) || []));
    }
    return false;
  };
  for (const { c, index } of conns) {
    if (c.kind !== 'invoke') continue;
    const side = sideOf(c.to);
    if (side !== 'write' && side !== 'irreversible') continue;
    const a = boundaryChain(c.from);
    const b = boundaryChain(c.to);
    const crosses = [...a].some((x) => !b.has(x)) || [...b].some((x) => !a.has(x));
    if (crosses && !guarded(c.from)) {
      report('W8', `invoke of ${side} ${label(c.to)} crosses an environment or trust boundary with no guardrail or approval upstream of "${c.from}"`,
        { connector: index });
    }
  }

  // -- W9–W11 -----------------------------------------------------------------------------
  for (const id of ids) {
    const el = /** @type {Record<string, any>} */ (byId.get(id));
    const at = { element: /** @type {number} */ (indexOf.get(id)) };
    if (kind(id) === 'tool' && el.side === undefined) report('W9', `tool "${id}" does not state its side effects (side=read, write or irreversible)`, at);
    if (kindIn(id, REASONING_KINDS)) {
      const runsOn = conns.some(({ c }) => c.kind === 'runs-on' && c.from === id);
      if (!runsOn && el.badge === undefined && el.model === undefined) {
        report('W10', `${label(id)} reasons but has no runs-on connector, badge or model`, at);
      }
    }
  }
  for (const id of ids) {
    const el = /** @type {Record<string, any>} */ (byId.get(id));
    if (isObject(el.loop) && el.loop.until === undefined && el.loop.max === undefined) {
      report('W11', `the loop on "${id}" has no stop condition (until) or maximum (max)`, { element: /** @type {number} */ (indexOf.get(id)) });
    }
  }

  // -- W12: inferred source of an irreversible invoke ------------------------------------
  for (const { c, index } of conns) {
    if (c.kind !== 'invoke' || sideOf(c.to) !== 'irreversible') continue;
    if (/** @type {Record<string, any>} */ (byId.get(c.from)).inferred === true) {
      report('W12', `inferred element "${c.from}" invokes irreversible ${label(c.to)}`, { connector: index });
    }
  }

  // -- W13: deterministic elements do not run on a model ---------------------------------
  for (const id of ids) {
    const el = /** @type {Record<string, any>} */ (byId.get(id));
    if (!(kind(id) === 'hook' || el.deterministic === true)) continue;
    if (conns.some(({ c }) => c.kind === 'runs-on' && c.from === id)) {
      report('W13', `${label(id)} is deterministic (a hook or deterministic=true) but runs on a model`, { element: /** @type {number} */ (indexOf.get(id)) });
    }
  }

  // -- W14: every tool says what provides it ----------------------------------------------
  for (const id of ids) {
    const el = /** @type {Record<string, any>} */ (byId.get(id));
    if (kind(id) !== 'tool') continue;
    const at = { element: /** @type {number} */ (indexOf.get(id)) };
    if (el.server !== undefined) continue;
    if (el.provider === 'builtin' || el.provider === 'custom') continue;
    if (el.provider === 'api') {
      if (typeof el.system !== 'string' || !byId.has(el.system)) report('W14', `tool "${id}" calls an API but does not name the system it calls (system=<id>)`, at);
      continue;
    }
    if (el.provider === 'mcp') { report('W14', `tool "${id}" says provider=mcp but names no server (declare it with mcp <id> tools …)`, at); continue; }
    report('W14', `tool "${id}" does not say what provides it: built into the harness (provider=builtin), an MCP server, an API (provider=api system=<id>) or your own code (provider=custom)`, at);
  }

  out.sort((x, y) => Number(x.f.rule.slice(1)) - Number(y.f.rule.slice(1))
    || x.group - y.group || x.index - y.index || x.seq - y.seq);
  return out.map((o) => o.f);
}

/**
 * True when any finding is an error (W1–W7).
 * @param {Finding[]} findings
 */
export function hasErrors(findings) {
  return findings.some((f) => f.severity === 'error');
}
