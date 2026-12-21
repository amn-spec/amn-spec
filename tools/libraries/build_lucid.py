#!/usr/bin/env python3
"""Build the Lucid (Lucidchart / Lucidspark) shape library from the AMN icons.

Lucid imports custom shapes from SVG files ("Import shapes" in a custom shape
library). Lucid does not resolve `currentColor` reliably, so this script writes
copies of every icon in icons/ with a fixed stroke colour, without embedded
metadata, at 96 px, plus one zip to upload in a single step.

  python3 tools/libraries/build_lucid.py          # write libraries/lucid/
  python3 tools/libraries/build_lucid.py --check  # exit 1 if out of date

Standard library only. Output is deterministic.
"""
import argparse
import io
import re
import sys
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent.parent
ICONS = ROOT / "icons"
OUT = ROOT / "libraries" / "lucid"
INK = "#1f1f1f"
SIZE = 96


def convert(svg: str) -> str:
    svg = re.sub(r"<metadata>.*?</metadata>", "", svg, flags=re.S)
    svg = re.sub(r'\sxmlns:c2pa="[^"]*"', "", svg)
    svg = svg.replace("currentColor", INK)
    svg = re.sub(r'\scolor="[^"]*"', "", svg, count=1)
    svg = re.sub(r'width="48" height="48"', f'width="{SIZE}" height="{SIZE}"', svg, count=1)
    return svg.strip() + "\n"


def outputs():
    files = {}
    for src in sorted(ICONS.glob("amn-*.svg")):
        name = src.name.replace("amn-", "AMN ").replace(".svg", "").replace("-", " ")
        files[f"svg/{name}.svg"] = convert(src.read_text(encoding="utf-8"))
    buf = io.BytesIO()
    with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as z:
        for rel, text in sorted(files.items()):
            info = zipfile.ZipInfo(rel.split("/", 1)[1], date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_DEFLATED
            z.writestr(info, text)
    return files, buf.getvalue()


def main(argv=None):
    ap = argparse.ArgumentParser(description="Build the AMN Lucid shape library")
    ap.add_argument("--check", action="store_true")
    args = ap.parse_args(argv)
    files, zipped = outputs()
    stale = []
    for rel, text in files.items():
        p = OUT / rel
        if not p.exists() or p.read_text(encoding="utf-8") != text:
            stale.append(p)
    extra = [p for p in sorted((OUT / "svg").glob("*.svg")) if f"svg/{p.name}" not in files]
    stale += extra
    zpath = OUT / "amn-lucid-shapes.zip"
    if not zpath.exists() or zpath.read_bytes() != zipped:
        stale.append(zpath)
    if args.check:
        for p in stale:
            print(f"out of date: {p.relative_to(ROOT)}")
        print("lucid library is up to date" if not stale else "run tools/libraries/build_lucid.py")
        return 1 if stale else 0
    for p in extra:
        p.unlink()
    for rel, text in files.items():
        (OUT / rel).parent.mkdir(parents=True, exist_ok=True)
        (OUT / rel).write_text(text, encoding="utf-8")
    zpath.write_bytes(zipped)
    print(f"wrote {len(files)} shapes and {zpath.relative_to(ROOT)}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
