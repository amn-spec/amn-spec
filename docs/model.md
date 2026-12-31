# AMN (Agent Modelling Notation) model reference (v0.2)

This is the normative reference for the **AMN JSON model** and for how the **text syntax** maps onto it. The [language specification](../spec/amn-spec-v0.2.md) says what each element means; this page pins down the field names, parsing rules and lint checks that every implementation in this repository (JavaScript, Python) follows, and that the [conformance suite](../conformance/) checks.

The JSON Schema is [`spec/schema/amn-0.2.schema.json`](../spec/schema/amn-0.2.schema.json).

## 1. Document

```json
{
  "amn": "0.2",
  "meta": { "title": "…", "description": "…", "generatedBy": "human" },
  "elements": [ … ],
  "connectors": [ … ],
  "run": { "steps": [ … ] }
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `amn` | yes | Language version, the string `"0.2"` |
| `mode` | no | `"run"` when the document describes one execution (text header `amn run`). Viewers then open on the run steps |
| `meta` | no | `title`, `description`, `generatedBy` (`human`, an agent or tool name), `created` (ISO date), `model` (the model that wrote it), plus any other keys |
| `elements` | yes | Every node, container, event and model |
| `connectors` | yes | Every relation between two elements |
| `run` | no | The steps of one execution |

There is one diagram. There are no views and no profiles. Tools keep unknown fields when they load and save a document.

## 2. Elements

Every element has `id` (unique; a letter, then letters, digits, `-` or `_`, with at most one `.` part for MCP tools such as `gh.get_diff`) and `kind`. Common optional fields:

| Field | Meaning |
| --- | --- |
| `label` | Display name. Renderers fall back to `id` |
| `description` | Longer text shown in the viewer's detail panel |
| `in` | `id` of the environment that holds this element |
| `model` | The model the element uses: one model id, or a list (first is the main one, the rest are fallbacks). Text: `on m1, m2` |
| `badge` | Short text for the top-right badge (by default the name of the model in `model`) |
| `loop` | `{ "until": "…", "max": n, "budget": "$5" }`: the element repeats. `max` is a number of rounds; `budget` is text with its unit (`"$5"`, `"200k tokens"`). Renderers write `max` and `budget` on the loop badge |
| `maxTurns`, `budget` | Caps, only on `agent` and `environment`. `maxTurns` is a whole number of turns; `budget` is text with its unit (`"$5"`, `"200k tokens"`). On an agent they cap one run of it, drawn under its name ("max 20 turns · 200k tokens"). On an environment they cap everything that runs inside, added together ("max $10 in total"). Separate from `loop.max` and `loop.budget`, which cap the repeats |
| `gets`, `does`, `gives` | What an agent takes in, the judgement it makes and what it hands on: three short texts, all optional. All three only on `agent`; `gives` also on `end`, where it says what the run hands over. `does` alone is drawn as a plain line under the name; otherwise each is a labelled line in the box. On an end, `gives` is drawn under the label |
| `side` | `read`, `write` or `irreversible`: what a call does to the world |
| `deterministic` | `true` when the element is plain code: code decides what happens, not a model. The result can still vary, for example when a script calls an API. Drawn as a solid square on the top-left corner. Implied for `hook` and for a gate with `by: "code"`. On an `environment`, plain code such as a script runs the steps inside it, in the order of the arrows; the agents inside still use their models |
| `untrusted` | `true` where text written by outsiders gets in: an inbound email, a web page, a file someone uploaded. Only on `start`, `tool`, `mcp-server`, `store` and `external-system`. Drawn as a warning triangle. An MCP server also carries the mark when one of its tools has it. This is not the same as an environment's `trust`, which says who owns a place |
| `inferred` | `true` when the element is assumed: an agent guessed it rather than observed it, or a design has not confirmed it yet. Viewers draw it faded |
| `x`, `y`, `w`, `h` | Optional layout hints. Renderers may ignore them |

Any other attribute is kept as a plain field (`"isolation": "microVM"`).

### Element kinds

| Family | `kind` | Text keyword | Kind-specific fields |
| --- | --- | --- | --- |
| Actor | `agent` | `agent` | `gets`, `does`, `gives`, `maxTurns`, `budget` |
| Actor | `human` | `human` | `role` |
| Actor | `external-system` | `system` | `owner` |
| Capability | `tool` | `tool` | `side`, `provider` (`builtin`, `mcp`, `api`, `custom`), `type` (`code`: runs code the model wrote; `computer`: drives a screen or browser; absent for any other tool), `server` (id of the MCP server that exposes it), `system` (id of the `external-system` the tool reaches; required for `api`) |
| Capability | `mcp-server` | `mcp` | `transport` (`stdio` for a local process; `http`, `sse` or `streamable-http` for a remote server), `host`, `system` (id of the `external-system` the server fronts) |
| Capability | `model-call` | `modelcall` | `purpose` |
| Context | `prompt` | `prompt` | `version`, `source` |
| Context | `skill` | `skill` | `trigger` |
| Context | `store` | `store` | `scope` (`turn`, `session`, `user`, `project`, `shared`), `type` (`memory`: the agent's own notes kept across runs; `knowledge`: shared documents it searches; `database`; `files`) |
| Context | `artifact` | `artifact` | `format`, `destination` |
| Control | `decision` | `decision` | `condition` |
| Control | `gate` | `gate` | `by` (`human`, the default; `code`; `model`), `timeout`, `default` |
| Control | `hook` | `hook` | `attachedTo` (required: the agent it runs for; text `at <id>`), `event`, `matcher`, `effect` |
| Event | `start` | `start` | `trigger` (required), `channel`, `protocol`, `caller` |
| Event | `end` | `end` | `outcome` (required), `gives` |
| Environment | `environment` | `env` (container) | `env`, `trust` (`internal`, the default; `third-party`; `untrusted`), `isolation`, `egress` (`open`, `allowlist`, `none`: what can be reached on the internet from inside), `sites` (the approved sites, as text: `"github.com, npm"`; only with `egress: "allowlist"`), `lifetime`, `persistence`, `vendor`, `region`, `maxTurns`, `budget` |
| Model | `gateway` | `gateway` | `vendor` |
| Model | `model` | `model` (inside `models { }`) | `provider`, `modelId`, `hosting` (`vendor-api`, `cloud-marketplace`, `local`), `gateway` (id of the `gateway` it is reached through) |

Start `trigger` values: `human`, `a2a`, `mcp`, `parent`, `schedule`, `event`, `api`.
End `outcome` values: `returned`, `artifact`, `handoff`, `escalated`, `failed`, `silent`.
Environment `env` values: `developer-machine`, `sandbox`, `vendor-hosted`, `self-hosted`, `client-device`. `env` is optional: a place you do not run and cannot see into is written `env third-party { … }`.
Hook `event` values: `session-start`, `user-prompt`, `pre-tool`, `post-tool`, `pre-response`, `stop`, `subagent-stop`, `pre-compact`, `notification`.
Hook `effect` values: `block`, `modify`, `inject`, `allow`, `log`.

**Tool providers.** Every tool says what provides it, so that no tool call goes nowhere:

| How it is written | Meaning | Drawn as |
| --- | --- | --- |
| `provider: "builtin"` | Part of the agent harness itself (Read, Write, Bash in Claude Code) | sub-label `built-in` |
| `server: "<id>"` (from `mcp <id> tools …`) | Served by an MCP server; the server's `transport` says local (`stdio`) or remote (HTTP) | collapsed into the server, sub-label `local · stdio` or `remote · HTTP` |
| `provider: "api"`, `system: "<id>"` | Calls an outside API, the `external-system` named by `system` | sub-label `API`, plus a line from the tool to the system |
| `provider: "custom"` | A function in the team's own code | sub-label `own code` |

**What a tool reaches.** An agent acts on the outside world only through tools; a direct line to an agent is context it was given. A tool or MCP server of any provider names the store or artifact it uses with a `read`, `write` or `read-write` connector, and the outside system it uses with `system`, which renderers draw as a line. A tool that reaches nothing names nothing.

**Hooks.** A hook is deterministic code that the harness runs at a fixed point in an agent's lifecycle, for example a script that blocks `git push --force` before any Bash call. It is not a step in the flow: renderers hang it under the agent named by `attachedTo`. Its `effect` says what it can do to the run: `block` it, `modify` the input or output, `inject` context, `allow` without asking, or `log`.

**Gates.** A gate stops the flow until something says yes. `by` says who decides: a person (an approval), plain code (a policy or secret check, so the gate is deterministic) or a model (a model check, which names its model with `on`).

**Gateways.** A `gateway` stands between agents and models: a trust layer or an LLM proxy. A model names it in `gateway`; elements keep naming the model in `model`. No connector touches a gateway. Its `in` says where it runs, but renderers draw it in the model layer, in a row above the models, and write "runs in <environment>" under its name. If every model behind it is inside one environment, it is drawn there, above them. Renderers draw a line from each user of the model to the gateway, and from the gateway to the model, in the invoke style.

**Containers.** Only `environment` is a container. An element sits in one by naming it in `in`, and environments nest the same way.

**Names from other vocabularies.** Only the kinds above are valid. For a concept that has no kind of its own, use: an orchestrator or subagent, `agent` (delegation says who leads); code execution, `tool`; retrieval, `tool` or `store`; a system prompt or few-shot examples, `prompt`; memory or a knowledge source, `store`; parallel work, a delegate to several agents; a guardrail or approval, `gate`; an evaluator, a `model-call` then a `decision`; a trust boundary, an environment's `trust`; model routing, a list in `model`.

## 3. Connectors

```json
{ "from": "lead", "to": "sec", "kind": "delegate", "label": "spec + repo path", "count": 3, "async": true }
```

| `kind` | Text | From → to |
| --- | --- | --- |
| `sequence` | `->` | flow node → flow node |
| `delegate` | `=>` (returns), `=>>` (does not return) | agent or person → agent |
| `invoke` | `~>` | actor, model call or gate → tool, MCP server or model call |
| `read` | `..>` from a context element, or `reads` | prompt, skill, store or artifact → actor, model call or gate (context it was given); store or artifact → tool or MCP server (data it reads) |
| `write` | `..>` into a context element, or `writes` | tool, MCP server, actor or model call → store or artifact (an agent or model call writing to a store gets a `direct-store-write` warning) |
| `read-write` | `readwrites` | the same, both ways |

Optional connector fields: `id`, `label`, `inferred`. On `delegate` only: `returns` (`false` when the caller hands the work over for good, a handoff; absent means it waits for the result), `count` (a whole number from 1, or `"*"` for "as many as needed"), `async` (`true` when the caller does not wait), `context` (`full` when the agent starts with everything the caller has seen, `brief` when it starts fresh with only the task it is given; absent means not stated).

On `delegate`, `invoke` and `sequence`: `order`, a whole number from 1, the caller's intended order. Connectors from the same element with equal numbers happen at the same time; a number starts when the lower ones have come back (an `async` call only has to have started). Numbers are compared only between connectors with the same `from`, need not be contiguous, and a connector without one has no fixed place. On a `sequence`, `order` needs a `delegate` or `invoke` with `order` from the same element. Renderers leave it off in run mode, where steps carry their own numbers.

Flow nodes are events, actors, decisions and gates, plus anything a `sequence` connector touches. Flow connectors are `sequence` and `delegate`.

There is no `runs-on` connector: the model is the element's `model` field.

## 4. Run

```json
"run": {
  "steps": [
    { "n": 1, "from": "lead", "to": "gh", "kind": "invoke", "summary": "Fetched the diff", "durationMs": 820, "status": "ok" }
  ]
}
```

Each step names its acting element (`from`) and, optionally, its target (`to`) and the connector `kind`. Optional: `summary`, `detail`, `startedAt`, `durationMs`, `tokens`, `cost`, `status` (`ok`, `error`, `retried`, `skipped`), `phase`, `inferred`. Steps are numbered from 1 in order; `n` is filled in when missing.

## 5. Text syntax mapping

### Lines and tokens

- A statement ends at a line break. `;` also ends a statement. A line that starts with a clause keyword (`on`, `reads`, `writes`, `readwrites`, `tools`, `loop`, `via`) continues the declaration on the line before it, so long declarations can wrap. So does a line that starts with `gets=`, `does=` or `gives=`; those attributes always go on the declared element, even after `loop` or a ref list. `#` starts a comment to the end of the line (outside strings).
- `{` opens a block and `}` closes it, on the same line as other tokens or on their own.
- Strings are in double quotes; `\"` and `\\` escape inside them.
- `ident` is a letter followed by letters, digits, `-` or `_`.
- Values in `key=value` are a number (becomes a JSON number), `true`/`false`, a string, or a bare word. A bare word with commas, `a,b`, stays a string.
- Attributes after the word `loop` belong to the loop, so an element's own `max-turns` and `budget` go before it.
- Attribute keys written in kebab-case become camelCase in JSON (`max-turns=5` → `"maxTurns": 5`).

