// "Learn AMN": the README examples as a guided tour, then the cheatsheet.
const NOTES = {
  'agent-with-tools': {
    h: 'Start with an agent, its tools and its model',
    p: [
      'Line one is <code>amn</code> and the title. <code>models { … }</code> declares the models; <code>on main</code> says which one an element uses, and the badge on the element shows it.',
      'Every flow begins at a <strong>start event</strong>, whose marker says who invoked the agent (here a person in chat), and finishes at an <strong>end event</strong>, whose marker says how the result leaves.',
      '<code>-&gt;</code> is a sequence ("then this happens"), <code>~&gt;</code> invokes a capability. Tools say their side effects: <code>read</code>, <code>write</code> or <code>irreversible</code>. They also say what provides them (<code>provider=builtin</code>, an MCP server, an API, or your own code). The linter warns when either is missing. The warning triangle (<code>untrusted=true</code>) marks where outsiders\' text gets in, here from web pages.',
    ],
  },
  'delegate-to-helpers': {
    h: 'Delegate work to other agents',
    p: [
      '<code>=&gt;</code> delegates: the caller hands a task to another agent. <code>async</code> says it does not wait, and <code>context=brief</code> says the helper starts with only the task it is given; <code>=&gt;&gt;</code> hands the work over for good. Agents that run because of a delegate get a dashed border.',
      'Several elements can share one line, and the clauses after them (like <code>on fast</code>) apply to each. Mixed models show up at a glance in the badges and the model band.',
    ],
  },
  'approval-before-irreversible': {
    h: 'Put a human in front of anything irreversible',
    p: [
      'A <strong>gate</strong> is an octagon, like a stop sign: the flow pauses until a person decides (or a code check or model, with <code>by=code</code> or <code>by=model</code>). A person\'s gate must draw its rejected branch.',
      'The linter warns (<code>unguarded-write</code>) when a write or irreversible call goes into another environment, such as <code>env third-party</code>, with no gate before it.',
    ],
  },
  'hooks-and-tool-providers': {
    h: 'Add hooks, and say where tools come from',
    p: [
      'A <strong>hook</strong> is code the harness runs at a fixed point, here before every tool call, and it can block the call. The solid square on its corner marks it as <strong>deterministic</strong>: code, not a model.',
      'Every tool says what provides it: built into the harness, an MCP server (<code>stdio</code> is local, <code>http</code> is remote), an outside API, or your own code.',
    ],
  },
  'where-it-runs': {
    h: 'Show where it runs',
    p: [
      '<strong>Environments</strong> are containers with a thick top edge: a developer machine, a sandbox, vendor-hosted or self-hosted infrastructure, or a client device. Everything inside runs there. The loop badge shows the limits the agent works under: rounds (<code>max</code>) and spend (<code>budget</code>).',
      'A place you do not control, such as a third-party API or a remote MCP server, goes in <code>env third-party { … }</code>, drawn dashed with a lock.',
    ],
  },
  'team-on-a-shared-list': {
    h: 'Template: a team on one shared list',
    p: [
      'The lead writes tasks to a shared <strong>store</strong> and starts three workers with <code>=&gt;[3, async, context=brief]</code>. Each worker takes tasks from the store until none are left.',
      'Workers never message each other, so the store is the one place to look when something goes wrong.',
    ],
  },
  'long-job-across-sessions': {
    h: 'Template: a long job across sessions',
    p: [
      'Some jobs outlast one context window. A setup session writes a plan and hands over for good with <code>=&gt;&gt;</code>.',
      'Every work session after that starts fresh, reads the plan and progress from the store, does one piece and writes down where it got to.',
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
  <p class="lead">An AMN diagram is a small text file. Each line declares an element (an agent, a tool, a model…) or connects two of them. Every diagram gets a key, so you can read one before you learn the notation. A few short examples cover most of what you need.</p>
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
  return [{ file: 'learn.html', urlPath: '/learn', title: 'Learn', description: 'Learn the AMN (Agent Modelling Notation) text syntax in five minutes with live examples and a cheatsheet.', body, scripts: ['/amn.js'] }];
}
