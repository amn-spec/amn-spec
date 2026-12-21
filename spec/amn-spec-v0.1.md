# AMN language specification, v0.1 draft

Draft v0.1 · December 2026 · [Licence: CC BY 4.0](../LICENSE-CC-BY-4.0.md)

> **Reference implementation notes (21 December 2026).** Building the parser and linter surfaced a few gaps, fixed here: examples with an approval now draw its rejected branch (rule W6), the JSON example puts the MCP server in its trust boundary with `in`, and the exact JSON field names, text-to-JSON mapping and linter checks are pinned down in [`docs/model.md`](../docs/model.md). The grammar gained small additions documented there: `wait`, `error … at`, `group`, `window`, `profile`, `step`, `<=` for return, `produces`, continuation lines and several declarations on one line.

AMN (Agent Modelling Notation) is an open notation for drawing agentic AI systems: who the agents are, what they can call, what context they carry, and where humans step in. It does for agent workflows what BPMN did for business processes and UML for software structure, with a small symbol set, a JSON interchange format, and a skill that lets agents draw their own process.

## Problem statement

Agent systems are being built faster than anyone can describe them. There is no common way to draw one. So design reviews, security audits, onboarding and debugging all start by someone re-explaining the system on a whiteboard.

Five problems follow from that gap:

1. **Every diagram is bespoke.** Each team, framework and vendor draws agents, tools and handoffs with its own boxes and arrows. A diagram from one team cannot be read by another without a walkthrough.
2. **Existing notations miss the new parts.** BPMN describes processes and UML describes software structure. Neither has a symbol for a subagent with its own context window, an MCP server, a skill loaded on demand, few-shot examples, or a model shared by several agents.
3. **Risk is invisible.** What reviewers most need to see is rarely drawn. That includes which actions are irreversible, which calls leave the trust boundary, where untrusted input enters, where a human must approve, and what runs on a developer’s own machine versus a sandbox.
4. **Agents cannot explain themselves visually.** An agent can describe its process in prose, but there is no format it can emit that a person or tool can render, check and compare across runs.
5. **Diagrams drift from reality.** Hand-drawn architecture pictures go stale as soon as a tool, model or prompt changes, because nothing ties the picture to the running system.

## AMN as the solution

AMN is one language with three layers. Each layer can be used on its own, and the layers stay in step because they share a single model.

| Layer | What it is | Who uses it |
| --- | --- | --- |
| **Notation** | 35 symbols and 9 connectors, readable in greyscale and sketchable by hand | Anyone drawing or reading a diagram |
| **Model** | A JSON format and a text syntax with defined meaning and validity rules | Tools, agents and version control |
| **Tooling** | Icons, renderer, linter, editor libraries, importers, and the `document-my-process` skill | Engineers and agents producing diagrams |

How AMN answers each problem:

| Problem | AMN’s answer |
| --- | --- |
| Every diagram is bespoke | One vocabulary with a fixed meaning for each shape and line, published under an open licence |
| Existing notations miss the new parts | First-class symbols for subagents, MCP servers, skills, few-shot examples, memory, context windows, runtime environments and models, while borrowing BPMN and UML where meanings match |
| Risk is invisible | Trust boundaries, environments, approvals, guardrails and side-effect levels are core elements, and validity rules flag unguarded boundary crossings |
| Agents cannot explain themselves visually | A compact text syntax an LLM can write reliably, plus a skill that turns an agent’s own run into an interactive page |
| Diagrams drift from reality | Importers build diagrams from framework definitions and traces, so a diagram can be regenerated rather than redrawn |

## Purpose and scope

Version 0.1 of the language covers the parts of agent systems that most teams build today. Anything listed as out of scope can return later as a profile or in a later version.

**In scope for v0**

- Actors: agents, orchestrators, subagents, humans, external systems.
- Capabilities: tools, MCP servers, skills, code execution, retrieval.
- Context: system prompts, few-shot examples, memory, knowledge sources, artifacts.
- Control: delegation, handoff, parallel fan-out, loops, guards, approvals, evaluation.
- Where it runs: runtime environments (sandbox, developer machine, vendor-hosted) and the models underneath, including multi-model flows.
- Two views: a structure view (what exists) and a flow view (what happens, in order).
- Shipping formats: SVG icon set, JSON schema, Mermaid-style text syntax, draw.io and Excalidraw libraries, and a web viewer.

**Out of scope for v0**

- Executing diagrams. AMN describes systems; it is not an orchestration runtime.
- Prompt content and model internals (attention, weights, tokenisation).
- Replacing OpenTelemetry or tracing formats. A trace can be rendered as AMN, but the spec does not define telemetry.
- Vendor-specific features, unless several frameworks share them.

**Who it is for**: engineers designing agent systems, reviewers and security teams auditing them, writers documenting them, and agents explaining what they just did.

## Design principles

1. **Small core, open extension.** About 35 core symbols cover most systems. Vendors and communities add profiles (for example an MCP profile or a LangGraph profile) without changing the core.
2. **Shape says kind, colour says nothing required.** Every element is identifiable by outline and glyph alone, so diagrams survive greyscale printing and colour-blind readers. Colour is optional and only for emphasis.
3. **Hand-drawable.** Each symbol can be sketched on a whiteboard in a few seconds, as BPMN events and gateways can.
4. **Text first, picture second.** Every diagram has a canonical text form that diffs cleanly in Git and that an LLM can write and read. The picture is rendered from it.
5. **Agents are first-class authors.** The notation is designed so an agent can emit a valid diagram of its own run without a human cleaning it up.
6. **Borrow before inventing.** Reuse BPMN for flow control (gateways, parallel splits, loops) and UML for structure (composition, dependency) wherever the meaning is the same. Readers who know either should feel at home.
7. **Trust is visible.** Boundaries between what an agent controls and what it does not (third-party MCP servers, untrusted input, human approval) are always drawable, because they are what reviewers look for first.

