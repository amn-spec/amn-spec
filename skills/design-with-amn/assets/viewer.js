/*! amn-notation 0.2.0 | MIT | bundled from src/ by scripts/build.mjs */
(function () {
'use strict';
// ---- src/catalogue.js
const __m4 = (function () {
// @ts-check
/**
 * The AMN v0.2 kind catalogue: the single source of truth for element kinds,
 * text keywords, connector kinds and arrows, enum values and aliases, and the
 * kind families the linter and renderer use. See docs/model.md.
 *
 * @module catalogue
 */

/** Language version written in the `amn` field. */
const AMN_VERSION = '0.2';

/** The notation's full name. "AMN" alone is ambiguous, so use this wherever a diagram leaves the project. */
const AMN_NAME = 'AMN (Agent Modelling Notation)';

/** Public home of the notation. Every exported diagram links here. */
const SITE_URL = 'https://amn-spec.org';

/**
 * Every core element kind with its family, text keyword, and whether it is a
 * container. Family names: actor, capability, context, control, event,
 * environment, model.
 *
 * @type {Record<string, { family: string, keyword: string, container?: boolean }>}
 */
const ELEMENT_KINDS = {
  agent: { family: 'actor', keyword: 'agent' },
  human: { family: 'actor', keyword: 'human' },
  'external-system': { family: 'actor', keyword: 'system' },
  tool: { family: 'capability', keyword: 'tool' },
  'mcp-server': { family: 'capability', keyword: 'mcp' },
  'model-call': { family: 'capability', keyword: 'modelcall' },
  prompt: { family: 'context', keyword: 'prompt' },
  skill: { family: 'context', keyword: 'skill' },
  store: { family: 'context', keyword: 'store' },
  artifact: { family: 'context', keyword: 'artifact' },
  decision: { family: 'control', keyword: 'decision' },
  gate: { family: 'control', keyword: 'gate' },
  hook: { family: 'control', keyword: 'hook' },
  start: { family: 'event', keyword: 'start' },
  end: { family: 'event', keyword: 'end' },
  environment: { family: 'environment', keyword: 'env', container: true },
  gateway: { family: 'model', keyword: 'gateway' },
  model: { family: 'model', keyword: 'model' },
};

/** All core element kind names. */
const CORE_KINDS = Object.keys(ELEMENT_KINDS);

/** Text keyword → kind (`mcp` → `mcp-server`). @type {Record<string, string>} */
const KEYWORD_TO_KIND = Object.fromEntries(
  Object.entries(ELEMENT_KINDS).map(([kind, info]) => [info.keyword, kind]),
);

/** Kind → text keyword (`mcp-server` → `mcp`). @type {Record<string, string>} */
const KIND_TO_KEYWORD = Object.fromEntries(
  Object.entries(ELEMENT_KINDS).map(([kind, info]) => [kind, info.keyword]),
);

/**
 * Keywords that declare an element with the plain `<keyword> <id> ["Label"]
 * <clauses…>` form (not containers, events or models).
 */
const SIMPLE_KEYWORDS = Object.entries(ELEMENT_KINDS)
  .filter(([, info]) => !info.container && info.family !== 'event' && info.keyword !== 'model')
  .map(([, info]) => info.keyword);

// ---------------------------------------------------------------------------
// Families used by the linter and renderer (docs/model.md section 5)

const ACTOR_KINDS = new Set(['agent', 'human', 'external-system']);
/** Kinds that call a model and so must name one (rule model-stated). Gates with `by=model` count too. */
const REASONING_KINDS = new Set(['agent', 'model-call']);
const CAPABILITY_KINDS = new Set(['tool', 'mcp-server', 'model-call']);
const CONTEXT_KINDS = new Set(['prompt', 'skill', 'store', 'artifact']);
const CONTAINER_KINDS = new Set(['environment']);
const CONTROL_KINDS = new Set(['decision', 'gate', 'hook']);
const EVENT_KINDS = new Set(['start', 'end']);
const MODEL_KINDS = new Set(['gateway', 'model']);
/** Flow kinds: events, actors, decisions and gates (plus anything a sequence touches). */
const FLOW_KINDS = new Set([...EVENT_KINDS, ...ACTOR_KINDS, 'decision', 'gate']);

// ---------------------------------------------------------------------------
// Connectors

/** All core connector kinds. */
const CONNECTOR_KINDS = ['sequence', 'delegate', 'invoke', 'read', 'write', 'read-write'];

/** Connector kinds that carry flow (reachability, the upstream walk for gates). */
const FLOW_CONNECTORS = new Set(['sequence', 'delegate']);

/**
 * Arrow token → connector kind. `..>` is `read` or `write` depending on the
 * left node (resolved by the parser); `=>>` is a delegate that does not
 * return (`returns: false`, a handoff).
 */
const ARROWS = {
  '->': 'sequence',
  '=>': 'delegate',
  '=>>': 'delegate',
  '~>': 'invoke',
  '..>': 'read-or-write',
};

/** Connector kind → arrow token, for kinds that have one. */
const KIND_TO_ARROW = {
  sequence: '->',
  delegate: '=>',
  invoke: '~>',
  read: '..>',
  write: '..>',
};

/** Clause keyword → connector kind for ref-list clauses. */
const REF_CLAUSES = {
  reads: 'read',
  writes: 'write',
  readwrites: 'read-write',
};

/** Keywords that start a clause; a line starting with one continues the line before. */
const CLAUSE_KEYWORDS = ['on', 'reads', 'writes', 'readwrites', 'tools', 'loop', 'via'];

// ---------------------------------------------------------------------------
// Enums and aliases

const START_TRIGGERS = ['human', 'a2a', 'mcp', 'parent', 'schedule', 'event', 'api'];
/** Accepted when reading, never written. */
const TRIGGER_ALIASES = { webhook: 'event', spawn: 'parent' };

const END_OUTCOMES = ['returned', 'artifact', 'handoff', 'escalated', 'failed', 'silent'];
/** Accepted when reading, never written. */
const OUTCOME_ALIASES = { result: 'returned' };

const ENV_KINDS = ['developer-machine', 'sandbox', 'vendor-hosted', 'self-hosted', 'client-device'];
/** Accepted when reading, never written. */
const ENV_ALIASES = { client: 'client-device' };

/** Who an environment belongs to. `internal` is the default and is not written. */
const TRUST_LEVELS = ['internal', 'third-party', 'untrusted'];
const SIDES = ['read', 'write', 'irreversible'];
/** What provides a tool: the agent harness, an MCP server, a direct API call, or the team's own code. */
const TOOL_PROVIDERS = ['builtin', 'mcp', 'api', 'custom'];
/** Who decides at a gate: a person (approval), plain code, or a model. */
const GATE_BY = ['human', 'code', 'model'];
/** Lifecycle points a hook can attach to. */
const HOOK_EVENTS = ['session-start', 'user-prompt', 'pre-tool', 'post-tool', 'pre-response', 'stop', 'subagent-stop', 'pre-compact', 'notification'];
/** What a hook does when it fires. */
const HOOK_EFFECTS = ['block', 'modify', 'inject', 'allow', 'log'];
/** Strength of a side effect, for "strongest side" comparisons. */
const SIDE_RANK = { read: 1, write: 2, irreversible: 3 };
/** What can be reached on the internet from inside an environment. */
const EGRESS = ['open', 'allowlist', 'none'];

/** How many approved sites are written on a box before the rest become "+2 more". */
const SITES_SHOWN = 3;

/**
 * An environment's internet access in plain words, for example "no internet"
 * or "internet: only github.com, npm". Empty when `egress` is not stated.
 * @param {Record<string, any>} el
 */
function internetText(el) {
  if (el.egress === 'none') return 'no internet';
  if (el.egress === 'open') return 'open internet';
  if (el.egress !== 'allowlist') return '';
  const sites = typeof el.sites === 'string' ? el.sites.split(',').map((s) => s.trim()).filter(Boolean) : [];
  if (!sites.length) return 'internet: approved sites only';
  const more = sites.length - SITES_SHOWN;
  return `internet: only ${sites.slice(0, SITES_SHOWN).join(', ')}${more > 0 ? ` +${more} more` : ''}`;
}

const STORE_SCOPES = ['turn', 'session', 'user', 'project', 'shared'];
/** What a store holds. `memory` and `knowledge` get their own glyph; the rest are a plain cylinder. */
const STORE_TYPES = ['memory', 'knowledge', 'database', 'files'];
/** What a tool does, where it matters for review. Absent means an ordinary tool. */
const TOOL_TYPES = ['code', 'computer'];
/** `type` → glyph for stores and tools that have one. */
const TYPE_GLYPHS = {
  store: { memory: 'bookmark', knowledge: 'magnifier' },
  tool: { code: 'terminal', computer: 'pointer' },
};
/** Kinds that can carry `untrusted: true`: the places text written by outsiders gets in. */
const UNTRUSTED_KINDS = new Set(['start', 'tool', 'mcp-server', 'store', 'external-system']);

/** Kinds that can carry a cap on turns (`maxTurns`) and on spend (`budget`). */
const CAP_KINDS = new Set(['agent', 'environment']);

/**
 * The caps written on an agent, for example "max 20 turns · 200k tokens".
 * On an environment they cover everything that runs inside, so they end "in total".
 * @param {Record<string, any>} el
 */
function capText(el) {
  if (!CAP_KINDS.has(el.kind)) return '';
  const parts = [];
  if (el.maxTurns != null) parts.push(`${el.maxTurns} turn${el.maxTurns === 1 ? '' : 's'}`);
  if (el.budget != null && el.budget !== '') parts.push(String(el.budget));
  if (!parts.length) return '';
  return `max ${parts.join(' · ')}${el.kind === 'environment' ? ' in total' : ''}`;
}

/** What an agent says about its job, in reading order: the field and the word drawn beside it. An end can carry `gives` too. */
const BRIEF_FIELDS = [['gets', 'Gets'], ['does', 'Does'], ['gives', 'Gives']];
/** Which of those fields each kind can carry. @type {Record<string, string[]>} */
const BRIEF_KINDS = { agent: ['gets', 'does', 'gives'], end: ['gives'] };

/**
 * The lines an agent or an end writes about itself, as [word, text] pairs.
 * @param {Record<string, any>} el
 * @returns {[string, string][]}
 */
function briefOf(el) {
  const own = Object.prototype.hasOwnProperty.call(BRIEF_KINDS, el.kind) ? BRIEF_KINDS[el.kind] : [];
  return /** @type {[string, string][]} */ (BRIEF_FIELDS
    .filter(([f]) => own.includes(f) && typeof el[f] === 'string' && el[f].trim())
    .map(([f, word]) => [word, el[f].trim()]));
}

/** How much of its own context a caller passes to the agent it delegates to. */
const CONTEXT_MODES = ['full', 'brief'];
/** Connector kinds that can carry `order`, the caller's intended order (a sequence only beside numbered calls). */
const ORDER_KINDS = new Set(['sequence', 'delegate', 'invoke']);
const MODEL_HOSTING = ['vendor-api', 'cloud-marketplace', 'local'];
const STEP_STATUSES = ['ok', 'error', 'retried', 'skipped'];

/** The lint rules, in report order. `invalid` is the only error. */
const RULES = [
  'invalid', 'flow-complete', 'return-stated', 'gate-reject-path', 'unguarded-write', 'direct-store-write',
  'tool-side-effect', 'tool-provider', 'model-stated', 'environment-stated', 'no-internet', 'deterministic-no-model', 'loop-limit',
];

// ---------------------------------------------------------------------------
// Helpers

/**
 * Resolve a core kind name or text keyword to the core kind name.
 * @param {unknown} name e.g. `store` or `mcp`
 * @returns {string | undefined}
 */
function coreKind(name) {
  if (typeof name !== 'string') return undefined;
  if (Object.prototype.hasOwnProperty.call(ELEMENT_KINDS, name)) return name;
  if (Object.prototype.hasOwnProperty.call(KEYWORD_TO_KIND, name)) return KEYWORD_TO_KIND[name];
  return undefined;
}

/**
 * The core kind of an element, or undefined when it has none.
 * @param {{ kind?: unknown } | undefined | null} element
 * @returns {string | undefined}
 */
function effectiveKind(element) {
  if (!element) return undefined;
  const k = element.kind;
  return typeof k === 'string' && Object.prototype.hasOwnProperty.call(ELEMENT_KINDS, k) ? k : undefined;
}

/**
 * Family of an element or kind name (actor, capability, context, control,
 * event, environment, model).
 * @param {string | { kind?: unknown }} elementOrKind
 * @returns {string | undefined}
 */
function familyOf(elementOrKind) {
  const kind = typeof elementOrKind === 'string' ? coreKind(elementOrKind) : effectiveKind(elementOrKind);
  return kind ? ELEMENT_KINDS[kind].family : undefined;
}

/** @param {string | undefined} kind @returns {boolean} */
function isContainerKind(kind) {
  return !!kind && CONTAINER_KINDS.has(kind);
}

/**
 * The models an element names in `model` (a string or a list), as a list.
 * @param {{ model?: unknown } | undefined | null} element
 * @returns {string[]}
 */
function modelsOf(element) {
  if (!element) return [];
  const m = element.model;
  if (typeof m === 'string') return [m];
  if (Array.isArray(m)) return m.filter((x) => typeof x === 'string');
  return [];
}

/**
 * Where each gateway is drawn: in the model layer, or, when every model behind
 * it runs inside one environment, with those models in that environment.
 * `home` is that environment's id (null: the model layer). `runsIn` is the
 * environment the gateway is declared in, when it is drawn somewhere else.
 * @param {any[]} elements
 * @returns {Map<string, { home: string|null, runsIn: any }>}
 */
function gatewayPlaces(elements) {
  const byId = new Map(elements.map((e) => [e.id, e]));
  const envOf = (/** @type {any} */ e) => {
    const p = e.in != null ? byId.get(e.in) : null;
    return p && isContainerKind(effectiveKind(p)) ? p.id : null;
  };
  const out = new Map();
  for (const g of elements) {
    if (effectiveKind(g) !== 'gateway') continue;
    const homes = new Set(elements.filter((m) => effectiveKind(m) === 'model' && m.gateway === g.id).map(envOf));
    const home = homes.size === 1 ? [...homes][0] : null;
    const env = envOf(g);
    out.set(g.id, { home, runsIn: env != null && env !== home ? byId.get(env) : null });
  }
  return out;
}

/**
 * True for elements that are plain code, not a model: hooks, gates decided by
 * code, and anything marked `deterministic: true`.
 * @param {{ kind?: unknown, by?: unknown, deterministic?: unknown } | undefined | null} element
 */
function isDeterministic(element) {
  if (!element) return false;
  const k = effectiveKind(element);
  return k === 'hook' || (k === 'gate' && element.by === 'code') || element.deterministic === true;
}

/** Gate decider, defaulting to a person. @param {{ by?: unknown }} element */
function gateBy(element) {
  return typeof element.by === 'string' && GATE_BY.includes(element.by) ? element.by : 'human';
}

const KIND_GLYPHS = {
  agent: 'spark',
  human: 'person',
  'external-system': 'gear',
  tool: 'wrench',
  'mcp-server': 'plug',
  'model-call': 'chip',
  prompt: 'slash',
  skill: 'book',
  store: null,
  artifact: 'lines',
  decision: null,
  hook: 'hook',
  gateway: 'passage',
  model: null,
};

/** Gate `by` → glyph. */
const GATE_GLYPHS = { human: 'person', code: 'shield', model: 'spark' };

/** Trigger → glyph for start events. */
const TRIGGER_GLYPHS = {
  human: 'person',
  a2a: 'a2a',
  mcp: 'plug',
  parent: 'spawn',
  schedule: 'clock',
  event: 'envelope',
  api: 'braces',
};

/** End outcome → glyph (`null` = no glyph). */
const OUTCOME_GLYPHS = {
  returned: 'back',
  artifact: 'page',
  handoff: 'dbl',
  escalated: 'person',
  failed: 'cross',
  silent: null,
};

/** Environment `env` → glyph on the name tab. A third-party place with no `env` gets a lock. */
const ENV_GLYPHS = {
  'developer-machine': 'laptop',
  sandbox: 'sandbox',
  'vendor-hosted': 'cloud',
  'self-hosted': 'server',
  'client-device': 'window',
};

/**
 * Glyph name drawn inside an element's shape, or `null` when the element has
 * no glyph (decision, model, silent end, unknown kinds). Events, gates and
 * environments pick their glyph from `trigger`, `outcome`, `by` or `env`
 * (aliases accepted).
 *
 * @param {{ kind?: unknown, trigger?: unknown, outcome?: unknown, env?: unknown, by?: unknown, trust?: unknown, type?: unknown }} element
 * @returns {string | null}
 */
function glyphFor(element) {
  const kind = effectiveKind(element);
  if (!kind) return null;
  const str = (/** @type {unknown} */ v) => (typeof v === 'string' ? v : '');
  if (kind === 'start') {
    const t = str(element.trigger);
    const trigger = /** @type {Record<string,string>} */ (TRIGGER_ALIASES)[t] || t;
    return /** @type {Record<string,string>} */ (TRIGGER_GLYPHS)[trigger] || null;
  }
  if (kind === 'end') {
    const o = str(element.outcome);
    const outcome = /** @type {Record<string,string>} */ (OUTCOME_ALIASES)[o] || o;
    const glyph = /** @type {Record<string,string|null>} */ (OUTCOME_GLYPHS)[outcome];
    return glyph === undefined ? null : glyph;
  }
  if (kind === 'gate') return /** @type {Record<string,string>} */ (GATE_GLYPHS)[gateBy(element)];
  if (kind === 'environment') {
    const e = str(element.env);
    const env = /** @type {Record<string,string>} */ (ENV_ALIASES)[e] || e;
    return /** @type {Record<string,string>} */ (ENV_GLYPHS)[env] || 'lock';
  }
  if (kind === 'store' || kind === 'tool') {
    const byType = /** @type {Record<string,string>} */ (TYPE_GLYPHS[kind])[str(element.type)];
    if (byType) return byType;
  }
  const glyph = /** @type {Record<string,string|null>} */ (KIND_GLYPHS)[kind];
  return glyph === undefined ? null : glyph;
}

return { AMN_VERSION: AMN_VERSION, AMN_NAME: AMN_NAME, SITE_URL: SITE_URL, ELEMENT_KINDS: ELEMENT_KINDS, CORE_KINDS: CORE_KINDS, KEYWORD_TO_KIND: KEYWORD_TO_KIND, KIND_TO_KEYWORD: KIND_TO_KEYWORD, SIMPLE_KEYWORDS: SIMPLE_KEYWORDS, ACTOR_KINDS: ACTOR_KINDS, REASONING_KINDS: REASONING_KINDS, CAPABILITY_KINDS: CAPABILITY_KINDS, CONTEXT_KINDS: CONTEXT_KINDS, CONTAINER_KINDS: CONTAINER_KINDS, CONTROL_KINDS: CONTROL_KINDS, EVENT_KINDS: EVENT_KINDS, MODEL_KINDS: MODEL_KINDS, FLOW_KINDS: FLOW_KINDS, CONNECTOR_KINDS: CONNECTOR_KINDS, FLOW_CONNECTORS: FLOW_CONNECTORS, ARROWS: ARROWS, KIND_TO_ARROW: KIND_TO_ARROW, REF_CLAUSES: REF_CLAUSES, CLAUSE_KEYWORDS: CLAUSE_KEYWORDS, START_TRIGGERS: START_TRIGGERS, TRIGGER_ALIASES: TRIGGER_ALIASES, END_OUTCOMES: END_OUTCOMES, OUTCOME_ALIASES: OUTCOME_ALIASES, ENV_KINDS: ENV_KINDS, ENV_ALIASES: ENV_ALIASES, TRUST_LEVELS: TRUST_LEVELS, SIDES: SIDES, TOOL_PROVIDERS: TOOL_PROVIDERS, GATE_BY: GATE_BY, HOOK_EVENTS: HOOK_EVENTS, HOOK_EFFECTS: HOOK_EFFECTS, SIDE_RANK: SIDE_RANK, EGRESS: EGRESS, internetText: internetText, STORE_SCOPES: STORE_SCOPES, STORE_TYPES: STORE_TYPES, TOOL_TYPES: TOOL_TYPES, TYPE_GLYPHS: TYPE_GLYPHS, UNTRUSTED_KINDS: UNTRUSTED_KINDS, CAP_KINDS: CAP_KINDS, capText: capText, BRIEF_FIELDS: BRIEF_FIELDS, BRIEF_KINDS: BRIEF_KINDS, briefOf: briefOf, CONTEXT_MODES: CONTEXT_MODES, ORDER_KINDS: ORDER_KINDS, MODEL_HOSTING: MODEL_HOSTING, STEP_STATUSES: STEP_STATUSES, RULES: RULES, coreKind: coreKind, effectiveKind: effectiveKind, familyOf: familyOf, isContainerKind: isContainerKind, modelsOf: modelsOf, gatewayPlaces: gatewayPlaces, isDeterministic: isDeterministic, gateBy: gateBy, GATE_GLYPHS: GATE_GLYPHS, TRIGGER_GLYPHS: TRIGGER_GLYPHS, OUTCOME_GLYPHS: OUTCOME_GLYPHS, ENV_GLYPHS: ENV_GLYPHS, glyphFor: glyphFor };
})();

// ---- src/render/kinds.js
const __m5 = (function () {
// Kind tables used by the renderer, derived from the shared catalogue.
const ELEMENT_KINDS = __m4.ELEMENT_KINDS;

const FAMILY = Object.fromEntries(Object.entries(ELEMENT_KINDS).map(([k, v]) => [k, v.family]));


const CONTAINER_KINDS = new Set(['environment']);
const ACTOR_KINDS = new Set(['agent', 'human', 'external-system']);
const REASONING_KINDS = new Set(['agent', 'model-call']);
const CONTEXT_KINDS = new Set(['prompt', 'skill', 'store', 'artifact']);
const CAPABILITY_KINDS = new Set(['tool', 'mcp-server', 'model-call']);
const EVENT_KINDS = new Set(['start', 'end']);
const CONTROL_KINDS = new Set(['decision', 'gate', 'hook']);
const MODEL_KINDS = new Set(['gateway', 'model']);
// Render-time line kinds that carry flow ('handoff' is a delegate that does not return).
const FLOW_CONNECTORS = new Set(['sequence', 'delegate', 'handoff']);

/** Resolve an element's drawing kind; unknown kinds are drawn as agents. */
function coreKind(el) {
  const k = el && el.kind;
  if (FAMILY[k]) return k;
  return 'agent';
}

function familyOf(el) {
  return FAMILY[coreKind(el)];
}

return { FAMILY: FAMILY, CONTAINER_KINDS: CONTAINER_KINDS, ACTOR_KINDS: ACTOR_KINDS, REASONING_KINDS: REASONING_KINDS, CONTEXT_KINDS: CONTEXT_KINDS, CAPABILITY_KINDS: CAPABILITY_KINDS, EVENT_KINDS: EVENT_KINDS, CONTROL_KINDS: CONTROL_KINDS, MODEL_KINDS: MODEL_KINDS, FLOW_CONNECTORS: FLOW_CONNECTORS, coreKind: coreKind, familyOf: familyOf };
})();

// ---- src/render/glyphs.js
const __m6 = (function () {
// AMN glyphs and family shapes, ported from tools/generator/prims.py.
// Everything is outline-only and drawn with currentColor so it themes and
// prints in greyscale. Glyphs are drawn in a 16-unit box centred on 0,0.

/** Format a number compactly (at most 2 decimals), like Python's :g. */
function f(n) {
  const r = Math.round(n * 100) / 100;
  return Object.is(r, -0) ? '0' : String(r);
}

const SPARK = 'M0 -8C.9 -2.6 2.6 -.9 8 0C2.6 .9 .9 2.6 0 8C-.9 2.6 -2.6 .9 -8 0C-2.6 -.9 -.9 -2.6 0 -8Z';
const PERSON = '<circle cx="0" cy="-3.6" r="3.2"/><path d="M-6.5 7.5C-6.5 2.6 -3.4 .9 0 .9S6.5 2.6 6.5 7.5"/>';

function gear() {
  let s = '<circle cx="0" cy="0" r="2.4"/><circle cx="0" cy="0" r="5.4"/>';
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    s += `<path d="M${(5.4 * Math.cos(a)).toFixed(2)} ${(5.4 * Math.sin(a)).toFixed(2)}L${(7.8 * Math.cos(a)).toFixed(2)} ${(7.8 * Math.sin(a)).toFixed(2)}"/>`;
  }
  return s;
}

const GLYPHS = {
  spark: `<path d="${SPARK}"/>`,
  hub: '<circle cx="0" cy="0" r="2.6"/><circle cx="-5.6" cy="-4.6" r="2"/><circle cx="5.6" cy="-4.6" r="2"/><circle cx="0" cy="6.2" r="2"/>' +
    '<path d="M-2 -1.6L-4.1 -3.4M2 -1.6L4.1 -3.4M0 2.6V4.2"/>',
  person: PERSON,
  gear: gear(),
  wrench: '<path d="M6.6 -6.6A4.6 4.6 0 0 0 .8 -.9L-6.2 6.1A1.5 1.5 0 0 0 -4.1 8.2L2.9 1.2A4.6 4.6 0 0 0 8.6 -4.6L5.7 -1.7L3.2 -2.2L2.7 -4.7Z"/>',
  plug: '<path d="M-3 -8V-4M3 -8V-4M-6 -4H6V-1A6 6 0 0 1 -6 -1Z M0 5V8"/>',
  book: '<path d="M0 -5C-2 -6.6 -5 -7 -8 -6.5V6C-5 5.5 -2 6 0 7.5C2 6 5 5.5 8 6V-6.5C5 -7 2 -6.6 0 -5ZM0 -5V7.5"/>',
  terminal: '<path d="M-7 -5L-1.5 0L-7 5M0.5 6H7.5"/>',
  magnifier: '<circle cx="-1.6" cy="-1.6" r="5.2"/><path d="M2.3 2.3L7.5 7.5"/>',
  chip: '<rect x="-5" y="-5" width="10" height="10" rx="1.5"/><rect x="-1.8" y="-1.8" width="3.6" height="3.6"/>' +
    '<path d="M-2 -5V-8M2 -5V-8M-2 5V8M2 5V8M-5 -2H-8M-5 2H-8M5 -2H8M5 2H8"/>',
  slash: '<path d="M-6 -4L-2 0L-6 4M5 -7L0 7"/>',
  list: '<circle class="gf" cx="-5.5" cy="-4.5" r="1.3"/><circle class="gf" cx="-5.5" cy="0" r="1.3"/><circle class="gf" cx="-5.5" cy="4.5" r="1.3"/>' +
    '<path d="M-2 -4.5H6.5M-2 0H6.5M-2 4.5H4"/>',
  clock: '<circle cx="0" cy="0" r="7"/><path d="M0 -4V0L3 2"/>',
  lines: '<path d="M-5 -4H5M-5 0H5M-5 4H2"/>',
  frame: '<path d="M-4 -8H-7.5V8H-4M4 -8H7.5V8H4"/><circle class="gf" cx="-2.5" cy="0" r="1.2"/><circle class="gf" cx="0" cy="0" r="1.2"/><circle class="gf" cx="2.5" cy="0" r="1.2"/>',
  plus: '<path d="M0 -6.5V6.5M-6.5 0H6.5"/>',
  check: '<path d="M-6 0L-2 4.5L6 -4.5"/>',
  shield: '<path d="M0 -8L7 -5.2V-.5C7 4 4 6.8 0 8C-4 6.8 -7 4 -7 -.5V-5.2Z"/>',
  loop: '<path d="M6.4 -1.5A6.6 6.6 0 1 0 5.8 3.6"/><path d="M7.2 -6.4L6.4 -1.5L1.8 -2.9"/>',
  lock: '<rect x="-5.5" y="-1" width="11" height="8.5" rx="1.6"/><path d="M-3.2 -1V-3.8A3.2 3.2 0 0 1 3.2 -3.8V-1"/>',
  a2a: `<path transform="translate(-3.6 -3.4) scale(.55)" d="${SPARK}"/><path transform="translate(3.6 3.4) scale(.55)" d="${SPARK}"/><path d="M-.6 .6L.6 -.6"/>`,
  spawn: `<path transform="translate(0 -3.8) scale(.52)" d="${SPARK}"/><path d="M0 2.6V8M-3 5L0 8L3 5"/>`,
  envelope: '<rect x="-7.5" y="-5.5" width="15" height="11" rx="1.4"/><path d="M-7.5 -4.5L0 1.2L7.5 -4.5"/>',
  braces: '<path d="M-3 -7.5C-5.2 -7.5 -5 -5.5 -5 -3.5C-5 -1.5 -5.5 0 -7.5 0C-5.5 0 -5 1.5 -5 3.5C-5 5.5 -5.2 7.5 -3 7.5' +
    'M3 -7.5C5.2 -7.5 5 -5.5 5 -3.5C5 -1.5 5.5 0 7.5 0C5.5 0 5 1.5 5 3.5C5 5.5 5.2 7.5 3 7.5"/>',
  back: '<path d="M6.5 6V1.5A4 4 0 0 0 2.5 -2.5H-6.5M-2.5 -6.5L-6.5 -2.5L-2.5 1.5"/>',
  page: '<path d="M-5 -7.5H2L6 -3.5V7.5H-5ZM2 -7.5V-3.5H6"/>',
  dbl: '<path d="M-7.5 0H5M-2.5 -5L2.5 0L-2.5 5M2.5 -5L7.5 0L2.5 5"/>',
  cross: '<path d="M-5.5 -5.5L5.5 5.5M5.5 -5.5L-5.5 5.5"/>',
  laptop: '<rect x="-6" y="-6.5" width="12" height="9" rx="1.2"/><path d="M-8.5 4.5H8.5L7.3 6.8H-7.3Z"/>',
  sandbox: '<path d="M-1 -8L5.5 -4.5V3L-1 6.5L-7.5 3V-4.5ZM-7.5 -4.5L-1 -1L5.5 -4.5M-1 -1V6.5"/>' +
    '<rect class="gp" x="2.6" y="2.4" width="6" height="5" rx="1"/><path d="M3.9 2.4V1A1.7 1.7 0 0 1 7.3 1V2.4"/>',
  cloud: '<path d="M-4.6 5.5H5A3.6 3.6 0 0 0 5.6 -1.6A5.3 5.3 0 0 0 -4.6 -2.4A4 4 0 0 0 -4.6 5.5Z"/>',
  server: '<rect x="-7" y="-7" width="14" height="6" rx="1.2"/><rect x="-7" y="1" width="14" height="6" rx="1.2"/>' +
    '<circle class="gf" cx="4" cy="-4" r="1"/><circle class="gf" cx="4" cy="4" r="1"/>',
  window: '<rect x="-7.5" y="-6.5" width="15" height="13" rx="1.6"/><path d="M-7.5 -2.5H7.5"/>' +
    '<circle class="gf" cx="-5" cy="-4.5" r=".8"/><circle class="gf" cx="-2.6" cy="-4.5" r=".8"/>',
  layers: '<path d="M-7.5 -2L0 -6L7.5 -2L0 2ZM-7.5 2L0 6L7.5 2"/>',
  branch: '<path d="M-7.5 0H-2.5M-2.5 0L4 -5.5M-2.5 0H4.5M-2.5 0L4 5.5"/><circle cx="6" cy="-5.5" r="1.6"/><circle cx="6.5" cy="0" r="1.6"/><circle cx="6" cy="5.5" r="1.6"/>',
  bolt: '<path d="M2 -8L-4.5 1H0L-2 8L4.5 -1H0Z"/>',
  bookmark: '<path d="M-5 -8H5V8L0 3.8L-5 8Z"/>',
  pointer: '<path d="M-2 4H-7A1 1 0 0 1 -8 3V-6A1 1 0 0 1 -7 -7H7A1 1 0 0 1 8 -6V-1"/>' +
    '<path d="M0.5 -2.5L8 4L4.6 4.6L6.4 8L4.8 8.8L3 5.4L0.5 7.5Z"/>',
  hook: '<circle cx="2.5" cy="-6" r="2"/><path d="M2.5 -4V2.5A4.5 4.5 0 0 1 -6.5 2.5V-1.5M-6.5 -1.5L-4 1"/>',
  passage: '<path d="M-3.5 -8V-3M-3.5 3V8M3.5 -8V-3M3.5 3V8M-8 0H7.5M4.8 -2.8L7.6 0L4.8 2.8"/>',
  none: '',
};

/** A glyph centred on cx,cy at the given size. */
function glyph(name, cx, cy, size = 16, sw = 1.75) {
  const body = GLYPHS[name];
  if (!body) return '';
  const s = size / 16;
  return `<g transform="translate(${f(cx)} ${f(cy)}) scale(${Number(s.toFixed(4))})" fill="none" stroke="currentColor" ` +
    `stroke-width="${Number((sw / s).toPrecision(3))}" stroke-linecap="round" stroke-linejoin="round">${body}</g>`;
}

// ---------- glyph choice per kind ----------
const KIND_GLYPH = {
  agent: 'spark', human: 'person', 'external-system': 'gear',
  tool: 'wrench', 'mcp-server': 'plug', 'model-call': 'chip',
  prompt: 'slash', skill: 'book', store: 'none', artifact: 'lines',
  decision: 'none', gate: 'person', gateway: 'passage', model: 'layers', hook: 'hook',
};
const START_GLYPH = { human: 'person', a2a: 'a2a', mcp: 'plug', parent: 'spawn', spawn: 'spawn', schedule: 'clock',
  event: 'envelope', webhook: 'envelope', api: 'braces' };
const END_GLYPH = { returned: 'back', result: 'back', artifact: 'page', handoff: 'dbl', escalated: 'person',
  failed: 'cross', silent: 'none' };
const ENV_GLYPH = { 'developer-machine': 'laptop', sandbox: 'sandbox', 'vendor-hosted': 'cloud',
  'self-hosted': 'server', 'client-device': 'window', client: 'window' };

// ---------- shapes, given a bounding box ----------
function attrs(cls, sw, dash, extra = '') {
  const d = dash ? ` stroke-dasharray="${dash}"` : '';
  return `class="sh ${cls}" stroke="currentColor" stroke-width="${f(sw)}" stroke-linejoin="round"${d}${extra}`;
}

function pts(...ps) {
  return ps.map(([x, y]) => `${f(x)},${f(y)}`).join(' ');
}

function rrect(x, y, w, h, cls, sw = 2, r = null, dash = null) {
  const rr = r == null ? h * 0.26 : r;
  return `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(rr)}" ${attrs(cls, sw, dash)}/>`;
}

function hexa(x, y, w, h, cls, sw = 2, dash = null) {
  const i = h * 0.34;
  return `<polygon points="${pts([x + i, y], [x + w - i, y], [x + w, y + h / 2], [x + w - i, y + h], [x + i, y + h], [x, y + h / 2])}" ${attrs(cls, sw, dash)}/>`;
}

function docPath(x, y, w, h, fold = false) {
  const b = y + h;
  const c = Math.min(w, h) * 0.24;
  const top = fold ? `M${f(x)} ${f(y)}H${f(x + w - c)}L${f(x + w)} ${f(y + c)}` : `M${f(x)} ${f(y)}H${f(x + w)}`;
  const d = top + `V${f(b - 3)}C${f(x + w * 0.78)} ${f(b - 9)} ${f(x + w * 0.55)} ${f(b + 3.5)} ${f(x + w * 0.3)} ${f(b - 1.5)}` +
    `C${f(x + w * 0.18)} ${f(b - 4)} ${f(x + w * 0.08)} ${f(b - 3.5)} ${f(x)} ${f(b - 1)}Z`;
  return [d, fold ? `M${f(x + w - c)} ${f(y)}V${f(y + c)}H${f(x + w)}` : ''];
}

function doc(x, y, w, h, cls, sw = 2, fold = false, dash = null) {
  const [d, fd] = docPath(x, y, w, h, fold);
  let s = `<path d="${d}" ${attrs(cls, sw, dash)}/>`;
  if (fd) s += `<path d="${fd}" fill="none" stroke="currentColor" stroke-width="${f(sw)}" stroke-linejoin="round"/>`;
  return s;
}

function cyl(x, y, w, h, cls, sw = 2, dash = null) {
  const ry = Math.max(3, h * 0.13);
  const rx = w / 2;
  return `<path d="M${f(x)} ${f(y + ry)}V${f(y + h - ry)}A${f(rx)} ${f(ry)} 0 0 0 ${f(x + w)} ${f(y + h - ry)}V${f(y + ry)}" ${attrs(cls, sw, dash)}/>` +
    `<ellipse cx="${f(x + rx)}" cy="${f(y + ry)}" rx="${f(rx)}" ry="${f(ry)}" ${attrs(cls, sw, dash)}/>`;
}

function diamond(x, y, w, h, cls, sw = 2, dash = null) {
  return `<polygon points="${pts([x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2])}" ${attrs(cls, sw, dash)}/>`;
}

function octa(x, y, w, h, cls, sw = 2, dash = null) {
  const c = Math.min(w, h) * 0.29;
  return `<polygon points="${pts([x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c], [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c])}" ${attrs(cls, sw, dash)}/>`;
}

/** Hook: a square-cornered block with a notch on the left, where it attaches. */
function hookBox(x, y, w, h, cls, sw = 2, dash = null) {
  const n = Math.min(9, h * 0.2), my = y + h / 2;
  return `<polygon points="${pts([x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, my + n], [x + n, my], [x, my - n])}" ${attrs(cls, sw, dash)}/>`;
}

/** Deterministic mark: a solid square on the top-left corner (code, not a model). */
function detMark(x, y, s = 9) {
  return `<rect class="amn-det" x="${f(x - s / 2)}" y="${f(y - s / 2)}" width="${f(s)}" height="${f(s)}" fill="currentColor"/>`;
}

/** Untrusted input mark: a warning triangle where text written by outsiders gets in. */
function warnMark(cx, cy, s = 20) {
  const k = s / 20;
  const at = (dx, dy) => `${f(cx + dx * k)} ${f(cy + dy * k)}`;
  return `<g class="amn-untrusted"><path d="M${at(0, -9)}L${at(10, 8)}H${f(cx - 10 * k)}Z" class="paper" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>` +
    `<path d="M${at(0, -3)}V${f(cy + 2.4 * k)}M${at(0, 5.3)}V${f(cy + 5.4 * k)}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></g>`;
}

function slab(x, y, w, h, cls, sw = 2, dash = null) {
  const s = h * 0.42;
  return `<polygon points="${pts([x + s, y], [x + w, y], [x + w - s, y + h], [x, y + h])}" ${attrs(cls, sw, dash)}/>`;
}

/** Event circle: start thin, intermediate double, end thick. */
function circleEvent(cx, cy, r, kind, cls = 'f-event', dash = null) {
  if (kind === 'start') return `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" ${attrs(cls, 1.6, dash)}/>`;
  if (kind === 'end') return `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r - 1.5)}" ${attrs(cls, 4.2, dash)}/>`;
  return `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" ${attrs(cls, 1.5, dash)}/>` +
    `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r - 3.4)}" fill="none" stroke="currentColor" stroke-width="1.5"/>`;
}

const FAMILY_CLASS = { actor: 'f-actor', capability: 'f-cap', context: 'f-ctx', control: 'f-ctl', event: 'f-event',
  boundary: 'f-bnd', environment: 'f-env', model: 'f-model' };

// ---------- text measurement (approximate, Inter-like metrics) ----------
const NARROW = new Set("iljt.,:;'|!`()[]{} I".split(''));
const MID = new Set('frJ-"/\\*'.split(''));
const WIDE = new Set('mwMW@%&'.split(''));

/** Approximate rendered width of a string in px. */
function textWidth(s, size = 13, bold = false) {
  let w = 0;
  for (const ch of String(s)) {
    let e;
    if (NARROW.has(ch)) e = 0.29;
    else if (MID.has(ch)) e = 0.39;
    else if (WIDE.has(ch)) e = 0.86;
    else if (ch >= 'A' && ch <= 'Z') e = 0.66;
    else if (ch >= '0' && ch <= '9') e = 0.58;
    else if (ch.charCodeAt(0) > 0x2000) e = 0.9;
    else e = 0.56;
    w += e;
  }
  return w * size * (bold ? 1.05 : 1);
}

/** Wrap text into lines of at most `max` px. Breaks at spaces and after commas. */
function wrapText(s, max, size = 13, bold = false) {
  const words = String(s).split(/ +/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (cur && textWidth(t, size, bold) > max) {
      lines.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** A caller's intended order, on the line: a number in an open circle. The numbers of a recorded run are filled. */
function orderMark(x, y, n) {
  const t = String(n);
  const w = Math.max(18, textWidth(t, 11, true) + 10);
  return `<g class="amn-order" data-order="${esc(t)}"><rect x="${f(x - w / 2)}" y="${f(y - 9)}" width="${f(w)}" height="18" rx="9" class="paper" stroke="currentColor" stroke-width="1.5"/>` +
    `<text x="${f(x)}" y="${f(y + 4)}" text-anchor="middle" class="card">${esc(t)}</text></g>`;
}

return { f: f, GLYPHS: GLYPHS, glyph: glyph, KIND_GLYPH: KIND_GLYPH, START_GLYPH: START_GLYPH, END_GLYPH: END_GLYPH, ENV_GLYPH: ENV_GLYPH, pts: pts, rrect: rrect, hexa: hexa, docPath: docPath, doc: doc, cyl: cyl, diamond: diamond, octa: octa, hookBox: hookBox, detMark: detMark, warnMark: warnMark, slab: slab, circleEvent: circleEvent, FAMILY_CLASS: FAMILY_CLASS, textWidth: textWidth, wrapText: wrapText, esc: esc, orderMark: orderMark };
})();

// ---- src/render/collapse.js
const __m3 = (function () {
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

const isDeterministic = __m4.isDeterministic; const modelsOf = __m4.modelsOf;
const FLOW_CONNECTORS = __m5.FLOW_CONNECTORS; const coreKind = __m5.coreKind;
const textWidth = __m6.textWidth; const wrapText = __m6.wrapText;

const ROW_KINDS = new Set(['prompt', 'skill', 'store', 'tool', 'hook']);
const KIND_RANK = { prompt: 0, skill: 1, store: 2, tool: 3, hook: 4 };
const TARGET_KINDS = new Set(['read', 'write', 'read-write']);
const DIRECTION = { read: '←', write: '→', 'read-write': '↔' };

const LINE_H = 15, PAD_Y = 7;
const TEXT_X = 46, SIDE_PAD = 12, SUB_GAP = 14;
const MAX_TEXT = 320; // wrap a name longer than this
const MAX_ROW = 400; // put the small text under the name when the row would be wider
const ROW_MARK = 22; // room for one mark (order or step number, warning, lock) after the name

/** When a diagram has more than this, the collapsed view is usually easier to read. */
const BIG = { elements: 30, skills: 4, subagents: 4 };

/** Why a model counts as big, in words, or '' when it does not. */
function bigReason(model) {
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
function collapse(els, cons, { sub, label, steps, elementSteps, order }) {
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
function placeRows(rows, top) {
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
const rowLineY = (r, i) => r.y + PAD_Y / 2 + LINE_H * i + 11.5;
const ROW_TEXT_X = TEXT_X;
const ROW_ICON = { x: 12, w: 26, h: 16 };
const ROW_SIDE = SIDE_PAD;

return { ROW_MARK: ROW_MARK, BIG: BIG, bigReason: bigReason, collapse: collapse, placeRows: placeRows, rowLineY: rowLineY, ROW_TEXT_X: ROW_TEXT_X, ROW_ICON: ROW_ICON, ROW_SIDE: ROW_SIDE };
})();

// ---- src/lint.js
const __m8 = (function () {
// @ts-check
/**
 * The AMN linter: one structural rule, `invalid` (an error), and twelve named
 * warnings, exactly as docs/model.md section 5 defines them.
 *
 * @module lint
 */

const TOOL_PROVIDERS = __m4.TOOL_PROVIDERS; const AMN_VERSION = __m4.AMN_VERSION; const CORE_KINDS = __m4.CORE_KINDS; const CONNECTOR_KINDS = __m4.CONNECTOR_KINDS; const ACTOR_KINDS = __m4.ACTOR_KINDS; const REASONING_KINDS = __m4.REASONING_KINDS; const CAPABILITY_KINDS = __m4.CAPABILITY_KINDS; const CONTEXT_KINDS = __m4.CONTEXT_KINDS; const CONTAINER_KINDS = __m4.CONTAINER_KINDS; const FLOW_KINDS = __m4.FLOW_KINDS; const FLOW_CONNECTORS = __m4.FLOW_CONNECTORS; const START_TRIGGERS = __m4.START_TRIGGERS; const END_OUTCOMES = __m4.END_OUTCOMES; const ENV_KINDS = __m4.ENV_KINDS; const EGRESS = __m4.EGRESS; const TRUST_LEVELS = __m4.TRUST_LEVELS; const STORE_SCOPES = __m4.STORE_SCOPES; const STORE_TYPES = __m4.STORE_TYPES; const TOOL_TYPES = __m4.TOOL_TYPES; const GATE_BY = __m4.GATE_BY; const CONTEXT_MODES = __m4.CONTEXT_MODES; const ORDER_KINDS = __m4.ORDER_KINDS; const UNTRUSTED_KINDS = __m4.UNTRUSTED_KINDS; const CAP_KINDS = __m4.CAP_KINDS; const BRIEF_KINDS = __m4.BRIEF_KINDS; const briefOf = __m4.briefOf; const SIDES = __m4.SIDES; const SIDE_RANK = __m4.SIDE_RANK; const STEP_STATUSES = __m4.STEP_STATUSES; const KIND_TO_ARROW = __m4.KIND_TO_ARROW; const RULES = __m4.RULES; const modelsOf = __m4.modelsOf; const isDeterministic = __m4.isDeterministic; const gateBy = __m4.gateBy;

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
function describeConnector(c) {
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
function lint(model) {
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
function unguardedWrites(model) {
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
function hasErrors(findings) {
  return findings.some((f) => f.severity === 'error');
}

return { describeConnector: describeConnector, lint: lint, unguardedWrites: unguardedWrites, hasErrors: hasErrors };
})();

// ---- src/render/route.js
const __m9 = (function () {
// Orthogonal connector routing on a sparse grid (A* over grid lines placed
// around obstacles). Used for connectors the layered layout cannot route
// directly: back edges, runs-on lines to the model band, links into
// containers placed above their partner, and fallbacks after collisions.

const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // right, down, left, up
const DIR_INDEX = { r: 0, d: 1, l: 2, u: 3 };

/** Remove repeated and collinear points. */
function simplify(points) {
  const out = [];
  for (const p of points) {
    const q = [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100];
    const last = out[out.length - 1];
    if (last && Math.abs(last[0] - q[0]) < 0.01 && Math.abs(last[1] - q[1]) < 0.01) continue;
    out.push(q);
  }
  for (let i = out.length - 2; i >= 1; i--) {
    const a = out[i - 1], b = out[i], c = out[i + 1];
    if ((Math.abs(a[0] - b[0]) < 0.01 && Math.abs(b[0] - c[0]) < 0.01) ||
        (Math.abs(a[1] - b[1]) < 0.01 && Math.abs(b[1] - c[1]) < 0.01)) out.splice(i, 1);
  }
  return out;
}

/** True if the orthogonal polyline crosses any rectangle interior (shrunk by `pad`). */
function pathHits(points, rects, pad = 0) {
  for (let i = 0; i + 1 < points.length; i++) {
    const [x1, y1] = points[i], [x2, y2] = points[i + 1];
    const minx = Math.min(x1, x2), maxx = Math.max(x1, x2), miny = Math.min(y1, y2), maxy = Math.max(y1, y2);
    for (const r of rects) {
      if (maxx > r.x + pad && minx < r.x + r.w - pad && maxy > r.y + pad && miny < r.y + r.h - pad) return r;
    }
  }
  return null;
}

class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, val) {
    const k = this.k, v = this.v;
    let i = k.length;
    k.push(key); v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] < key || (k[p] === key && v[p] <= val)) break;
      k[i] = k[p]; v[i] = v[p]; i = p;
    }
    k[i] = key; v[i] = val;
  }
  pop() {
    const k = this.k, v = this.v;
    const top = v[0];
    const lk = k.pop(), lv = v.pop();
    if (k.length) {
      let i = 0;
      const n = k.length;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && (k[c + 1] < k[c] || (k[c + 1] === k[c] && v[c + 1] < v[c]))) c++;
        if (k[c] > lk || (k[c] === lk && v[c] >= lv)) break;
        k[i] = k[c]; v[i] = v[c]; i = c;
      }
      k[i] = lk; v[i] = lv;
    }
    return top;
  }
}

function uniqSorted(arr) {
  const s = [...arr].map((x) => Math.round(x * 2) / 2).sort((a, b) => a - b);
  const out = [];
  for (const x of s) if (!out.length || x - out[out.length - 1] > 1.5) out.push(x);
  return out;
}

/**
 * Route between two ports.
 * @param {object} o
 *  start: {x, y, dir}  port on the source and the direction to leave in ('r','d','l','u')
 *  end:   {x, y, dir}  port on the target and the direction to arrive in (direction of travel)
 *  startStub, endStub: how far to travel straight from/into the ports
 *  obstacles: [{x,y,w,h}] hard obstacles (already inflated)
 *  borders:   [{x,y,w,h,allowed}] container borders; crossing a not-allowed border costs a lot
 *  occupied:  { h: Map(y -> [{a,b,g}]), v: Map(x -> [{a,b,g}]) } segments used by other connectors
 *  group: string; segments of the same group may be shared for free
 *  bounds: {x0,y0,x1,y1}
 * @returns {{points:number[][], cost:number}|null}
 */
function astar(o) {
  const sd = DIR_INDEX[o.start.dir], ed = DIR_INDEX[o.end.dir];
  const s0 = [o.start.x, o.start.y];
  const s1 = [o.start.x + DIRS[sd][0] * o.startStub, o.start.y + DIRS[sd][1] * o.startStub];
  const e0 = [o.end.x, o.end.y];
  const e1 = [o.end.x - DIRS[ed][0] * o.endStub, o.end.y - DIRS[ed][1] * o.endStub];
  const obs = o.obstacles;
  const inside = (x, y) => obs.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h);
  if (inside(s1[0], s1[1]) || inside(e1[0], e1[1])) return null;

  const b = o.bounds;
  const xsRaw = [s1[0], e1[0], b.x0, b.x1];
  const ysRaw = [s1[1], e1[1], b.y0, b.y1];
  for (const r of obs) { xsRaw.push(r.x - 4, r.x + r.w + 4); ysRaw.push(r.y - 4, r.y + r.h + 4); }
  for (const r of o.borders) {
    xsRaw.push(r.x - 12, r.x + 12, r.x + r.w - 12, r.x + r.w + 12);
    ysRaw.push(r.y - 12, r.y + 12, r.y + r.h - 12, r.y + r.h + 12);
  }
  for (const x of o.extraXs || []) xsRaw.push(x);
  for (const y of o.extraYs || []) ysRaw.push(y);
  let xs = uniqSorted(xsRaw.filter((x) => x >= b.x0 && x <= b.x1));
  let ys = uniqSorted(ysRaw.filter((y) => y >= b.y0 && y <= b.y1));
  // midpoints so lines can run down the middle of gaps
  const mids = (arr) => {
    const out = [...arr];
    for (let i = 0; i + 1 < arr.length; i++) if (arr[i + 1] - arr[i] > 24) out.push((arr[i] + arr[i + 1]) / 2);
    return uniqSorted(out);
  };
  xs = mids(xs); ys = mids(ys);
  // make sure the stub ends are exactly on the grid
  const snap = (arr, v) => { if (!arr.some((a) => Math.abs(a - v) < 0.01)) { arr.push(v); arr.sort((p, q) => p - q); } };
  snap(xs, s1[0]); snap(xs, e1[0]); snap(ys, s1[1]); snap(ys, e1[1]);
  const nx = xs.length, ny = ys.length;
  const xi = (v) => xs.findIndex((a) => Math.abs(a - v) < 0.01);
  const yi = (v) => ys.findIndex((a) => Math.abs(a - v) < 0.01);

  // blocked intervals per line
  const vBlock = xs.map((x) => obs.filter((r) => x > r.x && x < r.x + r.w).map((r) => [r.y, r.y + r.h]));
  const hBlock = ys.map((y) => obs.filter((r) => y > r.y && y < r.y + r.h).map((r) => [r.x, r.x + r.w]));
  const blockedV = (i, ya, yb) => vBlock[i].some(([a, c]) => yb > a && ya < c);
  const blockedH = (j, xa, xb) => hBlock[j].some(([a, c]) => xb > a && xa < c);
  // border crossings per line
  const vBorder = xs.map((x) => {
    const out = [];
    for (const r of o.borders) if (x > r.x && x < r.x + r.w) out.push([r.y, r.allowed], [r.y + r.h, r.allowed]);
    return out;
  });
  const hBorder = ys.map((y) => {
    const out = [];
    for (const r of o.borders) if (y > r.y && y < r.y + r.h) out.push([r.x, r.allowed], [r.x + r.w, r.allowed]);
    return out;
  });
  const borderCost = (list, a, c) => {
    let cost = 0;
    for (const [p, allowed] of list) if (p > a && p < c) cost += allowed ? 4 : 600;
    return cost;
  };
  const occ = o.occupied || { h: new Map(), v: new Map() };
  const overlapCost = (map, key, a, c) => {
    const list = map.get(Math.round(key));
    if (!list) return 0;
    let cost = 0;
    let seenSame = false;
    for (const s of list) {
      if (s.g === o.group) { if (seenSame) continue; seenSame = true; }
      const ov = Math.min(c, s.b) - Math.max(a, s.a);
      if (ov <= 0.5) continue;
      if (s.g === o.group) { cost -= ov * (o.shareDiscount || 0); continue; }
      cost += 40 + ov * 2;
    }
    return cost;
  };

  const BEND = 28;
  const N = nx * ny * 4;
  const dist = new Float64Array(N).fill(Infinity);
  const prev = new Int32Array(N).fill(-1);
  const si = xi(s1[0]), sj = yi(s1[1]), ei = xi(e1[0]), ej = yi(e1[1]);
  if (si < 0 || sj < 0 || ei < 0 || ej < 0) return null;
  const startState = ((sj * nx + si) << 2) | sd;
  dist[startState] = 0;
  const heap = new Heap();
  const h = (i, j) => Math.abs(xs[i] - xs[ei]) + Math.abs(ys[j] - ys[ej]);
  heap.push(h(si, sj), startState);
  let best = -1, bestCost = Infinity;
  while (heap.size) {
    const st = heap.pop();
    const d = st & 3, cell = st >> 2, i = cell % nx, j = (cell / nx) | 0;
    const g = dist[st];
    if (g + h(i, j) >= bestCost) break;
    if (i === ei && j === ej) {
      let extra = 0;
      if (d !== ed) extra = ((d + 2) & 3) === ed ? Infinity : BEND;
      if (g + extra < bestCost) { bestCost = g + extra; best = st; }
      continue;
    }
    for (let nd = 0; nd < 4; nd++) {
      if (((d + 2) & 3) === nd) continue; // no U-turns
      const ni = i + DIRS[nd][0], nj = j + DIRS[nd][1];
      if (ni < 0 || nj < 0 || ni >= nx || nj >= ny) continue;
      let cost;
      if (nd === 0 || nd === 2) {
        const a = Math.min(xs[i], xs[ni]), c = Math.max(xs[i], xs[ni]);
        if (blockedH(j, a, c)) continue;
        cost = c - a + borderCost(hBorder[j], a, c) + overlapCost(occ.h, ys[j], a, c);
      } else {
        const a = Math.min(ys[j], ys[nj]), c = Math.max(ys[j], ys[nj]);
        if (blockedV(i, a, c)) continue;
        cost = c - a + borderCost(vBorder[i], a, c) + overlapCost(occ.v, xs[i], a, c);
      }
      if (nd !== d) cost += BEND;
      const ns = ((nj * nx + ni) << 2) | nd;
      const ng = g + cost;
      if (ng < dist[ns]) {
        dist[ns] = ng;
        prev[ns] = st;
        heap.push(ng + h(ni, nj), ns);
      }
    }
  }
  if (best < 0) return null;
  const pts = [];
  for (let st = best; st >= 0; st = prev[st]) {
    const cell = st >> 2;
    pts.push([xs[cell % nx], ys[(cell / nx) | 0]]);
    if (st === startState) break;
  }
  pts.reverse();
  return { points: simplify([s0, ...pts, e0]), cost: bestCost };
}

/** Register a routed path's segments as occupied. */
function occupy(occ, points, group) {
  for (let i = 0; i + 1 < points.length; i++) {
    const [x1, y1] = points[i], [x2, y2] = points[i + 1];
    if (Math.abs(y1 - y2) < 0.01) {
      const k = Math.round(y1);
      if (!occ.h.has(k)) occ.h.set(k, []);
      occ.h.get(k).push({ a: Math.min(x1, x2), b: Math.max(x1, x2), g: group });
    } else if (Math.abs(x1 - x2) < 0.01) {
      const k = Math.round(x1);
      if (!occ.v.has(k)) occ.v.set(k, []);
      occ.v.get(k).push({ a: Math.min(y1, y2), b: Math.max(y1, y2), g: group });
    }
  }
}

return { DIRS: DIRS, DIR_INDEX: DIR_INDEX, simplify: simplify, pathHits: pathHits, Heap: Heap, astar: astar, occupy: occupy };
})();

// ---- src/render/tidy.js
const __m10 = (function () {
// Line clarity: after every connector has a first route, find the ones that run
// on top of, too close to, or across another connector, take them up one at a
// time and route them again around the rest. A new route is kept only when it
// scores better under the same measure, so the picture never gets worse.

const DIRS = __m9.DIRS; const DIR_INDEX = __m9.DIR_INDEX; const Heap = __m9.Heap; const simplify = __m9.simplify;

/** The space kept between two lines that do not belong together. */
const LINE_GAP = 20;
/** The space kept around a label. */
const LABEL_GAP = 8;
const NEAR = 5; // per pixel run closer than LINE_GAP to another line
const OVER = 9; // per pixel drawn on top of another line
const CROSS = 130; // per crossing
const JOIN = 0.35; // discount per pixel shared with a line of the same fan
const BEND = 28;
const SHORT = 30; // for a jog too short to read as a turn
const HUG = 0.4; // per pixel run right beside a shape
const HUG_GAP = 9;
const NO_ROOM = 140; // when the label has no stretch of line to itself
const THROUGH = 600; // for running through the caption of a box
const MAX_PASSES = 8;
// Steps of search allowed for one diagram. Counted, not timed, so the drawing is the same on every machine.
const MAX_STEPS = 1200000;
const OPPOSITE = { r: 'l', l: 'r', u: 'd', d: 'u' };

/**
 * Two connectors of one fan-out or fan-in: these may share a trunk. In a collapsed box each row is an end of its own.
 * Lines from different shapes that carry a label do not merge, or nobody could tell which label goes with which.
 */
function sameFan(a, b) {
  if (a.from !== b.from && (a.label || b.label)) return false;
  return a.kind === b.kind && ((a.from === b.from && a.fromRow === b.fromRow) || (a.to === b.to && a.toRow === b.toRow));
}

/** The horizontal and vertical pieces of a polyline: {h, c, a, b}, at `c`, from `a` to `b`. */
function segmentsOf(points) {
  const out = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [x1, y1] = points[i], [x2, y2] = points[i + 1];
    const h = Math.abs(y1 - y2) < 0.01;
    out.push(h ? { h, c: y1, a: Math.min(x1, x2), b: Math.max(x1, x2) } : { h, c: x1, a: Math.min(y1, y2), b: Math.max(y1, y2) });
  }
  return out;
}

/** Cost of running from a to b along `c`, next to the parallel lines and across the others. */
function stretchCost(c, a, b, parallel, across) {
  let cost = 0, joined = 0;
  for (const s of parallel) {
    const gap = Math.abs(s.c - c);
    if (gap >= LINE_GAP - 0.01) continue;
    const ov = Math.min(b, s.b) - Math.max(a, s.a);
    if (ov <= 0.01) continue;
    if (s.fan && gap < 0.6) { joined = Math.max(joined, ov); continue; }
    cost += ov * (gap < 3 ? OVER : NEAR);
  }
  // a line may branch off a trunk of its own fan, so only other lines count as crossed
  for (const s of across) if (!s.fan && !s.edge && s.c >= a && s.c < b && s.a < c - 0.01 && s.b > c + 0.01) cost += s.label ? 2 * CROSS : CROSS;
  return cost - joined * JOIN;
}

/** Cost of running just outside the shapes to go around. */
function hugCost(obstacles, h, c, a, b) {
  let cost = 0;
  for (const r of obstacles) {
    const lo = h ? r.y : r.x, hi = lo + (h ? r.h : r.w), p0 = h ? r.x : r.y, p1 = p0 + (h ? r.w : r.h);
    if (c > lo - HUG_GAP && c < hi + HUG_GAP && (c <= lo || c >= hi)) cost += Math.max(0, Math.min(b, p1) - Math.max(a, p0)) * HUG;
  }
  return cost;
}

function borderCost(borders, h, c, a, b) {
  let cost = 0;
  for (const r of borders) {
    const lo = h ? r.y : r.x, hi = lo + (h ? r.h : r.w), p0 = h ? r.x : r.y, p1 = p0 + (h ? r.w : r.h);
    if (c > lo && c < hi) cost += ((p0 >= a && p0 < b ? 1 : 0) + (p1 >= a && p1 < b ? 1 : 0)) * (r.allowed ? 4 : 600);
    // a line drawn along the edge of a box reads as part of the box
    const ov = Math.min(b, p1) - Math.max(a, p0);
    if (ov > 0) cost += ((Math.abs(c - lo) < LINE_GAP ? 1 : 0) + (Math.abs(c - hi) < LINE_GAP ? 1 : 0)) * ov * NEAR;
  }
  return cost;
}

const isJog = (segs, i) => i > 0 && i < segs.length - 1 && segs[i].b - segs[i].a < 10;

/** Does the path have a stretch of its own, clear of every other line, long enough for its label? */
function hasRoom(points, label, hs, vs) {
  if (!label) return true;
  for (const s of segmentsOf(points)) {
    const need = s.h ? label.w + 16 : label.h + 14, half = (s.h ? label.h : label.w) / 2 + LABEL_GAP;
    if (s.b - s.a < need) continue;
    const taken = [[s.b, s.b]];
    for (const o of s.h ? hs : vs) if (!o.edge && Math.abs(o.c - s.c) < half) taken.push([o.a, o.b]);
    for (const o of s.h ? vs : hs) if (!o.edge && o.a < s.c + half && o.b > s.c - half) taken.push([o.c, o.c]);
    taken.sort((p, q) => p[0] - q[0]);
    let free = s.a;
    for (const [a, b] of taken) {
      if (Math.min(a, s.b) - free >= need) return true;
      free = Math.max(free, b);
    }
  }
  return false;
}

/** Cost of running through the words of a caption. */
function throughCost(captions, points) {
  let cost = 0;
  for (const s of segmentsOf(points)) for (const r of captions) {
    const [x0, x1, y0, y1] = s.h ? [s.a, s.b, s.c, s.c] : [s.c, s.c, s.a, s.b];
    if (x0 < r.x + r.w && x1 > r.x && y0 < r.y + r.h && y1 > r.y) cost += THROUGH;
  }
  return cost;
}

/** Score of a whole polyline against the other lines. */
function pathCost(points, hs, vs, borders, obstacles, label) {
  let cost = Math.max(0, points.length - 2) * BEND + (hasRoom(points, label, hs, vs) ? 0 : NO_ROOM);
  const segs = segmentsOf(points);
  segs.forEach((s, i) => {
    cost += s.b - s.a + borderCost(borders, s.h, s.c, s.a, s.b) + hugCost(obstacles, s.h, s.c, s.a, s.b) + stretchCost(s.c, s.a, s.b, s.h ? hs : vs, s.h ? vs : hs);
    if (isJog(segs, i)) cost += SHORT;
  });
  return cost;
}

/** The part of a path's score that could be saved by going another way. */
function clash(points, hs, vs, label) {
  let cost = hasRoom(points, label, hs, vs) ? 0 : NO_ROOM;
  segmentsOf(points).forEach((s, i, segs) => {
    cost += Math.max(0, stretchCost(s.c, s.a, s.b, s.h ? hs : vs, s.h ? vs : hs)) + (isJog(segs, i) ? SHORT : 0);
  });
  return cost;
}

function sortedLines(values, lo, hi) {
  const s = values.filter((v) => v >= lo && v <= hi).sort((a, b) => a - b);
  const out = [];
  for (const v of s) if (!out.length || v - out[out.length - 1] > 1.5) out.push(v);
  return out;
}

/**
 * Cheapest orthogonal route from any start port to any end port.
 * A port is {x, y, dir, stub, cost, own}: `dir` is the side of the shape it sits
 * on, `stub` how far to run straight from it, and `own` keeps other lines, even of
 * the same fan, off that run so a label can sit there.
 */
function search({ starts, ends, obstacles, borders, hs, vs, bounds, work }) {
  const inside = (x, y) => obstacles.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h);
  const tipOf = (p) => { const d = DIRS[DIR_INDEX[p.dir]]; return [p.x + d[0] * p.stub, p.y + d[1] * p.stub]; };
  const S = starts.map((p) => ({ p, tip: tipOf(p) })).filter((q) => !inside(...q.tip));
  const T = ends.map((p) => ({ p, tip: tipOf(p) })).filter((q) => !inside(...q.tip));
  if (!S.length || !T.length) return null;

  const must = [[], []];
  for (const q of [...S, ...T]) { must[0].push(q.tip[0]); must[1].push(q.tip[1]); }
  const rawX = [bounds.x0 + 14, bounds.x1 - 14], rawY = [bounds.y0 + 14, bounds.y1 - 14];
  for (const r of obstacles) { for (const d of [2, HUG_GAP + 1]) { rawX.push(r.x - d, r.x + r.w + d); rawY.push(r.y - d, r.y + r.h + d); } }
  for (const r of borders) {
    rawX.push(r.x - 14, r.x + 14, r.x + r.w - 14, r.x + r.w + 14);
    rawY.push(r.y - 14, r.y + 14, r.y + r.h - 14, r.y + r.h + 14);
  }
  for (const s of vs) {
    if (s.edge) { rawX.push(s.c + s.edge * LINE_GAP); continue; }
    rawX.push(s.c - LINE_GAP, s.c + LINE_GAP);
    if (s.fan) must[0].push(s.c);
  }
  for (const s of hs) {
    if (s.edge) { rawY.push(s.c + s.edge * LINE_GAP); continue; }
    rawY.push(s.c - LINE_GAP, s.c + LINE_GAP);
    if (s.fan) must[1].push(s.c);
  }
  const grid = (raw, exact, lo, hi) => {
    const base = sortedLines([...raw, ...exact], lo, hi);
    const mids = [];
    for (let i = 0; i + 1 < base.length; i++) if (base[i + 1] - base[i] > 20) mids.push((base[i] + base[i + 1]) / 2);
    // ports and trunks must be hit exactly; other lines give way to them
    const keep = [...base, ...mids].filter((v) => !exact.some((e) => e !== v && Math.abs(e - v) <= 3));
    return [...new Set([...keep, ...exact])].sort((a, b) => a - b);
  };
  const xs = grid(rawX, must[0], bounds.x0, bounds.x1), ys = grid(rawY, must[1], bounds.y0, bounds.y1);
  const nx = xs.length, ny = ys.length;
  const at = (arr, v) => arr.findIndex((a) => Math.abs(a - v) < 0.01);

  // cost of each step along each grid line, worked out when first needed
  const stepsH = new Array(ny), stepsV = new Array(nx);
  const steps = (h, k) => {
    const store = h ? stepsH : stepsV;
    if (store[k]) return store[k];
    const c = h ? ys[k] : xs[k], along = h ? xs : ys;
    const blocks = obstacles.filter((r) => (h ? c > r.y && c < r.y + r.h : c > r.x && c < r.x + r.w)).map((r) => (h ? [r.x, r.x + r.w] : [r.y, r.y + r.h]));
    const par = (h ? hs : vs).filter((s) => Math.abs(s.c - c) < LINE_GAP);
    const acr = (h ? vs : hs).filter((s) => s.a < c && s.b > c);
    const near = obstacles.filter((r) => (h ? c > r.y - HUG_GAP && c < r.y + r.h + HUG_GAP : c > r.x - HUG_GAP && c < r.x + r.w + HUG_GAP));
    const rims = borders.filter((r) => (h ? c > r.y - LINE_GAP && c < r.y + r.h + LINE_GAP : c > r.x - LINE_GAP && c < r.x + r.w + LINE_GAP));
    const out = new Float64Array(along.length);
    for (let i = 0; i + 1 < along.length; i++) {
      const a = along[i], b = along[i + 1];
      out[i] = blocks.some(([p, q]) => b > p && a < q) ? Infinity
        : b - a + borderCost(rims, h, c, a, b) + hugCost(near, h, c, a, b) + stretchCost(c, a, b, par, acr);
    }
    return (store[k] = out);
  };

  const N = nx * ny * 4;
  work.steps += N / 8; // setting up the grid counts too
  const dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1);
  const from = new Map(), goals = new Map();
  const stubCost = (q) => {
    const h = q.p.dir === 'l' || q.p.dir === 'r';
    const [a, b] = h ? [q.p.x, q.tip[0]] : [q.p.y, q.tip[1]];
    const lo = Math.min(a, b), hi = Math.max(a, b), c = h ? q.p.y : q.p.x;
    const own = (list) => (q.p.own ? list.map((s) => ({ ...s, fan: false })) : list);
    return q.p.cost + hi - lo + borderCost(borders, h, c, lo, hi) + stretchCost(c, lo, hi, own(h ? hs : vs), own(h ? vs : hs));
  };
  for (const q of T) {
    const cell = at(ys, q.tip[1]) * nx + at(xs, q.tip[0]);
    if (!goals.has(cell)) goals.set(cell, []);
    goals.get(cell).push({ q, dir: DIR_INDEX[OPPOSITE[q.p.dir]], cost: stubCost(q) });
  }
  // distance to the box around the end ports: never more than the real distance
  const gx = T.map((q) => q.tip[0]), gy = T.map((q) => q.tip[1]);
  const [x0, x1, y0, y1] = [Math.min(...gx), Math.max(...gx), Math.min(...gy), Math.max(...gy)];
  const floor = Math.min(...[...goals.values()].flat().map((g) => g.cost));
  const guess = (i, j) => (Math.max(0, x0 - xs[i], xs[i] - x1) + Math.max(0, y0 - ys[j], ys[j] - y1)) * (1 - JOIN) + floor;
  const heap = new Heap();
  for (const q of S) {
    const i = at(xs, q.tip[0]), j = at(ys, q.tip[1]);
    const st = ((j * nx + i) << 2) | DIR_INDEX[q.p.dir], c = stubCost(q);
    if (c < dist[st]) { dist[st] = c; from.set(st, q); heap.push(c + guess(i, j), st); }
  }
  let best = null, bestCost = Infinity;
  const done = new Uint8Array(N);
  while (heap.size) {
    const st = heap.pop();
    if (done[st]) continue;
    done[st] = 1;
    work.steps += 1;
    const d = st & 3, cell = st >> 2, i = cell % nx, j = (cell / nx) | 0, g = dist[st];
    if (g + guess(i, j) >= bestCost) break;
    for (const goal of goals.get(cell) || []) {
      if (((d + 2) & 3) === goal.dir) continue;
      const c = g + goal.cost + (d === goal.dir ? 0 : BEND);
      if (c < bestCost) { bestCost = c; best = { st, q: goal.q }; }
    }
    for (let nd = 0; nd < 4; nd++) {
      if (((d + 2) & 3) === nd) continue;
      const ni = i + DIRS[nd][0], nj = j + DIRS[nd][1];
      if (ni < 0 || nj < 0 || ni >= nx || nj >= ny) continue;
      const h = nd === 0 || nd === 2;
      const c = steps(h, h ? j : i)[h ? Math.min(i, ni) : Math.min(j, nj)];
      if (c === Infinity) continue;
      const ns = ((nj * nx + ni) << 2) | nd;
      const ng = g + c + (nd === d ? 0 : BEND);
      if (ng < dist[ns] - 1e-9) { dist[ns] = ng; prev[ns] = st; from.delete(ns); heap.push(ng + guess(ni, nj), ns); }
    }
  }
  if (!best) return null;
  const pts = [[best.q.p.x, best.q.p.y]];
  let st = best.st;
  for (;;) {
    const cell = st >> 2;
    pts.push([xs[cell % nx], ys[(cell / nx) | 0]]);
    if (prev[st] < 0 || from.has(st)) break;
    st = prev[st];
  }
  const q = from.get(st);
  pts.push([q.p.x, q.p.y]);
  return { points: simplify(pts.reverse()), start: q.p, end: best.q.p };
}

/**
 * Untangle routed connectors in place.
 * @param {object} o
 *  lines: [{e, points, starts, ends, borders, label}] one per drawn line, where e has {from, to, kind},
 *         and starts and ends are functions returning the ports the line may use,
 *         and label is the size {w, h} of its label, if any
 *  obstacles: [{x, y, w, h}] shapes to go around, already inflated
 *  captions: [{x, y, w, h}] the words under the tabs of boxes, which no line may run through
 *  bounds: {x0, y0, x1, y1}
 * @returns {number} the steps of search it took
 */
function tidy({ lines, obstacles, captions = [], bounds }) {
  const pieces = new Map(lines.map((l) => [l, segmentsOf(l.points)]));
  // The other lines, as l has to treat them. The last stretch of a labelled line is
  // kept free for its label: a line that starts at the same shape must fork before it.
  const others = (l) => {
    const hs = [], vs = [];
    for (const o of lines) {
      if (o === l) continue;
      const fan = sameFan(o.e, l.e), forks = o.e.from === l.e.from;
      const segs = pieces.get(o);
      segs.forEach((s, i) => {
        const list = s.h ? hs : vs;
        const need = o.label ? (s.h ? o.label.w + 30 : o.label.h + 24) : 0;
        if (!need || i < segs.length - 1) { list.push({ c: s.c, a: s.a, b: s.b, fan }); return; }
        // the whole stretch is asked for, even while the line itself is still squeezed
        const kept = Math.abs(o.points[o.points.length - 1][s.h ? 0 : 1] - s.b) < 0.01 ? [s.b - need, s.b] : [s.a, s.a + need];
        if (s.a < kept[0]) list.push({ c: s.c, a: s.a, b: kept[0], fan });
        if (s.b > kept[1]) list.push({ c: s.c, a: kept[1], b: s.b, fan });
        list.push({ c: s.c, a: kept[0], b: kept[1], fan: fan && !forks, label: true });
        // a label is wider than its line: lines beside it keep off its edge, not only off the line
        const out = (s.h ? o.label.h : o.label.w) / 2 + LABEL_GAP - LINE_GAP;
        if (out > 0) for (const side of [-1, 1]) list.push({ c: s.c + side * out, a: kept[0], b: kept[1], fan: false, edge: side });
      });
    }
    return { hs, vs };
  };
  // ports the current path uses count the same as they would for a new path
  const portCost = (ports, p) => {
    const hit = ports.find((q) => Math.abs(q.x - p[0]) < 1 && Math.abs(q.y - p[1]) < 3);
    return hit ? hit.cost : 0;
  };
  // a line is tried again only if some other line has moved since
  let moves = 0;
  const work = { steps: 0 };
  const triedAt = new Map();
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    const queue = lines.map((l, i) => { const { hs, vs } = others(l); return { l, i, bad: clash(l.points, hs, vs, l.label) + throughCost(captions, l.points) }; })
      .filter((q) => q.bad > 20).sort((a, b) => b.bad - a.bad || a.i - b.i);
    let changed = false;
    for (const { l } of queue) {
      if (work.steps > MAX_STEPS) return work.steps;
      const { hs, vs } = others(l);
      if (triedAt.get(l) === moves || clash(l.points, hs, vs, l.label) + throughCost(captions, l.points) <= 20) continue;
      const starts = l.starts(), ends = l.ends();
      // the best route, and the best that keeps a straight run into the shape for the label
      const found = (l.label ? [false, true] : [false]).map((own) => search({ starts, ends: ends.filter((p) => !!p.own === own), obstacles, borders: l.borders, hs, vs, bounds, work }));
      const score = (pts) => throughCost(captions, pts) + pathCost(pts, hs, vs, l.borders, obstacles, l.label) + portCost(starts, pts[0]) + portCost(ends, pts[pts.length - 1]);
      let best = null, least = score(l.points) - 5;
      for (const f of found) if (f && score(f.points) < least) { least = score(f.points); best = f; }
      if (best) {
        l.points = best.points;
        l.moved = true;
        pieces.set(l, segmentsOf(best.points));
        changed = true;
        moves += 1;
      }
      triedAt.set(l, moves);
    }
    if (!changed) break; // everything is as clear as it will get
  }
  return work.steps;
}

