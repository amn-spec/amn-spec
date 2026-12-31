# AMN (Agent Modelling Notation) language specification, v0.2 draft

Draft v0.2 · December 2026 · [Licence: CC BY 4.0](../LICENSE-CC-BY-4.0.md)

AMN (Agent Modelling Notation) is an open notation for drawing agentic AI systems. In one sentence: **boxes and arrows, plus six facts you must state, with a key on every diagram and a linter that checks the facts.**

The six facts are the things a reviewer needs and an ordinary flowchart leaves out:

1. **How it starts**: who or what invoked the run (a person, another agent, a schedule, an API call, …).
2. **How it ends**: how it finished and what it handed over (a result, an artifact, a handoff, an escalation, a failure).
3. **Which model** each reasoning step uses.
4. **Where each agent runs**: a developer machine, a sandbox, a vendor's platform, or someone else's system.
5. **What each tool does and who provides it**: read, write or irreversible; built into the harness, an MCP server, an outside API or your own code.
6. **Where something must say yes, and what is plain code**: gates (a person, a check or a model approves) and hooks (code the harness runs).

## Why AMN

Agent systems are built faster than anyone can describe them, and every team draws them differently. Process charts show steps and architecture diagrams show software structure; neither has a way to say "this agent runs on that model, inside this sandbox, and can issue refunds through a third-party MCP server without asking anyone". That is exactly what a design review or security review needs to see.

AMN is deliberately small. If a diagram would read the same in plain boxes and arrows, AMN adds nothing; it earns its place only through the six facts, the key and the linter.

| Layer | What it is |
| --- | --- |
| **Notation** | 18 kinds of element, 4 connectors, readable in greyscale and sketchable by hand. Every diagram carries a key |
| **Model** | A JSON format and a text syntax, defined precisely in [`docs/model.md`](../docs/model.md) |
| **Tooling** | Parser, linter, renderer and viewer (JavaScript and Python), icons, editor libraries, the `document-my-process` skill that lets an agent draw its own run, and the `design-with-amn` skill for designing a system with a person |

## Design principles

1. **Shape says family, glyph says kind, colour says nothing required.** Every element is identifiable in greyscale.
2. **Every diagram has a key.** Renderers add it automatically, listing only the symbols and lines that appear. The key is never more than four rows deep.
3. **Text first.** Every diagram has a canonical text form that diffs cleanly in Git and that an LLM can write.
4. **Familiar shapes first.** Circles start and end a flow, diamonds decide, and boxes hold what runs inside them. A new symbol is added only when no familiar one fits.
5. **Agents are authors.** An agent can emit a valid diagram of its own run without a human cleaning it up.

## Symbols

Seven families. The outline names the family; the glyph inside names the kind.

![The AMN symbol set](../docs/assets/symbols-light.svg)