## Language guide

This guide builds one diagram from nothing: a customer support agent that answers questions, looks up orders, and asks a person before issuing refunds. Each step adds one layer of the language. The reference sections that follow define every symbol in full.

### Building a diagram in nine steps

1. **Start with the trigger.** Draw a start event and choose its marker. Here a customer writes in chat, so it is a human start event. If the same agent can also be called by another agent, add a second start event with the A2A marker.
2. **Draw the actors.** One agent, “Support agent”. If it delegated to specialists, they would be subagents (dashed border) below it, and a router in front would be an orchestrator (double border).
3. **Connect the control flow.** Draw a sequence arrow from the start event to the agent. Use delegate when the caller waits for a result, and handoff when it gives the conversation away.
4. **Add capabilities.** Draw an MCP server hexagon “Orders” with two tools, `lookup_order` (read) and `issue_refund` (irreversible). Connect them with invoke lines. Always set the side-effect attribute, because reviewers read it first.
5. **Add context.** Put the system prompt, a few-shot example stack of good replies, and a memory cylinder for the customer’s history above the agent. Connect them with dotted read and write lines.
6. **Draw where it runs.** Place the agent in a vendor-hosted environment. If the Orders server belongs to another team, wrap it in a trust boundary; the invoke line now crosses a boundary and gets a gate mark.
7. **Add the model layer.** Add a band along the bottom with one model, and a runs-on line from the agent. If refund decisions are checked by an evaluator on a different model, the second model and line show that at a glance.
8. **Guard the risky path.** Put an approval octagon on the path to `issue_refund`, with its approved, rejected and timed-out branches. Add the end events: result returned for normal answers, escalated when the agent hands the customer to a person.
9. **Choose the view and prune.** A design review wants the structure view; an incident review wants the run view of one conversation. Hide anything the reader does not need for that question.

The finished diagram in text syntax:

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
    mcp orders "Orders" transport=http tools lookup_order(read), issue_refund(irreversible)
  }
  start -> support
  support ~> orders.lookup_order
  support -> approval refund_ok "Agent lead approves" -> support ~> orders.issue_refund
  refund_ok -> end escalated "Lead takes over" : rejected
  support -> end returned
  support -> end escalated
