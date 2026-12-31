# AMN (Agent Modelling Notation) in Mermaid

`amn mermaid` exports any AMN model as a Mermaid flowchart, so a diagram can live in a Markdown file and render on GitHub, GitLab, Notion, Obsidian and most docs sites without any AMN tooling.

```bash
node packages/js/src/cli.js mermaid conformance/valid/01-support-agent.amn -o support.mmd
node packages/js/src/cli.js mermaid model.json --direction=TB    # top to bottom
```

In code: `import { toMermaid } from 'amn-notation'`, or `window.AMN.toMermaid(model)` in the browser bundle.

## How AMN maps onto Mermaid

Mermaid has fewer outlines than AMN, so the export keeps meaning through the closest shape, a class (fill and border) and the line style. The AMN SVG renderer remains the faithful picture; Mermaid is for "good enough, anywhere".

| AMN | Mermaid |
| --- | --- |
| Agent, human | Rounded box (an agent that is delegated to: dashed border) |
| External system | Grey box |
| Tool, MCP server, model call | Hexagon; MCP tools are listed inside their server |
| Tool | The label says its provider (built-in, MCP, API, own code); MCP servers say local stdio or remote HTTP |
| Prompt, skill, artifact | Flag shape |
| Store | Cylinder |
| Decision | Rhombus |
| Gate | Trapezoid; the label says who decides (person, code check, model check) |
| Hook | Inverted trapezoid, joined to its agent by a dotted line with a circle end labelled `hook` |
| Deterministic element (hooks, code gates, `deterministic=true`) | `■` before the name; on a box, plain code runs the steps inside |
| Untrusted input (`untrusted=true`) | `⚠` before the name |
| What an agent gets, does and gives | Lines under its name, such as `Gets: the claim form`; `does` alone has no word before it |
| Loop | `↻` under the name, with its `max` and `budget` |
| Caps (`max-turns`, `budget`) | `max 20 turns · 200k tokens` under an agent's name; `max $10 in total` on a box's title |
| Model an element uses | `on <model>` under its name; models sit in a "Model layer" subgraph as parallelograms |
| Start | Circle with the trigger written under the label |
| End | Double circle with the outcome and what it gives |
| Environment | Subgraph with a thick border; `third-party` or `untrusted` ones get 🔒 and a dash-dot border |
| Sequence, invoke | Solid arrow (invoke thinner) |
| Delegate | Thick arrow; a delegate with no return is labelled `handoff`, and `context` adds `full context` or `brief only` |
| Order (`order=1`) | `step 1` at the start of the line's label; left out of a run |
| Read, write | Dotted arrows (both heads for read-write) |

Inferred elements are drawn faded. Every export ends with a **Key** subgraph that shows one sample of each symbol the diagram uses and explains its line styles; pass `legend: false` (API) to leave it out.

## Example

The support agent from [`conformance/valid/01-support-agent.amn`](../conformance/valid/01-support-agent.amn):

```mermaid
---
title: Support agent
---
flowchart LR
  %% Made with AMN (Agent Modelling Notation): https://amn-spec.org
  start(("⚠ Customer writes<br/>person"))
  subgraph host["Support platform · vendor-hosted"]
    support("Support agent<br/>Gets: the customer's message and past notes<br/>Does: Works out what the customer needs and whether a refund is fair<br/>on General")
    support_policy>"support-policy"]
    history{{"Look up, add notes<br/>own code · writes"}}
    customer_history[("customer-history")]
  end
  subgraph third_party["🔒 third-party"]
    orders{{"Orders<br/>MCP remote · lookup_order (reads), issue_refund (can't undo)"}}
  end
  refund_ok[/"Agent lead approves<br/>person approves"\]
  end_escalated((("Lead takes over<br/>escalated")))
  end_returned((("Reply sent<br/>result<br/>Gives: an answer, or the refund amount")))
  end_escalated_2((("Person takes over<br/>escalated<br/>Gives: the conversation so far")))
  subgraph amn_model_layer["Model layer"]
    main[/"General model"/]
  end
  support_policy -.-> support
  history <-.-> customer_history
  start --> support
  support --> history
  support -->|"lookup_order"| orders
  support --> refund_ok
  refund_ok --> support
  support -->|"issue_refund"| orders
  refund_ok -->|"rejected"| end_escalated
  support --> end_returned
  support --> end_escalated_2
  subgraph amn_key["Key: AMN symbols used here"]
    direction LR
    amn_key_0[/"Model"/]
    amn_key_1(("Start event"))
    amn_key_2("Agent")
    amn_key_3>"Prompt"]
    amn_key_4{{"Tool"}}
    amn_key_5[("Store")]
    amn_key_6{{"MCP server"}}
    amn_key_7[/"Gate: must pass to go on"\]
    amn_key_8((("End event")))
    amn_key_lines["Box with thick border: where it runs<br/>Box with 🔒 and dash-dot border: someone else's system<br/>dotted: reads<br/>dotted both ways: reads and writes<br/>solid arrow: then<br/>thin arrow: calls<br/>⚠ before a name: untrusted text gets in here<br/>Tool labels say who provides it: built-in (agent harness), MCP (local or remote), API, own code"]
    amn_key_0 ~~~ amn_key_1 ~~~ amn_key_2 ~~~ amn_key_3 ~~~ amn_key_4 ~~~ amn_key_5 ~~~ amn_key_6 ~~~ amn_key_7 ~~~ amn_key_8 ~~~ amn_key_lines
  end
  class amn_key_0 model
  class amn_key_1 start
  class amn_key_2 actor
  class amn_key_3 context
  class amn_key_4 capability
  class amn_key_5 context
  class amn_key_6 capability
  class amn_key_7 control
  class amn_key_8 finish
  style amn_key_lines fill:none,stroke:none,text-align:left
  linkStyle 0 stroke-dasharray:2 3
  linkStyle 1 stroke-dasharray:2 3
  linkStyle 3 stroke-width:1px
  linkStyle 4 stroke-width:1px
  linkStyle 7 stroke-width:1px
  style host fill:none,stroke:#111,stroke-width:3px
  style third_party fill:none,stroke:#111,stroke-dasharray:8 3 2 3
  style amn_model_layer fill:#f4f4f4,stroke:#bbb,stroke-dasharray:2 3
  style amn_key fill:none,stroke:#999,stroke-dasharray:2 3
  classDef actor fill:#eef2ff,stroke:#111,stroke-width:2px,color:#111
  classDef delegated fill:#eef2ff,stroke:#111,stroke-width:2px,stroke-dasharray:5 3,color:#111
  classDef system fill:#e5e5e5,stroke:#111,stroke-width:2px,color:#111
  classDef capability fill:#fff4e5,stroke:#111,stroke-width:2px,color:#111
  classDef context fill:#f3eefe,stroke:#111,stroke-width:2px,color:#111
  classDef control fill:#fdecee,stroke:#111,stroke-width:2px,color:#111
  classDef start fill:#fff,stroke:#111,stroke-width:1.5px,color:#111
  classDef finish fill:#fff,stroke:#111,stroke-width:4px,color:#111
  classDef model fill:#e8f8ee,stroke:#111,stroke-width:2px,color:#111
  classDef inferred opacity:0.55,stroke-dasharray:3 3
  class main model
  class start start
  class support actor
  class support_policy,customer_history context
  class history,orders capability
  class refund_ok control
  class end_escalated,end_returned,end_escalated_2 finish
```
