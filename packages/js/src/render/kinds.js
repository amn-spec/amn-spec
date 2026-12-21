// Kind tables used by the renderer, derived from the shared catalogue.
import { ELEMENT_KINDS, KEYWORD_TO_KIND } from '../catalogue.js';

export const FAMILY = Object.fromEntries(Object.entries(ELEMENT_KINDS).map(([k, v]) => [k, v.family]));

// Text keyword -> kind (for profile `extends` written as a keyword).
export const KEYWORD = KEYWORD_TO_KIND;

export const CONTAINER_KINDS = new Set(['environment', 'trust-boundary', 'group', 'context-window']);
export const ACTOR_KINDS = new Set(['agent', 'orchestrator', 'subagent', 'human', 'external-system']);
export const REASONING_KINDS = new Set(['agent', 'orchestrator', 'subagent', 'evaluator', 'model-call']);
export const CONTEXT_KINDS = new Set(['system-prompt', 'few-shot', 'memory', 'knowledge-source', 'artifact']);
export const CAPABILITY_KINDS = new Set(['tool', 'mcp-server', 'skill', 'code-execution', 'retrieval', 'model-call']);
export const EVENT_KINDS = new Set(['start', 'intermediate', 'end', 'error']);
export const CONTROL_KINDS = new Set(['decision', 'parallel', 'guardrail', 'approval', 'evaluator']);
export const MODEL_KINDS = new Set(['model', 'model-router']);
export const FLOW_CONNECTORS = new Set(['sequence', 'delegate', 'handoff', 'message']);

/** Resolve an element's drawing kind: core kinds as-is, profile kinds via `extends`. */
export function coreKind(el) {
  const k = el && el.kind;
  if (FAMILY[k]) return k;
  if (el && typeof el.extends === 'string') {
    if (FAMILY[el.extends]) return el.extends;
    if (KEYWORD[el.extends]) return KEYWORD[el.extends];
  }
  return 'agent';
}

export function familyOf(el) {
  return FAMILY[coreKind(el)];
}

export const VIEW_TYPES = ['flow', 'structure', 'deployment', 'run', 'context'];
