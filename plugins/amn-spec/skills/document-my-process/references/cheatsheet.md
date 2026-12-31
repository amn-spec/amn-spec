# AMN cheatsheet (v0.2)

The full reference is `docs/model.md` in the AMN repository. This page is what you need to write a model.

## Document

```json
{ "amn": "0.2", "mode": "run",
  "meta": { "title": "…", "description": "…", "generatedBy": "agent", "created": "YYYY-MM-DD", "model": "…" },
  "elements": [ … ], "connectors": [ … ], "run": { "steps": [ … ] } }
```

There is one diagram. Add `"mode": "run"` (text: `amn run`) and `run.steps` for a run report; leave both out to draw your setup.

## Elements

Every element: `id` (unique; letters, digits, `-`, `_`), `kind`, optional `label`, `description`, `in` (id of its environment), `model` (a model id, or a list: main one first), `inferred: true`, `badge`, `loop: { until, max, budget }` (`budget` is text such as `"$5"`), `maxTurns` and `budget` (caps, only on an agent or, for everything inside it, an environment), `deterministic: true` (code decides, not a model; on an environment, a script runs the steps inside in arrow order), `untrusted: true` (only on a start, tool, MCP server, store or external system: text written by outsiders gets in here).

| Family | kind (text keyword) | Useful fields |
| --- | --- | --- |
| Actor | `agent`, `human` (role), `external-system` (`system`) | On an agent: `gets` (what it starts with), `does` (the judgement it makes) and `gives` (what it hands on), each a few plain words. An agent you delegated to is just an `agent`; the delegate connector says who leads |
| Capability | `tool` (**side**: read, write, irreversible; **provider**: builtin, mcp, api, custom; `server`; `system`: the outside system it reaches, required for api; **type**: `code` for a shell or code interpreter, `computer` for browser or desktop control), `mcp-server` (`mcp`; transport: stdio for local, http for remote), `model-call` (`modelcall`) | MCP tools are `tool` elements with id `server.tool` and `server: "server"`. Every other tool needs a `provider`: `builtin` for your harness's own tools (Read, Write, Bash), `api` plus `system` naming an `external-system`, or `custom` |
| Context | `prompt`, `skill`, `store` (scope: turn, session, user, project, shared; **type**: `memory` for your own notes and instruction files kept across sessions, `knowledge` for shared documents you search, `database`, `files`), `artifact` | Set `type` when you know it: memory, knowledge base, code-running and computer-use tools each get their own glyph |
| Control | `decision`, `gate` (by: human (default), code, model; timeout), `hook` (**attachedTo**, event: session-start, user-prompt, pre-tool, post-tool, pre-response, stop, subagent-stop, pre-compact, notification; matcher; effect: block, modify, inject, allow, log) | Hooks are your harness's configured hook scripts; they are not in the flow, so give them no connectors |
| Environment | `environment` (`env`: developer-machine, sandbox, vendor-hosted, self-hosted, client-device; trust: internal, third-party, untrusted; isolation; **egress**: internet access from inside, none, allowlist or open; `sites`: the approved sites as text, only with allowlist) | Text `env third-party { … }` for a place you do not control |
| Events | `start` (trigger: human, a2a, mcp, parent, schedule, event, api; channel), `end` (outcome: returned, artifact, handoff, escalated, failed, silent; `gives`: what is handed over) | Give a `returned` end a label or `gives` |
| Models | `model` (provider, hosting: vendor-api, cloud-marketplace, local; `gateway`: id of the gateway it is reached through), `gateway` (a trust layer or LLM proxy in front of models) | Put them outside every environment unless the weights run inside one |

## Connectors

`{ "from": "a", "to": "b", "kind": "…", "label"? }`, plus on a delegate: `returns: false` (a handoff), `count` (a number or `"*"`), `async: true`, `context` (`full` or `brief`). On a delegate or invoke, `order` (1, 2, …) numbers the calls of one agent; the same number means at the same time. A `sequence` from that agent can carry one too. Text: `=>[order=1]`, `~>[order=1]`, `->[order=2]`.

| kind | Text | From → to |
| --- | --- | --- |
| `sequence` | `->` | flow node → flow node |
| `delegate` | `=>`, `=>>` (no return), `=>[3]`, `=>[*, async, context=brief]` | agent or person → agent |
| `invoke` | `~>` | actor, model call or gate → tool, MCP server or model call |
| `read` | `..>` / `reads` | store or artifact → tool or MCP server; prompt, skill, store or artifact → actor (context it was given) |
| `write`, `read-write` | `..>` / `writes`, `readwrites` | tool or MCP server → store or artifact; actor → artifact |

An agent acts on the outside world only through tools; a direct line into an agent means context it was given.

## Run steps

`{ "n": 1, "from": "me", "to": "repo.open_pr", "kind": "invoke", "summary": "Opened the pull request", "durationMs": 900, "tokens": 1200, "status": "ok", "phase": "Ship" }`. `status`: ok, error, retried, skipped. Summaries are past tense and redacted.

## Text syntax in one example

```amn
amn "Title"
  models { model main "Model" }
  start human "User asks" via chat
  env sandbox box "Sandbox" egress=allowlist sites="github.com, npm" {
    agent me "Agent" on main reads prompt:policy
      gets="the issue"
      does="Decides what to change and writes the fix"
    agent a "Helper A" on main does="Finds where the bug is"
    agent b "Helper B" on main does="Checks the fix for mistakes"
    tool files "Read, Write" side=write provider=builtin readwrites store:notes
    hook fmt "Format on save" at me event=post-tool matcher=Write effect=modify
  }
  env third-party {
    mcp gh "Git host" transport=http tools open_pr(write)
  }
  start -> me
  me ~> files
  me => a, b
  me -> gate ok "Person approves" -> me
  ok -> end failed "Stopped" : rejected
  me ~> gh.open_pr : open PR
  me -> end artifact "Pull request" gives="the fix and its tests"
```

## Lint rules

Error: **invalid**: the document is malformed (unknown kind, missing reference, a connector between the wrong kinds).
Warnings: **flow-complete** a start, an end, everything reachable · **return-stated** a `returned` end has a label or `gives` · **gate-reject-path** a person's gate draws its rejected branch · **unguarded-write** a write or irreversible call into another environment has a gate or a blocking hook before it · **direct-store-write** an agent writes a store only through a tool · **tool-side-effect** every tool states its side · **tool-provider** every tool says what provides it · **model-stated** everything that uses a model names it · **environment-stated** every agent is in an environment with an `env` kind or `trust: third-party` · **no-internet** nothing in an `egress: none` environment calls an outside service · **deterministic-no-model** hooks and code do not name a model · **loop-limit** loops have a stop condition or a limit.
Skill checks: **secret** secret-like strings (error) · **page-title** missing title · **inferred-irreversible** an inferred element makes an irreversible call · **run-size** over 200 steps · **step-summary** steps without a summary.
