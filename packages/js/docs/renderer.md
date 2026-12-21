# Renderer and viewer

`render(model, { view, theme, tint, idPrefix })` draws an AMN JSON model as a
standalone SVG; `layout(model, { view })` returns the geometry it uses, and
`viewFilter(model, view)` says which elements and connectors a view shows.
`<amn-viewer>` (src/viewer.js) wraps them in an interactive page component.
No coordinates are needed in the model; `x`, `y`, `w`, `h` hints are ignored.

## Views

| View | Shows |
| --- | --- |
| `flow` | everything |
| `structure` | actors, capabilities, context, containers, models; no events, control elements or sequence connectors |
| `deployment` | containers, actors, capabilities, memory, models, evaluators/guardrails that run on a model, and events that receive messages; the model band is always on |
| `run` | like `flow`, with the connectors used by `run.steps` numbered (steps without a matching connector are numbered on their element) |
| `context` | the focus actor (`view.focus`, else the first agent) and everything it reads, inside its context window (a virtual one is drawn when the model has none) |

Containers left with nothing visible are dropped.

## Layout algorithm

1. **Graph.** Tools that belong to a visible MCP server are folded into the
   server node: its sub-label lists the tools with side-effect marks
   (`(r)`, `(w)`, `(!)`), and connectors to `server.tool` attach to the server
   and take the tool name as their label. Error events sit on their host's
   bottom edge. Top-level models go to the model band.
2. **Compound layout, bottom-up.** Each container lays out its direct
   children; a child container is one block sized by its own inner layout, so
   containers nest strictly and never overlap. A connector between
   descendants of two different children is attributed to those children at
   that level.
3. **Satellites.** Within a level, a context element (prompt, few-shot,
   memory, knowledge, artifact, or a skill that is only read) linked to exactly
   one sibling by read/write/produces connectors is placed above it; a
   capability invoked by exactly one sibling actor is placed below it. A child
   container whose only links are non-flow links to one sibling is placed
   above that sibling. The main item and its satellites form one block.
4. **Ranking.** Blocks are ranked by longest path over flow connectors
   (sequence, delegate, handoff, message); invoke/read/write links are used
   only for blocks that have no flow connectors. Cycles are broken by
   reversing DFS back edges. Sources are pulled next to their successors.
   Items entered only from outside their container are ranked after the items
   that precede them in the global flow order.
5. **Ordering.** Long edges get dummy vertices; eight barycentre sweeps reduce
   crossings, keeping the best order.
6. **Coordinates.** Vertical positions come from alternating sweeps that pull
   each block towards its neighbours' connection points, solved under order
   and gap constraints with pool-adjacent-violators, then a straightening pass.
   Column gaps are sized for the routing tracks and edge labels they hold.
7. **Model band.** Each top-level model is placed under the mean x of the
   elements that run on it, then de-overlapped. Models inside a container get a
   row at the bottom of that container.
8. **Routing.** Forward connectors run right-to-left-port through per-channel
   tracks (fan-outs and fan-ins share a trunk). Satellite links are short
   vertical lines. Everything else — back edges, links to containers placed
   above, runs-on lines to the band, and any structured route that would cross
   a node — is routed by A* over a sparse orthogonal grid around the nodes,
   with penalties for bends, for crossing container borders the connector does
   not logically cross, and for running along other connectors (runs-on lines
   to the same model are encouraged to merge). Labels go on the best free
   segment with a white halo; gate marks are drawn where a connector crosses an
   environment or trust boundary it actually crosses.

The output is deterministic: no randomness, stable sorts, and model order as
the tie-breaker.

## SVG

Each element is `<g class="amn-el" data-id data-kind data-family>`, each
connector `<g class="amn-conn" data-index data-kind data-from data-to>` with its
label in a later `<g class="amn-conn-label" data-index>`. Styles are embedded
and scoped to the SVG's id (`idPrefix`, default `amn`), so several diagrams can
share a page. Shapes are outline-only with `currentColor`; `tint: false` drops
the subtle family fills; `theme: 'dark'` swaps the palette.

## Viewer

`<amn-viewer>` takes a `model` property, a `src` attribute (URL, or `#id` of a
`<script type="application/json">` / `text/amn` element), or an inline child
`<script type="text/amn">`. It offers:

- view tabs (flow, structure, deployment; run when the model has steps;
  context when it has a reasoning element), arrow keys move between tabs;
- light/dark toggle (follows `prefers-color-scheme` until toggled);
- pan by dragging, zoom with the wheel, `+`/`-` buttons or keys, Fit (`0`);
- click, or Tab then Enter, on an element or connector to open its details:
  label, kind, family, container, description, attributes, inferred/observed,
  incoming and outgoing connectors (clickable); Esc closes;
- in the run view, a step list with summary, duration, tokens and status;
  clicking a step highlights its elements and connector; a play button and
  scrubber step through the run; a filter hides low-value steps (retried,
  skipped, reads);
- downloads of the model as JSON, as AMN text, and the current view as SVG.

Everything lives in shadow DOM with its own styles; no fonts or other
resources are fetched.

## Build and CLI

- `npm run build` bundles `src/browser.js` and its imports into
  `dist/amn.js`, a classic script that defines `<amn-viewer>` and
  `window.AMN = { parse, print, lint, render, layout, viewFilter, load }`.
- `amn render <file> [-o out.svg] [--view flow] [--theme dark] [--no-tint]`
- `amn page <file> [-o out.html] [--title T] [--summary S]` writes one
  self-contained HTML file with the viewer and the model inlined. It refuses
  models containing strings that look like secrets (cloud keys, GitHub and
  Slack tokens, `sk-` API keys, private keys, JWTs, bearer tokens).
- `node scripts/render-examples.mjs` renders the conformance fixtures to
  `examples/rendered/`.

## Known limits

Dense diagrams (more than about 25 elements) can get busy around the
channels where many connectors meet, and runs-on lines from elements with
capabilities underneath detour around them. Elements placed outside a
container that sit between elements inside it in the flow (a decision written
at the top level of an otherwise enclosed flow) produce long connectors in
and out of the container.

## Key (legend)

Every rendered diagram ends with a key, drawn by `src/render/legend.js`. It lists only what the diagram uses: each element kind (start and end events by trigger and outcome, environments by type), containers, connector kinds, and markers (boundary gates, fan-out counts, model badges, loops, locks, inferred items), in a stable order and in as many columns as fit the diagram's width. Pass `legend: false` to `render()` to leave it out, for example when embedding a diagram next to a shared key. `legendItems(layout)` returns the entries without drawing them.
