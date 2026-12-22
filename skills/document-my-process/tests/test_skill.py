"""Tests for the document-my-process skill. Run: python3 -m unittest discover -s skills/document-my-process/tests"""
import json
import shutil
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

SKILL = Path(__file__).resolve().parent.parent
ROOT = SKILL.parent.parent
AMN = [sys.executable, str(SKILL / "scripts" / "amn.py")]


def run(*args):
    return subprocess.run(AMN + list(args), capture_output=True, text=True)


class SkillTest(unittest.TestCase):
    def test_examples_validate_and_build(self):
        examples = sorted((SKILL / "references" / "examples").glob("*.json"))
        self.assertGreaterEqual(len(examples), 3)
        with tempfile.TemporaryDirectory() as tmp:
            for ex in examples:
                with self.subTest(example=ex.name):
                    r = run("validate", str(ex))
                    self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
                    out = Path(tmp) / (ex.stem + ".html")
                    r = run("page", str(ex), "-o", str(out))
                    self.assertEqual(r.returncode, 0, r.stdout + r.stderr)
                    html = out.read_text()
                    self.assertIn("amn-viewer", html)
                    self.assertIn('id="amn-model"', html)

    def test_skeletons_have_no_errors(self):
        with tempfile.TemporaryDirectory() as tmp:
            for kind in ("setup", "run"):
                out = Path(tmp) / f"{kind}.json"
                self.assertEqual(run("skeleton", kind, "-o", str(out)).returncode, 0)
                r = run("validate", str(out))
                self.assertEqual(r.returncode, 0, r.stdout + r.stderr)

    def test_page_and_drawio_refuse_secrets(self):
        model = json.loads((SKILL / "references" / "examples" / "amn-build-session.json").read_text())
        model["elements"][0]["description"] = "key AKIA" + "ABCDEFGHIJKLMNOP"
        with tempfile.TemporaryDirectory() as tmp:
            src = Path(tmp) / "m.json"
            src.write_text(json.dumps(model))
            out = Path(tmp) / "m.html"
            for command in ("page", "drawio"):
                r = run(command, str(src), "-o", str(out))
                self.assertNotEqual(r.returncode, 0)
                self.assertIn("secret", r.stderr)
                self.assertFalse(out.exists())

    def test_view_choice(self):
        ex = SKILL / "references" / "examples" / "amn-build-session.json"
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "m.html"
            r = run("page", str(ex), "-o", str(out), "--view", "collapsed")
            self.assertEqual(r.returncode, 0, r.stderr)
            self.assertIn('<amn-viewer src="#amn-model" collapsed>', out.read_text())
            self.assertNotEqual(run("page", str(ex), "-o", str(out), "--view", "other").returncode, 0)
            if shutil.which("node"):
                files = {}
                for view in ("exploded", "collapsed"):
                    r = run("drawio", str(ex), "-o", str(Path(tmp) / view), "--view", view)
                    self.assertEqual(r.returncode, 0, r.stderr)
                    files[view] = (Path(tmp) / view).read_text()
                self.assertNotEqual(files["exploded"], files["collapsed"])

    def test_text_round_trip(self):
        ex = SKILL / "references" / "examples" / "amn-build-session.amn"
        with tempfile.TemporaryDirectory() as tmp:
            out = Path(tmp) / "m.json"
            self.assertEqual(run("parse", str(ex), "-o", str(out)).returncode, 0)
            self.assertEqual(run("text", str(out)).returncode, 0)

    def test_vendored_assets_in_sync(self):
        sync = ROOT / "tools" / "sync_skill_assets.py"
        if not sync.exists():
            self.skipTest("not inside the AMN repository")
        r = subprocess.run([sys.executable, str(sync), "--check"], capture_output=True, text=True)
        self.assertEqual(r.returncode, 0, r.stdout + r.stderr)


if __name__ == "__main__":
    unittest.main()
