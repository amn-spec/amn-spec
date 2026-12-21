// @ts-check
/**
 * AMN → Mermaid flowchart export.
 *
 * Mermaid cannot draw every AMN outline, so this maps each family onto the
 * closest classic Mermaid flowchart shape (supported by GitHub, GitLab and
 * most docs sites) and keeps the meaning in classes, line styles and labels:
 *
 *   actor → rounded box (orchestrator: double-sided subroutine box)
 *   capability → hexagon            context → flag (documents) or cylinder (stores)
 *   decision / parallel / evaluator → rhombus
 *   guardrail / approval → trapezoid, hook → inverted trapezoid
 *   deterministic elements (hooks, deterministic=true) → ■ before the name
 *   tools → provider in the label (built-in, MCP, API, own code); MCP servers say local or remote
 *   start → circle, end → double circle, wait → circle
 *   model → parallelogram (the AMN "slab")
 *   environment / trust boundary / group / context window → subgraph
 *
 * Connector styles follow the AMN line styles as far as Mermaid allows:
 * delegate and handoff are thick, return / read / write / produces / message
 * are dotted, runs-on is a dotted line with no head. Their kind is written
 * into the label where the line style alone would be ambiguous.
 */

import { effectiveKind, familyOf, CONTAINER_KINDS } from './catalogue.js';

/** @typedef {{ view?: string, direction?: 'LR'|'TB', modelLayer?: boolean, legend?: boolean }} MermaidOptions */

const DOC_KINDS = new Set(['system-prompt', 'few-shot', 'artifact']);
const STORE_KINDS = new Set(['memory', 'knowledge-source']);
const OCTAGON_KINDS = new Set(['guardrail', 'approval']);
const DIAMOND_GLYPH = { parallel: '+', evaluator: '✓', decision: '' };

const PROVIDER_WORD = { builtin: 'built-in', mcp: 'MCP', api: 'API', custom: 'own code' };
const HOOK_EVENT_WORD = {
  'session-start': 'at session start', 'user-prompt': 'on each prompt', 'pre-tool': 'before tool call',
  'post-tool': 'after tool call', 'pre-response': 'before reply', stop: 'when it stops', 'subagent-stop': 'when a subagent stops',
  'pre-compact': 'before compaction', notification: 'on notification',
};
const HOOK_EFFECT_WORD = { block: 'blocks', modify: 'changes', inject: 'adds context', allow: 'allows', log: 'logs' };
/** @param {any} t */
function transportWord(t) {
  if (t == null || t === '') return '';
  const s = String(t).toLowerCase();
  return s === 'stdio' ? 'local stdio' : /http|sse|ws/.test(s) ? 'remote HTTP' : String(t);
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
  return: ['-.->', 'returns', null],
  invoke: ['-->', '', null],
  read: ['-.->', '', '2 3'],
  write: ['-.->', '', '2 3'],
  'read-write': ['<-.->', '', '2 3'],
  message: ['-.->', '✉', '6 4'],
  produces: ['-.->', 'produces', '2 3'],
  'runs-on': ['-.-', 'runs on', '10 5'],
  attach: ['--o', 'hook', '2 3'],
};

const CLASS_DEFS = [
  'classDef actor fill:#eef2ff,stroke:#111,stroke-width:2px,color:#111',
  'classDef subagent fill:#eef2ff,stroke:#111,stroke-width:2px,stroke-dasharray:5 3,color:#111',
  'classDef system fill:#e5e5e5,stroke:#111,stroke-width:2px,color:#111',
  'classDef capability fill:#fff4e5,stroke:#111,stroke-width:2px,color:#111',
  'classDef context fill:#f3eefe,stroke:#111,stroke-width:2px,color:#111',
  'classDef control fill:#fdecee,stroke:#111,stroke-width:2px,color:#111',
  'classDef start fill:#fff,stroke:#111,stroke-width:1.5px,color:#111',
  'classDef finish fill:#fff,stroke:#111,stroke-width:4px,color:#111',
  'classDef wait fill:#fff,stroke:#111,stroke-width:1.5px,color:#111',
  'classDef model fill:#e8f8ee,stroke:#111,stroke-width:2px,color:#111',
  'classDef inferred opacity:0.55,stroke-dasharray:3 3',
];

