#!/usr/bin/env node
// Build the AMN explorer site: a static site for Vercel (or any static host).
//
//   node site/build.mjs [outDir]     default outDir: site/dist
//
// Zero dependencies. Everything comes from the repository at build time, so
// the site never drifts from the notation: the viewer bundle is built from
// packages/js/src, the gallery from examples/ and conformance/valid/, the
// symbol reference from the spec's tables and the icons from icons/.

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { bundle } from '../packages/js/scripts/build.mjs';
import { parse } from '../packages/js/src/parse.js';
import { lint } from '../packages/js/src/lint.js';
import { render } from '../packages/js/src/render/index.js';
import * as catalogue from '../packages/js/src/catalogue.js';
import { llmsTxt, robotsTxt, sitemapXml, absoluteMarkdown, websiteJsonLd } from './lib/discovery.mjs';
import { markdown, parseBlocks, renderBlocks, inline, escapeHtml as esc, slugify } from './lib/markdown.mjs';

const here = path.dirname(fileURLToPath(import.meta.url));
export const ROOT = path.resolve(here, '..');
const SRC = path.join(here, 'src');
const REPO_URL = 'https://github.com/amn-spec/amn-spec';
const BRANCH = 'main';
/** The address the site is served from. amn-spec.org redirects here, so canonical links and the sitemap use it. */
export const ORIGIN = 'https://www.amn-spec.org';

