<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.svg">
    <img alt="AMN, Agent Modelling Notation: an open visual language for agentic AI systems" src="docs/assets/banner-light.svg" width="100%">
  </picture>
</p>

<p align="center">
  <a href="spec/amn-spec-v0.2.md"><img alt="Spec: v0.2 draft" src="https://img.shields.io/badge/spec-v0.2%20draft-b8f5d0?style=flat-square&labelColor=111111"></a>
  <a href="icons/"><img alt="Icons: 43 SVG" src="https://img.shields.io/badge/icons-43%20SVG-b8f5d0?style=flat-square&labelColor=111111"></a>
  <a href="LICENSE-CC-BY-4.0.md"><img alt="Spec and icons: CC BY 4.0" src="https://img.shields.io/badge/spec%20%2B%20icons-CC%20BY%204.0-111111?style=flat-square"></a>
  <a href="LICENSE"><img alt="Code: MIT" src="https://img.shields.io/badge/code-MIT-111111?style=flat-square"></a>
  <a href="CONTRIBUTING.md"><img alt="RFCs welcome" src="https://img.shields.io/badge/RFCs-welcome-111111?style=flat-square"></a>
</p>

<p align="center">
  <a href="spec/amn-spec-v0.2.md"><b>Read the spec</b></a> ·
  <a href="#the-symbols">Symbols</a> ·
  <a href="#start-simple">Examples</a> ·
  <a href="#write-it-as-text">Text syntax</a> ·
  <a href="#let-agents-draw-themselves">Self-documenting agents</a> ·
  <a href="#roadmap">Roadmap</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

---

**AMN (Agent Modelling Notation)** is an open notation for drawing agentic AI systems: who the agents are, what they can call, what context they carry, where they run, which models they use, and where humans step in.

In one line: **boxes and arrows, plus six facts you must state, with a key on every diagram and a linter that checks the facts.** The six facts are how a run starts, how it ends, which model each step uses, where it runs, what each tool does and who provides it, and where something must say yes. AMN has 17 kinds of element and four connectors you can sketch on a whiteboard, a JSON format that tools and agents can read and write, and a skill that lets an agent draw its own process.

> [!NOTE]
> AMN is a **v0.2 draft**. v0.2 cut the notation down hard after an adversarial review: 36 element kinds became 17, nine connectors became four, five views became one diagram. The symbols, spec, icons, reference parser, linter, renderer, viewer and `document-my-process` skill all work today, and everything may still change. Now is the best time to shape it: [open an RFC](CONTRIBUTING.md).

## Why AMN?

Agent systems are being built faster than anyone can describe them. Every design review, security audit and incident review starts with someone re-drawing the system on a whiteboard, in boxes and arrows nobody else shares.

| The problem | What AMN does about it |
| --- | --- |
| **Every diagram is bespoke.** Each team and framework draws agents its own way. | One vocabulary with a fixed meaning for each shape and line, under an open licence. |
| **Existing notations miss the new parts.** BPMN and UML have no way to say which model a step uses, where an agent runs, or that a tool comes from a third-party MCP server. | Symbols for MCP servers, skills, stores, gates, hooks, runtime environments and models, and nothing that plain boxes and arrows already say. AMN borrows from BPMN wherever the meaning is the same. |
| **Risk is invisible.** Irreversible actions, third-party systems and human approvals rarely make it onto the picture. | Environments, gates, hooks and side effects are core elements, and the linter flags a write that leaves your environment with nothing guarding it. |
| **Agents cannot explain themselves visually.** | A compact text syntax an LLM can write reliably, and a skill that turns an agent's own run into an interactive page. |
| **Diagrams drift from reality.** | The JSON model is the source of truth, so diagrams can be generated from code and traces instead of redrawn. |

## Start simple

Seven small diagrams, each with its AMN text. The last two are templates for bigger jobs. Every rendered diagram ends with a **key** that explains exactly the symbols it uses, so you can read one without learning the notation first.

**1. An agent with two tools.** A person asks, the agent calls a read-only search tool that is built into its harness and a send tool on a local MCP server, and returns an answer. Every tool says where it comes from, and the badge on the agent names its model. The warning triangle on the search tool marks **untrusted input**: a web page can say anything, including instructions meant to mislead the agent.

