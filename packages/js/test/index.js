// Entry point for `node --test test/`.
//
// Node 18 and 20 treat a directory argument as "run every test file in it".
// Node 22 and later treat it as a module path and load this file instead, so
// here we import every *.test.js file ourselves. When this file is run as one
// test file among others (Node 18/20), it does nothing, so no test runs twice.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
const entry = process.argv[1] ? path.resolve(process.argv[1]) : '';

if (entry === here) {
  for (const f of fs.readdirSync(here).filter((n) => n.endsWith('.test.js')).sort()) {
    await import(pathToFileURL(path.join(here, f)).href);
  }
}
