// "Learn AMN": one support agent grown step by step (basic, then realistic),
// then a guided read of a complex system. Extras and the cheatsheet have
// their own pages.

// Stage 1: what each line of the first diagram does.
const FIRST_LINES = [
  ['start human "Customer writes" via chat', 'The <strong>start</strong> circle says who sets the agent off: a person, in a chat.'],
  ['env vendor-hosted host "Support platform" {', 'The <strong>environment</strong>, a box around everything that runs in one place. <code>vendor-hosted</code> says what kind of place: here, a company\'s support platform.'],
  ['agent support "Support agent" on main does="Works out what the customer needs"', 'The <strong>agent</strong>, a rounded box. <code>support</code> is its name in this file, the quoted words appear in the picture, and <code>on main</code> is its model. <code>does</code> says what it decides, in a few words.'],
  ['tool lookup "Look up order" side=read provider=custom', 'A <strong>tool</strong>, a hexagon. <code>side=read</code> means it changes nothing. <code>provider=custom</code> means it is your own code.'],
  ['start -> support', '<code>-&gt;</code> means "then".'],
  ['support ~> lookup', '<code>~&gt;</code> means "calls".'],
  ['support -> end returned "Reply sent"', 'The <strong>end</strong> circle has a thicker line. <code>returned</code> means the answer goes back to whoever asked, and the quoted words say what they get.'],
];

// Stage 2: the same agent, one idea at a time.
const REALISTIC = [
  {
    slug: 'learn-instructions-and-memory', h: 'Give it instructions and a memory',
    p: [
      '<code>reads prompt:support-policy</code> adds the written instructions the agent follows, drawn as a page.',
      '<code>readwrites store:customer-history</code> adds a <strong>store</strong>, drawn as a cylinder: data that is kept. <code>scope=user</code> gives each customer their own.',
      'The agent reaches the store through a tool, <code>history</code>. A direct line into an agent, like the one from the policy, means something it was given.',
    ],
  },
  {
    slug: 'learn-refund-with-approval', h: 'Let it give refunds, with a person\'s approval',
    p: [
      'A refund cannot be taken back, so the new tool says <code>side=irreversible</code>.',
      'A <strong>gate</strong> is an octagon, like a stop sign. The flow waits there until someone says yes. The <code>rejected</code> arrow shows what happens if they say no.',
    ],
  },
  {
    slug: 'support-agent', h: 'Show what you don\'t control',
    p: [
      'The order system belongs to someone else, so it sits in a second box, <code>env third-party</code>, with a dashed edge and a lock.',
      'Both order tools now come from one <strong>MCP server</strong> (<code>mcp</code>), a standard way to offer tools to an agent. Its tools are called by name, as in <code>orders.lookup_order</code>.',
      'The warning triangle (<code>untrusted=true</code>) marks where text written by outsiders gets in. A second ending shows that the agent can also pass the customer to a person.',
    ],
  },
];