```

### Layout conventions

- Control flow runs left to right; delegation runs top to bottom.
- Context sits above the actor that reads it; capabilities sit below or to the right.
- The model layer is always the bottom band, and environments are always containers, never boxes on a line.
- Connector labels are short verbs or payloads (“asks”, “order id”), not sentences.
- Aim for 30 elements or fewer per diagram. Past that, split by view or collapse a group into one element with a drill-down.
- Colour is optional and only for emphasis: one accent for the element the diagram is about.
- **Every diagram carries a key.** A key (legend) lists each symbol, container, connector and marker the diagram uses, and nothing else, drawn in the same style. AMN is new to most readers, so the key is required on every published diagram; the reference renderer, viewer and Mermaid export add it automatically.

### Common mistakes

| Mistake | Why it misleads | Do this instead |
| --- | --- | --- |
| Drawing tools as actors | Tools do not reason; readers will assume they make decisions | Hexagon for anything that is called, rounded rectangle only for things that decide |
| Using delegate for a handoff | Readers expect a result to come back when it does not | Handoff when control leaves for good |
| Leaving side effects unset | An irreversible tool looks as safe as a read | Set read, write or irreversible on every tool |
| Omitting the environment | Hides whether code runs on a laptop with real credentials or in a sandbox | Always draw at least the outermost environment |
| One model badge per box in a multi-model system | The mix of models is hard to see | Use the model layer band and runs-on lines |
| Pasting prompts into diagrams | Leaks content and clutters the picture | Reference the prompt by name and version |

## Core concepts and symbols

The core has 36 elements in eight families. Each family has its own outline shape, so a reader can tell an actor from a capability from a piece of context before reading any label. Glyphs inside the shape name the specific kind.

### Actors (rounded rectangle)

Things that reason and decide.

| Element | Shape and glyph | Meaning | Key attributes |
| --- | --- | --- | --- |
| Agent | Rounded rectangle, spark glyph | An LLM-driven loop that plans, calls capabilities and produces output | model, system prompt ref, max turns |
| Orchestrator | Rounded rectangle with double border, hub glyph | An agent whose main job is routing work to other agents | routing strategy (planner, router, supervisor) |
| Subagent | Rounded rectangle, dashed border, spark glyph | An agent spawned by another for a scoped task; its context is isolated from the parent | spawned by, context passed, returns |
| Human | Rounded rectangle, person glyph | A person who supplies input, approves, or receives output | role |
| External system | Rounded rectangle, grey fill, gear glyph | Non-agent software the system talks to (API, database, CI) | owner, trust level |

### Capabilities (hexagon)

Things an actor can invoke.

| Element | Shape and glyph | Meaning | Key attributes |
| --- | --- | --- | --- |
| Tool | Hexagon, wrench glyph; the sub-label names its provider | A single callable function with a schema | name, side effects (read, write, irreversible), provider (built-in, MCP, API, own code) |
| MCP server | Hexagon with a plug notch, stacked; the sub-label says local or remote | A Model Context Protocol server exposing a group of tools, resources and prompts | transport (stdio for a local process, HTTP for a remote server), host, tools exposed |
| Skill | Hexagon, book glyph | A packaged set of instructions and files loaded on demand into an agent’s context | name, trigger description, files |
| Code execution | Hexagon, terminal glyph | A sandbox where the agent runs code it wrote | runtime, network access |
| Retrieval | Hexagon, magnifier glyph | Search over a corpus or the web that returns context | index, top-k |
| Model call | Hexagon, chip glyph | A bare LLM call with no agent loop (classifier, summariser, judge) | model, purpose |

**Every tool says what provides it.** A tool call that points at a hexagon and stops there hides the most useful fact about it: where the call goes. So each tool names its provider:

| Provider | Written | Meaning | Drawn as |
| --- | --- | --- | --- |
| Built-in | `provider=builtin` | Part of the agent harness itself, such as Read, Write or Bash in Claude Code | Sub-label "built-in" |
| MCP | `mcp <id> tools …` | Served by an MCP server: local when it runs as a process over stdio, remote when it is reached over HTTP | Collapsed into the server hexagon, sub-label "local · stdio" or "remote · HTTP" |
| API | `provider=api system=<id>` | Calls an outside service, drawn as an external system | Sub-label "API" and a line to that system |
| Own code | `provider=custom` | A function in the team's own code | Sub-label "own code" |

The linter warns (W14) about a tool that does not say.

### Context (document shape, wavy bottom edge)

Things that shape what an actor knows.

| Element | Shape and glyph | Meaning | Key attributes |
| --- | --- | --- | --- |
| System prompt | Document, slash glyph | Standing instructions for an agent | version, source |
| Few-shot examples | Stacked documents, numbered | Worked examples placed in context to steer output | count, selection (static, retrieved) |
| Memory | Cylinder, clock glyph | State that persists across turns or sessions | scope (turn, session, user, project), store |
| Knowledge source | Cylinder, book glyph | A corpus the system reads but does not write | type (docs, vector index, wiki) |
| Artifact | Document, folded corner | An output the system produces and others consume (file, PR, report, page) | format, destination |
| Context window | Bracket frame around context elements | What is actually loaded into one actor at one time | token budget |

### Control (diamond and circle, borrowed from BPMN)

Things that shape the order of work.

| Element | Shape and glyph | Meaning | Key attributes |
| --- | --- | --- | --- |
| Decision | Diamond, empty | Exclusive choice, one branch taken | condition |
| Parallel | Diamond, plus glyph | Fan-out to branches that run at once, and the join that waits for them | join rule (all, first, quorum) |
| Loop | Circular arrow badge on any actor or group | Repeat until a condition or limit | until, max iterations |
| Guardrail | Octagon, shield glyph | A check that can block or rewrite input or output | type (policy, schema, PII, injection) |
| Approval | Octagon, person glyph | A human-in-the-loop gate; flow pauses until a person decides | approver, timeout, default |
| Evaluator | Diamond, check glyph | A model or rule that scores output and routes on the score | criteria, threshold |
| Hook | Square-cornered block with a notch on its left, hook glyph, deterministic mark | Deterministic code the harness runs at a fixed point in an agent's lifecycle, such as a script that blocks `git push --force` before every Bash call | attached to, event (session start, each prompt, before or after a tool call, before the reply, stop, before compaction), matcher, effect (block, modify, inject context, allow, log) |

**Deterministic mark.** A solid square on an element's top-left corner says the element is plain code, not a model: given the same input it always does the same thing. Hooks always carry it; any other element can claim it with `deterministic=true` (a regex guardrail, a schema check, a rules-based router). The mark makes it easy to see which controls are guaranteed and which depend on a model's judgement. The linter warns (W13) when a deterministic element runs on a model.

**Hooks are not steps in the flow.** A hook hangs under the agent it is attached to (`hook <id> "Label" at <agent> event=pre-tool effect=block`), joined by a dotted line with a square end. It runs every time its event fires, whatever path the flow takes.

### Boundaries (dashed containers)

| Element | Shape and glyph | Meaning | Key attributes |
| --- | --- | --- | --- |
| Trust boundary | Container with a dash-dot border and a lock tab | Everything inside shares a trust level; arrows crossing it are reviewed | level (internal, third-party, untrusted) |
| Group / swimlane | Plain container with a name tab | Visual grouping by team, environment or phase | label |

### Events (circles, borrowed from BPMN)

Every flow starts and ends at an event. The border says when the event happens (thin = start, double = mid-flow, thick = end). The marker inside says how the agent was invoked or how its result leaves. A flow may have several start events when the same agent can be reached in several ways, for example by a person in chat and by another agent over A2A.

**Start events** (thin border), marker by trigger:

| Trigger | Marker | Meaning | Key attributes |
| --- | --- | --- | --- |
| Human | Person | A person starts the run from a chat, CLI, IDE or other UI | channel |
| Agent-to-agent (A2A) | Two linked sparks | Another agent calls this one over an agent protocol such as A2A | protocol, caller, agent card |
| MCP or tool call | Plug | This agent is exposed as an MCP server or tool, and another agent calls it | server, tool name |
| Parent spawn | Spark with down arrow | A parent agent spawned this agent as a subagent | parent, context passed |
| Schedule | Clock | A time-based trigger such as cron | schedule |
| Event or webhook | Envelope | An external event: webhook, queue message, file change, PR opened | source, event type |
| API or SDK call | Braces | Application code calls the agent directly | endpoint, SDK |

**End events** (thick border), marker by outcome:

| Outcome | Marker | Meaning |
| --- | --- | --- |
| Result returned | Back arrow | Output goes back to whoever started the run (person, parent agent, A2A client) |
| Artifact delivered | Folded page | The run ends by producing an artifact such as a PR, file or page |
| Handoff | Double arrow | Control passes to another agent and this flow ends |
| Escalated | Person | A person takes over to finish the work |
| Failed | Cross | The run ends in error after retries are used up |
| Silent | None | The run ends with no output, as in fire-and-forget jobs |

**Intermediate events** (double border) mark a wait inside a flow, using the start markers: waiting for an A2A reply, a timer, or a person’s answer. An **error event** is a small circle with a lightning marker on an element’s edge, leading to retry, fallback or escalation.

### Runtime environments (box containers)

An environment is where an agent session actually runs. It is drawn as a container with a thick top edge and a name tab, like a UML deployment node. Actors, capabilities and memory placed inside it run there. Every environment is also a trust boundary, so connectors leaving it get the gate mark. Environments can nest, for example a sandbox VM inside vendor infrastructure.

| Environment | Glyph on name tab | Meaning | Example | Key attributes |
| --- | --- | --- | --- | --- |
| Developer machine | Laptop | Runs on a person’s own computer, with their files and credentials | A CLI or IDE coding agent such as Claude Code run locally | OS, file access scope, permission mode |
| Sandbox | Cube with lock | An isolated VM or container made for the session and thrown away after | A cloud coding-agent session in a microVM; a code-execution sandbox | isolation (container, microVM, VM), network egress, lifetime |
| Vendor-hosted | Cloud | Runs on the model or platform vendor’s infrastructure; the user does not control the host | Hosted assistants and managed agent APIs | vendor, region, data retention |
| Self-hosted | Server | Runs on infrastructure the team operates: its cloud account, Kubernetes or on-premises | An agent service the team deploys | provider, region, scaling |
| Client device | Window | Runs in a browser or app on the end user’s device | Browser-extension agents and in-app assistants | host app, permissions |

Attributes every environment can carry: isolation level, network egress (open, allowlist, none), credentials available inside, data residency, and persistence (ephemeral or persistent).

### Models (the foundation layer)

Models sit under everything else. Any view can show the model layer as a band along the bottom of the diagram. Each actor, model call and evaluator connects down to the model it uses with a runs-on connector. This keeps model choice visible without crowding each box, and shows at a glance when a flow mixes models.

| Element | Shape | Meaning | Key attributes |
| --- | --- | --- | --- |
| Model | Flat slab (wide parallelogram) in the model band | A specific LLM or other model the system calls | provider, model id or family, hosting (vendor API, cloud marketplace, local weights), modalities, context window |
| Model router | Slab with a branching glyph | Picks a model for each request, by cost, task or fallback order | strategy (route, cascade, fallback), models |

Multi-model patterns drawn with these:

- **Model per role**: the orchestrator runs on a large model and its subagents on a smaller, faster one.
- **Fallback**: a router whose runs-on lines are numbered 1, 2, 3 in the order tried.
- **Independent judge**: an evaluator on a different model from the agent it checks, which reviewers often want to confirm.
- **Local and hosted together**: a model slab drawn inside an environment means its weights run there (for example a local model on a developer machine). A slab outside every environment is called as a vendor API.

For small diagrams, the model badge in an element’s corner is shorthand for one runs-on line.

**Annotations.** Any element can carry small badges in its corners: model name (top right), budget or limit (bottom right), loop marker (bottom centre), and a lock for elements that need credentials. Badges are optional and never change meaning.

## Connectors and flow semantics

AMN has nine connector types. Line style carries the kind of relationship and the arrowhead carries direction, so connectors stay readable without colour.

| Connector | Line and head | From → to | Meaning |
| --- | --- | --- | --- |
| Sequence | Solid, filled arrow | Any flow node → any flow node | Then this happens (BPMN sequence flow) |
| Delegate | Solid, open arrow, small circle at source | Orchestrator or agent → agent or subagent | Hands a task down and waits for a result; caller keeps control |
| Handoff | Solid, double open arrow | Agent → agent | Transfers control of the conversation; caller does not get it back |
| Return | Dashed, open arrow | Subagent → caller | Result coming back from a delegation (often implied and hidden) |
| Invoke | Thin solid, small filled arrow | Actor → capability | Calls a tool, MCP server, skill or model |
| Read / write | Dotted, arrow points the way data moves | Actor ↔ context element | Loads context or persists state; arrow into the actor = read |
| Message | Dashed, open arrow, envelope midpoint | Across lanes or to humans | Asynchronous message (BPMN message flow) |
| Produces | Dotted, filled arrow | Actor → artifact | Creates or updates an output |
| Runs on | Long-dashed, no head, small bar at the model end | Actor, model call or evaluator → model or model router | The model this element uses; one element may have several (primary, fallback, judge) |

**Labels.** Any connector may carry a short label: the condition on a decision branch, the payload of a delegation (“spec + repo path”), or the tool call made.

**Cardinality.** A number or `*` at the target end of a delegate means how many instances are spawned, for example `3` subagents or `*` for one per item.

**Crossing a trust boundary.** Any connector that crosses a trust boundary is drawn with a small gate mark where it crosses. Validators flag a crossing that has no guardrail or approval on the path.

### Execution rules for the flow view

1. A flow starts at a start event and ends at an end event. Multiple ends are allowed (success, failure, escalated).
2. A token model is used, as in BPMN: a parallel split creates one token per branch, and the join waits according to its join rule.
3. A delegate is synchronous by default. Mark it `async` to show fire-and-forget subagents.
4. A loop badge on an actor means the actor’s own agent loop. A loop drawn as a back-edge means the workflow repeats a stage.
5. An approval pauses all tokens that reach it. Its outgoing branches are approved, rejected and timed out.
6. Errors use a boundary event (small circle on an element’s edge) with a lightning glyph, leading to retry, fallback or escalation, as in BPMN.

### Well-formedness rules

A diagram is valid when it breaks no error rule. Warnings mark diagrams that are valid but likely to mislead. The reference linter reports each by its ID.

| ID | Rule | Severity |
| --- | --- | --- |
| W1 | Every element has a unique `id` and a `kind` from the core catalogue or a declared profile | Error |
| W2 | Delegate and handoff connect an actor to an actor; invoke connects an actor to a capability; runs-on ends at a model or model router | Error |
| W3 | A subagent has exactly one parent, reached by a delegate | Error |
| W4 | A flow view has at least one start event and one end event, and every element is reachable from a start event | Error |
| W5 | A parallel split has a matching join, or every branch ends in its own end event | Error |
| W6 | An approval has approved and rejected branches; a timeout branch is required when it has a timeout | Error |
| W7 | Environments nest strictly: an element sits in at most one innermost environment, and containers do not overlap | Error |
| W8 | A connector that crosses a trust boundary or leaves an environment, toward a capability with write or irreversible side effects, passes a guardrail or approval on its path | Warning |
| W9 | Every tool states its side effects (read, write or irreversible) | Warning |
| W10 | Every actor that reasons (agent, orchestrator, subagent, evaluator, model call) has a runs-on connector or a model badge | Warning |
| W11 | A loop has a stop condition or a maximum number of iterations | Warning |
| W12 | An element marked `inferred` is not the only element on a path to an irreversible capability | Warning |
| W13 | A hook, or an element marked `deterministic`, does not run on a model | Warning |
| W14 | Every tool says what provides it: built-in, an MCP server, an API (naming the system it calls) or the team's own code | Warning |

## Diagram views

AMN defines five views over one model. Each view shows a subset of elements, so the same JSON file can render as any of them.

| View | Answers | Elements shown | Closest existing notation |
| --- | --- | --- | --- |
| Structure | What exists and what can call what? | Actors, capabilities, context, boundaries; invoke, read/write, delegate | UML component diagram |
| Flow | In what order does work happen, and where does it branch? | Start/end, actors, control elements; sequence, delegate, handoff, message | BPMN process diagram |
| Run | What happened in this one execution? | Numbered steps from a real trace, with time, tokens and cost badges | UML sequence diagram |
| Context | What was in this actor’s context window? | One actor’s context window with its stacked context elements | None (new) |
| Deployment | Where does each part run, and on which models? | Environments, actors, models, trust boundaries; runs on, invoke | UML deployment diagram |

Any view can switch on the model layer as a band along its bottom edge. Small systems may combine structure and flow in one picture, as in the first example below.

![A code review agent drawn in AMN, with its flow, sandbox environment and model layer](../examples/rendered/08-code-review.svg)

The orchestrator reads a skill and few-shot examples, delegates to three subagents in parallel, and each subagent calls a third-party MCP server across a trust boundary. The draft reaches the pull request only through the approval gate.

*Deployment view example: to be added to [examples/](../examples/).*

A person starts a coding agent on their own machine. It calls a vendor-hosted review agent over A2A, which delegates to a subagent in a sandbox VM. The model layer shows the two agents sharing a large model and the sandboxed subagent on a faster one.

## Examples: common agent patterns

Each pattern below is a complete AMN document in text syntax. Together they cover every element family. The two diagrams above show the orchestrator-workers and deployment patterns drawn out.

### 1. Single agent with tools

The basic agent loop: one agent calls tools until it can answer.

```text
amn flow
  models { model main "General model" }
  start human "User asks" via cli
  env developer-machine laptop "Developer laptop" {
    agent coder "Coding agent" on main loop until=done max=50
    exec shell "Shell" side=write
    tool read "Read file" side=read provider=builtin
    hook guard "Block secrets in commands" at coder event=pre-tool matcher=shell effect=block
  }
  mcp docs "Docs search" transport=http tools search(read)
  start -> coder
  coder ~> shell
  coder ~> read
  coder ~> docs.search
  coder -> end returned
