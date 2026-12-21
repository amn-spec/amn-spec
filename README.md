<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.svg">
    <img alt="AMN, Agent Modelling Notation: an open visual language for agentic AI systems" src="docs/assets/banner-light.svg" width="100%">
  </picture>
</p>

<p align="center">
  <a href="spec/amn-spec-v0.1.md"><img alt="Spec: v0.1 draft" src="https://img.shields.io/badge/spec-v0.1%20draft-b8f5d0?style=flat-square&labelColor=111111"></a>
  <a href="icons/"><img alt="Icons: 51 SVG" src="https://img.shields.io/badge/icons-51%20SVG-b8f5d0?style=flat-square&labelColor=111111"></a>
  <a href="LICENSE-CC-BY-4.0.md"><img alt="Spec and icons: CC BY 4.0" src="https://img.shields.io/badge/spec%20%2B%20icons-CC%20BY%204.0-111111?style=flat-square"></a>
  <a href="LICENSE"><img alt="Code: MIT" src="https://img.shields.io/badge/code-MIT-111111?style=flat-square"></a>
  <a href="CONTRIBUTING.md"><img alt="RFCs welcome" src="https://img.shields.io/badge/RFCs-welcome-111111?style=flat-square"></a>
</p>

<p align="center">
  <a href="spec/amn-spec-v0.1.md"><b>Read the spec</b></a> ·
  <a href="#the-symbols">Symbols</a> ·
  <a href="#start-simple">Examples</a> ·
  <a href="#write-it-as-text">Text syntax</a> ·
  <a href="#let-agents-draw-themselves">Self-documenting agents</a> ·
  <a href="#roadmap">Roadmap</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

---

**AMN (Agent Modelling Notation)** is an open notation for drawing agentic AI systems: who the agents are, what they can call, what context they carry, where they run, which models they use, and where humans step in.

It does for agent workflows what BPMN did for business processes and UML did for software structure. AMN has a small symbol set you can sketch on a whiteboard, a JSON format that tools and agents can read and write, and a skill that lets an agent draw its own process.

> [!NOTE]
> AMN is a **v0.1 draft**. The symbols, spec, icons, reference parser, linter, renderer, viewer and `document-my-process` skill all work today, and everything may still change. Now is the best time to shape it: [open an RFC](CONTRIBUTING.md).

## Why AMN?

Agent systems are being built faster than anyone can describe them. Every design review, security audit and incident review starts with someone re-drawing the system on a whiteboard, in boxes and arrows nobody else shares.

| The problem | What AMN does about it |
| --- | --- |
| **Every diagram is bespoke.** Each team and framework draws agents its own way. | One vocabulary with a fixed meaning for each shape and line, under an open licence. |
| **Existing notations miss the new parts.** BPMN and UML have no symbol for a subagent, an MCP server, a skill or a context window. | First-class symbols for subagents, MCP servers, skills, few-shot examples, memory, runtime environments and models. AMN borrows from BPMN and UML wherever the meaning is the same. |
| **Risk is invisible.** Irreversible actions, trust boundaries and human approvals rarely make it onto the picture. | Trust boundaries, environments, approvals, guardrails and side effects are core elements, and validity rules flag risky boundary crossings. |
| **Agents cannot explain themselves visually.** | A compact text syntax an LLM can write reliably, and a skill that turns an agent's own run into an interactive page. |
| **Diagrams drift from reality.** | The JSON model is the source of truth, so diagrams can be generated from code and traces instead of redrawn. |

## Start simple

Five small diagrams, each with its AMN text. Every rendered diagram ends with a **key** that explains exactly the symbols it uses, so you can read one without learning the notation first.

**1. An agent with two tools.** A person asks, the agent calls a read-only search tool that is built into its harness and a send tool on a local MCP server, and returns an answer. Every tool says where it comes from. The badge on the agent and the dashed line to the model layer both say which model it runs on.

