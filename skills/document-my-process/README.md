# document-my-process

> **Status: working (AMN 0.2).** Copy this folder into your agent's skills directory (for example `~/.claude/skills/document-my-process`) or any agent that supports Agent Skills. It needs Python 3.9+ and nothing else: the AMN tools and the viewer are vendored in `scripts/amn_lib/` and `assets/viewer.js`.
>
> Quick check: `python3 scripts/amn.py skeleton run -o model.json && python3 scripts/amn.py page model.json -o report.html`.
>
> Inside the AMN repository, regenerate the vendored files with `python3 tools/sync_skill_assets.py` and run the tests with `python3 -m unittest discover -s skills/document-my-process/tests`.

A skill that lets any agent turn what it just did, or how it is built, into a single interactive web page drawn in AMN. It works with any agent that supports skills.

## When it runs

- On request: "document how you did that" or "draw your setup".
- At the end of a long task, as a run report attached to the output.
- In CI or on a schedule, to keep an architecture page in sync with an agent repository.

## What it produces

One self-contained HTML file that works offline, with:

1. A title, a one-paragraph summary written by the agent, and the date and model.
2. A **diagram** of the agent's setup, with its key: where it runs, which models it uses, its system prompt (summarised, never pasted), tools and where each comes from, MCP servers, skills, stores, hooks and the agents it delegated to.
3. For a run report, the **numbered steps** of this execution, each clickable to show the call, redacted arguments, duration and a result summary.
4. Filters to hide low-value steps, and a timeline scrubber to replay the run.
5. Download buttons for the JSON model, AMN text, SVG and an editable draw.io file (which Lucid can import).

## SKILL.md (original design)

```markdown
---
name: document-my-process
description: Draw your own setup or the run you just finished as an interactive AMN (Agent Modelling Notation) page. Use when asked to document, diagram, explain or report how you did a task.
---

1. Collect: list your environment, models, tools, MCP servers, skills, delegated agents and stores from your
   own context. For a run, walk your transcript and record each step: actor,
   capability called, inputs (summarised), outputs (summarised), timing.
2. Redact: drop secrets, tokens, personal data and file contents. Summarise
   prompts; never copy them. Mark anything you are unsure about as `inferred`.
3. Model: emit an AMN JSON document (schema in references/schema.json).
   No coordinates needed.
4. Validate: run scripts/validate (schema + lint). Fix every error.
5. Render: run scripts/build-page model.json > report.html, which inlines the
   viewer and the model into one file.
6. Deliver: save the page where the user asked, or attach it, and give a
   two-line summary of what the page shows.
```

## Bundled files

```text
document-my-process/
├── SKILL.md
├── references/
│   ├── schema.json        AMN JSON Schema
│   ├── cheatsheet.md      catalogue and arrow tokens, about two pages
│   └── examples/          three worked models used as few-shot examples
├── scripts/
│   ├── validate           schema check and lint
│   └── build-page         inline viewer and model into one HTML file
└── assets/
    └── viewer.js          the AMN web viewer component
```

## Guardrails

- **Honesty over polish.** Anything the agent did not observe is marked `inferred`. The viewer draws inferred elements with a faded outline, and `validate` warns when an inferred element makes an irreversible call.
- **No secret leakage.** Redaction runs before modelling, and the build script refuses to inline strings that match common secret patterns.
- **Bounded size.** Runs over about 200 steps collapse into expandable phases.
- **Works without scripts.** If the agent cannot run code, it emits the text syntax in a Markdown code block, which any AMN renderer can draw later.