```

### 2. Prompt chain with a gate

Fixed steps, each a bare model call, with a check between them.

```text
amn flow
  models { model fast "Fast model" }
  start api "Article submitted"
  modelcall outline "Outline" on fast
  modelcall draft "Draft" on fast
  guardrail style "Style check" type=policy
  start -> outline -> style
  style -> draft : pass
  style -> end failed : fail
  draft -> end artifact "Article"
```

### 3. Router with handoffs

An orchestrator classifies the request and hands the conversation to a specialist, which does not return.

```text
amn flow
  models { model main "General model"; model small "Small model" }
  start human "Customer writes" via chat
  orchestrator triage "Triage" on small strategy=router
  agent billing "Billing agent" on main
  agent tech "Tech support agent" on main
  start -> triage
  triage =>> billing : billing question
  triage =>> tech : technical issue
  billing -> end returned
  tech -> end escalated
```

### 4. Evaluator-optimizer loop

A writer drafts, an evaluator on a different model scores, and the loop repeats until the score passes.

```text
amn flow
  models { model main "General model"; model judge "Judge model" }
  start parent "Spawned by planner"
  agent writer "Writer" on main reads fewshot:accepted-drafts
  evaluator score "Quality score" on judge criteria=rubric threshold=0.8
  start -> writer -> score
  score -> writer : below threshold, max=3
  score -> end returned : pass
