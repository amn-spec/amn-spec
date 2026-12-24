#!/usr/bin/env python3
"""Copy the shared AMN assets into the skills, and the skills into the Claude Code plugin.

Each skill must work when its folder is copied on its own, so each carries its
own copies of:

  packages/python/amn/*.py          -> skills/*/scripts/amn_lib/amn/
  packages/js/dist/amn.js           -> skills/*/assets/viewer.js
  spec/schema/amn-0.2.schema.json   -> skills/document-my-process/references/schema.json

design-with-amn also takes scripts/amn.py and references/cheatsheet.md from
document-my-process, where they are edited.

plugins/amn-spec/ is what Claude Code users install. Plugins can't use files
outside their own folder or symbolic links, so it holds copies too:

  skills/*/ (without README.md and tests/)  -> plugins/amn-spec/skills/*/
  LICENSE, tools/brand/avatar.png           -> plugins/amn-spec/LICENSE, logo.png

Its README.md and .claude-plugin/plugin.json are edited in place.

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
PLUGIN = ROOT / "plugins" / "amn-spec"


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


def files_in(folder: Path) -> List[Path]:
    return [p for p in sorted(folder.rglob("*"))
            if p.is_file() and "__pycache__" not in p.parts and p.name != ".DS_Store"]


def plugin_pairs() -> List[Tuple[Path, Path]]:
    """Return (source, destination) for the plugin. Call it once the skills are up to date."""
    out = [(ROOT / "LICENSE", PLUGIN / "LICENSE"), (ROOT / "tools" / "brand" / "avatar.png", PLUGIN / "logo.png")]
    for skill in SKILLS:
        for p in files_in(skill):
            rel = p.relative_to(skill)
            if rel.parts[0] not in ("README.md", "tests"):
                out.append((p, PLUGIN / "skills" / skill.name / rel))
    return out


def stale_vendored() -> List[Path]:
    """Vendored .py files whose source no longer exists."""
    names = {p.name for p in (ROOT / "packages" / "python" / "amn").glob("*.py")}
    return [p for skill in SKILLS for p in sorted(lib(skill).glob("*.py")) if p.name not in names]


def stale_plugin() -> List[Path]:
    """Files in the plugin's skills whose source no longer exists."""
    wanted = {dst for _, dst in plugin_pairs()}
    return [p for p in files_in(PLUGIN / "skills") if p not in wanted]


def sync(copies: List[Tuple[Path, Path]], stale: List[Path], check: bool, problems: List[str]) -> int:
    """Copy what differs and delete what is stale, or with ``check`` only report it. Returns the number of changes."""
    changed = 0
    for src, dst in copies:
        if not src.is_file():
            problems.append(f"missing source {src.relative_to(ROOT)}")
            continue
        data = src.read_bytes()
        if dst.is_file() and dst.read_bytes() == data:
            continue
        rel = dst.relative_to(ROOT)
        if check:
            problems.append(f"out of date: {rel}")
        else:
            dst.parent.mkdir(parents=True, exist_ok=True)
            dst.write_bytes(data)
            if src.stat().st_mode & 0o100:
                dst.chmod(0o755)
            print(f"updated {rel}")
            changed += 1
    for extra in stale:
        rel = extra.relative_to(ROOT)
        if check:
            problems.append(f"source is gone: {rel}")
        else:
            extra.unlink()
            print(f"removed {rel}")
            changed += 1
    return changed


def main(argv: List[str] = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("--check", action="store_true", help="report differences and exit 1; change nothing")
    args = ap.parse_args(argv)

    problems: List[str] = []
    sync(pairs(), stale_vendored(), args.check, problems)
    if sync(plugin_pairs(), stale_plugin(), args.check, problems):
        print("the plugin changed: raise \"version\" in plugins/amn-spec/.claude-plugin/plugin.json, "
              "or people who have it won't get the update")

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