### Header

`amn ["Title"]` sets `meta.title`. `amn run ["Title"]` also sets `mode: "run"`. A view name after `amn` (`amn flow`) is an error: there is one diagram.

### Declarations

`<keyword> <id> ["Label"] <clauses…>` declares one element. Several elements of the same keyword can share a line: `agent sec "Security", cor "Correctness" on fast` declares both and the trailing clauses apply to **each**. The ids on such a line are declared first, in order; then the clauses are applied to each element in turn. Declaring the same id twice is an error. An unknown keyword is an error; for common ones (`orchestrator`, `guardrail`, `memory`, …) the message says what to write instead.

Clauses:

| Clause | Produces |
| --- | --- |
| `on m1, m2` | `model: "m1"`, or `model: ["m1", "m2"]` for more than one |
| `reads k:id, …` | For each ref, a `read` connector from the referenced element to this one |
| `writes k:id, …` | A `write` connector from this element to each ref |
| `readwrites k:id, …` | A `read-write` connector from this element to each ref |
| `tools t1(read), t2(irreversible)` | On an `mcp`: one `tool` element per entry, id `<server>.<tool>`, `label` the tool name, `side` from the parentheses, `server` the server id, and the same `in` as the server |
| `loop key=value…` | `loop: { … }`. A bare `loop` gives `loop: {}` |
| `via <word>` | On `start`: `channel` |
| `at <id>` | On `hook`: `attachedTo` |
| `key=value` | A field on the element |

