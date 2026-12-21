import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogue, glyphFor } from '../src/index.js';

test('every kind has a family and a keyword that maps back', () => {
  const families = new Set(['actor', 'capability', 'context', 'control', 'boundary', 'event', 'environment', 'model']);
  for (const [kind, info] of Object.entries(catalogue.ELEMENT_KINDS)) {
    assert.ok(families.has(info.family), kind);
    assert.equal(catalogue.KEYWORD_TO_KIND[info.keyword], kind);
  }
  assert.equal(catalogue.CORE_KINDS.length, 32);
});

test('effective kinds and families resolve profile kinds', () => {
  assert.equal(catalogue.effectiveKind({ kind: 'mcp:resource', extends: 'knowledge' }), 'knowledge-source');
  assert.equal(catalogue.familyOf({ kind: 'mcp:resource', extends: 'knowledge' }), 'context');
  assert.equal(catalogue.familyOf('mcp'), 'capability');
  assert.equal(catalogue.effectiveKind({ kind: 'wizard' }), undefined);
});

test('glyphFor', () => {
  const cases = [
    [{ kind: 'agent' }, 'spark'], [{ kind: 'subagent' }, 'spark'], [{ kind: 'orchestrator' }, 'hub'],
    [{ kind: 'human' }, 'person'], [{ kind: 'external-system' }, 'gear'], [{ kind: 'tool' }, 'wrench'],
    [{ kind: 'mcp-server' }, 'plug'], [{ kind: 'skill' }, 'book'], [{ kind: 'code-execution' }, 'terminal'],
    [{ kind: 'retrieval' }, 'magnifier'], [{ kind: 'model-call' }, 'chip'], [{ kind: 'system-prompt' }, 'slash'],
    [{ kind: 'few-shot' }, 'list'], [{ kind: 'memory' }, 'clock'], [{ kind: 'knowledge-source' }, 'book'],
    [{ kind: 'artifact' }, 'lines'], [{ kind: 'context-window' }, 'frame'], [{ kind: 'decision' }, null],
    [{ kind: 'parallel' }, 'plus'], [{ kind: 'guardrail' }, 'shield'], [{ kind: 'approval' }, 'person'],
    [{ kind: 'evaluator' }, 'check'], [{ kind: 'model' }, null], [{ kind: 'model-router' }, 'branch'],
    [{ kind: 'trust-boundary' }, 'lock'], [{ kind: 'group' }, null], [{ kind: 'error' }, 'bolt'],
    [{ kind: 'environment', env: 'developer-machine' }, 'laptop'], [{ kind: 'environment', env: 'sandbox' }, 'sandbox'],
    [{ kind: 'environment', env: 'vendor-hosted' }, 'cloud'], [{ kind: 'environment', env: 'self-hosted' }, 'server'],
    [{ kind: 'environment', env: 'client-device' }, 'window'], [{ kind: 'environment', env: 'client' }, 'window'],
    [{ kind: 'start', trigger: 'human' }, 'person'], [{ kind: 'start', trigger: 'a2a' }, 'a2a'],
    [{ kind: 'start', trigger: 'mcp' }, 'plug'], [{ kind: 'start', trigger: 'parent' }, 'spawn'],
    [{ kind: 'start', trigger: 'schedule' }, 'clock'], [{ kind: 'start', trigger: 'event' }, 'envelope'],
    [{ kind: 'start', trigger: 'webhook' }, 'envelope'], [{ kind: 'start', trigger: 'api' }, 'braces'],
    [{ kind: 'intermediate', trigger: 'timer' }, 'clock'],
    [{ kind: 'end', outcome: 'returned' }, 'back'], [{ kind: 'end', outcome: 'artifact' }, 'page'],
    [{ kind: 'end', outcome: 'handoff' }, 'dbl'], [{ kind: 'end', outcome: 'escalated' }, 'person'],
    [{ kind: 'end', outcome: 'failed' }, 'cross'], [{ kind: 'end', outcome: 'silent' }, null],
    [{ kind: 'mcp:resource', extends: 'knowledge' }, 'book'], [{ kind: 'wizard' }, null],
  ];
  for (const [element, glyph] of cases) assert.equal(glyphFor(element), glyph, JSON.stringify(element));
});
