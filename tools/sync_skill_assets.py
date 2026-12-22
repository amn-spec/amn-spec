#!/usr/bin/env python3
"""Copy the shared AMN assets into the skills.

Each skill must work when its folder is copied on its own, so each carries its
own copies of:

  packages/python/amn/*.py          -> skills/*/scripts/amn_lib/amn/
  packages/js/dist/amn.js           -> skills/*/assets/viewer.js
  spec/schema/amn-0.2.schema.json   -> skills/document-my-process/references/schema.json

design-with-amn also takes scripts/amn.py and references/cheatsheet.md from
document-my-process, where they are edited.

Usage (from anywhere; paths are relative to the repository root):

  python3 tools/sync_skill_assets.py           # copy what is out of date
  python3 tools/sync_skill_assets.py --check   # exit 1 if anything is out of date (for CI)

Standard library only.
"""

from __future__ import annotations

import argparse
import sys
from pathlib import Path
from typing import List, Tuple

ROOT = Path(__file__).resolve().parent.parent
DOCUMENT = ROOT / "skills" / "document-my-process"
DESIGN = ROOT / "skills" / "design-with-amn"
SKILLS = (DOCUMENT, DESIGN)


def lib(skill: Path) -> Path:
    return skill / "scripts" / "amn_lib" / "amn"


def pairs() -> List[Tuple[Path, Path]]:
    """Return (source, destination) for every synced file."""
    out: List[Tuple[Path, Path]] = []
    for skill in SKILLS:
        out += [(p, lib(skill) / p.name) for p in sorted((ROOT / "packages" / "python" / "amn").glob("*.py"))]
        out.append((ROOT / "packages" / "js" / "dist" / "amn.js", skill / "assets" / "viewer.js"))
    out.append((ROOT / "spec" / "schema" / "amn-0.2.schema.json", DOCUMENT / "references" / "schema.json"))
    for shared in ("scripts/amn.py", "references/cheatsheet.md"):
        out.append((DOCUMENT / shared, DESIGN / shared))
    return out


def stale_vendored() -> List[Path]:
    """Vendored .py files whose source no longer exists."""
    names = {p.name for p in (ROOT / "packages" / "python" / "amn").glob("*.py")}
    return [p for skill in SKILLS for p in sorted(lib(skill).glob("*.py")) if p.name not in names]


def main(argv: List[str] = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--check", action="store_true", help="report differences and exit 1; change nothing")
    args = ap.parse_args(argv)

    problems: List[str] = []
    for src, dst in pairs():
        if not src.is_file():
            problems.append(f"missing source {src.relative_to(ROOT)}")
            continue
        data = src.read_bytes()
        if dst.is_file() and dst.read_bytes() == data:
            continue
        rel = dst.relative_to(ROOT)
        if args.check:
            problems.append(f"out of date: {rel}")
        else:
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_bytes(data)
            print(f"updated {rel}")
    for extra in stale_vendored():
        rel = extra.relative_to(ROOT)
        if args.check:
            problems.append(f"no longer in packages/python/amn: {rel}")
        else:
            extra.unlink()
            print(f"removed {rel}")

    for p in problems:
        print(p, file=sys.stderr)
    if problems:
        if args.check:
            print("run: python3 tools/sync_skill_assets.py", file=sys.stderr)
        return 1
    if args.check:
        print("skill assets are up to date")
    return 0


if __name__ == "__main__":
    sys.exit(main())
