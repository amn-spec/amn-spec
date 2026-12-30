# Renderer and viewer

`render(model, { view, theme, tint, idPrefix, legend, credit })` draws an AMN JSON model
as a standalone SVG; `layout(model, { view })` returns the geometry it uses, and
`viewFilter(model, view)` works out the model band and the run-step numbers.
`<amn-viewer>` (src/viewer.js) wraps them in an interactive page component.
No coordinates are needed in the model; `x`, `y`, `w`, `h` hints are ignored.

## One diagram, plus run mode

AMN 0.2 has one diagram, and every element and connector is drawn. The only
option is run mode: pass `view: 'run'` (or give a model with `mode: "run"`)
and the connectors used by `run.steps` are numbered (steps without a matching
connector are numbered on their element). Environments left with nothing
inside are dropped.

## Layout algorithm

1. **Graph.** Tools that belong to a visible MCP server are folded into the
   server node: its sub-label lists the tools with side-effect marks
   (`(r)`, `(w)`, `(!)`), and connectors to `server.tool` attach to the server
   and take the tool name as their label. Top-level models go to the model band.
2. **Compound layout, bottom-up.** Each container lays out its direct
   children; a child container is one block sized by its own inner layout, so
   containers nest strictly and never overlap. A connector between
   descendants of two different children is attributed to those children at
   that level.
3. **Satellites.** Within a level, a context element (prompt, skill,
   store or artifact) linked to exactly one sibling by read/write connectors is
   placed above it; a
   capability invoked by exactly one sibling actor is placed below it. A store,
   artifact or system that only that tool reaches is stacked under the tool. A child
   container whose only links are non-flow links to one sibling is placed
   above that sibling. The main item and its satellites form one block.
4. **Ranking.** Blocks are ranked by longest path over flow connectors
   (sequence and delegate); invoke/read/write links are used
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
   elements that name it in `model`, then de-overlapped. No lines join them, except through a `gateway`:
   each element's badge names its model. Models inside a container get a
   row at the bottom of that container. Gateways take a row above the models
   they front, wherever they are declared.
8. **Routing.** Forward connectors run right-to-left-port through per-channel
   tracks (fan-outs and fan-ins share a trunk). Satellite links are short
   vertical lines. Everything else — back edges, links to containers placed
   above, and any structured route that would cross
   a node — is routed by A* over a sparse orthogonal grid around the nodes,
   with penalties for bends, for crossing container borders the connector does
   not logically cross, and for running along other connectors. Labels go on
   the best free segment with a white halo, and labels of parallel connectors
   between the same two elements are merged with ` · `. A gate mark is drawn
   only on the calls the `unguarded-write` lint rule flags.
9. **Clearing up.** `src/render/tidy.js` then scores every line: pixels run on
   top of or within 20 px of another line or 8 px of its label, crossings, bends, short jogs, running
   along a box or a shape, and whether its label has a stretch of line to
   itself. Lines that score badly are taken up, worst first, and routed again
   around the rest, with a choice of ports along each side; a new route is kept
   only if it scores better. Only lines of one fan (same kind, and the same
   source or the same target) may share a trunk, and a fan forks early enough
   to leave room for the labels on its branches. Lines from different shapes
   that carry a label each get an arrowhead of their own. The work is capped by a count
   of search steps, not by time, so the drawing never depends on the machine.
   Last, lines into the top of an MCP server stop at its back plate, and labels
   are placed clear of arrowheads, so every line shows which way it goes.
10. **Making room.** `src/render/crowding.js` measures the result. If lines still
   run closer than 20 px, or a label has less than 8 px to itself, the whole
   layout is done again with a bigger box for each agent whose lines did not
   fit, and 1.3 then 1.6 times the space between shapes. The clearest drawing
   wins. A clear drawing is never stretched, and a very big one gets fewer
   tries, again counted in search steps.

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

- a Diagram tab, and a Run tab when the model has steps (it opens on Run for
  `mode: "run"`); arrow keys move between tabs;
- light/dark toggle (follows `prefers-color-scheme` until toggled);
- pan by dragging, zoom with the wheel, `+`/`-` buttons or keys, Fit (`0`);
- click, or Tab then Enter, on an element or connector to open its details:
  label, kind, family, container, description, attributes, inferred/observed,
  incoming and outgoing connectors (clickable); Esc closes;
- in run mode, a step list with summary, duration, tokens and status;
  clicking a step highlights its elements and connector; a play button and
  scrubber step through the run; a filter hides low-value steps (retried,
  skipped, reads);
- downloads of the model as JSON, as AMN text, and the diagram as SVG or as an editable draw.io file (see `docs/drawio.md` at the repository root).

Everything lives in shadow DOM with its own styles; no fonts or other
resources are fetched.

## Build and CLI

- `npm run build` bundles `src/browser.js` and its imports into
  `dist/amn.js`, a classic script that defines `<amn-viewer>` and
  `window.AMN = { parse, print, toMermaid, lint, render, layout, viewFilter, load }`.
- `amn render <file> [-o out.svg] [--run] [--theme dark] [--no-tint]`
- `amn page <file> [-o out.html] [--title T] [--summary S]` writes one
  self-contained HTML file with the viewer and the model inlined. It refuses
  models containing strings that look like secrets (cloud keys, GitHub and
  Slack tokens, `sk-` API keys, private keys, JWTs, bearer tokens).
- `node scripts/render-examples.mjs` renders the conformance fixtures to
  `examples/rendered/`.

## Known limits

Dense diagrams (more than about 25 elements) can get busy around the
channels where many connectors meet. Some crossings cannot be avoided, and past
the search cap (roughly 60 connected elements) the remaining lines keep their
first route, which may overlap. Elements placed outside a
container that sit between elements inside it in the flow (a decision written
at the top level of an otherwise enclosed flow) produce long connectors in
and out of the container.

## Credit line

Under the key, every SVG carries one small line, "Made with AMN (Agent Modelling Notation)", linked to the AMN site. The address is written out as well, so someone who meets the diagram as a screenshot or an `<img>` can still find the notation. Pass `credit: false` to `render()`, or `--no-credit` to `amn render`, to leave it out. The Mermaid export says the same in a `%%` comment, and HTML pages say it in the footer. The name and address are `AMN_NAME` and `SITE_URL` in `src/catalogue.js` and `packages/python/amn/catalogue.py`.

## Key (legend)

Every rendered diagram ends with a key, drawn by `src/render/legend.js`. It lists only what the diagram uses: each element kind (start and end events by trigger and outcome, environments by type), containers, connector kinds, and markers (risky calls with no gate, fan-out counts, order numbers, model badges, loops, credentials, the deterministic square, inferred items), in a stable order and in as many columns as fit the diagram's width. Pass `legend: false` to `render()` to leave it out, for example when embedding a diagram next to a shared key. `legendItems(layout)` returns the entries without drawing them.
