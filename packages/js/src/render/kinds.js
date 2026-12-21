// Kind tables used by the renderer, derived from the shared catalogue.
import { ELEMENT_KINDS } from '../catalogue.js';

export const FAMILY = Object.fromEntries(Object.entries(ELEMENT_KINDS).map(([k, v]) => [k, v.family]));


export const CONTAINER_KINDS = new Set(['environment']);
export const ACTOR_KINDS = new Set(['agent', 'human', 'external-system']);
export const REASONING_KINDS = new Set(['agent', 'model-call']);
export const CONTEXT_KINDS = new Set(['prompt', 'skill', 'store', 'artifact']);
export const CAPABILITY_KINDS = new Set(['tool', 'mcp-server', 'model-call']);
export const EVENT_KINDS = new Set(['start', 'end']);
export const CONTROL_KINDS = new Set(['decision', 'gate', 'hook']);
export const MODEL_KINDS = new Set(['gateway', 'model']);
// Render-time line kinds that carry flow ('handoff' is a delegate that does not return).
export const FLOW_CONNECTORS = new Set(['sequence', 'delegate', 'handoff']);

/** Resolve an element's drawing kind; unknown kinds are drawn as agents. */
export function coreKind(el) {
  const k = el && el.kind;
  if (FAMILY[k]) return k;
  return 'agent';
}

export function familyOf(el) {
  return FAMILY[coreKind(el)];
}
