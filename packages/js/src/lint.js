// @ts-check
/**
 * The AMN linter: one structural rule, `invalid` (an error), and twelve named
 * warnings, exactly as docs/model.md section 5 defines them.
 *
 * @module lint
 */

import {
  TOOL_PROVIDERS, AMN_VERSION, CORE_KINDS, CONNECTOR_KINDS, ACTOR_KINDS, REASONING_KINDS,
  CAPABILITY_KINDS, CONTEXT_KINDS, CONTAINER_KINDS, FLOW_KINDS, FLOW_CONNECTORS,
  START_TRIGGERS, END_OUTCOMES, ENV_KINDS, EGRESS, TRUST_LEVELS, STORE_SCOPES, STORE_TYPES, TOOL_TYPES, GATE_BY,
  CONTEXT_MODES, ORDER_KINDS, UNTRUSTED_KINDS, CAP_KINDS, BRIEF_KINDS, briefOf, SIDES, SIDE_RANK, STEP_STATUSES, KIND_TO_ARROW, RULES, modelsOf, isDeterministic, gateBy,
} from './catalogue.js';

/**
 * @typedef {object} Finding
 * @property {string} rule  `invalid` or one of the twelve warning names
 * @property {'error'|'warning'} severity
 * @property {string} message
 * @property {string} [element]  id of the element the finding is about
 * @property {number} [connector]  0-based index into `connectors`
 * @property {number} [step]  0-based index into `run.steps`
 */

const ELEMENT_ID = /^[A-Za-z][A-Za-z0-9_-]*(\.[A-Za-z][A-Za-z0-9_-]*)?$/;

/** @param {unknown} v @returns {v is Record<string, any>} */
const isObject = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

/** Short description of a connector for messages: `a ~> pay`. @param {Record<string, any>} c */
export function describeConnector(c) {
  if (c.kind === 'delegate' && c.returns === false) return `${c.from} =>> ${c.to}`;
  const arrow = /** @type {Record<string,string>} */ (KIND_TO_ARROW)[c.kind];
  return arrow ? `${c.from} ${arrow} ${c.to}` : `${c.from} ${c.kind} ${c.to}`;
}