```text
amn "An agent with two tools"
  models { model main "General model" }
  start human "User asks" via chat
  agent helper "Helper agent" on main
  tool search "Web search" side=read provider=builtin untrusted=true
  mcp mail "Email server" transport=stdio tools send(write)
  start -> helper
  helper ~> search
  helper ~> mail.send
  helper -> end returned "Answer"
```

<p align="center"><img alt="An agent with two tools, drawn in AMN, with its key" src="examples/simple/1-agent-with-tools.svg" width="80%"></p>

**2. A lead agent with two helpers.** `=>` is a delegate: the lead hands each helper a task. `async` says the lead does not wait for them, and `context=brief` says each helper starts fresh with only the task it is given (`context=full` would pass on everything the lead has seen). The dashed borders mark agents that run because another agent delegated to them, and the two models show that the lead and the helpers run on different ones.

```text
amn "A lead agent with two helpers"
  models { model big "Large model"; model fast "Fast model" }
  start human "User asks" via chat
  agent lead "Research lead" on big
  agent web "Web researcher", docs "Docs researcher" on fast
  start -> lead
  lead =>[async, context=brief] web, docs
  lead -> end artifact "Report"
```

<p align="center"><img alt="A lead agent delegating to two helper agents, drawn in AMN, with its key" src="examples/simple/2-delegate-to-helpers.svg" width="70%"></p>

**3. Ask a person before an irreversible action.** The refund tool calls a payments provider's API in someone else's system and cannot be undone, so a person approves first at a gate. The request itself comes from outside, so its start is marked untrusted. The linter's `unguarded-write` warning fires if no gate (or blocking hook) comes before such a call, and the renderer marks the call.

```text
amn "Ask a person before an irreversible action"
  models { model main "General model" }
  start human "Customer asks for a refund" via chat untrusted=true
  agent support "Support agent" on main
  gate ok "Team lead approves"
  env third-party {
    system pay "Payments provider"
    tool refund "Issue refund" side=irreversible provider=api system=pay
  }
  start -> support -> ok
  ok -> support : approved
  ok -> end escalated "Lead takes over" : rejected
  support ~> refund
  support -> end returned "Refund confirmed"
```

<p align="center"><img alt="A support agent that needs a team lead's approval before an irreversible refund, drawn in AMN, with its key" src="examples/simple/3-approval-before-irreversible.svg" width="80%"></p>

**4. Show where it runs.** Environments are containers. This nightly job runs in a throwaway sandbox with limited network access and opens a pull request. The loop badge shows when the agent has to stop: after 30 rounds or $5, whichever comes first.

```text
amn "A coding agent in a sandbox"
  models { model main "Coding model" }
  start schedule "Every night"
  env sandbox box "Sandbox VM" egress=allowlist lifetime=ephemeral {
    agent coder "Coding agent" on main loop until="tests pass" max=30 budget=$5 reads prompt:policy
    tool shell "Shell" type=code side=write provider=builtin
  }
  start -> coder
  coder ~> shell
  coder -> end artifact "Pull request"
```

<p align="center"><img alt="A scheduled coding agent inside a sandbox environment, drawn in AMN, with its key" src="examples/simple/4-where-it-runs.svg" width="70%"></p>

**5. Hooks, and where tools come from.** A hook is a script the harness runs at a fixed point, here before every tool call, and it can block the call. Because it is code and not a model, it carries the solid **deterministic** square on its corner: it behaves the same way every time, which is the point of putting a rule in a hook rather than in a prompt. The tools show three places a tool can live: built into the harness (Bash), a local MCP server over stdio (Git), and a remote MCP server over HTTP in someone else's system (the issue tracker).

```text
amn "A coding agent with a hook, and where its tools come from"
  models { model main "Coding model" }
  start human "Developer asks" via cli
  env developer-machine laptop "Developer laptop" {
    agent coder "Coding agent" on main
    tool bash "Bash" type=code side=write provider=builtin
    mcp git "Git server" transport=stdio tools commit(write)
    hook nopush "Block force push" at coder event=pre-tool matcher="Bash(git push --force*)" effect=block
  }
  env third-party {
    mcp tracker "Issue tracker" transport=http untrusted=true tools search_issues(read)
  }
  start -> coder
  coder ~> bash
  coder ~> git.commit
  coder ~> tracker.search_issues
  coder -> end returned "Done"
```

