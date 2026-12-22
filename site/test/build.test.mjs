// Build the site into a temporary folder and check it: every page exists,
// every internal link and asset resolves, and every example renders.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { build, iconFor, stats, ORIGIN } from '../build.mjs';
import { markdown, slugify } from '../lib/markdown.mjs';
import { markNew, orderSections } from '../src/pages/learn.mjs';
import * as catalogue from '../../packages/js/src/catalogue.js';

const out = fs.mkdtempSync(path.join(os.tmpdir(), 'amn-site-'));
const result = await build(out);

function walk(dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((d) => (d.isDirectory() ? walk(path.join(dir, d.name)) : [path.join(dir, d.name)]));
}
const files = walk(out);
const html = files.filter((f) => f.endsWith('.html'));

/** Resolve a site URL the way Vercel does with cleanUrls. */
function resolves(url) {
  const p = path.join(out, decodeURIComponent(url.split(/[?#]/)[0]));
  return [p, p + '.html', path.join(p, 'index.html')].some((f) => fs.existsSync(f) && fs.statSync(f).isFile());
}

test('builds the main pages', () => {
  for (const f of ['index.html', 'learn.html', 'learn/more.html', 'learn/cheatsheet.html', 'play.html', 'symbols.html', 'spec.html', 'reference.html', '404.html', 'examples/index.html', 'amn.js', 'favicon.svg']) {
    assert.ok(fs.existsSync(path.join(out, f)), `${f} is missing`);
  }
});

test('the viewer bundle defines window.AMN', () => {
  const js = fs.readFileSync(path.join(out, 'amn.js'), 'utf8');
  assert.match(js, /window\.AMN = AMN/);
});

test('every internal link and asset resolves', () => {
  const broken = [];
  for (const f of html) {
    const src = fs.readFileSync(f, 'utf8').replace(/<script type="(text\/amn|application\/json)"[\s\S]*?<\/script>/g, '');
    for (const m of src.matchAll(/\s(?:href|src|srcset)="(\/[^"]*)"/g)) {
      const url = m[1];
      if (url.startsWith('//')) continue;
      // Vercel Analytics scripts are provided at runtime by Vercel
      if (url.startsWith('/_vercel/')) continue;
      if (!resolves(url)) broken.push(`${path.relative(out, f)} -> ${url}`);
    }
  }
  assert.deepEqual(broken, []);
});

test('in-page anchors on the symbols page exist', () => {
  const page = fs.readFileSync(path.join(out, 'symbols.html'), 'utf8');
  const ids = new Set([...page.matchAll(/\sid="([^"]+)"/g)].map((m) => m[1]));
  const missing = [...page.matchAll(/href="#([^"]+)"/g)].map((m) => m[1]).filter((id) => !ids.has(id));
  assert.deepEqual(missing, []);
  for (const rule of catalogue.RULES) assert.ok(ids.has(rule), `lint rule anchor ${rule} (the playground links to it)`);
});

test('every example has a page, a rendered SVG and no lint errors', () => {
  assert.ok(result.examples.length >= 10);
  for (const ex of result.examples) {
    for (const ext of ['html', 'svg', 'amn', 'json']) assert.ok(fs.existsSync(path.join(out, 'examples', `${ex.slug}.${ext}`)), `${ex.slug}.${ext}`);
    assert.equal(ex.errors, 0, `${ex.file} has lint errors`);
    assert.match(fs.readFileSync(path.join(out, 'examples', `${ex.slug}.svg`), 'utf8'), /^<svg/);
  }
});

test('the playground embeds every example', () => {
  const page = fs.readFileSync(path.join(out, 'play.html'), 'utf8');
  const data = JSON.parse(page.match(/<script type="application\/json" id="pg-examples">([\s\S]*?)<\/script>/)[1]);
  assert.equal(data.length, result.examples.length + result.lessons.length);
});

test('every playground link opens a diagram the playground has', () => {
  const page = fs.readFileSync(path.join(out, 'play.html'), 'utf8');
  const have = new Set(JSON.parse(page.match(/id="pg-examples">([\s\S]*?)<\/script>/)[1]).map((d) => d.slug));
  for (const f of html) {
    for (const m of fs.readFileSync(f, 'utf8').matchAll(/href="\/play\?example=([^"]+)"/g)) assert.ok(have.has(m[1]), `${path.relative(out, f)} -> ${m[1]}`);
  }
});

test('the lessons have no lint findings, and Learn runs basic, realistic, complex', () => {
  for (const l of result.lessons) assert.deepEqual(l.findings, [], l.file);
  const page = fs.readFileSync(path.join(out, 'learn.html'), 'utf8');
  const at = ['id="basic"', 'id="realistic"', 'id="complex"', 'id="next"'].map((s) => page.indexOf(s));
  assert.ok(at.every((n, i) => n > (i ? at[i - 1] : 0)), String(at));
});

test('every page has its own canonical link, title and description, and is in the sitemap', () => {
  const locs = [...fs.readFileSync(path.join(out, 'sitemap.xml'), 'utf8').matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  assert.equal(locs.length, html.length - 1, 'all but the 404 page');
  const seen = { title: new Set(), description: new Set() };
  const canonicals = [];
  for (const f of html) {
    const page = fs.readFileSync(f, 'utf8');
    const canonical = page.match(/<link rel="canonical" href="([^"]+)">/);
    if (path.basename(f) === '404.html') { assert.ok(!canonical && page.includes('content="noindex"')); continue; }
    canonicals.push(canonical[1]);
    assert.ok(resolves(canonical[1].slice(ORIGIN.length)), canonical[1]);
    for (const [k, re] of [['title', /<title>([^<]+)/], ['description', /<meta name="description" content="([^"]+)"/]]) {
      const v = page.match(re)[1];
      assert.ok(!seen[k].has(v), `duplicate ${k}: ${v}`);
      seen[k].add(v);
    }
  }
  assert.deepEqual(canonicals.sort(), locs.sort());
});

test('robots.txt, llms.txt and the Markdown copies point at things that exist', () => {
  const text = (f) => fs.readFileSync(path.join(out, f), 'utf8');
  assert.ok(text('robots.txt').includes(`Sitemap: ${ORIGIN}/sitemap.xml`));
  assert.ok(fs.existsSync(path.join(out, 'assets/og.png')));
  const repo = 'https://github.com/amn-spec/amn-spec/';
  for (const f of ['llms.txt', 'spec.md', 'reference.md', 'cheatsheet.md']) {
    const prose = text(f).replace(/^```[\s\S]*?^```/gm, '');
    for (const [, href] of prose.matchAll(/\]\(([^)\s]+)\)/g)) {
      if (href.startsWith(ORIGIN)) assert.ok(resolves(href.slice(ORIGIN.length)), `${f} -> ${href}`);
      else if (href.startsWith(repo + 'blob/main/') || href.startsWith(repo + 'tree/main/')) assert.ok(fs.existsSync(new URL('../../' + href.slice((repo + 'blob/main/').length).split('#')[0], import.meta.url)), `${f} -> ${href}`);
      else assert.match(href, /^(https:|#)/, `${f} -> ${href}`);
    }
  }
});

test('markNew highlights only added lines', () => {
  const h = markNew('amn "B"\n  a\n    b\n  }\n', 'amn "A"\n  a\n', (s) => s);
  assert.equal(h, 'amn "B"\n  a\n<span class="new">    b</span>\n  }');
});

test('the cheatsheet puts text syntax before JSON and keeps every section', () => {
  const md = fs.readFileSync(new URL('../../skills/document-my-process/references/cheatsheet.md', import.meta.url), 'utf8');
  const heads = (s) => [...s.matchAll(/^## (.*)$/gm)].map((m) => m[1]);
  const ordered = heads(orderSections(md));
  assert.equal(ordered[0], 'Text syntax in one example');
  assert.deepEqual([...ordered].sort(), heads(md).sort());
});

test('iconFor matches spec names to icons', () => {
  assert.equal(iconFor('MCP server'), 'mcp-server');
  assert.equal(iconFor('Store'), 'store');
  assert.equal(iconFor('Model call'), 'model-call');
  assert.equal(iconFor('Agent-to-agent (A2A)', ['human', 'a2a', 'mcp']), 'a2a');
  assert.equal(iconFor('Result returned', ['result', 'artifact']), 'result');
});

test('stats summarises a model', () => {
  assert.equal(stats({ elements: [{ kind: 'agent' }, { kind: 'tool' }, { kind: 'tool' }] }), '1 agent · 2 tools');
});

test('markdown renders tables, code and links, and escapes HTML', () => {
  const h = markdown('# Title\n\n| a | b |\n| --- | --- |\n| `x|y` | [l](/p) |\n\n```amn\n<b>\n```\n\n<script>alert(1)</script>');
  assert.match(h, /<h1 id="title">/);
  assert.match(h, /<td><code>x\|y<\/code><\/td>/);
  assert.match(h, /<a href="\/p">l<\/a>/);
  assert.match(h, /&lt;b&gt;/);
  assert.doesNotMatch(h, /<script>/);
  assert.equal(slugify('6. Linter rules, precisely'), '6-linter-rules-precisely');
});

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');

test('pages fit the Content-Security-Policy: no inline code, only allowed hosts', () => {
  const config = JSON.parse(fs.readFileSync(path.join(ROOT, 'vercel.json'), 'utf8'));
  const headers = config.headers.find((h) => h.source === '/(.*)').headers;
  const csp = (headers.find((h) => h.key === 'Content-Security-Policy') || {}).value || '';
  // Vercel Analytics requires 'unsafe-inline' for the initialization script
  assert.match(csp, /(^|; )script-src 'self' 'unsafe-inline'(;|$)/);
  assert.match(csp, /(^|; )default-src 'none'(;|$)/);
  for (const f of html) {
    const src = fs.readFileSync(f, 'utf8');
    const rel = path.relative(out, f);
    for (const [, attrs] of src.matchAll(/<script\b([^>]*)>/g)) {
      // Allow Vercel Analytics inline initialization and runtime scripts
      const isAnalytics = /window\.va/.test(src) || /\ssrc="\/_vercel\//.test(attrs);
      assert.ok(/\ssrc="\/[^/]/.test(attrs) || /type="(text\/amn|application\/(ld\+)?json)"/.test(attrs) || isAnalytics, `${rel}: inline or remote script`);
    }
    assert.doesNotMatch(src.replace(/<script[\s\S]*?<\/script>/g, ''), /<[^>]+\son[a-z]+\s*=/i, `${rel}: inline event handler`);
    for (const [, host] of src.matchAll(/<(?:img|link rel="stylesheet")[^>]+(?:src|href)="(https?:\/\/[^/"]+)/g)) assert.ok(csp.includes(host), `${rel}: ${host}`);
  }
});

test('the preview server listens on this machine only and survives a bad address', async () => {
  const child = spawn(process.execPath, [path.join(ROOT, 'site/serve.mjs'), '0'], { stdio: ['ignore', 'pipe', 'pipe'] });
  try {
    const line = await new Promise((ok, fail) => { child.stdout.once('data', (d) => ok(String(d))); child.once('exit', () => fail(new Error('server stopped'))); });
    const base = line.match(/http:\/\/127\.0\.0\.1:\d+/);
    assert.ok(base, line);
    assert.equal((await fetch(base[0] + '/%')).status, 400);
    assert.equal((await fetch(base[0] + '/%00')).status, 400);
    assert.notEqual((await fetch(base[0] + '/..%2f..%2fpackage.json')).status, 200);
  } finally { child.kill(); }
});