/**
 * Check a model. Findings are sorted by rule (in the order of `RULES`), then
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
    const f = { rule, severity: rule === 'invalid' ? 'error' : 'warning', message };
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
  const bad = (/** @type {string} */ m, /** @type {any} */ w) => report('invalid', m, w);

  if (!isObject(model)) {
    bad('the document is not a JSON object');
    return out.map((o) => o.f);
  }

  // -- invalid: document structure ------------------------------------------------
  if (model.amn !== AMN_VERSION) bad(`"amn" must be "${AMN_VERSION}"`);
  if (!Array.isArray(model.elements)) bad('"elements" must be an array');
  if (!Array.isArray(model.connectors)) bad('"connectors" must be an array');
  if (model.mode !== undefined && model.mode !== 'run') bad('"mode" must be "run" when present');
  /** @type {any[]} */
  const elements = Array.isArray(model.elements) ? model.elements : [];
  /** @type {any[]} */
  const connectors = Array.isArray(model.connectors) ? model.connectors : [];
  /** @type {any[]} */
  const steps = isObject(model.run) && Array.isArray(model.run.steps) ? model.run.steps : [];

  // -- invalid: elements ----------------------------------------------------------
  /** @type {Map<string, Record<string, any>>} */
  const byId = new Map();
  /** @type {Map<string, number>} */
  const indexOf = new Map();
  /** @type {Map<string, string | undefined>} */
  const kindOf = new Map();
  elements.forEach((el, i) => {
    if (!isObject(el)) { bad('element is not an object', { element: i }); return; }
    const id = el.id;
    if (typeof id !== 'string' || !id) bad('element has no "id"', { element: i });
    else if (!ELEMENT_ID.test(id)) bad(`id "${id}" is not a valid identifier`, { element: i });
    if (typeof id === 'string' && id) {
      if (byId.has(id)) bad(`duplicate id "${id}"`, { element: i });
      else { byId.set(id, el); indexOf.set(id, i); }
    }
    let k;
    if (typeof el.kind !== 'string' || !el.kind) bad('element has no "kind"', { element: i });
    else if (CORE_KINDS.includes(el.kind)) k = el.kind;
    else bad(`unknown kind "${el.kind}"`, { element: i });
    if (typeof id === 'string' && indexOf.get(id) === i) kindOf.set(id, k);
    checkFields(el, i);
  });

  /**
   * @param {Record<string, any>} el @param {number} i @param {string} field
   * @param {readonly unknown[]} allowed @param {boolean} [required]
   */
  function checkEnum(el, i, field, allowed, required = false) {
    const v = el[field];
    if (v === undefined) { if (required) bad(`${el.kind} needs "${field}" (one of ${allowed.join(', ')})`, { element: i }); return; }
    if (!allowed.includes(v)) bad(`"${field}": ${JSON.stringify(v)} is not one of ${allowed.join(', ')}`, { element: i });
  }

  /** Field types and enum values for one element. @param {Record<string, any>} el @param {number} i */
  function checkFields(el, i) {
    for (const f of ['label', 'description', 'badge']) {
      if (el[f] !== undefined && typeof el[f] !== 'string') bad(`"${f}" must be a string`, { element: i });
    }
    for (const f of ['x', 'y', 'w', 'h']) {
      if (el[f] !== undefined && typeof el[f] !== 'number') bad(`"${f}" must be a number`, { element: i });
    }
    if (el.inferred !== undefined && typeof el.inferred !== 'boolean') bad('"inferred" must be true or false', { element: i });
    if (el.deterministic !== undefined && typeof el.deterministic !== 'boolean') bad('"deterministic" must be true or false', { element: i });
    if (el.untrusted !== undefined) {
      if (typeof el.untrusted !== 'boolean') bad('"untrusted" must be true or false', { element: i });
      if (CORE_KINDS.includes(el.kind) && !UNTRUSTED_KINDS.has(el.kind)) bad('"untrusted" belongs on a start, tool, MCP server, store or external system', { element: i });
    }
    if (el.model !== undefined && typeof el.model !== 'string'
      && !(Array.isArray(el.model) && el.model.length && el.model.every((/** @type {unknown} */ m) => typeof m === 'string'))) {
      bad('"model" must be a model id or a list of model ids', { element: i });
    }
    if (el.loop !== undefined) {
      if (!isObject(el.loop)) bad('"loop" must be an object', { element: i });
      else {
        if (el.loop.max !== undefined && typeof el.loop.max !== 'number') bad('"loop.max" must be a number', { element: i });
        if (el.loop.budget !== undefined && typeof el.loop.budget !== 'string') bad('"loop.budget" must be text with its unit, such as "$5"', { element: i });
      }
    }
    if (el.maxTurns !== undefined || el.budget !== undefined) {
      if (CORE_KINDS.includes(el.kind) && !CAP_KINDS.has(el.kind)) bad('"maxTurns" and "budget" belong on an agent or an environment', { element: i });
      else {
        if (el.maxTurns !== undefined && !(Number.isInteger(el.maxTurns) && el.maxTurns >= 1)) bad('"maxTurns" must be a whole number from 1', { element: i });
        if (el.budget !== undefined && typeof el.budget !== 'string') bad('"budget" must be text with its unit, such as "$5" or "200k tokens"', { element: i });
      }
    }
    for (const f of ['gets', 'does', 'gives']) {
      if (el[f] === undefined) continue;
      if (CORE_KINDS.includes(el.kind) && !(BRIEF_KINDS[el.kind] || []).includes(f)) bad(`"${f}" belongs on ${f === 'gives' ? 'an agent or an end' : 'an agent'}`, { element: i });
      else if (typeof el[f] !== 'string') bad(`"${f}" must be a string`, { element: i });
    }
    if (el.sites !== undefined) {
      if (CORE_KINDS.includes(el.kind) && el.kind !== 'environment') bad('"sites" belongs on an environment', { element: i });
      else if (typeof el.sites !== 'string') bad('"sites" must be text, such as "github.com, npm"', { element: i });
      else if (el.egress !== 'allowlist') bad('"sites" lists the approved sites, so it needs egress=allowlist', { element: i });
    }
    if (el.side !== undefined) checkEnum(el, i, 'side', SIDES);
    switch (el.kind) {
      case 'start': checkEnum(el, i, 'trigger', START_TRIGGERS, true); break;
      case 'end': checkEnum(el, i, 'outcome', END_OUTCOMES, true); break;
      case 'hook': if (el.attachedTo === undefined) bad('hook needs "attachedTo" (write: hook id "Label" at <agent>)', { element: i }); break;
      case 'tool': checkEnum(el, i, 'provider', TOOL_PROVIDERS); checkEnum(el, i, 'type', TOOL_TYPES); break;
      case 'gate': checkEnum(el, i, 'by', GATE_BY); break;
      case 'environment': checkEnum(el, i, 'env', ENV_KINDS); checkEnum(el, i, 'egress', EGRESS); checkEnum(el, i, 'trust', TRUST_LEVELS); break;
      case 'store': checkEnum(el, i, 'scope', STORE_SCOPES); checkEnum(el, i, 'type', STORE_TYPES); break;
      default: break;
    }
  }

  /** @param {string} id */
  const kind = (id) => kindOf.get(id);
  /** @param {string} id @param {Set<string>} set */
  const kindIn = (id, set) => { const k = kind(id); return !!k && set.has(k); };
  /** @param {string} id */
  const label = (id) => `${kind(id) || 'element'} "${id}"`;
  const ids = [...byId.keys()];

  // References from elements.
  elements.forEach((el, i) => {
    if (!isObject(el)) return;
    for (const f of ['in', 'server', 'attachedTo', 'system']) {
      if (el[f] !== undefined && !byId.has(el[f])) bad(`"${f}": "${el[f]}" names no element`, { element: i });
    }
    for (const m of modelsOf(el)) {
      if (!byId.has(m)) bad(`"model": "${m}" names no element`, { element: i });
      else if (kind(m) !== 'model') bad(`"model": "${m}" is a ${kind(m) || 'non-model'}, not a model`, { element: i });
    }
    if (el.server !== undefined && byId.has(el.server) && kind(el.server) !== 'mcp-server') {
      bad(`"server": "${el.server}" is not an MCP server`, { element: i });
    }
    if (el.gateway !== undefined) {
      if (el.kind !== 'model') bad('"gateway" belongs on a model', { element: i });
      else if (typeof el.gateway !== 'string' || !byId.has(el.gateway)) bad(`"gateway": "${el.gateway}" names no element`, { element: i });
      else if (kind(el.gateway) !== 'gateway') bad(`"gateway": "${el.gateway}" is not a gateway`, { element: i });
    }
    if (el.kind === 'hook' && el.attachedTo !== undefined && byId.has(el.attachedTo) && kind(el.attachedTo) !== 'agent') {
      bad(`hook "${el.id}" is attached to ${label(el.attachedTo)}; hooks attach to an agent`, { element: i });
    }
    // containers: `in` names an environment, and the chain does not loop
    if (el.in === undefined || !byId.has(el.in)) return;
    if (!CONTAINER_KINDS.has(/** @type {string} */ (kind(el.in)))) {
      bad(`"in": "${el.in}" is a ${kind(el.in) || 'non-container'}, not an environment`, { element: i });
      return;
    }
    const seen = new Set([el.id]);
    let cur = el.in;
    while (cur !== undefined && byId.has(cur)) {
      if (seen.has(cur)) { bad(`the "in" chain of "${el.id}" loops back to "${cur}"`, { element: i }); return; }
      seen.add(cur);
      cur = /** @type {Record<string, any>} */ (byId.get(cur)).in;
    }
  });

  // -- invalid: connectors and steps -----------------------------------------------
  // callers that number their calls; only these can also number a plain arrow
  const ordered = new Set(connectors.filter((c) => isObject(c) && c.order !== undefined && (c.kind === 'delegate' || c.kind === 'invoke')).map((c) => c.from));
  connectors.forEach((c, i) => {
    if (!isObject(c)) { bad('connector is not an object', { connector: i }); return; }
    for (const end of ['from', 'to']) {
      if (typeof c[end] !== 'string') bad(`connector has no "${end}"`, { connector: i });
      else if (!byId.has(c[end])) bad(`"${end}": "${c[end]}" names no element`, { connector: i });
    }
    if (!CONNECTOR_KINDS.includes(c.kind)) bad(`unknown connector kind ${JSON.stringify(c.kind)}`, { connector: i });
    if (c.label !== undefined && typeof c.label !== 'string') bad('"label" must be a string', { connector: i });
    if (c.count !== undefined && c.count !== '*' && !(Number.isInteger(c.count) && c.count >= 1)) {
      bad('"count" must be a whole number from 1, or "*"', { connector: i });
    }
    for (const f of ['returns', 'async', 'inferred']) {
      if (c[f] !== undefined && typeof c[f] !== 'boolean') bad(`"${f}" must be true or false`, { connector: i });
    }
    if (c.context !== undefined && !CONTEXT_MODES.includes(c.context)) {
      bad(`"context": ${JSON.stringify(c.context)} is not one of ${CONTEXT_MODES.join(', ')}`, { connector: i });
    }
    if ((c.returns !== undefined || c.count !== undefined || c.async !== undefined || c.context !== undefined) && c.kind !== 'delegate') {
      bad('"returns", "count", "async" and "context" belong on a delegate connector', { connector: i });
    }
    if (c.order !== undefined) {
      if (!(Number.isInteger(c.order) && c.order >= 1)) bad('"order" must be a whole number from 1', { connector: i });
      if (!ORDER_KINDS.has(c.kind)) bad('"order" belongs on a delegate, invoke or sequence connector', { connector: i });
      else if (c.kind === 'sequence' && !ordered.has(c.from)) {
        bad(`"order" on a sequence needs a numbered call from "${c.from}" too; on its own the arrow already shows the order`, { connector: i });
      }
    }
  });
  steps.forEach((s, i) => {
    if (!isObject(s)) { bad('run step is not an object', { step: i }); return; }
    if (typeof s.from !== 'string') bad('run step has no "from"', { step: i });
    else if (!byId.has(s.from)) bad(`"from": "${s.from}" names no element`, { step: i });
    if (s.to !== undefined && !byId.has(s.to)) bad(`"to": "${s.to}" names no element`, { step: i });
    if (s.kind !== undefined && !CONNECTOR_KINDS.includes(s.kind)) bad(`unknown step kind ${JSON.stringify(s.kind)}`, { step: i });
    if (s.status !== undefined && !STEP_STATUSES.includes(s.status)) bad(`"status" must be one of ${STEP_STATUSES.join(', ')}`, { step: i });
    if (s.n !== undefined && !(Number.isInteger(s.n) && s.n >= 1)) bad('"n" must be a whole number from 1', { step: i });
  });

  /** Valid connectors (both ends exist, core kind) with their index. */
  const conns = connectors
    .map((c, index) => ({ c, index }))
    .filter(({ c }) => isObject(c) && byId.has(c.from) && byId.has(c.to) && CONNECTOR_KINDS.includes(c.kind));

  // -- invalid: connector endpoints -----------------------------------------------
  const isGate = (/** @type {string} */ id) => kind(id) === 'gate';
  /** Tools and MCP servers reach stores and artifacts for the actor that calls them. @param {string} id */
  const isTool = (id) => kind(id) === 'tool' || kind(id) === 'mcp-server';
  /** @param {string} id */
  const isData = (id) => kind(id) === 'store' || kind(id) === 'artifact';
  for (const { c, index } of conns) {
    const { from, to } = c;
    let ok = true;
    let expect = '';
    switch (c.kind) {
      case 'delegate':
        ok = (kind(from) === 'agent' || kind(from) === 'human') && kind(to) === 'agent';
        expect = 'from an agent or person to an agent';
        break;
      case 'invoke':
        ok = (kindIn(from, ACTOR_KINDS) || kind(from) === 'model-call' || isGate(from)) && kindIn(to, CAPABILITY_KINDS);
        expect = 'from an actor, model call or gate to a tool, MCP server or model call';
        break;
      case 'read':
        ok = (kindIn(from, CONTEXT_KINDS) && (kindIn(to, ACTOR_KINDS) || kindIn(to, REASONING_KINDS) || isGate(to)))
          || (isData(from) && isTool(to));
        expect = 'from a prompt, skill, store or artifact to an actor, model call or gate, or from a store or artifact to a tool or MCP server';
        break;
      case 'write': case 'read-write':
        ok = (kindIn(from, ACTOR_KINDS) || kindIn(from, REASONING_KINDS) || isTool(from)) && isData(to);
        expect = 'from an actor, model call, tool or MCP server to a store or artifact';
        break;
      default: break;
    }
    if (!ok) bad(`${c.kind} connector goes from ${label(from)} to ${label(to)}; it must go ${expect}`, { connector: index });
  }

  // -- flow-complete ------------------------------------------------------------------
  const touchedBySequence = new Set(conns.filter(({ c }) => c.kind === 'sequence').flatMap(({ c }) => [c.from, c.to]));
  /** @param {string} id */
  const isFlowNode = (id) => kindIn(id, FLOW_KINDS) || touchedBySequence.has(id);
  {
    const starts = ids.filter((id) => kind(id) === 'start');
    if (!starts.length) report('flow-complete', 'the diagram has no start event: say how the run begins (start human, start a2a, …)');
    if (!ids.some((id) => kind(id) === 'end')) report('flow-complete', 'the diagram has no end event: say how the run ends (end returned, end failed, …)');
    /** @type {Map<string, string[]>} */
    const forward = new Map();
    for (const { c } of conns) {
      if (!FLOW_CONNECTORS.has(c.kind)) continue;
      if (!forward.has(c.from)) forward.set(c.from, []);
      /** @type {string[]} */ (forward.get(c.from)).push(c.to);
    }
    const reached = new Set(starts);
    const queue = [...starts];
    while (queue.length) {
      const id = /** @type {string} */ (queue.shift());
      for (const next of forward.get(id) || []) {
        if (!reached.has(next)) { reached.add(next); queue.push(next); }
      }
    }
    if (starts.length) {
      for (const id of ids) {
        if (!isFlowNode(id) || reached.has(id)) continue;
        const k = kind(id);
        if ((k === 'human' || k === 'external-system') && !conns.some(({ c }) => (c.from === id || c.to === id) && FLOW_CONNECTORS.has(c.kind))) continue;
        report('flow-complete', `${label(id)} cannot be reached from a start event`, { element: /** @type {number} */ (indexOf.get(id)) });
      }
    }
  }

  // -- return-stated -------------------------------------------------------------------
  for (const id of ids) {
    const el = /** @type {Record<string, any>} */ (byId.get(id));
    if (kind(id) !== 'end' || el.outcome !== 'returned' || el.label || briefOf(el).length) continue;
    report('return-stated', `${label(id)} does not say what comes back: name it (end returned "Refund confirmed") or add gives="…"`,
      { element: /** @type {number} */ (indexOf.get(id)) });
  }

  // -- gate-reject-path ------------------------------------------------------------------
  for (const id of ids) {
    if (kind(id) !== 'gate') continue;
    const el = /** @type {Record<string, any>} */ (byId.get(id));
    if (gateBy(el) !== 'human') continue;
    const outs = conns.filter(({ c }) => c.kind === 'sequence' && c.from === id).map(({ c }) => c);
    const labels = outs.map((c) => (typeof c.label === 'string' ? c.label.toLowerCase() : ''));
    const unlabeled = outs.filter((c) => typeof c.label !== 'string' || c.label === '').length;
    const approved = labels.some((l) => l.includes('approv')) || unlabeled === 1;
    const rejected = labels.some((l) => l.includes('reject') || l.includes('declin') || l.includes('deny'));
    const needsTimeout = el.timeout !== undefined && el.timeout !== null;
    const timedOut = labels.some((l) => l.includes('time'));
    const missing = [];
    if (!approved) missing.push('approved');
    if (!rejected) missing.push('rejected');
    if (needsTimeout && !timedOut) missing.push('timed out');
    if (missing.length) {
      report('gate-reject-path', `approval gate "${id}" has no ${missing.join(', ')} branch${missing.length > 1 ? 'es' : ''}`,
        { element: /** @type {number} */ (indexOf.get(id)) });
    }
  }

  // -- unguarded-write --------------------------------------------------------------------
  for (const f of unguardedWrites(model)) {
    report('unguarded-write', `${f.side} call into ${label(f.to)} crosses into another environment with no gate before "${f.from}" and no blocking hook on it`,
      { connector: f.connector });
  }

  // -- direct-store-write -----------------------------------------------------------------
  for (const { c, index } of conns) {
    if ((c.kind !== 'write' && c.kind !== 'read-write') || !kindIn(c.from, REASONING_KINDS) || kind(c.to) !== 'store') continue;
    report('direct-store-write', `${label(c.from)} writes straight to ${label(c.to)}; call a tool that writes it (tool <id> side=write … writes ${c.to})`,
      { connector: index });
  }

  // -- tool-side-effect, tool-provider -------------------------------------------------
  for (const id of ids) {
    const el = /** @type {Record<string, any>} */ (byId.get(id));
    if (kind(id) !== 'tool') continue;
    const at = { element: /** @type {number} */ (indexOf.get(id)) };
    if (el.side === undefined) report('tool-side-effect', `tool "${id}" does not say what it does: side=read, write or irreversible`, at);
    if (el.server !== undefined) continue;
    if (el.provider === 'builtin' || el.provider === 'custom') continue;
    if (el.provider === 'api') {
      if (typeof el.system !== 'string' || !byId.has(el.system)) report('tool-provider', `tool "${id}" calls an API but does not name the system it calls (system=<id>)`, at);
      continue;
    }
    if (el.provider === 'mcp') { report('tool-provider', `tool "${id}" says provider=mcp but names no server (declare it with mcp <id> tools …)`, at); continue; }
    report('tool-provider', `tool "${id}" does not say what provides it: built into the harness (provider=builtin), an MCP server, an API (provider=api system=<id>) or your own code (provider=custom)`, at);
  }

  // -- model-stated, environment-stated, no-internet, deterministic-no-model, loop-limit ------
  /** The boxes around an element, innermost first. @param {string} id */
  const boxesOf = (id) => {
    const res = [];
    const seen = new Set([id]);
    let cur = /** @type {Record<string, any>} */ (byId.get(id)).in;
    while (cur !== undefined && byId.has(cur) && !seen.has(cur)) {
      seen.add(cur);
      const box = /** @type {Record<string, any>} */ (byId.get(cur));
      if (kind(cur) === 'environment') res.push(box);
      cur = box.in;
    }
    return res;
  };
  /** @param {Record<string, any>} box */
  const someoneElses = (box) => box.trust !== undefined && box.trust !== 'internal';
  /** Whether a box around an element says what it is: a kind, or someone else's place. @param {string} id */
  const placed = (id) => boxesOf(id).some((box) => box.env !== undefined || someoneElses(box));
  /**
   * The no-internet box that a call from one element to another would have to
   * leave to reach an outside service, if any. An outside service sits in
   * someone else's or a vendor's box that is not also around the caller, or is
   * an external system in no box that says where it is.
   * @param {string} from @param {string} to
   */
  const sealedBox = (from, to) => {
    const around = boxesOf(from);
    const target = boxesOf(to);
    const sealed = around.find((box) => box.egress === 'none' && !target.includes(box));
    if (!sealed) return undefined;
    const outside = target.some((box) => !around.includes(box) && (someoneElses(box) || box.env === 'vendor-hosted'))
      || (kind(to) === 'external-system' && !placed(to));
    return outside ? sealed : undefined;
  };
  /** @param {string} from @param {string} to @param {Record<string, any>} box */
  const callsOut = (from, to, box) => `${label(from)} calls ${label(to)}, an outside service, but its box "${box.id}" says no internet (egress=none): `
    + 'call it from outside the box, or write egress=allowlist';
  for (const { c, index } of conns) {
    // the end that does the reaching: a tool fetches what it reads, an agent is given it
    let [from, to] = [c.from, c.to];
    if (c.kind === 'read') {
      if (!isTool(to)) continue;
      [from, to] = [to, from];
    } else if (c.kind === 'sequence' && !isTool(to)) continue;
    const box = sealedBox(from, to);
    if (box) report('no-internet', callsOut(from, to, box), { connector: index });
  }
  for (const id of ids) {
    const el = /** @type {Record<string, any>} */ (byId.get(id));
    const at = { element: /** @type {number} */ (indexOf.get(id)) };
    const det = isDeterministic(el);
    const needsModel = kindIn(id, REASONING_KINDS) || (kind(id) === 'gate' && gateBy(el) === 'model');
    if (needsModel && !det && !modelsOf(el).length && el.badge === undefined) {
      report('model-stated', `${label(id)} uses a model but does not say which one (write: on <model>)`, at);
    }
    if (kind(id) === 'agent' && !placed(id)) {
      report('environment-stated', `${label(id)} does not say where it runs: put it in a box that does (env sandbox, developer-machine, vendor-hosted, self-hosted, client-device or third-party)`, at);
    }
    if (isTool(id) && typeof el.system === 'string' && byId.has(el.system)) {
      const box = sealedBox(id, el.system);
      if (box) report('no-internet', callsOut(id, el.system, box), at);
    }
    if (det && modelsOf(el).length) {
      report('deterministic-no-model', `${label(id)} is plain code (a hook, a code gate or deterministic=true) but names a model`, at);
    }
    if (isObject(el.loop) && el.loop.until === undefined && el.loop.max === undefined && el.loop.budget === undefined) {
      report('loop-limit', `the loop on "${id}" has no stop condition (until), maximum (max) or budget`, at);
    }
  }

  const rank = (/** @type {string} */ r) => RULES.indexOf(r);
  out.sort((x, y) => rank(x.f.rule) - rank(y.f.rule) || x.group - y.group || x.index - y.index || x.seq - y.seq);
  return out.map((o) => o.f);
}