A `key=value` written after a `loop` clause goes into the loop, after a ref list (`reads`, `writes`, `readwrites`) onto the referenced elements, and anywhere else onto the declared element. `gets`, `does` and `gives` at the start of a line go onto the declared element whatever comes before them.

A **ref** `k:id` names an element. If no element with that id exists by the end of parsing, one is created with the kind from `k` (any element keyword: `prompt`, `skill`, `store`, `artifact`, `tool`, …), `label` equal to its id, and the same `in` as the element whose clause created it.

### Events

- `start <trigger> [id] ["Label"] [via <channel>] [attrs]`. Without an id the first start is `start`, then `start-2`, `start-3`.
- `end <outcome> ["Label"] [attrs]` is only written inside a flow statement and always creates a new element, id `end-<outcome>`, then `end-<outcome>-2`, …
- An automatic id skips ids already declared at that point; ids that are only referenced do not count.
- Aliases accepted when reading, never written: trigger `webhook` → `event`, `spawn` → `parent`; outcome `result` → `returned`; env `client` → `client-device`.

### Environments and models

- `env [<env-kind>] <id> ["Label"] [attrs] { … }`. If the id is a trust level (`third-party`, `untrusted`) and no `trust=` is given, `trust` is set to it, so `env third-party { … }` is a place you do not control. If that id is already taken, the element gets `<id>-2`, `<id>-3`, ….
- Every element declared inside an `env` block (including inline flow nodes and `end` events) gets `in` set to the innermost enclosing environment.
- `models { model a "A"; model b "B" hosting=local }` declares models. A `models` block inside an environment gives its models `in` (a model whose weights run there).