```text
amn flow "An agent with two tools"
  models { model main "General model" }
  start human "User asks" via chat
  agent helper "Helper agent" on main
  tool search "Web search" side=read provider=builtin
  mcp mail "Email server" transport=stdio tools send(write)
  start -> helper
  helper ~> search
  helper ~> mail.send
  helper -> end returned "Answer"
```

<p align="center"><img alt="An agent with two tools, drawn in AMN, with its key" src="examples/simple/1-agent-with-tools.svg" width="80%"></p>

**2. A lead agent with two subagents.** `=>` is a delegate: the lead waits for both results. The dashed borders mark subagents, and the two models show that the lead and the subagents run on different ones.

```text
amn flow "A lead agent with two subagents"
  models { model big "Large model"; model fast "Fast model" }
  start human "User asks" via chat
  orchestrator lead "Research lead" on big
  subagent web "Web researcher", docs "Docs researcher" on fast
  start -> lead
  lead =>[2, parallel] web, docs
  lead -> end artifact "Report"
```

<p align="center"><img alt="A lead agent delegating to two subagents in parallel, drawn in AMN, with its key" src="examples/simple/2-delegate-to-subagents.svg" width="70%"></p>

**3. Ask a person before an irreversible action.** The refund tool calls a payments provider's API behind a trust boundary and cannot be undone, so a person approves first. The gate mark shows where the call leaves the agent's control; the linter (rule W8) warns if no approval or guardrail comes before such a call.

```text
amn flow "Ask a person before an irreversible action"
  models { model main "General model" }
  start human "Customer asks for a refund" via chat
  agent support "Support agent" on main
  approval ok "Team lead approves"
  boundary third-party {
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

**4. Show where it runs.** Environments are containers. This nightly job runs in a throwaway sandbox with limited network access and opens a pull request.

```text
amn flow "A coding agent in a sandbox"
  models { model main "Coding model" }
  start schedule "Every night"
  env sandbox box "Sandbox VM" egress=allowlist lifetime=ephemeral {
    agent coder "Coding agent" on main reads prompt:policy
    exec shell "Shell" side=write
  }
  start -> coder
  coder ~> shell
  coder -> end artifact "Pull request"
```

<p align="center"><img alt="A scheduled coding agent inside a sandbox environment, drawn in AMN, with its key" src="examples/simple/4-where-it-runs.svg" width="70%"></p>

**5. Hooks, and where tools come from.** A hook is a script the harness runs at a fixed point, here before every tool call, and it can block the call. Because it is code and not a model, it carries the solid **deterministic** square on its corner: it behaves the same way every time, which is the point of putting a rule in a hook rather than in a prompt. The tools show the three places a tool can live: built into the harness (Bash), a local MCP server over stdio (Git), and a remote MCP server over HTTP (the issue tracker).

```text
amn flow "A coding agent with a hook, and where its tools come from"
  models { model main "Coding model" }
  start human "Developer asks" via cli
  env developer-machine laptop "Developer laptop" {
    agent coder "Coding agent" on main
    tool bash "Bash" side=write provider=builtin
    mcp git "Git server" transport=stdio tools commit(write)
    hook nopush "Block force push" at coder event=pre-tool matcher="Bash(git push --force*)" effect=block
  }
  boundary third-party {
    mcp tracker "Issue tracker" transport=http tools search_issues(read)
  }
  start -> coder
  coder ~> bash
  coder ~> git.commit
  coder ~> tracker.search_issues
  coder -> end returned "Done"
