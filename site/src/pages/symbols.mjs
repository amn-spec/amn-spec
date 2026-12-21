// The symbol reference, built from the spec's own tables so it never drifts.
export function pages(ctx) {
  const { core, conns, views, il, symOpts, renderSymbolBlocks, esc, ICONS, REPO_URL, BRANCH, specFile } = ctx;
  if (!core) throw new Error('symbols page: the spec has no "Core concepts and symbols" section');

  // h3 subsections of the core section
  const subs = [];
  let intro = [];
  let cur = null;
  for (const b of core.blocks) {
    if (b.type === 'h' && b.level === 3) { cur = { title: b.text, id: b.id, blocks: [] }; subs.push(cur); continue; }
    (cur ? cur.blocks : intro).push(b);
  }
  const short = (t) => t.replace(/\s*\(.*\)\s*$/, '');

  // connectors: split its h3s off so rules get their own heading
  const connParts = [];
  if (conns) {
    let c = { title: 'Connectors', id: 'connectors', blocks: [] };
    connParts.push(c);
    for (const b of conns.blocks) {
      if (b.type === 'h' && b.level === 3) { c = { title: b.text, id: b.id, blocks: [] }; connParts.push(c); continue; }
      c.blocks.push(b);
    }
  }
  const rules = connParts.find((p) => /well-formedness/i.test(p.title));
  const connMain = connParts.filter((p) => p !== rules);

  const pills = [
    ...subs.map((s) => [s.id, short(s.title)]),
    ['connectors', 'Connectors'], ...(rules ? [['rules', 'Lint rules']] : []), ...(views ? [['views', 'Views']] : []), ['icons', 'Download icons'],
  ];

  const body = `
<section class="wrap hero" style="padding-bottom:4px">
  <span class="eyebrow">Reference</span>
  <h1>Symbols</h1>
  <div class="prose" style="max-width:760px">${renderSymbolBlocks(intro, il, symOpts)}</div>
  <div class="toc-pills">${pills.map(([id, t]) => `<a href="#${esc(id)}">${esc(t)}</a>`).join('')}</div>
</section>
<div class="wrap">
${subs.map((s) => `<section class="family" id="${esc(s.id)}">
  <h2>${il(s.title)}</h2>
  ${renderSymbolBlocks(s.blocks, il, symOpts)}
</section>`).join('\n')}

<section class="family prose" id="connectors" style="max-width:none">
  <h2>Connectors</h2>
  <picture class="figure" style="display:block;max-width:980px">
    <source media="(prefers-color-scheme: dark)" srcset="/repo/docs/assets/connectors-dark.svg">
    <img src="/repo/docs/assets/connectors-light.svg" alt="The AMN connector line styles">
  </picture>
  ${connMain.map((p, i) => `${i ? `<h3 id="${esc(p.id)}">${il(p.title)}</h3>` : ''}${renderSymbolBlocks(p.blocks, il, symOpts)}`).join('\n')}
</section>

${rules ? `<section class="family prose" id="rules" style="max-width:none">
  <h2>Lint rules</h2>
  ${renderSymbolBlocks(rules.blocks, il, symOpts)}
  <p>The <a href="/reference#6-linter-rules-precisely">model reference</a> pins down exactly what each rule checks. The <a href="/play">playground</a> runs them as you type.</p>
</section>` : ''}

${views ? `<section class="family prose" id="views" style="max-width:none">
  <h2>Views</h2>
  ${renderSymbolBlocks(views.blocks.filter((b) => !(b.type === 'h')), il, symOpts)}
</section>` : ''}

<section class="family" id="icons">
  <h2>Download the icons</h2>
  <p>All ${ICONS.length} icons as standalone SVGs that use <code>currentColor</code>, so they take the colour of whatever surrounds them. Free to use under CC BY 4.0. Libraries for draw.io, Excalidraw and Lucid are <a href="${REPO_URL}/tree/${BRANCH}/libraries">in the repository</a>.</p>
  <div class="icon-grid">${ICONS.map((i) => `<a href="/icons/amn-${esc(i)}.svg" download title="amn-${esc(i)}.svg"><img src="/icons/amn-${esc(i)}.svg" alt="" loading="lazy">${esc(i)}</a>`).join('')}</div>
</section>
<p class="muted" style="margin-top:32px">Generated from <a href="/spec">${esc(specFile())}</a>.</p>
</div>`;
  return [{ file: 'symbols.html', urlPath: '/symbols', title: 'Symbols', description: 'Every AMN symbol: actors, capabilities, context, control, boundaries, events, environments, models and connectors, with downloadable SVG icons.', body }];
}
