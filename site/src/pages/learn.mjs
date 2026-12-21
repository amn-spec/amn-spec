// "Learn AMN": the four README examples as a guided tour, then the cheatsheet.
const NOTES = {
  'agent-with-tools': {
    h: 'Start with an agent, its tools and its model',
    p: [
      'Line one names the view (<code>flow</code>) and the title. <code>models { … }</code> declares the model layer, which is drawn as a band along the bottom.',
      'Every flow begins at a <strong>start event</strong>, whose marker says who invoked the agent (here a person in chat), and finishes at an <strong>end event</strong>, whose marker says how the result leaves.',
      '<code>-&gt;</code> is a sequence ("then this happens"), <code>~&gt;</code> invokes a capability. Tools say their side effects: <code>read</code>, <code>write</code> or <code>irreversible</code>. The linter warns (W9) when they don\'t.',
    ],
  },
  'delegate-to-subagents': {
    h: 'Delegate work to subagents',
    p: [
      '<code>=&gt;</code> delegates: the caller hands a task down and waits for the result. A subagent must have exactly one parent (rule W3).',
      'Several elements can share one line, and the clauses after them (like <code>on fast</code>) apply to each. Mixed models show up at a glance in the model band.',
    ],
  },
  'approval-before-irreversible': {
    h: 'Put a human in front of anything irreversible',
    p: [
      'An <strong>approval</strong> is an octagon, like a stop sign: the flow pauses until a person decides. It must draw its approved and rejected branches (W6).',
      'The linter warns (W8) when a call to a write or irreversible capability crosses a trust boundary with no guardrail or approval upstream.',
    ],
  },
  'where-it-runs': {
    h: 'Show where it runs',
    p: [
      '<strong>Environments</strong> are containers with a thick top edge: a developer machine, a sandbox, vendor-hosted or self-hosted infrastructure, or a client device. Everything inside runs there.',
      'Switch the viewer to the <em>Deployment</em> view to see only environments, boundaries and the models each part runs on.',
    ],
  },
};

export function pages(ctx) {
  const { examples, esc, amnScript, viewer, markdown, read, exists, REPO_URL, BRANCH } = ctx;
  const simple = examples.filter((e) => e.group === 'start');
  const steps = simple.map((ex, i) => {
    const n = NOTES[ex.slug] || { h: ex.title, p: [esc(ex.blurb)] };
    const id = `learn-${i + 1}`;
    return `<h2 id="step-${i + 1}">${i + 1}. ${n.h}</h2>
<div class="step">
  <div>
    ${n.p.map((p) => `<p>${p}</p>`).join('\n    ')}
    <pre class="code" data-lang="amn"><code id="${id}-code">${esc(ex.text)}</code></pre>
    <div class="btn-row"><a class="btn small primary" href="/play?example=${esc(ex.slug)}">Try it in the playground</a><button class="btn small" data-copy="#${id}-code">Copy</button></div>
  </div>
  <div>${amnScript(id, ex.text)}${viewer(id)}</div>
</div>`;
  });

  let cheat = '';
  const cheatFile = 'skills/document-my-process/references/cheatsheet.md';
  if (exists(cheatFile)) {
    const md = read(cheatFile).replace(/^# .*\n/, '').replace(/^(#{2,5}) /gm, '#$1 ');
    cheat = `<h2 id="cheatsheet">Cheatsheet</h2>
<div class="prose">${markdown(md, { link: (h) => (/^https?:/.test(h) ? h : `${REPO_URL}/blob/${BRANCH}/${h.replace(/^\.\.\//, '')}`) })}</div>`;
  }

  const body = `
<section class="wrap hero" style="padding-bottom:8px">
  <span class="eyebrow">Learn</span>
  <h1>Learn AMN in five minutes</h1>
  <p class="lead">An AMN diagram is a small text file. Each line declares an element (an agent, a tool, a model…) or connects two of them. The same file renders as several views. Four short examples cover most of what you need.</p>
  <div class="toc-pills">${simple.map((ex, i) => `<a href="#step-${i + 1}">${i + 1}. ${esc((NOTES[ex.slug] || { h: ex.title }).h)}</a>`).join('')}<a href="#cheatsheet">Cheatsheet</a><a href="#next">Next steps</a></div>
</section>
<div class="wrap">
${steps.join('\n')}
${cheat}
<h2 id="next">Next steps</h2>
<div class="grid cols-3">
  <a class="card" href="/play"><h3>Playground</h3><p>Write AMN with a live diagram and lint results as you type, then share a link or export SVG, JSON or Mermaid.</p></a>
  <a class="card" href="/symbols"><h3>Symbol reference</h3><p>Every element, event, environment and connector, with its shape, meaning and keyword.</p></a>
  <a class="card" href="/examples/"><h3>Examples</h3><p>Common agent patterns and two full systems to copy from.</p></a>
</div>
</div>`;
  return [{ file: 'learn.html', urlPath: '/learn', title: 'Learn', description: 'Learn the AMN text syntax in five minutes with four live examples and a cheatsheet.', body, scripts: ['/amn.js'] }];
}
