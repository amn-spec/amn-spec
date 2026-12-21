#!/usr/bin/env python3
"""Copy the shared AMN assets into the document-my-process skill.

The skill must work when its folder is copied on its own, so it carries its own
copies of:

  packages/python/amn/*.py          -> skills/document-my-process/scripts/amn_lib/amn/
  packages/js/dist/amn.js           -> skills/document-my-process/assets/viewer.js
  spec/schema/amn-0.2.schema.json   -> skills/document-my-process/references/schema.json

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
SKILL = ROOT / "skills" / "document-my-process"
LIB = SKILL / "scripts" / "amn_lib" / "amn"


def pairs() -> List[Tuple[Path, Path]]:
    """Return (source, destination) for every synced file."""
    out = [(p, LIB / p.name) for p in sorted((ROOT / "packages" / "python" / "amn").glob("*.py"))]
    out.append((ROOT / "packages" / "js" / "dist" / "amn.js", SKILL / "assets" / "viewer.js"))
    out.append((ROOT / "spec" / "schema" / "amn-0.2.schema.json", SKILL / "references" / "schema.json"))
    return out


def stale_vendored() -> List[Path]:
    """Vendored .py files whose source no longer exists."""
    if not LIB.is_dir():
        return []
    names = {p.name for p in (ROOT / "packages" / "python" / "amn").glob("*.py")}
    return [p for p in sorted(LIB.glob("*.py")) if p.name not in names]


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