```

### 5. Agent called by another organisation over A2A

An external agent calls in; the request crosses a trust boundary and passes a guardrail before reaching tools that write.

```text
amn flow
  models { model main "General model" }
  start a2a "Partner agent request" caller=partner protocol=a2a
  env self-hosted svc "Bookings service" {
    guardrail check "Injection and policy check" type=injection
    agent booker "Booking agent" on main
    tool book "create_booking" side=irreversible provider=custom
  }
  start -> check -> booker
  booker ~> book
  booker -> end returned
```

### 6. Scheduled agent in a sandbox

A nightly job in a throwaway sandbox with no network access except the repository, ending in a pull request a person reviews.

```text
amn flow
  models { model main "General model" }
  start schedule "Nightly at 02:00"
  env sandbox ci "CI sandbox" isolation=container egress=allowlist lifetime=ephemeral {
    agent fixer "Dependency updater" on main
    exec tests "Test runner" side=read
  }
  mcp repo "Git host" tools open_pr(write)
  start -> fixer
  fixer ~> tests
  fixer ~> repo.open_pr
  fixer -> approval review "Maintainer reviews PR"
  review -> end artifact "Merged PR" : approved
  review -> end failed "PR closed" : rejected
```

## Interchange format and tooling

The JSON model is the source of truth. Every other format (text syntax, SVG, editor libraries, web page) is generated from it or parsed into it, so a diagram drawn in any tool can be read by any other.

### JSON model

A document has `elements`, `connectors`, `views` and `meta`. Element and connector kinds come from the catalogue above; profiles add kinds under their own prefix (for example `mcp:resource`).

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

Layout positions are optional, so agents can emit a model without coordinates and let the renderer lay it out. A JSON Schema validates documents, and a linter checks the semantic rules (every delegate target is an actor, every trust-boundary crossing has a guardrail or approval on its path).

### Text syntax

A Mermaid-style text form for Markdown, READMEs and LLM output. It parses one-to-one into the JSON model.

```text
amn flow
  models { model big "Large model"; model fast "Fast model" }
  start human "Developer asks" via chat
  env vendor-hosted cloud "Vendor platform" {
    orchestrator lead "Review lead" on big reads skill:code-review, fewshot:past-reviews
    env sandbox box isolation=microVM egress=allowlist {
      subagent sec "Security check" on fast
      subagent style "Style check" on fast
      subagent tests "Test writer" on fast
    }
  }
  start -> lead
  lead =>[3, parallel] sec, style, tests
  boundary third-party {
    mcp gh "GitHub"
  }
  sec, style, tests ~> gh
  lead -> approval ok "Sign-off" -> end artifact "PR review comments" : approved
  ok -> end returned "Changes requested" : rejected