/** Make an id safe for Mermaid (letters, digits, underscore). */
function mid(id) {
  const safe = String(id).replace(/[^A-Za-z0-9_]/g, '_');
  // Mermaid reserves a few words as node ids.
  return /^(end|graph|subgraph|style|class|classDef|click|linkStyle|flowchart|direction)$/i.test(safe) ? `n_${safe}` : safe;
}

/** Escape a label for a quoted Mermaid string. */
function q(text) {
  return String(text).replace(/"/g, '#quot;').replace(/\n/g, '<br/>');
}

/**
 * @param {any} el
 * @param {Map<string, any[]>} toolsByServer
 */
function nodeText(el, toolsByServer) {
  const kind = effectiveKind(el);
  let label = el.label ?? el.id;
  if (kind === 'start' || kind === 'intermediate') {
    const t = TRIGGER_WORD[el.trigger] ?? el.trigger ?? '';
    label = el.label ? `${el.label}<br/>${t}` : t;
  } else if (kind === 'end') {
    const o = OUTCOME_WORD[el.outcome] ?? el.outcome ?? '';
    label = el.label ? `${el.label}<br/>${o}` : o;
  } else if (kind === 'mcp-server' && toolsByServer.has(el.id)) {
    const tools = toolsByServer.get(el.id) ?? [];
    const list = tools.map((t) => `${t.label ?? t.id}${t.side ? ` (${t.side})` : ''}`).join(', ');
    label = `${label}<br/>${['MCP', transportWord(el.transport)].filter(Boolean).join(' ')} · ${list}`;
  } else if (kind === 'mcp-server' && el.transport) {
    label = `${label}<br/>MCP ${transportWord(el.transport)}`;
  } else if (kind === 'tool' && (el.side || el.provider)) {
    label = `${label}<br/>${[PROVIDER_WORD[el.provider] ?? el.provider, el.side].filter(Boolean).join(' · ')}`;
  } else if (kind === 'hook') {
    const parts = [HOOK_EFFECT_WORD[el.effect] ?? el.effect, HOOK_EVENT_WORD[el.event] ?? el.event, el.matcher].filter(Boolean);
    if (parts.length) label = `${label}<br/>${parts.join(' · ')}`;
  } else if (kind in DIAMOND_GLYPH && DIAMOND_GLYPH[kind]) {
    label = `${DIAMOND_GLYPH[kind]} ${label}`;
  }
  if (kind === 'hook' || el.deterministic === true) label = `■ ${label}`;
  return q(label);
}

/** @param {any} el @param {string} text */
function shape(el, text) {
  const kind = effectiveKind(el);
  const id = mid(el.id);
  switch (familyOf(el)) {
    case 'actor':
      return kind === 'orchestrator' ? `${id}[["${text}"]]` : kind === 'external-system' ? `${id}["${text}"]` : `${id}("${text}")`;
    case 'capability':
      return `${id}{{"${text}"}}`;
    case 'context':
      return STORE_KINDS.has(kind) ? `${id}[("${text}")]` : `${id}>"${text}"]`;
    case 'control':
      if (kind === 'hook') return `${id}[\\"${text}"/]`;
      return OCTAGON_KINDS.has(kind) ? `${id}[/"${text}"\\]` : `${id}{"${text}"}`;
    case 'event':
      return kind === 'end' ? `${id}((("${text}")))` : `${id}(("${text}"))`;
    case 'model':
      return `${id}[/"${text}"/]`;
    default:
      return `${id}["${text}"]`;
  }
}

/** @param {any} el */
function classOf(el) {
  const kind = effectiveKind(el);
  const fam = familyOf(el);
  let cls = fam;
  if (kind === 'subagent') cls = 'subagent';
  else if (kind === 'external-system') cls = 'system';
  else if (kind === 'start') cls = 'start';
  else if (kind === 'end') cls = 'finish';
  else if (fam === 'event') cls = 'wait';
  return el.inferred ? [cls, 'inferred'] : [cls];
}

/** @param {any} el */
function containerTitle(el) {
  const kind = effectiveKind(el);
  const name = el.label ?? el.id;
  if (kind === 'environment') return `${name} · ${el.env ?? 'environment'}`;
  if (kind === 'trust-boundary') return `🔒 ${el.label ?? (el.level ?? 'trust boundary')}`;
  if (kind === 'context-window') return `${name} · context window`;
  return name;
}

const KEY_NAME = {
  agent: 'Agent', orchestrator: 'Orchestrator', subagent: 'Subagent', human: 'Human', 'external-system': 'External system',
  tool: 'Tool', 'mcp-server': 'MCP server', skill: 'Skill', 'code-execution': 'Code execution', retrieval: 'Retrieval',
  'model-call': 'Model call', 'system-prompt': 'System prompt', 'few-shot': 'Few-shot examples', memory: 'Memory',
  'knowledge-source': 'Knowledge source', artifact: 'Artifact', decision: 'Decision', parallel: 'Parallel', guardrail: 'Guardrail',
  approval: 'Human approval', hook: '■ Hook: script at a lifecycle point', evaluator: 'Evaluator', start: 'Start event', intermediate: 'Wait', end: 'End event',
  error: 'Error event', model: 'Model', 'model-router': 'Model router',
};
const KEY_CONNECTOR = {
  sequence: 'solid arrow: then', delegate: 'thick arrow: delegate, waits for result', handoff: 'thick arrow labelled handoff: control leaves',
  return: 'dotted, returns: result comes back', invoke: 'thin arrow: calls a capability', read: 'dotted: reads context',
  write: 'dotted: writes state', 'read-write': 'dotted both ways: reads and writes', message: 'dotted ✉: asynchronous message',
  produces: 'dotted, produces: creates an artifact', 'runs-on': 'dashed, no head: runs on a model',
  attach: 'dotted with circle, hook: hook attached to an agent',
};

/** A "Key" subgraph showing one sample of each element kind used, and what each line means. */
function keyLines(elements, usedConnectors, toolsByServer) {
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
    classes.push([sample.id, classOf({ ...sample, inferred: false })[0]]);
  }
  const containers = [...new Set(elements.filter((e) => CONTAINER_KINDS.has(effectiveKind(e))).map((e) => effectiveKind(e)))];
  const notes = [
    ...containers.map((k) => ({ environment: 'Box with thick border: where it runs', 'trust-boundary': 'Box with 🔒 and dash-dot border: trust boundary', group: 'Dashed box: group', 'context-window': 'Box: context window' })[k]),
    ...[...usedConnectors].map((k) => KEY_CONNECTOR[k]).filter(Boolean),
    ...(elements.some((e) => effectiveKind(e) === 'hook' || e.deterministic === true) ? ['■ before a name: deterministic, code not a model'] : []),
    ...(elements.some((e) => effectiveKind(e) === 'tool' && !e.server) || toolsByServer.size
      ? ['Tool labels say who provides it: built-in (agent harness), MCP (local stdio or remote HTTP), API, own code'] : []),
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
  const view = options.view ?? model.views?.[0]?.type ?? 'flow';
  const direction = options.direction ?? 'LR';
  const elements = Array.isArray(model.elements) ? model.elements : [];
  const connectors = Array.isArray(model.connectors) ? model.connectors : [];
  const byId = new Map(elements.map((e) => [e.id, e]));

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
  if (view === 'structure') {
    for (const el of elements) if (familyOf(el) === 'event') hidden.add(el.id);
  }
  const showModels = view !== 'context' && options.modelLayer !== false;
  if (!showModels) for (const el of elements) if (familyOf(el) === 'model') hidden.add(el.id);

  /** @type {Map<string, any[]>} children by container id ('' = top level) */
  const children = new Map();
  for (const el of elements) {
    if (alias.has(el.id) || hidden.has(el.id)) continue;
    const parent = el.in && byId.has(el.in) && CONTAINER_KINDS.has(effectiveKind(byId.get(el.in))) ? el.in : '';
    if (!children.has(parent)) children.set(parent, []);
    children.get(parent)?.push(el);
  }

  const lines = [`flowchart ${direction}`];
  if (model.meta?.title) lines.unshift(`---\ntitle: ${String(model.meta.title).replace(/\n/g, ' ')}\n---`);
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
        const k = effectiveKind(el);
        const border = k === 'environment' ? 'stroke-width:3px' : k === 'trust-boundary' ? 'stroke-dasharray:8 3 2 3' : 'stroke-dasharray:4 3';
        containerStyles.push(`  style ${mid(el.id)} fill:none,stroke:#111,${border}`);
      } else if (familyOf(el) === 'model' && parent === '') {
        models.push(el);
      } else {
        lines.push(`${indent}${shape(el, nodeText(el, toolsByServer))}`);
      }
    }
    if (models.length) {
      lines.push(`${indent}subgraph amn_model_layer["Model layer"]`);
      for (const el of models) lines.push(`${indent}  ${shape(el, nodeText(el, toolsByServer))}`);
      lines.push(`${indent}end`);
      containerStyles.push('  style amn_model_layer fill:#f4f4f4,stroke:#bbb,stroke-dasharray:2 3');
    }
  };
  emit('', '  ');

  const styles = [];
  let index = 0;
  /** @type {Set<string>} */
  const usedConnectors = new Set();
  for (const c of connectors) {
    const from = alias.get(c.from) ?? c.from;
    const to = alias.get(c.to) ?? c.to;
    if (!byId.has(from) || !byId.has(to) || hidden.has(from) || hidden.has(to)) continue;
    if (view === 'structure' && c.kind === 'sequence') continue;
    const [arrow, prefix, dash] = EDGE[c.kind] ?? ['-->', c.kind, null];
    const parts = [];
    if (prefix) parts.push(prefix);
    if (c.to !== to) parts.push(byId.get(c.to)?.label ?? c.to);
    if (c.label) parts.push(c.label);
    if (c.cardinality !== undefined) parts.push(`×${c.cardinality}${c.mode ? ` ${c.mode}` : ''}`);
    if (c.order !== undefined) parts.push(`#${c.order}`);
    const text = parts.length ? `|"${q(parts.join(' · '))}"|` : '';
    lines.push(`  ${mid(from)} ${arrow}${text} ${mid(to)}`);
    usedConnectors.add(c.kind);
    if (dash) styles.push(`  linkStyle ${index} stroke-dasharray:${dash}`);
    else if (c.kind === 'invoke') styles.push(`  linkStyle ${index} stroke-width:1px`);
    index++;
  }
  // Lines the model implies: hooks to what they attach to, API tools to their system.
  for (const el of elements) {
    const kind = effectiveKind(el);
    let from = null, to = null, k = null;
    if (kind === 'hook' && byId.has(el.attachedTo)) { from = alias.get(el.attachedTo) ?? el.attachedTo; to = el.id; k = 'attach'; }
    else if (kind === 'tool' && el.provider === 'api' && byId.has(el.system)) { from = el.id; to = el.system; k = 'invoke'; }
    if (!k || hidden.has(from) || hidden.has(to) || !visited.has(from) || !visited.has(to)) continue;
    if (connectors.some((c) => (c.from === from && c.to === to) || (c.from === to && c.to === from))) continue;
    const [arrow, prefix, dash] = EDGE[k];
    lines.push(`  ${mid(from)} ${arrow}${prefix ? `|"${prefix}"|` : ''} ${mid(to)}`);
    usedConnectors.add(k);
    if (dash) styles.push(`  linkStyle ${index} stroke-dasharray:${dash}`);
    else styles.push(`  linkStyle ${index} stroke-width:1px`);
    index++;
  }
  if (options.legend !== false) lines.push(...keyLines(elements.filter((e) => visited.has(e.id)), usedConnectors, toolsByServer));
  lines.push(...styles, ...containerStyles);
  if (options.legend !== false) lines.push('  style amn_key fill:none,stroke:#999,stroke-dasharray:2 3');

  lines.push(...CLASS_DEFS.map((d) => `  ${d}`));
  /** @type {Map<string, string[]>} */
  const classes = new Map();
  for (const el of elements) {
    if (!visited.has(el.id) || CONTAINER_KINDS.has(effectiveKind(el))) continue;
    for (const cls of classOf(el)) {
      if (!classes.has(cls)) classes.set(cls, []);
      classes.get(cls)?.push(mid(el.id));
    }
  }
  for (const [cls, ids] of classes) lines.push(`  class ${ids.join(',')} ${cls}`);
  return lines.join('\n') + '\n';
}
