---
name: document-my-process
description: Draw your own setup, or the run you just finished, as an interactive AMN (Agent Modelling Notation) diagram page (one offline HTML file). Use when asked to document, diagram, explain or report how you did a task or how you are built, including as a draw.io or Lucid file.
---

# document-my-process

Turn what you just did, or how you are built, into one self-contained HTML page drawn in AMN (Agent Modelling Notation). The page has the diagram with its key, a detail panel for every element, a step-by-step run scrubber, and downloads for the JSON model, AMN text, SVG and draw.io.

Everything you need is in this folder. It needs Python 3.9+ and nothing else, except that the draw.io export also needs Node.js.

## When to use

- The user asks "document how you did that", "draw your setup", "diagram this agent", or wants a run report.
- At the end of a long task, as a report attached to the output.
- In CI or on a schedule, to keep an architecture page in step with an agent repository.

## Workflow

1. **Collect.** From your own context, list: where you run (environment), the model you run on, your tools and MCP servers, skills you loaded, agents you delegated to, stores (memory, files, knowledge bases) you read or wrote, and who asked. For a run, walk your transcript and note each meaningful step: who acted, what they called, a one-line summary of the input and the result, timing if known, and status.
2. **Redact.** Never paste prompts, secrets, tokens, personal data or file contents. Summarise them. Refer to a system prompt by name only.
3. **Model.** Write an AMN JSON model with no coordinates. Start from a skeleton:
   `python3 scripts/amn.py skeleton setup -o model.json` (your setup) or `python3 scripts/amn.py skeleton run -o model.json` (a run report), then rename, delete and add elements to match what you observed. See `references/cheatsheet.md` for every kind and field, `references/modelling-guide.md` for how to map an agent onto AMN, and `references/examples/` for worked models.
4. **Validate.** `python3 scripts/amn.py validate model.json`. Fix every error (`invalid`, `secret`). Warnings are advice; fix them when you can.
5. **Build the page.** `python3 scripts/amn.py page model.json -o report.html --view exploded --summary "One paragraph on what this shows"`, or `--view collapsed` for a big diagram (see [Choosing a view](#choosing-a-view)). The builder refuses models that contain anything shaped like a secret.
6. **Deliver.** Save or attach `report.html` where the user asked, and give a two-line summary of what the page shows.

## Rules

- **Honesty over polish.** Mark anything you did not directly observe with `"inferred": true` (elements, connectors or run steps). The viewer draws inferred items faded. Never invent tools, models or steps.
- **What each agent does.** Give yourself and every agent you delegated to a `does`: the judgement it makes, in under about ten words, not its name again. Add `gets` (what it starts with) and `gives` (what it hands on) where the arrows don't already say it. Describe the job, never your private reasoning. On the end, say what was handed over with `label` or `gives`.
- **Side effects.** Give every tool a `side`: `read`, `write` or `irreversible`.
- **Where tools come from.** Give every tool a `provider`: `builtin` for your harness's own tools (Read, Write, Bash, web fetch), `api` with `system` naming the `external-system` it calls, or `custom`. Put MCP tools under their `mcp-server` and set its `transport` (`stdio` for a local server, `http` for a remote one).
- **Reach things through tools.** Connect stores you used to the tool that read or wrote them, not to yourself. Draw a direct `read` line to yourself only for context you were given, such as a system prompt or a memory file loaded at startup.
- **Untrusted input.** Set `untrusted: true` on each start, tool, MCP server, store or external system where text written by outsiders reached you, such as web pages, inbound email or public issues.
- **Hooks.** Draw each hook your harness runs (settings hooks, pre-commit checks, policy scripts) as a `hook` with `attachedTo` your agent, its `event`, `matcher` and `effect`. Mark other pure-code checks `deterministic: true`. Only draw hooks you can see in your configuration; mark guesses `inferred`.
- **Models.** Give every agent and model call a `model`. Mark plain-code checks as gates with `by: code`.
- **Bounded size.** Above about 30 elements, use the [collapsed view](#choosing-a-view) instead of leaving things out. Runs over about 200 steps: give each step a `phase` and collapse to one step per phase.
- **Where it runs.** Always draw at least the outermost environment (`developer-machine`, `sandbox`, `vendor-hosted`, `self-hosted` or `client-device`). On a sandbox, state its internet access when you know it: `egress` is `none`, `allowlist` (with `sites` naming the approved ones) or `open`. Leave it out if you would be guessing.

## Choosing a view

Choose the view on purpose for each diagram, and pass it to `page` and `drawio`:

- **`--view exploded`** draws every tool, skill, store and hook as its own shape. Use it for small diagrams, and when the point is to show how the parts connect.
- **`--view collapsed`** lists them inside each agent's box. Use it above about 30 elements, 4 skills or 4 subagents, or when lines cross so much that the flow is hard to follow. Nothing is left out: shared stores, outside systems and the flow keep their shapes and lines.

Both draw the same model, so never drop elements to make a diagram fit. The page has a button to switch views, but exported pictures and `.drawio` files do not, so pick the one that reads best as a still picture. Say which view you used and that the other is available.

## Exporting to draw.io or Lucid

When someone wants to edit the diagram in draw.io (diagrams.net) or Lucid, give them a `.drawio` file. One file serves both:

```sh
python3 scripts/amn.py drawio model.json --view exploded -o report.drawio
```

- **draw.io:** File > Open, or drag the file onto the canvas.
- **Lucid:** on the Documents page, New > Import documents. Any plan can import, but only paid plans can edit the result.
- **Icons missing after the import?** Export again with `--icons image`.
- **No Node.js?** This command needs it. Without it, build the page and tell them to press its **draw.io** button, which downloads the same file.

Never write or edit `.drawio` XML by hand. Changes made in draw.io or Lucid do not come back into the AMN source, so say that, and make later changes in the source and export again.

## If you cannot run code

Write the diagram in AMN text instead, in a fenced code block tagged `amn`, which any AMN renderer can draw later:

```amn
amn "Fixing the login bug"
  models { model main "My model" }
  start human "User asks" via cli
  env developer-machine laptop "Developer laptop" {
    agent me "Coding agent" on main does="Finds the cause and writes the fix"
    tool shell "Shell" side=write provider=builtin
  }
  start -> me
  me ~> shell
  me -> end returned "Fix explained"
```

## Other commands

- `python3 scripts/amn.py text model.json`: print the model as AMN text.
- `python3 scripts/amn.py parse diagram.amn -o model.json`: turn AMN text into a JSON model.
- `scripts/validate FILE` and `scripts/build-page FILE [-o OUT]` are short aliases.