// Stage 3: a guided read. Every code line must exist in the example.
const TOUR = [
  ['Start at the left', 'A developer types a command in the terminal.',
    ['start human "/fix-issue 1234" via cli']],
  ['See where things run', 'Almost everything runs on the developer\'s laptop. GitHub is outside, with a warning triangle because anyone can write an issue.',
    ['env developer-machine laptop "Developer laptop" {', 'mcp github "GitHub MCP" transport=http untrusted=true tools issue_read(read), create_pull_request(write)']],
  ['Find the main agent', 'Claude Code reads its instructions (<code>CLAUDE.md</code>) and its memory when it starts, and saves to that memory with its Edit and Write tools. A <strong>skill</strong> is a packaged set of instructions for one kind of job. The round arrow is a <strong>loop</strong>: it keeps going until the issue is fixed and the tests pass. The lines under its name say what it <strong>gets</strong> and <strong>does</strong>.',
    ['agent claude "Claude Code" on opus loop until="issue fixed, tests pass"', 'does="Plans the fix, writes it and proves it works"', 'reads prompt:claudemd, skill:fixissue, store:memory type=memory scope=project']],
  ['Follow the work it hands out', '<code>=&gt;</code> means <strong>delegates</strong>: it gives a task to another agent and waits for the result. Those agents have dashed borders. <code>context=brief</code> means they see only their task, not the whole conversation.',
    ['claude =>[context=brief] explore : find the cause', 'claude =>[context=brief] reviewer : review the diff']],
  ['Spot the automatic checks', 'A <strong>hook</strong> is a script that always runs at a set moment, such as just before a file is edited. The black square means code decides what happens, not a model.',
    ['hook protect "Protect .env files" at claude event=pre-tool matcher="Edit|Write" effect=block']],
  ['Find where a person says yes', 'The developer approves the plan before any code changes, and the pull request before it is opened.',
    ['gate plan "Developer approves plan"', 'gate allow "Developer allows PR"']],
  ['Finish at the right', 'The run delivers a pull request, so the end says <code>artifact</code>, not <code>returned</code>. <code>gives</code> says what is in it.',
    ['github.create_pull_request -> end artifact "Pull request" gives="the fix, its tests and a summary"']],
];

// The optional extras on /learn/more, by example slug, in order.
const NOTES = {
  'delegate-to-helpers': {
    h: 'Delegate work to other agents',
    p: [
      '<code>=&gt;</code> delegates: the caller hands a task to another agent. <code>context=brief</code> says the helper starts with only the task it is given. <code>async</code> would mean the lead does not wait, and <code>=&gt;&gt;</code> hands the work over for good. Agents that run because of a delegate get a dashed border.',
      'The numbers show the intended order, set with <code>order=1</code>. The same number means at the same time: both helpers work together, then the lead writes the report itself.',
      '<code>gets</code>, <code>does</code> and <code>gives</code> say what an agent starts with, decides and hands on. All three are optional, and <code>does</code> on its own is often enough.',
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
      '<strong>Environments</strong> are containers with a thick top edge: a developer machine, a sandbox, vendor-hosted or self-hosted infrastructure, or a client device. Everything inside runs there. The loop badge shows the limits the agent works under: rounds (<code>max</code>) and spend (<code>budget</code>). An agent that does not loop can carry caps too, with <code>max-turns=20 budget="200k tokens"</code>, and on a container they cap everything inside.',
      'The words along the top say what the agent can reach on the internet: <code>egress=none</code>, <code>egress=allowlist</code> (name the sites with <code>sites="github.com, npm"</code>) or <code>egress=open</code>.',
      'A place you do not control, such as a third-party API or a remote MCP server, goes in <code>env third-party { … }</code>, drawn dashed with a lock.',
    ],
  },
  'team-on-a-shared-list': {
    h: 'Template: a team on one shared list',
    p: [
      'The lead writes tasks to a shared <strong>store</strong> and starts three workers with <code>=&gt;[3, async, context=brief]</code>. Each worker takes tasks from the store until none are left.',
      'Workers never message each other, so the store is the one place to look. Everyone reaches it through the same built-in tool.',
    ],
  },
  'long-job-across-sessions': {
    h: 'Template: a long job across sessions',
    p: [
      'For jobs that outlast one context window. A setup session writes a plan and hands over for good with <code>=&gt;&gt;</code>.',
      'Each work session starts fresh, reads the plan, does one piece and records its progress, using its file tools.',
    ],
  },
  'evaluator-loop': {
    h: 'Branch and repeat',
    p: [
      'A <strong>decision</strong> is a diamond: the flow takes one of the labelled arrows out of it. Here a low score goes back to the writer.',
      'A <strong>model call</strong> (<code>modelcall</code>) is one call to a model that does a fixed job, such as scoring. It is not an agent, because it does not choose its own next step.',
    ],
  },
};

