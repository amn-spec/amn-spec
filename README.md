<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/banner-dark.svg">
    <img alt="AMN, Agent Modelling Notation: an open visual language for agentic AI systems" src="docs/assets/banner-light.svg" width="100%">
  </picture>
</p>

<p align="center">
  <a href="spec/amn-spec-v0.2.md"><img alt="Spec: v0.2 draft" src="https://img.shields.io/badge/spec-v0.2%20draft-b8f5d0?style=flat-square&labelColor=111111"></a>
  <a href="icons/"><img alt="Icons: 44 SVG" src="https://img.shields.io/badge/icons-44%20SVG-b8f5d0?style=flat-square&labelColor=111111"></a>
  <a href="LICENSE-CC-BY-4.0.md"><img alt="Spec and icons: CC BY 4.0" src="https://img.shields.io/badge/spec%20%2B%20icons-CC%20BY%204.0-111111?style=flat-square"></a>
  <a href="LICENSE"><img alt="Code: MIT" src="https://img.shields.io/badge/code-MIT-111111?style=flat-square"></a>
  <a href="CONTRIBUTING.md"><img alt="RFCs welcome" src="https://img.shields.io/badge/RFCs-welcome-111111?style=flat-square"></a>
</p>

<p align="center">
  <a href="https://amn-spec.org"><b>Website</b></a> ·
  <a href="https://amn-spec.org/play">Playground</a> ·
  <a href="#examples">Examples</a> ·
  <a href="#the-symbols">Symbols</a> ·
  <a href="#getting-started">Getting started</a> ·
  <a href="spec/amn-spec-v0.2.md">Spec</a> ·
  <a href="CONTRIBUTING.md">Contribute</a>
</p>

---

**AMN (Agent Modelling Notation)** is an open notation for drawing agentic AI systems: **boxes and arrows, plus six facts you must state**, with a key on every diagram and a linter that checks the facts.

1. How a run starts
2. How it ends
3. Which model each step uses
4. Where each agent runs
5. What each tool does, and who provides it
6. Where something must say yes

You can sketch AMN on a whiteboard, write it as text, or have an agent draw its own process.

> [!NOTE]
> AMN is a **v0.2 draft**. Everything here works today, and anything may still change. [Open an RFC](CONTRIBUTING.md) to shape it.

## Why AMN?

- **One shared vocabulary.** Every team draws agents its own way. AMN gives each shape and line a fixed meaning.
- **The parts other notations miss.** Models, MCP servers, skills, hooks, stores and runtime environments all have symbols.
- **Visible risk.** Irreversible actions, untrusted input, third-party systems and approvals are on the diagram, and the linter flags an unguarded write into another environment.
- **Diagrams that keep up.** The source is text or JSON, so diagrams can be diffed and generated.

## Examples

**1. An agent with two tools.** The badge on the agent names its model, and the lines under its name say what it **gets**, **does** and **gives**. The warning triangle marks **untrusted input**: a web page can say anything, including instructions meant to mislead the agent.

```text
amn "An agent with two tools"
  models { model main "General model" }
  start human "User asks" via chat
  env self-hosted server "Your server" {
    agent helper "Helper agent" on main does="Decides whether to search, then writes the answer"
    tool search "Web search" side=read provider=builtin untrusted=true
    mcp mail "Email server" transport=stdio tools send(write)
  }
  start -> helper
  helper ~> search
  helper ~> mail.send
  helper -> end returned "Answer"
```

<p align="center"><img alt="An agent with two tools, drawn in AMN, with its key" src="examples/simple/1-agent-with-tools.svg" width="80%"></p>

**2. A lead agent with two helpers.** `=>` delegates a task and expects a result. The numbers show the intended order: both helpers work at the same time (1), then the lead writes the report itself (2). `context=brief` means each helper sees only its task. Dashed borders mark agents run by another agent.

```text
amn "A lead agent with two helpers"
  models { model big "Large model"; model fast "Fast model" }
  start human "User asks" via chat
  env self-hosted server "Your server" {
    agent lead "Research lead" on big
      gets="the question"
      does="Splits it up, then weighs the findings"
    agent web "Web researcher" on fast
      gets="a brief"
      does="Finds and compares public sources"
      gives="findings, with links"
    agent docs "Docs researcher" on fast
      gets="a brief"
      does="Finds what your own documents say"
      gives="findings, with page numbers"
  }
  start -> lead
  lead =>[context=brief, order=1] web, docs
  lead ->[order=2] end artifact "Report" gives="the answer, with sources"
```

<p align="center"><img alt="A lead agent delegating to two helper agents, drawn in AMN, with its key" src="examples/simple/2-delegate-to-helpers.svg" width="70%"></p>

