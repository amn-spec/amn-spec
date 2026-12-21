# AMN cheatsheet (v0.1)

The full reference is `docs/model.md` in the AMN repository. This page is what you need to write a model.

## Document

```json
{ "amn": "0.1",
  "meta": { "title": "…", "description": "…", "generatedBy": "agent", "created": "YYYY-MM-DD", "model": "…" },
  "views": [ { "type": "run" }, { "type": "structure" } ],
  "elements": [ … ], "connectors": [ … ], "run": { "steps": [ … ] } }
```

Views: `structure` (what exists), `flow` (order of work), `run` (one execution), `context` (one actor's context window, `focus: id`), `deployment` (where it runs, on which models).

## Elements

Every element: `id` (unique; letters, digits, `-`, `_`), `kind`, optional `label`, `description`, `in` (id of its innermost container), `inferred: true`, `badge`, `loop: { until, max }`, `deterministic: true` (plain code, not a model).

| Family | kind (text keyword) | Useful fields |
| --- | --- | --- |
| Actor | `agent`, `orchestrator` (strategy), `subagent` (parent), `human` (role), `external-system` (`system`) | |
| Capability | `tool` (**side**: read, write, irreversible; **provider**: builtin, mcp, api, custom; `server`; `system` for api), `mcp-server` (`mcp`; transport: stdio for local, http for remote), `skill`, `code-execution` (`exec`, side), `retrieval`, `model-call` (`modelcall`) | MCP tools are `tool` elements with id `server.tool` and `server: "server"`. Every other tool needs a `provider`: `builtin` for your harness's own tools (Read, Write, Bash), `api` plus `system` naming an `external-system`, or `custom` |
| Context | `system-prompt` (`prompt`), `few-shot` (`fewshot`), `memory` (scope: turn, session, user, project), `knowledge-source` (`knowledge`), `artifact` | |
| Control | `decision`, `parallel` (join), `guardrail` (type), `approval` (approver, timeout), `evaluator` (criteria, threshold), `hook` (**attachedTo**, event: session-start, user-prompt, pre-tool, post-tool, pre-response, stop, subagent-stop, pre-compact, notification; matcher; effect: block, modify, inject, allow, log) | Hooks are your harness's configured hook scripts; they are not in the flow, so give them no connectors |
| Containers | `environment` (`env`: developer-machine, sandbox, vendor-hosted, self-hosted, client-device; isolation, egress), `trust-boundary` (level: internal, third-party, untrusted), `group`, `context-window` (`window`) | |
| Events | `start` (trigger: human, a2a, mcp, parent, schedule, event, api; channel), `intermediate` (`wait`), `end` (outcome: returned, artifact, handoff, escalated, failed, silent), `error` (attachedTo) | |
| Models | `model` (provider, hosting: vendor-api, cloud-marketplace, local), `model-router` (strategy) | Put them outside every container unless the weights run inside one |

## Connectors

`{ "from": "a", "to": "b", "kind": "…", "label"?, "cardinality"?, "mode"?: "parallel" | "async", "order"? }`

| kind | Text | From → to |
| --- | --- | --- |
| `sequence` | `->` | flow node → flow node |
| `delegate` | `=>` | actor → actor; caller waits for the result |
| `handoff` | `=>>` | actor → actor; control leaves for good |
| `return` | `<=` | result coming back |
| `invoke` | `~>` | actor → capability |
| `read` | `..>` / `reads` | context or skill → actor |
| `write`, `read-write` | `..>` / `writes`, `readwrites` | actor → context |
| `message` | `-->` | asynchronous message |
| `produces` | `produces` | actor → artifact |
| `runs-on` | `on` | actor, model call, evaluator → model |

## Run steps

`{ "n": 1, "from": "me", "to": "repo.open_pr", "kind": "invoke", "summary": "Opened the pull request", "durationMs": 900, "tokens": 1200, "status": "ok", "phase": "Ship" }`. `status`: ok, error, retried, skipped. Summaries are past tense and redacted.

## Text syntax in one example

```amn
amn flow "Title"
  models { model main "Model" }
  start human "User asks" via chat
  env sandbox box "Sandbox" egress=allowlist {
    agent me "Agent" on main reads prompt:policy
    subagent a "Helper A", b "Helper B" on main
  }
  mcp gh "Git host" transport=http tools open_pr(write)
  tool read "Read" side=read provider=builtin
  hook fmt "Format on save" at me event=post-tool matcher=Write effect=modify
  start -> me
  me ~> read
  me =>[2, parallel] a, b
  me ~> gh.open_pr : open PR
  me -> end artifact "Pull request"
```

## Lint rules

Errors: **W1** ids unique, kinds and references valid · **W2** connector ends have the right kinds · **W3** a subagent has exactly one parent · **W4** a flow has a start and an end and everything is reachable · **W5** a parallel split has a join · **W6** an approval has approved and rejected branches (and timed out when it has a timeout) · **W7** containers nest strictly.
Warnings: **W8** a write or irreversible call across a boundary passes a guardrail or approval · **W9** every tool states its side · **W10** everything that reasons runs on a model · **W11** loops have a stop condition · **W12** no inferred element alone before an irreversible action. · **W13** hooks and deterministic elements do not run on a model · **W14** every tool says what provides it.
Skill checks: **S1** secret-like strings (error) · **S2** missing title · **S3** over 200 steps · **S4** steps without a summary.