### Flow statements

`nodes arrow [options] nodes [arrow [options] nodes]… [: label]`

- `nodes` is a comma-separated list. Each is a reference (`id` or `server.tool`), an inline declaration (`gate ok "Sign-off"`), or `end <outcome> ["Label"]`.
- Each arrow connects every node on its left to every node on its right.
- A reference to an id not declared anywhere in the document is an error.
- `: label` sets `label` on the connectors made by the **last** arrow of the statement. The label is the rest of the line up to `;` or `#`, trimmed; write it as a string (`: "a; b"`) to include those characters.
- `=>>` makes a delegate with `returns: false`.
- Options in brackets after a delegate arrow set fields on every connector that arrow makes: `=>[3]` sets `count: 3`, `=>[*]` sets `count: "*"`, `=>[async]` sets `async: true` and `=>[context=brief]` sets `context: "brief"`. `order=1` sets `order: 1`, and is the only option that also goes on `->` and `~>`. Write them in that order when there are several: `=>[*, async, context=brief, order=1]`.
- `..>` makes a `read` connector when the left node is a context element, and a `write` connector otherwise (decided once the whole document is read).
- `-->` and `<=` are not AMN arrows; using them is an error that says what to write instead.
- An inline declaration's own clause connectors come before the connectors of the arrow that leads into it.
- An arrow into `server.tool` points at the tool element.

