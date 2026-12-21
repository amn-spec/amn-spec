"""Shared paths and helpers for the test suite."""

import json
import sys
from pathlib import Path

PACKAGE_ROOT = Path(__file__).resolve().parent.parent          # packages/python
REPO_ROOT = PACKAGE_ROOT.parent.parent                          # the repository
CONFORMANCE = REPO_ROOT / "conformance"

if str(PACKAGE_ROOT) not in sys.path:
    sys.path.insert(0, str(PACKAGE_ROOT))


def load_json(path):
    with open(path, encoding="utf-8") as f:
        return json.load(f)


def read(path):
    return Path(path).read_text(encoding="utf-8")