**3. Ask a person before an irreversible action.** The refund cannot be undone, so a person approves it at a gate. Without the gate, the linter warns `unguarded-write`.

```text
amn "Ask a person before an irreversible action"
  models { model main "General model" }
  start human "Customer asks for a refund" via chat untrusted=true
  env self-hosted server "Your server" {
    agent support "Support agent" on main
      gets="the refund request"
      does="Judges whether the refund is fair"
      gives="the amount and the reason"
  }
  gate ok "Team lead approves"
  env third-party {
    system pay "Payments provider"
    tool refund "Issue refund" side=irreversible provider=api system=pay
  }
  start -> support -> ok
  ok -> support : approved
  ok -> end escalated "Lead takes over" : rejected
  support ~> refund
  support -> end returned "Refund confirmed" gives="amount and date"
```

<p align="center"><img alt="A support agent that needs a team lead's approval before an irreversible refund, drawn in AMN, with its key" src="examples/simple/3-approval-before-irreversible.svg" width="80%"></p>

<details>
<summary><b>Four more small examples</b>: where it runs, hooks, a shared task list, a long job</summary>

**4. Show where it runs.** A nightly job in a throwaway sandbox that can reach only two approved sites (`egress=allowlist`). The loop badge shows when the agent must stop: after 30 rounds or $5, whichever comes first. ([text](examples/simple/4-where-it-runs.amn))

<p align="center"><img alt="A scheduled coding agent inside a sandbox environment, drawn in AMN, with its key" src="examples/simple/4-where-it-runs.svg" width="70%"></p>

**5. Hooks, and where tools come from.** A hook is code the harness runs at a fixed point; this one blocks force pushes. The solid square marks it as **deterministic**: plain code, not a model. The tools are built in (Bash), on a local MCP server (Git) and on a remote one (the issue tracker). ([text](examples/simple/5-hooks-and-tool-providers.amn))

<p align="center"><img alt="A coding agent with a hook that blocks force pushes, a built-in Bash tool, a local Git MCP server and a remote issue tracker MCP server, drawn in AMN, with its key" src="examples/simple/5-hooks-and-tool-providers.svg" width="80%"></p>

**6. Template: a team working from one shared list.** The lead writes tasks to a store. Three workers take tasks from it until none are left, and never message each other. ([text](examples/simple/6-team-on-a-shared-list.amn))

<p align="center"><img alt="A team lead that writes tasks to a shared list and starts three workers that read and update it, all through one built-in tool, drawn in AMN, with its key" src="examples/simple/6-team-on-a-shared-list.svg" width="80%"></p>

**7. Template: a long job, one session at a time.** For jobs that outlast one context window. A setup session writes a plan and hands over for good (`=>>`). Each work session starts fresh, reads the plan, does one piece and records its progress. ([text](examples/simple/7-long-job-across-sessions.amn))

<p align="center"><img alt="A setup session that writes a plan to a store and hands over to repeated work sessions that read and update it, both through a file tool, drawn in AMN, with its key" src="examples/simple/7-long-job-across-sessions.svg" width="80%"></p>

</details>

### A real system: Claude Code fixing a GitHub issue

A developer types `/fix-issue 1234`. Claude Code reads the issue, sends a subagent to find the cause, and proposes a plan. Once the plan is approved, it edits, tests, and has a second subagent review the diff.

Three hooks protect `.env` files, format edits and stop it finishing while tests fail. The issue text is marked untrusted, and the pull request waits for the developer's yes. The skill, hooks and reviewer are things a team adds, not Claude Code defaults. ([text](conformance/valid/15-claude-code.amn))

Any AMN diagram can be drawn in two views. Both come from the same source and state the same facts.

**Exploded view** (the default): every skill, tool, store and hook has its own shape, with a line to each.

<p align="center">
  <img alt="Exploded view. Claude Code on a developer laptop, drawn in AMN: a slash command starts it, it reads CLAUDE.md, a skill and its memory, delegates to an Explore subagent and a code reviewer subagent, has three hooks, and needs the developer's approval for its plan and for opening a pull request through the GitHub MCP server" src="examples/rendered/15-claude-code.svg" width="100%">
</p>

**Collapsed view**: each agent lists its own prompts, skills, tools, stores and hooks inside its box, so there are fewer lines to follow. It suits big diagrams.

<p align="center">
  <img alt="Collapsed view of the same Claude Code diagram: the skills, tools, stores and hooks are rows inside each agent's box, while the approval gates, the GitHub MCP server and other systems keep their own shapes" src="examples/rendered/15-claude-code-collapsed.svg" width="100%">
</p>

