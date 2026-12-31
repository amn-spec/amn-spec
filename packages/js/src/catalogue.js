// @ts-check
/**
 * The AMN v0.2 kind catalogue: the single source of truth for element kinds,
 * text keywords, connector kinds and arrows, enum values and aliases, and the
 * kind families the linter and renderer use. See docs/model.md.
 *
 * @module catalogue
 */

/** Language version written in the `amn` field. */
export const AMN_VERSION = '0.2';

/** The notation's full name. "AMN" alone is ambiguous, so use this wherever a diagram leaves the project. */
export const AMN_NAME = 'AMN (Agent Modelling Notation)';

/** Public home of the notation. Every exported diagram links here. */
export const SITE_URL = 'https://amn-spec.org';

/**
 * Every core element kind with its family, text keyword, and whether it is a
 * container. Family names: actor, capability, context, control, event,
 * environment, model.
 *
 * @type {Record<string, { family: string, keyword: string, container?: boolean }>}
 */
export const ELEMENT_KINDS = {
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
export const CORE_KINDS = Object.keys(ELEMENT_KINDS);

/** Text keyword → kind (`mcp` → `mcp-server`). @type {Record<string, string>} */
export const KEYWORD_TO_KIND = Object.fromEntries(
  Object.entries(ELEMENT_KINDS).map(([kind, info]) => [info.keyword, kind]),
);

/** Kind → text keyword (`mcp-server` → `mcp`). @type {Record<string, string>} */
export const KIND_TO_KEYWORD = Object.fromEntries(
  Object.entries(ELEMENT_KINDS).map(([kind, info]) => [kind, info.keyword]),
);

/**
 * Keywords that declare an element with the plain `<keyword> <id> ["Label"]
 * <clauses…>` form (not containers, events or models).
 */
export const SIMPLE_KEYWORDS = Object.entries(ELEMENT_KINDS)
  .filter(([, info]) => !info.container && info.family !== 'event' && info.keyword !== 'model')
  .map(([, info]) => info.keyword);

// ---------------------------------------------------------------------------
// Families used by the linter and renderer (docs/model.md section 5)

export const ACTOR_KINDS = new Set(['agent', 'human', 'external-system']);
/** Kinds that call a model and so must name one (rule model-stated). Gates with `by=model` count too. */
export const REASONING_KINDS = new Set(['agent', 'model-call']);
export const CAPABILITY_KINDS = new Set(['tool', 'mcp-server', 'model-call']);
export const CONTEXT_KINDS = new Set(['prompt', 'skill', 'store', 'artifact']);
export const CONTAINER_KINDS = new Set(['environment']);
export const CONTROL_KINDS = new Set(['decision', 'gate', 'hook']);
export const EVENT_KINDS = new Set(['start', 'end']);
export const MODEL_KINDS = new Set(['gateway', 'model']);
/** Flow kinds: events, actors, decisions and gates (plus anything a sequence touches). */
export const FLOW_KINDS = new Set([...EVENT_KINDS, ...ACTOR_KINDS, 'decision', 'gate']);

// ---------------------------------------------------------------------------
// Connectors

/** All core connector kinds. */
export const CONNECTOR_KINDS = ['sequence', 'delegate', 'invoke', 'read', 'write', 'read-write'];

/** Connector kinds that carry flow (reachability, the upstream walk for gates). */
export const FLOW_CONNECTORS = new Set(['sequence', 'delegate']);

/**
 * Arrow token → connector kind. `..>` is `read` or `write` depending on the
 * left node (resolved by the parser); `=>>` is a delegate that does not
 * return (`returns: false`, a handoff).
 */
export const ARROWS = {
  '->': 'sequence',
  '=>': 'delegate',
  '=>>': 'delegate',
  '~>': 'invoke',
  '..>': 'read-or-write',
};

/** Connector kind → arrow token, for kinds that have one. */
export const KIND_TO_ARROW = {
  sequence: '->',
  delegate: '=>',
  invoke: '~>',
  read: '..>',
  write: '..>',
};

/** Clause keyword → connector kind for ref-list clauses. */
export const REF_CLAUSES = {
  reads: 'read',
  writes: 'write',
  readwrites: 'read-write',
};

/** Keywords that start a clause; a line starting with one continues the line before. */
export const CLAUSE_KEYWORDS = ['on', 'reads', 'writes', 'readwrites', 'tools', 'loop', 'via'];

// ---------------------------------------------------------------------------
// Enums and aliases

export const START_TRIGGERS = ['human', 'a2a', 'mcp', 'parent', 'schedule', 'event', 'api'];
/** Accepted when reading, never written. */
export const TRIGGER_ALIASES = { webhook: 'event', spawn: 'parent' };

export const END_OUTCOMES = ['returned', 'artifact', 'handoff', 'escalated', 'failed', 'silent'];
/** Accepted when reading, never written. */
export const OUTCOME_ALIASES = { result: 'returned' };

export const ENV_KINDS = ['developer-machine', 'sandbox', 'vendor-hosted', 'self-hosted', 'client-device'];
/** Accepted when reading, never written. */
export const ENV_ALIASES = { client: 'client-device' };

/** Who an environment belongs to. `internal` is the default and is not written. */
export const TRUST_LEVELS = ['internal', 'third-party', 'untrusted'];
export const SIDES = ['read', 'write', 'irreversible'];
/** What provides a tool: the agent harness, an MCP server, a direct API call, or the team's own code. */
export const TOOL_PROVIDERS = ['builtin', 'mcp', 'api', 'custom'];
/** Who decides at a gate: a person (approval), plain code, or a model. */
export const GATE_BY = ['human', 'code', 'model'];
/** Lifecycle points a hook can attach to. */
export const HOOK_EVENTS = ['session-start', 'user-prompt', 'pre-tool', 'post-tool', 'pre-response', 'stop', 'subagent-stop', 'pre-compact', 'notification'];
/** What a hook does when it fires. */
export const HOOK_EFFECTS = ['block', 'modify', 'inject', 'allow', 'log'];
/** Strength of a side effect, for "strongest side" comparisons. */
export const SIDE_RANK = { read: 1, write: 2, irreversible: 3 };
/** What can be reached on the internet from inside an environment. */
export const EGRESS = ['open', 'allowlist', 'none'];

/** How many approved sites are written on a box before the rest become "+2 more". */
const SITES_SHOWN = 3;

/**
 * An environment's internet access in plain words, for example "no internet"
 * or "internet: only github.com, npm". Empty when `egress` is not stated.
 * @param {Record<string, any>} el
 */
export function internetText(el) {
  if (el.egress === 'none') return 'no internet';
  if (el.egress === 'open') return 'open internet';
  if (el.egress !== 'allowlist') return '';
  const sites = typeof el.sites === 'string' ? el.sites.split(',').map((s) => s.trim()).filter(Boolean) : [];
  if (!sites.length) return 'internet: approved sites only';
  const more = sites.length - SITES_SHOWN;
  return `internet: only ${sites.slice(0, SITES_SHOWN).join(', ')}${more > 0 ? ` +${more} more` : ''}`;
}

export const STORE_SCOPES = ['turn', 'session', 'user', 'project', 'shared'];
/** What a store holds. `memory` and `knowledge` get their own glyph; the rest are a plain cylinder. */
export const STORE_TYPES = ['memory', 'knowledge', 'database', 'files'];
/** What a tool does, where it matters for review. Absent means an ordinary tool. */
export const TOOL_TYPES = ['code', 'computer'];
/** `type` → glyph for stores and tools that have one. */
export const TYPE_GLYPHS = {
  store: { memory: 'bookmark', knowledge: 'magnifier' },
  tool: { code: 'terminal', computer: 'pointer' },
};
/** Kinds that can carry `untrusted: true`: the places text written by outsiders gets in. */
export const UNTRUSTED_KINDS = new Set(['start', 'tool', 'mcp-server', 'store', 'external-system']);

/** Kinds that can carry a cap on turns (`maxTurns`) and on spend (`budget`). */
export const CAP_KINDS = new Set(['agent', 'environment']);

/**
 * The caps written on an agent, for example "max 20 turns · 200k tokens".
 * On an environment they cover everything that runs inside, so they end "in total".
 * @param {Record<string, any>} el
 */
export function capText(el) {
  if (!CAP_KINDS.has(el.kind)) return '';
  const parts = [];
  if (el.maxTurns != null) parts.push(`${el.maxTurns} turn${el.maxTurns === 1 ? '' : 's'}`);
  if (el.budget != null && el.budget !== '') parts.push(String(el.budget));
  if (!parts.length) return '';
  return `max ${parts.join(' · ')}${el.kind === 'environment' ? ' in total' : ''}`;
}

/** What an agent says about its job, in reading order: the field and the word drawn beside it. An end can carry `gives` too. */
export const BRIEF_FIELDS = [['gets', 'Gets'], ['does', 'Does'], ['gives', 'Gives']];
/** Which of those fields each kind can carry. @type {Record<string, string[]>} */
export const BRIEF_KINDS = { agent: ['gets', 'does', 'gives'], end: ['gives'] };

/**
 * The lines an agent or an end writes about itself, as [word, text] pairs.
 * @param {Record<string, any>} el
 * @returns {[string, string][]}
 */
export function briefOf(el) {
  const own = Object.prototype.hasOwnProperty.call(BRIEF_KINDS, el.kind) ? BRIEF_KINDS[el.kind] : [];
  return /** @type {[string, string][]} */ (BRIEF_FIELDS
    .filter(([f]) => own.includes(f) && typeof el[f] === 'string' && el[f].trim())
    .map(([f, word]) => [word, el[f].trim()]));
}

/** How much of its own context a caller passes to the agent it delegates to. */
export const CONTEXT_MODES = ['full', 'brief'];
/** Connector kinds that can carry `order`, the caller's intended order (a sequence only beside numbered calls). */
export const ORDER_KINDS = new Set(['sequence', 'delegate', 'invoke']);
export const MODEL_HOSTING = ['vendor-api', 'cloud-marketplace', 'local'];
export const STEP_STATUSES = ['ok', 'error', 'retried', 'skipped'];

/** The lint rules, in report order. `invalid` is the only error. */
export const RULES = [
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
export function coreKind(name) {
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
export function effectiveKind(element) {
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
export function familyOf(elementOrKind) {
  const kind = typeof elementOrKind === 'string' ? coreKind(elementOrKind) : effectiveKind(elementOrKind);
  return kind ? ELEMENT_KINDS[kind].family : undefined;
}

/** @param {string | undefined} kind @returns {boolean} */
export function isContainerKind(kind) {
  return !!kind && CONTAINER_KINDS.has(kind);
}

/**
 * The models an element names in `model` (a string or a list), as a list.
 * @param {{ model?: unknown } | undefined | null} element
 * @returns {string[]}
 */
export function modelsOf(element) {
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
export function gatewayPlaces(elements) {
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
export function isDeterministic(element) {
  if (!element) return false;
  const k = effectiveKind(element);
  return k === 'hook' || (k === 'gate' && element.by === 'code') || element.deterministic === true;
}

/** Gate decider, defaulting to a person. @param {{ by?: unknown }} element */
export function gateBy(element) {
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
export const GATE_GLYPHS = { human: 'person', code: 'shield', model: 'spark' };

/** Trigger → glyph for start events. */
export const TRIGGER_GLYPHS = {
  human: 'person',
  a2a: 'a2a',
  mcp: 'plug',
  parent: 'spawn',
  schedule: 'clock',
  event: 'envelope',
  api: 'braces',
};

/** End outcome → glyph (`null` = no glyph). */
export const OUTCOME_GLYPHS = {
  returned: 'back',
  artifact: 'page',
  handoff: 'dbl',
  escalated: 'person',
  failed: 'cross',
  silent: null,
};

/** Environment `env` → glyph on the name tab. A third-party place with no `env` gets a lock. */
export const ENV_GLYPHS = {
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
export function glyphFor(element) {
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
