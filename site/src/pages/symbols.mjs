// The symbol reference: one card per icon, then the spec's own sections on
// connectors and the linter, so the wording never drifts from the spec.
const FAMILIES = [
  ['actors', 'Actors', 'Rounded rectangle: things that reason and decide.', [
    ['agent', 'Agent', 'agent', 'Reasons with a model and calls tools.'],
    ['agent-delegated', 'Agent run by a delegate', 'agent … (after =>)', 'An agent that runs because another agent delegated to it. Drawn with a dashed border.'],
    ['human', 'Human', 'human', 'A person who takes part in the flow.'],
    ['external-system', 'External system', 'system', 'A system outside the agent, such as a payments provider. Grey fill.'],
  ]],
  ['capabilities', 'Capabilities', 'Hexagon: things an actor calls.', [
    ['tool', 'Tool', 'tool … side= provider=', 'One callable action. Says what it does (read, write, irreversible) and what provides it.'],
    ['tool-code', 'Tool: runs code', 'tool … type=code', 'A tool that runs code the model wrote, such as a shell or a code interpreter.'],
    ['tool-computer', 'Tool: computer use', 'tool … type=computer', 'A tool that drives a screen: a browser, a desktop or a phone.'],
    ['mcp-server', 'MCP server', 'mcp … transport= tools …', 'A server exposing tools over the Model Context Protocol. stdio is local, http is remote.'],
    ['model-call', 'Model call', 'modelcall … on <model>', 'One call to a model that is not an agent, such as a classifier or a judge.'],
  ]],
  ['context', 'Context', 'Document or cylinder: what an actor knows.', [
    ['prompt', 'Prompt', 'prompt', 'Instructions or examples given to a model.'],
    ['skill', 'Skill', 'skill', 'A packaged set of instructions and files an agent loads on demand.'],
    ['store', 'Store', 'store … scope=', 'Anything read or written that outlives one call: memory, a knowledge base, a database, files.'],
    ['store-memory', 'Store: agent memory', 'store … type=memory', 'The agent\'s own notes and instruction files, kept and reloaded across runs.'],
    ['store-knowledge', 'Store: knowledge base', 'store … type=knowledge', 'Shared documents the agent searches for answers.'],
    ['artifact', 'Artifact', 'artifact', 'Something the run produces: a file, a report, a pull request.'],
  ]],
  ['control', 'Control', 'Diamond, octagon, notched block: the order of work.', [
    ['decision', 'Decision', 'decision', 'The flow takes one branch. Label each outgoing line.'],
    ['gate', 'Gate: a person approves', 'gate', 'The flow stops until a person says yes. Must draw its rejected branch.'],
    ['gate-code', 'Gate: a code check', 'gate … by=code', 'A plain-code check, such as a secret scan. Deterministic.'],
    ['gate-model', 'Gate: a model check', 'gate … by=model on <model>', 'A model judges whether the flow may go on.'],
    ['hook', 'Hook', 'hook … at <agent> event= effect=', 'Code the harness runs at a fixed point in an agent\'s life. It can block, change, add context, allow or log.'],
    ['deterministic', 'Deterministic mark', 'deterministic=true', 'A solid square on the corner: plain code, not a model.'],
    ['loop', 'Loop', 'loop until= max= budget=', 'The element repeats until a condition or a limit. The badge shows the maximum number of rounds and the budget.'],
    ['untrusted', 'Untrusted input mark', 'untrusted=true', 'A warning triangle: text written by outsiders gets in here, such as an inbound email or a web page.'],
  ]],
  ['environments', 'Environments', 'Box with a thick top edge: where it runs.', [
    ['env-developer-machine', 'Developer machine', 'env developer-machine', 'A developer\'s own computer.'],
    ['env-sandbox', 'Sandbox', 'env sandbox', 'An isolated, often throwaway, machine or container.'],
    ['env-vendor-hosted', 'Vendor-hosted', 'env vendor-hosted', 'A vendor\'s platform runs it.'],
    ['env-self-hosted', 'Self-hosted', 'env self-hosted', 'Your own servers or cloud account.'],
    ['env-client-device', 'Client device', 'env client-device', 'A user\'s browser, phone or desktop app.'],
    ['env-third-party', 'Someone else\'s system', 'env third-party', 'A place you do not run and cannot see into. Dashed, with a lock.'],
  ]],
  ['models', 'Models', 'Slab: the model an element uses.', [
    ['model', 'Model', 'models { model … }', 'Declared once; each element names its model with on, shown as a badge.'],
  ]],
];

const STARTS = [
  ['start-human', 'Human', 'start human', 'A person asked.'], ['start-a2a', 'Agent (A2A)', 'start a2a', 'Another agent called it as a peer.'],
  ['start-mcp', 'MCP or tool call', 'start mcp', 'Called as an MCP tool.'], ['start-spawn', 'Parent spawn', 'start parent', 'Spawned by a parent agent.'],
  ['start-schedule', 'Schedule', 'start schedule', 'A timer or cron job.'], ['start-webhook', 'Event or webhook', 'start event', 'A webhook or system event.'],
  ['start-api', 'API or SDK call', 'start api', 'An API or SDK call.'],
];
const ENDS = [
  ['end-result', 'Result returned', 'end returned', 'A result went back to the caller.'], ['end-artifact', 'Artifact', 'end artifact', 'It produced a file, PR or report.'],
  ['end-handoff', 'Handoff', 'end handoff', 'Control passed to someone else for good.'], ['end-escalated', 'Escalated', 'end escalated', 'A person takes over.'],
  ['end-failed', 'Failed', 'end failed', 'It stopped with an error.'], ['end-silent', 'Silent', 'end silent', 'It finished with no output.'],
];