return { LINE_GAP: LINE_GAP, LABEL_GAP: LABEL_GAP, MAX_STEPS: MAX_STEPS, sameFan: sameFan, segmentsOf: segmentsOf, tidy: tidy };
})();

// ---- src/render/crowding.js
const __m11 = (function () {
// How crowded a laid-out drawing is: lines too close to follow, and labels too
// close to a line, a shape or another label to tell whose they are. layout()
// uses it to decide when a drawing needs more room, and the tests to check it.

const LABEL_GAP = __m10.LABEL_GAP; const LINE_GAP = __m10.LINE_GAP; const sameFan = __m10.sameFan; const segmentsOf = __m10.segmentsOf;

const SHAPE_GAP = 4; // a label may sit nearer to a shape than to a line
const RUN = 10; // lines may be close together for this many pixels, as at a turn

const sameLine = (a, b) => a.from === b.from && a.to === b.to && a.kind === b.kind && a.fromRow === b.fromRow && a.toRow === b.toRow;

/** Space between two boxes {x0, x1, y0, y1}; negative when they overlap. */
const apart = (a, b) => Math.max(a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1);
const boxOfPiece = (s) => (s.h ? { x0: s.a, x1: s.b, y0: s.c, y1: s.c } : { x0: s.c, x1: s.c, y0: s.a, y1: s.b });

/**
 * @param {ReturnType<import('./layout.js').layout>} L
 * @returns {{lines: {a, b, gap}[], labels: {e, near, gap}[], crossings: number, score: number}}
 *  lines: pairs of connectors that run too close; labels: labels without clear space,
 *  where `near` is the connector or shape in the way; score: how bad the lines and labels are together, 0 when clear
 */
function crowding(L) {
  const drawn = L.edges.map((e) => ({ e, segs: segmentsOf(e.points) }));
  const lines = [], labels = [];
  let crossings = 0;
  drawn.forEach((p, i) => {
    for (const q of drawn.slice(i + 1)) {
      if (sameLine(p.e, q.e)) continue;
      const fan = sameFan(p.e, q.e);
      let gap = Infinity;
      for (const s of p.segs) for (const t of q.segs) {
        if (s.h === t.h) {
          const d = Math.abs(s.c - t.c), along = Math.min(s.b, t.b) - Math.max(s.a, t.a);
          if (along > RUN && !(fan && d < 0.6)) gap = Math.min(gap, d);
        } else if (!fan && t.c > s.a + 1 && t.c < s.b - 1 && s.c > t.a + 1 && s.c < t.b - 1) crossings++;
      }
      if (gap < LINE_GAP - 0.6) lines.push({ a: p.e, b: q.e, gap });
    }
  });
  const boxes = L.edges.filter((e) => e.labelPos).map((e) => {
    const [x, y] = e.labelPos, { w, h } = e.labelBox;
    return { e, x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2 };
  });
  boxes.forEach((b, i) => {
    let worst = null;
    const see = (near, gap, need) => { if (gap < need && (!worst || gap - need < worst.gap - worst.need)) worst = { e: b.e, near, gap, need }; };
    // on a trunk that several lines share, a label belongs to none of them
    for (const { e, segs } of drawn) if (e !== b.e && !sameLine(e, b.e)) for (const s of segs) see(e, apart(b, boxOfPiece(s)), sameFan(e, b.e) ? -2 : LABEL_GAP - 0.6);
    for (const o of boxes.slice(i + 1)) see(o.e, apart(b, o), LABEL_GAP - 0.6);
    for (const n of Object.values(L.nodes)) see(n, apart(b, { x0: n.x, x1: n.x + n.w, y0: n.y, y1: n.y + n.h }), SHAPE_GAP - 0.6);
    if (worst) labels.push(worst);
  });
  // on top of each other is much worse than a little too near
  const score = lines.reduce((sum, l) => sum + (l.gap < LINE_GAP / 2 ? 4 : 1), 0) + labels.reduce((sum, l) => sum + (l.gap < 0 ? 4 : 2), 0);
  return { lines, labels, crossings, score };
}

return { crowding: crowding };
})();

