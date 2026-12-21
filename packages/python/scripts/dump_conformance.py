#!/usr/bin/env python3
"""Dump what the Python implementation makes of the conformance suite.

    python3 packages/python/scripts/dump_conformance.py OUT_DIR

For every conformance/valid/*.amn this writes OUT_DIR/NAME.json (the parsed
model, sorted keys, indent 2) and OUT_DIR/NAME.lint.json (the lint findings
without messages), so the output can be diffed against another
implementation's.
"""

import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve()
PACKAGE_ROOT = HERE.parent.parent
REPO_ROOT = PACKAGE_ROOT.parent.parent
sys.path.insert(0, str(PACKAGE_ROOT))

from amn import lint, parse  # noqa: E402


def dump(data) -> str:
    return json.dumps(data, sort_keys=True, indent=2, ensure_ascii=False) + "\n"


def main(argv) -> int:
    if len(argv) != 2:
        print(__doc__.strip(), file=sys.stderr)
        return 2
    out = Path(argv[1])
    out.mkdir(parents=True, exist_ok=True)
    sources = sorted((REPO_ROOT / "conformance" / "valid").glob("*.amn"))
    for src in sources:
        model = parse(src.read_text(encoding="utf-8"))
        findings = [{k: v for k, v in f.items() if k != "message"} for f in lint(model)]
        (out / f"{src.stem}.json").write_text(dump(model), encoding="utf-8")
        (out / f"{src.stem}.lint.json").write_text(dump(findings), encoding="utf-8")
    print(f"wrote {2 * len(sources)} files to {out}")
    return 0


if __name__ == "__main__":
    sys.exit(main(sys.argv))
