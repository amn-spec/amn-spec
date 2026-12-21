# AMN editor libraries

Drag-and-drop AMN symbols for two diagram editors:

| File | Editor | Entries |
| --- | --- | --- |
| [`drawio/amn.drawio.xml`](drawio/amn.drawio.xml) | draw.io / diagrams.net (web, desktop, VS Code extension, Confluence and Jira apps) | 61: 51 symbols and 10 connectors |
| [`excalidraw/amn.excalidrawlib`](excalidraw/amn.excalidrawlib) | Excalidraw (excalidraw.com, Obsidian Excalidraw, the npm package) | 61: 51 symbols and 10 connectors |

Both hold the full set from the [specification](../spec/amn-spec-v0.1.md#core-concepts-and-symbols): 5 actors, 6 capabilities, 6 context elements, 6 control elements, 17 events (7 start, 3 intermediate, 6 end, error boundary), 2 boundaries, 5 runtime environments and 2 models. They also hold all 9 [connectors](../spec/amn-spec-v0.1.md#connectors-and-flow-semantics). Every entry is titled `AMN · <name>`, for example `AMN · Agent`, `AMN · Start event: Schedule` and `AMN · Connector: Delegate`.

## draw.io / diagrams.net

**Import from a URL** (gets updates when you reopen it):

1. Choose **File > Open Library from > URL...**
2. Paste `https://raw.githubusercontent.com/joebaldwin95/AMN/main/libraries/drawio/amn.drawio.xml`

**Import from a file:** download `amn.drawio.xml`, then choose **File > Open Library from > Device...** (in draw.io Desktop, **File > Open Library...**).

You can also open the library straight away with
`https://app.diagrams.net/?splash=0&clibs=Uhttps%3A%2F%2Fraw.githubusercontent.com%2Fjoebaldwin95%2FAMN%2Fmain%2Flibraries%2Fdrawio%2Famn.drawio.xml`.

The library shows up as a panel in the left sidebar. Click or drag a symbol onto the canvas.

### How the shapes are built

Each symbol is a **native draw.io shape**, not a picture, so you can resize it, retype its label, restyle it and attach connectors to it:

- Actors are rounded rectangles. The orchestrator uses draw.io's double-border shape, the subagent a dashed border and the external system a grey fill.
- Capabilities are hexagons, documents use `shape=document`, memory and knowledge sources use `shape=cylinder3`, decisions are rhombuses, models are parallelograms, and events are ellipses with a 1.5 or 4 px border, or `doubleEllipse` for intermediate events.
- Outlines that draw.io has no built-in shape for use an **inline stencil**, a vector shape stored in the style itself, so nothing loads from outside the file. These are the octagon (guardrail, approval), the stacked hexagon (MCP server), the stacked documents (few-shot examples), the document with a folded corner (artifact) and the bracket frame (context window).
- The **glyph** (spark, wrench, clock and so on) is a small child shape, also an inline stencil, drawn from the same geometry as [`icons/`](../icons). It is pinned to the left edge or the centre of its parent, so it stays the same size when you resize the box. It moves with the parent, and you can select it to change its colour or delete it.
- **Containers** (trust boundary, group, the five environments) accept dropped shapes. The name is in the tab above the box: double-click the tab to rename it. Environments are swimlanes with a 6 px dark header, which gives the thick top edge. The trust boundary uses a dash-dot border (`dashPattern=9 4 2 4`), and the group a plain dashed border.
- **Connectors** are edges with the spec's line style and arrowheads:

| Connector | draw.io style |
| --- | --- |
| Sequence | solid, `endArrow=block` filled |
| Delegate | solid, `endArrow=open`, `startArrow=oval` unfilled |
| Handoff | solid, `endArrow=doubleBlock` unfilled |
| Return | dashed `6 4`, `endArrow=open` |
| Invoke | thin solid (1.2 px), small filled `block` |
| Read / write | dotted `1 3`, `endArrow=open` |
| Message | dashed `7 4`, `endArrow=open`, envelope fixed to the midpoint |
| Produces | dotted `1 3`, `endArrow=block` filled |
| Runs on | long dash `8 4`, no arrowhead, `baseDash` bar at the model end |

Every symbol and connector carries an `amn` property (**Edit > Edit Data**) with its AMN kind, such as `agent`, `start-schedule`, `env-sandbox`, `delegate` or `runs-on`. An exporter can then turn a draw.io diagram back into the AMN JSON model.

Why not plain images of the icons? An image can't be resized like a box, can't hold a label inside, and its outline can't be restyled. Native shapes with a glyph child keep the AMN look and still behave like ordinary draw.io shapes.

## Excalidraw

**Import:** in Excalidraw, open the library panel (book icon, top right) and choose **... > Open** (called **Load** in older versions), then pick `amn.excalidrawlib`. You can also drag the file onto the canvas. In Obsidian Excalidraw, use the library panel's **Open** the same way.

Each item is a group of native Excalidraw elements (rectangles, diamonds, ellipses, lines, arrows and text) with the default hand-drawn style: roughness 1, stroke `#1e1e1e`, transparent background, Virgil font. Glyphs are simplified line drawings with roughness 0 so they stay readable at small sizes. Each symbol stays apart from the others in greyscale:

- The subagent has a dashed border, the orchestrator a double border, and the external system a grey fill.
- Capabilities are hexagons (the MCP server is a stacked pair), context elements are documents with a wavy bottom edge or cylinders, guardrail and approval are octagons, and models are slabs.
- Start events have a thin circle, intermediate events a double circle and end events a thick circle. The marker inside says the trigger or outcome.
- Environments are boxes with a thick top edge and a name tab with a glyph. The trust boundary is dashed with a lock on its tab, and the group is dashed with a plain tab.
- Connectors are arrows with the matching `strokeStyle` (solid, dashed or dotted) and arrowheads, plus a text caption. Delegate starts with an open circle, handoff ends in an outline triangle, runs-on ends in a bar, and message has an envelope at its midpoint.

Ungroup an item (**Ctrl/Cmd+Shift+G**) to edit its parts. Excalidraw text does not wrap, so long labels are split onto two lines.

### Limitations

- Excalidraw has a single dash style. The trust boundary is plain dashed (the spec asks for dash-dot), so the lock tab is what tells it apart from a group. Runs-on is dashed like return and message, and its bar end with no arrowhead tells it apart.
- Excalidraw has no double arrowhead, so a handoff uses an outline triangle (`triangle_outline`). The connector captions and envelope are grouped with the arrow but are not bound to it. Ungroup an item before you re-route its arrow.
- Delegate and handoff use the `circle_outline` and `triangle_outline` arrowheads, which need Excalidraw 0.18 or later. excalidraw.com already has them.

## Previews

[`preview/drawio.png`](preview/drawio.png) shows every draw.io entry rendered by the draw.io viewer (`viewer-static.min.js` from the jgraph/drawio repository). [`preview/excalidraw-real.png`](preview/excalidraw-real.png) shows every Excalidraw item rendered by Excalidraw's own `exportToSvg`. [`preview/excalidraw.png`](preview/excalidraw.png) shows the raw element geometry with text boxes outlined, which makes it easy to check spacing.

## Regenerating

The libraries are generated. Don't edit them by hand.

```sh
python3 tools/libraries/build_libraries.py          # rewrite libraries/drawio and libraries/excalidraw
python3 tools/libraries/build_libraries.py --check  # exit 1 if the files are out of date (for CI)
```

The script uses only the Python standard library and takes its glyph paths and outline geometry from [`tools/generator/prims.py`](../tools/generator/prims.py), the same source as the icons. Its output is deterministic: ids, seeds and timestamps come from the symbol names. It checks its own output before writing. It checks that the draw.io file is well-formed XML wrapping a JSON array, that each entry decompresses to a well-formed `mxGraphModel` with valid parent links and well-formed stencils, and that every Excalidraw element has the full field set and that each item shares one group. See [`tools/libraries/README.md`](../tools/libraries/README.md) for the preview scripts.

## Licence

The symbols are part of the AMN notation and are licensed under [CC BY 4.0](../LICENSE-CC-BY-4.0.md), like the icons. Use them anywhere, including in commercial work, with attribution: "AMN (Agent Modelling Notation) by the AMN contributors, licensed under CC BY 4.0", with a link to this repository. The build and preview scripts in `tools/libraries/` are licensed under the [MIT License](../LICENSE).