// ---- src/render/layout.js
const __m7 = (function () {
// Automatic layout for AMN models: a compound layered layout (left to right
// for control flow), satellites for context and capabilities, a model band,
// and orthogonal connector routing. Pure and deterministic.

const FAMILY = __m5.FAMILY; const CONTAINER_KINDS = __m5.CONTAINER_KINDS; const CONTEXT_KINDS = __m5.CONTEXT_KINDS; const CAPABILITY_KINDS = __m5.CAPABILITY_KINDS; const FLOW_CONNECTORS = __m5.FLOW_CONNECTORS; const coreKind = __m5.coreKind;
const modelsOf = __m4.modelsOf; const gatewayPlaces = __m4.gatewayPlaces; const gateBy = __m4.gateBy; const capText = __m4.capText; const briefOf = __m4.briefOf; const internetText = __m4.internetText; const ORDER_KINDS = __m4.ORDER_KINDS;
const unguardedWrites = __m8.unguardedWrites;
const textWidth = __m6.textWidth; const wrapText = __m6.wrapText;
const astar = __m9.astar; const occupy = __m9.occupy; const simplify = __m9.simplify; const pathHits = __m9.pathHits;
const LABEL_GAP = __m10.LABEL_GAP; const LINE_GAP = __m10.LINE_GAP; const MAX_STEPS = __m10.MAX_STEPS; const tidy = __m10.tidy;
const crowding = __m11.crowding;
const collapse = __m3.collapse; const placeRows = __m3.placeRows;

// ---------------------------------------------------------------- mode

/**
 * The drawing mode: `run` (numbered steps from `run.steps`) when asked for, or
 * when the document says `mode: "run"`; otherwise the one AMN diagram.
 * @param {object} model @param {string|object} [view] `'run'`, `{ type: 'run' }` or nothing
 */
function normView(model, view) {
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
function viewFilter(model, view) {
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
const SIDE_WORD = { read: 'reads', write: 'writes', irreversible: "can't undo" };
// Who provides a tool, as shown under its name.
const PROVIDER_WORD = { builtin: 'built-in', mcp: 'MCP', api: 'API', custom: 'own code' };
const TOOL_TYPE_WORD = { code: 'runs code', computer: 'computer use' };
const STORE_TYPE_WORD = { memory: 'agent memory', knowledge: 'knowledge base', database: 'database', files: 'files' };
// MCP transports: stdio runs a local process, the rest go over the network.
function transportWord(t) {
  if (t == null || t === '') return '';
  const s = String(t).toLowerCase();
  if (s === 'stdio') return 'local';
  if (/http|sse|ws/.test(s)) return 'remote';
  return String(t);
}
const HOOK_EVENT_WORD = {
  'session-start': 'at session start', 'user-prompt': 'on each prompt', 'pre-tool': 'before tool call',
  'post-tool': 'after tool call', 'pre-response': 'before reply', stop: 'when it stops', 'subagent-stop': 'when a subagent stops',
  'pre-compact': 'before compaction', notification: 'on notification',
};
const HOOK_EFFECT_WORD = { block: 'blocks', modify: 'changes', inject: 'adds context', allow: 'allows', log: 'logs' };
const GATE_WORD = { human: 'person approves', code: 'code check', model: 'model check' };
/** True for elements drawn with the deterministic (code, not a model) corner mark. */
function isDeterministic(el, kind) {
  return kind === 'hook' || (kind === 'gate' && !!el && el.by === 'code') || (!!el && el.deterministic === true);
}
/** Space one order number takes along a line that carries several. */
const ORDER_STEP = 20;

/** Words drawn on a delegate arrow that says what context it passes. */
const CONTEXT_WORD = { full: 'full context', brief: 'brief only' };

/** The limits written on a loop badge, for example "max 30 · $5". `until` stays in the tooltip. */
function loopLimits(loop) {
  if (!loop || typeof loop !== 'object') return '';
  return [loop.max != null ? `max ${loop.max}` : '', loop.budget != null ? String(loop.budget) : ''].filter(Boolean).join(' · ');
}

/** An environment that belongs to someone else: drawn with a dash-dot border and a lock. */
function isOutside(el) {
  return !!el && (el.trust === 'third-party' || el.trust === 'untrusted');
}

function str(v) {
  if (v == null) return '';
  if (typeof v === 'object') return '';
  return String(v);
}

function displayLabel(el) {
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

function containerSub(el, kind) {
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

const BRIEF = { x: 14, textX: 54, line: 14 }; // the labelled lines of an agent: word, text, line height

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
function layout(model, opts = {}) {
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

function pointAlongPath(pts, t) {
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

function labelBox(text, context = '') {
  const lines = [...(text ? wrapText(text, 150, 11.5) : []), ...(context ? [context] : [])];
  const w = Math.max(...lines.map((l) => textWidth(l, 11.5))) + 10;
  return { w: Math.ceil(w), h: 15 * lines.length + 4, lines };
}

return { normView: normView, viewFilter: viewFilter, SIDE_WORD: SIDE_WORD, PROVIDER_WORD: PROVIDER_WORD, TOOL_TYPE_WORD: TOOL_TYPE_WORD, STORE_TYPE_WORD: STORE_TYPE_WORD, transportWord: transportWord, HOOK_EVENT_WORD: HOOK_EVENT_WORD, HOOK_EFFECT_WORD: HOOK_EFFECT_WORD, isDeterministic: isDeterministic, ORDER_STEP: ORDER_STEP, CONTEXT_WORD: CONTEXT_WORD, loopLimits: loopLimits, isOutside: isOutside, displayLabel: displayLabel, containerSub: containerSub, BRIEF: BRIEF, layout: layout, pointAlongPath: pointAlongPath, labelBox: labelBox };
})();

// ---- src/render/legend.js
const __m13 = (function () {
// Automatic legend (key) for a rendered AMN diagram.
//
// AMN is a new notation, so every rendered diagram carries a key that shows
// each symbol, container, connector and marker that the diagram actually
// uses, and nothing else. The key is drawn under the diagram in the same
// visual language, so it works in greyscale and in both themes.

const f = __m6.f; const glyph = __m6.glyph; const rrect = __m6.rrect; const hexa = __m6.hexa; const doc = __m6.doc; const cyl = __m6.cyl; const diamond = __m6.diamond; const octa = __m6.octa; const slab = __m6.slab; const circleEvent = __m6.circleEvent; const esc = __m6.esc; const textWidth = __m6.textWidth; const hookBox = __m6.hookBox; const detMark = __m6.detMark; const warnMark = __m6.warnMark; const KIND_GLYPH = __m6.KIND_GLYPH; const START_GLYPH = __m6.START_GLYPH; const END_GLYPH = __m6.END_GLYPH; const ENV_GLYPH = __m6.ENV_GLYPH; const FAMILY_CLASS = __m6.FAMILY_CLASS; const orderMark = __m6.orderMark;
const effectiveKind = __m4.effectiveKind; const familyOf = __m4.familyOf; const GATE_GLYPHS = __m4.GATE_GLYPHS; const TYPE_GLYPHS = __m4.TYPE_GLYPHS; const gateBy = __m4.gateBy;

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

const SAMPLE_W = 50;
const SAMPLE_H = 26;
const ITEM_H = 36;
const COL_GAP = 18;
const PAD = 16;
const TITLE_H = 30;

/** The distinct legend items a laid-out diagram needs, in a stable order. */
function legendItems(L) {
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
const MAX_KEY_ROWS = 4;

/** Width the key needs on its own, so the canvas can grow sideways to fit it. */
function legendWidth(L) {
  const items = legendItems(L);
  if (!items.length) return 0;
  const colW = keyColumnWidth(items);
  const cols = Math.ceil(items.length / Math.min(MAX_KEY_ROWS, items.length));
  return 2 * PAD + cols * colW - COL_GAP;
}

function keyColumnWidth(items) {
  return Math.max(...items.map((it) => SAMPLE_W + 10 + textWidth(it.label, 12, false))) + COL_GAP;
}

function drawLegend(L, width, top, prefix) {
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

return { SAMPLE_W: SAMPLE_W, SAMPLE_H: SAMPLE_H, ITEM_H: ITEM_H, COL_GAP: COL_GAP, PAD: PAD, TITLE_H: TITLE_H, legendItems: legendItems, MAX_KEY_ROWS: MAX_KEY_ROWS, legendWidth: legendWidth, keyColumnWidth: keyColumnWidth, drawLegend: drawLegend };
})();

// ---- src/render/svg.js
const __m12 = (function () {
// Draw a laid-out AMN model as a standalone SVG string.

const AMN_NAME = __m4.AMN_NAME; const GATE_GLYPHS = __m4.GATE_GLYPHS; const SITE_URL = __m4.SITE_URL; const TYPE_GLYPHS = __m4.TYPE_GLYPHS; const gateBy = __m4.gateBy;
const f = __m6.f; const glyph = __m6.glyph; const rrect = __m6.rrect; const hexa = __m6.hexa; const doc = __m6.doc; const cyl = __m6.cyl; const diamond = __m6.diamond; const octa = __m6.octa; const slab = __m6.slab; const circleEvent = __m6.circleEvent; const esc = __m6.esc; const textWidth = __m6.textWidth; const hookBox = __m6.hookBox; const detMark = __m6.detMark; const warnMark = __m6.warnMark; const KIND_GLYPH = __m6.KIND_GLYPH; const START_GLYPH = __m6.START_GLYPH; const END_GLYPH = __m6.END_GLYPH; const ENV_GLYPH = __m6.ENV_GLYPH; const FAMILY_CLASS = __m6.FAMILY_CLASS; const orderMark = __m6.orderMark;
const BRIEF = __m7.BRIEF; const ORDER_STEP = __m7.ORDER_STEP;
const ROW_ICON = __m3.ROW_ICON; const ROW_MARK = __m3.ROW_MARK; const ROW_SIDE = __m3.ROW_SIDE; const ROW_TEXT_X = __m3.ROW_TEXT_X; const rowLineY = __m3.rowLineY;
const drawLegend = __m13.drawLegend; const legendWidth = __m13.legendWidth;

/** Glyph for a store or tool, picked by its `type` when it has one. */
function typedGlyph(kind, el, fallback) {
  const byType = TYPE_GLYPHS[kind] && TYPE_GLYPHS[kind][el.type];
  return byType || KIND_GLYPH[kind] || fallback;
}

const FONT = "Inter,system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";

const THEMES = {
  light: { ink: '#111', paper: '#fff', band: '#f4f4f4', ext: '#ececec', badge: '#b8f5d0', badgeInk: '#0b0b0b', accent: '#0b5cff',
    tint: { 'f-actor': '#eef3ff', 'f-cap': '#fff4e4', 'f-ctx': '#f5f0fd', 'f-ctl': '#fdf0ef', 'f-model': '#ebf7ef', 'f-event': '#fff' } },
  dark: { ink: '#e6e6e6', paper: '#15171b', band: '#1d2026', ext: '#2c3037', badge: '#1f5c3b', badgeInk: '#eafff1', accent: '#7aa7ff',
    tint: { 'f-actor': '#1b2333', 'f-cap': '#2b2418', 'f-ctx': '#251f30', 'f-ctl': '#2f1f1f', 'f-model': '#182a20', 'f-event': '#15171b' } },
};

function css(P, theme = 'light', tint = true) {
  const t = THEMES[theme] || THEMES.light;
  const S = `#${P}`;
  let s = `${S}{color:${t.ink};font-family:${FONT}}` +
    `${S} .paper,${S} .sh,${S} .gp{fill:${t.paper}}${S} .bg{fill:${t.paper}}` +
    `${S} .gf{fill:currentColor;stroke:none}${S} .ext{fill:${t.ext}}` +
    `${S} .badge{fill:${t.badge}}${S} .bl{font-size:10.5px;font-weight:600;fill:${t.badgeInk}}` +
    `${S} .mband{fill:${t.band}}${S} .cbox{fill:none}` +
    `${S} text{fill:currentColor}${S} .nl{font-size:13px}${S} .b{font-weight:600}${S} .s{font-size:11.5px;opacity:.72}${S} .el{font-size:11.5px}` +
    `${S} .lim{font-size:10.5px;font-weight:600}${S} .i{font-style:italic}${S} .card{font-size:11.5px;font-weight:700}` +
    `${S} .cr{font-size:10.5px;opacity:.72}${S} .amn-credit:hover .cr{opacity:1;text-decoration:underline}` +
    `${S} .inferred{opacity:.55}` +
    `${S} .hit{stroke:transparent;fill:none;stroke-width:12}` +
    `${S} .stepn{fill:currentColor}${S} .stept{fill:${t.paper};font-size:10px;font-weight:700}` +
    `${S} .hl{color:${t.accent}}${S} .dim{opacity:.18}`;
  if (tint) for (const [k, v] of Object.entries(t.tint)) s += `${S} .sh.${k}{fill:${v}}`;
  s += `${S} .sh.ext{fill:${t.ext}}`;
  return s;
}

/** Extra rules for the rows of the collapsed view. */
const rowCss = (P) => `#${P} .rl{font-size:12px}#${P} .rs{font-size:11px;opacity:.72}#${P} rect.hit{stroke:none;pointer-events:all}#${P} .dim .dim{opacity:1}`;

// connector styles: stroke width, dash, end marker, start marker
const STY = {
  sequence: ['1.7', null, 'fill', null],
  delegate: ['1.7', null, 'open', 'dot'],
  handoff: ['1.7', null, 'dopen', null],
  invoke: ['1.2', null, 'vee', null],
  read: ['1.7', '0.1 4', 'open', null],
  write: ['1.7', '0.1 4', 'open', null],
  'read-write': ['1.7', '0.1 4', 'open', 'open'],
  attach: ['1.4', '2 3', 'sq', null],
  // to a model gateway and on to the model: drawn as the calls they are
  'runs-on': ['1.2', null, 'vee', null],
};

function defs(P) {
  const m = (i, w, ref, body) => `<marker id="${P}-${i}" viewBox="0 0 ${w} 10" refX="${ref}" refY="5" markerWidth="${w}" ` +
    `markerHeight="10" markerUnits="userSpaceOnUse" orient="auto-start-reverse">${body}</marker>`;
  return '<defs>' +
    m('fill', 11, 10, '<path d="M0 1L11 5L0 9Z" fill="currentColor"/>') +
    m('vee', 9, 8.5, '<path d="M1 2L8 5L1 8" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>') +
    m('open', 11, 10, '<path d="M1 1L10 5L1 9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>') +
    m('dopen', 15, 14, '<path d="M1 1L9 5L1 9M6 1L14 5L6 9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>') +
    m('dot', 10, 5, '<circle cx="5" cy="5" r="3.4" class="paper" stroke="currentColor" stroke-width="1.6"/>') +
    m('sq', 9, 7, '<rect x="1" y="1.5" width="7" height="7" fill="currentColor"/>') +
    '</defs>';
}

/** SVG path data for an orthogonal polyline with rounded corners. */
function pathD(pts, r = 7) {
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
    const l1 = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)), l2 = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
    const rr = Math.min(r, l1 / 2, l2 / 2);
    const sg = (v) => (v > 0) - (v < 0);
    const ax = x1 - rr * sg(x1 - x0), ay = y1 - rr * sg(y1 - y0);
    const bx = x1 + rr * sg(x2 - x1), by = y1 + rr * sg(y2 - y1);
    d += `L${f(ax)} ${f(ay)}Q${f(x1)} ${f(y1)} ${f(bx)} ${f(by)}`;
  }
  const last = pts[pts.length - 1];
  d += `L${f(last[0])} ${f(last[1])}`;
  return d;
}

function pointAlong(pts, t) {
  let total = 0;
  for (let i = 0; i + 1 < pts.length; i++) total += Math.abs(pts[i + 1][0] - pts[i][0]) + Math.abs(pts[i + 1][1] - pts[i][1]);
  let target = total * t;
  for (let i = 0; i + 1 < pts.length; i++) {
    const L = Math.abs(pts[i + 1][0] - pts[i][0]) + Math.abs(pts[i + 1][1] - pts[i][1]);
    if (target <= L && L > 0) {
      const k = target / L;
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k, Math.abs(pts[i + 1][1] - pts[i][1]) < 0.5];
    }
    target -= L;
  }
  const l = pts[pts.length - 1];
  return [l[0], l[1], true];
}

function drawEdge(P, e) {
  const [sw, dash0, end, start] = STY[e.kind] || STY.sequence;
  const inferred = e.connector && e.connector.inferred;
  const dash = dash0 || (inferred ? '3 3' : null);
  let a = dash ? ` stroke-dasharray="${dash}"` : '';
  if (dash === '0.1 4') a += ' stroke-linecap="round"';
  const d = pathD(e.points);
  let s = `<path class="ln" d="${d}" fill="none" stroke="currentColor" stroke-width="${sw}"${a} marker-end="url(#${P}-${end})"` +
    (start ? ` marker-start="url(#${P}-${start})"` : '') + '/>';
  s += `<path class="hit" d="${d}"/>`;
  for (const g of e.gates) {
    if (g.o === 'v') {
      s += `<rect x="${f(g.x - 4)}" y="${f(g.y - 7)}" width="8" height="14" rx="1.5" class="paper" stroke="currentColor" stroke-width="1.5"/>` +
        `<path d="M${f(g.x)} ${f(g.y - 7)}V${f(g.y + 7)}" stroke="currentColor" stroke-width="1.5"/>`;
    } else {
      s += `<rect x="${f(g.x - 7)}" y="${f(g.y - 4)}" width="14" height="8" rx="1.5" class="paper" stroke="currentColor" stroke-width="1.5"/>` +
        `<path d="M${f(g.x - 7)} ${f(g.y)}H${f(g.x + 7)}" stroke="currentColor" stroke-width="1.5"/>`;
    }
  }
  return s;
}

function drawEdgeText(e) {
  let s = '';
  if ((e.label || e.context) && e.labelPos) {
    const [x, y] = e.labelPos;
    const { w, h, lines } = e.labelBox;
    s += `<rect x="${f(x - w / 2)}" y="${f(y - h / 2)}" width="${f(w)}" height="${f(h)}" rx="4" class="paper" opacity=".92"/>`;
    lines.forEach((l, i) => {
      s += `<text x="${f(x)}" y="${f(y - h / 2 + 14 + i * 15)}" text-anchor="middle" class="el${e.context && i === lines.length - 1 ? ' i' : ''}">${esc(l)}</text>`;
    });
  }
  // a fan-out count sits once at the fork, just after the source
  const first = e.points[0], next = e.points[1] || first;
  if (e.card != null && e.card !== '') {
    const hor = Math.abs(next[1] - first[1]) < 0.5;
    const tx = hor ? first[0] + 8 * Math.sign(next[0] - first[0] || 1) : first[0] + 8;
    const ty = hor ? first[1] - 7 : first[1] + 18 * Math.sign(next[1] - first[1] || 1);
    s += `<text x="${f(tx)}" y="${f(ty)}" text-anchor="${hor && next[0] < first[0] ? 'end' : 'start'}" class="card">${esc(e.card === '*' ? '× each' : '×' + e.card)}</text>`;
  }
  if (e.orderPos) {
    const [x, y] = e.orderPos;
    e.order.forEach((n, i) => { s += orderMark(x + (i - (e.order.length - 1) / 2) * ORDER_STEP, y, n); });
  }
  if (e.steps && e.steps.length) {
    const [x, y] = e.stepPos || pointAlong(e.points, 0.32);
    e.steps.forEach((n, i) => { s += stepBadge(x + i * 20, y, n); });
  }
  return s;
}

function stepBadge(x, y, n) {
  const t = String(n);
  const w = Math.max(18, textWidth(t, 10, true) + 10);
  return `<g class="step" data-step="${esc(t)}"><rect x="${f(x - w / 2)}" y="${f(y - 9)}" width="${f(w)}" height="18" rx="9" class="stepn"/>` +
    `<text x="${f(x)}" y="${f(y + 3.6)}" text-anchor="middle" class="stept">${esc(t)}</text></g>`;
}

function badge(x, y, text) {
  const bw = textWidth(text, 10.5, true) + 14;
  return `<rect x="${f(x)}" y="${f(y)}" width="${f(bw)}" height="18" rx="9" class="badge" stroke="currentColor" stroke-width="1.2"/>` +
    `<text x="${f(x + bw / 2)}" y="${f(y + 13)}" text-anchor="middle" class="bl">${esc(text)}</text>`;
}

function eventGlyph(n) {
  const el = n.el;
  if (n.kind === 'start') return START_GLYPH[el.trigger] || 'none';
  return END_GLYPH[el.outcome] || 'none';
}

/** The small symbol at the start of a row: the shape and glyph the element has when it is drawn on its own. */
function rowSymbol(r, x, y) {
  const { w, h } = ROW_ICON, cx = x + w / 2, cy = y + h / 2, g = typedGlyph(r.kind, r.el, 'none');
  if (r.kind === 'tool') return hexa(x, y, w, h, 'f-cap', 1.3) + glyph(g, cx, cy, 10, 1.3);
  if (r.kind === 'hook') return hookBox(x, y, w, h, 'f-ctl', 1.3) + glyph(g, cx + 1, cy, 10, 1.3);
  if (r.kind === 'store') return cyl(x + 2, y, w - 4, h, 'f-ctx', 1.3) + glyph(g, cx, cy + 2, 9, 1.3);
  return doc(x + 1, y, w - 2, h, 'f-ctx', 1.3) + glyph(g, cx, cy - 1, 10, 1.3);
}

/** One line of a collapsed agent's list. It keeps the id of the element it stands for. */
function drawRow(n, r) {
  const { x, w } = n, y = n.y + r.y, mid = n.y + rowLineY(r, 0) - 4;
  let s = `<rect class="hit" x="${f(x + 4)}" y="${f(y)}" width="${f(w - 8)}" height="${f(r.h)}" stroke="none"/>` + rowSymbol(r, x + ROW_ICON.x, mid - ROW_ICON.h / 2);
  if (r.det) s += detMark(x + ROW_ICON.x + 1, mid - ROW_ICON.h / 2 + 1, 7);
  r.lines.forEach((l, i) => { s += `<text x="${f(x + ROW_TEXT_X)}" y="${f(n.y + rowLineY(r, i))}" class="rl">${esc(l)}</text>`; });
  r.under.forEach((l, i) => { s += `<text x="${f(x + ROW_TEXT_X)}" y="${f(n.y + rowLineY(r, r.lines.length + i))}" class="rl rs">${esc(l)}</text>`; });
  if (r.beside) s += `<text x="${f(x + w - ROW_SIDE)}" y="${f(mid + 4)}" text-anchor="end" class="rl rs">${esc(r.beside)}</text>`;
  let mx = x + r.markX + ROW_MARK / 2;
  const my = n.y + rowLineY(r, r.lines.length - 1) - 4;
  const mark = (t) => { s += t; mx += ROW_MARK; };
  if (r.untrusted) mark(warnMark(mx, my, 14));
  if (r.lock) mark(glyph('lock', mx, my, 11, 1.4));
  for (const k of r.order) mark(orderMark(mx, my, k));
  for (const k of r.steps) mark(stepBadge(mx, my, k));
  return `<g class="amn-el amn-row${r.inferred ? ' inferred' : ''}"${attrList({ 'data-id': r.id, 'data-kind': r.el.kind, 'data-holds': r.targets.length ? r.targets.join(' ') : null })}>${s}</g>`;
}

function drawNode(n) {
  const { x, y, w, h, kind, m } = n;
  const cx = x + w / 2, cy = y + (m.nameH || (m.rows ? m.head : h)) / 2;
  const inferred = !!n.el.inferred;
  const dash = inferred ? '4 3' : null;
  const fc = FAMILY_CLASS[n.family] || 'f-actor';
  let s = '';
  let tx = null;
  switch (m.shape) {
    case 'act': {
      const c = fc + (kind === 'external-system' ? ' ext' : '');
      // an agent that something delegates to is drawn dashed: it runs for its caller
      s += rrect(x, y, w, h, c, 1.8, 12, n.delegated ? '5 3' : dash);
      s += glyph(KIND_GLYPH[kind] || 'spark', x + 24, cy, 18);
      tx = x + m.tx;
      break;
    }
    case 'cap':
      if (kind === 'mcp-server') s += hexa(x + 5, y - 5, w, h, fc, 1.4, dash);
      s += hexa(x, y, w, h, fc, 1.8, dash) + glyph(typedGlyph(kind, n.el, 'wrench'), x + 30, cy, 16);
      tx = x + m.tx;
      break;
    case 'doc':
      s += doc(x, y, w, h, fc, 1.8, kind === 'artifact', dash) + glyph(KIND_GLYPH[kind] || 'lines', x + 20, cy - 3, 15);
      tx = x + m.tx;
      break;
    case 'cyl':
      s += cyl(x, y, w, h, fc, 1.8, dash) + glyph(typedGlyph(kind, n.el, 'clock'), x + 20, cy + 3, 15);
      tx = x + m.tx;
      break;
    case 'slab':
      s += slab(x, y, w, h, fc, 1.8, dash) + glyph(KIND_GLYPH[kind] || 'layers', x + 30, cy, 15);
      tx = x + m.tx;
      break;
    case 'dia':
      s += diamond(x, y, w, h, fc, 1.8, dash);
      break;
    case 'hook':
      s += hookBox(x, y, w, h, fc, 1.8, dash) + glyph(KIND_GLYPH.hook, x + 24, cy, 16);
      tx = x + m.tx;
      break;
    case 'oct':
      s += octa(x, y, w, h, fc, 1.8, dash) + glyph(GATE_GLYPHS[gateBy(n.el)], cx, cy, 18);
      break;
    case 'ev':
      s += circleEvent(cx, cy, 19, kind === 'start' ? 'start' : 'end', 'f-event', dash);
      s += glyph(eventGlyph(n), cx, cy, kind === 'end' ? 15 : 16);
      break;
    default:
      s += rrect(x, y, w, h, fc, 1.8, 12, dash);
  }
  if (m.inside) {
    const lines = m.lines, sub = m.sub;
    const total = lines.length * 16 + sub.length * 14;
    let ty = cy - total / 2 + (m.shape === 'cyl' ? 17 : 12); // clear of a cylinder's lid
    for (const l of lines) { s += `<text x="${f(tx)}" y="${f(ty)}" class="nl b">${esc(l)}</text>`; ty += 16; }
    for (const l of sub) { s += `<text x="${f(tx)}" y="${f(ty - 1)}" class="nl s">${esc(l)}</text>`; ty += 14; }
  } else {
    let ly = y + h + 15;
    for (const l of m.lines) { s += `<text x="${f(cx)}" y="${f(ly)}" text-anchor="middle" class="nl b">${esc(l)}</text>`; ly += 15; }
    for (const l of m.sub) {
      // what an end gives is part of the diagram's message, so it is drawn in full ink
      const text = kind === 'end' ? esc(l).replace(/^Gives /, '<tspan class="b">Gives</tspan> ') : esc(l);
      s += `<text x="${f(cx)}" y="${f(ly)}" text-anchor="middle" class="${kind === 'end' ? 'el' : 'nl s'}">${text}</text>`;
      ly += 15;
    }
  }
  if (m.brief) {
    s += `<path d="M${f(x)} ${f(y + m.nameH)}H${f(x + w)}" stroke="currentColor" stroke-width="1" opacity=".35"/>`;
    for (const r of m.brief) {
      s += `<text x="${f(x + BRIEF.x)}" y="${f(y + r.y + 11)}" class="el b">${r.word}</text>`;
      r.lines.forEach((l, i) => { s += `<text x="${f(x + BRIEF.textX)}" y="${f(y + r.y + 11 + i * BRIEF.line)}" class="el">${esc(l)}</text>`; });
    }
  }
  if (m.rows) s += `<path d="M${f(x)} ${f(y + m.head)}H${f(x + w)}" stroke="currentColor" stroke-width="1" opacity=".35"/>` + m.rows.map((r) => drawRow(n, r)).join('');
  if (m.badge) {
    if (m.inside) s += badge(x + w - m.badgeW + 6, y - 9, m.badge);
    else s += badge(x + w - 8, y - 6, m.badge);
  }
  if (m.loop) {
    const lx = m.inside ? cx : x + w, ly = m.inside ? y + h : y + h - 4;
    const lp = n.el.loop || {};
    const tip = [lp.until ? `until ${lp.until}` : '', lp.max != null ? `max ${lp.max}` : '', lp.budget != null ? `budget ${lp.budget}` : ''].filter(Boolean).join(', ');
    s += `<g class="loop"><title>${esc('Loop' + (tip ? ': ' + tip : ''))}</title>`;
    if (m.loopText) {
      const px = m.inside ? lx - m.loopW / 2 : lx - 10;
      s += `<rect x="${f(px)}" y="${f(ly - 10)}" width="${f(m.loopW)}" height="20" rx="10" class="paper" stroke="currentColor" stroke-width="1.4"/>` +
        glyph('loop', px + 11, ly, 11, 1.5) + `<text x="${f(px + 21)}" y="${f(ly + 3.8)}" class="lim">${esc(m.loopText)}</text></g>`;
    } else {
      s += `<circle cx="${f(lx)}" cy="${f(ly)}" r="10" class="paper" stroke="currentColor" stroke-width="1.4"/>` + glyph('loop', lx, ly, 12, 1.5) + '</g>';
    }
  }
  if (m.lock) {
    s += `<circle cx="${f(x + 2)}" cy="${f(y + 2)}" r="10" class="paper" stroke="currentColor" stroke-width="1.4"/>` + glyph('lock', x + 2, y + 2.5, 11, 1.4);
  }
  if (m.untrusted) s += warnMark(x + (m.lock || m.det ? 26 : 3), y + 2);
  if (m.det) {
    // on shapes without corners, put the mark at the top-left of the bounding box
    s += m.lock ? detMark(x + 2, y + h - 2) : detMark(x + (m.shape === 'oct' || m.shape === 'dia' ? 4 : 1), y + (m.shape === 'oct' || m.shape === 'dia' ? 4 : 1));
  }
  return s;
}

function drawContainer(c) {
  const { x, y, w, h } = c;
  const dash = c.el && c.el.inferred ? '4 3' : null;
  let s = '';
  // an environment; one that belongs to someone else gets a dash-dot border and a lock
  const tabw = c.tabW;
  const outside = c.el && (c.el.trust === 'third-party' || c.el.trust === 'untrusted');
  const g = outside && !ENV_GLYPH[c.el.env] ? 'lock' : ENV_GLYPH[c.el.env] || 'server';
  const border = outside ? '9 4 2 4' : dash;
  s += `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="4" class="cbox" stroke="currentColor" stroke-width="1.8"${border ? ` stroke-dasharray="${border}"` : ''}/>`;
  if (!outside) s += `<path d="M${f(x + 2)} ${f(y + 1.5)}H${f(x + w - 2)}" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>`;
  s += `<path d="M${f(x)} ${f(y)}V${f(y - 24)}Q${f(x)} ${f(y - 28)} ${f(x + 4)} ${f(y - 28)}H${f(x + tabw - 4)}Q${f(x + tabw)} ${f(y - 28)} ${f(x + tabw)} ${f(y - 24)}V${f(y)}" class="paper" stroke="currentColor" stroke-width="1.6"/>` +
    glyph(g, x + 16, y - 14, 15, 1.6) + `<text x="${f(x + 30)}" y="${f(y - 9.5)}" class="nl b">${esc(c.label)}</text>`;
  if (outside && ENV_GLYPH[c.el.env]) s += glyph('lock', x + tabw - 14, y - 14, 12, 1.5);
  // plain code runs the steps inside: the same corner square, on the tab
  if (c.el && c.el.deterministic === true) s += detMark(x + 1, y - 27);
  if (c.sub) s += `<text x="${f(x + 12)}" y="${f(y + 24)}" class="nl s">${esc(c.sub)}</text>`;
  return s;
}

function depth(id, L) {
  let d = 0;
  let p = L.containers[id] && L.containers[id].parent;
  const seen = new Set();
  while (p != null && L.containers[p] && !seen.has(p)) { seen.add(p); d++; p = L.containers[p].parent; }
  return d;
}

function attrList(o) {
  return Object.entries(o).filter(([, v]) => v != null).map(([k, v]) => ` ${k}="${esc(v)}"`).join('');
}

const CREDIT_TEXT = `Made with ${AMN_NAME} · ${SITE_URL.replace(/^https?:\/\//, '')}`;
const CREDIT_H = 24;
const CREDIT_PAD = 16;

/** Width the credit line needs on its own. */
const creditWidth = () => Math.ceil(textWidth(CREDIT_TEXT, 10.5, false)) + 2 * CREDIT_PAD;

/** The line that leads back to the notation. The address is written out so it survives a screenshot or an <img>. */
function drawCredit(W, top) {
  return `<a class="amn-credit" href="${esc(SITE_URL)}" target="_blank" rel="noopener">` +
    `<text x="${f(W - CREDIT_PAD)}" y="${f(top + 12)}" text-anchor="end" class="cr">${esc(CREDIT_TEXT)}</text></a>`;
}

/** Turn a layout into a standalone SVG document string. */
function toSVG(L, model, opts = {}) {
  const P = String(opts.idPrefix || 'amn').replace(/[^A-Za-z0-9_-]/g, '') || 'amn';
  const theme = opts.theme === 'dark' ? 'dark' : 'light';
  const tint = opts.tint !== false;
  const meta = (model && model.meta) || {};
  const title = meta.title ? String(meta.title) : 'AMN diagram';
  const aria = `AMN ${L.view.type === 'run' ? 'run' : 'diagram'}: ${title}`;
  // The key is at most 4 rows deep and grows sideways, so a long key can make the canvas wider than the drawing.
  const credit = opts.credit !== false;
  const W = Math.max(L.width, opts.legend === false ? 0 : legendWidth(L), credit ? creditWidth() : 0);
  const legend = opts.legend === false ? { svg: '', height: 0 } : drawLegend(L, W, L.height, P);
  const H = L.height + legend.height + (credit ? CREDIT_H : 0);
  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" id="${P}" class="amn amn-${theme}${tint ? ' amn-tint' : ''}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(aria)}" data-view="${esc(L.view.type)}"${L.collapsed ? ' data-collapsed="true"' : ''}>`);
  out.push(`<title>${esc(title)}</title>`);
  if (meta.description) out.push(`<desc>${esc(meta.description)}</desc>`);
  out.push(`<style>${css(P, theme, tint)}${L.collapsed ? rowCss(P) : ''}</style>`);
  out.push(defs(P));
  out.push(`<rect class="bg" x="0" y="0" width="${W}" height="${H}"/>`);
  if (L.band) {
    const b = L.band;
    out.push(`<g class="amn-band"><rect x="0" y="${f(b.y)}" width="${f(W)}" height="${f(b.h)}" class="mband"/>` +
      `<path d="M0 ${f(b.y)}H${f(W)}" stroke="currentColor" stroke-width="1" stroke-dasharray="2 4" opacity=".5"/>` +
      `<text x="16" y="${f(b.y + 20)}" class="el b">${esc(b.label)}</text></g>`);
  }
  const conts = Object.values(L.containers).sort((a, b) => depth(a.id, L) - depth(b.id, L));
  for (const c of conts) {
    const cls = 'amn-el amn-container' + (c.el && c.el.inferred ? ' inferred' : '');
    out.push(`<g class="${cls}"${attrList({ 'data-id': c.virtual ? null : c.id, 'data-kind': c.kind, 'data-virtual': c.virtual ? 'true' : null })}>${drawContainer(c)}</g>`);
  }
  for (const e of L.edges) {
    if (e.connector && e.connector.synthetic) {
      // implied by the model (hook attachment, API tool to its system): not a connector, so no index
      out.push(`<g class="amn-implied" data-kind="${esc(e.kind)}" data-from="${esc(e.from)}" data-to="${esc(e.to)}">${drawEdge(P, e)}</g>`);
      continue;
    }
    out.push(`<g class="amn-conn" data-index="${e.connectorIndex}" data-kind="${esc(e.kind)}" data-from="${esc(e.connector.from)}" data-to="${esc(e.connector.to)}">${drawEdge(P, e)}</g>`);
  }
  const nodes = Object.values(L.nodes);
  for (const n of nodes) {
    const cls = 'amn-el' + (n.el.inferred ? ' inferred' : '');
    out.push(`<g class="${cls}" data-id="${esc(n.id)}" data-kind="${esc(n.el.kind)}" data-family="${esc(n.family)}">${drawNode(n)}</g>`);
  }
  for (const e of L.edges) {
    if (e.connector && e.connector.synthetic) continue;
    const t = drawEdgeText(e);
    if (t) out.push(`<g class="amn-conn-label" data-index="${e.connectorIndex}">${t}</g>`);
  }
  const es = L.view.elementSteps || {};
  for (const [id, ns] of Object.entries(es)) {
    const n = L.nodes[id];
    if (!n) continue;
    out.push(`<g class="amn-el-steps" data-id="${esc(id)}">${ns.map((k, i) => stepBadge(n.x + (n.m.untrusted ? 26 : 4) + i * 22, n.y - 2, k)).join('')}</g>`);
  }
  if (legend.svg) out.push(legend.svg);
  if (credit) out.push(drawCredit(W, H - CREDIT_H));
  out.push('</svg>');
  return out.join('');
}

return { typedGlyph: typedGlyph, THEMES: THEMES, css: css, pathD: pathD, pointAlong: pointAlong, eventGlyph: eventGlyph, depth: depth, CREDIT_TEXT: CREDIT_TEXT, CREDIT_H: CREDIT_H, creditWidth: creditWidth, toSVG: toSVG };
})();

// ---- src/render/index.js
const __m2 = (function () {
// AMN renderer: automatic layout and SVG output.
const bigReason = __m3.bigReason;
const layout = __m7.layout; const viewFilter = __m7.viewFilter;
const toSVG = __m12.toSVG;

/**
 * Render a model to a standalone SVG string.
 * @param {object} model AMN JSON model
 * @param {{view?: string|object, theme?: 'light'|'dark', tint?: boolean, idPrefix?: string, legend?: boolean, credit?: boolean, collapsed?: boolean}} [opts]
 *   collapsed: list each agent's tools, skills, prompts, hooks and own stores inside its box (default false: the exploded view)
 *   legend: draw the key of symbols used (default true)
 *   credit: draw the "Made with AMN" link under the diagram (default true)
 */
function render(model, opts = {}) {
  const L = layout(model, opts);
  return toSVG(L, model, opts);
}



return { bigReason: bigReason, layout: layout, viewFilter: viewFilter, render: render };
})();

// ---- src/parse.js
const __m14 = (function () {
// @ts-check
/**
 * AMN text syntax → JSON model, following docs/model.md section 5.
 *
 * @module parse
 */

const AMN_VERSION = __m4.AMN_VERSION; const ARROWS = __m4.ARROWS; const CLAUSE_KEYWORDS = __m4.CLAUSE_KEYWORDS; const REF_CLAUSES = __m4.REF_CLAUSES; const SIMPLE_KEYWORDS = __m4.SIMPLE_KEYWORDS; const BRIEF_FIELDS = __m4.BRIEF_FIELDS; const KEYWORD_TO_KIND = __m4.KEYWORD_TO_KIND; const ELEMENT_KINDS = __m4.ELEMENT_KINDS; const START_TRIGGERS = __m4.START_TRIGGERS; const TRIGGER_ALIASES = __m4.TRIGGER_ALIASES; const END_OUTCOMES = __m4.END_OUTCOMES; const OUTCOME_ALIASES = __m4.OUTCOME_ALIASES; const ENV_KINDS = __m4.ENV_KINDS; const ENV_ALIASES = __m4.ENV_ALIASES; const TRUST_LEVELS = __m4.TRUST_LEVELS; const SIDES = __m4.SIDES; const CONTEXT_KINDS = __m4.CONTEXT_KINDS; const CONTEXT_MODES = __m4.CONTEXT_MODES; const ORDER_KINDS = __m4.ORDER_KINDS; const coreKind = __m4.coreKind; const effectiveKind = __m4.effectiveKind;

/** A syntax error in AMN text, with a 1-based line and column. */
class AmnSyntaxError extends SyntaxError {
  /**
   * @param {string} reason what went wrong, without the position
   * @param {number} line 1-based line
   * @param {number} column 1-based column
   */
  constructor(reason, line, column) {
    super(`${reason} (line ${line}, column ${column})`);
    this.name = 'AmnSyntaxError';
    this.reason = reason;
    this.line = line;
    this.column = column;
  }
}

/**
 * @typedef {object} Token
 * @property {'word'|'string'|'number'|'arrow'|'punct'|'value'|'label'|'nl'|'eof'} type
 * @property {string} value  text (decoded for strings, values and labels)
 * @property {number} line
 * @property {number} col
 * @property {boolean} [quoted]  for `value` tokens: written as a string
 * @property {boolean} [startsLine]  a `gets`, `does` or `gives` that starts a continuation line
 */

const ARROW_TOKENS = ['->', '=>>', '=>', '~>', '..>'];
const ARROW_CHARS = '-<>=~.';
const PUNCT = ',{}()[]*';
const BARE_VALUE_STOP = new Set([' ', '\t', ',', ';', '{', '}', '(', ')', '[', ']', '"', '#', '=']);

/** @param {string} c */
const isLetter = (c) => (c >= 'A' && c <= 'Z') || (c >= 'a' && c <= 'z');
/** @param {string} c */
const isDigit = (c) => c >= '0' && c <= '9';
/** @param {string} c */
const isIdentChar = (c) => isLetter(c) || isDigit(c) || c === '_' || c === '-';

/**
 * Split AMN text into tokens. Statement ends (line breaks and `;`) become `nl`
 * tokens, except a line break before a line that starts with a clause keyword
 * or with `gets=`, `does=` or `gives=` (that line continues the declaration before it).
 *
 * @param {string} text
 * @returns {Token[]}
 */
function tokenize(text) {
  /** @type {Token[]} */
  const tokens = [];
  const lines = String(text).split(/\r?\n/);
  for (let li = 0; li < lines.length; li++) {
    const src = lines[li];
    const line = li + 1;
    let i = 0;
    /** @param {Token['type']} type @param {string} value @param {number} at @param {object} [extra] */
    const push = (type, value, at, extra) => tokens.push({ type, value, line, col: at + 1, ...extra });
    /** @param {string} msg @param {number} at */
    const fail = (msg, at) => { throw new AmnSyntaxError(msg, line, at + 1); };

    /** Read a double-quoted string starting at src[i] === '"'. */
    const readString = () => {
      const start = i;
      i++;
      let out = '';
      while (i < src.length) {
        const c = src[i];
        if (c === '\\' && (src[i + 1] === '"' || src[i + 1] === '\\')) { out += src[i + 1]; i += 2; continue; }
        if (c === '"') { i++; return out; }
        out += c;
        i++;
      }
      return fail('unterminated string: a string must close with " on the same line', start);
    };

    while (i < src.length) {
      const c = src[i];
      if (c === ' ' || c === '\t') { i++; continue; }
      if (c === '#') break;
      const at = i;
      if (c === ';') { push('nl', ';', at); i++; continue; }
      if (c === '"') { const s = readString(); push('string', s, at); continue; }
      if (isLetter(c)) {
        let word = readIdent();
        if (src[i] === ':' && isLetter(src[i + 1] || '')) { i++; word += ':' + readIdent(); }
        if (src[i] === '.' && isLetter(src[i + 1] || '')) { i++; word += '.' + readIdent(); }
        push('word', word, at);
        continue;
      }
      if (isDigit(c)) {
        const m = /^\d+(?:\.\d+)?/.exec(src.slice(i));
        push('number', /** @type {RegExpExecArray} */ (m)[0], at);
        i += /** @type {RegExpExecArray} */ (m)[0].length;
        continue;
      }
      if (c === '=' && src[i + 1] !== '>') {
        push('punct', '=', at);
        i++;
        while (src[i] === ' ' || src[i] === '\t') i++;
        const vAt = i;
        if (src[i] === '"') { const s = readString(); push('value', s, vAt, { quoted: true }); continue; }
        let v = '';
        for (;;) {
          while (i < src.length && !BARE_VALUE_STOP.has(src[i])) v += src[i++];
          if (src[i] === ',' && i + 1 < src.length && !BARE_VALUE_STOP.has(src[i + 1]) && v) { v += ','; i++; continue; }
          break;
        }
        if (!v) fail("expected a value after '='", vAt);
        push('value', v, vAt);
        continue;
      }
      if (ARROW_CHARS.includes(c)) {
        const arrow = ARROW_TOKENS.find((a) => src.startsWith(a, i));
        if (arrow) { push('arrow', arrow, at); i += arrow.length; continue; }
        let run = '';
        while (i < src.length && ARROW_CHARS.includes(src[i])) run += src[i++];
        const old = run === '-->' ? " ('-->' was removed: use '->' into an a2a or event start)" : run === '<=' ? " ('<=' was removed: a delegate returns by default)" : '';
        fail(`unknown arrow '${run}'; arrows are ${ARROW_TOKENS.join(' ')}${old}`, at);
      }
      if (c === ':') {
        i++;
        while (src[i] === ' ' || src[i] === '\t') i++;
        let label;
        if (src[i] === '"') {
          label = readString();
          while (src[i] === ' ' || src[i] === '\t') i++;
          if (i < src.length && src[i] !== ';' && src[i] !== '#') fail('unexpected text after a quoted label', i);
        } else {
          let end = i;
          while (end < src.length && src[end] !== ';' && src[end] !== '#') end++;
          label = src.slice(i, end).trim();
          i = end;
        }
        if (!label) fail("expected a label after ':'", at);
        push('label', label, at);
        continue;
      }
      if (PUNCT.includes(c)) { push('punct', c, at); i++; continue; }
      fail(`unexpected character '${c}'`, at);
    }
    push('nl', '\n', src.length);

    function readIdent() {
      let s = src[i++];
      while (i < src.length && isIdentChar(src[i])) {
        // A '-' that starts an arrow (`a->b`) ends the identifier.
        if (src[i] === '-' && src[i + 1] === '>') break;
        s += src[i++];
      }
      return s;
    }
  }
  tokens.push({ type: 'eof', value: '', line: lines.length, col: (lines[lines.length - 1] || '').length + 1 });

  // Join continuation lines: drop line breaks before a line starting with a clause keyword, or with what an agent gets, does or gives.
  /** @type {Token[]} */
  const out = [];
  for (let k = 0; k < tokens.length; k++) {
    const t = tokens[k];
    if (t.type === 'nl' && t.value === '\n') {
      let m = k;
      while (tokens[m].type === 'nl' && tokens[m].value === '\n') m++;
      const first = tokens[m];
      const after = tokens[m + 1];
      const attr = !!after && after.type === 'punct' && after.value === '=';
      const brief = attr && BRIEF_FIELDS.some(([f]) => f === first.value);
      if (first.type === 'word' && (brief || (CLAUSE_KEYWORDS.includes(first.value) && !attr))
        && out.length && out[out.length - 1].type !== 'nl') {
        if (brief) first.startsLine = true;
        k = m - 1;
        continue;
      }
    }
    out.push(t);
  }
  return out;
}

/** @param {Token} t */
function describe(t) {
  switch (t.type) {
    case 'nl': return t.value === ';' ? "';'" : 'end of line';
    case 'eof': return 'end of file';
    case 'string': return `string "${t.value}"`;
    case 'label': return `label ': ${t.value}'`;
    case 'value': return `value '${t.value}'`;
    default: return `'${t.value}'`;
  }
}

/** kebab-case → camelCase (`max-turns` → `maxTurns`). @param {string} key */
const camel = (key) => key.replace(/-+([A-Za-z0-9])/g, (_, c) => c.toUpperCase());

/** @param {Token} t @returns {string | number | boolean} */
function convertValue(t) {
  if (t.quoted) return t.value;
  if (t.value === 'true') return true;
  if (t.value === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(t.value)) return Number(t.value);
  return t.value;
}

const CONTAINER_KEYWORDS = ['env'];

/** v0.1 keywords that v0.2 removed, with what to write instead. */
const REMOVED_KEYWORDS = {
  orchestrator: "write 'agent'; the delegate arrows show that it routes work",
  subagent: "write 'agent'; an agent that something delegates to is drawn dashed",
  exec: "write 'tool … side=write provider=builtin'",
  retrieval: "write 'tool … side=read'",
  fewshot: "write 'prompt'",
  memory: "write 'store'",
  knowledge: "write 'store'",
  guardrail: "write 'gate … by=code' or 'gate … by=model'",
  approval: "write 'gate' (a person approves by default)",
  evaluator: "write a 'modelcall' followed by a 'decision'",
  parallel: "delegate to several agents ('a => b, c') or use a fan-out count ('a =>[3] b')",
  boundary: "write 'env third-party { … }' or add trust=third-party to an env",
  group: 'groups were removed; use an env, or leave the elements ungrouped',
  window: 'context windows were removed; list what an agent reads with reads',
  wait: 'wait events were removed; use a gate or a decision',
  error: "error events were removed; draw a labelled branch to 'end failed'",
  profile: 'profiles were removed in v0.2',
  router: "write a 'model' and list fallbacks with 'on a, b'",
};
const ALL_KEYWORDS = new Set([...Object.keys(KEYWORD_TO_KIND), 'models', 'step']);

/**
 * @typedef {object} Rec  bookkeeping for one element id
 * @property {Record<string, any>} el  the element object
 * @property {boolean} declared
 * @property {number} line  line of first mention
 * @property {string} [refKind]  kind from a typed ref `k:id`, used if never declared
 * @property {string} [inFrom]  id whose `in` this element copies at the end
 * @property {boolean} [inAlways]  copy `inFrom` even though declared (tools of an mcp server)
 */

/** @typedef {{ id: string, tok: Token, refKind?: string }} Ref */
/**
 * @typedef {{ type: 'attr', key: string, value: any, tok: Token }
 *   | { type: 'on', refs: Ref[] }
 *   | { type: 'refs', kind: string, refs: Ref[], attrs: { key: string, value: any, tok: Token }[] }
 *   | { type: 'tools', tools: { name: string, side?: string, tok: Token }[], tok: Token }
 *   | { type: 'loop', attrs: { key: string, value: any, tok: Token }[] }
 *   | { type: 'via', value: string }
 *   | { type: 'at', ref: Ref }} Clause
 */

class Parser {
  /** @param {Token[]} tokens */
  constructor(tokens) {
    this.tokens = tokens;
    this.pos = 0;
    /** @type {Map<string, Rec>} */
    this.recs = new Map();
    /** @type {string[]} */
    this.order = [];
    /** @type {Record<string, any>[]} */
    this.connectors = [];
    /** @type {Record<string, any>[]} */
    this.steps = [];
    /** @type {string[]} */
    this.containers = [];
    /** @type {boolean} */
    this.runMode = false;
    /** @type {string | undefined} */
    this.title = undefined;
  }

  // -- token helpers --------------------------------------------------------

  peek(k = 0) { return this.tokens[Math.min(this.pos + k, this.tokens.length - 1)]; }
  next() { const t = this.peek(); if (t.type !== 'eof') this.pos++; return t; }
  /** @param {Token['type']} type @param {string} [value] */
  is(type, value, k = 0) { const t = this.peek(k); return t.type === type && (value === undefined || t.value === value); }
  /** @param {string} msg @param {Token} [t] @returns {never} */
  fail(msg, t = this.peek()) { throw new AmnSyntaxError(msg, t.line, t.col); }
  /** @param {Token['type']} type @param {string | undefined} value @param {string} what */
  expect(type, value, what) {
    if (!this.is(type, value)) this.fail(`expected ${what}, found ${describe(this.peek())}`);
    return this.next();
  }
  skipNl() { while (this.is('nl')) this.next(); }
  /** A plain element id (no `k:` prefix). */
  expectId(what = 'an identifier') {
    const t = this.expect('word', undefined, what);
    if (t.value.includes(':')) this.fail(`'${t.value}' is not a valid identifier here`, t);
    return t;
  }
  endStatement() {
    const t = this.peek();
    if (t.type === 'nl') { this.next(); return; }
    if (t.type === 'eof' || (t.type === 'punct' && t.value === '}')) return;
    if (t.type === 'label') this.fail("a ': label' can only end a flow statement", t);
    this.fail(`unexpected ${describe(t)}; expected the end of the statement`, t);
  }

  // -- element bookkeeping --------------------------------------------------

  /** Note a mention of `id`, creating its slot in the element order. @param {string} id @param {Token} tok */
  mention(id, tok) {
    let rec = this.recs.get(id);
    if (!rec) {
      rec = { el: { id }, declared: false, line: tok.line };
      this.recs.set(id, rec);
      this.order.push(id);
    }
    return rec;
  }

  /** @param {string} id */
  taken(id) { const r = this.recs.get(id); return !!(r && r.declared); }

  /** @param {string} base */
  autoId(base) {
    if (!this.taken(base)) return base;
    let n = 2;
    while (this.taken(`${base}-${n}`)) n++;
    return `${base}-${n}`;
  }

  /**
   * Declare an element. The innermost open container becomes its `in`.
   * @param {string} id @param {string} kind @param {Token} tok @param {string} [label]
   */
  declare(id, kind, tok, label) {
    const rec = this.mention(id, tok);
    if (rec.declared) this.fail(`duplicate id '${id}' (already declared on line ${rec.line})`, tok);
    rec.declared = true;
    rec.line = tok.line;
    rec.el.kind = kind;
    if (label !== undefined) rec.el.label = label;
    const container = this.containers[this.containers.length - 1];
    if (container) rec.el.in = container;
    return rec.el;
  }

  /** @param {Record<string, any>} c */
  connect(c) { this.connectors.push(c); return c; }

  // -- document -------------------------------------------------------------

  parseDocument() {
    this.skipNl();
    this.parseHeader();
    for (;;) {
      this.skipNl();
      if (this.is('eof')) break;
      if (this.is('punct', '}')) this.fail("unexpected '}' with no open block");
      this.parseStatement();
      this.endStatement();
    }
    return this.finish();
  }

  parseHeader() {
    const t = this.peek();
    if (!this.is('word', 'amn')) this.fail(`a document must start with 'amn ["Title"]', found ${describe(t)}`);
    this.next();
    const v = this.peek();
    if (v.type === 'word' && v.value === 'run') { this.next(); this.runMode = true; } else if (v.type === 'word' && !CLAUSE_KEYWORDS.includes(v.value)) {
      const old = ['structure', 'flow', 'context', 'deployment'].includes(v.value) ? ' (AMN 0.2 has one diagram instead of views)' : '';
      this.fail(`unexpected ${describe(v)}; the header is 'amn ["Title"]' or 'amn run ["Title"]'${old}`, v);
    }
    if (this.is('string')) this.title = this.next().value;
    const t2 = this.peek();
    if (t2.type === 'word' && CLAUSE_KEYWORDS.includes(t2.value)) this.fail(`clause '${t2.value}' must follow a declaration on the line before`, t2);
    this.endStatement();
  }

  /** Parse statements until the closing '}' of a block. @param {Token} open */
  parseBlock(open) {
    for (;;) {
      this.skipNl();
      if (this.is('punct', '}')) { this.next(); return; }
      if (this.is('eof')) this.fail(`unclosed block: '{' opened on line ${open.line} has no matching '}'`, open);
      this.parseStatement();
      this.endStatement();
    }
  }

  parseStatement() {
    const t = this.peek();
    if (t.type !== 'word') this.fail(`unexpected ${describe(t)} at the start of a statement`);
    const nxt = this.peek(1);
    const kw = t.value;
    if (kw === 'amn') this.fail("the 'amn' header may appear only once, at the start");
    if (kw === 'models' && nxt.type === 'punct' && nxt.value === '{') return this.parseModels();
    if (kw === 'step' && nxt.type === 'word') return this.parseStep();
    if (CONTAINER_KEYWORDS.includes(kw) && nxt.type === 'word') return this.parseContainer();
    if (kw === 'model' && nxt.type === 'word') {
      this.fail("'model' declarations go inside a 'models { … }' block");
    }
    if (CLAUSE_KEYWORDS.includes(kw) && !(nxt.type === 'punct' && nxt.value === '=')) {
      this.fail(`clause '${kw}' must follow a declaration on the line before`);
    }
    const nodes = this.parseNodeList();
    if (this.is('arrow')) return this.parseFlow(nodes);
    const ref = nodes.find((n) => !n.decl);
    if (ref) {
      const after = this.peek();
      if (nodes.length === 1 && (after.type === 'word' || after.type === 'string')) {
        const hint = /** @type {Record<string,string>} */ (REMOVED_KEYWORDS)[ref.tok.value];
        this.fail(hint ? `'${ref.tok.value}' is not in AMN 0.2: ${hint}` : `unknown keyword '${ref.tok.value}'`, ref.tok);
      }
      this.fail(`expected an arrow after '${ref.tok.value}', found ${describe(after)}`, after);
    }
    const end = nodes.find((n) => n.end);
    if (end) this.fail("'end' events can only be written inside a flow statement (for example 'a -> end returned')", end.tok);
    return undefined;
  }

  parseModels() {
    this.next();
    const open = this.next();
    for (;;) {
      this.skipNl();
      if (this.is('punct', '}')) { this.next(); return; }
      if (this.is('eof')) this.fail(`unclosed block: '{' opened on line ${open.line} has no matching '}'`, open);
      const kwTok = this.peek();
      if (!(kwTok.type === 'word' && kwTok.value === 'model')) {
        this.fail(`expected 'model' inside models { }, found ${describe(kwTok)}`);
      }
      this.next();
      const idTok = this.expectId('a model id');
      const label = this.is('string') ? this.next().value : undefined;
      const el = this.declare(idTok.value, KEYWORD_TO_KIND[kwTok.value], idTok, label);
      this.applyClauses(el, this.parseClauses());
      this.endStatement();
    }
  }

  /**
   * `env [<env-kind>] <id> ["Label"] [attrs] { … }`. The kind is optional: a
   * third-party place whose host is unknown is written `env third-party { … }`.
   */
  parseContainer() {
    this.next();
    let env;
    const first = this.peek();
    const firstEnv = first.type === 'word' ? (/** @type {Record<string,string>} */ (ENV_ALIASES)[first.value] || first.value) : '';
    if (first.type === 'word' && this.is('word', undefined, 1) && !this.is('punct', '=', 2)) {
      if (!ENV_KINDS.includes(firstEnv)) {
        this.fail(`unknown environment kind '${first.value}'; expected one of ${ENV_KINDS.join(', ')} (or client)`, first);
      }
      this.next();
      env = firstEnv;
    }
    const idTok = this.expectId('an id for the environment');
    let id = idTok.value;
    if (TRUST_LEVELS.includes(id) && this.taken(id)) id = this.autoId(id);
    const label = this.is('string') ? this.next().value : undefined;
    const el = this.declare(id, 'environment', idTok, label);
    if (env) el.env = env;
    this.applyClauses(el, this.parseClauses());
    if (el.trust === undefined && TRUST_LEVELS.includes(idTok.value) && idTok.value !== 'internal') el.trust = idTok.value;
    this.skipNl();
    const open = this.expect('punct', '{', "'{' to open the env block");
    this.containers.push(id);
    this.parseBlock(open);
    this.containers.pop();
  }

  parseStep() {
    this.next();
    const fromTok = this.expectId('the acting element of the step');
    this.mention(fromTok.value, fromTok);
    /** @type {Record<string, any>} */
    const step = { from: fromTok.value };
    if (this.is('arrow')) {
      const arrow = this.next();
      const toTok = this.expectId('the target of the step');
      this.mention(toTok.value, toTok);
      step.to = toTok.value;
      step.kind = ARROWS[/** @type {keyof typeof ARROWS} */ (arrow.value)];
    }
    if (this.is('string')) step.summary = this.next().value;
    for (const c of this.parseClauses({ allowKind: true })) {
      if (c.type !== 'attr') this.fail('a step takes only key=value attributes');
      step[c.key] = c.value;
    }
    this.steps.push(step);
  }

  // -- nodes and flows ------------------------------------------------------

  /**
   * @typedef {{ ids: string[], decl: boolean, end?: boolean, tok: Token }} Node
   */

  /** @returns {Node[]} */
  parseNodeList() {
    const nodes = [this.parseNode()];
    while (this.is('punct', ',')) {
      this.next();
      nodes.push(this.parseNode());
    }
    return nodes;
  }

  /** @returns {Node} */
  parseNode() {
    const t = this.peek();
    if (t.type !== 'word') this.fail(`expected an element, found ${describe(t)}`);
    const nxt = this.peek(1);
    const kw = t.value;
    if (kw === 'end' && nxt.type === 'word') return this.parseEnd();
    if (kw === 'start' && nxt.type === 'word') return this.parseEvent();
    if (SIMPLE_KEYWORDS.includes(kw) && nxt.type === 'word') return this.parseDeclGroup();
    if (CONTAINER_KEYWORDS.includes(kw) && nxt.type === 'word') this.fail(`a ${kw} block cannot appear inside a flow statement`);
    if (kw === 'model' && nxt.type === 'word') this.fail("'model' declarations go inside a 'models { … }' block");
    this.next();
    if (kw.includes(':')) {
      this.fail(`typed reference '${kw}' is only allowed in reads/writes/readwrites clauses (to label a connector, put a space after ':')`, t);
    }
    this.mention(kw, t);
    return { ids: [kw], decl: false, tok: t };
  }

  /** `<keyword> id ["Label"] {, id ["Label"]} <clauses…>` @returns {Node} */
  parseDeclGroup() {
    const kwTok = this.next();
    const kind = KEYWORD_TO_KIND[kwTok.value];
    /** @type {{ tok: Token, label?: string }[]} */
    const items = [];
    for (;;) {
      const idTok = this.expectId(`an id after '${kwTok.value}'`);
      items.push({ tok: idTok, label: this.is('string') ? this.next().value : undefined });
      if (this.is('punct', ',') && this.is('word', undefined, 1) && !ALL_KEYWORDS.has(this.peek(1).value)) {
        this.next();
        continue;
      }
      break;
    }
    const els = items.map((it) => this.declare(it.tok.value, kind, it.tok, it.label));
    const clauses = this.parseClauses({ allowAt: kind === 'hook' });
    for (const el of els) this.applyClauses(el, clauses);
    return { ids: els.map((e) => e.id), decl: true, tok: kwTok };
  }

  /** `start <trigger> [id] ["Label"] …` @returns {Node} */
  parseEvent() {
    const kwTok = this.next();
    const trigTok = this.expectId('a trigger');
    const trigger = /** @type {Record<string,string>} */ (TRIGGER_ALIASES)[trigTok.value] || trigTok.value;
    if (!START_TRIGGERS.includes(trigger)) {
      this.fail(`unknown start trigger '${trigTok.value}'; expected one of ${START_TRIGGERS.join(', ')}`, trigTok);
    }
    const idTok = this.optionalEventId();
    const label = this.is('string') ? this.next().value : undefined;
    const id = idTok ? idTok.value : this.autoId('start');
    const el = this.declare(id, 'start', idTok || kwTok, label);
    el.trigger = trigger;
    this.applyClauses(el, this.parseClauses());
    return { ids: [id], decl: true, tok: kwTok };
  }

  /** An optional event id: a word that is not a clause keyword or an attribute key. */
  optionalEventId() {
    const t = this.peek();
    if (t.type !== 'word' || CLAUSE_KEYWORDS.includes(t.value)) return undefined;
    if (this.is('punct', '=', 1)) return undefined;
    return this.expectId();
  }

  /** `end <outcome> ["Label"] [attrs]` — always a new element. @returns {Node} */
  parseEnd() {
    const kwTok = this.next();
    const outTok = this.expectId('an end outcome');
    const outcome = /** @type {Record<string,string>} */ (OUTCOME_ALIASES)[outTok.value] || outTok.value;
    if (!END_OUTCOMES.includes(outcome)) {
      this.fail(`unknown end outcome '${outTok.value}'; expected one of ${END_OUTCOMES.join(', ')}`, outTok);
    }
    const label = this.is('string') ? this.next().value : undefined;
    const id = this.autoId(`end-${outcome}`);
    const el = this.declare(id, 'end', kwTok, label);
    el.outcome = outcome;
    this.applyClauses(el, this.parseClauses());
    return { ids: [id], decl: true, end: true, tok: kwTok };
  }

  /** @param {Node[]} first */
  parseFlow(first) {
    let left = first.flatMap((n) => n.ids);
    /** @type {Record<string, any>[]} */
    let lastMade = [];
    while (this.is('arrow')) {
      const arrow = this.next();
      /** @type {{ returns?: boolean, count?: number | string, async?: boolean, context?: string, order?: number }} */
      const fan = {};
      if (arrow.value === '=>>') fan.returns = false;
      if (this.is('punct', '[')) {
        const delegate = arrow.value === '=>' || arrow.value === '=>>';
        if (!delegate && !ORDER_KINDS.has(ARROWS[/** @type {keyof typeof ARROWS} */ (arrow.value)])) this.fail(`'${arrow.value}' takes no options in '[…]'`);
        this.next();
        if (delegate) this.parseDelegateOptions(fan);
        this.parseOrder(fan);
        this.expect('punct', ']', "']' to close the options");
      }
      if (this.is('nl') || this.is('eof') || this.is('label')) this.fail(`expected an element after '${arrow.value}'`);
      const right = this.parseNodeList().flatMap((n) => n.ids);
      const kind = ARROWS[/** @type {keyof typeof ARROWS} */ (arrow.value)];
      lastMade = [];
      for (const l of left) {
        for (const r of right) {
          lastMade.push(this.connect({ from: l, to: r, kind, ...fan }));
        }
      }
      left = right;
    }
    if (this.is('label')) {
      const label = this.next().value;
      for (const c of lastMade) c.label = label;
    }
  }

  /**
   * The `count, async, context=full|brief` part of `[…]`, after the `[`. Each part is optional, in that order.
   * @param {{ count?: number | string, async?: boolean, context?: string }} fan
   */
  parseDelegateOptions(fan) {
    const n = this.peek();
    if (n.type === 'number' && /^\d+$/.test(n.value) && Number(n.value) >= 1) fan.count = Number(n.value);
    else if (n.type === 'punct' && n.value === '*') fan.count = '*';
    else if (n.type !== 'word') this.fail(`expected a count (a whole number from 1, or *), 'async', 'context=' or 'order=' in '[…]', found ${describe(n)}`);
    if (fan.count !== undefined) {
      this.next();
      if (this.is('punct', ',')) this.next();
    }
    if (this.is('word') && !this.is('punct', '=', 1)) {
      const m = this.next();
      if (m.value !== 'async') this.fail(`unknown mode '${m.value}'; expected async`, m);
      fan.async = true;
      if (this.is('punct', ',')) this.next();
    }
    if (this.is('word', 'context')) {
      const k = this.next();
      if (!this.is('punct', '=')) this.fail("expected '=' after 'context'", k);
      this.next();
      const v = this.expect('value', undefined, 'full or brief');
      if (!CONTEXT_MODES.includes(v.value)) this.fail(`unknown context '${v.value}'; expected one of ${CONTEXT_MODES.join(', ')}`, v);
      fan.context = v.value;
      if (this.is('punct', ',') && !this.is('punct', ']', 1)) this.next();
    }
  }

  /** `order=<n>`, the last option in `[…]`; the only one on `->` and `~>`. @param {{ order?: number }} fan */
  parseOrder(fan) {
    if (this.is('punct', ']') && Object.keys(fan).length) return;
    const k = this.next();
    if (k.type !== 'word' || k.value !== 'order' || !this.is('punct', '=')) this.fail(`unknown option ${describe(k)}; expected order=1, or context=full or context=brief on a delegate`, k);
    this.next();
    const v = this.expect('value', undefined, 'a whole number from 1');
    const n = convertValue(v);
    if (typeof n !== 'number' || !Number.isInteger(n) || n < 1) this.fail(`"order" must be a whole number from 1, found '${v.value}'`, v);
    fan.order = /** @type {number} */ (n);
  }

  // -- clauses --------------------------------------------------------------

  /** @param {{ allowAt?: boolean, allowKind?: boolean }} [opts] @returns {Clause[]} */
  parseClauses(opts = {}) {
    /** @type {Clause[]} */
    const clauses = [];
    /** @type {{ key: string, value: any, tok: Token }[] | null} */
    let attrSink = null;
    for (;;) {
      const t = this.peek();
      if (t.type !== 'word') break;
      if (this.is('punct', '=', 1)) {
        this.next();
        this.next();
        const v = this.expect('value', undefined, 'a value');
        if (t.value.includes(':') || t.value.includes('.')) this.fail(`'${t.value}' is not a valid attribute name`, t);
        const key = camel(t.value);
        if (key === 'id' || (key === 'kind' && !opts.allowKind)) this.fail(`'${key}' cannot be set with an attribute`, t);
        const attr = { key, value: convertValue(v), tok: t };
        if (t.startsLine) attrSink = null; // on its own line it is about the element, not the clause above
        if (attrSink) attrSink.push(attr);
        else clauses.push({ type: 'attr', ...attr });
        continue;
      }
      const kw = t.value;
      if (kw === 'on') {
        this.next();
        clauses.push({ type: 'on', refs: this.parseRefList(false) });
        attrSink = null;
      } else if (kw in REF_CLAUSES) {
        this.next();
        const clause = { type: /** @type {'refs'} */ ('refs'), kind: REF_CLAUSES[/** @type {keyof typeof REF_CLAUSES} */ (kw)], refs: this.parseRefList(true), attrs: [] };
        clauses.push(clause);
        attrSink = clause.attrs;
      } else if (kw === 'tools') {
        this.next();
        /** @type {{ name: string, side?: string, tok: Token }[]} */
        const tools = [];
        do {
          if (tools.length) this.next();
          const nameTok = this.expectId('a tool name');
          if (nameTok.value.includes('.')) this.fail(`tool name '${nameTok.value}' cannot contain '.'`, nameTok);
          /** @type {{ name: string, side?: string, tok: Token }} */
          const tool = { name: nameTok.value, tok: nameTok };
          if (this.is('punct', '(')) {
            this.next();
            const sideTok = this.expectId(`a side effect (${SIDES.join(', ')})`);
            if (!SIDES.includes(sideTok.value)) this.fail(`unknown side '${sideTok.value}'; expected one of ${SIDES.join(', ')}`, sideTok);
            tool.side = sideTok.value;
            this.expect('punct', ')', "')'");
          }
          tools.push(tool);
        } while (this.is('punct', ','));
        clauses.push({ type: 'tools', tools, tok: t });
        attrSink = null;
      } else if (kw === 'loop') {
        this.next();
        const clause = { type: /** @type {'loop'} */ ('loop'), attrs: [] };
        clauses.push(clause);
        attrSink = clause.attrs;
      } else if (kw === 'via') {
        this.next();
        const v = this.peek();
        if (v.type !== 'word' && v.type !== 'string') this.fail(`expected a channel after 'via', found ${describe(v)}`);
        this.next();
        clauses.push({ type: 'via', value: v.value });
        attrSink = null;
      } else if (kw === 'at' && opts.allowAt) {
        this.next();
        const r = this.expectId('the agent the hook is attached to');
        clauses.push({ type: 'at', ref: { id: r.value, tok: r } });
        attrSink = null;
      } else {
        break;
      }
    }
    return clauses;
  }

  /** @param {boolean} typed allow `k:id` refs @returns {Ref[]} */
  parseRefList(typed) {
    /** @type {Ref[]} */
    const refs = [];
    do {
      if (refs.length) this.next();
      const t = this.expect('word', undefined, typed ? 'a reference (id or kind:id)' : 'an id');
      const colon = t.value.indexOf(':');
      if (colon < 0) { refs.push({ id: t.value, tok: t }); continue; }
      if (!typed) this.fail(`'${t.value}': a typed reference is not allowed here`, t);
      const k = t.value.slice(0, colon);
      const kind = coreKind(k);
      if (!kind || ELEMENT_KINDS[kind].container || kind === 'end' || kind === 'start') {
        this.fail(`unknown element keyword '${k}' in reference '${t.value}'`, t);
      }
      refs.push({ id: t.value.slice(colon + 1), tok: t, refKind: kind });
    } while (this.is('punct', ','));
    return refs;
  }

  /** Apply parsed clauses to one declared element. @param {Record<string, any>} el @param {Clause[]} clauses */
  applyClauses(el, clauses) {
    for (const c of clauses) {
      switch (c.type) {
        case 'attr':
          el[c.key] = c.value;
          break;
        case 'on':
          for (const r of c.refs) this.mention(r.id, r.tok);
          el.model = c.refs.length === 1 ? c.refs[0].id : c.refs.map((r) => r.id);
          break;
        case 'refs':
          for (const r of c.refs) {
            const rec = this.mention(r.id, r.tok);
            if (r.refKind && !rec.refKind) { rec.refKind = r.refKind; if (!rec.declared) rec.inFrom = el.id; }
            this.connect(c.kind === 'read' ? { from: r.id, to: el.id, kind: 'read' } : { from: el.id, to: r.id, kind: c.kind });
            for (const a of c.attrs) rec.el[a.key] = a.value;
          }
          break;
        case 'tools': {
          if (effectiveKind(el) !== 'mcp-server') this.fail("a 'tools' clause is only allowed on an mcp declaration", c.tok);
          for (const tool of c.tools) {
            const t = this.declare(`${el.id}.${tool.name}`, 'tool', tool.tok, tool.name);
            if (tool.side) t.side = tool.side;
            t.server = el.id;
            const rec = /** @type {Rec} */ (this.recs.get(t.id));
            rec.inFrom = el.id;
            rec.inAlways = true;
          }
          break;
        }
        case 'loop':
          el.loop = {};
          for (const a of c.attrs) el.loop[a.key] = a.value;
          break;
        case 'via':
          el.channel = c.value;
          break;
        case 'at':
          this.mention(c.ref.id, c.ref.tok);
          el.attachedTo = c.ref.id;
          break;
        default:
          break;
      }
    }
  }

  // -- result ---------------------------------------------------------------

  finish() {
    /** @type {Record<string, any>[]} */
    const elements = [];
    for (const id of this.order) {
      const rec = /** @type {Rec} */ (this.recs.get(id));
      if (!rec.declared) {
        if (!rec.refKind) continue; // undeclared reference: the linter reports it (invalid)
        rec.el.kind = rec.refKind;
        if (rec.el.label === undefined) rec.el.label = id;
      }
      if (rec.inFrom && (!rec.declared || rec.inAlways)) {
        const owner = this.recs.get(rec.inFrom);
        const ownerIn = owner && owner.el.in;
        if (ownerIn !== undefined) rec.el.in = ownerIn;
        else delete rec.el.in;
      }
      elements.push(rec.el);
    }
    const byId = new Map(elements.map((e) => [e.id, e]));
    /** @param {string} from */
    const readOrWrite = (from) => {
      const k = effectiveKind(byId.get(from));
      return k && CONTEXT_KINDS.has(k) ? 'read' : 'write';
    };
    for (const c of this.connectors) if (c.kind === 'read-or-write') c.kind = readOrWrite(c.from);
    for (const s of this.steps) if (s.kind === 'read-or-write') s.kind = readOrWrite(s.from);

    /** @type {Record<string, any>} */
    const doc = { amn: AMN_VERSION };
    if (this.title !== undefined) doc.meta = { title: this.title };
    if (this.runMode) doc.mode = 'run';
    doc.elements = elements.map(orderElementKeys);
    doc.connectors = this.connectors.map(orderConnectorKeys);
    if (this.steps.length) {
      doc.run = {
        steps: this.steps.map((s, i) => {
          const { n, from, to, kind, summary, ...rest } = s;
          return strip({ n: n === undefined ? i + 1 : n, from, to, kind, summary, ...rest });
        }),
      };
    }
    return doc;
  }
}

/** Drop undefined values. @param {Record<string, any>} o */
function strip(o) {
  for (const k of Object.keys(o)) if (o[k] === undefined) delete o[k];
  return o;
}

/** @param {Record<string, any>} el */
function orderElementKeys(el) {
  const { id, kind, label, in: inside, ...rest } = el;
  return strip({ id, kind, label, in: inside, ...rest });
}

/** @param {Record<string, any>} c */
function orderConnectorKeys(c) {
  const { from, to, kind, label, returns, count, async: isAsync, context, order, ...rest } = c;
  return strip({ from, to, kind, label, returns, count, async: isAsync, context, order, ...rest });
}

/**
 * Parse AMN text into a JSON model (docs/model.md).
 *
 * References to ids that are never declared are kept in connectors and run
 * steps so the linter can report them (rule `invalid`); everything else that does not
 * follow the grammar throws an {@link AmnSyntaxError}.
 *
 * @param {string} text
 * @returns {Record<string, any>} the AMN document
 * @throws {AmnSyntaxError}
 */
function parse(text) {
  return new Parser(tokenize(text)).parseDocument();
}

return { AmnSyntaxError: AmnSyntaxError, tokenize: tokenize, parse: parse };
})();

// ---- src/print.js
const __m15 = (function () {
// @ts-check
/**
 * JSON model → canonical AMN text (docs/model.md, "Printing JSON back to text").
 *
 * The printer walks elements and connectors in model order and emits the
 * statements that make a parser rebuild the same arrays in the same order:
 * elements nest in their container blocks, models go in `models { }`
 * blocks, an element's `model` becomes its `on` clause, `read`/`write`/
 * `read-write` connectors become clauses on their owner's declaration where
 * the order allows, and every
 * other connector becomes one flow statement. `end` events are written
 * inline in the first flow statement that reaches them.
 *
 * Text cannot express everything JSON can (meta other than the title,
 * connector ids or `inferred`, nested attribute values, end events without
 * connectors). Those parts are dropped.
 *
 * @module print
 */

const KIND_TO_KEYWORD = __m4.KIND_TO_KEYWORD; const KIND_TO_ARROW = __m4.KIND_TO_ARROW; const ENV_KINDS = __m4.ENV_KINDS; const TRUST_LEVELS = __m4.TRUST_LEVELS; const SIDES = __m4.SIDES; const CONTEXT_KINDS = __m4.CONTEXT_KINDS; const CONTEXT_MODES = __m4.CONTEXT_MODES; const ORDER_KINDS = __m4.ORDER_KINDS; const START_TRIGGERS = __m4.START_TRIGGERS; const END_OUTCOMES = __m4.END_OUTCOMES; const ELEMENT_KINDS = __m4.ELEMENT_KINDS; const effectiveKind = __m4.effectiveKind; const CLAUSE_KEYWORDS = __m4.CLAUSE_KEYWORDS; const briefOf = __m4.briefOf;

const IDENT = /^[A-Za-z][A-Za-z0-9_-]*$/;
const ELEMENT_ID = /^[A-Za-z][A-Za-z0-9_-]*(\.[A-Za-z][A-Za-z0-9_-]*)?$/;
const BARE_VALUE = /^[A-Za-z0-9_.:/@+%$-]+$/;
const CLAUSE_KINDS = new Set(['read', 'write', 'read-write']);
const CLAUSE_WORD = { read: 'reads', write: 'writes', 'read-write': 'readwrites' };

/** Quote a string for AMN text. Line breaks cannot be written and become spaces. @param {string} s */
function quote(s) {
  return `"${String(s).replace(/\r?\n/g, ' ').replace(/\\/g, '\\\\').replace(/"/g, '\\"')}"`;
}

/** Format an attribute value, or undefined if text cannot express it. @param {unknown} v */
function formatValue(v) {
  if (typeof v === 'boolean') return String(v);
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : undefined;
  if (typeof v !== 'string') return undefined;
  if (v !== 'true' && v !== 'false' && !/^-?\d+(\.\d+)?$/.test(v) && BARE_VALUE.test(v)) return v;
  return quote(v);
}

/** `key=value` pairs for an object's fields, skipping `skip` and unprintable values. @param {Record<string, any>} obj @param {Set<string>} skip */
function formatAttrs(obj, skip) {
  const out = [];
  for (const [k, v] of Object.entries(obj)) {
    if (skip.has(k) || !IDENT.test(k)) continue;
    const f = formatValue(v);
    if (f !== undefined) out.push(`${k}=${f}`);
  }
  return out;
}

/** Two or three of an agent's `gets`, `does` and `gives` go on lines of their own. @param {Record<string, any>} e */
const briefLines = (e) => (e.kind === 'agent' && briefOf(e).length > 1
  ? ['gets', 'does', 'gives'].filter((k) => typeof e[k] === 'string').map((k) => `${k}=${quote(e[k])}`) : []);

/** A word that can be written as a bare identifier. @param {unknown} s */
const isWord = (s) => typeof s === 'string' && IDENT.test(s) && !CLAUSE_KEYWORDS.includes(s);

class Printer {
  /** @param {Record<string, any>} model */
  constructor(model) {
    this.model = model;
    /** @type {Record<string, any>[]} */
    this.els = Array.isArray(model.elements) ? model.elements.filter((e) => e && typeof e === 'object') : [];
    /** @type {Record<string, any>[]} */
    this.conns = Array.isArray(model.connectors) ? model.connectors.filter((c) => c && typeof c === 'object') : [];
    /** @type {Map<string, Record<string, any>>} */
    this.byId = new Map();
    /** @type {Map<string, number>} */
    this.index = new Map();
    this.els.forEach((e, i) => {
      if (!this.byId.has(e.id)) { this.byId.set(e.id, e); this.index.set(e.id, i); }
    });
    /** ids whose slot in the element order the text has created */
    this.mentioned = new Set();
    /** ids the text has fully written */
    this.done = new Set();
    /** ids the parser will consider declared at this point (for automatic ids) */
    this.taken = new Set();
    /** connector indexes already written */
    this.printed = new Set();
    this.p = 0; // first element index not yet mentioned
    this.j = 0; // first connector index not yet printed
    /** @type {string[]} open container ids */
    this.stack = [];
    /** @type {string[]} */
    this.lines = [];
    /** container id → ids of elements inside it at any depth */
    /** @type {Map<string, string[]>} */
    this.descendants = new Map();
    for (const e of this.els) {
      for (const c of this.chain(e.in)) {
        if (!this.descendants.has(c)) this.descendants.set(c, []);
        /** @type {string[]} */ (this.descendants.get(c)).push(e.id);
      }
    }
  }

  /** Container ids from `id` outwards (cycle-safe). @param {unknown} id */
  chain(id) {
    const out = [];
    let cur = id;
    while (typeof cur === 'string' && !out.includes(cur)) {
      out.push(cur);
      const el = this.byId.get(cur);
      cur = el && el.in;
    }
    return out;
  }

  get indent() { return '  '.repeat(this.stack.length + 1); }
  /** @param {string} text */
  emit(text) { this.lines.push(this.indent + text); }

  // -- element order bookkeeping --------------------------------------------

  advance() { while (this.p < this.els.length && this.mentioned.has(this.els[this.p].id)) this.p++; }

  /**
   * Can these ids be mentioned now, in this order, without changing the element order?
   * @param {string[]} ids @param {(id: string) => boolean} [allowNew] which new ids may be created here
   */
  canMention(ids, allowNew = () => true) {
    const seen = new Set();
    let p = this.p;
    for (const id of ids) {
      if (this.mentioned.has(id) || seen.has(id) || !this.byId.has(id)) continue;
      while (p < this.els.length && (this.mentioned.has(this.els[p].id) || seen.has(this.els[p].id))) p++;
      if (p >= this.els.length || this.els[p].id !== id || !allowNew(id)) return false;
      seen.add(id);
    }
    return true;
  }

  /** @param {string} id */
  mention(id) {
    if (!this.byId.has(id)) return;
    this.mentioned.add(id);
    this.advance();
  }

  // -- containers -----------------------------------------------------------

  /**
   * Make `target` the innermost open container if possible, closing blocks as
   * needed. Returns true when an explicit `in=` is needed instead.
   * @param {unknown} target
   */
  enter(target) {
    const chain = typeof target === 'string' ? this.chain(target) : [];
    while (this.stack.length && !chain.includes(this.stack[this.stack.length - 1])) this.close();
    const top = this.stack[this.stack.length - 1];
    return typeof target === 'string' ? top !== target : false;
  }

  close() {
    this.stack.pop();
    this.emit('}');
  }

  /** Close every open block whose contents have all been written. */
  closeFinished() {
    while (this.stack.length) {
      const top = this.stack[this.stack.length - 1];
      const inside = this.descendants.get(top) || [];
      if (!inside.every((id) => this.done.has(id))) break;
      this.close();
    }
  }

  // -- main loop ------------------------------------------------------------

  run() {
    const m = this.model;
    const title = m.meta && typeof m.meta.title === 'string' ? ` ${quote(m.meta.title)}` : '';
    this.lines.push(`amn${m.mode === 'run' ? ' run' : ''}${title}`);

    for (;;) {
      while (this.j < this.conns.length && this.printed.has(this.j)) this.j++;
      const c = this.conns[this.j];
      if (c && this.flowReady(c)) { this.printFlow(this.j); continue; }
      const next = this.els.find((e) => !this.done.has(e.id));
      if (next) {
        if (next.kind === 'end') this.placeEnd(next);
        else this.declare(next);
        this.closeFinished();
        continue;
      }
      if (c) {
        // Only connectors to missing elements or without a text form are left.
        if (this.flowArrow(c)) this.printFlow(this.j);
        else this.printed.add(this.j);
        continue;
      }
      break;
    }
    while (this.stack.length) this.close();
    this.printSteps();
    return this.lines.join('\n') + '\n';
  }

  // -- flow statements ------------------------------------------------------

  /** The arrow for a connector written as a flow statement, if it has one. @param {Record<string, any>} c */
  flowArrow(c) {
    let arrow = /** @type {Record<string, string>} */ (KIND_TO_ARROW)[c.kind];
    if (!arrow) return undefined;
    if (c.kind === 'delegate' && c.returns === false) arrow = '=>>';
    if (c.kind === 'read' || c.kind === 'write') {
      const k = effectiveKind(this.byId.get(c.from));
      const fromContext = !!k && CONTEXT_KINDS.has(k);
      if ((c.kind === 'read') !== fromContext) return undefined;
    }
    if (!ELEMENT_ID.test(String(c.from)) || !ELEMENT_ID.test(String(c.to))) return undefined;
    return arrow;
  }

  /** Ends as written left to right. @param {Record<string, any>} c */
  flowEnds(c) { return [c.from, c.to]; }

  /** Can connector `c` be written now as a flow statement? @param {Record<string, any>} c */
  flowReady(c) {
    if (!this.flowArrow(c)) return false;
    if (CLAUSE_KINDS.has(c.kind) && this.isClauseFor(c, this.owner(c)) && !this.done.has(this.owner(c))) return false;
    return this.canMention(this.flowEnds(c), (id) => this.inlineEnd(id));
  }

  /** @param {string} id */
  inlineEnd(id) {
    const e = this.byId.get(id);
    return !!e && e.kind === 'end' && !this.done.has(id) && END_OUTCOMES.includes(e.outcome);
  }

  /** @param {number} index */
  printFlow(index) {
    const c = this.conns[index];
    const [left, right] = this.flowEnds(c);
    const arrow = this.flowArrow(c) || '->';
    const newEnds = [left, right].filter((id) => !this.mentioned.has(id) && this.inlineEnd(id));
    let needIn = false;
    if (newEnds.length) needIn = this.enter(/** @type {Record<string, any>} */ (this.byId.get(newEnds[0])).in);
    /** @param {string} id */
    const node = (id) => {
      if (this.mentioned.has(id) || !newEnds.includes(id)) { this.mention(id); return String(id); }
      const e = /** @type {Record<string, any>} */ (this.byId.get(id));
      const text = this.endText(e, needIn || (e.in !== undefined && e.in !== this.stack[this.stack.length - 1]));
      this.mention(id);
      this.done.add(id);
      this.taken.add(id);
      return text;
    };
    const l = node(left);
    const parts = [];
    if (c.kind === 'delegate') {
      if (c.count === '*' || (Number.isInteger(c.count) && c.count >= 1)) parts.push(String(c.count));
      if (c.async === true) parts.push('async');
      if (CONTEXT_MODES.includes(c.context)) parts.push(`context=${c.context}`);
    }
    if (ORDER_KINDS.has(c.kind) && Number.isInteger(c.order) && c.order >= 1) parts.push(`order=${c.order}`);
    const fan = parts.length ? `[${parts.join(', ')}]` : '';
    const r = node(right);
    let label = '';
    if (typeof c.label === 'string' && c.label !== '') {
      label = /^[^\s";#][^;#]*$/.test(c.label) && c.label.trim() === c.label ? ` : ${c.label}` : ` : ${quote(c.label)}`;
    }
    this.emit(`${l} ${arrow}${fan} ${r}${label}`);
    this.printed.add(index);
    this.closeFinished();
  }

  /** @param {Record<string, any>} e @param {boolean} withIn */
  endText(e, withIn) {
    const skip = new Set(['id', 'kind', 'label', 'in', 'outcome', 'loop']);
    const parts = ['end', e.outcome];
    if (typeof e.label === 'string') parts.push(quote(e.label));
    parts.push(...formatAttrs(e, skip));
    if (withIn && typeof e.in === 'string') parts.push(`in=${e.in}`);
    return parts.join(' ');
  }

  /** An `end` element is next: write it with the first flow statement that reaches it. @param {Record<string, any>} e */
  placeEnd(e) {
    if (!this.mentioned.has(e.id) && END_OUTCOMES.includes(e.outcome)) {
      for (let k = this.j; k < this.conns.length; k++) {
        if (this.printed.has(k)) continue;
        const c = this.conns[k];
        if ((c.from === e.id || c.to === e.id) && this.flowArrow(c)) {
          this.printFlow(k);
          if (this.done.has(e.id)) return;
          break;
        }
      }
    }
    this.mention(e.id);
    this.done.add(e.id);
    this.emit(`# end event '${e.id}' cannot be written in text: it has no flow connector or no valid outcome`);
  }

  // -- declarations ---------------------------------------------------------

  /** The element that owns a clause connector. @param {Record<string, any>} c */
  owner(c) { return c.kind === 'read' ? c.to : c.from; }

  /** Is `c` a plain clause connector of element `id`? @param {Record<string, any>} c @param {string} id */
  isClauseFor(c, id) {
    if (!CLAUSE_KINDS.has(c.kind) || this.owner(c) !== id) return false;
    const extra = Object.keys(c).filter((k) => !['from', 'to', 'kind'].includes(k));
    return !extra.length;
  }

  /** Can element `ref` be created by a typed reference `k:id` from `owner`? @param {Record<string, any>} ref @param {Record<string, any>} owner */
  typedRefOk(ref, owner) {
    const kind = ref.kind;
    const info = ELEMENT_KINDS[kind];
    if (!info || info.container || info.family === 'event' || kind === 'model') return false;
    if (ref.label !== ref.id || !IDENT.test(ref.id)) return false;
    if (ref.in !== owner.in) return false;
    return true;
  }

  /**
   * Take the clause connectors of `e` that come next in connector order, plus
   * any later ones that have no other text form. Returns clause strings and
   * the ids they create, in order.
   * @param {Record<string, any>} e
   */
  takeClauses(e) {
    /** @type {{ c: Record<string, any>, typed: boolean }[]} */
    const taken = [];
    const typedIds = new Set();
    let k = this.j;
    for (; k < this.conns.length; k++) {
      if (this.printed.has(k)) continue;
      const c = this.conns[k];
      if (!this.isClauseFor(c, e.id)) break;
      const other = c.kind === 'read' ? c.from : c.to;
      if (!this.canMention([other])) break;
      const ref = this.byId.get(other);
      const isNew = !!ref && !this.mentioned.has(other);
      this.mention(other);
      const typed = isNew && !!ref && this.typedRefOk(ref, e);
      if (typed) typedIds.add(other);
      taken.push({ c, typed });
      this.printed.add(k);
    }
    // Clause-only connectors of e further on can only be written here.
    for (; k < this.conns.length; k++) {
      if (this.printed.has(k)) continue;
      const c = this.conns[k];
      if (!CLAUSE_KINDS.has(c.kind) || this.owner(c) !== e.id || this.flowArrow(c)) continue;
      this.mention(c.kind === 'read' ? c.from : c.to);
      taken.push({ c, typed: false });
      this.printed.add(k);
    }

    /** @type {string[]} */
    const clauses = [];
    let i = 0;
    while (i < taken.length) {
      const { c } = taken[i];
      const word = /** @type {Record<string,string>} */ (CLAUSE_WORD)[c.kind];
      const refs = [];
      let attrs = /** @type {string[]} */ ([]);
      while (i < taken.length && taken[i].c.kind === c.kind) {
        const t = taken[i];
        const other = t.c.kind === 'read' ? t.c.from : t.c.to;
        const ref = this.byId.get(other);
        if (t.typed && ref) {
          const a = formatAttrs(ref, new Set(['id', 'kind', 'label', 'in']));
          if (a.length && refs.length) break; // a ref with attributes gets its own clause
          refs.push(`${KIND_TO_KEYWORD[ref.kind]}:${other}`);
          this.done.add(other);
          i++;
          if (a.length) { attrs = a; break; }
        } else {
          refs.push(String(other));
          i++;
        }
      }
      clauses.push([word, refs.join(', '), ...attrs].join(' '));
    }
    for (const id of typedIds) this.done.add(id);
    return clauses;
  }

  /** @param {Record<string, any>} e */
  declare(e) {
    const kind = e.kind;
    if (kind === 'model') return this.declareModels(e);
    const needIn = this.enter(e.in);
    this.mention(e.id);
    this.done.add(e.id);
    const head = this.headFor(e, needIn);
    if (head === undefined) {
      this.emit(`# element '${e.id}' (kind '${kind}') cannot be written in text`);
      return;
    }
    this.taken.add(e.id);
    const isContainer = !!ELEMENT_KINDS[kind] && !!ELEMENT_KINDS[kind].container;
    this.writeDeclaration(head, e, isContainer ? ' {' : '');
    if (isContainer) this.stack.push(e.id);
  }

  /**
   * Write `head` (which already carries any `on` clause), the element's loop
   * and tools, and its clauses on continuation lines.
   * @param {string} head @param {Record<string, any>} e @param {string} tail
   */
  writeDeclaration(head, e, tail) {
    const parts = [head];
    parts.push(...this.toolsClause(e));
    const clauses = [...briefLines(e), ...this.takeClauses(e)];
    if (e.loop && typeof e.loop === 'object' && !Array.isArray(e.loop)) {
      parts.push(['loop', ...formatAttrs(e.loop, new Set())].join(' '));
    }
    if (!clauses.length) { this.emit(parts.join(' ') + tail); return; }
    this.emit(parts.join(' '));
    clauses.forEach((cl, i) => this.emit(`  ${cl}${i === clauses.length - 1 ? tail : ''}`));
  }

  /** The `tools a(read), b(write)` clause for an MCP server's tools that follow it. @param {Record<string, any>} e */
  toolsClause(e) {
    if (effectiveKind(e) !== 'mcp-server') return [];
    const tools = [];
    for (let i = /** @type {number} */ (this.index.get(e.id)) + 1; i < this.els.length; i++) {
      const t = this.els[i];
      const extra = Object.keys(t).filter((k) => !['id', 'kind', 'label', 'in', 'side', 'server'].includes(k));
      if (t.kind !== 'tool' || t.server !== e.id || t.id !== `${e.id}.${t.label}` || !IDENT.test(t.label)
        || t.in !== e.in || extra.length || (t.side !== undefined && !SIDES.includes(t.side))
        || this.mentioned.has(t.id) || this.p !== i) break;
      this.mention(t.id);
      this.done.add(t.id);
      this.taken.add(t.id);
      tools.push(t.side ? `${t.label}(${t.side})` : t.label);
    }
    return tools.length ? [`tools ${tools.join(', ')}`] : [];
  }

  /** Models that follow each other go in one `models { }` block. @param {Record<string, any>} first */
  declareModels(first) {
    const needIn = this.enter(first.in);
    const group = [first];
    for (let i = /** @type {number} */ (this.index.get(first.id)) + 1; i < this.els.length; i++) {
      const e = this.els[i];
      if (e.kind !== 'model' || e.in !== first.in || this.done.has(e.id)) break;
      group.push(e);
    }
    const start = this.lines.length;
    this.emit('models {');
    this.stack.push('\u0000models');
    for (const e of group) {
      this.mention(e.id);
      this.done.add(e.id);
      this.taken.add(e.id);
      const parts = ['model', e.id];
      if (typeof e.label === 'string') parts.push(quote(e.label));
      parts.push(...formatAttrs(e, new Set(['id', 'kind', 'label', 'in', 'loop'])));
      if (needIn && typeof e.in === 'string') parts.push(`in=${e.in}`);
      this.writeDeclaration(parts.join(' '), e, '');
    }
    this.stack.pop();
    this.emit('}');
    const body = this.lines.slice(start + 1, -1);
    if (body.length === 1) {
      this.lines.splice(start, body.length + 2, `${this.indent}models { ${body[0].trim()} }`);
    }
  }

  /** The declaration head (keyword, id, label, attributes), or undefined for an unknown kind. @param {Record<string, any>} e @param {boolean} needIn */
  headFor(e, needIn) {
    const kind = e.kind;
    const skip = new Set(['id', 'kind', 'label', 'in', 'loop']);
    if (briefLines(e).length) for (const k of ['gets', 'does', 'gives']) skip.add(k);
    const parts = [];
    const label = typeof e.label === 'string' ? quote(e.label) : undefined;
    /** @param {string} base */
    const autoId = (base) => {
      if (!this.taken.has(base)) return base;
      let n = 2;
      while (this.taken.has(`${base}-${n}`)) n++;
      return `${base}-${n}`;
    };
    if (kind === 'start') {
      if (!START_TRIGGERS.includes(e.trigger)) return undefined;
      parts.push('start', e.trigger);
      if (e.id !== autoId('start')) parts.push(e.id);
      if (label) parts.push(label);
      skip.add('trigger');
      if (isWord(e.channel)) { parts.push(`via ${e.channel}`); skip.add('channel'); }
    } else if (kind === 'environment') {
      if (e.env !== undefined && !ENV_KINDS.includes(e.env)) return undefined;
      if (e.env === undefined && !IDENT.test(e.id)) return undefined;
      parts.push('env');
      if (e.env !== undefined) { parts.push(e.env); skip.add('env'); }
      parts.push(e.id);
      if (label) parts.push(label);
      if (TRUST_LEVELS.includes(e.id) && e.trust === e.id) skip.add('trust');
    } else if (ELEMENT_KINDS[kind]) {
      parts.push(KIND_TO_KEYWORD[kind], e.id);
      if (label) parts.push(label);
      if (kind === 'hook' && typeof e.attachedTo === 'string' && this.mentioned.has(e.attachedTo) && ELEMENT_ID.test(e.attachedTo)) {
        parts.push(`at ${e.attachedTo}`);
        skip.add('attachedTo');
      }
    } else {
      return undefined;
    }
    const models = typeof e.model === 'string' ? [e.model] : Array.isArray(e.model) ? e.model : null;
    if (models && models.length && models.every((m) => typeof m === 'string' && IDENT.test(m)) && this.canMention(models)) {
      for (const m of models) this.mention(m);
      skip.add('model');
      parts.push(...formatAttrs(e, skip));
      parts.push(`on ${models.join(', ')}`);
    } else {
      parts.push(...formatAttrs(e, skip));
    }
    if (needIn && typeof e.in === 'string') parts.push(`in=${e.in}`);
    return parts.join(' ');
  }

  // -- run steps ------------------------------------------------------------

  printSteps() {
    const steps = this.model.run && Array.isArray(this.model.run.steps) ? this.model.run.steps : [];
    steps.forEach((s, i) => {
      if (!s || typeof s.from !== 'string') return;
      const skip = new Set(['from', 'summary']);
      if (s.n === i + 1) skip.add('n');
      const parts = ['step'];
      const arrow = /** @type {Record<string,string>} */ (KIND_TO_ARROW)[s.kind];
      let arrowOk = typeof s.to === 'string' && ELEMENT_ID.test(s.to) && !!arrow;
      if (arrowOk && arrow === '..>') {
        const k = effectiveKind(this.byId.get(s.from));
        arrowOk = (s.kind === 'read') === (!!k && CONTEXT_KINDS.has(k));
      }
      if (arrowOk) {
        parts.push(s.from, arrow, s.to);
        skip.add('to');
        skip.add('kind');
      } else {
        parts.push(s.from);
      }
      if (typeof s.summary === 'string') parts.push(quote(s.summary));
      parts.push(...formatAttrs(s, skip));
      this.emit(parts.join(' '));
    });
  }
}

/**
 * Print a JSON model as canonical AMN text. For any document produced by
 * {@link import('./parse.js').parse}, `parse(print(doc))` equals `doc`.
 *
 * @param {Record<string, any>} model
 * @returns {string}
 */
function print(model) {
  if (!model || typeof model !== 'object') throw new TypeError('print() expects an AMN model object');
  return new Printer(model).run();
}

return { quote: quote, print: print };
})();

// ---- src/drawio.js
const __m16 = (function () {
// draw.io (diagrams.net) export: a .drawio file with native, editable shapes.
//
// Positions and routes come from the same layout() the SVG renderer uses, so
// both show the same picture. Boxes are containers, connectors are attached to
// the elements they join, and marks are parts of the element they sit on.
// Every shape and connector carries its AMN kind in an `amn` property, with the
// names the draw.io library uses (libraries/drawio). See docs/drawio.md.

const GATE_GLYPHS = __m4.GATE_GLYPHS; const familyOf = __m4.familyOf; const gateBy = __m4.gateBy; const SITE_URL = __m4.SITE_URL; const TYPE_GLYPHS = __m4.TYPE_GLYPHS;
const ENV_GLYPH = __m6.ENV_GLYPH; const GLYPHS = __m6.GLYPHS; const KIND_GLYPH = __m6.KIND_GLYPH; const FAMILY_CLASS = __m6.FAMILY_CLASS; const textWidth = __m6.textWidth; const esc = __m6.esc; const f = __m6.f; const docPath = __m6.docPath;
const BRIEF = __m7.BRIEF; const layout = __m7.layout; const ORDER_STEP = __m7.ORDER_STEP;
const legendItems = __m13.legendItems; const legendWidth = __m13.legendWidth; const keyColumnWidth = __m13.keyColumnWidth; const MAX_KEY_ROWS = __m13.MAX_KEY_ROWS; const SAMPLE_W = __m13.SAMPLE_W; const SAMPLE_H = __m13.SAMPLE_H; const ITEM_H = __m13.ITEM_H; const PAD = __m13.PAD; const TITLE_H = __m13.TITLE_H;
const ROW_ICON = __m3.ROW_ICON; const ROW_MARK = __m3.ROW_MARK; const ROW_SIDE = __m3.ROW_SIDE; const ROW_TEXT_X = __m3.ROW_TEXT_X; const rowLineY = __m3.rowLineY;
const THEMES = __m12.THEMES; const typedGlyph = __m12.typedGlyph; const eventGlyph = __m12.eventGlyph; const depth = __m12.depth; const pointAlong = __m12.pointAlong; const CREDIT_TEXT = __m12.CREDIT_TEXT; const CREDIT_H = __m12.CREDIT_H; const creditWidth = __m12.creditWidth;

const T = THEMES.light;
const INK = T.ink;
const PAPER = T.paper;

// ---------------------------------------------------------------- encoding

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Base64 of a list of byte values. Works the same in Node and browsers. */
function base64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
    s += B64[n >> 18] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < bytes.length ? B64[n & 63] : '=');
  }
  return s;
}

const asciiBytes = (s) => Array.from(s, (c) => c.charCodeAt(0));

/**
 * draw.io's encoding for inline shapes: base64(raw deflate(encodeURIComponent(xml))).
 * The deflate stream uses stored blocks, which every inflater reads, so this
 * needs no compression library and stays synchronous.
 */
function drawioEncode(xml) {
  const data = asciiBytes(encodeURIComponent(xml));
  const out = [];
  for (let i = 0; i < data.length; i += 65535) {
    const part = data.slice(i, i + 65535), n = part.length;
    out.push(i + n >= data.length ? 1 : 0, n & 255, n >> 8, ~n & 255, (~n >> 8) & 255);
    for (const b of part) out.push(b);
  }
  return base64(out);
}

// ---------------------------------------------------------------- stencils

/** SVG path data (the commands AMN's glyphs use) as draw.io stencil steps. */
function stencilPath(d, k = 1, ox = 0, oy = 0) {
  const tok = d.match(/[A-Za-z]|[-+]?(?:\d+\.?\d*|\.\d+)/g) || [];
  const X = (v) => f(v * k + ox), Y = (v) => f(v * k + oy);
  let s = '', cmd = '', x = 0, y = 0, sx = 0, sy = 0, ctrl = null, i = 0;
  const num = () => Number(tok[i++]);
  while (i < tok.length) {
    if (/[A-Za-z]/.test(tok[i])) cmd = tok[i++];
    const last = ctrl;
    ctrl = null;
    switch (cmd) {
      case 'M': x = sx = num(); y = sy = num(); s += `<move x="${X(x)}" y="${Y(y)}"/>`; cmd = 'L'; break;
      case 'L': x = num(); y = num(); s += `<line x="${X(x)}" y="${Y(y)}"/>`; break;
      case 'H': x = num(); s += `<line x="${X(x)}" y="${Y(y)}"/>`; break;
      case 'V': y = num(); s += `<line x="${X(x)}" y="${Y(y)}"/>`; break;
      case 'C': case 'S': {
        const [x1, y1] = cmd === 'C' ? [num(), num()] : last ? [2 * x - last[0], 2 * y - last[1]] : [x, y];
        const x2 = num(), y2 = num();
        x = num(); y = num(); ctrl = [x2, y2];
        s += `<curve x1="${X(x1)}" y1="${Y(y1)}" x2="${X(x2)}" y2="${Y(y2)}" x3="${X(x)}" y3="${Y(y)}"/>`;
        break;
      }
      case 'A': {
        const rx = num(), ry = num(), rot = num(), large = num(), sweep = num();
        x = num(); y = num();
        s += `<arc rx="${f(rx * k)}" ry="${f(ry * k)}" x-axis-rotation="${f(rot)}" large-arc-flag="${large}" sweep-flag="${sweep}" x="${X(x)}" y="${Y(y)}"/>`;
        break;
      }
      case 'Z': s += '<close/>'; x = sx; y = sy; break;
      default: throw new Error(`drawio: unsupported path command '${cmd}'`);
    }
  }
  return `<path>${s}</path>`;
}

function stencil(w, h, body) {
  return `shape=stencil(${drawioEncode(`<shape w="${f(w)}" h="${f(h)}" aspect="variable" strokewidth="inherit"><foreground>${body}</foreground></shape>`)});`;
}

/** Closed polygons, back to front, as one stencil. */
const polygons = (w, h, ...list) => stencil(w, h, list.map((ps) =>
  stencilPath('M' + ps.map((p) => p.map(f).join(' ')).join('L') + 'Z') + '<fillstroke/>').join(''));

const attr = (s, name, dflt = 0) => { const m = s.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`)); return m ? (name === 'd' || name === 'class' || name === 'transform' ? m[1] : Number(m[1])) : dflt; };

/** A glyph as a 16 x 16 stencil. */
function glyphStencil(name) {
  let body = '';
  for (const [, tag, a] of GLYPHS[name].matchAll(/<(path|circle|rect)\s([^>]*?)\/>/g)) {
    if (tag === 'path') {
      const tf = String(attr(a, 'transform', '')).match(/translate\((\S+) (\S+)\) scale\((\S+)\)/);
      const [tx, ty, k] = tf ? tf.slice(1).map(Number) : [0, 0, 1];
      body += stencilPath(attr(a, 'd', ''), k, tx + 8, ty + 8) + '<stroke/>';
    } else if (tag === 'circle') {
      const r = attr(a, 'r');
      body += `<ellipse x="${f(attr(a, 'cx') - r + 8)}" y="${f(attr(a, 'cy') - r + 8)}" w="${f(2 * r)}" h="${f(2 * r)}"/>` +
        (attr(a, 'class', '') === 'gf' ? '<fillstroke/>' : '<stroke/>');
    } else {
      const w = attr(a, 'width'), h = attr(a, 'height'), rx = attr(a, 'rx');
      const at = `x="${f(attr(a, 'x') + 8)}" y="${f(attr(a, 'y') + 8)}" w="${f(w)}" h="${f(h)}"`;
      body += (rx ? `<roundrect ${at} arcsize="${f((rx / Math.min(w, h)) * 100)}"/>` : `<rect ${at}/>`) + '<stroke/>';
    }
  }
  return stencil(16, 16, body);
}

/** A glyph as a small embedded SVG picture, for apps that skip inline shapes. */
function glyphImage(name, sw) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="-9 -9 18 18" fill="none" stroke="${INK}" ` +
    `stroke-width="${f(sw)}" stroke-linecap="round" stroke-linejoin="round">` +
    GLYPHS[name].replace(/class="gf"/g, `fill="${INK}"`).replace(/class="gp"/g, `fill="${PAPER}"`) + '</svg>';
  // draw.io leaves ";base64" out of data addresses, because ";" ends a style entry
  return `shape=image;imageAspect=0;image=data:image/svg+xml,${base64(asciiBytes(svg))};`;
}

// ---------------------------------------------------------------- cells

const FONT = 'fontFamily=Helvetica;html=1;';
const PART = 'part=1;movable=0;resizable=0;rotatable=0;editable=0;';

class Cells {
  constructor(icons) {
    this.icons = icons;
    this.out = [];
    this.n = 0;
  }

  cell({ id, value = '', style, parent = '1', props, link, geo, kind, more = '' }) {
    const cid = id || `p${++this.n}`;
    const core = `style="${esc(style)}" ${kind}="1" parent="${esc(parent)}"${more}`;
    if (props || link) {
      const extra = Object.entries({ ...props, link }).filter(([, v]) => v != null && v !== '').map(([k, v]) => ` ${k}="${esc(v)}"`).join('');
      this.out.push(`<UserObject label="${esc(value)}"${extra} id="${esc(cid)}"><mxCell ${core}>${geo}</mxCell></UserObject>`);
    } else {
      this.out.push(`<mxCell id="${esc(cid)}" value="${esc(value)}" ${core}>${geo}</mxCell>`);
    }
    return cid;
  }

  /** A shape. x and y are relative to the parent. */
  vertex(style, x, y, w, h, o = {}) {
    return this.cell({ ...o, style, kind: 'vertex', geo: `<mxGeometry x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" as="geometry"/>` });
  }

  /** A shape that belongs to its parent: a click selects the parent. */
  part(style, x, y, w, h, parent, value = '') {
    return this.vertex(PART + style, x, y, w, h, { parent, value, more: ' connectable="0"' });
  }

  /** A shape that rides on a connector, `at` a fraction of its length, moved by [dx, dy]. */
  onEdge(style, [t, dx, dy], w, h, parent, value = '') {
    return this.cell({ style, value, parent, kind: 'vertex', more: ' connectable="0"',
      geo: `<mxGeometry x="${fine(2 * t - 1)}" width="${f(w)}" height="${f(h)}" relative="1" as="geometry"><mxPoint x="${f(dx - w / 2)}" y="${f(dy - h / 2)}" as="offset"/></mxGeometry>` });
  }

  glyph(name, cx, cy, size, sw, parent) {
    if (!GLYPHS[name]) return;
    if (this.icons === 'image') {
      const s = size * (18 / 16);
      this.part(glyphImage(name, (sw * 16) / size), cx - s / 2, cy - s / 2, s, s, parent);
    } else {
      this.part(glyphStencil(name) + `strokeColor=${INK};fillColor=${INK};strokeWidth=${f(sw)};`, cx - size / 2, cy - size / 2, size, size, parent);
    }
  }

  det(cx, cy, parent, s = 9) {
    this.part(`rounded=0;fillColor=${INK};strokeColor=none;`, cx - s / 2, cy - s / 2, s, s, parent);
  }

  warn(cx, cy, parent, s = 20) {
    const k = s / 20;
    this.part(stencil(20, 17, stencilPath('M10 0L20 17H0Z') + '<fillstroke/><linecap cap="round"/>' + stencilPath('M10 6V11M10 14.2V14.4') + '<stroke/>') +
      `fillColor=${PAPER};strokeColor=${INK};strokeWidth=1.5;`, cx - 10 * k, cy - 9 * k, 20 * k, 17 * k, parent);
  }

  disc(cx, cy, r, parent) {
    this.part(`ellipse;fillColor=${PAPER};strokeColor=${INK};strokeWidth=1.4;`, cx - r, cy - r, 2 * r, 2 * r, parent);
  }

  text(value, x, y, w, h, parent, style = '') {
    return this.vertex(`text;${FONT}strokeColor=none;fillColor=none;align=left;verticalAlign=middle;whiteSpace=nowrap;spacing=0;fontColor=${INK};${style}`, x, y, w, h, { value, parent });
  }
}

const fine = (v) => String(Math.round(v * 1e4) / 1e4);
const PILL = `rounded=1;absoluteArcSize=1;arcSize=20;${FONT}spacing=0;fontColor=${INK};strokeColor=${INK};`;
const NOTE = (s) => `<span style="font-weight:normal;font-size:11.5px;color:#555555">${esc(s)}</span>`;

/** Name in bold, then the smaller lines, broken where the layout broke them. */
const labelHtml = (lines, sub) => [...lines.map((l) => `<b>${esc(l)}</b>`), ...sub.map(NOTE)].join('<br>');

/**
 * The outline of an element: its style and the space it takes, relative to the
 * box the layout gave it. `s` is a drawing shape name from the layout.
 */
function outline(s, kind, w, h, sw, dash) {
  const line = `strokeWidth=${f(sw)};` + (dash ? `dashed=1;dashPattern=${dash};` : '');
  const at = (style, x = 0, y = 0, ww = w, hh = h) => ({ style: style + line, x, y, w: ww, h: hh });
  switch (s) {
    case 'cap': {
      if (kind !== 'mcp-server') return at(`shape=hexagon;perimeter=hexagonPerimeter2;fixedSize=1;size=${f(h * 0.34)};`);
      const hex = (x, y) => [[x + h * 0.34, y], [x + w - h * 0.34, y], [x + w, y + h / 2], [x + w - h * 0.34, y + h], [x + h * 0.34, y + h], [x, y + h / 2]];
      const d = Math.min(5, h * 0.11);
      return at(polygons(w + d, h + d, hex(d, 0), hex(0, d)), 0, -d, w + d, h + d);
    }
    case 'doc': {
      const [d, fold] = docPath(0, 0, w, h, kind === 'artifact');
      return at(stencil(w, h, stencilPath(d) + '<fillstroke/>' + (fold ? stencilPath(fold) + '<stroke/>' : '')));
    }
    case 'cyl': return at(`shape=cylinder3;boundedLbl=0;backgroundOutline=1;size=${f(Math.max(3, h * 0.13))};`);
    case 'slab': return at(`shape=parallelogram;perimeter=parallelogramPerimeter;fixedSize=1;size=${f(h * 0.42)};`);
    case 'dia': return at('rhombus;');
    case 'hook': {
      const n = Math.min(9, h * 0.2);
      return at(polygons(w, h, [[0, 0], [w, 0], [w, h], [0, h], [0, h / 2 + n], [n, h / 2], [0, h / 2 - n]]));
    }
    case 'oct': {
      const c = Math.min(w, h) * 0.29;
      return at(polygons(w, h, [[c, 0], [w - c, 0], [w, c], [w, h - c], [w - c, h], [c, h], [0, h - c], [0, c]]));
    }
    case 'ev': {
      // the end event's thick line stays inside the circle, as in the SVG
      const r = Math.min(w, h) / 2 - (kind === 'end' ? sw / 2 : 0);
      return at('ellipse;', w / 2 - r, h / 2 - r, 2 * r, 2 * r);
    }
    default: return at(`rounded=1;absoluteArcSize=1;arcSize=${h > 30 ? 24 : 14};`);
  }
}

const tint = (family, kind, on) => (kind === 'external-system' ? T.ext : on ? T.tint[FAMILY_CLASS[family]] || PAPER : PAPER);

// where the library's name for a symbol differs from the model's value
const TRIGGER_ID = { event: 'webhook', parent: 'spawn' };
const OUTCOME_ID = { returned: 'result' };

/** The name this symbol has in the draw.io library. */
function libraryName(kind, el, delegated) {
  const typed = (v, ids = {}) => (v ? `${kind}-${ids[v] || v}` : kind);
  switch (kind) {
    case 'agent': return delegated ? 'agent-delegated' : 'agent';
    case 'start': return typed(el.trigger, TRIGGER_ID);
    case 'end': return typed(el.outcome, OUTCOME_ID);
    case 'gate': return gateBy(el) === 'human' ? 'gate' : `gate-${gateBy(el)}`;
    case 'store': case 'tool': return TYPE_GLYPHS[kind][el.type] ? typed(el.type) : kind;
    default: return kind;
  }
}

/** An element's outline, placed on the page. Line ends are measured against this rectangle. */
function nodeOutline(n, dash) {
  // the event circle has a fixed radius of 19, centred in its box
  const event = n.m.shape === 'ev', w = event ? 38 : n.w, h = event ? 38 : n.h;
  const o = outline(n.m.shape, n.kind, w, h, event ? (n.kind === 'end' ? 4.2 : 1.6) : 1.8, dash);
  return { ...o, x: n.x + (n.w - w) / 2 + o.x, y: n.y + (n.h - h) / 2 + o.y };
}

/** A line of a collapsed agent's list: the small symbol, its name (editable) and what the notes say. */
function drawRow(C, n, r, id, x, y, tinted) {
  const at = (i) => y + rowLineY(r, i) - 4, mid = at(0);
  const { w, h } = ROW_ICON, g = typedGlyph(r.kind, r.el, 'none'), family = familyOf(r.el);
  const o = outline(SHAPE[r.kind] || 'cap', r.kind, w, h, 1.3);
  const fade = r.inferred ? 'opacity=55;textOpacity=55;' : '';
  C.part(`${o.style}strokeColor=${INK};fillColor=${tint(family, r.kind, tinted)};${fade}`, x + ROW_ICON.x + o.x, mid - h / 2 + o.y, o.w, o.h, id);
  C.glyph(g, x + ROW_ICON.x + w / 2, mid + (r.kind === 'store' ? 2 : 0), 10, 1.3, id);
  if (r.det) C.det(x + ROW_ICON.x + 1, mid - h / 2 + 1, id, 7);
  C.text(r.lines.map(esc).join('<br>'), x + ROW_TEXT_X, mid - 8, r.textW + 8, 15 * r.lines.length, id, `fontSize=12;${fade}`);
  if (r.under.length) C.text(r.under.map(esc).join('<br>'), x + ROW_TEXT_X, at(r.lines.length) - 8, n.w - ROW_TEXT_X, 15 * r.under.length, id, 'fontSize=11;fontColor=#555555;');
  if (r.beside) C.text(esc(r.beside), x + n.w - ROW_SIDE - 200, mid - 8, 200, 16, id, 'align=right;fontSize=11;fontColor=#555555;');
  let mx = x + r.markX + ROW_MARK / 2;
  const my = at(r.lines.length - 1);
  const pill = (style, k, size) => { const pw = pillWidth(k, size); C.part(style, mx - pw / 2, my - 9, pw, 18, id, esc(k)); mx += ROW_MARK; };
  if (r.untrusted) { C.warn(mx, my, id, 14); mx += ROW_MARK; }
  if (r.lock) { C.glyph('lock', mx, my, 11, 1.4, id); mx += ROW_MARK; }
  for (const k of r.order) pill(ORDER, k, 11);
  for (const k of r.steps) pill(STEP, k, 10);
}

function drawNode(C, n, id, parent, ox, oy, tinted) {
  const { m, kind, el } = n;
  const dash = n.delegated && m.shape === 'act' ? '5 3' : el.inferred ? '4 3' : null;
  const o = nodeOutline(n, dash);
  const bx = o.x, by = o.y;
  let style = o.style + FONT + `fontSize=13;fontColor=${INK};strokeColor=${INK};fillColor=${tint(n.family, kind, tinted)};recursiveResize=0;`;
  if (el.inferred) style += 'opacity=55;textOpacity=55;';
  if (m.inside) {
    style += `whiteSpace=nowrap;align=left;verticalAlign=${m.rows || m.brief ? 'top' : 'middle'};spacing=0;spacingLeft=${f(m.tx)};`;
    if (m.shape === 'cyl') style += 'spacingTop=9;';
    if (m.rows || m.brief) style += `spacingTop=${f(((m.nameH || m.head) - 16 * m.lines.length - 14 * m.sub.length) / 2 - 5)};`;
    if (n.y > by) style += `spacingTop=${f(n.y - by)};`; // the MCP server's second hexagon
  } else {
    style += 'whiteSpace=nowrap;verticalLabelPosition=bottom;labelPosition=center;align=center;verticalAlign=top;spacingTop=2;';
  }
  C.vertex(style, bx - ox, by - oy, o.w, o.h, { id, parent, value: labelHtml(m.lines, m.sub),
    props: { amn: libraryName(kind, el, n.delegated), amnId: n.id, tooltip: esc(el.description || '') } });

  // everything below sits on the shape: positions from svg.js, made relative to it
  const x = n.x - bx, y = n.y - by, cx = x + n.w / 2, cy = y + (m.nameH || (m.rows ? m.head : n.h)) / 2;
  const { w, h } = n;
  switch (m.shape) {
    case 'act': C.glyph(KIND_GLYPH[kind] || 'spark', x + 24, cy, 18, 1.75, id); break;
    case 'cap': C.glyph(typedGlyph(kind, el, 'wrench'), x + 30, cy, 16, 1.75, id); break;
    case 'doc': C.glyph(KIND_GLYPH[kind] || 'lines', x + 20, cy - 3, 15, 1.75, id); break;
    case 'cyl': C.glyph(typedGlyph(kind, el, 'clock'), x + 20, cy + 3, 15, 1.75, id); break;
    case 'slab': C.glyph(KIND_GLYPH[kind] || 'layers', x + 30, cy, 15, 1.75, id); break;
    case 'hook': C.glyph(KIND_GLYPH.hook, x + 24, cy, 16, 1.75, id); break;
    case 'oct': C.glyph(GATE_GLYPHS[gateBy(el)], cx, cy, 18, 1.75, id); break;
    case 'ev': C.glyph(eventGlyph(n), cx, cy, kind === 'end' ? 15 : 16, 1.75, id); break;
    default:
  }
  if (m.brief) {
    C.part(`line;strokeColor=${INK};strokeWidth=1;opacity=35;`, x, y + m.nameH - 5, w, 10, id);
    const fade = el.inferred ? 'textOpacity=55;' : '';
    for (const r of m.brief) {
      C.text(`<b>${r.word}</b>`, x + BRIEF.x, y + r.y - 1, BRIEF.textX - BRIEF.x, 16, id, `fontSize=11.5;${fade}`);
      C.text(r.lines.map(esc).join('<br>'), x + BRIEF.textX, y + r.y - 1, w - BRIEF.textX, BRIEF.line * r.lines.length + 2, id, `fontSize=11.5;${fade}`);
    }
  }
  if (m.rows) {
    C.part(`line;strokeColor=${INK};strokeWidth=1;opacity=35;`, x, y + m.head - 5, w, 10, id);
    for (const r of m.rows) drawRow(C, n, r, id, x, y, tinted);
  }
  if (m.badge) {
    const [px, py] = m.inside ? [x + w - m.badgeW + 6, y - 9] : [x + w - 8, y - 6];
    C.part(`${PILL}strokeWidth=1.2;fillColor=${T.badge};fontSize=10.5;fontStyle=1;whiteSpace=nowrap;`, px, py, m.badgeW, 18, id, esc(m.badge));
  }
  if (m.loop) {
    const lx = m.inside ? cx : x + w, ly = m.inside ? y + h : y + h - 4;
    if (m.loopText) {
      const px = m.inside ? lx - m.loopW / 2 : lx - 10;
      C.part(`${PILL}strokeWidth=1.4;fillColor=${PAPER};fontSize=10.5;fontStyle=1;whiteSpace=nowrap;align=left;spacingLeft=21;`, px, ly - 10, m.loopW, 20, id, esc(m.loopText));
      C.glyph('loop', px + 11, ly, 11, 1.5, id);
    } else {
      C.disc(lx, ly, 10, id);
      C.glyph('loop', lx, ly, 12, 1.5, id);
    }
  }
  if (m.lock) { C.disc(x + 2, y + 2, 10, id); C.glyph('lock', x + 2, y + 2.5, 11, 1.4, id); }
  if (m.untrusted) C.warn(x + (m.lock || m.det ? 26 : 3), y + 2, id);
  if (m.det) {
    if (m.lock) C.det(x + 2, y + h - 2, id);
    else { const d = m.shape === 'oct' || m.shape === 'dia' ? 4 : 1; C.det(x + d, y + d, id); }
  }
}

function drawContainer(C, c, id, parent, ox, oy) {
  const el = c.el || {};
  const outside = el.trust === 'third-party' || el.trust === 'untrusted';
  const box = outside ? 'rounded=0;dashed=1;dashPattern=9 4 2 4;fillColor=none;'
    : `swimlane;startSize=6;horizontal=1;swimlaneLine=0;swimlaneFillColor=none;rounded=0;fillColor=${INK};` + (el.inferred ? 'dashed=1;dashPattern=4 3;opacity=55;' : '');
  C.vertex(`${box}${FONT}strokeColor=${INK};strokeWidth=1.8;container=1;collapsible=0;pointerEvents=0;recursiveResize=0;`, c.x - ox, c.y - oy, c.w, c.h, { id, parent,
    props: { amn: outside && !ENV_GLYPH[el.env] ? 'env-third-party' : `env-${el.env || 'none'}`, amnId: c.virtual ? null : c.id } });
  // the tab holds the name, so it can be edited with a double-click
  const tab = C.vertex(`rounded=1;absoluteArcSize=1;arcSize=8;${FONT}fontSize=13;fontStyle=1;fontColor=${INK};strokeColor=${INK};fillColor=${PAPER};strokeWidth=1.6;` +
    'whiteSpace=nowrap;align=left;verticalAlign=middle;spacing=0;spacingLeft=30;recursiveResize=0;', 0, -28, c.tabW, 28, { parent: id, value: esc(c.label), more: ' connectable="0"' });
  C.glyph(outside && !ENV_GLYPH[el.env] ? 'lock' : ENV_GLYPH[el.env] || 'server', 16, 14, 15, 1.6, tab);
  if (outside && ENV_GLYPH[el.env]) C.glyph('lock', c.tabW - 14, 14, 12, 1.5, tab);
  if (el.deterministic === true) C.det(1, 1, tab);
  if (c.sub) C.text(NOTE(c.sub), 12, 10, textWidth(c.sub, 11.5) + 8, 18, id);
}

// line style per connector, matching svg.js
const ARROW = {
  fill: (e) => `${e}Arrow=block;${e}Fill=1;${e}Size=6;`,
  open: (e) => `${e}Arrow=open;${e}Fill=0;${e}Size=7;`,
  vee: (e) => `${e}Arrow=open;${e}Fill=0;${e}Size=5;`,
  dopen: (e) => `${e}Arrow=doubleBlock;${e}Fill=0;${e}Size=6;`,
  dot: (e) => `${e}Arrow=oval;${e}Fill=0;${e}Size=7;`,
  sq: (e) => `${e}Arrow=box;${e}Fill=1;${e}Size=5;`,
};
const LINE = {
  sequence: [1.7, '', 'fill'], delegate: [1.7, '', 'open', 'dot'], handoff: [1.7, '', 'dopen'], invoke: [1.2, '', 'vee'],
  read: [1.7, '1 3', 'open'], write: [1.7, '1 3', 'open'], 'read-write': [1.7, '1 3', 'open', 'open'],
  attach: [1.4, '2 3', 'sq'], 'runs-on': [1.2, '', 'vee'],
};

function lineStyle(kind, inferred) {
  const [sw, dash0, end, start] = LINE[kind] || LINE.sequence;
  const dash = dash0 || (inferred ? '3 3' : '');
  return `edgeStyle=orthogonalEdgeStyle;rounded=1;arcSize=14;${FONT}fontSize=11.5;fontColor=${INK};labelBackgroundColor=${PAPER};strokeColor=${INK};strokeWidth=${f(sw)};` +
    (dash ? `dashed=1;dashPattern=${dash};` : '') + ARROW[end]('end') + (start ? ARROW[start]('start') : 'startArrow=none;');
}

/** Where a page point falls on a route: [fraction of its length, dx, dy from there]. */
function place(pts, [x, y]) {
  let total = 0, best = [Infinity, 0, 0, 0];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i], ux = pts[i + 1][0] - ax, uy = pts[i + 1][1] - ay, len = Math.hypot(ux, uy);
    if (!len) continue;
    const k = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / (len * len)));
    const dx = x - ax - k * ux, dy = y - ay - k * uy, d = Math.hypot(dx, dy);
    if (d < best[0]) best = [d, total + k * len, dx, dy];
    total += len;
  }
  return [total ? best[1] / total : 0.5, best[2], best[3]];
}

