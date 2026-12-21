// The landing page.
export function pages(ctx) {
  const { examples, esc, amnScript, viewer, REPO_URL, BRANCH, catalogue } = ctx;
  const hero = examples.find((e) => e.slug === 'code-review') || examples[examples.length - 1];
  const first = examples.find((e) => e.slug === 'agent-with-tools') || examples[0];
  const nKinds = Object.keys(catalogue.ELEMENT_KINDS).length;
  const nConn = catalogue.CONNECTOR_KINDS.length;
  const body = `
<section class="hero wrap">
  <span class="eyebrow">Open standard · v${esc(catalogue.AMN_VERSION)} draft</span>
  <h1>Draw agent systems <em>everyone can read</em>.</h1>
  <p class="lead">AMN, the Agent Modelling Notation, is an open visual language for agentic AI: boxes and arrows, plus six facts you must state (how a run starts and ends, which model each step uses, where it runs, what each tool does and who provides it, and where something must say yes), with a key on every diagram and a linter that checks the facts.</p>
  <div class="btn-row">
    <a class="btn primary" href="/play">Open the playground</a>
    <a class="btn" href="/learn">Learn AMN in 5 minutes</a>
    <a class="btn" href="/examples/">Browse examples</a>
  </div>
</section>

<section class="wrap demo" aria-label="Interactive example">
  ${amnScript('hero-src', hero.text)}
  ${viewer('hero-src')}
  <p class="muted" style="font-size:.9rem;margin-top:10px">Live and interactive: click any element to see what it connects to, zoom and pan. This is <a href="/examples/${esc(hero.slug)}">${esc(hero.title)}</a>, written as ${hero.text.split('\n').length} lines of AMN text.</p>
</section>

<section class="wrap section">
  <h2>Why a notation for agents?</h2>
  <div class="grid cols-3">
    <div class="card"><div class="feature-num">01</div><h3>Shapes you can read before the labels</h3><p>${nKinds} kinds of element in seven families. Actors are rounded boxes, capabilities are hexagons, context is a document or a cylinder, control borrows BPMN's diamonds. Sketchable on a whiteboard.</p></div>
    <div class="card"><div class="feature-num">02</div><h3>The things agent reviews ask about</h3><p>MCP servers, skills, stores, gates, hooks, sandboxes, third-party systems and models each have a symbol, so a security or design review can see them. Nothing that plain boxes and arrows already say.</p></div>
    <div class="card"><div class="feature-num">03</div><h3>Text and JSON, not just pictures</h3><p>Write a diagram as a few lines of text, keep it in git, lint it (one error rule and eight named warnings) and render it anywhere. Agents can read and write it too.</p></div>
    <div class="card"><div class="feature-num">04</div><h3>One diagram, with a key</h3><p>Every diagram carries a key listing only the symbols it uses, so a reader needs no training. Add <code>step</code> lines and the same file replays one recorded run.</p></div>
    <div class="card"><div class="feature-num">05</div><h3>Agents that document themselves</h3><p>The <a href="${REPO_URL}/tree/${BRANCH}/skills/document-my-process">document-my-process</a> skill lets an agent draw its own process as an interactive page at the end of a task.</p></div>
    <div class="card"><div class="feature-num">06</div><h3>Open and vendor-neutral</h3><p>Spec and icons under CC BY 4.0, code under MIT. ${nConn} connector kinds, an open RFC process, and libraries for draw.io, Excalidraw, Lucid and Mermaid.</p></div>
  </div>
</section>

<section class="wrap section">
  <h2>The symbols at a glance</h2>
  <picture class="figure" style="display:block">
    <source media="(prefers-color-scheme: dark)" srcset="/repo/docs/assets/symbols-dark.svg">
    <img src="/repo/docs/assets/symbols-light.svg" alt="The AMN symbol families: actors, capabilities, context, control, events, environments and models">
  </picture>
  <p><a class="btn small" href="/symbols">Full symbol reference</a></p>
</section>

<section class="wrap section">
  <h2>Ten lines to your first diagram</h2>
  <div class="step" style="margin-top:12px">
    <div>
      <pre class="code" data-lang="amn"><code id="first-code">${esc(first.text)}</code></pre>
      <div class="btn-row"><a class="btn small primary" href="/play?example=${esc(first.slug)}">Edit this in the playground</a><button class="btn small" data-copy="#first-code">Copy</button></div>
    </div>
    <div>${amnScript('first-src', first.text)}${viewer('first-src')}</div>
  </div>
</section>

<section class="wrap section">
  <h2>Use AMN in your own tools</h2>
  <div class="grid cols-3">
    <div class="card">
      <h3>Embed the viewer</h3>
      <p>One script tag gives any page the interactive <code>&lt;amn-viewer&gt;</code>. No build step, no dependencies.</p>
      <pre class="code"><code data-origin>&lt;script src="__ORIGIN__/amn.js"&gt;&lt;/script&gt;
&lt;amn-viewer src="my-agent.amn"&gt;&lt;/amn-viewer&gt;</code></pre>
    </div>
    <div class="card">
      <h3>Command line</h3>
      <p>Parse, lint, format and render from the JavaScript or Python reference implementations.</p>
      <pre class="code"><code>amn lint my-agent.amn
amn render my-agent.amn -o my-agent.svg</code></pre>
      <p><a href="${REPO_URL}/tree/${BRANCH}/packages">packages/js and packages/python</a></p>
    </div>
    <div class="card">
      <h3>Diagram tools and agents</h3>
      <p>Shape libraries for <a href="${REPO_URL}/tree/${BRANCH}/libraries">draw.io, Excalidraw and Lucid</a>, Mermaid export from the playground, all ${ctx.ICONS.length} <a href="/symbols#icons">SVG icons</a>, and the <a href="${REPO_URL}/tree/${BRANCH}/skills/document-my-process">document-my-process</a> skill for agents.</p>
    </div>
  </div>
</section>

<section class="wrap section">
  <div class="callout">
    <h3 style="margin-top:0">AMN is a draft, and that's the point</h3>
    <p>Everything works today and everything can still change. If a symbol is missing or a rule is wrong for how you build agents, <a href="${REPO_URL}/blob/${BRANCH}/CONTRIBUTING.md">open an RFC</a>. Now is when your input shapes the standard.</p>
    <div class="btn-row"><a class="btn mint" href="${REPO_URL}">Star or fork on GitHub</a><a class="btn" href="/spec">Read the spec</a></div>
  </div>
</section>`;
  return [{ file: 'index.html', urlPath: '/', title: '', description: 'AMN, the Agent Modelling Notation: an open visual language for agentic AI systems. Try the playground, browse examples and learn the symbols.', body, scripts: ['/amn.js'] }];
}
