# design-with-amn

A skill for an agent that works with a person, such as an architect, to design a process and document it in AMN (Agent Modelling Notation). The subject is the person's system, planned or already running, never the agent itself. For an agent drawing its own setup or run, use [`document-my-process`](../document-my-process/).

Copy this folder into your agent's skills directory (for example `~/.claude/skills/design-with-amn`). It needs Python 3.9+ and nothing else. Then ask, for example: "Help me design a refund assistant and document it in AMN."

You get the AMN source, an interactive offline page, and a written description with the decisions made and the questions still open. Anything you have not confirmed is drawn faded.

Inside the AMN repository, `scripts/amn.py`, `scripts/amn_lib/`, `assets/viewer.js` and `references/cheatsheet.md` are copies made by `python3 tools/sync_skill_assets.py`; do not edit them here. Tests: `python3 -m unittest discover -s skills/design-with-amn/tests`.