function points(pts, ox, oy) {
  const p = ([x, y], as) => `<mxPoint x="${f(x - ox)}" y="${f(y - oy)}"${as ? ` as="${as}"` : ''}/>`;
  const mid = pts.slice(1, -1);
  return p(pts[0], 'sourcePoint') + p(pts[pts.length - 1], 'targetPoint') + (mid.length ? `<Array as="points">${mid.map((q) => p(q)).join('')}</Array>` : '');
}

const between = (v, a, len) => fine(len ? (v - a) / len : 0.5);

function drawEdge(C, e, id, boxes, parent, ox, oy) {
  const pts = e.points, a = boxes.get(e.from), b = boxes.get(e.to), first = pts[0], last = pts[pts.length - 1];
  const end = (name, box, [x, y]) => (box ? `${name}X=${between(x, box.x, box.w)};${name}Y=${between(y, box.y, box.h)};${name}Dx=0;${name}Dy=0;${name}Perimeter=0;` : '');
  const c = e.connector || {};
  const style = lineStyle(e.kind, c.inferred) + end('exit', a, first) + end('entry', b, last);
  let value = '', gx = '', offset = '';
  if ((e.label || e.context) && e.labelPos) {
    const lines = e.labelBox.lines;
    value = lines.map((l, i) => (e.context && i === lines.length - 1 ? `<i>${esc(l)}</i>` : esc(l))).join('<br>');
    const [t, dx, dy] = place(pts, e.labelPos);
    gx = ` x="${fine(2 * t - 1)}"`;
    offset = `<mxPoint x="${f(dx)}" y="${f(dy)}" as="offset"/>`;
  }
  C.cell({ id, value, style, parent, kind: 'edge', more: (a ? ` source="${esc(a.id)}"` : '') + (b ? ` target="${esc(b.id)}"` : ''),
    props: { amn: e.kind === 'handoff' ? 'delegate-no-return' : e.kind, amnImplied: c.synthetic ? 'true' : null },
    geo: `<mxGeometry${gx} relative="1" as="geometry">${points(pts, ox, oy)}${offset}</mxGeometry>` });
  for (const g of e.gates) {
    const v = g.o === 'v', w = v ? 8 : 14, h = v ? 14 : 8;
    C.onEdge(riskyMark(v), place(pts, [g.x, g.y]), w, h, id);
  }
  if (c.synthetic) return;
  if (e.card != null && e.card !== '') {
    const t = e.card === '*' ? '× each' : '×' + e.card, w = textWidth(t, 11.5, true) + 2, next = pts[1] || first;
    const hor = Math.abs(next[1] - first[1]) < 0.5, back = next[0] < first[0];
    const mid = hor ? [first[0] + (8 + w / 2) * (back ? -1 : 1), first[1] - 11] : [first[0] + 8 + w / 2, first[1] + 14 * Math.sign(next[1] - first[1] || 1)];
    C.onEdge(`text;${FONT}spacing=0;align=center;verticalAlign=middle;fontSize=11.5;fontStyle=1;fontColor=${INK};`, place(pts, mid), w, 14, id, esc(t));
  }
  if (e.orderPos) {
    e.order.forEach((n, i) => orderMark(C, place(pts, [e.orderPos[0] + (i - (e.order.length - 1) / 2) * ORDER_STEP, e.orderPos[1]]), n, id));
  }
  if (e.steps && e.steps.length) {
    const [x, y] = e.stepPos || pointAlong(pts, 0.32);
    e.steps.forEach((n, i) => { C.onEdge(STEP, place(pts, [x + i * 20, y]), pillWidth(n, 10), 18, id, esc(n)); });
  }
}

