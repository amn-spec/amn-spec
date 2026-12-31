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

import { AMN_NAME, SITE_URL, effectiveKind, familyOf, CONTAINER_KINDS, modelsOf, gatewayPlaces, isDeterministic, gateBy, capText, briefOf, internetText } from './catalogue.js';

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
export function toMermaid(model, options = {}) {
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
