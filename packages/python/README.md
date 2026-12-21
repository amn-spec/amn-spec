# amn-notation (Python)

The reference Python implementation of **AMN (Agent Modelling Notation)**: a parser for the text
syntax, a printer back to canonical text, the W1–W12 linter, and a builder for the self-contained
HTML report page used by the `document-my-process` skill.

It follows the normative [model reference](../../docs/model.md) and passes the shared
[conformance suite](../../conformance/). Standard library only, Python 3.9 or newer.

## Install

```sh
pip install -e packages/python      # from the repository root
```

This installs the `amn` command and the `amn` package. Without installing, run
`PYTHONPATH=packages/python python3 -m amn …`.

## Command line

```sh
amn parse model.amn [-o model.json]     # text -> JSON
amn print model.json [-o model.amn]     # JSON -> canonical text
amn fmt model.amn [-w]                  # reformat text (-w rewrites the file)
amn lint model.amn [--json]             # W1–W12; exit 1 when there are errors
amn page model.amn [-o report.html] [--viewer PATH] [--title T] [--summary S]
```

Every command that reads a model accepts text or JSON (JSON when the content starts with `{`)
and `-` for stdin. Syntax errors are reported as `FILE:LINE:COLUMN: syntax error: …`.

`amn page` writes one HTML file that works offline. It inlines the viewer bundle
(`packages/js/dist/amn.js`, found next to this package or above the current directory, or given
with `--viewer`, or the `AMN_VIEWER_JS` environment variable) and the model JSON. Without a bundle it
falls back to a built-in view that shows the model's text form and a JSON download link. It refuses
to build a page when any string in the model looks like a secret (AWS keys, GitHub and Slack tokens,
`sk-…` API keys, private key blocks, JWTs, bearer tokens, `password=`/`secret=`/`token=` values).

## Python API

```python
from amn import parse, print_text, lint, has_errors, build_page, find_secrets
from amn import AmnSyntaxError, SecretFoundError

model = parse(open("model.amn").read())    # dict, as in docs/model.md
text = print_text(model)                   # parse(text) == model
findings = lint(model)                     # [{"rule", "severity", "message", "element" | "connector"}]
if has_errors(findings):
    ...

from amn.page import load_viewer
html = build_page(model, viewer_js=load_viewer(), title="How I fixed the bug",
                  summary="One paragraph written by the agent.")
```

* `parse(text)` raises `AmnSyntaxError` with `.message`, `.line` and `.column`.
* `lint(model)` never raises on malformed input; structural problems are reported as W1. Findings
  are sorted by rule, then element order, then connector order. Document-level findings carry
  neither `element` nor `connector`; findings about run steps carry `step`.
* `find_secrets(model)` returns `[(path, pattern_name)]`, for example
  `[("elements[3].description", "github-token")]`. It never returns the secret itself.

## Notes on the text form

* The printer keeps both the element order and the connector order, so text → JSON → text → JSON
  is lossless. Elements nest inside their container blocks when the order allows, and otherwise
  get an explicit `in=` attribute.
* JSON can hold things the text syntax cannot (several views, extra `meta` keys, extra connector
  fields, list or object values). `print_text` writes each such loss as a `#` comment.
* Two small extensions are accepted when reading and used by the printer only when needed for JSON
  from other tools: `end <outcome> <id> ["Label"]` as a statement (an end event whose id is not
  `end-<outcome>`), and a fan-out with only a mode, `=>[async]`.

## Tests

```sh
python3 -m unittest discover -s packages/python/tests -t packages/python   # from the repo root
pytest packages/python/tests                                              # also works
python3 packages/python/scripts/dump_conformance.py /tmp/amn-py          # JSON + lint output for diffing
```

The conformance tests compare against `conformance/valid/*.json`, `*.lint.json` and
`invalid/*.expected.json` when those files exist.

## Licence

MIT, like the rest of the code in this repository.
