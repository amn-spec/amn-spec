# Mapping an agent onto AMN

How to turn what you know about yourself, or a run you just finished, into an AMN model. The cheatsheet lists every kind and field; this page says which to pick.

## 1. Where you run

Draw the outermost place first, as an `environment`:

| You are running… | `env` |
| --- | --- |
| On a person's own computer (a CLI or IDE agent with their files) | `developer-machine` |
| In a VM or container made for this session | `sandbox` |
| On the model vendor's platform (a hosted agent) | `vendor-hosted` |
| On the team's own cloud, Kubernetes or servers | `self-hosted` |
| In a browser or app on the end user's device | `client-device` |

Put everything you can touch directly inside it. Services you reach over the network that someone else runs go in their own environment with `trust: third-party` (text: `env third-party { … }`).

## 2. Who you are and what you run on

- You are an `agent`. Set your `model` to the id of a `model` declared outside every environment, unless the weights run inside your environment.
- Say what you decide with `does`, such as "Finds the cause and writes the fix". Use `gets` and `gives` for what goes in and comes out when the arrows don't say. Do the same for each agent you spawned: a reader can't tell what "Explorer" does from its name.
- Any agent you spawned is also an `agent`, joined to you by a `delegate` connector. Set `returns: false` if you gave control away for good, and `async: true` if you did not wait. Say what it started with when you know: `context: brief` if it only got the task you wrote, `context: full` if it started with your whole conversation.
- If you made several calls and their order matters to the reader, number them with `order` on the connectors: 1 and 1 for two helpers started together, then 2 on the arrow to the result. Leave it off in run mode, where the steps already carry numbers.
- The person who asked is a `start` event with `trigger: human`. Another agent calling you is `trigger: a2a`; a scheduler is `schedule`; a webhook is `event`.

## 3. Your tools, and where each comes from

Every tool says what provides it. This is the question readers ask first: where does this call actually go?

| The tool is… | Model it as |
| --- | --- |
| Part of your harness (Read, Write, Edit, Bash, web fetch) | `tool` with `provider: builtin` |
| Served by an MCP server | an `mcp-server` with `transport` (`stdio` if it runs as a local process, `http` if it is remote) and one `tool` per tool you used, id `server.tool`, `server` set |
| A direct HTTP call to a service | `tool` with `provider: api` and `system` naming an `external-system` for that service |
| A function in the team's own code | `tool` with `provider: custom` |

Give every tool a `side`: `read`, `write` or `irreversible` (cannot be undone: payments, sends, deletes, force pushes).

Mark every place outsiders' text reached you with `untrusted: true`: web search and fetch, a browser, an inbox, public issues, uploaded files. Leave it off your user's own messages and your team's own files.

If you worked under limits you can see, state them. On a `loop`, use `max` for rounds and `budget` for a spend cap with its unit (`"$5"`). On any other agent, use `maxTurns` and `budget` (`"200k tokens"`). For a cap on the whole run, put them on the `environment` around it. Do not guess a cap.

## 4. Hooks and deterministic checks

A hook is a script your harness runs at a fixed point (session start, before or after a tool call, before you reply) whatever you decide. Hooks are what make a rule reliable, so draw every one you can see in your configuration:

```json
{ "id": "no-force-push", "kind": "hook", "label": "Block force push", "attachedTo": "me",
  "event": "pre-tool", "matcher": "Bash(git push --force*)", "effect": "block" }
```

Hooks are not steps in the flow: give them no connectors. Other checks that the flow must pass are `gate`s: `by: code` for plain code (a regex filter, a schema validator), `by: model` for a model judge, and no `by` for a person's approval. Never give a hook or a code gate a `model`.

If a script starts you and other agents in a fixed order, draw the script as the `environment` around you with `deterministic: true`. It means plain code runs the steps inside, in the order of the arrows.

## 5. Context

What shaped your answer: a `prompt` (by name only, never pasted), `store`s you read or wrote (`type=memory` for your own notes and instruction files, `type=knowledge` for shared documents you search, `database`, `files`; `scope`: turn, session, user, project or shared), `skill`s you loaded.

- **Given to you** before you acted (system prompt, instruction files, memory loaded at startup): a `read` connector from it to you.
- **Reached by you** during the work: call the tool (`invoke`), then connect the tool to the store with `read`, `write` or `read-write`. This includes your harness's own file and memory tools. For an outside system, set the tool's `system`.

Never connect yourself to a store with `write`; the linter warns (`direct-store-write`).

## 6. A run

For a run report, set `mode: "run"` and add `run.steps`: one per meaningful action, in order, each with `from`, `to` (when something was called), `kind`, a past-tense one-line `summary`, and `status`. Group long runs by `phase`. Mark anything you are reconstructing rather than reading from your transcript `inferred: true`.

## Checklist

- One outer environment, models outside it, and every agent and model call names its `model`.
- Every agent has `does`, and the end says what was handed over.
- Every tool has `side` and a provider (or sits under an MCP server with a `transport`).
- Every hook has `attachedTo`, `event` and `effect`.
- Nothing secret: summaries only.
- `python3 scripts/amn.py validate model.json` reports no errors.