export function pages(ctx) {
  const { conns, linter, il, symOpts, renderSymbolBlocks, esc, ICONS, REPO_URL, BRANCH, specFile, catalogue } = ctx;
  if (!conns || !linter) throw new Error('symbols page: the spec needs "Connectors" and "The linter" sections');

  const card = ([icon, name, kw, what]) => `<article class="sym" id="${esc(icon)}">
  <div class="icon">${ICONS.includes(icon) ? `<img src="/icons/amn-${esc(icon)}.svg" alt="" width="52" height="52">` : ''}</div>
  <h3>${esc(name)}</h3>
  <div class="kw"><code>${esc(kw)}</code></div>
  <p class="what">${esc(what)}</p>
</article>`;
  const families = [
    ...FAMILIES.slice(0, 4),
    ['events', 'Events', 'Circle: a thin border starts a run, a thick border ends it. The marker says who started it or how it ended.', [...STARTS, ...ENDS]],
    ...FAMILIES.slice(4),
  ];

  // lint rules: one row per rule, anchored by rule name so the playground can link to it
  const table = linter.blocks.find((b) => b.type === 'table');
  const ruleRows = (table ? table.rows : []).map((r) => {
    const m = /`([a-z-]+)`/.exec(r[0]);
    return m ? `<tr id="${esc(m[1])}"><td>${il(r[0])}</td><td>${il(r[1])}</td></tr>` : '';
  }).join('');

  const connBlocks = conns.blocks.filter((b) => !(b.type === 'p' && b.text.startsWith('![')));
  const pills = [...families.map(([id, t]) => [id, t]), ['connectors', 'Connectors'], ['rules', 'Lint rules'], ['icons', 'Download icons']];

  const body = `
<section class="wrap hero" style="padding-bottom:4px">
  <span class="eyebrow">Reference</span>
  <h1>Symbols</h1>
  <div class="prose" style="max-width:760px"><p>AMN has ${Object.keys(catalogue.ELEMENT_KINDS).length} kinds of element in seven families. The outline names the family and the glyph inside names the kind, so every symbol reads in greyscale. Every rendered diagram carries a key that lists the symbols it uses.</p></div>
  <div class="toc-pills">${pills.map(([id, t]) => `<a href="#${esc(id)}">${esc(t)}</a>`).join('')}</div>
</section>
<div class="wrap">
${families.map(([id, title, sub, items]) => `<section class="family" id="${esc(id)}">
  <h2>${esc(title)}</h2>
  <p class="muted">${esc(sub)}</p>
  <div class="sym-grid">${items.map(card).join('\n')}</div>
</section>`).join('\n')}

<section class="family prose" id="connectors" style="max-width:none">
  <h2>Connectors</h2>
  <picture class="figure" style="display:block;max-width:980px">
    <source media="(prefers-color-scheme: dark)" srcset="/repo/docs/assets/connectors-dark.svg">
    <img src="/repo/docs/assets/connectors-light.svg" alt="The AMN connector line styles">
  </picture>
  ${renderSymbolBlocks(connBlocks, il, symOpts)}
</section>

<section class="family prose" id="rules" style="max-width:none">
  <h2>Lint rules</h2>
  <div class="table-wrap"><table><thead><tr><th>Rule</th><th>Says</th></tr></thead><tbody>${ruleRows}</tbody></table></div>
  <p>The <a href="/reference#6-linter-rules-precisely">model reference</a> pins down exactly what each rule checks. The <a href="/play">playground</a> runs them as you type.</p>
</section>

<section class="family" id="icons">
  <h2>Download the icons</h2>
  <p>All ${ICONS.length} icons as standalone SVGs that use <code>currentColor</code>, so they take the colour of whatever surrounds them. Free to use under CC BY 4.0. Libraries for draw.io, Excalidraw and Lucid are <a href="${REPO_URL}/tree/${BRANCH}/libraries">in the repository</a>.</p>
  <div class="icon-grid">${ICONS.map((i) => `<a href="/icons/amn-${esc(i)}.svg" download title="amn-${esc(i)}.svg"><img src="/icons/amn-${esc(i)}.svg" alt="" loading="lazy">${esc(i)}</a>`).join('')}</div>
</section>
<p class="muted" style="margin-top:32px">Connectors and lint rules come from <a href="/spec">${esc(specFile())}</a>.</p>
</div>`;
  return [{ file: 'symbols.html', urlPath: '/symbols', title: 'Symbols', description: 'Every AMN (Agent Modelling Notation) symbol: actors, capabilities, context, control, events, environments, models and connectors, with downloadable SVG icons.', body }];
}