### Run steps

`step <from> <arrow> <to> ["Summary"] [attrs]` or `step <from> ["Summary"] [attrs]` appends a run step. `n` counts from 1.

### Output order

Parsers emit elements in the order they are first declared or referenced (a reference in a clause, a flow statement, an `at` or a `step` all count), and connectors in the order their clauses and statements appear. Key order inside an object carries no meaning, so the conformance suite compares documents as deep-equal JSON with key order ignored but array order kept.

### Printing JSON back to text

Printers produce canonical text that parses back to an equal model (except key order). Elements nest inside their environments, models go in a `models { }` block, `model` is printed as an `on` clause, `read`, `write` and `read-write` connectors are printed as clauses where possible, and the rest as one flow statement per connector. When an agent has more than one of `gets`, `does` and `gives`, each goes on its own line under the declaration.

## 6. Linter rules, precisely

There is one error rule, `invalid`, and twelve named warnings. A finding is `{ "rule": "unguarded-write", "severity": "warning", "message": "…", "connector": 3 }`, with `"element": "id"` for an element finding, `"connector": index` for a connector, `"step": index` for a run step, and none of these for the whole document. Indexes count from 0.

Terms used below:

- **Actor kinds**: `agent`, `human`, `external-system`.
- **Reasoning kinds**: `agent`, `model-call`, plus a gate with `by: "model"`.
- **Capability kinds**: `tool`, `mcp-server`, `model-call`.
- **Context kinds**: `prompt`, `skill`, `store`, `artifact`.
- **Deterministic**: a `hook`, a gate with `by: "code"`, or any element with `deterministic: true`.
- The **side** of an invoke target: the target's `side`; for an `mcp-server` without `side`, the strongest `side` of the tools whose `server` is it (`irreversible` > `write` > `read`); otherwise unknown.
- An element's **environment chain** is the set of environments from its `in` outwards. An `invoke` **crosses** an environment edge when the two ends' chains differ.

