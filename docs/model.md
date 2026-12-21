# AMN model reference (v0.1)

This is the normative reference for the **AMN JSON model** and for how the **text syntax** maps onto it. The [language specification](../spec/amn-spec-v0.1.md) explains what each element means; this page pins down the exact field names and parsing rules that every AMN implementation in this repository (JavaScript, Python) follows, and that the [conformance suite](../conformance/) checks.

The JSON Schema is [`spec/schema/amn-0.1.schema.json`](../spec/schema/amn-0.1.schema.json).

## 1. Document

```json
{
  "amn": "0.1",
  "meta": { "title": "…", "description": "…", "generatedBy": "human" },
  "views": [ { "type": "flow" } ],
  "profiles": [ { "prefix": "mcp", "version": "0.1" } ],
  "elements": [ … ],
  "connectors": [ … ],
  "run": { "steps": [ … ] }
}
```

| Field | Required | Meaning |
| --- | --- | --- |
| `amn` | yes | Language version, the string `"0.1"` |
| `meta` | no | `title`, `description`, `generatedBy` (`human`, an agent or tool name), `created` (ISO date), `model` (the model that wrote it), plus any other keys |
| `views` | no | List of `{ "type": view, …options }`. `view` is one of `structure`, `flow`, `run`, `context`, `deployment`. Option `modelLayer: true` shows the model band; `focus: id` names the actor of a context view |
| `profiles` | no | Profiles in use, `{ "prefix", "version" }` |
| `elements` | yes | Every node, container, event and model |
| `connectors` | yes | Every relation between two elements |
| `run` | no | The steps of one execution, for the run view |

Tools must keep unknown fields when they load and save a document (conformance level **Write**).

## 2. Elements

Every element has `id` (unique in the document) and `kind`. Common optional fields:

| Field | Meaning |
| --- | --- |
| `label` | Display name. Renderers fall back to `id` |
| `description` | Longer text shown in the viewer's detail panel |
| `in` | `id` of the innermost container (environment, trust boundary, group or context window) that holds this element |
| `inferred` | `true` when the author (usually an agent) inferred the element rather than observed it. Viewers draw it faded |
| `badge` | Short text for the top-right badge (by default the model name) |
| `loop` | `{ "until": "…", "max": n }` loop badge on an actor or group |
| `deterministic` | `true` when the element is plain code, not a model: the same input always gives the same result. Drawn as a solid square on the top-left corner. Always implied for `hook` |
| `x`, `y`, `w`, `h` | Optional layout hints. Renderers may ignore them |

Any other attribute is kept as a plain field (`"strategy": "router"`, `"scope": "user"`).

### Element kinds

| Family | `kind` | Text keyword | Kind-specific fields |
| --- | --- | --- | --- |
| Actor | `agent` | `agent` | `maxTurns` |
| Actor | `orchestrator` | `orchestrator` | `strategy` (`planner`, `router`, `supervisor`) |
| Actor | `subagent` | `subagent` | `parent` (id of the spawning actor) |
| Actor | `human` | `human` | `role` |
| Actor | `external-system` | `system` | `owner`, `trust` |
| Capability | `tool` | `tool` | `side` (`read`, `write`, `irreversible`), `server` (id of the MCP server that exposes it), `provider` (`builtin`, `mcp`, `api`, `custom`), `system` (id of the `external-system` an `api` tool calls) |
| Capability | `mcp-server` | `mcp` | `transport` (`stdio` for a local process; `http`, `sse` or `streamable-http` for a remote server), `host` |
| Capability | `skill` | `skill` | `trigger` |
| Capability | `code-execution` | `exec` | `runtime`, `network`, `side` |
| Capability | `retrieval` | `retrieval` | `index`, `topK` |
| Capability | `model-call` | `modelcall` | `purpose` |
| Context | `system-prompt` | `prompt` | `version`, `source` |
| Context | `few-shot` | `fewshot` | `count`, `selection` |
| Context | `memory` | `memory` | `scope` (`turn`, `session`, `user`, `project`), `store` |
| Context | `knowledge-source` | `knowledge` | `type` |
| Context | `artifact` | `artifact` | `format`, `destination` |
| Context | `context-window` | `window` (container) | `budget` |
| Control | `decision` | `decision` | `condition` |
| Control | `parallel` | `parallel` | `join` (`all`, `first`, `quorum`) |
| Control | `guardrail` | `guardrail` | `type` (`policy`, `schema`, `pii`, `injection`) |
| Control | `approval` | `approval` | `approver`, `timeout`, `default` |
| Control | `evaluator` | `evaluator` | `criteria`, `threshold` |
| Control | `hook` | `hook` | `attachedTo` (required, the agent it runs for; text `at <id>`), `event`, `matcher`, `effect` |
| Boundary | `trust-boundary` | `boundary` (container) | `level` (`internal`, `third-party`, `untrusted`) |
| Boundary | `group` | `group` (container) | |
| Event | `start` | `start` | `trigger`, `channel`, `protocol`, `caller` |
| Event | `intermediate` | `wait` | `trigger` (`human`, `a2a`, `timer`) |
| Event | `end` | `end` | `outcome` |
| Event | `error` | `error` | `attachedTo` (id of the element whose edge it sits on) |
| Environment | `environment` | `env` (container) | `env`, `isolation`, `egress` (`open`, `allowlist`, `none`), `lifetime`, `persistence`, `vendor`, `region` |
| Model | `model` | `model` (inside `models { }`) | `provider`, `modelId`, `hosting` (`vendor-api`, `cloud-marketplace`, `local`) |
| Model | `model-router` | `router` (inside `models { }`) | `strategy` (`route`, `cascade`, `fallback`) |

