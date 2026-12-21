"""Run the shared conformance suite in ../../conformance.

Expected outputs (``NAME.json``, ``NAME.lint.json``, ``NAME.expected.json``)
are compared when they exist; fixtures without one are still parsed, printed
and linted so that nothing crashes.
"""

import collections
import json
import unittest

from ._support import CONFORMANCE, load_json, read

from amn import AmnSyntaxError, has_errors, lint, parse, print_text
from amn.catalogue import RULES

VALID = sorted((CONFORMANCE / "valid").glob("*.amn"))
LINT_TEXT = sorted((CONFORMANCE / "lint").glob("*.amn"))
LINT_JSON = sorted(p for p in (CONFORMANCE / "lint").glob("*.json") if not p.name.endswith(".lint.json"))
INVALID = sorted((CONFORMANCE / "invalid").glob("*.amn"))


def finding_key(f):
    target = None
    for k in ("element", "connector", "step"):
        if k in f:
            target = (k, f[k])
            break
    return (f["rule"], f["severity"], target)


def expected_findings(path):
    data = load_json(path)
    if isinstance(data, dict):
        data = data.get("findings", data.get("lint", []))
    return data


def lint_file_for(path):
    base = path.name[: -len(path.suffix)]
    return path.with_name(base + ".lint.json")


class ValidFixtures(unittest.TestCase):
    def test_fixtures_exist(self):
        self.assertGreaterEqual(len(VALID), 11)

    def test_all_parse(self):
        for path in VALID:
            with self.subTest(fixture=path.name):
                model = parse(read(path))
                self.assertEqual(model["amn"], "0.2")
                self.assertTrue(model["elements"])

    def test_01_matches_handwritten_json(self):
        model = parse(read(CONFORMANCE / "valid" / "01-support-agent.amn"))
        self.assertEqual(model, load_json(CONFORMANCE / "valid" / "01-support-agent.json"))

    def test_expected_json_when_present(self):
        compared = 0
        for path in VALID + LINT_TEXT:
            expected = path.with_suffix(".json")
            if not expected.exists():
                continue
            compared += 1
            with self.subTest(fixture=path.name):
                self.assertEqual(parse(read(path)), load_json(expected))
        self.assertGreaterEqual(compared, 1)

    def test_round_trip(self):
        for path in VALID + LINT_TEXT:
            with self.subTest(fixture=path.name):
                model = parse(read(path))
                text = print_text(model)
                self.assertEqual(parse(text), model, msg="printed text:\n" + text)
                # printing is stable
                self.assertEqual(print_text(parse(text)), text)

    def test_valid_fixtures_have_no_lint_errors(self):
        for path in VALID:
            with self.subTest(fixture=path.name):
                findings = lint(parse(read(path)))
                self.assertFalse(has_errors(findings), json.dumps(findings, indent=2))

    def test_valid_lint_expectations_when_present(self):
        for path in VALID:
            expected = lint_file_for(path)
            if not expected.exists():
                continue
            with self.subTest(fixture=path.name):
                got = set(finding_key(f) for f in lint(parse(read(path))))
                want = set(finding_key(f) for f in expected_findings(expected))
                self.assertEqual(got, want)

    def test_expected_json_lints_like_text(self):
        """A hand-written expected JSON lints the same as the parsed text."""
        for path in VALID:
            expected = path.with_suffix(".json")
            if expected.exists():
                with self.subTest(fixture=path.name):
                    self.assertEqual(lint(load_json(expected)), lint(parse(read(path))))


class LintFixtures(unittest.TestCase):
    @staticmethod
    def rule_prefix(path):
        # flow-complete-no-events.amn -> "flow-complete"; tool-rules.amn -> "tool"; invalid-x.json -> "invalid"
        name = path.stem
        if name.startswith("invalid"):
            return "invalid"
        if name.endswith("-no-events"):
            name = name[: -len("-no-events")]
        if name.endswith("-rules"):
            name = name[: -len("-rules")]
        return name

    def model_for(self, path):
        return load_json(path) if path.suffix == ".json" else parse(read(path))

    def test_named_rules_fire(self):
        for path in LINT_TEXT + LINT_JSON:
            with self.subTest(fixture=path.name):
                rules = {f["rule"] for f in lint(self.model_for(path))}
                prefix = self.rule_prefix(path)
                self.assertTrue(any(r.startswith(prefix) for r in rules), f"{path.name}: expected a {prefix} rule among {sorted(rules)}")

    def test_lint_expectations_when_present(self):
        for path in LINT_TEXT + LINT_JSON:
            expected = lint_file_for(path)
            if not expected.exists():
                continue
            with self.subTest(fixture=path.name):
                got = set(finding_key(f) for f in lint(self.model_for(path)))
                want = set(finding_key(f) for f in expected_findings(expected))
                self.assertEqual(got, want)

    def test_findings_are_well_formed_and_sorted(self):
        for path in LINT_TEXT + LINT_JSON:
            with self.subTest(fixture=path.name):
                findings = lint(self.model_for(path))
                for f in findings:
                    self.assertIn(f["severity"], ("error", "warning"))
                    self.assertEqual(f["severity"] == "error", f["rule"] == "invalid")
                    self.assertTrue(f["message"])
                order = [RULES.index(f["rule"]) for f in findings]
                self.assertEqual(order, sorted(order))


class InvalidFixtures(unittest.TestCase):
    def outcome(self, path):
        """'parse' if the text does not parse, else the set of error rules."""
        try:
            model = parse(read(path))
        except AmnSyntaxError:
            return "parse"
        return {f["rule"] for f in lint(model) if f["severity"] == "error"}

    def test_invalid_fixtures_fail(self):
        self.assertTrue(INVALID)
        for path in INVALID:
            with self.subTest(fixture=path.name):
                result = self.outcome(path)
                self.assertTrue(result == "parse" or result, f"{path.name} parsed with no errors")

    def test_expected_outcomes_when_present(self):
        for path in INVALID:
            expected = path.with_name(path.stem + ".expected.json")
            if not expected.exists():
                continue
            with self.subTest(fixture=path.name):
                data = load_json(expected)
                # { "error": "parse" } or { "error": "lint", "rules": ["invalid", …] }
                if isinstance(data, dict):
                    if data.get("error") == "parse":
                        data = ["parse"]
                    else:
                        data = data.get("rules", [])
                if isinstance(data, str):
                    data = [data]
                wanted = {d if isinstance(d, str) else d.get("rule") for d in data}
                result = self.outcome(path)
                if "parse" in wanted:
                    self.assertEqual(result, "parse")
                else:
                    self.assertNotEqual(result, "parse")
                    self.assertTrue(wanted <= result, f"expected {sorted(wanted)}, got {sorted(result)}")

    def test_syntax_errors_carry_positions(self):
        for path in INVALID:
            try:
                parse(read(path))
            except AmnSyntaxError as e:
                with self.subTest(fixture=path.name):
                    self.assertGreater(e.line, 0)
                    self.assertGreater(e.column, 0)
                    self.assertIn(f"line {e.line}", str(e))


if __name__ == "__main__":
    unittest.main()
