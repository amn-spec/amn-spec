# AMN (Agent Modelling Notation) explorer site

A static website for exploring and adopting AMN: a landing page, a step-by-step tutorial (basic, realistic, complex), a playground (AMN text on the left, a live diagram and lint results on the right, with share links and SVG, draw.io, JSON and Mermaid export), an example gallery, a symbol reference and the full spec.

Nothing here is copied from the rest of the repository. `build.mjs` reads it at build time:

| Page | Built from |
| --- | --- |
| `amn.js` (viewer, parser, linter, renderer) | `packages/js/src`, bundled with `packages/js/scripts/build.mjs` |
| Examples and playground presets | `examples/simple/*.amn`, `conformance/valid/*.amn`, the skill's example |
| Learn | `src/lessons/*.amn`, then the support agent and Claude Code examples; the cheatsheet comes from the skill |
| Symbols | the tables in `spec/amn-spec-v*.md`, plus `icons/*.svg` |
| Spec and model reference | `spec/amn-spec-v*.md` and `docs/model.md` |

So a change to the spec, the renderer or an example shows up on the next deploy. Short descriptions for gallery cards live in `src/examples.json`.

## Build and preview

No dependencies, Node 18 or later.

```sh
node site/build.mjs          # writes site/dist
node site/serve.mjs          # http://localhost:4321, with clean URLs like Vercel
node --test site/test/build.test.mjs
```

## Deploy on Vercel (free Hobby plan)

`vercel.json` at the repository root holds all the settings (build command, output folder, clean URLs, CORS on `/amn.js` so other sites can embed the viewer).

1. In Vercel, **Add New → Project** and import `amn-spec/amn-spec`.
2. Leave every setting as detected (framework "Other", root directory `./`). Vercel reads `vercel.json`.
3. Deploy. Each push to `main` redeploys. Other branches and pull requests are not deployed (`git.deploymentEnabled` in `vercel.json`); use `node site/serve.mjs` to look at a change.

The site is fully static, so it stays well within the Hobby plan's limits.

## Embedding the viewer elsewhere

```html
<script src="https://YOUR-SITE.vercel.app/amn.js"></script>
<amn-viewer src="my-agent.amn"></amn-viewer>
```

## Layout

| Path | Contents |
| --- | --- |
| `build.mjs` | The build: examples, symbol cards from spec tables, page shell |
| `lib/markdown.mjs` | Small Markdown renderer for the spec pages |
| `src/pages/*.mjs` | One module per page; each exports `pages(ctx)` |
| `src/lessons/*.amn` | The first small diagrams on the Learn page, in teaching order |
| `src/assets/` | `site.css`, `site.js`, and `play.js` for the playground |
| `serve.mjs` | Local preview server, reachable from this machine only |
| `test/` | Build, link and example checks |

## Being found

`lib/discovery.mjs` writes `robots.txt`, `sitemap.xml` and `llms.txt` at build time, plus plain Markdown copies of the spec, model reference and cheatsheet (`/spec.md`, `/reference.md`, `/cheatsheet.md`). New pages join the sitemap by themselves; give a page `noindex: true` to keep it out. Every page's canonical link uses `ORIGIN` in `build.mjs`, which must match the address the site is really served from.

The share image is `src/assets/og.png`, a 1200 x 630 screenshot of `og.html`. After a renderer change, redraw it with `node site/og.mjs` (needs Playwright).
