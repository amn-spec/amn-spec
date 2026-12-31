# What to ask, and where the answer goes

Use this as a checklist for yourself, not a form to send. Skip what you already know, and ask at most four at a time.

## The shape (ask first)

| Find out | Where it goes in AMN |
| --- | --- |
| What starts it: a person, an event, a schedule, another agent? More than one? | `start`, one per trigger |
| Can outsiders write what comes in? | `untrusted=true` on that start, tool or store |
| What does it produce, and for whom? How else can it finish? | `end`, one per outcome; `gives` for what is handed over |
| Which steps need judgement, and which are fixed rules? | `agent` or `modelcall` for judgement; `gate by=code` or `decision` for rules |
| What does each agent start with, decide and hand on? | `gets`, `does` and `gives` on the agent |
| Is one agent enough? If not, who leads and what does each helper get told? | `agent`, `=>`, `context=brief` or `full` |

## What it can touch

| Find out | Where it goes in AMN |
| --- | --- |
| Which systems and data does it read or change? Whose are they? | `store` for their own data, `system` for others' |
| How does it reach each one: MCP server, API, their own code, or built into the platform? | `tool` with `provider`, or `mcp` |
| Which actions cannot be undone? | `side=irreversible` |
| What must it know before it starts? | `prompt`, `skill` or `store` with `reads` on the agent |
| What must it remember between runs? | `store type=memory scope=…` |

## Control

| Find out | Where it goes in AMN |
| --- | --- |
| Who approves what, above which limit? What if they say no, or never answer? | `gate`, `approver`, `timeout`, and an arrow for each result |
| What enforces a rule if the model ignores it? | `gate by=code`, or a `hook` with `effect=block` |
| What stops a loop or a runaway bill? | `loop max=…`, `max-turns`, `budget` |

## Where it runs

| Find out | Where it goes in AMN |
| --- | --- |
| Their cloud, a vendor's platform, a sandbox, someone's laptop? | `env` kind |
| Can it reach the internet from there? | `egress` |
| Which model, and through which provider or gateway? Any limits on where data may go? | `model` with `provider`, `hosting`, `region`, `gateway` |

## When it goes wrong

Walk each one through the diagram and find the arrow that handles it:

- The input is incomplete, or not something this process handles.
- A lookup finds nothing, or finds two matches.
- An outside system is down or times out, just before or just after an irreversible step.
- The same request arrives twice.
- The approver says no, or does not answer.
- The incoming text tries to give the agent instructions.
- The model is confidently wrong. What would notice?

If nothing in the diagram handles a case, tell the person. Whether to draw it, note it in the description or accept the risk is their choice.
