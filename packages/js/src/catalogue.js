// @ts-check
/**
 * The AMN v0.1 kind catalogue: the single source of truth for element kinds,
 * text keywords, connector kinds and arrows, enum values and aliases, and the
 * kind families the linter and renderer use. See docs/model.md.
 *
 * @module catalogue
 */

/** Language version written in the `amn` field. */
export const AMN_VERSION = '0.1';

/** The five diagram views. */
export const VIEWS = ['structure', 'flow', 'run', 'context', 'deployment'];

/**
 * Every core element kind with its family, text keyword, and whether it is a
 * container. Family names: actor, capability, context, control, boundary,
 * event, environment, model.
 *
 * @type {Record<string, { family: string, keyword: string, container?: boolean }>}
 */
export const ELEMENT_KINDS = {
  agent: { family: 'actor', keyword: 'agent' },
  orchestrator: { family: 'actor', keyword: 'orchestrator' },
  subagent: { family: 'actor', keyword: 'subagent' },
  human: { family: 'actor', keyword: 'human' },
  'external-system': { family: 'actor', keyword: 'system' },
  tool: { family: 'capability', keyword: 'tool' },
  'mcp-server': { family: 'capability', keyword: 'mcp' },
  skill: { family: 'capability', keyword: 'skill' },
  'code-execution': { family: 'capability', keyword: 'exec' },
  retrieval: { family: 'capability', keyword: 'retrieval' },
  'model-call': { family: 'capability', keyword: 'modelcall' },
  'system-prompt': { family: 'context', keyword: 'prompt' },
  'few-shot': { family: 'context', keyword: 'fewshot' },
  memory: { family: 'context', keyword: 'memory' },
  'knowledge-source': { family: 'context', keyword: 'knowledge' },
  artifact: { family: 'context', keyword: 'artifact' },
  'context-window': { family: 'context', keyword: 'window', container: true },
  decision: { family: 'control', keyword: 'decision' },
  parallel: { family: 'control', keyword: 'parallel' },
  guardrail: { family: 'control', keyword: 'guardrail' },
  approval: { family: 'control', keyword: 'approval' },
  evaluator: { family: 'control', keyword: 'evaluator' },
  hook: { family: 'control', keyword: 'hook' },
  'trust-boundary': { family: 'boundary', keyword: 'boundary', container: true },
  group: { family: 'boundary', keyword: 'group', container: true },
  start: { family: 'event', keyword: 'start' },
  intermediate: { family: 'event', keyword: 'wait' },
  end: { family: 'event', keyword: 'end' },
  error: { family: 'event', keyword: 'error' },
  environment: { family: 'environment', keyword: 'env', container: true },
  model: { family: 'model', keyword: 'model' },
  'model-router': { family: 'model', keyword: 'router' },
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
  .filter(([, info]) => !info.container && info.family !== 'event' && info.family !== 'model')
  .map(([, info]) => info.keyword);

// ---------------------------------------------------------------------------
// Linter families (docs/model.md section 6)

export const ACTOR_KINDS = new Set(['agent', 'orchestrator', 'subagent', 'human', 'external-system']);
export const REASONING_KINDS = new Set(['agent', 'orchestrator', 'subagent', 'evaluator', 'model-call']);
export const CAPABILITY_KINDS = new Set(['tool', 'mcp-server', 'skill', 'code-execution', 'retrieval', 'model-call']);
/** Context kinds as the linter uses them (context windows are containers, not context). */
export const CONTEXT_KINDS = new Set(['system-prompt', 'few-shot', 'memory', 'knowledge-source', 'artifact']);
export const CONTAINER_KINDS = new Set(['environment', 'trust-boundary', 'group', 'context-window']);
export const CONTROL_KINDS = new Set(['decision', 'parallel', 'guardrail', 'approval', 'evaluator']);
export const EVENT_KINDS = new Set(['start', 'intermediate', 'end', 'error']);
export const MODEL_KINDS = new Set(['model', 'model-router']);
/** Flow kinds: events, actors and control (plus anything a sequence touches). */
export const FLOW_KINDS = new Set([...EVENT_KINDS, ...ACTOR_KINDS, ...CONTROL_KINDS]);

// ---------------------------------------------------------------------------
// Connectors

/** All core connector kinds. */
export const CONNECTOR_KINDS = [
  'sequence', 'delegate', 'handoff', 'return', 'invoke', 'read', 'write',
  'read-write', 'message', 'produces', 'runs-on',
];

/** Connector kinds that carry flow (W4 reachability, W8 upstream walk). */
export const FLOW_CONNECTORS = new Set(['sequence', 'delegate', 'handoff', 'message', 'return']);

/**
 * Arrow token → connector kind. `..>` is `read` or `write` depending on the
 * left node (resolved by the parser), and `<=` points right-to-left: `a <= b`
 * is a `return` from `b` to `a`.
 */
export const ARROWS = {
  '->': 'sequence',
  '=>': 'delegate',
  '=>>': 'handoff',
  '<=': 'return',
  '~>': 'invoke',
  '..>': 'read-or-write',
  '-->': 'message',
};

/** Connector kind → arrow token, for kinds that have one. */
export const KIND_TO_ARROW = {
  sequence: '->',
  delegate: '=>',
  handoff: '=>>',
  return: '<=',
  invoke: '~>',
  read: '..>',
  write: '..>',
  message: '-->',
};

/** Connector modes written in a fan-out (`[3, parallel]`). */
export const CONNECTOR_MODES = ['parallel', 'async'];

/** Clause keyword → connector kind for ref-list clauses. */
export const REF_CLAUSES = {
  reads: 'read',
  writes: 'write',
  readwrites: 'read-write',
  produces: 'produces',
};

/** Keywords that start a clause; a line starting with one continues the line before. */
export const CLAUSE_KEYWORDS = ['on', 'reads', 'writes', 'readwrites', 'produces', 'tools', 'loop', 'via'];

// ---------------------------------------------------------------------------
// Enums and aliases

export const START_TRIGGERS = ['human', 'a2a', 'mcp', 'parent', 'schedule', 'event', 'api'];
/** Triggers for intermediate (`wait`) events, as the schema allows them. */
export const WAIT_TRIGGERS = ['human', 'a2a', 'timer', 'event', 'mcp'];
/** Accepted when reading, never written. */
export const TRIGGER_ALIASES = { webhook: 'event', spawn: 'parent' };

export const END_OUTCOMES = ['returned', 'artifact', 'handoff', 'escalated', 'failed', 'silent'];
/** Accepted when reading, never written. */
export const OUTCOME_ALIASES = { result: 'returned' };

export const ENV_KINDS = ['developer-machine', 'sandbox', 'vendor-hosted', 'self-hosted', 'client-device'];
/** Accepted when reading, never written. */
export const ENV_ALIASES = { client: 'client-device' };

export const TRUST_LEVELS = ['internal', 'third-party', 'untrusted'];
export const SIDES = ['read', 'write', 'irreversible'];
/** What provides a tool: the agent harness, an MCP server, a direct API call, or the app's own code. */
export const TOOL_PROVIDERS = ['builtin', 'mcp', 'api', 'custom'];
/** Lifecycle points a hook can attach to. */
export const HOOK_EVENTS = ['session-start', 'user-prompt', 'pre-tool', 'post-tool', 'pre-response', 'stop', 'subagent-stop', 'pre-compact', 'notification'];
/** What a hook does when it fires. */
export const HOOK_EFFECTS = ['block', 'modify', 'inject', 'allow', 'log'];
/** Strength of a side effect, for "strongest side" comparisons. */
export const SIDE_RANK = { read: 1, write: 2, irreversible: 3 };
export const EGRESS = ['open', 'allowlist', 'none'];
export const MEMORY_SCOPES = ['turn', 'session', 'user', 'project'];
export const JOIN_RULES = ['all', 'first', 'quorum'];
export const ORCHESTRATOR_STRATEGIES = ['planner', 'router', 'supervisor'];
export const ROUTER_STRATEGIES = ['route', 'cascade', 'fallback'];
export const GUARDRAIL_TYPES = ['policy', 'schema', 'pii', 'injection'];
export const MODEL_HOSTING = ['vendor-api', 'cloud-marketplace', 'local'];
export const STEP_STATUSES = ['ok', 'error', 'retried', 'skipped'];

// ---------------------------------------------------------------------------
// Helpers

/** @param {unknown} kind @returns {boolean} true for `prefix:name` profile kinds */
export function isProfileKind(kind) {
  return typeof kind === 'string' && /^[A-Za-z][A-Za-z0-9_-]*:[A-Za-z][A-Za-z0-9_-]*$/.test(kind);
}

/**
 * Resolve a core kind name or text keyword to the core kind name.
 * @param {unknown} name e.g. `knowledge` or `knowledge-source`
 * @returns {string | undefined}
 */
export function coreKind(name) {
  if (typeof name !== 'string') return undefined;
  if (Object.prototype.hasOwnProperty.call(ELEMENT_KINDS, name)) return name;
  if (Object.prototype.hasOwnProperty.call(KEYWORD_TO_KIND, name)) return KEYWORD_TO_KIND[name];
  return undefined;
}

/**
 * The core kind an element behaves as: its kind, or for a profile kind the
 * core kind named by `extends`. Undefined when neither is a core kind.
 * @param {{ kind?: unknown, extends?: unknown } | undefined | null} element
 * @returns {string | undefined}
 */
export function effectiveKind(element) {
  if (!element) return undefined;
  const direct = coreKind(element.kind);
  if (direct && !isProfileKind(element.kind)) return direct;
  if (isProfileKind(element.kind)) return coreKind(element.extends);
  return undefined;
}

/**
 * Family of an element or kind name (actor, capability, context, control,
 * boundary, event, environment, model). Profile kinds use their `extends`.
 * @param {string | { kind?: unknown, extends?: unknown }} elementOrKind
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

const KIND_GLYPHS = {
  agent: 'spark',
  subagent: 'spark',
  orchestrator: 'hub',
  human: 'person',
  'external-system': 'gear',
  tool: 'wrench',
  'mcp-server': 'plug',
  skill: 'book',
  'code-execution': 'terminal',
  retrieval: 'magnifier',
  'model-call': 'chip',
  'system-prompt': 'slash',
  'few-shot': 'list',
  memory: 'clock',
  'knowledge-source': 'book',
  artifact: 'lines',
  'context-window': 'frame',
  decision: null,
  parallel: 'plus',
  guardrail: 'shield',
  approval: 'person',
  evaluator: 'check',
  model: null,
  'model-router': 'branch',
  'trust-boundary': 'lock',
  group: null,
  error: 'bolt',
};

/** Trigger → glyph for start and intermediate events. */
export const TRIGGER_GLYPHS = {
  human: 'person',
  a2a: 'a2a',
  mcp: 'plug',
  parent: 'spawn',
  schedule: 'clock',
  event: 'envelope',
  api: 'braces',
  timer: 'clock',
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

/** Environment `env` → glyph on the name tab. */
export const ENV_GLYPHS = {
  'developer-machine': 'laptop',
  sandbox: 'sandbox',
  'vendor-hosted': 'cloud',
  'self-hosted': 'server',
  'client-device': 'window',
};

/**
 * Glyph name drawn inside an element's shape, or `null` when the element has
 * no glyph (decision, model, group, silent end, unknown kinds). Profile kinds
 * use the glyph of the core kind they extend; events and environments pick
 * their glyph from `trigger`, `outcome` or `env` (aliases accepted).
 *
 * @param {{ kind?: unknown, extends?: unknown, trigger?: unknown, outcome?: unknown, env?: unknown }} element
 * @returns {string | null}
 */
export function glyphFor(element) {
  const kind = effectiveKind(element);
  if (!kind) return null;
  const str = (/** @type {unknown} */ v) => (typeof v === 'string' ? v : '');
  if (kind === 'start' || kind === 'intermediate') {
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
  if (kind === 'environment') {
    const e = str(element.env);
    const env = /** @type {Record<string,string>} */ (ENV_ALIASES)[e] || e;
    return /** @type {Record<string,string>} */ (ENV_GLYPHS)[env] || null;
  }
  const glyph = /** @type {Record<string,string|null>} */ (KIND_GLYPHS)[kind];
  return glyph === undefined ? null : glyph;
}
