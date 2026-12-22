# Description template

Write the `.md` file in this order, for a reader who has not seen the diagram. Keep it to about a page. Leave out a section only when there is nothing to put in it.

```markdown
# <Process name>

<One paragraph: what it does, for whom, and why it exists. Say whether it is planned or already running.>

Diagram: <process>.html · Source: <process>.amn

## How it works

<Numbered steps in the order they happen. Each says who or what acts, what it uses, and what comes out. Use the labels from the diagram.>

## Other ways it can end

<One line for each rejection, escalation and failure: what triggers it, and who picks it up.>

## Safeguards

<Approvals, limits and checks: what each one stops, and whether a person, plain code or a model enforces it.>

## Decisions

| Decision | Why |
| --- | --- |
| <What the person chose> | <The reason they gave, or "Agreed from the draft", or "No reason given"> |

## Still open

<Every element still drawn faded in the diagram, and every unhandled case from the walkthrough, with who can answer it if known.>
```

"Decisions" holds only what the person decided. Your own suggestions that they have not agreed to belong under "Still open".
