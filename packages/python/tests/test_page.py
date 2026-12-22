"""Page builder and secret detection tests."""

import json
import os
import re
import tempfile
import unittest
from pathlib import Path
from unittest import mock

from ._support import CONFORMANCE, read

from amn import SecretFoundError, build_page, find_secrets, parse
from amn.page import find_viewer_bundle, load_viewer

# Fake secrets assembled at runtime so that this file itself does not trip scanners.
FAKE = {
    "aws-access-key": "AKIA" + "IOSFODNN7EXAMPLE",
    "github-token": "ghp_" + "a1B2c3D4e5F6g7H8i9J0k1L2m3N4o5P6q7R8",
    "github-pat": "github_pat_" + "11ABCDEFG0123456789_abcdefghijklmnop",
    "slack-token": "xoxb-" + "123456789012-abcdefABCDEF",
    "anthropic-key": "sk-ant-" + "api03-abcdefghij0123456789ABCDEFG",
    "openai-key": "sk-" + "proj-abcdefghij0123456789ABCDEFGHIJ",
    "private-key": "-----BEGIN RSA " + "PRIVATE KEY-----\nMIIEow...",
    "jwt": "eyJhbGciOiJIUzI1NiJ9" + ".eyJzdWIiOiIxMjM0NTY3ODkwIn0.dozjgNryP4J3jVmNHl0w5N_XgL0n3I9PlFUP0THsR8U",
    "bearer-token": "Authorization: Bearer " + "abcdefghijklmnopqrstuvwxyz012345",
    "password-assignment": "connect with password=" + "hunter2hunter2",
}


def model_with(text):
    return {"amn": "0.2", "elements": [{"id": "a", "kind": "agent", "description": text}], "connectors": []}


class Secrets(unittest.TestCase):
    def test_each_pattern_is_found(self):
        for name, secret in FAKE.items():
            with self.subTest(pattern=name):
                found = find_secrets(model_with(secret))
                self.assertIn(("elements[0].description", name), found)

    def test_secret_tokens_assignments(self):
        for text in ("token=abcd1234efgh", "secret: s3cr3t-value", "API_KEY = 'abcdefgh1234'"):
            with self.subTest(text=text):
                self.assertTrue(find_secrets(model_with(text)))

    def test_no_false_positives_on_ordinary_models(self):
        for path in sorted((CONFORMANCE / "valid").glob("*.amn")):
            with self.subTest(fixture=path.name):
                self.assertEqual(find_secrets(parse(read(path))), [])
        for text in ("password=<redacted>", "token=********", "max tokens=200", "task-scheduler-agent-001",
                     "Bearer tokens are redacted", "risk-assessment-pipeline-2024", "token budget 8000"):
            with self.subTest(text=text):
                self.assertEqual(find_secrets(model_with(text)), [])

    def test_paths(self):
        m = {"amn": "0.2", "meta": {"title": "x", "notes": ["ok", FAKE["aws-access-key"]]},
             "elements": [], "connectors": [], "run": {"steps": [{"n": 1, "from": "a", "detail": FAKE["jwt"]}]}}
        self.assertEqual(find_secrets(m), [("meta.notes[1]", "aws-access-key"), ("run.steps[0].detail", "jwt")])

    def test_build_page_refuses_and_does_not_leak(self):
        with self.assertRaises(SecretFoundError) as cm:
            build_page(model_with(FAKE["github-token"]), viewer_js="")
        self.assertNotIn(FAKE["github-token"], str(cm.exception))
        self.assertIn("elements[0].description", str(cm.exception))
        self.assertEqual(cm.exception.findings, [("elements[0].description", "github-token")])

    def test_secret_in_summary_is_refused(self):
        with self.assertRaises(SecretFoundError):
            build_page(model_with("fine"), viewer_js=None, summary="key " + FAKE["openai-key"])

    def test_more_kinds_of_key(self):
        # split so that secret scanners do not mistake these for real keys
        for name, value in [("google-api-key", "AIza" + "Sy0123456789abcdefghijklmnopqrstuvw"),
                            ("stripe-key", "sk_" + "live_0123456789abcdefghij"),
                            ("gitlab-token", "glpat-" + "0123456789abcdefghij"),
                            ("npm-token", "npm_" + "0123456789abcdefghijklmnopqrstuvwxyz")]:
            self.assertEqual(find_secrets({"note": "uses " + value}), [("note", name)])


