# tools/libraries

Builds and previews the editor libraries in [`libraries/`](../../libraries).

| Script | What it does | Needs |
| --- | --- | --- |
| `build_libraries.py` | Writes `libraries/drawio/amn.drawio.xml` and `libraries/excalidraw/amn.excalidrawlib`, then validates both. `--check` only compares, and exits 1 if the files are out of date. | Python 3.8+, stdlib only |
| `preview_drawio.js` | Renders every draw.io entry with the real draw.io viewer and saves `libraries/preview/drawio.png`. Entries go to the viewer still compressed, so the viewer's own `Graph.decompress` checks the encoding. | Node 18+, Playwright + Chromium, `viewer-static.min.js` (downloaded once from GitHub into the temp folder, or pass `--viewer <path>`) |
| `preview_excalidraw.js` | Draws every Excalidraw item and saves `libraries/preview/excalidraw.png` with a built-in SVG renderer. With `--bundle <file>` it uses Excalidraw's own `exportToSvg` instead and saves `excalidraw-real.png`. `--fonts <dir>` loads the Virgil font. | Node 18+, Playwright + Chromium. For `--bundle`: an esbuild IIFE bundle of `@excalidraw/excalidraw` (see the header comment) |

Glyph and outline geometry comes from [`tools/generator/prims.py`](../generator/prims.py). Change a glyph there, then rebuild both the icons and the libraries:

```sh
python3 tools/libraries/build_libraries.py
node tools/libraries/preview_drawio.js
node tools/libraries/preview_excalidraw.js --bundle /path/to/excalidraw-bundle.js \
  --fonts /path/to/node_modules/@excalidraw/excalidraw/dist/prod/fonts
```

To make the Excalidraw bundle, in a scratch folder outside the repository:

```sh
npm i @excalidraw/excalidraw@0.18 react@19 react-dom@19 esbuild
echo "import {exportToSvg} from '@excalidraw/excalidraw'; window.exportToSvg = exportToSvg;" > entry.js
npx esbuild entry.js --bundle --format=iife --outfile=bundle.js --define:process.env.NODE_ENV='"production"'
```
