// Shared helpers for the tests (not a test file itself).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const CONFORMANCE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../../conformance');

/** @param {string} dir subfolder of conformance/ @param {RegExp} re */
export function fixtures(dir, re) {
  return fs.readdirSync(path.join(CONFORMANCE, dir)).filter((f) => re.test(f)).sort();
}

/** @param {...string} parts */
export function read(...parts) {
  return fs.readFileSync(path.join(CONFORMANCE, ...parts), 'utf8');
}

/** @param {...string} parts */
export function exists(...parts) {
  return fs.existsSync(path.join(CONFORMANCE, ...parts));
}

/**
 * Findings as the conformance suite compares them: without `message`, with
 * identical entries removed (implementations may split one problem into
 * several messages).
 * @param {{ message?: string }[]} findings
 */
export function lintKeys(findings) {
  const seen = new Set();
  return findings
    .map(({ message, ...rest }) => rest)
    .filter((f) => {
      const k = JSON.stringify(f);
      if (seen.has(k)) return false;
      seen.add(k);
      return true;
    });
}