<p align="center"><img alt="A coding agent with a hook that blocks force pushes, a built-in Bash tool, a local Git MCP server and a remote issue tracker MCP server, drawn in AMN, with its key" src="examples/simple/5-hooks-and-tool-providers.svg" width="80%"></p>

**6. Template: a team working from one shared list.** The lead writes tasks to a shared store and starts three workers. Each takes a task, does it, marks it done and takes the next, until none are left. Workers never message each other; the store is the one place to look.

```text
amn "A team working from one shared task list"
  models { model big "Large model"; model fast "Fast model" }
  start human "User sets a goal" via chat
  store tasks "Task list" type=database scope=shared
  agent lead "Team lead" on big writes tasks
  agent worker "Worker" on fast loop until="no open tasks" max=30 budget=$5
    readwrites tasks
  start -> lead
  lead =>[3, async, context=brief] worker
  lead -> end artifact "Finished work"
```

<p align="center"><img alt="A team lead that writes tasks to a shared list and starts three workers that read and update it, drawn in AMN, with its key" src="examples/simple/6-team-on-a-shared-list.svg" width="80%"></p>

**7. Template: a long job, one session at a time.** Some jobs outlast one context window. A setup session writes a plan and hands over for good. Every work session after that starts fresh, reads the plan and progress, does one piece and writes down where it got to.

```text
amn "A long job, one session at a time"
  models { model main "Coding model" }
  start human "Project brief" via cli
  store notes "Plan and progress" type=files scope=project
  agent setup "Setup session" on main writes notes
  agent work "Work session" on main loop until="every task done" max=20 budget=$50
    readwrites notes
  start -> setup
  setup =>>[context=brief] work
  work -> end artifact "Finished project"
```

<p align="center"><img alt="A setup session that writes a plan to a store and hands over to repeated work sessions that read and update it, drawn in AMN, with its key" src="examples/simple/7-long-job-across-sessions.svg" width="80%"></p>

## See it in action

A code review agent, drawn in AMN. Two triggers lead through a code gate that scans for injection and secrets to a review lead. The lead delegates to three reviewers inside a sandbox, a model call on a separate judge model scores their findings, and the verdict routes to one of three outcomes. The badge on each element names its model. The warning triangles show the two ways outsiders' text gets in: the pull request itself, and what the review lead reads from GitHub.

<p align="center">
  <img alt="A code review agent in AMN: webhook and chat triggers, an injection scan, a review lead delegating to three reviewers in a sandbox, a judge model call, and a verdict routing to request changes, approve or escalate, with a model layer underneath" src="examples/rendered/08-code-review.svg" width="100%">
</p>

### Claude Code fixing a GitHub issue

A tool many developers already use, on an everyday job. The developer types `/fix-issue 1234`, a skill the project defines. Claude Code reads the issue through the GitHub MCP server, sends the built-in Explore subagent to find the cause, and proposes a plan. Once the developer approves the plan, it edits the code, runs the tests and has a second subagent review the diff.

The diagram shows what keeps the job safe. Three hooks run as plain code: one blocks edits to `.env` files, one formats every edit, and one stops Claude Code from finishing while tests fail. The warning triangle marks the issue text, which anyone on GitHub can write. The pull request, the one write into someone else's system, waits for the developer to say yes. The setup is one example: the skill, the hooks and the reviewer are things a team adds, not Claude Code defaults.

<p align="center">
  <img alt="Claude Code on a developer laptop, drawn in AMN: a slash command starts it, it reads CLAUDE.md, a skill and its memory, delegates to an Explore subagent and a code reviewer subagent, has three hooks, and needs the developer's approval for its plan and for opening a pull request through the GitHub MCP server" src="examples/rendered/15-claude-code.svg" width="100%">
</p>

<details>
<summary><b>The AMN text for this diagram</b></summary>

