// The landing page.
export function pages(ctx) {
  const { examples, lessons, esc, diagram, REPO_URL, BRANCH, catalogue } = ctx;
  const first = lessons[0];
  const real = examples.find((e) => e.slug === 'claude-code');
  const nKinds = Object.keys(catalogue.ELEMENT_KINDS).length;
  const body = `
<section class="hero wrap">
  <span class="eyebrow">Open standard · v${esc(catalogue.AMN_VERSION)} draft</span>
  <h1>Draw agent systems <em>everyone can read</em>.</h1>
  <p class="lead">AMN (Agent Modelling Notation) is an open visual language for agentic AI: boxes and arrows, plus six facts you must state: how a run starts, how it ends, which model each step uses, where each agent runs, what each tool does and who provides it, and where something must say yes.</p>
  <div class="btn-row">
    <a class="btn primary" href="/learn">Learn AMN</a>
    <a class="btn" href="/play">Open the playground</a>
    <a class="btn" href="/examples/">Browse examples</a>
  </div>
</section>

<section class="wrap demo">
  <h2>Your first diagram is ${first.text.trim().split('\n').length} lines</h2>
  <p>A customer writes in, an agent looks up their order, and a reply goes back. The text makes the picture.</p>
  <div class="step" style="margin-top:12px">
    <div>
      <pre class="code" data-lang="amn"><code id="first-code">${esc(first.text)}</code></pre>
      <div class="btn-row"><a class="btn small primary" href="/learn">Learn it step by step</a><a class="btn small" href="/play?example=${esc(first.slug)}">Edit in the playground</a></div>
    </div>
    <div>${diagram('first-src', first)}</div>
  </div>
</section>

<section class="wrap section">
  <h2>Why a notation for agents?</h2>
  <div class="grid cols-3">
    <div class="card"><h3>See the risks</h3><p>Irreversible actions, untrusted input, approvals, hooks, sandboxes and third-party systems are all on the diagram.</p></div>
    <div class="card"><h3>Read it without training</h3><p>${nKinds} kinds of element and four connectors you can sketch on a whiteboard, with a key on every diagram.</p></div>
    <div class="card"><h3>Keep it in git</h3><p>Diagrams are short text files that people and agents can write, diff, lint and render.</p></div>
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
  <h2>The same notation on a real system</h2>
  <p>Claude Code fixing a GitHub issue, with two points where the developer has to say yes. Click any element to see what it connects to.</p>
  ${diagram('real-src', real)}
  <div class="btn-row"><a class="btn small primary" href="/learn#complex">Read it with a guide</a><a class="btn small" href="/examples/">More examples</a></div>
</section>

<section class="wrap section">
  <h2>Use AMN in your own tools</h2>
  <div class="grid cols-3">
    <div class="card">
      <h3>Embed the viewer</h3>
      <p>One script tag, no build step.</p>
      <pre class="code"><code data-origin>&lt;script src="__ORIGIN__/amn.js"&gt;&lt;/script&gt;
&lt;amn-viewer src="my-agent.amn"&gt;&lt;/amn-viewer&gt;</code></pre>
    </div>
    <div class="card">
      <h3>Command line</h3>
      <p>Lint and render from the terminal.</p>
      <pre class="code"><code>amn lint my-agent.amn
amn render my-agent.amn -o my-agent.svg</code></pre>
      <p><a href="${REPO_URL}/tree/${BRANCH}/packages">packages/js and packages/python</a></p>
    </div>
    <div class="card">
      <h3>Editors and agents</h3>
      <p>Libraries for <a href="${REPO_URL}/tree/${BRANCH}/libraries">draw.io, Excalidraw and Lucid</a>, ${ctx.ICONS.length} <a href="/symbols#icons">SVG icons</a>, export to draw.io, Lucid and Mermaid, and the <a href="${REPO_URL}/tree/${BRANCH}/skills/document-my-process">document-my-process</a> skill, which lets an agent draw its own process, and <a href="${REPO_URL}/tree/${BRANCH}/skills/design-with-amn">design-with-amn</a>, which lets an agent design one with you.</p>
    </div>
  </div>
</section>

<section class="wrap section">
  <div class="callout">
    <h3 style="margin-top:0">AMN is a draft. Help shape it.</h3>
    <p>It all works today, and it can all still change. If something is missing or wrong, <a href="${REPO_URL}/blob/${BRANCH}/CONTRIBUTING.md">open an RFC</a>. Spec and icons are CC BY 4.0, code is MIT.</p>
    <div class="btn-row"><a class="btn mint" href="${REPO_URL}">Star or fork on GitHub</a><a class="btn" href="/spec">Read the spec</a></div>
  </div>
</section>`;
  return [{ file: 'index.html', urlPath: '/', title: '', description: 'AMN (Agent Modelling Notation): an open visual language for agentic AI systems. Try the playground, browse examples and learn the symbols.', body, scripts: ['/amn.js'] }];
}
