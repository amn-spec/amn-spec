# document-my-process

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

## Install

Copy this folder into your agent's skills directory (for example `~/.claude/skills/document-my-process`). It works with any agent that supports Agent Skills, and needs Python 3.9+ and nothing else: the AMN tools and the viewer are vendored in `scripts/amn_lib/` and `assets/viewer.js`. The agent follows the steps in [`SKILL.md`](SKILL.md).

Quick check: `python3 scripts/amn.py skeleton run -o model.json && python3 scripts/amn.py page model.json -o report.html`.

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

## Working on this skill

Inside the AMN repository, regenerate the vendored files with `python3 tools/sync_skill_assets.py` and run the tests with `python3 -m unittest discover -s skills/document-my-process/tests`.
