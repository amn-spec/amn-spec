# amn-notation (JavaScript)

The reference JavaScript implementation of **AMN (Agent Modelling Notation)**: parse the AMN text syntax into the JSON model, print models back to canonical text, and lint them: one error rule (`invalid`) and twelve named warnings.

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

const model = parse(`amn "Hello"
  models { model main "General model" }
  start human "User asks" via chat
  agent helper "Helper" on main
  start -> helper -> end returned "Answer"`);

print(model);          // canonical AMN text; parse(print(model)) deep-equals model
lint(model);           // [] — or findings like { rule: 'unguarded-write', severity: 'warning', message, connector: 3 }
```

| Export | Description |
| --- | --- |
| `parse(text)` | AMN text → JSON model. Throws `AmnSyntaxError` (with `line`, `column` and `reason`) on bad input. References to undeclared ids are kept so the linter can report them as `invalid`. |
| `print(model)` | JSON model → canonical AMN text. Round-trips every model the parser produces. Parts text cannot express (meta other than the title, connector ids) are dropped. |
| `lint(model)` | Findings, sorted by rule, then element, connector and step order. Each finding is `{ rule, severity, message, element? , connector?, step? }`. `invalid` covers the schema essentials (required fields, enum values, references, connector ends). |
| `hasErrors(findings)` | True when any finding is an error (rule `invalid`). |
| `load(input)` | Accepts AMN text, a JSON string or a model object and returns a model. |
| `tokenize(text)` | The tokens the parser reads (for editors and tooling). |
| `catalogue` | Kind tables: `ELEMENT_KINDS` (family, keyword), `KEYWORD_TO_KIND`, `CONNECTOR_KINDS`, `ARROWS`, trigger/outcome/env enums and aliases, and the linter's kind families. Helpers `coreKind`, `effectiveKind`, `familyOf`, `modelsOf`, `isDeterministic`, `gateBy`. |
| `glyphFor(element)` | The glyph drawn inside an element (`spark`, `wrench`, `clock`, …) or `null` for none. |

## CLI

```text
amn parse <file.amn> [-o out.json]       AMN text → JSON model
amn print <file.json> [-o out.amn]       JSON model → canonical AMN text
amn lint <file.amn|file.json> [--json]   one error rule and twelve warnings
amn fmt <file.amn> [-o out.amn]          reformat AMN text canonically
```

Use `-` as the file name to read standard input. `amn lint` prints one line per finding:

```text
unguarded-write warning  connector 2 (a ~> pay): irreversible call into tool "pay" crosses into another environment with no gate before "a" and no blocking hook on it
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