```text
amn "Claude Code fixes a GitHub issue"
  models {
    model opus "Claude Opus" provider=anthropic hosting=vendor-api
    model sonnet "Claude Sonnet" provider=anthropic hosting=vendor-api
  }
  start human "/fix-issue 1234" via cli
  env developer-machine laptop "Developer laptop" {
    agent claude "Claude Code" on opus loop until="issue fixed, tests pass"
      readwrites store:memory type=memory scope=project
      reads prompt:claudemd, skill:fixissue
    gate plan "Developer approves plan"
    agent explore "Explore subagent" on opus
    agent reviewer "Code reviewer subagent" on sonnet
    tool search "Read, Grep, Glob" side=read provider=builtin
    tool edit "Edit, Write" side=write provider=builtin
    tool bash "Bash: tests, git" type=code side=write provider=builtin
    hook protect "Protect .env files" at claude event=pre-tool matcher="Edit|Write" effect=block
    hook format "Run formatter" at claude event=post-tool matcher="Edit|Write" effect=modify
    hook tests "Tests must pass" at claude event=stop effect=block
    gate allow "Developer allows PR"
    prompt claudemd "CLAUDE.md"
    skill fixissue "fix-issue skill"
    store memory "Auto memory"
  }
  env third-party {
    mcp github "GitHub MCP" transport=http untrusted=true tools issue_read(read), create_pull_request(write)
  }
  start -> claude
  claude -> plan
  plan -> claude : approved, or rejected with notes
  claude ~> github.issue_read : read the issue
  claude =>[context=brief] explore : find the cause
  claude =>[context=brief] reviewer : review the diff
  claude ~> search
  explore ~> search
  reviewer ~> search
  claude ~> edit
  claude ~> bash
  claude -> allow
  allow -> github.create_pull_request : approved
  allow -> claude : rejected
  github.create_pull_request -> end artifact "Pull request"
```

</details>

<details>
<summary><b>Another example: an insurance claim processing agent</b></summary>
<br>

