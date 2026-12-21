// The example gallery and one page per example.
const FILTERS = [
  ['all', 'All'], ['start', 'Start here'], ['patterns', 'Patterns'], ['systems', 'Full systems'], ['multi-agent', 'Multi-agent'],
  ['human-in-the-loop', 'Human in the loop'], ['mcp', 'MCP'], ['deployment', 'Deployment'], ['run', 'Recorded runs'], ['self', 'Self-documented'],
];

export function pages(ctx) {
  const { examples, esc, diagram, REPO_URL, BRANCH } = ctx;
  const used = new Set(examples.flatMap((e) => e.tags));
  const cards = examples.map((ex) => `<article class="ex-card" data-tags="${esc(ex.tags.join(' '))}">
  <a class="thumb" href="/examples/${esc(ex.slug)}" aria-label="${esc(ex.title)}"><img src="/examples/${esc(ex.slug)}.svg" alt="" loading="lazy"></a>
  <div class="body">
    <span class="tag">${esc(ex.groupLabel)}${ex.view === 'run' ? ' · run' : ''}</span>
    <h3><a href="/examples/${esc(ex.slug)}">${esc(ex.title)}</a></h3>
    ${ex.blurb ? `<p style="margin:0;font-size:.93rem">${esc(ex.blurb)}</p>` : ''}
    <div class="meta">${esc(ex.stats)}</div>
    <div class="actions"><a class="btn small primary" href="/examples/${esc(ex.slug)}">Explore</a><a class="btn small" href="/play?example=${esc(ex.slug)}">Edit</a></div>
  </div>
</article>`);

  const index = {
    file: 'examples/index.html', urlPath: '/examples/', title: 'Examples',
    description: 'AMN (Agent Modelling Notation) example diagrams: single agents, delegation, approval gates, A2A, sandboxes, hooks and full systems.',
    body: `
<section class="wrap hero" style="padding-bottom:4px">
  <span class="eyebrow">Gallery</span>
  <h1>Examples</h1>
  <p class="lead">Agent patterns drawn in AMN, from the smallest to full systems. New to AMN? <a href="/learn">Start with Learn</a>. Open one to explore it interactively, or edit it in the playground and make it yours.</p>
</section>
<div class="wrap">
  <div class="filters" role="group" aria-label="Filter examples">${FILTERS.filter(([k]) => k === 'all' || used.has(k)).map(([k, l]) => `<button class="chip" data-filter="${k}" aria-pressed="${k === 'all'}">${l}</button>`).join('')}</div>
  <div class="grid cols-3">${cards.join('\n')}</div>
  <p class="muted" style="margin-top:28px">Every example here is a file in the <a href="${REPO_URL}">repository</a> and is parsed, linted and rendered when the site is built. Have a pattern worth adding? <a href="${REPO_URL}/blob/${BRANCH}/CONTRIBUTING.md">Send it in.</a></p>
</div>`,
  };

  const detail = examples.map((ex, i) => {
    const prev = examples[i - 1], next = examples[i + 1];
    const lintNote = ex.errors || ex.warnings
      ? `${ex.errors ? `${ex.errors} error${ex.errors > 1 ? 's' : ''}` : ''}${ex.errors && ex.warnings ? ', ' : ''}${ex.warnings ? `${ex.warnings} warning${ex.warnings > 1 ? 's' : ''}` : ''} from the linter`
      : 'Passes every lint rule';
    return {
      file: `examples/${ex.slug}.html`, urlPath: `/examples/${ex.slug}`, title: ex.title,
      description: `${ex.blurb || `${ex.title}.`} Drawn in AMN (Agent Modelling Notation).`,
      body: `
<section class="wrap ex-head">
  <div class="crumbs"><a href="/examples/">Examples</a> / ${esc(ex.groupLabel)}</div>
  <h1>${esc(ex.title)}</h1>
  ${ex.blurb ? `<p class="lead muted" style="max-width:760px;margin:0 0 14px">${esc(ex.blurb)}</p>` : ''}
  <div class="btn-row">
    <a class="btn primary" href="/play?example=${esc(ex.slug)}">Edit in playground</a>
    <a class="btn" href="/examples/${esc(ex.slug)}.svg" download>Download SVG</a>
    <a class="btn" href="/examples/${esc(ex.slug)}.amn" download>AMN text</a>
    <a class="btn" href="/examples/${esc(ex.slug)}.json" download>JSON model</a>
  </div>
</section>
<section class="wrap ex-view">
  ${diagram('ex-src', ex)}
  <p class="muted" style="font-size:.9rem">${esc(ex.stats)} · ${esc(lintNote)} · Source: <a href="${REPO_URL}/blob/${BRANCH}/${esc(ex.file)}">${esc(ex.file)}</a></p>
</section>
<section class="wrap">
  <h2>Source</h2>
  <pre class="code" data-lang="amn"><code id="ex-code">${esc(ex.text)}</code></pre>
  <button class="btn small" data-copy="#ex-code">Copy</button>
  <nav class="btn-row" style="margin-top:36px;justify-content:space-between" aria-label="More examples">
    ${prev ? `<a class="btn" href="/examples/${esc(prev.slug)}">← ${esc(prev.title)}</a>` : '<span></span>'}
    ${next ? `<a class="btn" href="/examples/${esc(next.slug)}">${esc(next.title)} →</a>` : '<span></span>'}
  </nav>
</section>`,
      scripts: ['/amn.js'],
    };
  });
  return [index, ...detail];
}