```

<p align="center"><img alt="A coding agent with a hook that blocks force pushes, a built-in Bash tool, a local Git MCP server and a remote issue tracker MCP server, drawn in AMN, with its key" src="examples/simple/5-hooks-and-tool-providers.svg" width="80%"></p>

## See it in action

A code review agent, drawn in AMN. Two triggers lead through an injection scan to a review lead. The lead fans out to three reviewers in parallel inside a sandbox, an evaluator on a separate judge model scores their findings, and the verdict routes to one of three outcomes. The model layer along the bottom shows which agent runs on which model.

<p align="center">
  <img alt="A code review agent in AMN: webhook and chat triggers, an injection scan, a review lead delegating to three parallel reviewers in a sandbox, a judge evaluator, and a verdict routing to request changes, approve or escalate, with a model layer underneath" src="examples/rendered/08-code-review.svg" width="100%">
</p>

<details>
<summary><b>Another example: an insurance claim processing agent</b></summary>
<br>

Three ways in (an app, an email and a broker's agent over A2A), PII redaction before anything else, three specialists in parallel, and a payments API that is irreversible and sits behind a trust boundary. A claims handler approves anything the rules cannot, with a 48-hour timer that escalates. One model runs on local weights inside the insurer's own environment, which AMN shows by drawing it inside the environment container.

<p align="center">
  <img alt="An insurance claim processing agent in AMN, self-hosted, with three triggers, parallel specialists, an approval gate with a timer, and a mix of vendor and local models" src="examples/rendered/09-insurance-claims.svg" width="100%">
</p>
</details>

### What a reader picks up without reading a label

- **Shape tells you the family.** Rounded rectangles reason, hexagons get called, documents and cylinders hold context, diamonds and octagons control the flow.
- **The circle tells you how a run starts and ends.** A thin border is a start, a thick border is an end, and the marker inside shows whether a person, another agent, a schedule or a webhook triggered it.
- **Containers tell you where it runs.** A sandbox, a developer's laptop and a vendor's cloud each look different, and every environment is also a trust boundary.
- **The bottom band tells you which models run what.** Multi-model systems are visible at a glance.
- **Everything works in greyscale.** Colour is optional and never carries meaning.

## The symbols

AMN has **35 core elements in eight families**, plus start, wait and end markers. The outline names the family and the glyph inside names the kind.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/symbols-dark.svg">
    <img alt="The AMN symbol set: actors, capabilities, context, control, start events, waits and errors, end events, environments, boundaries and models" src="docs/assets/symbols-light.svg" width="100%">
  </picture>
</p>

Every icon is a standalone SVG in [`icons/`](icons/) on a 48-unit grid, outline only, and drawn in `currentColor`. They take on your text colour in light and dark themes, so you can drop them into slides, docs or a design tool as they are.

### Connectors

Line style carries the relation and the arrowhead carries direction, so connectors stay readable without colour.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/connectors-dark.svg">
    <img alt="The nine AMN connectors: sequence, delegate, handoff, return, invoke, read or write, message, produces and runs on" src="docs/assets/connectors-light.svg" width="100%">
  </picture>
</p>

**Delegate or handoff?** Delegate means the caller waits and gets a result back. Handoff means control leaves for good. Mixing them up is the most common mistake in agent diagrams, so AMN gives them different arrowheads.

## Write it as text

Every AMN diagram has a canonical text form. It diffs cleanly in Git, fits in a Markdown code block, and is compact enough for an LLM to write reliably. Here is a support agent that looks up orders and asks a person before issuing refunds:

```text
amn structure
  models { model main "General model" }
  start human "Customer writes" via chat
  env vendor-hosted host "Support platform" {
    agent support "Support agent" on main
      reads prompt:support-policy, fewshot:good-replies
      readwrites memory:customer-history scope=user
  }
  boundary third-party {
    mcp orders "Orders" tools lookup_order(read), issue_refund(irreversible)
  }
  start -> support
  support ~> orders.lookup_order
  support -> approval refund_ok "Agent lead approves" -> support ~> orders.issue_refund
  refund_ok -> end escalated "Lead takes over" : rejected
  support -> end returned
  support -> end escalated
