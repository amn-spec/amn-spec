"""Command line tests (calling amn.cli.main in-process)."""

import contextlib
import io
import json
import os
import tempfile
import unittest
from pathlib import Path

from ._support import CONFORMANCE, load_json

from amn.cli import main

VALID01 = str(CONFORMANCE / "valid" / "01-support-agent.amn")


def run(*argv):
    out, err = io.StringIO(), io.StringIO()
    with contextlib.redirect_stdout(out), contextlib.redirect_stderr(err):
        code = main(list(argv))
    return code, out.getvalue(), err.getvalue()


class Cli(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)

    def tearDown(self):
        self.tmp.cleanup()

    def test_parse_to_stdout_and_file(self):
        code, out, _ = run("parse", VALID01)
        self.assertEqual(code, 0)
        self.assertEqual(json.loads(out), load_json(CONFORMANCE / "valid" / "01-support-agent.json"))
        target = self.dir / "m.json"
        self.assertEqual(run("parse", VALID01, "-o", str(target))[0], 0)
        self.assertEqual(json.loads(target.read_text()), json.loads(out))

    def test_print_and_fmt(self):
        code, text, _ = run("print", str(CONFORMANCE / "valid" / "01-support-agent.json"))
        self.assertEqual(code, 0)
        self.assertTrue(text.startswith('amn "Support agent"'))
        code, formatted, _ = run("fmt", VALID01)
        self.assertEqual((code, formatted), (0, text))
        src = self.dir / "x.amn"
        src.write_text("amn\n start api\n  start->end returned\n")
        self.assertEqual(run("fmt", "-w", str(src))[0], 0)
        self.assertEqual(src.read_text(), "amn\n  start api\n  start -> end returned\n")

    def test_lint_exit_codes(self):
        self.assertEqual(run("lint", VALID01)[0], 0)
        code, out, err = run("lint", str(CONFORMANCE / "lint" / "invalid-endpoints.amn"))
        self.assertEqual(code, 1)
        self.assertIn("invalid error: connector 2", out)
        self.assertIn("2 error(s)", err)
        code, out, _ = run("lint", "--json", str(CONFORMANCE / "lint" / "model-rules.amn"))
        self.assertEqual(code, 0)   # warnings only
        self.assertEqual([f["rule"] for f in json.loads(out)],
                         ["model-stated"] * 3 + ["deterministic-no-model"] * 2 + ["loop-limit"])
        code, out, _ = run("lint", "--json", str(CONFORMANCE / "lint" / "invalid-container-cycle.json"))
        self.assertEqual(code, 1)

    def test_syntax_error_reports_position(self):
        code, _, err = run("parse", str(CONFORMANCE / "invalid" / "bad-arrow.amn"))
        self.assertEqual(code, 1)
        self.assertRegex(err, r"bad-arrow\.amn:3:5: syntax error: unknown arrow '<->'")

    def test_missing_file(self):
        code, _, err = run("lint", str(self.dir / "nope.amn"))
        self.assertEqual(code, 1)
        self.assertIn("nope.amn", err)

    def test_page(self):
        out = self.dir / "report.html"
        viewer = self.dir / "viewer.js"
        viewer.write_text("customElements.define('amn-viewer', class extends HTMLElement {});")
        code, _, _ = run("page", VALID01, "-o", str(out), "--viewer", str(viewer),
                         "--title", "Support", "--summary", "How support works.")
        self.assertEqual(code, 0)
        html = out.read_text()
        self.assertIn("<title>Support</title>", html)
        self.assertIn("How support works.", html)
        self.assertIn("customElements.define('amn-viewer'", html)

    def test_page_view(self):
        out = self.dir / "report.html"
        viewer = self.dir / "viewer.js"
        viewer.write_text("customElements.define('amn-viewer', class extends HTMLElement {});")
        big = self.dir / "big.json"
        big.write_text(json.dumps({"amn": "0.2", "connectors": [],
                                   "elements": [{"id": f"s{i}", "kind": "skill"} for i in range(5)]}))
        page = lambda src, *a: run("page", str(src), "-o", str(out), "--viewer", str(viewer), *a)
        code, _, err = page(big)
        self.assertEqual(code, 0)
        self.assertIn("With 5 skills, --view collapsed", err)
        self.assertIn('<amn-viewer src="#amn-model"></amn-viewer>', out.read_text())
        _, _, err = page(big, "--view", "collapsed")
        self.assertNotIn("note:", err)
        self.assertIn('<amn-viewer src="#amn-model" collapsed></amn-viewer>', out.read_text())
        _, _, err = page(big, "--view", "exploded")
        self.assertNotIn("note:", err)
        _, _, err = page(VALID01)
        self.assertNotIn("note:", err)

    def test_page_refuses_secrets(self):
        m = load_json(CONFORMANCE / "valid" / "01-support-agent.json")
        m["elements"][0]["description"] = "uses AKIA" + "IOSFODNN7EXAMPLE"
        src = self.dir / "m.json"
        src.write_text(json.dumps(m))
        out = self.dir / "r.html"
        code, _, err = run("page", str(src), "-o", str(out), "--viewer", os.devnull)
        self.assertEqual(code, 1)
        self.assertIn("aws-access-key", err)
        self.assertFalse(out.exists())

    def test_page_missing_viewer(self):
        code, _, err = run("page", VALID01, "-o", str(self.dir / "r.html"), "--viewer", str(self.dir / "nope.js"))
        self.assertEqual(code, 1)
        self.assertIn("viewer bundle not found", err)


if __name__ == "__main__":
    unittest.main()
