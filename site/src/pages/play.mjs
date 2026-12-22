// The playground: AMN text on the left, a live diagram on the right, lint below.
export function pages(ctx) {
  const { examples, lessons, esc } = ctx;
  const data = [...lessons, ...examples].map((e) => ({ slug: e.slug, title: e.title, group: e.groupLabel, text: e.text }));
  const groups = [...new Set(data.map((d) => d.group))];
  const options = groups.map((g) => `<optgroup label="${esc(g)}">${data.filter((d) => d.group === g).map((d) => `<option value="${esc(d.slug)}">${esc(d.title)}</option>`).join('')}</optgroup>`).join('');
  const body = `
<div class="pg">
  <section class="pg-left" aria-label="Editor">
    <div class="pg-bar">
      <label class="skip" for="pg-example">Load an example</label>
      <select id="pg-example"><option value="">Load an example…</option>${options}</select>
      <span class="spacer"></span>
      <button class="btn small" id="pg-share" title="Copy a link that opens this diagram">Share link</button>
      <div class="menu">
        <button class="btn small" id="pg-export" aria-haspopup="true" aria-expanded="false">Export ▾</button>
        <div class="menu-list" id="pg-export-menu" role="menu">
          <button role="menuitem" data-act="svg">Download SVG</button>
          <button role="menuitem" data-act="svg-dark">Download SVG (dark)</button>
          <button role="menuitem" data-act="drawio">Download for draw.io or Lucid</button>
          <button role="menuitem" data-act="amn">Download AMN text</button>
          <button role="menuitem" data-act="json">Download JSON model</button>
          <button role="menuitem" data-act="mermaid">Copy as Mermaid</button>
          <button role="menuitem" data-act="embed">Copy embed HTML</button>
          <button role="menuitem" data-act="format">Format the text</button>
        </div>
      </div>
    </div>
    <div class="editor" id="pg-editor">
      <div class="gutter" id="pg-gutter" aria-hidden="true">1</div>
      <textarea id="pg-text" spellcheck="false" autocapitalize="off" autocomplete="off" aria-label="AMN text"></textarea>
    </div>
    <section class="problems" aria-live="polite">
      <h2>Problems <span id="pg-count"></span></h2>
      <div id="pg-problems"></div>
    </section>
  </section>
  <section class="pg-right" id="pg-right" aria-label="Diagram">
    <amn-viewer id="pg-viewer"></amn-viewer>
    <div class="stale">Showing the last valid diagram</div>
  </section>
</div>
<div class="toast" id="toast" role="status"></div>
<script type="application/json" id="pg-examples">${JSON.stringify(data).replace(/</g, '\\u003c')}</script>`;
  return [{ file: 'play.html', urlPath: '/play', title: 'Playground', bodyClass: 'play', description: 'Write AMN (Agent Modelling Notation) text and see the diagram and lint results live. Share a link or export SVG, draw.io, JSON or Mermaid.', body, scripts: ['/amn.js', '/assets/play.js'] }];
}