```

Arrow tokens: `->` sequence, `=>` delegate, `=>>` handoff, `~>` invoke, `..>` read/write, `-->` message.

Keywords: `on` draws a runs-on connector to a model, `env` opens a runtime environment, and `start` and `end` take a trigger or outcome (`start a2a`, `start schedule`, `end failed`).

### Text syntax grammar

The grammar below, in EBNF, covers every construct used in this document. Line breaks end statements, indentation is for readability only, and `#` starts a comment.

```text
document      = header , { statement } ;
header        = "amn" , view ;
view          = "structure" | "flow" | "run" | "context" | "deployment" ;

statement     = models | element | hook | event | env | boundary | flow ;

models        = "models" , "{" , model , { ";" , model } , "}" ;
model         = ( "model" | "router" ) , ident , string , { attr } ;

element       = kind , ident , string , { clause } ;
kind          = "agent" | "orchestrator" | "subagent" | "human" | "system"
              | "tool" | "mcp" | "skill" | "exec" | "retrieval" | "modelcall"
              | "prompt" | "fewshot" | "memory" | "knowledge" | "artifact"
              | "decision" | "parallel" | "guardrail" | "approval" | "evaluator"
              | profile-kind ;
hook          = "hook" , ident , string , "at" , ident , { attr } ;
profile-kind  = ident , ":" , ident ;
clause        = "on" , ident , { "," , ident }
              | ( "reads" | "writes" | "readwrites" ) , ref , { "," , ref } , { attr }
              | "tools" , tool , { "," , tool }
              | "loop" , { attr }
              | attr ;
ref           = ident , ":" , ident ;
tool          = ident , "(" , ( "read" | "write" | "irreversible" ) , ")" ;

event         = "start" , trigger , [ ident ] , string , { "via" , ident | attr } ;
trigger       = "human" | "a2a" | "mcp" | "parent" | "schedule" | "event" | "api" ;
end           = "end" , outcome , [ string ] ;
outcome       = "returned" | "artifact" | "handoff" | "escalated" | "failed" | "silent" ;

env           = "env" , env-kind , ident , string , { attr } , "{" , { statement } , "}" ;
env-kind      = "developer-machine" | "sandbox" | "vendor-hosted" | "self-hosted" | "client" ;
boundary      = "boundary" , ident , "{" , { statement } , "}" ;

flow          = nodes , link , { link } ;
link          = arrow , [ fanout ] , nodes , [ ":" , label ] ;
nodes         = node , { "," , node } ;
node          = target | kind , ident , string , { clause } | end ;
target        = ident , [ "." , ident ] ;
arrow         = "->" | "=>" | "=>>" | "~>" | "..>" | "-->" ;
fanout        = "[" , ( number | "*" ) , [ "," , ( "parallel" | "async" ) ] , "]" ;
label         = { any character except line break } ;

attr          = ident , "=" , value ;
value         = ident | number | string ;
ident         = letter , { letter | digit | "-" | "_" } ;
string        = '"' , { any character except '"' } , '"' ;
```