Three ways in (an app, an email and a broker's agent over A2A), a code gate that redacts PII before anything else, three specialists, and a payments API that is irreversible and sits in someone else's system. A claims handler approves anything the rules cannot, with a 48-hour timer that escalates. One model runs on local weights inside the insurer's own environment, which AMN shows by drawing it inside the environment container.

<p align="center">
  <img alt="An insurance claim processing agent in AMN, self-hosted, with three triggers, three specialists, an approval gate with a timer, and a mix of vendor and local models" src="examples/rendered/09-insurance-claims.svg" width="100%">
</p>
</details>

### What a reader picks up without reading a label

- **Shape tells you the family.** Rounded rectangles reason, hexagons get called, documents and cylinders hold context, diamonds, octagons and notched blocks control the flow.
- **The circle tells you how a run starts and ends.** A thin border is a start, a thick border is an end, and the marker inside shows whether a person, another agent, a schedule or a webhook triggered it.
- **Containers tell you where it runs.** A sandbox, a developer's laptop and a vendor's cloud each look different, and someone else's system is dashed with a lock.
- **The badge on each element tells you its model.** The model band along the bottom lists them all, so multi-model systems are visible at a glance.
- **A solid square on the corner means plain code.** Hooks and code gates behave the same way every time.
- **A warning triangle means outsiders can write there.** Follow the arrows from it to see which agents read that text and what they can do.
- **The loop badge tells you when it stops.** It shows the most rounds an agent may take and the most it may spend.
- **Everything works in greyscale.** Colour is optional and never carries meaning.

## The symbols

AMN has **17 kinds of element in seven families**, plus start and end markers. The outline names the family and the glyph inside names the kind.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/symbols-dark.svg">
    <img alt="The AMN symbol set: actors, capabilities, context, control, start events, end events, environments and models" src="docs/assets/symbols-light.svg" width="100%">
  </picture>
</p>

Every icon is a standalone SVG in [`icons/`](icons/) on a 48-unit grid, outline only, and drawn in `currentColor`. They take on your text colour in light and dark themes, so you can drop them into slides, docs or a design tool as they are.

### Connectors

Line style carries the relation and the arrowhead carries direction, so connectors stay readable without colour.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/connectors-dark.svg">
    <img alt="The AMN connectors: sequence, delegate, delegate with no return, invoke, and read or write" src="docs/assets/connectors-light.svg" width="100%">
  </picture>
</p>

**Delegate or handoff?** One connector, two arrowheads. `=>` means the caller gets a result back; `=>>` means control leaves for good (a handoff). Mixing them up is the most common mistake in agent diagrams. Either can say what the next agent starts with: `=>[context=brief]` for only the task it is given, `=>[context=full]` for everything the caller has seen.

## Write it as text

Every AMN diagram has a canonical text form. It diffs cleanly in Git, fits in a Markdown code block, and is compact enough for an LLM to write reliably. Here is a support agent that looks up orders and asks a person before issuing refunds:

```text
amn "Support agent"
  models { model main "General model" }
  start human "Customer writes" via chat untrusted=true
  env vendor-hosted host "Support platform" {
    agent support "Support agent" on main
      reads prompt:support-policy
      readwrites store:customer-history scope=user
  }
  env third-party {
    mcp orders "Orders" tools lookup_order(read), issue_refund(irreversible)
  }
  start -> support
  support ~> orders.lookup_order
  support -> gate refund_ok "Agent lead approves" -> support ~> orders.issue_refund
  refund_ok -> end escalated "Lead takes over" : rejected
  support -> end returned
  support -> end escalated
```

| Token | Means | | Keyword | Means |
| --- | --- | --- | --- | --- |
| `->` | sequence | | `on` | the model it uses |
| `=>` | delegate | | `env` | opens a runtime environment |
| `=>>` | delegate, no return | | `env third-party` | someone else's system |
| `~>` | invoke | | `start <trigger>` | human, a2a, mcp, parent, schedule, event, api |
| `..>` | read / write | | `end <outcome>` | returned, artifact, handoff, escalated, failed, silent |
| `=>[3]` | fan out to three | | `gate … by=` | human (default), code, model |
| `=>[context=brief]` | pass on only the task (or `full`) | | `untrusted=true` | outsiders' text gets in here |
| `loop max=30 budget=$5` | repeat, up to these limits | | `reads`, `writes` | the stores and documents it uses |

The text parses one-to-one into a **JSON model**, which is the source of truth. Layout positions are optional, so an agent can emit a model with no coordinates and let the renderer lay it out.

<details>
<summary><b>The same support agent as JSON (shortened)</b></summary>

```json
{
  "amn": "0.2",
  "meta": { "title": "Support agent" },
  "elements": [
    { "id": "main", "kind": "model", "label": "General model" },
    { "id": "start", "kind": "start", "label": "Customer writes", "trigger": "human", "channel": "chat", "untrusted": true },
    { "id": "host", "kind": "environment", "label": "Support platform", "env": "vendor-hosted" },
    { "id": "support", "kind": "agent", "label": "Support agent", "in": "host", "model": "main" },
    { "id": "support-policy", "kind": "prompt", "label": "support-policy", "in": "host" },
    { "id": "customer-history", "kind": "store", "label": "customer-history", "in": "host", "scope": "user" },
    { "id": "third-party", "kind": "environment", "trust": "third-party" },
    { "id": "orders", "kind": "mcp-server", "label": "Orders", "in": "third-party" },
    { "id": "orders.issue_refund", "kind": "tool", "label": "issue_refund", "side": "irreversible", "server": "orders", "in": "third-party" },
    { "id": "refund_ok", "kind": "gate", "label": "Agent lead approves" }
  ],
  "connectors": [
    { "from": "support-policy", "to": "support", "kind": "read" },
    { "from": "support", "to": "customer-history", "kind": "read-write" },
    { "from": "start", "to": "support", "kind": "sequence" },
    { "from": "support", "to": "refund_ok", "kind": "sequence" },
    { "from": "refund_ok", "to": "support", "kind": "sequence" },
    { "from": "support", "to": "orders.issue_refund", "kind": "invoke" }
  ]
}
```
</details>

The grammar and more patterns (router with handoffs, model judge loop, coding agent with hooks) are in the [spec](spec/amn-spec-v0.2.md#examples).

## One diagram, plus a run mode

Every AMN document draws as one diagram: the flow from start to end, what each actor calls and reads, where it all runs, and a badge naming each element's model. Write `amn run` and add `step` lines to describe one execution; the viewer then opens on the numbered steps.

## Built for review

The linter has one error (`invalid`: the document is malformed) and eight named warnings. The warnings flag diagrams that are valid but likely to mislead, and they are the checks reviewers care about most:

- **`flow-complete`**: the diagram has a start and an end, and every step can be reached.
- **`gate-reject-path`**: a person's approval gate draws what happens when they say no.
- **`unguarded-write`**: a write or irreversible call into another environment has a gate or a blocking hook before it.
- **`tool-side-effect`**: every tool says whether it reads, writes or is irreversible.
- **`tool-provider`**: every tool says what provides it: built into the harness, an MCP server, an API, or your own code.
- **`model-stated`**: everything that uses a model says which one.
- **`deterministic-no-model`**: a hook, a code gate or anything marked deterministic does not call a model.
- **`loop-limit`**: every loop has a stop condition, a maximum or a budget.

See [the linter](spec/amn-spec-v0.2.md#the-linter) in the spec, and [`docs/model.md`](docs/model.md#6-linter-rules-precisely) for the exact checks.

## Let agents draw themselves

`document-my-process` is a skill that lets any agent turn what it just did, or how it is built, into a single self-contained HTML page drawn in AMN. The page has a diagram of the agent's setup, a clickable list of each step in the run, and a JSON download.

Its guardrails are part of the design: anything the agent guessed rather than saw is marked **inferred** and drawn faded, secrets are redacted before anything is modelled, and long runs collapse into phases. If the agent cannot run code, it falls back to emitting the text syntax in a Markdown block.

The skill works today and needs only Python 3: copy [`skills/document-my-process/`](skills/document-my-process/) into your agent's skills folder (for example `~/.claude/skills/`). Here is the page it made of the session that built this repository:

<p align="center">
  <img alt="An AMN run report page: a lead agent in a cloud sandbox delegates work to four helper agents, passes a code gate and opens a pull request, with a numbered list of twelve run steps beside the diagram" src="docs/assets/viewer-run-view.png" width="100%">
</p>

## Getting started

**Use the icons.** Copy any file from [`icons/`](icons/) into your docs, slides or design tool. Each icon is a self-contained SVG with no CSS and no fonts.

**Draw in your editor.** Import the symbol libraries for [draw.io / diagrams.net, Excalidraw](libraries/) and [Lucid](libraries/lucid/).

**Read the spec.** [`spec/amn-spec-v0.2.md`](spec/amn-spec-v0.2.md) fits the whole notation on a few pages. [`docs/model.md`](docs/model.md) pins down the JSON model and how text maps onto it.

**Write, check and render diagrams.** Both reference implementations have no runtime dependencies:

```bash
git clone https://github.com/joebaldwin95/AMN.git
cd AMN

# JavaScript (Node 18+)
node packages/js/src/cli.js lint conformance/valid/08-code-review.amn          # one error and eight named warnings
node packages/js/src/cli.js render conformance/valid/08-code-review.amn -o review.svg
node packages/js/src/cli.js page conformance/valid/08-code-review.amn -o review.html   # interactive viewer, one offline file
node packages/js/src/cli.js mermaid conformance/valid/08-code-review.amn        # Mermaid flowchart for GitHub

# Python (3.9+)
pip install -e packages/python
amn parse conformance/valid/01-support-agent.amn -o support.json
amn lint support.json
amn page support.json -o support.html
```

**Embed the viewer.** [`packages/js/dist/amn.js`](packages/js/dist/amn.js) is one script that defines `<amn-viewer>` (the diagram and run steps, pan and zoom, detail panel, run scrubber, downloads) and `window.AMN` (`parse`, `print`, `lint`, `render`, `toMermaid`).

**Put diagrams in Markdown.** [`docs/mermaid.md`](docs/mermaid.md) shows how AMN maps onto a Mermaid flowchart, which renders on GitHub without any AMN tooling.

**Rebuild the icons, examples and README images.** The original generator is plain Python 3:

```bash
python3 tools/generator/build.py build/reference  # icons and the visual reference page
python3 tools/generator/readme_assets.py            # banner, symbol sheet and connector legend
```

## Repository layout

```text
AMN/
├── spec/                  The AMN language specification (v0.2 draft) and JSON Schema
├── docs/model.md          Normative JSON model and text-syntax mapping, linter rules in detail
├── conformance/           Fixtures with expected JSON and lint results; every implementation must match
├── packages/
│   ├── js/                Parser, printer, linter, auto-layout SVG renderer, <amn-viewer>, Mermaid export, CLI
│   └── python/            Stdlib-only parser, printer, linter, page builder, CLI
├── skills/
│   └── document-my-process/   Working agent skill: draw your own setup or run as an interactive page
├── libraries/             draw.io, Excalidraw and Lucid symbol libraries
├── icons/                 43 standalone SVG icons, one per element and marker
├── examples/              simple/ (the README examples) and rendered/ (every conformance fixture)
├── tools/                 Generators for icons, README images, libraries and skill assets
├── CONTRIBUTING.md        How to propose a new element or change (RFC process)
├── LICENSE                MIT, for code
└── LICENSE-CC-BY-4.0.md   CC BY 4.0, for the spec, icons and examples
```

## Roadmap

- [x] **v0.1 draft**: language spec, icons, JSON Schema, conformance suite, draw.io, Excalidraw and Lucid libraries
- [x] **Tooling**: text-syntax parser (JavaScript and Python), linter, renderer with auto-layout and a key, web viewer, Mermaid export
- [x] **Skill and importer**: `document-my-process` as a working open skill, Open Agent Spec importer (`amn import oas`)
- [x] **v0.2 draft**: the simplicity cut, 17 kinds, 4 connectors, one diagram, named lint rules
- [x] **Agent patterns**: untrusted input, context passed on a delegate, loop limits, and two starter templates
- [ ] **v0.5 community**: a Mermaid plugin so `amn` code blocks render natively, a gallery of real systems
- [ ] **v1.0**: frozen core after feedback from at least three teams using AMN on real systems

### Open questions we'd love input on

- Which kinds that v0.2 cut deserve to come back as a distinct symbol (for example memory versus a knowledge base)?
- How much of BPMN's event set (timers, signals, compensation) does v1 need?
- How precise should a model be: a model family ("large model") or an exact version?
- Which A2A and agent-protocol details belong in the core?

[Start a discussion](../../discussions) or [open an RFC](CONTRIBUTING.md).

## How AMN relates to other work

AMN borrows before it invents. Readers who know BPMN or UML should feel at home.

| | What it covers | How AMN relates |
| --- | --- | --- |
| **BPMN** | Business process flow | AMN reuses its events, decisions and token semantics for the flow |
| **UML** | Software structure and deployment | AMN reuses its deployment idea for environments |
| **HAWD** | Agent and human-checkpoint symbols | AMN adds MCP servers, skills, stores, hooks, environments and models |
| **BPMN-for-agents research** | Agent tasks inside BPMN processes | AMN adds where things run, which model, and who provides each tool |
| **ACDL** | What sits in a context window | AMN does not draw context windows; ACDL covers them well |
| **Open Agent Spec** | JSON description of agents, no visuals | A natural input: an importer can render it as AMN |

AMN is not an orchestration runtime and does not replace tracing formats like OpenTelemetry. It describes systems so people and agents can reason about them.

## Contributing

AMN is meant to be shaped in the open. Good first contributions:

- **Try it on your system.** Draw an agent you've built and tell us where the notation fell short.
- **Propose an element or change** through an [RFC](CONTRIBUTING.md#proposing-a-new-element-or-change). A proposal needs a use case, a symbol sketch, and examples from two frameworks.
- **Write an importer** for your framework (LangGraph, CrewAI, the Claude Agent SDK and others).
- **Improve the icons and examples**, or add one to the gallery.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the full process.

## License

- The **specification, icons and example diagrams** are licensed under [CC BY 4.0](LICENSE-CC-BY-4.0.md). Use them anywhere, including commercially, with attribution.
- The **code** in `packages/`, `tools/` and `skills/` is licensed under the [MIT License](LICENSE).

<p align="center"><sub>AMN is an independent open project. BPMN and UML are standards of the Object Management Group; AMN is not affiliated with or endorsed by the OMG.</sub></p>
