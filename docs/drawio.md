# AMN (Agent Modelling Notation) in draw.io and Lucid

`amn drawio` exports any AMN model as a `.drawio` file that you can edit in [draw.io](https://www.drawio.com) (diagrams.net). Lucidchart imports the same file.

```sh
node packages/js/src/cli.js drawio conformance/valid/01-support-agent.amn -o support.drawio
node packages/js/src/cli.js drawio conformance/valid/11-run.amn --run -o run.drawio   # with the run's step numbers
node packages/js/src/cli.js drawio conformance/valid/15-claude-code.amn --view collapsed -o claude.drawio   # tools, skills and stores listed inside each agent
```

You can also use **Export > Download for draw.io or Lucid** in the [playground](https://amn-spec.org/play), or the **draw.io** button on any AMN viewer page. In code: `import { toDrawio } from 'amn-notation'`, or `window.AMN.toDrawio(model)` in the browser bundle.

## Opening the file

- **draw.io:** File > Open, or drag the file onto the canvas.
- **Lucid:** on the Documents page, choose New > Import documents ([Lucid's instructions](https://help.lucid.co/hc/en-us/articles/16389149809428)). Every plan can import, but only paid plans can edit an imported document.

The export is checked against draw.io's own viewer. The Lucid import has not been checked yet, and Lucid does not document what it changes. If the small icons are missing after an import, export again with `--icons=image`, which embeds them as pictures instead of draw.io shapes.

## What you get

The picture matches the SVG: both use the same layout.

- Elements are shapes with editable labels. Icons, model badges, loop limits, locks and warning marks are parts of their element and move with it.
- In the collapsed view, the rows are parts of their agent and move with it.
- Environments are containers: move the box and everything in it moves too.
- Connectors are attached at both ends and follow the elements they join.
- The key under the diagram lists the symbols used, as in every AMN diagram.
- Each shape and connector has an `amn` property (**Edit > Edit Data**) with its symbol name, matching the [draw.io library](../libraries/README.md). Elements also have their AMN id in `amnId`.

## Limits

- It is one-way. Changes made in draw.io or Lucid do not come back to the AMN source.
- Text is set in Helvetica, so it can be slightly wider than in the SVG.
- The export uses the light colours. draw.io adapts them in its own dark mode, except with `--icons=image`, where the icons stay black.
