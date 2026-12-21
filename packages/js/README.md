# amn-notation (JavaScript)

The reference JavaScript implementation of **AMN, Agent Modelling Notation**: parse the AMN text syntax into the JSON model, print models back to canonical text, and lint them against the well-formedness rules W1–W12.

- Plain ES modules, Node.js 18 or later, **no dependencies**.
- Follows [`docs/model.md`](../../docs/model.md) exactly and passes the [conformance suite](../../conformance/) at the Validate level.

## Install

The package is not published yet. Use it from a checkout:

```sh
cd packages/js
npm link          # optional: puts the `amn` command on your PATH
npm test          # runs the unit tests and the conformance suite
```

```js
import { parse, print, lint } from './packages/js/src/index.js';
```

## API

```js
import { parse, print, lint, hasErrors, load, catalogue, glyphFor, AmnSyntaxError } from 'amn-notation';

const model = parse(`amn flow "Hello"
  models { model main "General model" }
  start human "User asks" via chat
  agent helper "Helper" on main
  start -> helper -> end returned`);

print(model);          // canonical AMN text; parse(print(model)) deep-equals model
lint(model);           // [] — or findings like { rule: 'W8', severity: 'warning', message, connector: 3 }
```

| Export | Description |
| --- | --- |
| `parse(text)` | AMN text → JSON model. Throws `AmnSyntaxError` (with `line`, `column` and `reason`) on bad input. References to undeclared ids are kept so the linter can report them as W1. |
| `print(model)` | JSON model → canonical AMN text. Round-trips every model the parser produces. Parts text cannot express (meta other than the title, extra views, connector ids) are dropped. |
| `lint(model)` | Findings for rules W1–W12, sorted by rule, then element, connector and step order. Each finding is `{ rule, severity, message, element? , connector?, step? }`. W1 also covers the schema essentials (required fields, enum values). |
| `hasErrors(findings)` | True when any finding is an error (W1–W7). |
| `load(input)` | Accepts AMN text, a JSON string or a model object and returns a model. |
| `tokenize(text)` | The tokens the parser reads (for editors and tooling). |
| `catalogue` | Kind tables: `ELEMENT_KINDS` (family, keyword), `KEYWORD_TO_KIND`, `CONNECTOR_KINDS`, `ARROWS`, trigger/outcome/env enums and aliases, and the linter's kind families. Helpers `coreKind`, `effectiveKind` (resolves profile kinds through `extends`), `familyOf`. |
| `glyphFor(element)` | The glyph drawn inside an element (`spark`, `wrench`, `clock`, …) or `null` for none. |

## CLI

```text
amn parse <file.amn> [-o out.json]       AMN text → JSON model
amn print <file.json> [-o out.amn]       JSON model → canonical AMN text
amn lint <file.amn|file.json> [--json]   rules W1–W12
amn fmt <file.amn> [-o out.amn]          reformat AMN text canonically
```

Use `-` as the file name to read standard input. `amn lint` prints one line per finding:

```text
W8 warning  connector 3 (a ~> pay): invoke of irreversible tool "pay" crosses an environment or trust boundary with no guardrail or approval upstream of "a"
```

Exit codes: `0` success (warnings allowed), `1` syntax errors or lint errors, `2` usage or file errors.

The command table is extensible: `src/cli.js` merges the `commands` object exported by `src/cli-render.js` when that module exists (used for `render` and `page`).

## Layout

| Path | Contents |
| --- | --- |
| `src/catalogue.js` | Kind tables, enums, families, `glyphFor` |
| `src/parse.js` | Tokenizer and parser |
| `src/print.js` | Canonical printer |
| `src/lint.js` | Linter |
| `src/index.js` | Public API |
| `src/cli.js` | Command line |
| `test/` | `node:test` unit tests and the conformance runner (`test/index.js` lets `node --test test/` work on every Node version) |
