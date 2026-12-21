# AMN in Mermaid

`amn mermaid` exports any AMN model as a Mermaid flowchart, so a diagram can live in a Markdown file and render on GitHub, GitLab, Notion, Obsidian and most docs sites without any AMN tooling.

```bash
node packages/js/src/cli.js mermaid examples/support.amn -o support.mmd          # flow view
node packages/js/src/cli.js mermaid model.json --view=structure --direction=TB    # structure view, top to bottom
```

In code: `import { toMermaid } from 'amn-notation'`, or `window.AMN.toMermaid(model)` in the browser bundle.

## How AMN maps onto Mermaid

Mermaid has fewer outlines than AMN, so the export keeps meaning through the closest shape, a class (fill and border) and the line style. The AMN SVG renderer remains the faithful picture; Mermaid is for "good enough, anywhere".

| AMN | Mermaid |
| --- | --- |
| Agent, subagent, human | Rounded box (subagent: dashed border) |
| Orchestrator | Subroutine box (double side borders) |
| External system | Grey box |
| Tool, MCP server, skill, exec, retrieval, model call | Hexagon; MCP tools are listed inside their server |
| System prompt, few-shot, artifact | Flag shape |
| Memory, knowledge source | Cylinder |
| Decision, parallel (+), evaluator (✓) | Rhombus |
| Guardrail, approval | Trapezoid |
| Hook | Inverted trapezoid, joined to its agent by a dotted line with a circle end labelled `hook` |
| Deterministic element (hooks, `deterministic=true`) | `■` before the name |
| Tool | Hexagon; the label says its provider (built-in, MCP, API, own code); MCP servers say local stdio or remote HTTP |
| Start, wait | Circle with the trigger written under the label |
| End | Double circle with the outcome |
| Model, model router | Parallelogram in a "Model layer" subgraph |
| Environment, trust boundary (🔒), group, context window | Subgraph: thick, dash-dot and dashed borders |
| Sequence, invoke | Solid arrow (invoke thinner) |
| Delegate, handoff | Thick arrow (handoff labelled) |
| Return, read, write, produces, message | Dotted arrows, with the kind in the label where needed |
| Runs on | Long-dashed line with no head |

Inferred elements are drawn faded. Every export ends with a **Key** subgraph that shows one sample of each symbol the diagram uses and explains its line styles; pass `legend: false` (API) to leave it out.

## Example

The support agent from the spec's language guide:

```mermaid
---
title: Support agent
---
flowchart LR
  start(("Customer writes<br/>person"))
  subgraph host["Support platform · vendor-hosted"]
    support("Support agent")
    support_policy>"support-policy"]
    good_replies>"good-replies"]
    customer_history[("customer-history")]
  end
  subgraph third_party["🔒 third-party"]
    orders{{"Orders<br/>MCP · lookup_order (read), issue_refund (irreversible)"}}
  end
  refund_ok[/"Agent lead approves"\]
  end_escalated((("Lead takes over<br/>escalated")))
  end_returned((("result")))
  end_escalated_2((("escalated")))
  subgraph amn_model_layer["Model layer"]
    main[/"General model"/]
  end
  support -.-|"runs on"| main
  support_policy -.-> support
  good_replies -.-> support
  support <-.-> customer_history
  start --> support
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
    amn_key_3>"System prompt"]
    amn_key_4>"Few-shot examples"]
    amn_key_5[("Memory")]
    amn_key_6{{"MCP server"}}
    amn_key_7[/"Human approval"\]
    amn_key_8((("End event")))
    amn_key_lines["Box with thick border: where it runs<br/>Box with 🔒 and dash-dot border: trust boundary<br/>dashed, no head: runs on a model<br/>dotted: reads context<br/>dotted both ways: reads and writes<br/>solid arrow: then<br/>thin arrow: calls a capability"]
    amn_key_0 ~~~ amn_key_1 ~~~ amn_key_2 ~~~ amn_key_3 ~~~ amn_key_4 ~~~ amn_key_5 ~~~ amn_key_6 ~~~ amn_key_7 ~~~ amn_key_8 ~~~ amn_key_lines
  end
  class amn_key_0 model
  class amn_key_1 start
  class amn_key_2 actor
  class amn_key_3 context
  class amn_key_4 context
  class amn_key_5 context
  class amn_key_6 capability
  class amn_key_7 control
  class amn_key_8 finish
  style amn_key_lines fill:none,stroke:none,text-align:left
  linkStyle 0 stroke-dasharray:10 5
  linkStyle 1 stroke-dasharray:2 3
  linkStyle 2 stroke-dasharray:2 3
  linkStyle 3 stroke-dasharray:2 3
  linkStyle 5 stroke-width:1px
  linkStyle 8 stroke-width:1px
  style host fill:none,stroke:#111,stroke-width:3px
  style third_party fill:none,stroke:#111,stroke-dasharray:8 3 2 3
  style amn_model_layer fill:#f4f4f4,stroke:#bbb,stroke-dasharray:2 3
  style amn_key fill:none,stroke:#999,stroke-dasharray:2 3
  classDef actor fill:#eef2ff,stroke:#111,stroke-width:2px,color:#111
  classDef subagent fill:#eef2ff,stroke:#111,stroke-width:2px,stroke-dasharray:5 3,color:#111
  classDef system fill:#e5e5e5,stroke:#111,stroke-width:2px,color:#111
  classDef capability fill:#fff4e5,stroke:#111,stroke-width:2px,color:#111
  classDef context fill:#f3eefe,stroke:#111,stroke-width:2px,color:#111
  classDef control fill:#fdecee,stroke:#111,stroke-width:2px,color:#111
  classDef start fill:#fff,stroke:#111,stroke-width:1.5px,color:#111
  classDef finish fill:#fff,stroke:#111,stroke-width:4px,color:#111
  classDef wait fill:#fff,stroke:#111,stroke-width:1.5px,color:#111
  classDef model fill:#e8f8ee,stroke:#111,stroke-width:2px,color:#111
  classDef inferred opacity:0.55,stroke-dasharray:3 3
  class main model
  class start start
  class support actor
  class support_policy,good_replies,customer_history context
  class orders capability
  class refund_ok control
  class end_escalated,end_returned,end_escalated_2 finish
```