const riskyMark = (v) => stencil(v ? 8 : 14, v ? 14 : 8, (v ? '<roundrect x="0" y="0" w="8" h="14" arcsize="18"/>' : '<roundrect x="0" y="0" w="14" h="8" arcsize="18"/>') +
  '<fillstroke/>' + stencilPath(v ? 'M4 0V14' : 'M0 4H14') + '<stroke/>') + `fillColor=${PAPER};strokeColor=${INK};strokeWidth=1.5;`;
const STEP = `${PILL}fillColor=${INK};fontColor=${PAPER};fontSize=10;fontStyle=1;`;
const pillWidth = (n, size) => Math.max(18, textWidth(String(n), size, true) + 10);
const ORDER = `${PILL}strokeWidth=1.5;fillColor=${PAPER};fontSize=11;fontStyle=1;`;
const orderMark = (C, at, n, id) => C.onEdge(ORDER, at, pillWidth(n, 11), 18, id, esc(n));

// ---------------------------------------------------------------- key

const SHAPE = { store: 'cyl', prompt: 'doc', skill: 'doc', artifact: 'doc', hook: 'hook', gate: 'oct', decision: 'dia', gateway: 'slab', model: 'slab', start: 'ev', end: 'ev' };

function drawKey(C, L, W, top, tinted) {
  const items = legendItems(L);
  if (!items.length) return 0;
  const colW = keyColumnWidth(items), rows = Math.min(MAX_KEY_ROWS, items.length);
  const height = TITLE_H + rows * ITEM_H + PAD;
  const key = C.vertex(`group;${FONT}container=1;collapsible=0;recursiveResize=0;fillColor=none;strokeColor=none;`, 0, top, W, height, { id: 'key', props: { amn: 'key' }, more: ' connectable="0"' });
  C.vertex(`line;strokeColor=${INK};strokeWidth=1;opacity=25;`, PAD, -4, W - 2 * PAD, 10, { parent: key });
  C.text(`<b>Key</b> &nbsp;${NOTE('AMN symbols used in this diagram')}`, PAD, 8, 260, 18, key, 'fontSize=11.5;');
  items.forEach((it, i) => {
    const x = PAD + Math.floor(i / rows) * colW, y = TITLE_H + (i % rows) * ITEM_H;
    sample(C, it, x, y, key, tinted);
    C.text(esc(it.label), x + SAMPLE_W + 10, y, textWidth(it.label, 12) + 8, SAMPLE_H, key, 'fontSize=11.5;');
  });
  return height;
}

