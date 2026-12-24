# AMN (Agent Modelling Notation)

Draw AI agents and workflows as diagrams that show what matters: how a run starts and ends, which model each step uses, where each agent runs, what each tool can change, and where a person must say yes.

[AMN](https://amn-spec.org) is an open notation. This plugin teaches Claude to use it, checks each diagram for gaps such as an irreversible action with no approval, and builds an interactive page you can open offline.

## What it adds

| Skill | Use it to |
| --- | --- |
| `/amn-spec:design-with-amn` | Design or document a system with Claude. Claude drafts the diagram, asks what it needs to know, and marks what is still assumed |
| `/amn-spec:document-my-process` | Have Claude draw its own setup, or the run it just finished |

Claude also picks the right skill when you ask in your own words.

## Install

In Claude Code:

```text
/plugin install amn-spec --marketplace amn-spec/amn-spec
```

## Try it

- "Help me design a refund assistant and draw it in AMN. Customers email us, and refunds over 100 need a person's approval."
- "Here is our invoice workflow. Document it in AMN and tell me where it could go wrong."
- "Draw how you did that task as an AMN run report."
- "Give me that diagram as a draw.io file."

## What you get

- **An HTML page** with the diagram, its key, and details for every element. A run report also replays the steps.
- **The source** as AMN text or JSON, which you can edit and keep in Git.
- **A written description**, when you design a system with Claude.
- **A `.drawio` file** if you ask for one, which opens in draw.io and imports into Lucid.

## Requirements

Python 3.9 or later. The draw.io export from the command line also needs Node.js; without it, use the **draw.io** button on the page. There is nothing else to install.

## What it runs, and your data

- Claude runs the Python script inside each skill (`scripts/amn.py`) to check diagrams and build files. The draw.io export runs the bundled `assets/viewer.js` in Node.js.
- The scripts and the pages they build make no network requests, and the plugin collects no data. Files are written where you ask. Pages and exports carry a link to amn-spec.org, which is only opened if you click it.
- The plugin adds no hooks, MCP servers or background processes.
- The page and draw.io builders refuse a diagram that contains anything shaped like a common secret key. That check can't recognise every secret, so read a page before you share it.

## Help

If something doesn't work, ask Claude to run the skill's `validate` command and show you the message, or [open an issue](https://github.com/amn-spec/amn-spec/issues). Report security problems [privately](https://github.com/amn-spec/amn-spec/security).

The code is MIT licensed. The AMN specification and icons are CC BY 4.0.
