#!/usr/bin/env node
// Render every conformance/valid fixture to examples/rendered/NN-name.svg
// (light), plus dark versions of 08 and 09.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from '../src/parse.js';
import { render } from '../src/render/index.js';

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here, '../../..');
const dir = path.join(root, 'conformance', 'valid');
const out = path.join(root, 'examples', 'rendered');
fs.mkdirSync(out, { recursive: true });

const DARK = new Set(['08', '09']);
for (const f of fs.readdirSync(dir).filter((x) => x.endsWith('.amn')).sort()) {
  const base = f.replace(/\.amn$/, '');
  const json = path.join(dir, base + '.json');
  const model = fs.existsSync(json) ? JSON.parse(fs.readFileSync(json, 'utf8')) : parse(fs.readFileSync(path.join(dir, f), 'utf8'));
  const id = 'amn-' + base.slice(0, 2);
  fs.writeFileSync(path.join(out, base + '.svg'), render(model, { idPrefix: id }) + '\n');
  console.log('wrote', path.join('examples', 'rendered', base + '.svg'));
  if (DARK.has(base.slice(0, 2))) {
    fs.writeFileSync(path.join(out, base + '-dark.svg'), render(model, { theme: 'dark', idPrefix: id + 'd' }) + '\n');
    console.log('wrote', path.join('examples', 'rendered', base + '-dark.svg'));
  }
}