function sample(C, it, x, y, key, tinted) {
  const cx = x + SAMPLE_W / 2, cy = y + SAMPLE_H / 2;
  const line = (kind, extra = '') => C.cell({ style: lineStyle(kind, false) + extra, parent: key, kind: 'edge',
    geo: `<mxGeometry relative="1" as="geometry">${points([[x + 3, cy], [x + SAMPLE_W - 3, cy]], 0, 0)}</mxGeometry>` });
  if (it.conn) return void line(it.conn);
  if (it.mark) {
    const plain = () => line('sequence', 'endArrow=none;');
    const pill = (w, text, fill, more = '') => C.part(`${PILL}strokeWidth=1.4;fillColor=${fill};fontSize=10.5;fontStyle=1;whiteSpace=nowrap;${more}`, cx - w / 2, cy - 9, w, 18, key, text);
    const box = (more, r) => C.part(`rounded=1;absoluteArcSize=1;arcSize=${r};strokeWidth=1.5;strokeColor=${INK};${more}`, x + 4, y + 3, SAMPLE_W - 8, SAMPLE_H - 6, key);
    switch (it.mark) {
      case 'gate': C.onEdge(riskyMark(true), [0.5, 0, 0], 8, 14, plain()); break;
      case 'order': orderMark(C, [0.5, 0, 0], 1, plain()); break;
      case 'context': C.onEdge(`text;${FONT}align=center;verticalAlign=middle;fontSize=11.5;fontStyle=2;fontColor=${INK};fillColor=${PAPER};spacing=0;`, [0.5, 0, 0], 30, 16, plain(), 'brief'); break;
      case 'row-store': C.text('← →', cx - 16, y, 32, SAMPLE_H, key, 'align=center;fontSize=12;'); break;
      case 'card': C.text('<b>×n</b>', cx - 10, y, 20, SAMPLE_H, key, 'align=center;fontSize=11.5;'); break;
      case 'badge': pill(42, 'Model', T.badge); break;
      case 'limits': pill(46, 'max', PAPER, 'align=left;spacingLeft=20;'); C.glyph('loop', cx - 12, cy, 11, 1.5, key); break;
      case 'loop': C.disc(cx, cy, 10, key); C.glyph('loop', cx, cy, 12, 1.5, key); break;
      case 'lock': C.disc(cx, cy, 10, key); C.glyph('lock', cx, cy + 0.5, 11, 1.4, key); break;
      case 'untrusted': C.warn(cx, cy, key, 22); break;
      case 'det': box(`fillColor=${tint('control', '', tinted)};`, 4); C.det(x + 5, y + 4, key, 8); break;
      case 'inferred': box(`fillColor=${tint('actor', '', tinted)};dashed=1;dashPattern=4 3;opacity=55;`, 14); break;
      default:
    }
    return;
  }
  if (it.kind === 'environment') {
    const ex = x + 4, ey = y + 3, ew = SAMPLE_W - 8, eh = SAMPLE_H - 5;
    C.part(`rounded=0;fillColor=none;strokeColor=${INK};strokeWidth=1.5;${it.el.outside ? 'dashed=1;dashPattern=7 3 2 3;' : ''}`, ex, ey, ew, eh, key);
    if (!it.el.outside) C.part(`rounded=0;fillColor=${INK};strokeColor=none;`, ex, ey - 1, ew, 4, key);
    if (it.el.code) C.det(x + 5, y + 4, key, 8);
    else C.glyph(it.el.outside ? 'lock' : ENV_GLYPH[it.el.env] || 'server', cx, cy + 2, 11, 1.5, key);
    return;
  }
  const shape = SHAPE[it.kind] || (it.family === 'capability' ? 'cap' : 'act');
  const square = shape === 'oct' || shape === 'dia' || shape === 'ev';
  const w = square ? 26 : SAMPLE_W - (shape === 'cyl' || shape === 'doc' ? 16 : 6), h = square ? 26 : 22;
  const o = outline(shape, it.kind, w, h, it.kind === 'end' ? 3 : 1.5, it.delegated ? '4 2.5' : null);
  C.part(`${o.style}strokeColor=${INK};fillColor=${tint(it.family, it.kind, tinted)};`, cx - w / 2 + o.x, cy - h / 2 + o.y, o.w, o.h, key);
  const g = shape === 'ev' ? eventGlyph(it) : shape === 'oct' ? GATE_GLYPHS[gateBy(it.el)] : it.kind === 'model' ? 'none' : typedGlyph(it.kind, it.el, 'none');
  C.glyph(g, shape === 'hook' ? cx + 3 : cx, cy + (shape === 'cyl' ? 2 : 0), 11, 1.4, key);
  if (it.kind === 'hook' || (it.kind === 'gate' && it.el.by === 'code')) C.det(cx - w / 2 + 1, cy - h / 2 + 1, key, 7);
}

