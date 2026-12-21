// Build the site into a temporary folder and check it: every page exists,
// every internal link and asset resolves, and every example renders.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { build, iconFor, stats } from '../build.mjs';
import { markdown, slugify } from '../lib/markdown.mjs';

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
  for (const f of ['index.html', 'learn.html', 'play.html', 'symbols.html', 'spec.html', 'reference.html', '404.html', 'examples/index.html', 'amn.js', 'favicon.svg']) {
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
  for (let i = 1; i <= 12; i++) assert.ok(ids.has(`w${i}`), `lint rule anchor w${i} (the playground links to it)`);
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
  assert.equal(data.length, result.examples.length);
});

test('iconFor matches spec names to icons', () => {
  assert.equal(iconFor('MCP server'), 'mcp-server');
  assert.equal(iconFor('Few-shot examples'), 'few-shot');
  assert.equal(iconFor('Group / swimlane'), 'group');
  assert.equal(iconFor('Model router'), 'model-router');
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
