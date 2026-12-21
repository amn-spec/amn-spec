import { test } from 'node:test';
import assert from 'node:assert/strict';
import { catalogue, glyphFor } from '../src/index.js';

test('every kind has a family and a keyword that maps back', () => {
  const families = new Set(['actor', 'capability', 'context', 'control', 'event', 'environment', 'model']);
  for (const [kind, info] of Object.entries(catalogue.ELEMENT_KINDS)) {
    assert.ok(families.has(info.family), kind);
    assert.equal(catalogue.KEYWORD_TO_KIND[info.keyword], kind);
  }
  assert.equal(catalogue.CORE_KINDS.length, 18);
  assert.equal(catalogue.AMN_VERSION, '0.2');
});

test('effective kinds and families', () => {
  assert.equal(catalogue.effectiveKind({ kind: 'mcp-server' }), 'mcp-server');
  assert.equal(catalogue.coreKind('mcp'), 'mcp-server');
  assert.equal(catalogue.familyOf('mcp'), 'capability');
  assert.equal(catalogue.familyOf({ kind: 'gate' }), 'control');
  assert.equal(catalogue.effectiveKind({ kind: 'wizard' }), undefined);
  assert.equal(catalogue.effectiveKind({ kind: 'orchestrator' }), undefined);
});

test('models, gate deciders and the deterministic mark', () => {
  assert.deepEqual(catalogue.modelsOf({ kind: 'agent', model: 'm1' }), ['m1']);
  assert.deepEqual(catalogue.modelsOf({ kind: 'agent', model: ['m1', 'm2'] }), ['m1', 'm2']);
  assert.deepEqual(catalogue.modelsOf({ kind: 'agent' }), []);
  assert.equal(catalogue.gateBy({ kind: 'gate' }), 'human');
  assert.equal(catalogue.gateBy({ kind: 'gate', by: 'code' }), 'code');
  assert.equal(catalogue.isDeterministic({ kind: 'gate', by: 'code' }), true);
  assert.equal(catalogue.isDeterministic({ kind: 'tool', deterministic: true }), true);
  assert.equal(catalogue.isDeterministic({ kind: 'agent' }), false);
});

test('glyphFor', () => {
  const cases = [
    [{ kind: 'agent' }, 'spark'], [{ kind: 'human' }, 'person'], [{ kind: 'external-system' }, 'gear'],
    [{ kind: 'tool' }, 'wrench'], [{ kind: 'mcp-server' }, 'plug'], [{ kind: 'skill' }, 'book'],
    [{ kind: 'model-call' }, 'chip'], [{ kind: 'prompt' }, 'slash'], [{ kind: 'store' }, null],
    [{ kind: 'artifact' }, 'lines'], [{ kind: 'decision' }, null], [{ kind: 'hook' }, 'hook'],
    [{ kind: 'gate' }, 'person'], [{ kind: 'gate', by: 'code' }, 'shield'], [{ kind: 'gate', by: 'model' }, 'spark'],
    [{ kind: 'model' }, null], [{ kind: 'gateway' }, 'passage'],
    [{ kind: 'environment', env: 'developer-machine' }, 'laptop'], [{ kind: 'environment', env: 'sandbox' }, 'sandbox'],
    [{ kind: 'environment', env: 'vendor-hosted' }, 'cloud'], [{ kind: 'environment', env: 'self-hosted' }, 'server'],
    [{ kind: 'environment', env: 'client-device' }, 'window'], [{ kind: 'environment', env: 'client' }, 'window'],
    [{ kind: 'environment', trust: 'third-party' }, 'lock'],
    [{ kind: 'start', trigger: 'human' }, 'person'], [{ kind: 'start', trigger: 'a2a' }, 'a2a'],
    [{ kind: 'start', trigger: 'mcp' }, 'plug'], [{ kind: 'start', trigger: 'parent' }, 'spawn'],
    [{ kind: 'start', trigger: 'schedule' }, 'clock'], [{ kind: 'start', trigger: 'event' }, 'envelope'],
    [{ kind: 'start', trigger: 'webhook' }, 'envelope'], [{ kind: 'start', trigger: 'api' }, 'braces'],
    [{ kind: 'end', outcome: 'returned' }, 'back'], [{ kind: 'end', outcome: 'artifact' }, 'page'],
    [{ kind: 'end', outcome: 'handoff' }, 'dbl'], [{ kind: 'end', outcome: 'escalated' }, 'person'],
    [{ kind: 'end', outcome: 'failed' }, 'cross'], [{ kind: 'end', outcome: 'silent' }, null],
    [{ kind: 'store', type: 'memory' }, 'bookmark'], [{ kind: 'store', type: 'knowledge' }, 'magnifier'],
    [{ kind: 'store', type: 'database' }, null], [{ kind: 'tool', type: 'code' }, 'terminal'],
    [{ kind: 'tool', type: 'computer' }, 'pointer'], [{ kind: 'tool', type: 'other' }, 'wrench'],
    [{ kind: 'wizard' }, null], [{ kind: 'subagent' }, null],
  ];
  for (const [element, glyph] of cases) assert.equal(glyphFor(element), glyph, JSON.stringify(element));
});