const read = (p) => fs.readFileSync(path.join(ROOT, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(ROOT, p));

// ------------------------------------------------------------------ examples

/** Where the gallery takes its examples from, in display order. */
const EXAMPLE_SOURCES = [
  { dir: 'examples/simple', group: 'start', groupLabel: 'Start here' },
  { dir: 'conformance/valid', group: 'patterns', groupLabel: 'Patterns' },
  { file: 'skills/document-my-process/references/examples/amn-build-session.amn', group: 'self', groupLabel: 'Self-documented' },
];

/** Fixtures big enough to be whole systems, in display order; the rest are patterns. */
const SYSTEMS = ['claude-code', 'sdk-pipeline', 'code-review', 'insurance-claims', 'agentforce-support'];

const BLURBS = JSON.parse(fs.readFileSync(path.join(SRC, 'examples.json'), 'utf8'));

function exampleSlug(file) {
  return path.basename(file, '.amn').replace(/^\d+-/, '').replace(/^amn-/, '');
}

const PLURAL = { 'mcp-server': 'MCP servers', 'external-system': 'external systems', 'code-execution': 'code sandboxes', 'model-call': 'model calls', 'few-shot': 'few-shot sets', 'knowledge-source': 'knowledge sources', 'system-prompt': 'prompts', 'context-window': 'context windows', 'trust-boundary': 'trust boundaries', 'model-router': 'model routers', memory: 'memories', approval: 'approvals', environment: 'environments' };
const STAT_KINDS = ['orchestrator', 'agent', 'subagent', 'human', 'tool', 'mcp-server', 'skill', 'approval', 'guardrail', 'evaluator', 'environment', 'model'];

/** A short line such as "2 agents · 3 tools · 1 approval". */
export function stats(model) {
  const count = {};
  for (const e of model.elements || []) count[e.kind] = (count[e.kind] || 0) + 1;
  return STAT_KINDS.filter((k) => count[k]).slice(0, 5).map((k) => {
    const n = count[k];
    const word = n === 1 ? k.replace(/-/g, ' ').replace('mcp server', 'MCP server') : (PLURAL[k] || k.replace(/-/g, ' ') + 's');
    return `${n} ${word}`;
  }).join(' · ');
}

/** Tags used by the gallery filters. */
function tagsFor(model, group) {
  const kinds = new Set((model.elements || []).map((e) => e.kind));
  const tags = [group];
  if ((model.connectors || []).some((c) => c.kind === 'delegate')) tags.push('multi-agent');
  if (kinds.has('human') || (model.elements || []).some((e) => e.kind === 'gate' && (!e.by || e.by === 'human'))) tags.push('human-in-the-loop');
  if (kinds.has('environment')) tags.push('deployment');
  if (kinds.has('mcp-server')) tags.push('mcp');
  if (model.run && model.run.steps && model.run.steps.length) tags.push('run');
  return tags;
}

export function loadExamples() {
  const out = [];
  const seen = new Set();
  for (const src of EXAMPLE_SOURCES) {
    const files = src.file ? (exists(src.file) ? [src.file] : [])
      : (exists(src.dir) ? fs.readdirSync(path.join(ROOT, src.dir)).filter((f) => f.endsWith('.amn')).sort().map((f) => `${src.dir}/${f}`) : []);
    for (const file of files) {
      const text = read(file);
      const jsonFile = file.replace(/\.amn$/, '.json');
      // conformance fixtures carry the expected JSON
      const model = exists(jsonFile) ? JSON.parse(read(jsonFile)) : parse(text);
      let slug = exampleSlug(file);
      while (seen.has(slug)) slug += '-2';
      seen.add(slug);
      const findings = lint(model);
      out.push({
        slug, file, text, model, group: src.group, groupLabel: src.groupLabel,
        title: (model.meta && model.meta.title) || slug,
        view: model.mode === 'run' ? 'run' : 'diagram',
        blurb: BLURBS[slug] || (model.meta && model.meta.description) || '',
        stats: stats(model), tags: tagsFor(model, src.group),
        errors: findings.filter((f) => f.severity === 'error').length,
        warnings: findings.filter((f) => f.severity === 'warning').length,
      });
    }
  }
  // whole systems come after the patterns, so the gallery runs from small to large
  for (const ex of out) if (SYSTEMS.includes(ex.slug)) { ex.group = 'systems'; ex.groupLabel = 'Full systems'; ex.tags[0] = 'systems'; }
  const rank = (e) => ['start', 'patterns', 'systems', 'self'].indexOf(e.group);
  return out.sort((a, b) => rank(a) - rank(b) || SYSTEMS.indexOf(a.slug) - SYSTEMS.indexOf(b.slug));
}

/** The Learn page's own small diagrams, in teaching order. Not in the gallery. */
export function loadLessons() {
  const dir = path.join(SRC, 'lessons');
  return fs.readdirSync(dir).filter((f) => f.endsWith('.amn')).sort().map((f) => {
    const text = fs.readFileSync(path.join(dir, f), 'utf8');
    const model = parse(text);
    return { slug: 'learn-' + exampleSlug(f), file: `site/src/lessons/${f}`, text, model, title: model.meta.title, groupLabel: 'Learn, step by step', findings: lint(model) };
  });
}

// ------------------------------------------------------------------ links in Markdown

const CHEATSHEET = 'skills/document-my-process/references/cheatsheet.md';
const PAGE_FOR = { 'docs/model.md': '/reference' };

/** Build a link rewriter for a Markdown file at repo path `from`. */
function linker(from, copyAsset) {
  return (href, isImage) => {
    if (/^(https?:|mailto:|#)/.test(href)) return href;
    const [p, hash] = href.split('#');
    const target = path.posix.normalize(path.posix.join(path.posix.dirname(from), p));
    if (isImage) { copyAsset(target); return '/repo/' + target; }
    if (/^spec\/amn-spec-v[\d.]+\.md$/.test(target)) return '/spec' + (hash ? '#' + hash : '');
    if (PAGE_FOR[target]) return PAGE_FOR[target] + (hash ? '#' + hash : '');
    const isDir = exists(target) && fs.statSync(path.join(ROOT, target)).isDirectory();
    return `${REPO_URL}/${isDir ? 'tree' : 'blob'}/${BRANCH}/${target}${hash ? '#' + hash : ''}`;
  };
}

/** The newest spec file. */
export function specFile() {
  const files = fs.readdirSync(path.join(ROOT, 'spec')).filter((f) => /^amn-spec-v[\d.]+\.md$/.test(f));
  files.sort((a, b) => a.localeCompare(b, 'en', { numeric: true }));
  return 'spec/' + files[files.length - 1];
}

// ------------------------------------------------------------------ symbols from the spec

const ICONS = exists('icons') ? fs.readdirSync(path.join(ROOT, 'icons')).filter((f) => f.endsWith('.svg')).map((f) => f.replace(/^amn-|\.svg$/g, '')) : [];

/** Match a spec row name to an icon name. `pool` limits the candidates. */
export function iconFor(name, pool = ICONS) {
  const s = slugify(name.replace(/\(.*?\)/g, '')).replace(/-+/g, '-').replace(/^-|-$/g, '');
  const words = slugify(name).replace(/-+/g, ' ');
  const cands = [...pool].sort((a, b) => b.length - a.length);
  return cands.find((c) => c === s) || cands.find((c) => s.startsWith(c + '-')) ||
    cands.find((c) => new RegExp(`(^|[^a-z0-9])${c.replace(/-/g, '[- ]')}([^a-z0-9]|$)`).test(words)) || null;
}

function stripPrefix(prefix) { return ICONS.filter((i) => i.startsWith(prefix)).map((i) => i.slice(prefix.length)); }

const CONNECTOR_TEXT = { ...catalogue.KIND_TO_ARROW, read: '..> / reads', write: '..> / writes' };

/** Turn one spec table into symbol cards, or return null to keep it a table. */
function symbolCards(table, il) {
  const head = table.head.map((h) => h.toLowerCase());
  const type = head[0];
  if (!['element', 'trigger', 'outcome', 'environment'].includes(type)) return null;
  const col = (name) => head.findIndex((h) => h.startsWith(name));
  const iShape = col('shape') >= 0 ? col('shape') : col('marker') >= 0 ? col('marker') : col('glyph');
  const iMeaning = col('meaning');
  const iAttrs = col('key attributes');
  const iExample = col('example');
  let pool, iconPrefix, kw;
  if (type === 'trigger') { pool = stripPrefix('start-'); iconPrefix = 'start-'; }
  else if (type === 'outcome') { pool = stripPrefix('end-'); iconPrefix = 'end-'; }
  else if (type === 'environment') { pool = stripPrefix('env-'); iconPrefix = 'env-'; }
  else { pool = ICONS.filter((i) => !/^(start|end|env)-/.test(i)); iconPrefix = ''; }
  const cards = table.rows.map((r) => {
    const name = r[0];
    const icon = iconFor(name, pool);
    if (type === 'element') {
      const info = icon && catalogue.ELEMENT_KINDS[icon];
      kw = info ? info.keyword : icon === 'loop' ? 'loop until=… max=… budget=…' : icon === 'untrusted' ? 'untrusted=true' : null;
    } else if (type === 'trigger') {
      const t = icon && (catalogue.TRIGGER_ALIASES[icon] || icon);
      kw = t && catalogue.START_TRIGGERS.includes(t) ? `start ${t}` : null;
    } else if (type === 'outcome') {
      const o = icon && (catalogue.OUTCOME_ALIASES[icon] || icon);
      kw = o && catalogue.END_OUTCOMES.includes(o) ? `end ${o}` : null;
    } else {
      kw = icon && catalogue.ENV_KINDS.includes(icon) ? `env ${icon}` : null;
    }
    const id = (type === 'element' ? '' : type + '-') + (icon || slugify(name));
    return `<article class="sym" id="${esc(id)}">
  <div class="icon">${icon ? `<img src="/icons/amn-${iconPrefix}${icon}.svg" alt="" width="52" height="52">` : ''}</div>
  <h3>${il(name)}</h3>
  ${kw ? `<div class="kw"><code>${esc(kw)}</code></div>` : '<div></div>'}
  <p class="what">${iMeaning >= 0 ? il(r[iMeaning]) : ''}</p>
  ${iShape >= 0 && r[iShape] ? `<p class="shape"><strong>Drawn as</strong> ${il(r[iShape])}</p>` : ''}
  ${iExample >= 0 && r[iExample] ? `<p class="attrs"><strong>Example</strong> ${il(r[iExample])}</p>` : ''}
  ${iAttrs >= 0 && r[iAttrs] ? `<p class="attrs"><strong>Attributes</strong> ${il(r[iAttrs])}</p>` : ''}
</article>`;
  });
  return `<div class="sym-grid">${cards.join('\n')}</div>`;
}

/** Render a list of spec blocks, turning symbol tables into cards. */
function renderSymbolBlocks(blocks, il, opts) {
  return blocks.map((b) => {
    if (b.type === 'table') {
      const cards = symbolCards(b, il);
      if (cards) return cards;
      const head = b.head.map((h) => h.toLowerCase());
      if (head[0] === 'connector') {
        const hd = [...b.head.slice(0, 1), 'Write it as', ...b.head.slice(1)];
        const rows = b.rows.map((r) => {
          const k = slugify(r[0]).replace(/-+/g, '-');
          const text = CONNECTOR_TEXT[k] || (k === 'read-write' ? '..> / reads / writes' : '');
          return `<tr id="conn-${esc(k)}"><td>${il(r[0])}</td><td>${text ? `<code>${esc(text)}</code>` : ''}</td>${r.slice(1).map((c) => `<td>${il(c)}</td>`).join('')}</tr>`;
        });
        return `<div class="table-wrap"><table><thead><tr>${hd.map((h) => `<th>${il(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
      }
      if (head[0] === 'id') {
        const rows = b.rows.map((r) => `<tr id="${esc(r[0].toLowerCase())}">${r.map((c) => `<td>${il(c)}</td>`).join('')}</tr>`);
        return `<div class="table-wrap"><table><thead><tr>${b.head.map((h) => `<th>${il(h)}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`;
      }
    }
    return renderBlocks([b], opts);
  }).join('\n');
}

/** Slice the spec's blocks into its h2 sections. */
function sections(blocks) {
  const out = [];
  let cur = null;
  for (const b of blocks) {
    if (b.type === 'h' && b.level === 2) { cur = { title: b.text, id: b.id, blocks: [] }; out.push(cur); continue; }
    if (cur) cur.blocks.push(b);
  }
  return out;
}

// ------------------------------------------------------------------ page shell

const NAV = [
  ['/learn', 'Learn'],
  ['/play', 'Playground'],
  ['/examples/', 'Examples'],
  ['/symbols', 'Symbols'],
  ['/spec', 'Spec'],
];

const MARK = `<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="1" y="1" width="30" height="30" rx="8" fill="#111214"/><path d="M16 6.5l8.2 4.75v9.5L16 25.5l-8.2-4.75v-9.5z" fill="none" stroke="#b8f5d0" stroke-width="2.4" stroke-linejoin="round"/><circle cx="16" cy="16" r="3" fill="#b8f5d0"/></svg>`;

export function shell({ urlPath, title, description, body, bodyClass = '', scripts = [], head = '', noindex = false }) {
  const fullTitle = title ? `${title} · ${catalogue.AMN_NAME}` : `${catalogue.AMN_NAME}: draw AI agent systems`;
  const current = (href) => (urlPath === href || (href !== '/' && urlPath.startsWith(href.replace(/\/$/, '') + '/')) || urlPath === href.replace(/\/$/, '') ? ' aria-current="page"' : '');
  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description || 'AMN (Agent Modelling Notation) is an open visual notation for agentic AI systems: agents, tools, MCP servers, context, models and where humans step in.')}">
<meta property="og:title" content="${esc(fullTitle)}">
<meta property="og:description" content="${esc(description || 'AMN (Agent Modelling Notation) is an open visual notation for agentic AI systems.')}">
<meta property="og:type" content="website">
<meta property="og:site_name" content="${esc(catalogue.AMN_NAME)}">
<meta property="og:image" content="${ORIGIN}/assets/og.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta property="og:image:alt" content="${esc(catalogue.AMN_NAME)}, with a small diagram of an agent and its tools">
<meta name="twitter:card" content="summary_large_image">
${noindex ? '<meta name="robots" content="noindex">' : `<link rel="canonical" href="${ORIGIN}${urlPath}">\n<meta property="og:url" content="${ORIGIN}${urlPath}">`}
<meta name="theme-color" content="#111214">
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;700&display=swap">
<link rel="stylesheet" href="/assets/site.css">
${head}
<script>
  window.va = window.va || function () { (window.vaq = window.vaq || []).push(arguments); };
</script>
<script defer src="/_vercel/insights/script.js"></script>
</head>
<body class="${bodyClass}">
<a class="skip" href="#main">Skip to content</a>
<header class="site-head">
  <div class="wrap">
    <a class="brand" href="/">${MARK}<span>AMN</span><small>Agent Modelling Notation</small></a>
    <button class="nav-toggle" aria-expanded="false" aria-controls="site-nav">Menu</button>
    <nav class="nav" id="site-nav" aria-label="Main">
      ${NAV.map(([href, label]) => `<a href="${href}"${current(href)}>${label}</a>`).join('\n      ')}
      <a href="${REPO_URL}" rel="noopener">GitHub</a>
    </nav>
  </div>
</header>
<main id="main">
${body}
</main>
<footer class="site-foot">
  <div class="wrap">
    <div>AMN v${catalogue.AMN_VERSION} draft. Spec and icons <a href="${REPO_URL}/blob/${BRANCH}/LICENSE-CC-BY-4.0.md">CC BY 4.0</a>, code <a href="${REPO_URL}/blob/${BRANCH}/LICENSE">MIT</a>.</div>
    <nav aria-label="Footer">
      <a href="${REPO_URL}">GitHub</a>
      <a href="${REPO_URL}/blob/${BRANCH}/CONTRIBUTING.md">Contribute an RFC</a>
      <a href="/reference">Model reference</a>
      <a href="/amn.js">amn.js</a>
    </nav>
  </div>
</footer>
<script src="/assets/site.js" defer></script>
${scripts.map((s) => `<script src="${s}"></script>`).join('\n')}
</body>
</html>
`;
}

/** Inline AMN source a viewer reads with src="#id". */
export function amnScript(id, text) {
  return `<script type="text/amn" id="${esc(id)}">${text.replace(/<\/script/gi, '<\\/script')}</script>`;
}

export function viewer(id, opts = {}) {
  const attrs = [`src="#${esc(id)}"`];
  if (opts.view) attrs.push(`view="${esc(opts.view)}"`);
  return `<amn-viewer ${attrs.join(' ')}></amn-viewer>`;
}

/**
 * A diagram that also works on a phone: the interactive viewer on wide
 * screens, and a readable picture you scroll sideways on narrow ones.
 */
export function diagram(id, ex) {
  const width = Math.round(Number(ex.svg.match(/width="([\d.]+)"/)[1]) * 0.8);
  return `${amnScript(id, ex.text)}<div class="fig-wide">${viewer(id)}</div>
<div class="fig-phone" tabindex="0" role="region" aria-label="Diagram, scrolls sideways: ${esc(ex.title)}"><img src="${esc(ex.svgUrl)}" alt="AMN diagram: ${esc(ex.title)}" loading="lazy" style="width:${width}px"></div>
<p class="fig-hint muted">Swipe the diagram sideways to see all of it.</p>`;
}

// ------------------------------------------------------------------ build

export async function build(outDir = path.join(here, 'dist')) {
  const OUT = path.resolve(outDir);
  fs.rmSync(OUT, { recursive: true, force: true });
  fs.mkdirSync(OUT, { recursive: true });
  const write = (rel, content) => {
    const file = path.join(OUT, rel);
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(file, content);
  };
  const copied = new Set();
  const copyAsset = (repoPath) => {
    if (copied.has(repoPath) || !exists(repoPath)) return;
    copied.add(repoPath);
    write('repo/' + repoPath, fs.readFileSync(path.join(ROOT, repoPath)));
  };

  // 1. the viewer bundle, built fresh from packages/js/src
  write('amn.js', bundle(path.join(ROOT, 'packages/js/src/browser.js')));

  // 2. static assets and icons
  for (const f of fs.readdirSync(path.join(SRC, 'assets'))) write('assets/' + f, fs.readFileSync(path.join(SRC, 'assets', f)));
  write('favicon.svg', MARK.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" '));
  for (const i of ICONS) write(`icons/amn-${i}.svg`, read(`icons/amn-${i}.svg`));
  if (exists('docs/assets')) for (const f of fs.readdirSync(path.join(ROOT, 'docs/assets'))) copyAsset('docs/assets/' + f);

  // 3. examples
  const examples = loadExamples();
  const lessons = loadLessons();
  for (const l of lessons) {
    l.svg = render(l.model, { idPrefix: 'amn-' + l.slug });
    l.svgUrl = `/lessons/${l.slug}.svg`;
    write(l.svgUrl.slice(1), l.svg + '\n');
  }
  const ctx = { examples, lessons, diagram, REPO_URL, BRANCH, catalogue, esc, inline, markdown, amnScript, viewer, render, read, exists, specFile, ICONS };
  for (const ex of examples) {
    write(`examples/${ex.slug}.amn`, ex.text);
    write(`examples/${ex.slug}.json`, JSON.stringify(ex.model, null, 2) + '\n');
    ex.svg = render(ex.model, { idPrefix: 'amn-' + ex.slug });
    ex.svgUrl = `/examples/${ex.slug}.svg`;
    write(`examples/${ex.slug}.svg`, ex.svg + '\n');
  }
  write('examples/index.json', JSON.stringify(examples.map((e) => ({ slug: e.slug, title: e.title, group: e.groupLabel, view: e.view, file: e.file })), null, 2) + '\n');

  // 4. pages
  const pages = [];
  const listed = []; // pages search engines should know about
  const addPage = (rel, urlPath, page) => {
    write(rel, shell({ urlPath, ...page }));
    pages.push(urlPath);
    if (!page.noindex) listed.push({ urlPath, title: page.title, description: page.description });
  };

  // Markdown documents
  const spec = specFile();
  const specBlocks = parseBlocks(read(spec));
  const docPage = (file, blocks, title, description, mdUrl) => {
    const opts = { link: linker(file, copyAsset) };
    const h1 = blocks.find((b) => b.type === 'h' && b.level === 1);
    const toc = blocks.filter((b) => b.type === 'h' && (b.level === 2 || b.level === 3));
    const body = `<div class="wrap doc-layout">
<nav class="doc-toc" aria-label="On this page"><div class="label">On this page</div>
${toc.map((h) => `<a class="l${h.level}" href="#${h.id}">${inline(h.text)}</a>`).join('\n')}
<p style="margin-top:18px"><a href="${REPO_URL}/blob/${BRANCH}/${file}">View source on GitHub</a></p>
</nav>
<article class="prose">
${renderBlocks(blocks.filter((b) => b !== h1), opts).replace(/^/, `<h1>${inline(h1 ? h1.text : title)}</h1>\n`)}
</article>
</div>`;
    return { title, description, body, head: `<link rel="alternate" type="text/markdown" href="${mdUrl}">` };
  };
  addPage('spec.html', '/spec', docPage(spec, specBlocks, 'Specification', 'The AMN (Agent Modelling Notation) language specification: the six facts, symbols, connectors, the linter, grammar, conformance and the document-my-process skill.', '/spec.md'));
  if (exists('docs/model.md')) addPage('reference.html', '/reference', docPage('docs/model.md', parseBlocks(read('docs/model.md')), 'Model reference', 'The normative AMN (Agent Modelling Notation) JSON model, its text syntax mapping and the exact linter rules.', '/reference.md'));

  // Symbols, built from the spec's own tables
  const secs = sections(specBlocks);
  const il = (s) => inline(s, { link: linker(spec, copyAsset) });
  const symOpts = { link: linker(spec, copyAsset) };
  const symbols = secs.find((s) => /^symbols$/i.test(s.title));
  const conns = secs.find((s) => /^connectors$/i.test(s.title));
  const linter = secs.find((s) => /^the linter$/i.test(s.title));
  const ctxSym = { ...ctx, symbols, conns, linter, il, symOpts, renderSymbolBlocks, sections };

  const pagesDir = path.join(SRC, 'pages');
  for (const name of fs.readdirSync(pagesDir).filter((f) => f.endsWith('.mjs')).sort()) {
    const mod = await import(pathToFileURL(path.join(pagesDir, name)).href);
    for (const p of mod.pages(ctxSym)) addPage(p.file, p.urlPath, p.urlPath === '/' ? { ...p, head: websiteJsonLd(ORIGIN, catalogue.AMN_NAME, REPO_URL) } : p);
  }

  // 5. what search engines and AI tools read: plain Markdown copies, robots.txt, sitemap.xml, llms.txt
  const md = (file) => absoluteMarkdown(read(file), linker(file, copyAsset), ORIGIN);
  write('spec.md', md(spec));
  write('reference.md', md('docs/model.md'));
  write('cheatsheet.md', md(CHEATSHEET));
  write('robots.txt', robotsTxt(ORIGIN));
  write('sitemap.xml', sitemapXml(ORIGIN, listed));
  write('llms.txt', llmsTxt({ origin: ORIGIN, repo: REPO_URL, branch: BRANCH, name: catalogue.AMN_NAME, version: catalogue.AMN_VERSION, examples }));
  return { OUT, pages, listed, examples, lessons };
}

async function main() {
  const b = await build(process.argv[2] || path.join(here, 'dist'));
  console.log(`built ${b.pages.length} pages and ${b.examples.length} examples into ${path.relative(process.cwd(), b.OUT) || '.'}`);
}

export { main };

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main().catch((err) => { console.error(err); process.exit(1); });
}