/**
 * The invoke connectors that fire `unguarded-write`: a write or irreversible
 * call that crosses an environment edge, with no gate at or upstream of the
 * caller along flow connectors, and no blocking or modifying hook on the
 * caller. Renderers use this to draw the gate mark only where it matters.
 *
 * @param {Record<string, any>} model
 * @returns {{ connector: number, from: string, to: string, side: string }[]}
 */
export function unguardedWrites(model) {
  const elements = isObject(model) && Array.isArray(model.elements) ? model.elements.filter(isObject) : [];
  const connectors = isObject(model) && Array.isArray(model.connectors) ? model.connectors : [];
  /** @type {Map<string, Record<string, any>>} */
  const byId = new Map();
  for (const e of elements) if (typeof e.id === 'string' && !byId.has(e.id)) byId.set(e.id, e);
  const kind = (/** @type {string} */ id) => { const e = byId.get(id); return e ? e.kind : undefined; };
  const conns = connectors
    .map((c, index) => ({ c, index }))
    .filter(({ c }) => isObject(c) && byId.has(c.from) && byId.has(c.to) && CONNECTOR_KINDS.includes(c.kind));
  /** Environments around an element. @param {string} id */
  const envChain = (id) => {
    const res = new Set();
    const seen = new Set([id]);
    let cur = /** @type {Record<string, any>} */ (byId.get(id)).in;
    while (cur !== undefined && byId.has(cur) && !seen.has(cur)) {
      seen.add(cur);
      if (kind(cur) === 'environment') res.add(cur);
      cur = /** @type {Record<string, any>} */ (byId.get(cur)).in;
    }
    return res;
  };
  /** The side of an invoke target. @param {string} id */
  const sideOf = (id) => {
    const el = /** @type {Record<string, any>} */ (byId.get(id));
    if (el.side !== undefined) return SIDES.includes(el.side) ? el.side : undefined;
    if (kind(id) !== 'mcp-server') return undefined;
    let best;
    for (const t of byId.values()) {
      if (t.server !== id || !SIDES.includes(t.side) || t.kind !== 'tool') continue;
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
  const hooked = new Set([...byId.values()]
    .filter((e) => e.kind === 'hook' && (e.effect === 'block' || e.effect === 'modify'))
    .map((e) => e.attachedTo));
  /** @param {string} id */
  const guarded = (id) => {
    if (hooked.has(id)) return true;
    const seen = new Set();
    const queue = [id];
    while (queue.length) {
      const n = /** @type {string} */ (queue.shift());
      if (seen.has(n)) continue;
      seen.add(n);
      if (kind(n) === 'gate') return true;
      queue.push(...(backward.get(n) || []));
    }
    return false;
  };
  const res = [];
  for (const { c, index } of conns) {
    if (c.kind !== 'invoke') continue;
    const side = sideOf(c.to);
    if (side !== 'write' && side !== 'irreversible') continue;
    const a = envChain(c.from);
    const b = envChain(c.to);
    const crosses = [...a].some((x) => !b.has(x)) || [...b].some((x) => !a.has(x));
    if (crosses && !guarded(c.from)) res.push({ connector: index, from: c.from, to: c.to, side });
  }
  return res;
}

/**
 * True when any finding is an error (rule `invalid`).
 * @param {Finding[]} findings
 */
export function hasErrors(findings) {
  return findings.some((f) => f.severity === 'error');
}