```

| Token | Means | | Keyword | Means |
| --- | --- | --- | --- | --- |
| `->` | sequence | | `on` | runs on a model |
| `=>` | delegate | | `env` | opens a runtime environment |
| `=>>` | handoff | | `boundary` | opens a trust boundary |
| `~>` | invoke | | `start <trigger>` | human, a2a, mcp, parent, schedule, event, api |
| `..>` | read / write | | `end <outcome>` | returned, artifact, handoff, escalated, failed, silent |
| `-->` | message | | `=>[3, parallel]` | fan out to three at once |

The text parses one-to-one into a **JSON model**, which is the source of truth. Layout positions are optional, so an agent can emit a model with no coordinates and let the renderer lay it out.

<details>
<summary><b>The same idea as JSON</b></summary>

```json
{
  "amn": "0.1",
  "meta": { "title": "Code review system", "generatedBy": "human" },
  "elements": [
    { "id": "start", "kind": "start", "trigger": "human", "channel": "chat" },
    { "id": "cloud", "kind": "environment", "env": "vendor-hosted", "label": "Vendor platform" },
    { "id": "box", "kind": "environment", "env": "sandbox", "in": "cloud", "isolation": "microVM", "egress": "allowlist" },
    { "id": "big", "kind": "model", "label": "Large model", "hosting": "vendor-api" },
    { "id": "fast", "kind": "model", "label": "Fast model", "hosting": "vendor-api" },
    { "id": "lead", "kind": "orchestrator", "label": "Review lead", "in": "cloud" },
    { "id": "sec", "kind": "subagent", "label": "Security check", "parent": "lead", "in": "box" },
    { "id": "tp", "kind": "trust-boundary", "level": "third-party" },
    { "id": "gh", "kind": "mcp-server", "label": "GitHub", "in": "tp" },
    { "id": "skill", "kind": "skill", "label": "code-review" },
    { "id": "ok", "kind": "approval", "approver": "developer" },
    { "id": "end", "kind": "end", "outcome": "artifact" },
    { "id": "back", "kind": "end", "outcome": "returned", "label": "Changes requested" }
  ],
  "connectors": [
    { "from": "start", "to": "lead", "kind": "sequence" },
    { "from": "lead", "to": "sec", "kind": "delegate", "cardinality": 1 },
    { "from": "sec", "to": "gh", "kind": "invoke" },
    { "from": "skill", "to": "lead", "kind": "read" },
    { "from": "lead", "to": "big", "kind": "runs-on" },
    { "from": "sec", "to": "fast", "kind": "runs-on" },
    { "from": "lead", "to": "ok", "kind": "sequence" },
    { "from": "ok", "to": "end", "kind": "sequence", "label": "approved" },
    { "from": "ok", "to": "back", "kind": "sequence", "label": "rejected" }
  ],
  "views": [ { "type": "structure" }, { "type": "flow" }, { "type": "deployment", "modelLayer": true } ]
}
```
</details>

The full grammar (EBNF) and the six common agent patterns (single agent, prompt chain, router, evaluator loop, A2A call, scheduled sandbox job) are in the [spec](spec/amn-spec-v0.1.md#examples-common-agent-patterns).

## One model, five views

The same JSON file can be shown as any of five views, each answering one question.

| View | Answers | Closest existing notation |
| --- | --- | --- |
| **Structure** | What exists and what can call what? | UML component diagram |
| **Flow** | In what order does work happen, and where does it branch? | BPMN process diagram |
| **Run** | What happened in this one execution? | UML sequence diagram |
| **Context** | What was in this actor's context window? | None (new) |
| **Deployment** | Where does each part run, and on which models? | UML deployment diagram |

## Built for review

AMN defines twelve well-formedness rules that a linter reports by ID. Errors make a diagram invalid. Warnings flag diagrams that are valid but likely to mislead, and they are the checks security reviewers care about most:

- **W8**: a call that crosses a trust boundary toward a tool that writes or cannot be undone must pass a guardrail or approval.
- **W9**: every tool states its side effects: read, write or irreversible.
- **W10**: every element that reasons says which model it runs on.
- **W11**: every loop has a stop condition or a maximum.
- **W12**: an element the agent only *inferred* cannot be the only thing standing before an irreversible action.
- **W13**: a hook, or anything marked deterministic, does not run on a model.
- **W14**: every tool says what provides it: built into the harness, an MCP server, an API, or your own code.

See [well-formedness rules](spec/amn-spec-v0.1.md#well-formedness-rules) for all twelve.

## Let agents draw themselves

`document-my-process` is a skill that lets any agent turn what it just did, or how it is built, into a single self-contained HTML page drawn in AMN. The page has a structure view of the agent's setup, a clickable run view of each step, and a JSON download you can edit in draw.io or Excalidraw.

Its guardrails are part of the design: every element is tagged **observed** or **inferred**, secrets are redacted before anything is modelled, and long runs collapse into phases. If the agent cannot run code, it falls back to emitting the text syntax in a Markdown block.

The skill works today and needs only Python 3: copy [`skills/document-my-process/`](skills/document-my-process/) into your agent's skills folder (for example `~/.claude/skills/`). Here is the page it made of the session that built this repository:

<p align="center">
  <img alt="An AMN run report page: a lead agent in a cloud sandbox fans work out to four subagents in parallel, passes a test gate and opens a pull request, with a numbered list of twelve run steps beside the diagram" src="docs/assets/viewer-run-view.png" width="100%">
</p>

## Getting started

**Use the icons.** Copy any file from [`icons/`](icons/) into your docs, slides or design tool. Each icon is a self-contained SVG with no CSS and no fonts.

**Draw in your editor.** Import the symbol libraries for [draw.io / diagrams.net, Excalidraw](libraries/) and [Lucid](libraries/lucid/).

**Read the spec.** [`spec/amn-spec-v0.1.md`](spec/amn-spec-v0.1.md) has a nine-step language guide that builds a diagram from nothing, then the full reference. [`docs/model.md`](docs/model.md) pins down the JSON model and how text maps onto it.

**Write, check and render diagrams.** Both reference implementations have no runtime dependencies:

```bash
git clone https://github.com/joebaldwin95/AMN.git
cd AMN