The loop is not an element: it is the `loop` badge on an actor or group (spec: "circular arrow badge").

Start `trigger` values: `human`, `a2a`, `mcp`, `parent`, `schedule`, `event`, `api`.
End `outcome` values: `returned`, `artifact`, `handoff`, `escalated`, `failed`, `silent`.
Environment `env` values: `developer-machine`, `sandbox`, `vendor-hosted`, `self-hosted`, `client-device`.
Hook `event` values: `session-start`, `user-prompt`, `pre-tool`, `post-tool`, `pre-response`, `stop`, `subagent-stop`, `pre-compact`, `notification`.
Hook `effect` values: `block`, `modify`, `inject`, `allow`, `log`.

**Tool providers.** Every tool says what provides it, so that no tool call "goes nowhere":

| How it is written | Meaning | Drawn as |
| --- | --- | --- |
| `provider: "builtin"` | Part of the agent harness itself (Read, Write, Bash in Claude Code) | sub-label `built-in` |
| `server: "<id>"` (from `mcp <id> tools …`), or `provider: "mcp"` | Served by an MCP server; the server's `transport` says local (`stdio`) or remote (HTTP) | collapsed into the server, sub-label `local · stdio` or `remote · HTTP` |
| `provider: "api"`, `system: "<id>"` | Calls an outside API, the `external-system` named by `system` | sub-label `API`, plus a line from the tool to the system |
| `provider: "custom"` | A function in the team's own code | sub-label `own code` |

**Hooks.** A hook is deterministic code that the harness runs at a fixed point in an agent's lifecycle, for example a script that blocks `git push --force` before any Bash call. It is not a step in the flow: renderers hang it under the element named by `attachedTo`, joined by a dotted line with a square end, and do not treat it as unreachable. Its `effect` says what it can do to the run: `block` it, `modify` the input or output, `inject` context, `allow` without asking, or `log`.

**Containers** are `environment`, `trust-boundary`, `group` and `context-window`. An element sits in a container by naming it in `in`. Containers nest the same way.

**Profile kinds** are written `prefix:name` (for example `mcp:resource`) and must carry `extends`, the core kind to fall back to when drawing.

## 3. Connectors

```json
{ "from": "lead", "to": "sec", "kind": "delegate", "label": "spec + repo path", "cardinality": 3, "mode": "parallel" }
```

