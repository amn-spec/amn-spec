import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { main, formatFinding } from '../src/cli.js';
import { parse } from '../src/index.js';
import { CONFORMANCE } from './helpers.js';

/** Run the CLI and capture output. @param {string[]} argv */
async function run(argv) {
  let out = '';
  let err = '';
  const code = await main(argv, { out: (s) => { out += s; }, err: (s) => { err += s; } });
  return { code, out, err };
}

const fixture = (...p) => path.join(CONFORMANCE, ...p);

test('parse writes JSON to stdout or -o', async () => {
  const r = await run(['parse', fixture('valid', '01-support-agent.amn')]);
  assert.equal(r.code, 0);
  assert.deepEqual(JSON.parse(r.out), JSON.parse(fs.readFileSync(fixture('valid', '01-support-agent.json'), 'utf8')));
  const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'amn-')), 'out.json');
  assert.equal((await run(['parse', fixture('valid', '02-single-agent-tools.amn'), '-o', tmp])).code, 0);
  assert.equal(JSON.parse(fs.readFileSync(tmp, 'utf8')).amn, '0.2');
});

test('print and fmt produce text that parses to the same model', async () => {
  const p = await run(['print', fixture('valid', '08-code-review.json')]);
  assert.equal(p.code, 0);
  assert.deepEqual(parse(p.out), JSON.parse(fs.readFileSync(fixture('valid', '08-code-review.json'), 'utf8')));
  const f = await run(['fmt', fixture('valid', '08-code-review.amn')]);
  assert.equal(f.out, p.out);
});

test('lint exits 1 on errors and 0 on warnings only', async () => {
  const warn = await run(['lint', fixture('lint', 'unguarded-write.amn')]);
  assert.equal(warn.code, 0);
  assert.match(warn.out, /^unguarded-write warning {2}connector 7 \(a ~> pay\): /);
  const err = await run(['lint', fixture('lint', 'invalid-container-cycle.json'), '--json']);
  assert.equal(err.code, 1);
  assert.deepEqual([...new Set(JSON.parse(err.out).map((x) => x.rule))], ['invalid', 'flow-complete', 'environment-stated']);
  assert.match((await run(['lint', fixture('valid', '02-single-agent-tools.amn')])).out, /no findings/);
});

test('syntax errors report file:line:column and exit 1', async () => {
  const r = await run(['parse', fixture('invalid', 'bad-arrow.amn')]);
  assert.equal(r.code, 1);
  assert.match(r.err, /bad-arrow\.amn:3:5: syntax error: unknown arrow '<->'/);
});

test('usage errors exit 2', async () => {
  assert.equal((await run([])).code, 2);
  assert.equal((await run(['nope'])).code, 2);
  assert.equal((await run(['parse'])).code, 2);
  assert.equal((await run(['parse', '/no/such/file.amn'])).code, 2);
  const h = await run(['help']);
  assert.equal(h.code, 0);
  assert.match(h.out, /amn lint/);
});

test('formatFinding names documents, elements and steps', () => {
  assert.equal(formatFinding({ rule: 'flow-complete', severity: 'warning', message: 'm' }, {}), 'flow-complete warning  document: m');
  assert.equal(formatFinding({ rule: 'tool-provider', severity: 'warning', message: 'm', element: 't' }, {}), 'tool-provider warning  element t: m');
  assert.equal(formatFinding({ rule: 'invalid', severity: 'error', message: 'm', step: 0 }, {}), 'invalid error    step 1: m');
});
