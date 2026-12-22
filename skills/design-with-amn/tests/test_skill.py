"""Tests for the design-with-amn skill. Run: python3 -m unittest discover -s skills/design-with-amn/tests"""
import json
import os
import re
import shutil
import subprocess
import sys
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent


class SkillTest(unittest.TestCase):
    def setUp(self):
        # Work on a copy, so the tests prove the folder works on its own.
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.tmp = Path(tmp.name)
        self.skill = self.tmp / "design-with-amn"
        shutil.copytree(SKILL, self.skill)

    def amn(self, *args):
        return subprocess.run([sys.executable, str(self.skill / "scripts" / "amn.py"), *map(str, args)],
                              capture_output=True, text=True, cwd=self.tmp)

    def check(self, source):
        r = self.amn("validate", "--json", source)
        self.assertEqual(json.loads(r.stdout), [], r.stdout + r.stderr)
        out = self.tmp / "out.html"
        r = self.amn("page", source, "-o", out)
        self.assertEqual(r.returncode, 0, r.stderr)
        self.assertIn("<amn-viewer", out.read_text(encoding="utf-8"))

    def test_example_is_clean_and_builds(self):
        self.check(self.skill / "references" / "examples" / "supplier-invoices.amn")

    def test_first_draft_in_skill_is_clean_and_marks_assumptions(self):
        text = (self.skill / "SKILL.md").read_text(encoding="utf-8")
        draft = self.tmp / "draft.amn"
        draft.write_text(re.search(r"```amn\n(.*?)```", text, re.S).group(1), encoding="utf-8")
        self.check(draft)
        model = json.loads(self.amn("parse", draft).stdout)
        assumed = [e for e in model["elements"] if e.get("inferred")]
        self.assertTrue(assumed)
        for e in assumed:
            self.assertTrue(e["description"].startswith("Assumed:"), e)

    def test_drawio_export(self):
        example = self.skill / "references" / "examples" / "supplier-invoices.amn"
        out = self.tmp / "out.drawio"
        r = self.amn("drawio", example, "-o", out)
        if not shutil.which("node"):
            self.assertEqual(r.returncode, 1)
            self.assertIn("draw.io' button", r.stderr)
            return
        self.assertEqual(r.returncode, 0, r.stderr)
        root = ET.parse(out).getroot()
        self.assertEqual(root.tag, "mxfile")
        model = json.loads(self.amn("parse", example).stdout)
        drawn = {o.get("amnId") for o in root.iter("UserObject")}
        self.assertLessEqual({e["id"] for e in model["elements"] if e["kind"] in ("agent", "gate", "start")}, drawn)

    def test_drawio_without_node_points_to_the_page_button(self):
        example = self.skill / "references" / "examples" / "supplier-invoices.amn"
        r = subprocess.run([sys.executable, str(self.skill / "scripts" / "amn.py"), "drawio", str(example)],
                           capture_output=True, text=True, cwd=self.tmp, env={**os.environ, "PATH": str(self.tmp)})
        self.assertEqual(r.returncode, 1)
        self.assertIn("draw.io' button", r.stderr)
        self.assertIn('data-act="dl-drawio"', (self.skill / "assets" / "viewer.js").read_text(encoding="utf-8"))

    def test_files_named_in_skill_exist(self):
        text = (self.skill / "SKILL.md").read_text(encoding="utf-8")
        for name in set(re.findall(r"(?:references|scripts)/[\w./-]+\w", text)):
            self.assertTrue((self.skill / name).is_file(), name)


if __name__ == "__main__":
    unittest.main()