A start event declared without an identifier is named `start`, so a single-entry flow can write `start -> agent`.

### What ships in the repository

| Package | Contents | Notes |
| --- | --- | --- |
| `icons` | 51 standalone SVG icons, one per element and marker | Stroke-only and drawn in `currentColor`, so they theme in light and dark |
| `spec` | This document, the JSON Schema, and `docs/model.md` with the exact field names, text-to-JSON mapping and linter checks | Versioned with semver |
| `conformance` | Valid, lint and invalid fixtures with the expected JSON and findings | What a tool runs to claim a conformance level |
| `packages/js` | Zero-dependency JavaScript: parser, printer, linter, auto-layout SVG renderer with an automatic key, the `<amn-viewer>` web component, Mermaid export and a CLI | Reference implementation |
| `packages/python` | Standard-library Python: parser, printer, linter, offline page builder, Open Agent Spec importer and a CLI | Agrees with the JavaScript package on every fixture |
| `libraries` | draw.io, Excalidraw and Lucid shape libraries | Generated from the same geometry as the icons |
| `skills/document-my-process` | The self-documenting skill | Carries its own copy of the Python package and viewer |
| Importers | Open Agent Spec today; LangGraph, CrewAI and Claude Agent SDK as profiles later | No OpenTelemetry importer for now |

### Conformance levels

A tool can claim AMN support at one of four levels. Each level includes the ones before it, and the reference test suite checks every claim.

| Level | A conforming tool must | Typical tools |
| --- | --- | --- |
| **Draw** | Use the core symbols with their defined shapes, line styles and arrowheads, so a reader can identify each kind in greyscale | Icon libraries, whiteboard templates |
| **Read** | Parse valid AMN JSON or text, render every core element and connector, and ignore unknown profile kinds without failing | Viewers, docs plugins |
| **Write** | Emit AMN that passes every error rule (W1 to W7), and keep unknown fields when saving a file it loaded | Editors, importers, agents using the skill |
| **Validate** | Report every well-formedness rule by its ID and severity | Linters, CI checks |

### Extending AMN with profiles

A profile adds kinds, attributes or markers for one domain or framework without changing the core. A profile:

- has a short prefix (for example `mcp:`, `a2a:`, `langgraph:`) and a version;
- extends a core kind, and must name it, so tools that do not know the profile can fall back to drawing the core shape (an `mcp:resource` falls back to a knowledge source);
- may add attributes and glyphs, but not new shapes or connector line styles, which are reserved for the core;
- ships a JSON Schema fragment and an icon set, and is listed in the public profile registry.

Candidate first profiles: **MCP** (resources, prompts, sampling, elicitation), **A2A** (agent cards, task states), and **OpenTelemetry GenAI** (mapping spans to run-view steps).

## Self-documenting skill: document-my-process

The skill lets any agent turn what it just did, or how it is built, into an interactive web page drawn in AMN. It is the project’s most visible demo: it creates diagrams from real systems at no cost to the user, which seeds adoption of the notation.

### When it runs

- **On request**: “document how you did that” or “draw your setup”.
- **At the end of a long task**, as a run report attached to the output.
- **In CI or on a schedule**, to keep an architecture page in sync with an agent repository.

### What it produces

One self-contained HTML file (no server, works offline) that embeds the `viewer` component and the JSON model. The page has:

1. A title, a one-paragraph summary written by the agent, and the date and model.
2. A **structure view** of the agent’s setup: where it runs, which models it uses, its own system prompt (summarised, never pasted), tools, MCP servers, skills loaded, memory scopes and subagents.
3. A **run view** of this execution: numbered steps, each clickable to show the tool call, its arguments (redacted), duration, and result summary.
4. A **flow view** when the run followed a repeatable pattern worth reusing.
5. Filters to hide low-value steps (retries, reads) and a timeline scrubber to replay the run.
6. A download button for the JSON model and SVG, so the diagram can be edited in draw.io or Excalidraw.

### How the skill works

```markdown
---
name: document-my-process
description: Draw your own setup or the run you just finished as an interactive AMN page. Use when asked to document, diagram, explain or report how you did a task.
---

1. Collect: list your environment, models, tools, MCP servers, skills, subagents and memory from your
   own context. For a run, walk your transcript and record each step: actor,
   capability called, inputs (summarised), outputs (summarised), timing.
2. Redact: drop secrets, tokens, personal data and file contents. Summarise
   prompts; never copy them. Mark anything you are unsure about as `inferred`.
3. Model: emit an AMN JSON document (schema in references/schema.json).
   Use only core kinds unless a profile applies. No coordinates needed.
4. Validate: run scripts/validate (schema + lint). Fix every error.
5. Render: run scripts/build-page model.json > report.html, which inlines the
   viewer and the model into one file.
6. Deliver: save the page where the user asked, or attach it, and give a
   two-line summary of what the page shows.
```