Choose with `--view exploded` or `--view collapsed` on the [command line](#getting-started), or with the **Collapse** button in the [playground](https://amn-spec.org/play).

More full-size systems: [six Claude SDK agents run in order by a Python script](examples/rendered/16-sdk-pipeline.svg), [code review agent](examples/rendered/08-code-review.svg), [insurance claims agent](examples/rendered/09-insurance-claims.svg), [Agentforce missing-order agent](examples/rendered/17-agentforce-support.svg), and the [full gallery](https://amn-spec.org/examples/).

## The symbols

AMN has **18 kinds of element in seven families**, plus start and end markers. The outline names the family and the glyph inside names the kind. Colour never carries meaning, so everything works in greyscale.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/symbols-dark.svg">
    <img alt="The AMN symbol set: actors, capabilities, context, control, start events, end events, environments and models" src="docs/assets/symbols-light.svg" width="100%">
  </picture>
</p>

### Connectors

Line style carries the relation and the arrowhead carries direction.

<p align="center">
  <picture>
    <source media="(prefers-color-scheme: dark)" srcset="docs/assets/connectors-dark.svg">
    <img alt="The AMN connectors: sequence, delegate, delegate with no return, invoke, and read or write" src="docs/assets/connectors-light.svg" width="100%">
  </picture>
</p>

**Tool or direct line?** An agent acts on the outside world only through tools, built in or not. A direct line into an agent means context it was given, such as a prompt.

**Delegate or handoff?** `=>` means the caller gets a result back. `=>>` means control leaves for good.

## Text syntax

| Token | Means | | Keyword | Means |
| --- | --- | --- | --- | --- |
| `->` | sequence | | `on` | the model it uses |
| `=>` | delegate | | `env` | opens a runtime environment |
| `=>>` | delegate, no return | | `env third-party` | someone else's system |
| `~>` | invoke | | `start <trigger>` | human, a2a, mcp, parent, schedule, event, api |
| `..>` | read / write | | `end <outcome>` | returned, artifact, handoff, escalated, failed, silent |
| `=>[3]` | fan out to three | | `gate … by=` | human (default), code, model |
| `=>[context=brief]` | pass on only the task (or `full`) | | `untrusted=true` | outsiders' text gets in here |
| `~>[order=1]` | number a call to show order; same number, same time | | | |
| `loop max=30 budget=$5` | repeat, up to these limits | | `reads`, `writes` | on a tool, the stores it reaches; on an agent, `reads` is context it was given |
| `max-turns=20 budget="200k tokens"` | caps on an agent, or on a box for all inside | | `gets=`, `does=`, `gives=` | what an agent takes in, decides and hands on; `gives` on an end too |

The text maps one-to-one onto a **JSON model**, the source of truth. Layout is optional: the renderer does it for you. Add `amn run` and `step` lines to record one execution, and the viewer replays it step by step. See the [grammar](spec/amn-spec-v0.2.md#text-syntax), the [JSON model](docs/model.md), and one example as [text](conformance/valid/01-support-agent.amn) and [JSON](conformance/valid/01-support-agent.json).

## The linter

A malformed document is an error (`invalid`). Twelve warnings flag diagrams that are valid but likely to mislead ([exact checks](docs/model.md#6-linter-rules-precisely)):

| Rule | Checks that |
| --- | --- |
| `flow-complete` | there is a start and an end, and every step can be reached |
| `return-stated` | an end that returns a result says what comes back |
| `gate-reject-path` | a person's approval gate shows what happens on "no" |
| `unguarded-write` | a write or irreversible call into another environment has a gate or blocking hook before it |
| `direct-store-write` | an agent changes a store only by calling a tool |
| `tool-side-effect` | every tool says whether it reads, writes or is irreversible |
| `tool-provider` | every tool says what provides it: the harness, an MCP server, an API or your own code |
| `model-stated` | everything that uses a model says which one |
| `environment-stated` | every agent is in a box that says where it runs |
| `no-internet` | nothing in a box marked "no internet" calls an outside service |
| `deterministic-no-model` | nothing marked deterministic calls a model |
| `loop-limit` | every loop has a stop condition, a maximum or a budget |

## Use it in Claude Code

The [`amn-spec` plugin](plugins/amn-spec/) adds both skills below. Run this in Claude Code (2.1.275 or later):

```text
/plugin install amn-spec --marketplace amn-spec/amn-spec
```

Then ask, for example: "Help me design a refund assistant and draw it in AMN."

## Design with an agent

The [`design-with-amn`](skills/design-with-amn/) skill lets an agent work with you on a system that isn't the agent itself: one you are planning, or one that already runs. It drafts the diagram, asks what it needs to know, marks what is still **assumed**, and hands over the AMN source, an interactive page and a written description. Install it the same way as the skill below.

## Let agents draw themselves

The [`document-my-process`](skills/document-my-process/) skill lets an agent turn its setup, or what it just did, into one self-contained HTML page: a diagram, a clickable list of steps and a JSON download. Anything the agent guessed is marked **assumed**, and secrets are redacted.

It needs only Python 3. Use the plugin above, or copy the folder into your agent's skills folder, for example `~/.claude/skills/`. This is the page it made of the session that built this repository:

<p align="center">
  <img alt="An AMN run report page: a lead agent in a cloud sandbox delegates work to four helper agents, passes a code gate and opens a pull request, with a numbered list of twelve run steps beside the diagram" src="docs/assets/viewer-run-view.png" width="100%">
</p>

## Getting started

**In the browser:** open the [playground](https://amn-spec.org/play). It draws and lints as you type, and exports SVG, draw.io, JSON and Mermaid.

**In your editor:** import the [draw.io, Excalidraw](libraries/) or [Lucid](libraries/lucid/) library, or copy any SVG from [`icons/`](icons/).

**On the command line:** neither implementation has runtime dependencies.

```bash
git clone https://github.com/amn-spec/amn-spec.git
cd amn-spec

# JavaScript (Node 18+)
node packages/js/src/cli.js lint conformance/valid/08-code-review.amn
node packages/js/src/cli.js render conformance/valid/08-code-review.amn -o review.svg
node packages/js/src/cli.js render conformance/valid/15-claude-code.amn --view collapsed -o claude-code.svg   # lists inside agents
node packages/js/src/cli.js page conformance/valid/08-code-review.amn -o review.html   # interactive, offline
node packages/js/src/cli.js mermaid conformance/valid/08-code-review.amn               # renders on GitHub
node packages/js/src/cli.js drawio conformance/valid/08-code-review.amn -o review.drawio  # edit in draw.io or Lucid

# Python (3.9+)
pip install -e packages/python
amn parse conformance/valid/01-support-agent.amn -o support.json
amn lint support.json
amn page support.json -o support.html
```

**In your own page:** [`amn.js`](packages/js/dist/amn.js) is one script that defines `<amn-viewer>` and `window.AMN` (`parse`, `print`, `lint`, `render`, `toMermaid`, `toDrawio`).

## Repository layout

| Path | Contents |
| --- | --- |
| [`spec/`](spec/) | The specification and JSON Schema |
| [`docs/`](docs/) | The [JSON model](docs/model.md), the [Mermaid mapping](docs/mermaid.md), and the [draw.io and Lucid export](docs/drawio.md) |
| [`conformance/`](conformance/) | Fixtures every implementation must match |
| [`packages/`](packages/) | [JavaScript](packages/js/) (with renderer and viewer) and [Python](packages/python/) (with Open Agent Spec importer) |
| [`skills/`](skills/) | The `design-with-amn` and `document-my-process` skills |
| [`plugins/`](plugins/amn-spec/) | The Claude Code plugin that packages both skills |
| [`libraries/`](libraries/), [`icons/`](icons/) | Editor libraries and 44 SVG icons |
| [`examples/`](examples/) | The diagrams on this page and every rendered fixture |
| [`site/`](site/) | The website |
| [`tools/`](tools/) | Generators: `generator/build.py` for icons, `generator/readme_assets.py` for the images here, `libraries/` for the editor libraries, `brand/` for the GitHub pictures |

## Roadmap

- [x] **v0.2 draft**: spec, icons, parsers, linter, renderer, viewer, skill and editor libraries
- [ ] **v0.5 community**: a Mermaid plugin so `amn` code blocks render natively, a gallery of real systems
- [ ] **v1.0**: frozen core after feedback from at least three teams using AMN on real systems

## Related work

| | What it covers | How AMN relates |
| --- | --- | --- |
| **HAWD** | Agent and human-checkpoint symbols | AMN adds MCP servers, skills, stores, hooks, environments and models |
| **ACDL** | What sits in a context window | AMN does not draw context windows; ACDL covers them well |
| **Open Agent Spec** | JSON description of agents, no visuals | A natural input: `amn import oas` turns it into AMN |

AMN is not an orchestration runtime and does not replace tracing formats like OpenTelemetry.

## Contributing

Draw an agent you've built and tell us where AMN fell short, [propose a change](CONTRIBUTING.md#proposing-a-new-element-or-change), or write an importer for your framework. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

Spec, icons and example diagrams: [CC BY 4.0](LICENSE-CC-BY-4.0.md). Code: [MIT](LICENSE).