| `kind` | Text arrow | From → to |
| --- | --- | --- |
| `sequence` | `->` | flow node → flow node |
| `delegate` | `=>` | actor → actor |
| `handoff` | `=>>` | actor → actor |
| `return` | `<=` | actor → actor (the result coming back; usually implied) |
| `invoke` | `~>` | actor → capability |
| `read` | `..>` from a context element, or `reads` | context or skill → actor |
| `write` | `..>` into a context element, or `writes` | actor → context |
| `read-write` | `readwrites` | actor → context, both ways |
| `message` | `-->` | anything → anything, asynchronous |
| `produces` | `produces` clause | actor → artifact |
| `runs-on` | `on` clause | actor, model call, evaluator or guardrail → model or model router |

Optional connector fields: `id`, `label`, `cardinality` (number or `"*"`), `mode` (`parallel` or `async`), `order` (1, 2, 3 for fallback order on `runs-on`), `inferred`.

Flow nodes are events, actors and control elements. Model calls and code execution also count as flow nodes when a `sequence` connector touches them.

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

The grammar is in the [spec](../spec/amn-spec-v0.1.md#text-syntax-grammar). These rules fix what it produces.

### Lines and tokens

- A statement ends at a line break. `;` also ends a statement. A line that starts with a clause keyword (`on`, `reads`, `writes`, `readwrites`, `produces`, `tools`, `loop`, `via`) continues the declaration on the line before it, so long declarations can wrap. `#` starts a comment to the end of the line (outside strings).
- `{` opens a block and `}` closes it, on the same line as other tokens or on their own.
- Strings are in double quotes; `\"` and `\\` escape inside them.
- `ident` is a letter followed by letters, digits, `-` or `_`.
- Values in `key=value` are a number (becomes a JSON number), `true`/`false` (booleans), a string, or a bare word. A bare word with commas, `a,b`, stays a string.
- Attribute keys written in kebab-case become camelCase in JSON (`max-turns=5` → `"maxTurns": 5`).

### Header

`amn <view> ["Title"]` sets `views: [{ "type": view }]` and `meta.title`. The view must be one of the five.

### Declarations

`<keyword> <id> ["Label"] <clauses…>` declares one element. Several elements of the same keyword can share a line: `subagent sec "Security", cor "Correctness" on fast` declares both and the trailing clauses apply to **each**. The ids on such a line are declared first, in order; then the clauses are applied to each element in turn, so the connectors they make come element by element. Declaring the same id twice is a syntax error.

Clauses:

| Clause | Produces |
| --- | --- |
| `on m1, m2` | `runs-on` connectors from the element to each model, in order. With more than one, each gets `order` 1, 2, … |
| `reads k:id, …` | For each ref, a `read` connector from the referenced element to this one |
| `writes k:id, …` | A `write` connector from this element to each ref |
| `readwrites k:id, …` | A `read-write` connector from this element to each ref |
| `produces k:id, …` | A `produces` connector from this element to each ref |
| `tools t1(read), t2(irreversible)` | On an `mcp`: one `tool` element per entry, id `<server>.<tool>`, `label` the tool name, `side` from the parentheses, `server` the server id, and the same `in` as the server |
| `loop key=value…` | `loop: { … }`. A bare `loop` gives `loop: {}` |
| `via <word>` | On `start`: `channel` |
| `at <id>` | On `error` and `hook`: `attachedTo` |
| `key=value` | A field on the element |

A `key=value` written after a `loop` clause goes into the loop, after a ref list (`reads`, `writes`, `readwrites`, `produces`) onto the referenced elements, and anywhere else (including after `on`, `tools` or `via`) onto the declared element.

A **ref** `k:id` names an element. If no element with that id exists by the end of parsing, one is created with the kind from `k` (any element keyword: `prompt`, `fewshot`, `memory`, `knowledge`, `artifact`, `skill`, `tool`, …), `label` equal to its id, and the same `in` as the element whose clause created it. `key=value` attributes written after a ref list apply to the referenced elements (`readwrites memory:history scope=user` sets `scope` on `history`), and not to the declaring element.

### Events

- `start <trigger> [id] ["Label"] [via <channel>] [attrs]`. Without an id the first start is `start`, then `start-2`, `start-3`.
- `end <outcome> ["Label"] [attrs]` is only written inside a flow statement and always creates a new element, id `end-<outcome>`, then `end-<outcome>-2`, …
- `wait <trigger> [id] ["Label"]` declares an intermediate event (id default `wait`, `wait-2`, …).
- `error [id] ["Label"] at <element>` declares an error event with `attachedTo` (id default `error`, …).
- An automatic id (`start-2`, `end-returned-2`, `third-party-2`) skips ids already declared at that point; ids that are only referenced do not count.
- Aliases accepted when reading, never written: trigger `webhook` → `event`, `spawn` → `parent`; outcome `result` → `returned`.

### Containers

- `env <env-kind> <id> ["Label"] [attrs] { … }`. `client` is accepted for `client-device`.
- `boundary <id> ["Label"] [attrs] { … }`. If the id is a trust level (`internal`, `third-party`, `untrusted`) and no `level=` is given, `level` is set to it. If that id is already taken, the element gets `<id>-2`, `<id>-3`, ….
- `group <id> ["Label"] { … }` and `window <id> ["Label"] [budget=…] { … }`.
- Every element declared inside a container block (including inline flow nodes and `end` events) gets `in` set to the innermost enclosing container.
- `models { model a "A"; router r "R" strategy=fallback }` declares models; a `models` block inside an environment gives its models `in` (a model whose weights run there).

### Flow statements

`nodes arrow [fanout] nodes [arrow [fanout] nodes]… [: label]`

- `nodes` is a comma-separated list. Each is a reference (`id` or `server.tool`), an inline declaration (`approval ok "Sign-off"`), or `end <outcome> ["Label"]`.
- Each arrow connects every node on its left to every node on its right.
- A reference to an id not declared anywhere in the document is an error (W1).
- `: label` sets `label` on the connectors made by the **last** arrow of the statement. The label is the rest of the line up to `;` or `#`, trimmed; write it as a string (`: "a; b"`) to include those characters.
- `[n, parallel]`, `[*, async]`, `[3]` set `cardinality` (and `mode`) on every connector made by that arrow.
- `..>` makes a `read` connector when the left node is a context element or skill, and a `write` connector otherwise (decided once the whole document is read, from the left node's final kind).
- `<=` points right to left: `lead <= sec` is a `return` connector from `sec` to `lead`.
- An inline declaration's own clause connectors (`a -> agent b "B" on m`) come before the connectors of the arrow that leads into it.
- An arrow into `server.tool` points at the tool element.

### Profiles and run steps

- `profile <prefix> ["version"]` adds to `profiles`.
- A declaration whose keyword is `prefix:name` creates a profile kind; it needs `extends=<core kind keyword or kind>`.
- `step <from> <arrow> <to> ["Summary"] [attrs]` or `step <from> ["Summary"] [attrs]` appends a run step. `n` counts from 1.

### Output order

Parsers emit elements in the order they are first declared or referenced (a reference in a clause, a flow statement, an `at` or a `step` all count), and connectors in the order their clauses and statements appear. Key order inside an object carries no meaning, so the conformance suite compares documents as deep-equal JSON with key order ignored but array order kept. Two implementations that follow these rules produce equal JSON for the same text.

### Printing JSON back to text

Printers produce canonical text that parses back to an equal model (except key order). Elements nest inside their containers, models go in a `models { }` block, `runs-on`, `read`, `write`, `read-write` and `produces` connectors are printed as clauses where possible, and the rest as one flow statement per connector.

## 6. Linter rules, precisely

The spec lists rules W1 to W14. Implementations check them as follows, so that all linters report the same findings. A finding is `{ "rule": "W8", "severity": "warning", "message": "…", "element": "id" }` (or `"connector": index` for a connector finding, `"step": index` for a run step, and neither for the whole document; indexes count from 0). Errors are W1 to W7; warnings are W8 to W14.

Terms used below:

- **Actor kinds**: `agent`, `orchestrator`, `subagent`, `human`, `external-system`.
- **Reasoning kinds**: `agent`, `orchestrator`, `subagent`, `evaluator`, `model-call`.
- **Capability kinds**: `tool`, `mcp-server`, `skill`, `code-execution`, `retrieval`, `model-call`.
- **Context kinds**: `system-prompt`, `few-shot`, `memory`, `knowledge-source`, `artifact`.
- **Container kinds**: `environment`, `trust-boundary`, `group`, `context-window`.
- **Flow kinds**: events (`start`, `intermediate`, `end`, `error`), actor kinds, and control kinds (`decision`, `parallel`, `guardrail`, `approval`, `evaluator`), plus any element touched by a `sequence` connector.
- **Flow connectors**: `sequence`, `delegate`, `handoff`, `message`, `return`.
- A profile kind is treated as the core kind it `extends` in every rule below.
- The **side** of an invoke target: the target's `side`; for an `mcp-server` without `side`, the strongest `side` of the tools whose `server` is it (`irreversible` > `write` > `read`); otherwise unknown.
- An element's **container chain** is the list of containers from its `in` outwards. A connector **crosses** a container when exactly one of its two ends has that container in its chain. Only `environment` and `trust-boundary` containers count for W8.

| ID | Severity | Check |
| --- | --- | --- |
| W1 | error | Every element has an `id` and `kind`; ids are unique; `kind` is a core kind or `prefix:name` with `prefix` listed in `profiles` and an `extends` that is a core kind (text keyword or kind name). Every connector's `from` and `to`, every `in`, `parent`, `server`, `attachedTo`, and every run step's `from`/`to` name an existing element. Connector `kind` is a core connector kind. A `hook` has `attachedTo`; a tool's `provider` is one of `builtin`, `mcp`, `api`, `custom`; `deterministic`, when present, is a boolean. |
| W2 | error | `delegate`, `handoff` and `return` go from an actor kind to an actor kind. `invoke` goes from an actor kind, `evaluator` or `guardrail` to a capability kind. `runs-on` goes from a reasoning kind, `guardrail` or `model-router` to `model` or `model-router`. `read` goes from a context kind or `skill` to an actor or reasoning kind. `write` and `read-write` go from an actor or reasoning kind to a context kind. `produces` goes from an actor or reasoning kind to `artifact`. |
| W3 | error | A `subagent` has exactly one parent: the set of distinct sources of `delegate` connectors into it, plus its `parent` field if set, has exactly one member. |
| W4 | error | Only when `views` includes `flow`: there is at least one `start` and one `end`; every flow-kind element (except `error` events, humans that have connectors and all of them `message` connectors, and an `external-system` that some tool names as its `system` and that has no flow connectors) is reachable from some `start` along flow connectors. An `error` event counts as reachable when its `attachedTo` is. |
| W5 | error | A `parallel` element with two or more outgoing `sequence` connectors is a split. It is valid when some other `parallel` element with two or more incoming `sequence` connectors is reachable from it along `sequence` connectors, or when every outgoing branch reaches an `end` without passing another `parallel` and each branch ends in its own end events: the sets of `end` events reachable from each branch (along `sequence`, stopping at any `parallel`) are non-empty and share no element. |
| W6 | error | An `approval` has an approved branch and a rejected branch among its outgoing `sequence` connectors, and a timed-out branch when it has `timeout`. Labels are matched case-insensitively: containing `approv` → approved; `reject`, `declin` or `deny` → rejected; `time` → timed out. If exactly one outgoing connector has no label, it counts as approved. |
| W7 | error | Every `in` names a container kind; following `in` never loops; an element's `in` chain has no cycle. |
| W8 | warning | For each `invoke` whose target side is `write` or `irreversible` and that crosses an environment or trust boundary: some `guardrail` or `approval` reaches the source along flow connectors (walk backwards from the source, any distance; a source that is itself a guardrail or approval counts). Otherwise warn on the connector. |
| W9 | warning | Every `tool` has `side`. |
| W10 | warning | Every reasoning-kind element has an outgoing `runs-on` connector or a `badge` or `model` field. |
| W11 | warning | Every `loop` badge has `until` or `max`. |
| W12 | warning | An `invoke` into an `irreversible` target whose source has `inferred: true`. |
| W13 | warning | A `hook`, or an element with `deterministic: true`, has an outgoing `runs-on` connector (code that calls a model is not deterministic). |
| W14 | warning | Every `tool` without `server` says what provides it: `provider` `builtin` or `custom` passes; `api` needs `system` naming an existing element; `mcp` without `server` warns; no `provider` warns. |

Findings are sorted by rule number, then document-level findings, then by element order, then connector order, then run-step order.
