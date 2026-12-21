import { test, describe } from 'node:test';
import assert from 'node:assert/strict';
import { parse, print, lint, hasErrors, AmnSyntaxError } from '../src/index.js';
import { fixtures, read, exists, lintKeys } from './helpers.js';

describe('conformance/valid', () => {
  for (const f of fixtures('valid', /\.amn$/)) {
    const base = f.replace(/\.amn$/, '');
    test(`${f} parses to ${base}.json`, () => {
      const model = parse(read('valid', f));
      assert.ok(exists('valid', `${base}.json`), `missing expected output ${base}.json`);
      assert.deepEqual(model, JSON.parse(read('valid', `${base}.json`)));
    });
    test(`${f} round-trips through print`, () => {
      const model = parse(read('valid', f));
      const text = print(model);
      assert.deepEqual(parse(text), model, text);
      assert.equal(print(parse(text)), text, 'printing is idempotent');
    });
    test(`${f} lints as ${base}.lint.json`, () => {
      const findings = lint(parse(read('valid', f)));
      assert.deepEqual(lintKeys(findings), JSON.parse(read('valid', `${base}.lint.json`)));
      assert.equal(hasErrors(findings), false, 'valid fixtures have no errors');
    });
  }

  test('01 matches the hand-written JSON', () => {
    assert.deepEqual(parse(read('valid', '01-support-agent.amn')), JSON.parse(read('valid', '01-support-agent.json')));
  });

  test('every expected JSON passes lint without errors and prints back to an equal model', () => {
    for (const f of fixtures('valid', /^\d+-[^.]+\.json$/)) {
      const model = JSON.parse(read('valid', f));
      assert.equal(hasErrors(lint(model)), false, f);
      assert.deepEqual(parse(print(model)), model, f);
    }
  });
});

describe('conformance/lint', () => {
  for (const f of fixtures('lint', /\.(amn|json)$/).filter((n) => !n.endsWith('.lint.json'))) {
    test(`${f} gives the expected findings`, () => {
      const src = read('lint', f);
      const model = f.endsWith('.json') ? JSON.parse(src) : parse(src);
      const expected = JSON.parse(read('lint', f.replace(/\.(amn|json)$/, '.lint.json')));
      assert.deepEqual(lintKeys(lint(model)), expected);
      // The fixture is named for the rules it must trigger.
      const rules = new Set(expected.map((x) => x.rule));
      const named = f.replace(/\.(amn|json)$/, '').replace(/-no-events$/, '');
      const prefix = named.startsWith('invalid') ? 'invalid' : named.replace(/-rules$/, '');
      assert.ok([...rules].some((r) => r.startsWith(prefix)), `${f} should trigger a ${prefix} rule`);
    });
  }
});

describe('conformance/invalid', () => {
  for (const f of fixtures('invalid', /\.amn$/)) {
    test(`${f} is rejected as expected`, () => {
      const expected = JSON.parse(read('invalid', f.replace(/\.amn$/, '.expected.json')));
      const src = read('invalid', f);
      if (expected.error === 'parse') {
        assert.throws(() => parse(src), (e) => e instanceof AmnSyntaxError && e.line > 0 && e.column > 0);
        return;
      }
      const findings = lint(parse(src));
      assert.ok(hasErrors(findings));
      const rules = [...new Set(findings.filter((x) => x.severity === 'error').map((x) => x.rule))];
      assert.deepEqual(rules, expected.rules);
    });
  }
});
