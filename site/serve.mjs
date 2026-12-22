#!/usr/bin/env node
// Preview the built site locally the way Vercel serves it (clean URLs, 404 page).
//   node site/serve.mjs [port]      then open http://localhost:4321
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), 'dist');
const port = Number(process.argv[2] ?? 4321);
const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.svg': 'image/svg+xml', '.json': 'application/json', '.amn': 'text/plain; charset=utf-8', '.png': 'image/png', '.md': 'text/plain; charset=utf-8' };

function resolve(urlPath) {
  const clean = path.normalize(urlPath).replace(/^(\.\.[/\\])+/, '');
  const base = path.join(root, clean);
  if (base !== root && !base.startsWith(root + path.sep)) return null;
  for (const f of [base, base + '.html', path.join(base, 'index.html')]) {
    if (fs.existsSync(f) && fs.statSync(f).isFile()) return f;
  }
  return null;
}

http.createServer((req, res) => {
  let pathname;
  try {
    pathname = decodeURIComponent(new URL(req.url, 'http://localhost').pathname);
    if (pathname.includes('\0')) throw new URIError('null byte');
  } catch { res.writeHead(400).end('Bad request'); return; }
  const file = resolve(pathname);
  const status = file ? 200 : 404;
  const f = file || path.join(root, '404.html');
  if (!fs.existsSync(f)) { res.writeHead(404).end('Not found. Run node site/build.mjs first.'); return; }
  res.writeHead(status, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' });
  fs.createReadStream(f).pipe(res);
}).listen(port, '127.0.0.1', function () { console.log(`AMN site on http://127.0.0.1:${this.address().port}`); });