| Rule | Severity | Check |
| --- | --- | --- |
| `invalid` | error | `amn` is `"0.2"`; `elements` and `connectors` are arrays; `mode`, when present, is `"run"`. Every element has a valid unique `id` and a core `kind`; enum fields hold allowed values (`side`, `trigger`, `outcome`, `provider`, `by`, `env`, `trust`, `egress`, `scope`); `start` has `trigger`, `end` has `outcome`, `hook` has `attachedTo` naming an agent. `gateway` appears only on a `model` and names a `gateway`. `in`, `server`, `system`, `attachedTo` and every id in `model` name existing elements (`model` ids name models, `server` an MCP server, `in` an environment, and the `in` chain does not loop). Every connector has a core kind and existing ends; `returns`, `count`, `async` and `context` appear only on `delegate`, and `context` is `full` or `brief`. `order` is a whole number from 1 and appears only on `delegate`, `invoke`, or a `sequence` whose `from` also has a `delegate` or `invoke` with `order`. `untrusted` is a boolean and appears only on the kinds listed in section 2; `loop.max` is a number and `loop.budget` a string. `maxTurns` (a whole number from 1) and `budget` (a string) appear only on an `agent` or `environment`. `gets`, `does` and `gives` are strings; `gets` and `does` appear only on an `agent`, and `gives` only on an `agent` or `end`. `sites` is a string and appears only on an `environment` with `egress: "allowlist"`. Connector ends match the table in section 3. Every run step's `from` and `to` exist. |
| `flow-complete` | warning | There is at least one `start` and one `end`, and every flow node is reachable from a start along flow connectors. A human or external system with no flow connectors is exempt (it is called, not stepped through). |
| `return-stated` | warning | An `end` with `outcome` `returned` has neither a `label` nor `gives`. |
| `gate-reject-path` | warning | A gate decided by a person (`by` absent or `human`) has an approved branch and a rejected branch among its outgoing `sequence` connectors, and a timed-out branch when it has `timeout`. Labels match case-insensitively: containing `approv` → approved; `reject`, `declin` or `deny` → rejected; `time` → timed out. If exactly one outgoing connector has no label, it counts as approved. |
| `unguarded-write` | warning | An `invoke` whose target side is `write` or `irreversible` and that crosses an environment edge, where no gate reaches the caller along flow connectors (walking backwards any distance; a caller that is itself a gate counts) and no hook with `effect` `block` or `modify` is attached to the caller. |
| `direct-store-write` | warning | A `write` or `read-write` connector goes from an `agent` or `model-call` to a `store`. Call a tool that writes the store instead. |
| `tool-side-effect` | warning | A `tool` has no `side`. |
| `tool-provider` | warning | A `tool` without `server` does not say what provides it: `provider` `builtin` or `custom` passes; `api` needs `system` naming an existing element; `mcp` without `server` warns; no `provider` warns. |
| `model-stated` | warning | A reasoning element that is not deterministic has no `model` and no `badge`. |
| `environment-stated` | warning | An `agent` whose environment chain has no environment with an `env` kind, or with a `trust` of `third-party` or `untrusted`. |
| `no-internet` | warning | An element inside an environment with `egress: "none"` calls an **outside service** beyond that environment. A call is an `invoke`, `delegate`, `write` or `read-write` connector, a `sequence` into a tool or MCP server, a tool or MCP server that reads a store or artifact, or a tool's or MCP server's `system`. An outside service has, in its environment chain but not in the caller's, an environment with `env: "vendor-hosted"` or a `trust` of `third-party` or `untrusted`; or it is an `external-system` whose chain has no environment with an `env` kind or such a `trust`. The call an agent makes to its own model is not checked. |
| `deterministic-no-model` | warning | A deterministic element names a model (code that calls a model is not deterministic). |
| `loop-limit` | warning | A `loop` has none of `until`, `max` and `budget`. |

Findings are sorted by rule in the order of the table, then document-level findings, then element order, then connector order, then run-step order.