// ---------------------------------------------------------------- file

/**
 * Export a model as a draw.io file (.drawio): uncompressed XML with native
 * shapes, one page. Lucidchart can import the same file.
 *
 * @param {object} model AMN JSON model
 * @param {{view?: string|object, tint?: boolean, legend?: boolean, credit?: boolean, collapsed?: boolean, icons?: 'shape'|'image'}} [opts]
 *   icons: 'shape' draws the glyphs as draw.io shapes (default), 'image' embeds
 *   them as small SVG pictures, for apps that skip draw.io's inline shapes
 * @returns {string}
 */
function toDrawio(model, opts = {}) {
  const L = layout(model, opts);
  const tinted = opts.tint !== false;
  const C = new Cells(opts.icons === 'image' ? 'image' : 'shape');
  const credit = opts.credit !== false;
  const W = Math.max(L.width, opts.legend === false ? 0 : legendWidth(L), credit ? creditWidth() : 0);
  const title = model && model.meta && model.meta.title ? String(model.meta.title) : 'AMN diagram';

  if (L.band) {
    const b = L.band;
    C.vertex(`rounded=0;${FONT}fillColor=${T.band};strokeColor=none;align=left;verticalAlign=top;spacing=0;spacingLeft=16;spacingTop=7;fontSize=11.5;fontStyle=1;fontColor=${INK};`,
      0, b.y, W, b.h, { id: 'band', value: esc(b.label), more: ' connectable="0"' });
  }

  const cellId = (id) => `amn-${id}`;
  const containers = Object.values(L.containers).sort((p, q) => depth(p.id, L) - depth(q.id, L));
  const nodes = Object.values(L.nodes);
  const boxes = new Map(containers.map((c) => [c.id, { id: cellId(c.id), x: c.x, y: c.y, w: c.w, h: c.h }]));
  for (const n of nodes) {
    const { x, y, w, h } = nodeOutline(n);
    boxes.set(n.id, { id: cellId(n.id), x, y, w, h });
  }
  /** The cell to put things in, and where its corner is on the page. */
  const home = (id) => (id != null && L.containers[id] ? [cellId(id), L.containers[id].x, L.containers[id].y] : ['1', 0, 0]);
  /** Boxes around an element, innermost first. */
  const around = (id) => {
    const up = [];
    let p = (L.nodes[id] || L.containers[id] || {}).parent;
    while (p != null && L.containers[p] && !up.includes(p)) { up.push(p); p = L.containers[p].parent; }
    return up;
  };
  // A line lives in the innermost box that holds both ends, so it moves with that box.
  // Lines with text come last, so other lines do not cross it.
  const lines = L.edges.map((e, i) => {
    const other = around(e.to);
    return { e, id: `line-${i}`, box: around(e.from).find((p) => other.includes(p)), text: e.labelPos || e.orderPos || (e.steps && e.steps.length) ? 1 : 0 };
  }).sort((p, q) => p.text - q.text);
  const drawLines = (inBox) => {
    for (const l of lines) if ((l.box != null) === inBox) drawEdge(C, l.e, l.id, boxes, ...home(l.box));
  };

  // Back to front, as in the SVG: lines under elements. Boxes have no fill, so lines show through them.
  drawLines(false);
  for (const c of containers) drawContainer(C, c, cellId(c.id), ...home(c.parent));
  drawLines(true);
  for (const n of nodes) drawNode(C, n, cellId(n.id), ...home(n.parent), tinted);
  for (const [id, ns] of Object.entries(L.view.elementSteps || {})) {
    const n = L.nodes[id];
    if (!n) continue;
    const b = boxes.get(id);
    ns.forEach((k, i) => {
      const w = pillWidth(k, 10);
      C.part(STEP, n.x + (n.m.untrusted ? 26 : 4) + i * 22 - w / 2 - b.x, n.y - 11 - b.y, w, 18, cellId(id), esc(k));
    });
  }

  let H = L.height;
  if (opts.legend !== false) H += drawKey(C, L, W, L.height, tinted);
  if (credit) {
    C.vertex(`text;${FONT}strokeColor=none;fillColor=none;align=right;verticalAlign=middle;whiteSpace=nowrap;spacing=0;fontSize=10.5;fontColor=#555555;`,
      W - PAD - creditWidth(), H, creditWidth(), 16, { id: 'credit', value: esc(CREDIT_TEXT), link: SITE_URL });
    H += CREDIT_H;
  }
  return `<mxfile host="${esc(SITE_URL.replace(/^https?:\/\//, ''))}"><diagram id="amn" name="${esc(title)}">` +
    `<mxGraphModel grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="0" pageScale="1" pageWidth="${f(W)}" pageHeight="${f(H)}" math="0" shadow="0">` +
    `<root><mxCell id="0"/><mxCell id="1" parent="0"/>\n${C.out.join('\n')}\n</root></mxGraphModel></diagram></mxfile>\n`;
}

