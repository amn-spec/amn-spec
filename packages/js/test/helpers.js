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

/** Minimal XML well-formedness check: balanced tags, quoted attributes, known entities. */
export function checkXml(s) {
  let i = 0;
  const stack = [];
  let roots = 0;
  const entity = /^&(amp|lt|gt|quot|apos|#\d+|#x[0-9a-fA-F]+);/;
  while (i < s.length) {
    const lt = s.indexOf('<', i);
    const text = s.slice(i, lt < 0 ? s.length : lt);
    for (let k = text.indexOf('&'); k >= 0; k = text.indexOf('&', k + 1)) {
      if (!entity.test(text.slice(k))) throw new Error(`bad entity at ${i + k}`);
    }
    if (text.trim() && !stack.length) throw new Error('text outside the root element');
    if (lt < 0) break;
    if (s.startsWith('<!--', lt)) { const e = s.indexOf('-->', lt); if (e < 0) throw new Error('unclosed comment'); i = e + 3; continue; }
    if (s.startsWith('<?', lt)) { i = s.indexOf('?>', lt) + 2; continue; }
    const gt = s.indexOf('>', lt);
    if (gt < 0) throw new Error('unclosed tag');
    const tag = s.slice(lt + 1, gt);
    if (tag.startsWith('/')) {
      const name = tag.slice(1).trim();
      const open = stack.pop();
      if (open !== name) throw new Error(`</${name}> closes <${open}> at ${lt}`);
    } else {
      const self = tag.endsWith('/');
      const body = self ? tag.slice(0, -1) : tag;
      const m = body.match(/^([A-Za-z][\w:.-]*)([\s\S]*)$/);
      if (!m) throw new Error(`bad tag <${tag}> at ${lt}`);
      let rest = m[2].trim();
      const seen = new Set();
      while (rest) {
        const a = rest.match(/^([A-Za-z_:][\w:.-]*)="([^"<]*)"\s*/);
        if (!a) throw new Error(`bad attribute in <${m[1]}>: ${rest.slice(0, 40)}`);
        if (seen.has(a[1])) throw new Error(`duplicate attribute ${a[1]} in <${m[1]}>`);
        seen.add(a[1]);
        for (let k = a[2].indexOf('&'); k >= 0; k = a[2].indexOf('&', k + 1)) if (!entity.test(a[2].slice(k))) throw new Error('bad entity in attribute');
        rest = rest.slice(a[0].length);
      }
      if (!stack.length) roots++;
      if (!self) stack.push(m[1]);
    }
    i = gt + 1;
  }
  if (stack.length) throw new Error(`unclosed <${stack.join('> <')}>`);
  if (roots !== 1) throw new Error(`expected one root element, found ${roots}`);
  return true;
}