# JavaScript (Node 18+)
node packages/js/src/cli.js lint conformance/valid/08-code-review.amn          # W1-W14 well-formedness rules
node packages/js/src/cli.js render conformance/valid/08-code-review.amn -o review.svg
node packages/js/src/cli.js page conformance/valid/08-code-review.amn -o review.html   # interactive viewer, one offline file
node packages/js/src/cli.js mermaid conformance/valid/08-code-review.amn        # Mermaid flowchart for GitHub

# Python (3.9+)
pip install -e packages/python
amn parse conformance/valid/01-support-agent.amn -o support.json
amn lint support.json
amn page support.json -o support.html
```

**Embed the viewer.** [`packages/js/dist/amn.js`](packages/js/dist/amn.js) is one script that defines `<amn-viewer>` (flow, structure, deployment, run and context views, pan and zoom, detail panel, run scrubber, downloads) and `window.AMN` (`parse`, `print`, `lint`, `render`, `toMermaid`).

**Put diagrams in Markdown.** [`docs/mermaid.md`](docs/mermaid.md) shows how AMN maps onto a Mermaid flowchart, which renders on GitHub without any AMN tooling.

**Rebuild the icons, examples and README images.** The original generator is plain Python 3:

```bash
python3 tools/generator/build.py build/reference  # icons, example diagrams and the visual reference page
python3 tools/generator/readme_assets.py            # banner, symbol sheet and connector legend
```

## Repository layout

```text
AMN/
├── spec/                  The AMN language specification (v0.1 draft) and JSON Schema
├── docs/model.md          Normative JSON model and text-syntax mapping, linter rules in detail
├── conformance/           Fixtures with expected JSON and lint results; every implementation must match
├── packages/
│   ├── js/                Parser, printer, linter, auto-layout SVG renderer, <amn-viewer>, Mermaid export, CLI
│   └── python/            Stdlib-only parser, printer, linter, page builder, CLI
├── skills/
│   └── document-my-process/   Working agent skill: draw your own setup or run as an interactive page
├── libraries/             draw.io, Excalidraw and Lucid symbol libraries
├── icons/                 51 standalone SVG icons, one per element and marker
├── examples/              simple/ (the README examples) and rendered/ (every conformance fixture)
├── tools/                 Generators for icons, README images, libraries and skill assets
├── CONTRIBUTING.md        How to propose a new element or change (RFC process)
├── LICENSE                MIT, for code
└── LICENSE-CC-BY-4.0.md   CC BY 4.0, for the spec, icons and examples
```

## Roadmap

- [x] **v0.1 draft**: language spec, 51 SVG icons, worked examples, generator
- [x] **v0.1**: JSON Schema, conformance suite, draw.io, Excalidraw and Lucid libraries, eleven worked examples
- [x] **v0.2 tooling**: text-syntax parser (JavaScript and Python), linter, renderer with auto-layout, web viewer, Mermaid export
- [x] **v0.3 skill**: `document-my-process` as a working open skill
- [x] **v0.3 importer**: Open Agent Spec (`amn import oas`)
- [ ] **v0.5 community**: a Mermaid plugin so `amn` code blocks render natively, framework profiles, a gallery of real systems
- [ ] **v1.0**: frozen core after feedback from at least three teams using AMN on real systems

### Open questions we'd love input on

- Should **delegate** and **handoff** stay separate connectors, or become one connector with a `returns` flag?
- How much of BPMN's event set (timers, signals, compensation) does v1 need?
- Is the **context view** worth a full view, or a detail panel in the viewer?
- How precise should the model layer be: a model family ("large model") or an exact version?
- Which A2A and agent-protocol details belong in the core, and which in a profile?

[Start a discussion](../../discussions) or [open an RFC](CONTRIBUTING.md).

## How AMN relates to other work

AMN borrows before it invents. Readers who know BPMN or UML should feel at home.

| | What it covers | How AMN relates |
| --- | --- | --- |
| **BPMN** | Business process flow | AMN reuses its gateways, events and token semantics for the flow view |
| **UML** | Software structure and deployment | AMN reuses its composition, dependency and deployment ideas for the structure and deployment views |
| **HAWD** | Agent and human-checkpoint symbols | AMN adds MCP servers, subagents, skills, memory, environments and models |
| **BPMN-for-agents research** | Agent tasks inside BPMN processes | AMN adds structure, context, run and deployment views alongside flow |
| **ACDL** | What sits in a context window | AMN's context view covers the same ground and aims to align with it |
| **Open Agent Spec** | JSON description of agents, no visuals | A natural input: an importer can render it as AMN |

AMN is not an orchestration runtime and does not replace tracing formats like OpenTelemetry. It describes systems so people and agents can reason about them.

## Contributing

AMN is meant to be shaped in the open. Good first contributions:

- **Try it on your system.** Draw an agent you've built and tell us where the notation fell short.
- **Propose an element or change** through an [RFC](CONTRIBUTING.md#proposing-a-new-element-or-change). A proposal needs a use case, a symbol sketch, and examples from two frameworks.
- **Build a profile** for your framework or protocol (MCP, A2A, LangGraph and others) without touching the core.
- **Improve the icons and examples**, or add one to the gallery.

See [CONTRIBUTING.md](CONTRIBUTING.md) for the full process.

## License

- The **specification, icons and example diagrams** are licensed under [CC BY 4.0](LICENSE-CC-BY-4.0.md). Use them anywhere, including commercially, with attribution.
- The **code** in `packages/`, `tools/` and `skills/` is licensed under the [MIT License](LICENSE).

<p align="center"><sub>AMN is an independent open project. BPMN and UML are standards of the Object Management Group; AMN is not affiliated with or endorsed by the OMG.</sub></p>