return { drawioEncode: drawioEncode, toDrawio: toDrawio };
})();

// ---- src/viewer.js
const __m1 = (function () {
// <amn-viewer>: an interactive viewer for AMN models. Self-contained (shadow
// DOM, own styles, no network requests except an explicit `src` URL).

const render = __m2.render; const viewFilter = __m2.viewFilter;
const parse = __m14.parse;
const print = __m15.print;
const toDrawio = __m16.toDrawio;
const coreKind = __m5.coreKind; const FAMILY = __m5.FAMILY;
const displayLabel = __m7.displayLabel;

// ---------------------------------------------------------------- pure helpers (exported for tests)

const VIEW_NAMES = { diagram: 'Diagram', run: 'Run' };

/** Modes that make sense for this model: the diagram, plus run when it has steps. */
function availableViews(model) {
  const out = ['diagram'];
  if (model && model.run && Array.isArray(model.run.steps) && model.run.steps.length) out.push('run');
  return out;
}

/** The mode to open first: run when the header says `amn run`, else the diagram. */
function defaultView(model) {
  const avail = availableViews(model);
  return model && model.mode === 'run' && avail.includes('run') ? 'run' : 'diagram';
}

/** Low-value run steps: skipped or retried steps, and reads. */
function isLowValueStep(step) {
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
function connectorLine(model, c) {
  const byId = new Map((model.elements || []).map((e) => [e.id, e]));
  const name = (id) => (byId.has(id) ? displayLabel(byId.get(id)) : String(id));
  return `${name(c.from)} → ${name(c.to)}`;
}

/** Fields for the detail panel of an element. */
function elementDetails(model, id) {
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
function connectorDetails(model, index) {
  const c = (model.connectors || [])[index];
  if (!c) return null;
  const attrs = Object.entries(c).filter(([key]) => !['from', 'to', 'kind', 'label', 'inferred'].includes(key)).map(([k, v]) => [k, fmtValue(v)]);
  const steps = viewFilter(model, 'run').steps.filter((s) => s.connector === index).map((s) => s.n);
  return { index, kind: c.kind, label: c.label || '', from: c.from, to: c.to, text: connectorLine(model, c), inferred: !!c.inferred, attrs, steps };
}

/** Load a model from text: JSON when it starts with `{`, AMN text otherwise. */
function loadText(text) {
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

class AmnViewer extends Base {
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
function defineViewer(name = 'amn-viewer') {
  if (typeof customElements === 'undefined' || !customElements) return false;
  if (customElements.get(name)) return false;
  customElements.define(name, AmnViewer);
  return true;
}

defineViewer();

return { availableViews: availableViews, defaultView: defaultView, isLowValueStep: isLowValueStep, connectorLine: connectorLine, elementDetails: elementDetails, connectorDetails: connectorDetails, loadText: loadText, AmnViewer: AmnViewer, defineViewer: defineViewer };
})();

// ---- src/mermaid.js
const __m17 = (function () {
// @ts-check
/**
 * AMN → Mermaid flowchart export.
 *
 * Mermaid cannot draw every AMN outline, so this maps each family onto the
 * closest classic Mermaid flowchart shape (supported by GitHub, GitLab and
 * most docs sites) and keeps the meaning in classes, line styles and labels:
 *
 *   actor → rounded box (an agent something delegates to: dashed)
 *   capability → hexagon            context → flag (prompt, skill, artifact) or cylinder (store)
 *   decision → rhombus, gate → trapezoid, hook → inverted trapezoid
 *   deterministic elements (hooks, code gates, deterministic=true) → ■ before the name
 *   tools → provider in the label (built-in, MCP, API, own code); MCP servers say local or remote
 *   the model an element uses → "on <model>" under its name
 *   start → circle, end → double circle
 *   model → parallelogram (the AMN "slab") in a "Model layer" subgraph
 *   environment → subgraph (third-party or untrusted: 🔒 and a dash-dot border)
 *
 * Delegates are thick (a handoff is labelled "handoff"), read and write are
 * dotted, and invoke is thin.
 */

const AMN_NAME = __m4.AMN_NAME; const SITE_URL = __m4.SITE_URL; const effectiveKind = __m4.effectiveKind; const familyOf = __m4.familyOf; const CONTAINER_KINDS = __m4.CONTAINER_KINDS; const modelsOf = __m4.modelsOf; const gatewayPlaces = __m4.gatewayPlaces; const isDeterministic = __m4.isDeterministic; const gateBy = __m4.gateBy; const capText = __m4.capText; const briefOf = __m4.briefOf; const internetText = __m4.internetText;

/** @typedef {{ direction?: 'LR'|'TB', modelLayer?: boolean, legend?: boolean }} MermaidOptions */

const STORE_KINDS = new Set(['store']);

const PROVIDER_WORD = { builtin: 'built-in', mcp: 'MCP', api: 'API', custom: 'own code' };
const SIDE_WORD = { read: 'reads', write: 'writes', irreversible: "can't undo" };
const HOOK_EVENT_WORD = {
  'session-start': 'at session start', 'user-prompt': 'on each prompt', 'pre-tool': 'before tool call',
  'post-tool': 'after tool call', 'pre-response': 'before reply', stop: 'when it stops', 'subagent-stop': 'when a subagent stops',
  'pre-compact': 'before compaction', notification: 'on notification',
};
const HOOK_EFFECT_WORD = { block: 'blocks', modify: 'changes', inject: 'adds context', allow: 'allows', log: 'logs' };
const GATE_WORD = { human: 'person approves', code: 'code check', model: 'model check' };
/** @param {any} t */
function transportWord(t) {
  if (t == null || t === '') return '';
  const s = String(t).toLowerCase();
  return s === 'stdio' ? 'local' : /http|sse|ws/.test(s) ? 'remote' : String(t);
}

const TRIGGER_WORD = {
  human: 'person', a2a: 'A2A', mcp: 'MCP call', parent: 'spawned', schedule: 'schedule', event: 'event', api: 'API',
};
const OUTCOME_WORD = {
  returned: 'result', artifact: 'artifact', handoff: 'handoff', escalated: 'escalated', failed: 'failed', silent: 'silent',
};

/** Connector kind → [mermaid arrow, label prefix, dashed?] */
const EDGE = {
  sequence: ['-->', '', null],
  delegate: ['==>', '', null],
  handoff: ['==>', 'handoff', null],
  invoke: ['-->', '', null],
  read: ['-.->', '', '2 3'],
  write: ['-.->', '', '2 3'],
  'read-write': ['<-.->', '', '2 3'],
  attach: ['--o', 'hook', '2 3'],
};

const CLASS_DEFS = [
  'classDef actor fill:#eef2ff,stroke:#111,stroke-width:2px,color:#111',
  'classDef delegated fill:#eef2ff,stroke:#111,stroke-width:2px,stroke-dasharray:5 3,color:#111',
  'classDef system fill:#e5e5e5,stroke:#111,stroke-width:2px,color:#111',
  'classDef capability fill:#fff4e5,stroke:#111,stroke-width:2px,color:#111',
  'classDef context fill:#f3eefe,stroke:#111,stroke-width:2px,color:#111',
  'classDef control fill:#fdecee,stroke:#111,stroke-width:2px,color:#111',
  'classDef start fill:#fff,stroke:#111,stroke-width:1.5px,color:#111',
  'classDef finish fill:#fff,stroke:#111,stroke-width:4px,color:#111',
  'classDef model fill:#e8f8ee,stroke:#111,stroke-width:2px,color:#111',
  'classDef inferred opacity:0.55,stroke-dasharray:3 3',
];

/** Make an id safe for Mermaid (letters, digits, underscore). */
function mid(id) {
  const safe = String(id).replace(/[^A-Za-z0-9_]/g, '_');
  // Mermaid reserves a few words as node ids.
  return /^(end|graph|subgraph|style|class|classDef|click|linkStyle|flowchart|direction)$/i.test(safe) ? `n_${safe}` : safe;
}

/** Escape a label for a quoted Mermaid string. Line breaks are the only markup let through. */
function q(text) {
  return String(text).replace(/"/g, '#quot;').replace(/<(?!br\/>)/g, '#lt;').replace(/\r\n?|\n/g, '<br/>');
}

/** A title for the YAML front matter: one line, quoted unless it is plainly just words. @param {any} title */
function yamlTitle(title) {
  const t = String(title).replace(/[\r\n\u0085\u2028\u2029]+/g, ' ');
  return /^[\p{L}][\p{L}\p{N} ,.()'/-]*$/u.test(t) ? t : JSON.stringify(t);
}

/** @param {string} label */
const modelShort = (label) => String(label).replace(/\s+model$/i, '');

/** Untrusted text gets in here; an MCP server carries the mark for its tools. @param {any} el @param {Map<string, any[]>} toolsByServer */
const isUntrusted = (el, toolsByServer) => el.untrusted === true
  || (effectiveKind(el) === 'mcp-server' && (toolsByServer.get(el.id) ?? []).some((t) => t.untrusted === true));

/**
 * @param {any} el
 * @param {Map<string, any[]>} toolsByServer
 * @param {Map<string, any>} byId
 * @param {ReturnType<typeof gatewayPlaces>} places
 */
function nodeText(el, toolsByServer, byId, places) {
  const kind = effectiveKind(el);
  let label = el.label ?? el.id;
  if (kind === 'start') {
    const t = TRIGGER_WORD[el.trigger] ?? el.trigger ?? '';
    label = el.label ? `${el.label}<br/>${t}` : t;
  } else if (kind === 'end') {
    const o = OUTCOME_WORD[el.outcome] ?? el.outcome ?? '';
    label = el.label ? `${el.label}<br/>${o}` : o;
  } else if (kind === 'mcp-server' && toolsByServer.has(el.id)) {
    const tools = toolsByServer.get(el.id) ?? [];
    const list = tools.map((t) => `${t.label ?? t.id}${t.side ? ` (${SIDE_WORD[t.side] ?? t.side})` : ''}`).join(', ');
    label = `${label}<br/>${['MCP', transportWord(el.transport)].filter(Boolean).join(' ')} · ${list}`;
  } else if (kind === 'mcp-server' && el.transport) {
    label = `${label}<br/>MCP ${transportWord(el.transport)}`;
  } else if (kind === 'tool' && (el.side || el.provider)) {
    label = `${label}<br/>${[PROVIDER_WORD[el.provider] ?? el.provider, SIDE_WORD[el.side] ?? el.side].filter(Boolean).join(' · ')}`;
  } else if (kind === 'hook') {
    const parts = [HOOK_EFFECT_WORD[el.effect] ?? el.effect, HOOK_EVENT_WORD[el.event] ?? el.event, el.matcher].filter(Boolean);
    if (parts.length) label = `${label}<br/>${parts.join(' · ')}`;
  } else if (kind === 'gate') {
    label = `${label}<br/>${GATE_WORD[gateBy(el)]}`;
  }
  const runsIn = places.get(el.id)?.runsIn;
  if (runsIn) label = `${label}<br/>runs in ${runsIn.label ?? runsIn.id}`;
  for (const [word, text] of briefOf(el)) label = `${label}<br/>${word}: ${text}`;
  if (kind === 'agent' && capText(el)) label = `${label}<br/>${capText(el)}`;
  if (el.loop && typeof el.loop === 'object') {
    const l = el.loop;
    const limits = [l.max !== undefined ? `max ${l.max}` : '', l.budget !== undefined ? l.budget : ''].filter(Boolean);
    label = `${label}<br/>↻ ${limits.join(', ') || 'loop'}`;
  }
  const models = modelsOf(el).map((m) => modelShort(byId.get(m)?.label ?? m));
  if (models.length && familyOf(el) !== 'model') label = `${label}<br/>on ${models.join(', ')}`;
  if (isDeterministic(el)) label = `■ ${label}`;
  if (isUntrusted(el, toolsByServer)) label = `⚠ ${label}`;
  return q(label);
}

/** @param {any} el @param {string} text */
function shape(el, text) {
  const kind = effectiveKind(el);
  const id = mid(el.id);
  switch (familyOf(el)) {
    case 'actor':
      return kind === 'external-system' ? `${id}["${text}"]` : `${id}("${text}")`;
    case 'capability':
      return `${id}{{"${text}"}}`;
    case 'context':
      return STORE_KINDS.has(kind) ? `${id}[("${text}")]` : `${id}>"${text}"]`;
    case 'control':
      if (kind === 'hook') return `${id}[\\"${text}"/]`;
      return kind === 'gate' ? `${id}[/"${text}"\\]` : `${id}{"${text}"}`;
    case 'event':
      return kind === 'end' ? `${id}((("${text}")))` : `${id}(("${text}"))`;
    case 'model':
      return `${id}[/"${text}"/]`;
    default:
      return `${id}["${text}"]`;
  }
}

/** @param {any} el @param {Set<string>} delegated */
function classOf(el, delegated) {
  const kind = effectiveKind(el);
  const fam = familyOf(el);
  let cls = fam;
  if (kind === 'agent' && delegated.has(el.id)) cls = 'delegated';
  else if (kind === 'external-system') cls = 'system';
  else if (kind === 'start') cls = 'start';
  else if (kind === 'end') cls = 'finish';
  return el.inferred ? [cls, 'inferred'] : [cls];
}

/** @param {any} el */
const outside = (el) => el.trust === 'third-party' || el.trust === 'untrusted';

/** @param {any} el */
function containerTitle(el) {
  const name = el.label ?? el.id;
  const kind = el.env ?? (outside(el) ? '' : 'environment');
  const internet = internetText(el);
  const cap = capText(el);
  return `${isDeterministic(el) ? '■ ' : ''}${outside(el) ? '🔒 ' : ''}${name}${kind && kind !== name ? ` · ${kind}` : ''}${internet ? ` · ${internet}` : ''}${cap ? ` · ${cap}` : ''}`;
}

const KEY_NAME = {
  agent: 'Agent', human: 'Human', 'external-system': 'External system',
  tool: 'Tool', 'mcp-server': 'MCP server', 'model-call': 'Model call', prompt: 'Prompt', skill: 'Skill',
  store: 'Store', artifact: 'Artifact', decision: 'Decision', gate: 'Gate: must pass to go on',
  hook: '■ Hook: script at a lifecycle point', start: 'Start event', end: 'End event', gateway: 'Gateway in front of a model', model: 'Model',
};
const KEY_CONNECTOR = {
  sequence: 'solid arrow: then', delegate: 'thick arrow: delegate, waits for result', handoff: 'thick arrow labelled handoff: control leaves',
  invoke: 'thin arrow: calls', read: 'dotted: reads', write: 'dotted: writes', 'read-write': 'dotted both ways: reads and writes',
  attach: 'dotted with circle, hook: hook attached to an agent',
};

/** A "Key" subgraph showing one sample of each element kind used, and what each line means. */
function keyLines(elements, usedConnectors, toolsByServer, usedContext, usedOrder) {
  const seen = new Set();
  const out = ['  subgraph amn_key["Key: AMN symbols used here"]', '    direction LR'];
  const classes = [];
  let i = 0;
  for (const el of elements) {
    const kind = effectiveKind(el);
    if (CONTAINER_KINDS.has(kind) || seen.has(kind) || (kind === 'tool' && el.server)) continue;
    seen.add(kind);
    const sample = { id: `amn_key_${i++}`, kind, label: KEY_NAME[kind] ?? kind, trigger: el.trigger, outcome: el.outcome };
    out.push(`    ${shape(sample, q(sample.label))}`);
    classes.push([sample.id, classOf({ ...sample, inferred: false }, new Set())[0]]);
  }
  const envs = elements.filter((e) => CONTAINER_KINDS.has(effectiveKind(e)));
  const notes = [
    ...(envs.some((e) => !outside(e)) ? ['Box with thick border: where it runs'] : []),
    ...(envs.some(outside) ? ['Box with 🔒 and dash-dot border: someone else\'s system'] : []),
    ...[...usedConnectors].map((k) => KEY_CONNECTOR[k]).filter(Boolean),
    ...(envs.some((e) => isDeterministic(e)) ? ['■ on a box: plain code runs the steps inside'] : []),
    ...(elements.some((e) => isDeterministic(e) && !envs.includes(e)) ? ['■ before a name: deterministic, code not a model'] : []),
    ...(elements.some((e) => isUntrusted(e, toolsByServer)) ? ['⚠ before a name: untrusted text gets in here'] : []),
    ...(elements.some((e) => e.loop && typeof e.loop === 'object') ? ['↻ under a name: repeats, up to the limit shown'] : []),
    ...(usedContext ? ['full context / brief only: what the caller passes on'] : []),
    ...(usedOrder ? ['step 1, step 2: intended order; same number, same time'] : []),
    ...(elements.some((e) => effectiveKind(e) === 'tool' && !e.server) || toolsByServer.size
      ? ['Tool labels say who provides it: built-in (agent harness), MCP (local or remote), API, own code'] : []),
  ];
  if (notes.length) out.push(`    amn_key_lines["${q(notes.join('\n'))}"]`);
  // Invisible links lay the samples out in a row (they come after every real
  // edge, so linkStyle indexes of real edges are unaffected).
  const ids = [...classes.map(([id]) => id), ...(notes.length ? ['amn_key_lines'] : [])];
  if (ids.length > 1) out.push(`    ${ids.join(' ~~~ ')}`);
  out.push('  end');
  for (const [id, cls] of classes) out.push(`  class ${id} ${cls}`);
  if (notes.length) out.push('  style amn_key_lines fill:none,stroke:none,text-align:left');
  return out;
}

/**
 * Convert an AMN model to Mermaid flowchart source.
 * @param {any} model
 * @param {MermaidOptions} [options]
 * @returns {string}
 */
function toMermaid(model, options = {}) {
  const direction = options.direction ?? 'LR';
  const elements = Array.isArray(model.elements) ? model.elements : [];
  const connectors = Array.isArray(model.connectors) ? model.connectors : [];
  const byId = new Map(elements.map((e) => [e.id, e]));
  const delegated = new Set(connectors.filter((c) => c && c.kind === 'delegate').map((c) => c.to));

  // MCP tools collapse into their server, as in the SVG renderer.
  /** @type {Map<string, any[]>} */
  const toolsByServer = new Map();
  /** @type {Map<string, string>} */
  const alias = new Map();
  for (const el of elements) {
    if (effectiveKind(el) === 'tool' && el.server && byId.has(el.server)) {
      if (!toolsByServer.has(el.server)) toolsByServer.set(el.server, []);
      toolsByServer.get(el.server)?.push(el);
      alias.set(el.id, el.server);
    }
  }

  const hidden = new Set();
  if (options.modelLayer === false) for (const el of elements) if (familyOf(el) === 'model') hidden.add(el.id);

  // a gateway is drawn with the models behind it, not where it is declared
  const places = gatewayPlaces(elements);
  /** @type {Map<string, any[]>} children by container id ('' = top level) */
  const children = new Map();
  for (const el of elements) {
    if (alias.has(el.id) || hidden.has(el.id)) continue;
    const env = places.has(el.id) ? places.get(el.id)?.home : el.in;
    const parent = env && byId.has(env) && CONTAINER_KINDS.has(effectiveKind(byId.get(env))) ? env : '';
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent)?.push(el);
  }

  const lines = [`flowchart ${direction}`, `  %% Made with ${AMN_NAME}: ${SITE_URL}`];
  if (model.meta?.title) lines.unshift(`---\ntitle: ${yamlTitle(model.meta.title)}\n---`);
  const visited = new Set();
  /** @type {string[]} */
  const containerStyles = [];

  /** @param {string} parent @param {string} indent */
  const emit = (parent, indent) => {
    const kids = children.get(parent) ?? [];
    const models = [];
    for (const el of kids) {
      if (visited.has(el.id)) continue;
      visited.add(el.id);
      if (CONTAINER_KINDS.has(effectiveKind(el))) {
        lines.push(`${indent}subgraph ${mid(el.id)}["${q(containerTitle(el))}"]`);
        emit(el.id, indent + '  ');
        lines.push(`${indent}end`);
        const border = outside(el) ? 'stroke-dasharray:8 3 2 3' : 'stroke-width:3px';
        containerStyles.push(`  style ${mid(el.id)} fill:none,stroke:#111,${border}`);
      } else if (familyOf(el) === 'model' && parent === '') {
        models.push(el);
      } else {
        lines.push(`${indent}${shape(el, nodeText(el, toolsByServer, byId, places))}`);
      }
    }
    if (models.length) {
      lines.push(`${indent}subgraph amn_model_layer["Model layer"]`);
      for (const el of models) lines.push(`${indent}  ${shape(el, nodeText(el, toolsByServer, byId, places))}`);
      lines.push(`${indent}end`);
      containerStyles.push('  style amn_model_layer fill:#f4f4f4,stroke:#bbb,stroke-dasharray:2 3');
    }
  };
  emit('', '  ');

  const styles = [];
  let index = 0;
  /** @type {Set<string>} */
  const usedConnectors = new Set();
  let usedContext = false;
  let usedOrder = false;
  for (const c of connectors) {
    const from = alias.get(c.from) ?? c.from;
    const to = alias.get(c.to) ?? c.to;
    if (!byId.has(from) || !byId.has(to) || hidden.has(from) || hidden.has(to)) continue;
    const k = c.kind === 'delegate' && c.returns === false ? 'handoff' : c.kind;
    const [arrow, prefix, dash] = EDGE[k] ?? ['-->', c.kind, null];
    const parts = [];
    if (c.order !== undefined && model.mode !== 'run') { parts.push(`step ${c.order}`); usedOrder = true; }
    if (prefix) parts.push(prefix);
    if (c.to !== to) parts.push(byId.get(c.to)?.label ?? c.to);
    if (c.label) parts.push(c.label);
    if (c.count !== undefined) parts.push(`×${c.count}`);
    if (c.async) parts.push('async');
    if (c.context) { parts.push(c.context === 'full' ? 'full context' : 'brief only'); usedContext = true; }
    const text = parts.length ? `|"${q(parts.join(' · '))}"|` : '';
    lines.push(`  ${mid(from)} ${arrow}${text} ${mid(to)}`);
    usedConnectors.add(k);
    if (dash) styles.push(`  linkStyle ${index} stroke-dasharray:${dash}`);
    else if (c.kind === 'invoke') styles.push(`  linkStyle ${index} stroke-width:1px`);
    index++;
  }
  // Lines the model implies: hooks to what they attach to, tools and MCP servers
  // to their system, and each user of a model behind a gateway to the gateway, then on to the model.
  /** @type {Array<[string, string, string]>} */
  const implied = [];
  const gatewayOf = (/** @type {string} */ m) => {
    const g = byId.get(m)?.gateway;
    return effectiveKind(byId.get(g)) === 'gateway' ? g : null;
  };
  for (const el of elements) {
    const kind = effectiveKind(el);
    if (kind === 'hook' && byId.has(el.attachedTo)) implied.push([alias.get(el.attachedTo) ?? el.attachedTo, el.id, 'attach']);
    else if ((kind === 'tool' || kind === 'mcp-server') && byId.has(el.system)) implied.push([el.id, el.system, 'invoke']);
    else if (kind === 'model' && gatewayOf(el.id)) implied.push([gatewayOf(el.id), el.id, 'invoke']);
    for (const g of new Set(modelsOf(el).map(gatewayOf))) if (g) implied.push([el.id, g, 'invoke']);
  }
  for (const [from, to, k] of implied) {
    if (hidden.has(from) || hidden.has(to) || !visited.has(from) || !visited.has(to)) continue;
    if (connectors.some((c) => (c.from === from && c.to === to) || (c.from === to && c.to === from))) continue;
    const [arrow, prefix, dash] = EDGE[k];
    lines.push(`  ${mid(from)} ${arrow}${prefix ? `|"${prefix}"|` : ''} ${mid(to)}`);
    usedConnectors.add(k);
    if (dash) styles.push(`  linkStyle ${index} stroke-dasharray:${dash}`);
    else styles.push(`  linkStyle ${index} stroke-width:1px`);
    index++;
  }
  if (options.legend !== false) lines.push(...keyLines(elements.filter((e) => visited.has(e.id)), usedConnectors, toolsByServer, usedContext, usedOrder));
  lines.push(...styles, ...containerStyles);
  if (options.legend !== false) lines.push('  style amn_key fill:none,stroke:#999,stroke-dasharray:2 3');

  lines.push(...CLASS_DEFS.map((d) => `  ${d}`));
  /** @type {Map<string, string[]>} */
  const classes = new Map();
  for (const el of elements) {
    if (!visited.has(el.id) || CONTAINER_KINDS.has(effectiveKind(el))) continue;
    for (const cls of classOf(el, delegated)) {
      if (!classes.has(cls)) classes.set(cls, []);
      classes.get(cls)?.push(mid(el.id));
    }
  }
  for (const [cls, ids] of classes) lines.push(`  class ${ids.join(',')} ${cls}`);
  return lines.join('\n') + '\n';
}

return { toMermaid: toMermaid };
})();

// ---- src/browser.js
const __m0 = (function () {
// Browser entry point: registers <amn-viewer> and exposes window.AMN.

const AmnViewer = __m1.AmnViewer; const defineViewer = __m1.defineViewer;
const parse = __m14.parse;
const print = __m15.print;
const toMermaid = __m17.toMermaid;
const toDrawio = __m16.toDrawio;
const lint = __m8.lint;
const render = __m2.render; const layout = __m2.layout; const viewFilter = __m2.viewFilter;

/** Load AMN text, a JSON string or a model object. */
function load(textOrJson) {
  if (textOrJson && typeof textOrJson === 'object') return textOrJson;
  if (typeof textOrJson !== 'string') throw new TypeError('load() expects AMN text, a JSON string or an object');
  return textOrJson.trimStart().startsWith('{') ? JSON.parse(textOrJson) : parse(textOrJson);
}

const AMN = { parse, print, toMermaid, toDrawio, lint, render, layout, viewFilter, load, AmnViewer, defineViewer };

if (typeof window !== 'undefined') window.AMN = AMN;

return { load: load, AMN: AMN };
})();
})();
