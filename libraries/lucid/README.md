# AMN shapes for Lucid

All 49 AMN symbols as SVG files ready to import into a custom shape library in Lucidchart or Lucidspark.

## Import

1. In a Lucid document, open the shape panel and choose **+ Shapes**, then **Create a library** (or open an existing custom library and choose **Edit**).
2. Choose **Import shapes** (or drag files onto the library), and pick [`amn-lucid-shapes.zip`](amn-lucid-shapes.zip) unzipped, or the files in [`svg/`](svg/).
3. Name the library "AMN" and save. The shapes keep their names, such as "AMN agent" and "AMN mcp server".

Lucid's menus move from time to time; if the steps differ, search Lucid's help for "custom shape library import SVG".

## What's inside

- `svg/AMN <element>.svg`: one shape per element, event marker, environment, boundary and model, on a 48-unit grid drawn at 96 px, outline only in near-black (`#1f1f1f`), with no fonts or embedded metadata.
- `amn-lucid-shapes.zip`: the same files in one archive for a single upload.

Imported SVGs are pictures in Lucid: you can resize and recolour them, and add text next to or on top of them, but their outline is fixed. Connectors are drawn with Lucid's own lines; use the line styles from the [connector legend](../../docs/assets/connectors-light.svg) (solid filled arrow for sequence, dotted for read and write, long dash with no head for runs on, and so on).

## Regenerate

```bash
python3 tools/libraries/build_lucid.py          # rebuild from icons/
python3 tools/libraries/build_lucid.py --check  # CI: fail if out of date
```

Licence: CC BY 4.0, like the icons they come from.