**Bundled files**: `references/schema.json`, `references/cheatsheet.md` (the catalogue and arrow tokens, about 2 pages, small enough for context), `references/examples/` (three worked models used as few-shot examples), `scripts/validate`, `scripts/build-page`, and `assets/viewer.js`.

### Guardrails built into the skill

- **Honesty over polish.** Every element is tagged `observed` (seen in the transcript or tool list) or `inferred`. The viewer draws inferred elements with a faded outline.
- **No secret leakage.** The redaction step runs before modelling, and the build script refuses to inline strings that match common secret patterns.
- **Bounded size.** Runs over about 200 steps are collapsed into phases, each expandable.
- **Works without the scripts.** If the agent cannot run code, it emits the text syntax in a Markdown code block instead, which any AMN renderer can draw later.

## Name and related work

The notation is named AMN, Agent Modelling Notation. The name avoids the older Agent UML (AUML) notation for multi-agent systems and UML, a trademark of the Object Management Group. It appears in the title, the JSON `amn` version key, and the text-syntax keyword.

Related work found in the prior-art scan, and how this draft differs:

| Prior art | What it covers | Gap this draft fills |
| --- | --- | --- |
| HAWD (open notation, CC BY, v0.9) | Agent and human-checkpoint symbols | No MCP servers, subagents, skills or memory |
| BPMN-for-agents papers (Ait and Cabot 2024, GAWD 2026) | Extending BPMN with agent tasks | Process-only; no structure, context or run views |
| ACDL | Diagrams of what sits in a context window | Covers one view; this draft adopts it as the context view and should credit or align with it |
| Oracle Open Agent Spec | JSON description of agents and flows, no visuals | A likely input format: an importer can render it as AMN |

## Governance, roadmap and open questions

**Licence and governance.** Spec and icons under CC BY 4.0, code under MIT or Apache 2.0. A public GitHub repository with an RFC process for new elements: a proposal needs a use case, a symbol sketch, and examples from two frameworks. A small steering group decides; vendors contribute profiles, not core changes.

**Versioning.** Semantic versions. v0.x may break; v1.0 freezes the core catalogue, and later core changes need a major version.

**Roadmap**

1. **v0.1 draft** (done): this spec, the JSON Schema, 51 SVG icons, draw.io, Excalidraw and Lucid libraries, and worked examples.
2. **v0.2 tooling** (done): JavaScript and Python parsers and linters, a renderer with auto-layout and an automatic key, the web viewer, Mermaid export and the conformance suite.
3. **v0.3 skill**: `document-my-process` published as an open skill (it works today from the repository), plus the Open Agent Spec importer (done).
4. **v0.5 community**: framework profiles and a gallery of real systems drawn in the notation.
5. **v1.0**: frozen core after feedback from at least three teams using it on real systems.

**Open questions**

- [ ] Check AMN against trademarks, domains, npm and GitHub before v0.1 is public.
- [ ] Align with HAWD or ACDL rather than compete? A shared core with them may beat a new standard.
- [ ] Should handoff and delegate stay separate connectors, or be one connector with a `returns` flag?
- [ ] How much of BPMN’s event set (timers, signals, compensation) does v1 need?
- [ ] Is the context view worth a full view, or a detail panel in the viewer?
- [ ] Icon style: neutral outline (current proposal) or a more distinctive visual identity?
- [ ] Should a vendor-hosted environment name the vendor’s internal sandboxing, or treat it as a black box?
- [ ] How precise should the model layer be: model family (“large model”) or exact version?
- [ ] Which A2A and agent-protocol details belong in the core start marker, and which in a protocol profile?

## Glossary

| Term | Meaning in AMN |
| --- | --- |
| A2A | Agent-to-agent protocols, where one agent calls another as a peer; drawn as an A2A start event on the callee |
| Actor | An element that reasons and decides: agent, orchestrator, subagent, human or external system |
| Capability | Something an actor invokes: tool, MCP server, skill, code execution, retrieval or model call |
| Context window | What is loaded into one actor at one time; the subject of the context view |
| Delegate | Passing a task down and waiting for the result; the caller keeps control |
| Deterministic | Plain code, not a model: the same input always gives the same result; marked with a solid square on the top-left corner |
| Environment | Where a session runs (developer machine, sandbox, vendor-hosted, self-hosted, client device); always a trust boundary too |
| Event | A start, intermediate or end point of a flow, marked by trigger or outcome |
| Handoff | Passing control of the conversation to another agent for good |
| Hook | Deterministic code the agent harness runs at a fixed point in an agent's lifecycle, such as before every tool call; it can block, change or add context |
| Model layer | The band of models along the bottom of a diagram, joined to actors by runs-on connectors |
| Profile | A versioned, prefixed extension that adds kinds or attributes for one domain or framework |
| Run view | A diagram of one actual execution, built from a transcript or trace |
| Side effect | Whether a tool only reads, writes, or does something that cannot be undone |
| Skill | A packaged set of instructions and files an agent loads on demand |
| Subagent | An agent spawned by another for a scoped task, with its own isolated context |
| Tool provider | What a tool belongs to: the agent harness itself, an MCP server (local over stdio or remote over HTTP), an outside API, or the team's own code |
| Trust boundary | A container whose contents share a trust level; connectors that cross it are flagged for review |
