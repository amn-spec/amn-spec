# Contributing to AMN

Thanks for helping shape AMN. The notation is a v0.1 draft, so feedback from people drawing real agent systems is the most valuable thing you can give.

## Ways to help

| You want to… | Do this |
| --- | --- |
| Ask a question or share an idea | Start a thread in Discussions |
| Report something unclear or wrong in the spec | Open an issue and quote the section |
| Fix a typo, broken link or icon glitch | Open a pull request directly |
| Add, remove or change an element, connector, marker or rule | Follow the RFC process below |
| Add kinds for one framework or protocol | Write a profile (see below) |
| Share a diagram of a real system | Open a pull request adding it to `examples/` |

## Proposing a new element or change

Changes to the core catalogue go through a lightweight RFC, so the notation stays small and every symbol earns its place.

1. **Open an issue** with the *RFC: new element or change* template.
2. **Include three things:**
   - **A use case.** What can't be drawn clearly today, and who needs it?
   - **A symbol sketch.** A photo of a whiteboard sketch is fine. It must be identifiable in greyscale and drawable by hand in a few seconds.
   - **Examples from two frameworks** (for example Claude Agent SDK and LangGraph) showing the concept is not specific to one vendor.
3. **Discuss.** Maintainers and the community comment for at least two weeks.
4. **Decide.** A small steering group accepts, rejects or asks for changes, and records the reason in the issue.
5. **Land it.** Accepted RFCs update the spec, the icon generator and the examples in one pull request.

Before proposing, check whether a **profile** would do. Most framework-specific concepts belong there, not in the core.

## Writing a profile

A profile adds kinds, attributes or markers for one domain or framework without changing the core. A profile:

- has a short prefix (`mcp:`, `a2a:`, `langgraph:`) and a version;
- extends a named core kind, so tools that don't know the profile can fall back to the core shape (an `mcp:resource` falls back to a knowledge source);
- may add attributes and glyphs, but not new outline shapes or connector line styles, which are reserved for the core;
- ships a JSON Schema fragment and its icons.

See [Extending AMN with profiles](spec/amn-spec-v0.1.md#extending-amn-with-profiles).

## Working on the icons and examples

Icons, example diagrams and the README images are generated, not hand-edited. Change the source in `tools/generator/` and rebuild:

```bash
python3 tools/generator/build.py build/icons   # icons, examples, reference page
python3 tools/generator/readme_assets.py       # README banner, symbol sheet, connector legend
```

Then copy the regenerated icons and examples from `build/icons/` into `icons/` and `examples/`. Icon rules:

- 48-unit grid, outline only, 2-unit outline and 1.75-unit glyph strokes;
- `currentColor` for every stroke, no CSS, no fonts;
- the outline shape identifies the family, the glyph identifies the kind.

## Style for the spec

- Plain words and full sentences. Define a term the first time it appears.
- Every rule gets an ID (W1, W2 and so on) so tools can report it.
- Show an example for every new construct, in text syntax.

## Licensing of contributions

By contributing you agree that your contribution to the spec, icons or examples is licensed under CC BY 4.0, and your contribution to code is licensed under MIT, matching the rest of the repository.

## Code of conduct

Be kind, assume good intent, and keep criticism about the notation rather than the person. Maintainers may remove comments or contributors that make the project unwelcoming.
