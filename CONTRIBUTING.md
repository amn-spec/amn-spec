# Contributing to AMN (Agent Modelling Notation)

Thanks for helping shape AMN. The notation is a v0.2 draft, so feedback from people drawing real agent systems is the most valuable thing you can give.

## Ways to help

| You want to… | Do this |
| --- | --- |
| Ask a question or share an idea | [Open an issue](https://github.com/amn-spec/amn-spec/issues/new) |
| Report something unclear or wrong in the spec | Open an issue and quote the section |
| Fix a typo, broken link or icon glitch | Open a pull request directly |
| Add, remove or change an element, connector, marker or rule | Follow the RFC process below |
| Add support for one framework | Write an importer (see `packages/python/amn/oas.py`) |
| Share a diagram of a real system | Open a pull request adding it to `examples/` |

## Proposing a new element or change

Changes to the catalogue go through a lightweight RFC, so the notation stays small and every symbol earns its place. A new kind is added only when plain boxes and arrows cannot say what it says.

1. **Open an issue** with the *RFC: new element or change* template.
2. **Include three things:**
   - **A use case.** What can't be drawn clearly today, and who needs it? Say why an existing kind with an attribute (for example `store scope=user`) is not enough.
   - **A symbol sketch.** A photo of a whiteboard sketch is fine. It must be identifiable in greyscale and drawable by hand in a few seconds.
   - **Examples from two frameworks** (for example Claude Agent SDK and LangGraph) showing the concept is not specific to one vendor.
3. **Discuss.** Maintainers and the community comment for at least two weeks.
4. **Decide.** A small steering group accepts, rejects or asks for changes, and records the reason in the issue.
5. **Land it.** Accepted RFCs update the spec, the icon generator and the examples in one pull request.

## Working on the icons and examples

Icons, example diagrams and the README images are generated, not hand-edited. Change the source in `tools/generator/` and rebuild:

```bash
python3 tools/generator/build.py build/reference   # icons and the visual reference page
cp build/reference/icons/*.svg icons/
python3 tools/generator/readme_assets.py           # README banner, symbol sheet, connector legend
python3 tools/libraries/build_libraries.py         # draw.io and Excalidraw libraries
python3 tools/libraries/build_lucid.py             # Lucid shapes
(cd packages/js && node scripts/render-examples.mjs)   # examples/rendered and examples/simple
```

Icon rules:

- 48-unit grid, outline only, 2-unit outline and 1.75-unit glyph strokes;
- `currentColor` for every stroke, no CSS, no fonts;
- the outline shape identifies the family, the glyph identifies the kind.

## Working on the skills and the plugin

The Claude Code plugin in `plugins/amn-spec/` holds copies of the skills. Edit the skills in `skills/`, then run:

```bash
python3 tools/sync_skill_assets.py                                      # copies shared files into the skills, and the skills into the plugin
claude plugin validate ./plugins/amn-spec --profile directory --strict  # optional, needs Claude Code
```

When the plugin's files change, raise `version` in `plugins/amn-spec/.claude-plugin/plugin.json`. People who already have the plugin only get an update when the version changes.

## Style for the spec

- Plain words and full sentences. Define a term the first time it appears.
- Every lint rule gets a short kebab-case name (`unguarded-write`) so tools can report it.
- Show an example for every new construct, in text syntax.

## Licensing of contributions

By contributing you agree that your contribution to the spec, icons or examples is licensed under CC BY 4.0, and your contribution to code is licensed under MIT, matching the rest of the repository.

## Code of conduct

Be kind, assume good intent, and keep criticism about the notation rather than the person. Maintainers may remove comments or contributors that make the project unwelcoming.