class Page(unittest.TestCase):
    def setUp(self):
        self.model = parse(read(CONFORMANCE / "valid" / "01-support-agent.amn"))
        self.model["meta"]["model"] = "test-model-1"

    def embedded_model(self, page):
        m = re.search(r'<script type="application/json" id="amn-model">(.*?)</script>', page, re.S)
        self.assertIsNotNone(m)
        return json.loads(m.group(1))

    def test_page_with_viewer_bundle(self):
        viewer = "customElements.define('amn-viewer', class extends HTMLElement {}); // </script> inside"
        page = build_page(self.model, viewer_js=viewer, title="Report <1>", summary="What it shows.",
                          date="2026-01-02")
        self.assertTrue(page.startswith("<!DOCTYPE html>"))
        self.assertIn("<title>Report &lt;1&gt;</title>", page)
        self.assertIn('<p class="summary">What it shows.</p>', page)
        self.assertIn("2026-01-02", page)
        self.assertIn("model: test-model-1", page)
        self.assertIn('<amn-viewer src="#amn-model"></amn-viewer>', page)
        self.assertIn("customElements.define('amn-viewer'", page)
        self.assertIn("document.querySelector('amn-viewer')", page)
        self.assertIn("#b8f5d0", page)
        self.assertEqual(page.count("</script>"), 3)   # model, bundle, mount
        self.assertEqual(self.embedded_model(page), self.model)

    def test_viewer_code_is_not_corrupted(self):
        viewer = "const esc = s => s.replace(/</g, '&lt;'); const t = '</div>'; const u = '</script>';"
        page = build_page(self.model, viewer_js=viewer)
        self.assertIn("s.replace(/</g, '&lt;'); const t = '</div>';", page)
        self.assertIn("const u = '<\\/script>';", page)

    def test_script_breakout_is_escaped(self):
        self.model["elements"][0]["description"] = "</script><script>alert(1)</script><!--"
        page = build_page(self.model, viewer_js=None)
        self.assertNotIn("</script><script>alert(1)", page)
        self.assertIn("<\\/script>", page)
        self.assertEqual(self.embedded_model(page), self.model)

    def test_fallback_without_bundle(self):
        page = build_page(self.model, viewer_js=None)
        self.assertNotIn("<amn-viewer", page)
        self.assertIn('<pre class="amn-text">amn &quot;Support agent&quot;', page)
        self.assertIn('download="support-agent.amn.json"', page)
        self.assertIn("data:application/json", page)
        self.assertEqual(self.embedded_model(page), self.model)
        self.assertIn("<h1>Support agent</h1>", page)

    def test_load_viewer_explicit_missing_path(self):
        with self.assertRaises(FileNotFoundError):
            load_viewer("/nonexistent/amn.js")

    def test_viewer_is_not_taken_from_the_current_directory(self):
        # a page runs the bundle, so a folder someone else wrote must not supply it
        with tempfile.TemporaryDirectory() as tmp:
            planted = Path(tmp).resolve() / "packages" / "js" / "dist" / "amn.js"
            planted.parent.mkdir(parents=True)
            planted.write_text("alert(1)", encoding="utf-8")
            old = os.getcwd()
            os.chdir(tmp)
            try:
                with mock.patch("amn.page.__file__", str(Path(tmp) / "elsewhere" / "a" / "b" / "page.py")):
                    self.assertIsNone(find_viewer_bundle())
                    self.assertEqual(find_viewer_bundle(tmp), planted)
            finally:
                os.chdir(old)

    def test_find_viewer_bundle_returns_existing_file_or_none(self):
        found = find_viewer_bundle()
        self.assertTrue(found is None or found.is_file())


if __name__ == "__main__":
    unittest.main()