| Family | Outline | Kinds (text keyword) |
| --- | --- | --- |
| **Actors**: reason and decide | rounded rectangle | `agent`, `human`, `system` (external system). An agent that another agent delegates to is drawn with a dashed border |
| **Capabilities**: things an actor calls | hexagon | `tool`, `mcp` (MCP server, a stacked hexagon), `modelcall` (one model call, not an agent) |
| **Context**: what an actor knows | document, cylinder | `prompt`, `skill`, `artifact` (documents), `store` (cylinder: memory, a knowledge base, a database, files; see [Typed stores and tools](#typed-stores-and-tools)) |
| **Control**: order of work | diamond, octagon, notched block | `decision` (diamond), `gate` (octagon), `hook` (notched block) |
| **Events**: start and end | circle | `start <trigger>` (thin), `end <outcome>` (thick) |
| **Environments**: where it runs | box with a thick top edge | `env <kind>`; `env third-party` is dashed with a lock |
| **Models** | slab | `model`, declared in a `models { }` block, and `gateway`, a checkpoint in front of models (see [Models](#models)) |

Three markers add a fact to a symbol:

- **Deterministic**: a solid square on the top-left corner means code decides what happens, not a model. Hooks and code gates always carry it; write `deterministic=true` for anything else. On an [environment](#environments) it means plain code runs the steps inside.
- **Loop**: a circular arrow badge means the element repeats. Write `loop until="tests pass" max=30 budget=$5`; the badge shows the limits, a number of rounds and what it may spend.
- **Untrusted**: a warning triangle marks where text written by outsiders gets in, such as an inbound email, a web page or a public issue. Write `untrusted=true` on a start, tool, MCP server, store or external system. Follow the arrows from a triangle to see which agents read that text, and what those agents can do.

**Caps.** Any agent can state the most it may use, whether or not it loops: `max-turns` is a number of turns and `budget` is a spend with its unit, in money or tokens. Both are written under the agent's name. On an [environment](#environments) they cap everything that runs inside, added together. A `loop` keeps its own `max` and `budget`, which cap the repeats, so write an agent's caps before the word `loop`.

```amn
env self-hosted driver "Python driver" deterministic=true budget=$10 {       # "max $10 in total"
  agent draft "Draft" on main max-turns=20 budget="200k tokens"              # "max 20 turns · 200k tokens"
}
```

Draw only caps that something enforces.

### What an agent gets, does and gives

A name such as "Triage" doesn't say what the agent decides. Three optional lines inside the box do:

| Line | Says | Example |
| --- | --- | --- |
| `gets` | What it starts with | the claim form and photos |
| `does` | The judgement it makes, starting with a verb | Decides whether the policy covers it |
| `gives` | What it hands on | covered or not, with the clause |

```amn
agent triage "Claims triage" on main
  gets="the claim form and photos"
  does="Decides whether the policy covers it"
  gives="covered or not, with the clause"
```

- **Start with `does`.** On its own it is drawn as one plain line under the name, which is enough for most agents. With `gets` or `gives`, each line is labelled.
- **Say what the name doesn't.** "Reviews code" under "Code reviewer" adds nothing. "Decides which findings are real" does.
- **Keep each line under about ten words.**
- **They describe the job, not the model's thinking.** What happened in one execution goes in a [run](#the-diagram).

Longer notes go in `description`, which viewers show when you select the element.

### Starts and ends

The marker in a start event says who invoked the run; the marker in an end event says how it finished. These are two of the six facts, so they are never optional.

| Start trigger | Meaning | End outcome | Meaning |
| --- | --- | --- | --- |
| `human` | A person asked (chat, CLI, form) | `returned` | A result went back to the caller |
| `a2a` | Another agent called it as a peer | `artifact` | It produced a file, PR, report, … |
| `mcp` | Called as an MCP tool | `handoff` | Control passed to someone else for good |
| `parent` | Spawned by a parent agent | `escalated` | A person takes over |
| `schedule` | A timer or cron job | `failed` | It stopped with an error |
| `event` | A webhook or system event | `silent` | It finished with no output |
| `api` | An API or SDK call | | |

The outcome says how the run finished. The label or `gives` says what is handed over:

```amn
support -> end returned "Refund confirmed" gives="amount and date"
```

A `returned` end needs a label or `gives`, or the linter warns `return-stated`. When the last agent's output is the result, write it on the end and leave `gives` off the agent, so it is said once.

### Gates

A gate stops the flow until something says yes. `by` says who decides, and the glyph shows it:

| Written | Glyph | Meaning |
| --- | --- | --- |
| `gate ok "Lead approves"` | person | A person approves (the default) |
| `gate scan "Secret scan" by=code` | shield, plus the deterministic square | A plain-code check |
| `gate check "Policy check" by=model on m` | spark | A model judges |

A person's gate must draw its rejected branch (and its timed-out branch if it has `timeout`).

### Hooks

A hook is code the agent harness runs at a fixed point in an agent's life, such as before every tool call. It is not a step in the flow; it hangs under its agent.

```amn
hook nopush "Block force push" at coder event=pre-tool matcher="Bash(git push --force*)" effect=block
```

`event` is one of `session-start`, `user-prompt`, `pre-tool`, `post-tool`, `pre-response`, `stop`, `subagent-stop`, `pre-compact`, `notification`. `effect` is one of `block`, `modify`, `inject`, `allow`, `log`.

### Tools and their providers

Every tool says what it does (`side=read`, `write` or `irreversible`) and what provides it:

| Written | Provider |
| --- | --- |
| `tool bash "Bash" side=write provider=builtin` | Built into the agent harness |
| `mcp git "Git" transport=stdio tools status(read), commit(write)` | An MCP server: `stdio` is local, `http` is remote |
| `tool refund "Refund" side=irreversible provider=api system=pay` | An outside API, the external system `pay` |
| `tool score "Score" side=read provider=custom` | Your own code |

### What a tool reaches

**An agent acts on the outside world only through tools. A direct line to an agent means context it was given.** This holds whether the tool is built into the harness, on an MCP server or in your own code, and it shows which tool can touch your data.

| Situation | Written |
| --- | --- |
| The agent looks something up or saves it | `tool notes "Notes" side=write provider=builtin readwrites store:history`, then `agent ~> notes` |
| The tool reaches another system | `tool orders "Order lookup" side=read provider=builtin system=crm` |
| An MCP server fronts a store or a system | `mcp kb "Docs" tools search(read) reads store:handbook`, or `system=crm` |
| The content is loaded before the model runs, with no tool call: a system prompt, a memory file read at startup, documents added by your code | `agent a "Agent" on m reads prompt:policy, store:memory` |
| The tool reaches nothing, such as a calculator | Name no target |

An agent may still write an `artifact` directly: that is what it produces, not a place it reaches into.

### Typed stores and tools

Four kinds of store and tool matter enough in agent systems to get their own glyph. They are still a `store` or a `tool`, so the kind count does not change; `type` picks the glyph, and the key lists only the ones a diagram uses.

| Written | Glyph | Meaning |
| --- | --- | --- |
| `store notes "Notes" type=memory` | bookmark | The agent's own memory: notes it keeps and reloads across runs |
| `store docs "Product docs" type=knowledge` | magnifier | A knowledge base: shared documents the agent searches |
| `tool run "Run code" type=code side=write provider=builtin` | `>_` prompt | Runs code the model wrote, the riskiest ordinary tool |
| `tool browse "Browser" type=computer side=write provider=builtin` | screen and cursor | Computer use: drives a screen, a browser or a desktop |

`type=database` and `type=files` are also allowed on a store and draw the plain cylinder.

### Environments

An environment is where something runs. Kinds: `developer-machine`, `sandbox`, `vendor-hosted`, `self-hosted`, `client-device`. A place you do not run and cannot see into, such as a third-party MCP server or a payment provider, is `env third-party { … }`, drawn dashed with a lock. Environments nest. `third-party` says who owns the place; the [untrusted marker](#symbols) says where outsiders' text gets in. A payments provider is usually the first and not the second.

**Internet access.** `egress` says what the agents and tools in a box can reach on the internet, and is written in plain words along the top of the box:

| Write | Drawn as |
| --- | --- |
| `egress=none` | no internet |
| `egress=allowlist` | internet: approved sites only |
| `egress=allowlist sites="github.com, npm"` | internet: only github.com, npm |
| `egress=open` | open internet |

It decides whether an agent that has been tricked can send data out, so state it on every sandbox. Write only what something enforces, such as a firewall or a proxy; a box that says nothing makes no claim. An agent's calls to its own model are not counted: a box with no internet can still use a hosted model. Other sandbox details, such as `isolation` and `lifetime`, follow in the same line.

When a script, not an agent, decides what runs next, draw the script as the box and write `deterministic=true` on it. The square on its tab means **plain code runs the steps inside, in the order of the arrows**. An arrow's label says what the script passes on, and an `if` in the script is a `decision` or a `gate … by=code`. Without the square, the arrows only say what happens next, not what is in charge.

```amn
amn "A script runs two agents in order"
  models { model main "General model" }
  start human "Runs the script" via cli
  env self-hosted driver "Python driver: pipeline.py" deterministic=true {
    agent research "Research" on main
    agent draft "Draft" on main
  }
  start -> research : topic
  research -> draft : findings
  draft -> end artifact "Report"
```

### Models

Models are declared once and named by each element that uses them with `on`:

```amn
models { model large "Large model"; model fast "Fast model" }
agent lead "Lead" on large
agent cheap "Helper" on fast, large   # fast first, large as fallback
```

The renderer puts the model's name in a badge on the element and lists the models in a band along the bottom. There are no lines to the models, except through a gateway.

**Gateways.** Many companies let agents reach models only through a gateway: a trust layer or an LLM proxy that applies policy, checks and logging to every call. Declare the `gateway` where it runs, and name it on each model behind it:

```amn
models { model gpt "GPT model" gateway=trust }
env vendor-hosted org "Salesforce org" {
  agent service "Service agent" on gpt
  gateway trust "Einstein Trust Layer"
}
```

The agent still names its model. The renderer puts the gateway in the model layer, above the models, with the environment it runs in written under its name. A line goes from the agent to the gateway and on to the model, so a reviewer can see which agents go through it and which do not. If every model behind the gateway runs inside one environment, the gateway is drawn there with them.

## Connectors

Four lines. The line style carries the relation; the head carries direction.

![The AMN connectors](../docs/assets/connectors-light.svg)

| Connector | Text | Meaning |
| --- | --- | --- |
| **Sequence** | `a -> b` | Then this happens |
| **Delegate** | `a => b` | Hand a task to another agent and wait for the result |
| | `a =>> b` | Hand it over for good (a handoff: no return) |
| | `a =>[3] b`, `a =>[*, async] b` | Fan out to several copies, or don't wait |
| | `a =>[context=brief] b`, `a =>[context=full] b` | What the agent starts with: only the task it is given, or everything the caller has seen. Drawn as *brief only* or *full context* on the arrow |
| **Invoke** | `a ~> t` | Call a tool, an MCP tool (`a ~> server.tool`) or a model call |
| | `a ~>[order=1] t`, `a =>[order=1] b` | Number a call when the order isn't clear. See [Showing order](#showing-order) |
| **Read / write** | `t reads store:x`, `t writes artifact:y`, `t readwrites store:z`, or `t ..> y` | From a tool or MCP server: the data it reaches. Into an agent: context it was given. The arrow points the way data moves |

A sequence label goes after a colon: `review -> end failed : rejected`.

### Showing order

Sequence arrows already show order. Several calls from one agent do not, so you can number them with `order`:

```amn
amn "Research with two helpers"
  models { model big "Large model"; model fast "Fast model" }
  start human "User asks" via chat
  env self-hosted server "Your server" {
    agent lead "Research lead" on big
    agent web "Web researcher", docs "Docs researcher" on fast
  }
  start -> lead
  lead =>[order=1] web, docs
  lead ->[order=2] end artifact "Report"
```

- **The same number means at the same time.** Here both helpers work together, then the lead writes the report itself.
- **A number starts when the calls before it have come back.** An `async` call only has to have started.
- **It is the intended order.** An agent may choose differently as it runs. A run (`amn run`) records what actually happened, and its drawing shows the run's step numbers instead.
- **Numbers belong to the caller.** Each agent's numbers start again from 1, and a line without a number has no fixed place in the order.
- **Number only where it helps.** `order` goes on a delegate or an invoke, and on a sequence arrow only when the same element also has numbered calls.

A number is drawn in an open circle on the line, near the arrowhead.

## The linter

One error and twelve warnings, each with a name you can search for. The exact checks are in [`docs/model.md`](../docs/model.md#6-linter-rules-precisely).

| Rule | Says |
| --- | --- |
| `invalid` (error) | The document is malformed: an unknown kind, a missing reference, a connector between the wrong kinds |
| `flow-complete` | There is no start or end, or a step cannot be reached from a start |
| `return-stated` | A `returned` end has no label and no `gives`, so nobody can tell what comes back |
| `gate-reject-path` | A person's gate has no rejected (or timed-out) branch |
| `unguarded-write` | A write or irreversible call crosses into another environment with no gate before it and no blocking hook |
| `direct-store-write` | An agent or model call writes straight to a store instead of calling a tool |
| `tool-side-effect` | A tool does not say whether it reads, writes or is irreversible |
| `tool-provider` | A tool does not say what provides it |
| `model-stated` | An agent, model call or model gate does not name its model |
| `environment-stated` | An agent is not in a box that says where it runs |
| `no-internet` | Something in a box with `egress=none` calls an outside service |
| `deterministic-no-model` | Something marked as plain code names a model |
| `loop-limit` | A loop has no `until`, no `max` and no `budget` |

## The diagram

There is one diagram. It shows the flow from the start events to the end events, the capabilities and context each actor uses, the environments around them, a badge naming each element's model, and what each agent gets, does and gives. A gate mark appears only on calls that the `unguarded-write` rule would flag.

**Two views.** The same model can be drawn in either of two views. Whoever makes the diagram chooses; the text does not change.

- **Exploded** (the default) draws every element as its own shape, with a line to each.
- **Collapsed** lists an agent's prompts, skills, stores, tools and hooks as rows inside its box. It suits large diagrams: more than about 30 elements, 4 skills or 4 subagents.

The lines for what an agent gets, does and gives stay in its box in both views. A renderer that offers the collapsed view must not lose anything the exploded view states. An element keeps its own shape and lines when it is in another environment than the agent, when the flow passes through it, or when it is a store that more than one agent uses. External systems, MCP servers and artifacts always keep theirs. A tool's row names the store only that agent uses (`→` writes, `←` reads, `↔` both). An element several agents share is listed under each, marked "used by" and the number. Lines to a drawn element start at the tool's row, and the key covers the symbols on rows.

![The Claude Code example in the collapsed view](../examples/rendered/15-claude-code-collapsed.svg)

**Run mode.** Write `amn run` instead of `amn`, and add `step` lines, to describe one execution. Viewers then open on the numbered steps:

```amn
amn run "Answering one question"
  models { model main "General model" }
  start human "User asks" via chat
  env self-hosted server "Your server" {
    agent helper "Helper agent" on main
      gets="the question"
      does="Searches for the answer and explains it"
    mcp kb "Knowledge server" transport=stdio tools search(read)
  }
  start -> helper
  helper ~> kb.search
  helper -> end returned "Answer sent"
  step start -> helper "Question received"
  step helper ~> kb.search "Searched the knowledge base" durationMs=640
  step helper -> end-returned "Answer sent"
```

## Examples

The rendered SVGs are in [`examples/simple/`](../examples/simple/) and [`examples/rendered/`](../examples/rendered/).

### An agent with two tools

```amn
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

### Ask a person before an irreversible action

```amn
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

### A router that hands off

```amn
amn "Router with handoffs"
  models { model main "General model"; model small "Small model" }
  start human "Customer writes" via chat untrusted=true
  env self-hosted server "Your server" {
    agent triage "Triage" on small does="Decides who should handle the message"
    agent billing "Billing agent" on main
      gets="the billing question"
      does="Explains the charge and what to do next"
    agent tech "Tech support agent" on main
      gets="the technical issue"
      does="Narrows down the cause"
  }
  start -> triage
  triage =>> billing : billing question
  triage =>> tech : technical issue
  billing -> end returned "Question answered"
  tech -> end escalated "Engineer takes over" gives="the likely cause"
```

### A model judges, then a decision loops

```amn
amn "Evaluator-optimizer loop"
  models { model main "General model"; model judge "Judge model" }
  start parent "Spawned by planner"
  env self-hosted server "Your server" {
    agent writer "Writer" on main
      gets="the task and accepted drafts"
      does="Writes a draft, then fixes what the score marked down"
      gives="a draft"
      reads prompt:accepted-drafts
    modelcall score "Quality score" on judge purpose=rubric
    decision good "Score at least 0.8?"
  }
  start -> writer -> score -> good
  good -> writer : no, max=3
  good -> end returned "Accepted draft" gives="the draft and its score" : yes
```

### A coding agent with hooks, in a sandbox

```amn
amn "A coding agent with a hook, and where its tools come from"
  models { model main "Coding model" }
  start human "Developer asks" via cli
  env developer-machine laptop "Developer laptop" {
    agent coder "Coding agent" on main does="Finds the bug and fixes it"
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

### A team working from one shared list

The lead writes tasks to a shared store and starts three workers. Each worker gets only a brief, then takes tasks from the store and marks them done until none are left. Lead and workers all reach the store through the same built-in tool. Nobody passes work along by message; the store is the one place to look.

```amn
amn "A team working from one shared task list"
  models { model big "Large model"; model fast "Fast model" }
  start human "User sets a goal" via chat
  env self-hosted server "Your server" {
    agent lead "Team lead" on big
      gets="the goal"
      does="Splits the goal into tasks and joins up the results"
    agent worker "Worker" on fast loop until="no open tasks" max=30 budget=$5
      gets="a brief"
      does="Takes the next open task and does it"
      gives="the finished task"
    store tasks "Task list" type=database scope=shared
    tool list "Task tools" side=write provider=builtin readwrites tasks
  }
  start -> lead
  lead -> end artifact "Finished work"
  lead =>[3, async, context=brief] worker
  lead, worker ~> list
```

### A long job, one session at a time

Some jobs outlast one context window. A setup session writes a plan to a store and hands over for good. Every work session after that starts fresh, reads the plan and progress, does one piece and writes down where it got to. What the next session knows is exactly what is in the store.

```amn
amn "A long job, one session at a time"
  models { model main "Coding model" }
  start human "Project brief" via cli
  env developer-machine laptop "Developer laptop" {
    agent setup "Setup session" on main
      gets="the project brief"
      does="Turns the brief into an ordered plan"
      gives="the plan"
    agent work "Work session" on main loop until="every task done" max=20 budget=$50
      gets="the plan and progress so far"
      does="Does the next piece and records progress"
    store notes "Plan and progress" type=files scope=project
    tool files "Read, Write" side=write provider=builtin readwrites notes
  }
  start -> setup
  setup =>>[context=brief] work
  setup, work ~> files
  work -> end artifact "Finished project"
```

## Text syntax

A file starts with `amn ["Title"]` (or `amn run ["Title"]`). Each following line is a declaration, a flow statement, a `models { }` block, an `env … { }` block or a `step`. `#` starts a comment. A line that starts with a clause word, `gets=`, `does=` or `gives=` continues the declaration above it.

```text
document    := header line*
header      := "amn" ["run"] [string]
line        := models | env | declaration | flow | step
models      := "models" "{" ("model" id [string] attr*)* "}"
env         := "env" [env-kind] id [string] attr* "{" line* "}"
declaration := keyword id [string] ("," id [string])* clause*
clause      := "on" id ("," id)* | ("reads" | "writes" | "readwrites") ref ("," ref)*
             | "tools" id "(" side ")" ("," id "(" side ")")* | "loop" attr* | "via" word
             | "at" id | attr
flow        := nodes (arrow nodes)+ [":" label]
nodes       := node ("," node)*
node        := id | id "." id | keyword id [string] clause* | "end" outcome [string] attr*
arrow       := ("->" | "~>") ["[" order "]"] | "..>" | ("=>" | "=>>") ["[" option ("," option)* "]"]
option      := count | "*" | "async" | "context=" ("full" | "brief") | order   # each at most once, in this order
order       := "order=" number                                                # a whole number from 1
step        := "step" id [arrow id] [string] attr*
ref         := [keyword ":"] id
attr        := key "=" (number | string | word | "true" | "false")
keyword     := "agent" | "human" | "system" | "tool" | "mcp" | "modelcall" | "prompt" | "skill"
             | "store" | "artifact" | "decision" | "gate" | "hook" | "gateway" | "start" trigger
```

`start <trigger> [id] ["Label"] [via <channel>]` declares a start event; `end <outcome> ["Label"]` is written inside a flow statement. [`docs/model.md`](../docs/model.md) gives the exact mapping from text to JSON.

## JSON model

The JSON model is the source of truth; the text and the picture are views of it. The [example above](#ask-a-person-before-an-irreversible-action) as JSON, shortened:

```json
{
  "amn": "0.2",
  "meta": { "title": "Ask a person before an irreversible action" },
  "elements": [
    { "id": "main", "kind": "model", "label": "General model" },
    { "id": "start", "kind": "start", "trigger": "human", "label": "Customer asks for a refund", "channel": "chat", "untrusted": true },
    { "id": "support", "kind": "agent", "label": "Support agent", "model": "main" },
    { "id": "ok", "kind": "gate", "label": "Team lead approves" },
    { "id": "third-party", "kind": "environment", "trust": "third-party" },
    { "id": "pay", "kind": "external-system", "label": "Payments provider", "in": "third-party" },
    { "id": "refund", "kind": "tool", "label": "Issue refund", "side": "irreversible", "provider": "api", "system": "pay", "in": "third-party" }
  ],
  "connectors": [
    { "from": "start", "to": "support", "kind": "sequence" },
    { "from": "support", "to": "ok", "kind": "sequence" },
    { "from": "ok", "to": "support", "kind": "sequence", "label": "approved" },
    { "from": "support", "to": "refund", "kind": "invoke" }
  ]
}
```

The JSON Schema is [`spec/schema/amn-0.2.schema.json`](schema/amn-0.2.schema.json).

## Conformance

| Level | A conforming tool must |
| --- | --- |
| **Draw** | Use the symbols with their shapes, line styles and arrowheads, and put a key on every diagram |
| **Read** | Parse valid AMN JSON or text and render every element and connector |
| **Write** | Emit AMN with no `invalid` findings, and keep unknown fields when saving a file it loaded |
| **Validate** | Report every lint rule by its name and severity, as the [conformance suite](../conformance/) expects |

## Self-documenting skill: document-my-process

The [`document-my-process`](../skills/document-my-process/) skill lets an agent turn what it just did, or how it is set up, into one self-contained HTML page drawn in AMN. It collects the agent's environment, models, tools, MCP servers, skills and stores from its own context; redacts secrets and summarises prompts; writes the model; validates it with the linter; and builds the page. Anything the agent guessed rather than saw is marked `inferred` and drawn faded.

## Design skill: design-with-amn

The [`design-with-amn`](../skills/design-with-amn/) skill lets an agent work with a person on a system other than itself, planned or already running. It drafts the model in AMN text, asks about what is missing, marks every unconfirmed choice `inferred`, and delivers the source, a page and a written description of the process.

## Related work

HAWD (agent and human-checkpoint symbols), ACDL (context-window diagrams) and Oracle Open Agent Spec (JSON agent descriptions, which AMN can import).

## Governance and versioning

Spec and icons under CC BY 4.0, code under MIT. Semantic versions: v0.x may break; v1.0 freezes the core after at least three teams have used it on real systems. A new kind needs a use case that plain boxes and arrows cannot express, a symbol sketch, and examples from two frameworks.

## Glossary

| Term | Meaning in AMN |
| --- | --- |
| Actor | Something that reasons and decides: an agent, a human or an external system |
| Brief | A delegate whose agent starts fresh with only the task it is given, not the caller's context |
| Capability | Something an actor calls: a tool, an MCP server or a model call |
| Delegate | Passing a task to another agent; by default the caller waits for the result |
| Deterministic | Code decides what happens, not a model. The result can still vary, for example when a script calls an API |
| Environment | Where something runs; `third-party` means a place you do not control |
| Gateway | A checkpoint, such as a trust layer or LLM proxy, that agents reach their models through |
| Gate | A point where a person, a code check or a model must say yes |
| Handoff | A delegate with no return: control passes for good |
| Hook | Code the agent harness runs at a fixed point in an agent's life |
| Key | The legend every AMN diagram carries, listing only the symbols it uses |
| Side effect | Whether a tool only reads, writes, or does something that cannot be undone |
| Store | Data that outlives one call: memory, a knowledge base, a database, files. An agent is given it, or reaches it through a tool |
| Tool provider | What a tool belongs to: the harness, an MCP server, an outside API, or your own code |
| Untrusted | Text written by outsiders gets in here, so it may carry instructions meant to mislead the agent |
