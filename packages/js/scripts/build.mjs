#!/usr/bin/env node
// Zero-dependency bundler for this package's own ES modules. Starting from
// src/browser.js it follows relative imports and concatenates the modules into
// one classic-script IIFE, dist/amn.js. It understands only the module syntax
// this package uses: named imports, side-effect imports, namespace imports,
// `export function/const/let/class`, `export { a, b as c }`, and re-exports
// (`export { a } from`, `export * from`, `export * as ns from`).

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const PKG = path.resolve(here, '..');

function parseSpecs(list) {
  return list.split(',').map((s) => s.trim()).filter(Boolean).map((s) => {
    const m = s.match(/^([A-Za-z_$][\w$]*)(?:\s+as\s+([A-Za-z_$][\w$]*))?$/);
    if (!m) throw new Error(`cannot handle import/export specifier: ${s}`);
    return { name: m[1], as: m[2] || m[1] };
  });
}

/** Bundle starting at `entry` (absolute path). Returns the script text. */
export function bundle(entry) {
  const mods = new Map(); // abs path -> {id, deps, code}
  const order = [];
  const visit = (file, stack = []) => {
    if (mods.has(file)) return;
    if (stack.includes(file)) throw new Error(`import cycle: ${[...stack, file].join(' -> ')}`);
    const src = fs.readFileSync(file, 'utf8');
    const id = `__m${mods.size}`;
    const mod = { id, file, src, deps: [] };
    mods.set(file, mod);
    const re = /^\s*(?:import|export)\b[^;'"]*?(?:from\s+)?['"](\.{1,2}\/[^'"]+)['"]/gm;
    let m;
    while ((m = re.exec(src))) {
      const dep = path.resolve(path.dirname(file), m[1]);
      mod.deps.push(dep);
      visit(dep, [...stack, file]);
    }
    order.push(mod);
  };
  visit(entry);
  const idOf = (from, spec) => {
    const mod = mods.get(path.resolve(path.dirname(from), spec));
    if (!mod) throw new Error(`unresolved ${spec} in ${from}`);
    return mod.id;
  };

  const parts = [];
  for (const mod of order) {
    let code = mod.src;
    const exportsList = []; // strings "name: expr"
    const extras = []; // Object.assign sources for export *
    // imports
    code = code.replace(/^import\s+['"]([^'"]+)['"];?[ \t]*$/gm, (all, spec) => { idOf(mod.file, spec); return ''; });
    code = code.replace(/^import\s+([^'";]*?)\s+from\s+['"]([^'"]+)['"];?[ \t]*$/gm, (all, what, spec) => {
      const id = idOf(mod.file, spec);
      what = what.trim();
      const ns = what.match(/^\*\s+as\s+([A-Za-z_$][\w$]*)$/);
      if (ns) return `const ${ns[1]} = ${id};`;
      const br = what.match(/^\{([\s\S]*)\}$/);
      if (!br) throw new Error(`default imports are not supported (${mod.file}): ${all}`);
      return parseSpecs(br[1]).map((s) => `const ${s.as} = ${id}.${s.name};`).join(' ');
    });
    // re-exports
    code = code.replace(/^export\s+\*\s+as\s+([A-Za-z_$][\w$]*)\s+from\s+['"]([^'"]+)['"];?[ \t]*$/gm, (all, name, spec) => {
      exportsList.push(`${name}: ${idOf(mod.file, spec)}`);
      return '';
    });
    code = code.replace(/^export\s+\*\s+from\s+['"]([^'"]+)['"];?[ \t]*$/gm, (all, spec) => { extras.push(idOf(mod.file, spec)); return ''; });
    code = code.replace(/^export\s*\{([\s\S]*?)\}\s*from\s+['"]([^'"]+)['"];?[ \t]*$/gm, (all, list, spec) => {
      const id = idOf(mod.file, spec);
      for (const s of parseSpecs(list)) exportsList.push(`${s.as}: ${id}.${s.name}`);
      return '';
    });
    code = code.replace(/^export\s*\{([\s\S]*?)\};?[ \t]*$/gm, (all, list) => {
      for (const s of parseSpecs(list)) exportsList.push(`${s.as}: ${s.name}`);
      return '';
    });
    // only the first name of `export const A = 1, B = 2` would be exported, so refuse it
    const several = code.match(/^export\s+(?:const|let|var)\s+[\w$]+\s*=\s*(?:[^,;()[\]{}'"`\n]|\{[^{}\n]*\})*,\s*[\w$]+\s*=.*$/m);
    if (several) throw new Error(`export one name per statement (${mod.file}): ${several[0]}`);
    code = code.replace(/^export\s+(async\s+function\*?|function\*?|class|const|let|var)\s+([A-Za-z_$][\w$]*)/gm, (all, kw, name) => {
      exportsList.push(`${name}: ${name}`);
      return `${kw} ${name}`;
    });
    if (/^export\s+default\b/m.test(code)) throw new Error(`export default is not supported (${mod.file})`);
    if (/^\s*(import|export)\s/m.test(code)) {
      const line = code.split('\n').find((l) => /^\s*(import|export)\s/.test(l));
      throw new Error(`unhandled module syntax in ${mod.file}: ${line}`);
    }
    const rel = path.relative(PKG, mod.file).split(path.sep).join('/');
    const ret = extras.length
      ? `return Object.assign({}, ${extras.join(', ')}, { ${exportsList.join(', ')} });`
      : `return { ${exportsList.join(', ')} };`;
    parts.push(`// ---- ${rel}\nconst ${mod.id} = (function () {\n${code}\n${ret}\n})();`);
  }
  const pkg = JSON.parse(fs.readFileSync(path.join(PKG, 'package.json'), 'utf8'));
  return `/*! amn-notation ${pkg.version} | MIT | bundled from src/ by scripts/build.mjs */\n(function () {\n'use strict';\n${parts.join('\n\n')}\n})();\n`;
}

/** Build dist/amn.js. Returns its path. */
export function build() {
  const out = bundle(path.join(PKG, 'src', 'browser.js'));
  fs.mkdirSync(path.join(PKG, 'dist'), { recursive: true });
  const file = path.join(PKG, 'dist', 'amn.js');
  fs.writeFileSync(file, out);
  return file;
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const file = build();
  console.log(`wrote ${path.relative(process.cwd(), file)} (${fs.statSync(file).size} bytes)`);
}
