"""Printer tests: canonical text that parses back to an equal model."""

import unittest

from . import _support  # noqa: F401

from amn import parse, print_text

ROUND_TRIP_SAMPLES = {
    "multi-declaration": 'amn flow "X"\n  models { model m "M" }\n'
                         '  agent a, b "B" on m produces artifact:r loop max=2\n  start api -> a\n  a -> b -> end returned',
    "boundary dedupe": "amn structure\n  boundary third-party { tool x side=write }\n"
                       '  boundary third-party "Second" { tool y side=read }\n  boundary untrusted level=internal { }',
    "labels": 'amn flow\n  start api\n  agent a; agent b\n  start -> a : "tricky # label; here"\n'
              '  a -> b : with: colon, >= 3\n  a -> b : "  padded  "\n  b -> end failed : "quote \\" inside"',
    "events": 'amn flow\n  agent a\n  start api\n  start human named "N" via "two words"\n  error at a\n'
              '  error boom "Boom" at a\n  wait timer "Later"\n  wait human w2\n  start -> a -> end silent',
    "read and write": 'amn structure\n  agent a\n  memory mem "Mem"\n  skill s\n  a ..> mem\n  mem ..> a\n'
                      '  s ..> a\n  agent z readwrites memory:other scope=session writes artifact:out produces artifact:out2',
    "fanout": "amn flow\n  start api\n  orchestrator o; subagent x; subagent y\n  start -> o\n"
              "  o =>[2, parallel] x, y\n  o =>[*, async] x\n  o =>[async] y\n  x <= y\n  x --> y\n  x =>> y",
    "nested containers": 'amn deployment\n  env vendor-hosted cloud "Cloud" vendor=acme {\n'
                         '    models { model local "Local" hosting=local; router r strategy=cascade on local }\n'
                         '    env sandbox box egress=none { agent a on r }\n    group g { }\n  }\n'
                         '  window ctx budget=1000 { prompt p "P" version=2 }',
    "profiles and steps": 'amn run\n  profile mcp "0.1"\n  mcp:resource h "H" extends=knowledge\n'
                          '  agent a reads h\n  tool t side=read\n  step a ~> t "Called" durationMs=5 cost=0.25\n'
                          '  step a "Thought" status=retried\n  step h ..> a',
    "values": 'amn structure\n  agent a text="5" flag=true other="true" n=-3 f=1.5 e=1e-07 list=a,b '
              'esc="back\\\\slash" empty="" spaced="a b" multi="line1\nline2"',
    "continuation": 'amn structure\n  models { model m }\n  agent a "A"\n    on m\n    reads prompt:p\n    loop until=done',
}


class RoundTrip(unittest.TestCase):
    def test_samples(self):
        for name, text in ROUND_TRIP_SAMPLES.items():
            with self.subTest(sample=name):
                model = parse(text)
                printed = print_text(model)
                self.assertEqual(parse(printed), model, msg="printed:\n" + printed)
                self.assertEqual(print_text(parse(printed)), printed)

    def test_output_shape(self):
        text = print_text(parse('amn flow "T"\n  models { model m "M" }\n  start api\n'
                                '  env sandbox box { agent a "A" on m }\n  start -> a -> end returned'))
        self.assertEqual(text, (
            'amn flow "T"\n'
            '  models { model m "M" }\n'
            '  start api\n'
            '  env sandbox box {\n'
            '    agent a "A" on m\n'
            '  }\n'
            '  start -> a\n'
            '  a -> end returned\n'))

    def test_long_declarations_wrap_onto_continuation_lines(self):
        text = print_text(parse('amn structure\n  agent support "Support agent with a long name" '
                                'reads prompt:support-policy, fewshot:good-replies '
                                'readwrites memory:customer-history loop max=5'))
        lines = text.splitlines()
        self.assertEqual(lines[1], '  agent support "Support agent with a long name"')
        self.assertEqual(lines[2], "    reads support-policy, good-replies")


class FromJson(unittest.TestCase):
    """JSON written by hand or by other tools, not produced by the parser."""

    def test_spec_example(self):
        model = {
            "amn": "0.1",
            "meta": {"title": "Code review system", "generatedBy": "human"},
            "elements": [
                {"id": "start", "kind": "start", "trigger": "human", "channel": "chat"},
                {"id": "cloud", "kind": "environment", "env": "vendor-hosted", "label": "Vendor platform"},
                {"id": "box", "kind": "environment", "env": "sandbox", "in": "cloud", "isolation": "microVM"},
                {"id": "big", "kind": "model", "label": "Large model", "hosting": "vendor-api"},
                {"id": "lead", "kind": "orchestrator", "label": "Review lead", "in": "cloud"},
                {"id": "sec", "kind": "subagent", "label": "Security check", "parent": "lead", "in": "box"},
                {"id": "skill", "kind": "skill", "label": "code-review"},
                {"id": "ok", "kind": "approval", "approver": "developer"},
                {"id": "end", "kind": "end", "outcome": "artifact"},
            ],
            "connectors": [
                {"from": "start", "to": "lead", "kind": "sequence"},
                {"from": "lead", "to": "sec", "kind": "delegate", "cardinality": 1},
                {"from": "skill", "to": "lead", "kind": "read"},
                {"from": "lead", "to": "big", "kind": "runs-on"},
                {"from": "lead", "to": "ok", "kind": "sequence"},
                {"from": "ok", "to": "end", "kind": "sequence"},
            ],
            "views": [{"type": "structure"}, {"type": "flow"}],
        }
        text = print_text(model)
        back = parse(text)
        self.assertEqual(back["elements"], model["elements"])
        # the late runs-on connector is kept (moved onto lead's declaration)
        self.assertCountEqual([tuple(sorted(c.items())) for c in back["connectors"]],
                              [tuple(sorted(c.items())) for c in model["connectors"]])
        self.assertIn("# meta.generatedBy: human", text)
        self.assertIn("# views: structure, flow", text)

    def test_unrepresentable_fields_are_noted(self):
        model = {"amn": "0.1", "views": [{"type": "flow"}],
                 "elements": [{"id": "a", "kind": "agent", "tags": ["x"]},
                              {"id": "b", "kind": "agent"}],
                 "connectors": [{"from": "a", "to": "b", "kind": "sequence", "id": "c1", "inferred": True}]}
        text = print_text(model)
        self.assertIn("# element a: fields not representable in text: tags", text)
        self.assertIn("fields not representable in text: id, inferred", text)
        self.assertEqual(parse(text)["connectors"], [{"from": "a", "to": "b", "kind": "sequence"}])

    def test_unknown_kind_is_skipped_with_a_note(self):
        model = {"amn": "0.1", "elements": [{"id": "w", "kind": "wizard"}], "connectors": []}
        text = print_text(model)
        self.assertIn("# skipped element 'w'", text)
        self.assertEqual(parse(text)["elements"], [])

    def test_explicit_in_when_container_is_closed(self):
        model = {"amn": "0.1", "views": [{"type": "structure"}],
                 "elements": [{"id": "g", "kind": "group"}, {"id": "x", "kind": "agent"},
                              {"id": "y", "kind": "agent", "in": "g"}],
                 "connectors": []}
        self.assertEqual(parse(print_text(model))["elements"], model["elements"])


if __name__ == "__main__":
    unittest.main()