/** Mark the lines of `text` that are not in `before`, ignoring indentation. */
export function markNew(text, before, esc) {
  const old = new Set(before.split('\n').map((l) => l.trim()));
  return text.replace(/\n$/, '').split('\n').map((l, i) => (i && l.trim() !== '}' && !old.has(l.trim()) ? `<span class="new">${esc(l)}</span>` : esc(l))).join('\n');
}

/** Cheatsheet sections in the order a person needs them: text first, JSON last. */
const CHEAT_ORDER = ['Text syntax in one example', 'Connectors', 'Elements', 'Lint rules', 'Run steps', 'Document'];

export function orderSections(md) {
  const rank = (s) => { const i = CHEAT_ORDER.indexOf(s.match(/^## (.*)/)[1].trim()); return i < 0 ? CHEAT_ORDER.length : i; };
  return md.split(/^(?=## )/m).filter((s) => s.startsWith('## ')).sort((a, b) => rank(a) - rank(b)).join('');
}

export function pages(ctx) {
  const { examples, lessons, esc, diagram, markdown, read, REPO_URL, BRANCH } = ctx;
  const get = (slug) => {
    const ex = [...lessons, ...examples].find((e) => e.slug === slug);
    if (!ex) throw new Error(`Learn page: no diagram called ${slug}`);
    return ex;
  };
  const step = (ex, id, h, notes, code) => `<h3 id="${id}">${h}</h3>
<div class="step">
  <div>
    ${notes}
    <pre class="code" data-lang="amn"><code id="${id}-code">${code}</code></pre>
    <div class="btn-row"><a class="btn small primary" href="/play?example=${esc(ex.slug)}">Try it in the playground</a><button class="btn small" data-copy="#${id}-code">Copy</button></div>
  </div>
  <div>${diagram(id + '-src', ex)}</div>
</div>`;
  const paras = (ps) => ps.map((p) => `<p>${p}</p>`).join('\n    ');
  const quote = (ex, lines) => {
    const have = new Set(ex.text.split('\n').map((l) => l.trim()));
    for (const l of lines) if (!have.has(l)) throw new Error(`Learn page quotes a line that is not in ${ex.file}: ${l}`);
    return lines;
  };

  const first = lessons[0];
  quote(first, FIRST_LINES.map(([l]) => l));
  const basic = step(first, 'first', 'One agent, one tool, one model',
    `<p>Read the picture left to right: a customer writes in, the agent looks up their order, and a reply goes back. The key names every shape.</p>
    <p>In the text, the first line is the title and <code>models</code> lists the AI models in use. Then:</p>
    <ul class="line-notes">${FIRST_LINES.map(([l, note]) => `<li><code>${esc(l)}</code><br>${note}</li>`).join('')}</ul>`, esc(first.text));

  let before = first.text;
  const realistic = REALISTIC.map((r, i) => {
    const ex = get(r.slug);
    const html = step(ex, `realistic-${i + 1}`, r.h, paras(r.p), markNew(ex.text, before, esc));
    before = ex.text;
    return html;
  });

  const big = get('claude-code');
  const tour = TOUR.map(([h, p, lines]) => `<li><h3>${h}</h3><p>${p}</p><pre class="code" data-lang="amn"><code>${esc(quote(big, lines).join('\n'))}</code></pre></li>`);

  const learn = `
<section class="wrap hero" style="padding-bottom:8px">
  <span class="eyebrow">Learn</span>
  <h1>Learn AMN in three stages</h1>
  <p class="lead">Start with one agent and one tool, grow it into a realistic support agent, then read a complex system.</p>
  <div class="toc-pills"><a href="#basic">1. Basic</a><a href="#realistic">2. Realistic</a><a href="#complex">3. Complex</a><a href="#next">Next steps</a></div>
</section>
<div class="wrap">
<section class="stage-head" id="basic">
  <span class="eyebrow">Stage 1 · Basic</span>
  <h2>Your first diagram</h2>
  <p>An AMN diagram is a small text file. Each line adds a shape or joins two.</p>
</section>
${basic}
<section class="stage-head" id="realistic">
  <span class="eyebrow">Stage 2 · Realistic</span>
  <h2>Make it a real support agent</h2>
  <p>The same agent, one idea at a time. New lines are highlighted.</p>
</section>
${realistic.join('\n')}
<section class="stage-head" id="complex">
  <span class="eyebrow">Stage 3 · Complex</span>
  <h2>Read a complex system: Claude Code fixing an issue</h2>
  <p>You already know most of these shapes. The new ideas are skills, loops, delegation and hooks. Follow the seven stops below.</p>
</section>
<div class="ex-view">${diagram('complex-src', big)}</div>
<ol class="tour">${tour.join('\n')}</ol>
<div class="btn-row"><a class="btn small primary" href="/play?example=${esc(big.slug)}">Edit it in the playground</a><a class="btn small" href="/examples/${esc(big.slug)}">See the full text</a></div>
<section class="stage-head" id="next">
  <h2>Next steps</h2>
</section>
<div class="grid cols-3">
  <a class="card" href="/play?example=${esc(first.slug)}"><h3>Draw your own</h3><p>Turn the first diagram into an agent you know.</p></a>
  <a class="card" href="/learn/more"><h3>More ideas</h3><p>Helpers, sandboxes, hooks, shared task lists, long jobs and decisions.</p></a>
  <a class="card" href="/learn/cheatsheet" id="cheatsheet"><h3>Cheatsheet</h3><p>All the syntax on one page.</p></a>
</div>
</div>`;

  const extras = Object.entries(NOTES).map(([slug, n], i) => step(get(slug), `more-${i + 1}`, n.h, paras(n.p), esc(get(slug).text)));
  const more = `
<section class="wrap hero" style="padding-bottom:8px">
  <div class="crumbs"><a href="/learn">Learn</a> / More ideas</div>
  <h1>More ideas, one at a time</h1>
  <p class="lead">Optional, in any order. New to AMN? <a href="/learn">Start with the three stages</a>.</p>
  <div class="toc-pills">${Object.values(NOTES).map((n, i) => `<a href="#more-${i + 1}">${n.h}</a>`).join('')}</div>
</section>
<div class="wrap">
${extras.join('\n')}
</div>`;

  const md = orderSections(read('skills/document-my-process/references/cheatsheet.md'));
  const cheat = `
<section class="wrap hero" style="padding-bottom:8px">
  <div class="crumbs"><a href="/learn">Learn</a> / Cheatsheet</div>
  <h1>Cheatsheet</h1>
  <p class="lead">Text first, JSON at the end. For exact rules, see the <a href="/reference">model reference</a>.</p>
</section>
<div class="wrap prose-wrap"><div class="prose">${markdown(md, { link: (h) => (/^https?:/.test(h) ? h : `${REPO_URL}/blob/${BRANCH}/${h.replace(/^\.\.\//, '')}`) })}</div></div>`;

  return [
    { file: 'learn.html', urlPath: '/learn', title: 'Learn', description: 'Learn AMN (Agent Modelling Notation) in three stages: a basic agent, a realistic support agent and a complex system.', body: learn, scripts: ['/amn.js'] },
    { file: 'learn/more.html', urlPath: '/learn/more', title: 'More ideas', description: 'Short optional AMN (Agent Modelling Notation) lessons: delegation, sandboxes, hooks, shared task lists, long jobs and decisions.', body: more, scripts: ['/amn.js'] },
    { file: 'learn/cheatsheet.html', urlPath: '/learn/cheatsheet', title: 'Cheatsheet', description: 'All the AMN (Agent Modelling Notation) syntax on one page.', body: cheat, head: '<link rel="alternate" type="text/markdown" href="/cheatsheet.md">' },
  ];
}
