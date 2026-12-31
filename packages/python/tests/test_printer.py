"""Printer tests: canonical text that parses back to an equal model."""

import unittest

from . import _support  # noqa: F401

from amn import parse, print_text

ROUND_TRIP_SAMPLES = {
    "gets, does, gives": 'amn\n  start api\n  agent a "A" loop max=2\n    gets="x & y"\n    does="Sorts"\n'
                         '    gives="z"\n    reads prompt:p\n  agent b does="Checks"\n'
                         '  start -> a -> b -> end returned gives="z"',
    "multi-declaration": 'amn "X"\n  models { model m "M" }\n'
                         '  agent a, b "B" on m writes artifact:r loop max=2\n  start api -> a\n  a -> b -> end returned',
    "env trust dedupe": "amn\n  env third-party { tool x side=write }\n"
                        '  env third-party "Second" { tool y side=read }\n  env untrusted trust=internal { }\n'
                        '  env zone trust=untrusted { }',
    "labels": 'amn\n  start api\n  agent a; agent b\n  start -> a : "tricky # label; here"\n'
              '  a -> b : with: colon, >= 3\n  a -> b : "  padded  "\n  b -> end failed : "quote \\" inside"',
    "events": 'amn\n  agent a\n  start api\n  start human named "N" via "two words"\n'
              '  hook h "H" at a event=pre-tool effect=block\n  gate g "G" by=code\n  start -> a -> g -> end silent',
    "read and write": 'amn\n  agent a\n  store mem "Mem"\n  skill s\n  a ..> mem\n  mem ..> a\n'
                      '  s ..> a\n  agent z readwrites store:other scope=session writes artifact:out',
    "fanout": "amn\n  start api\n  agent o; agent x; agent y\n  start -> o\n"
              "  o =>[2, async] x, y\n  o =>[*] x\n  o =>[async] y\n  x =>> y\n  x =>>[3] y",
    "nested containers": 'amn\n  env vendor-hosted cloud "Cloud" vendor=acme {\n'
                         '    models { model local "Local" hosting=local; model other }\n'
                         '    env sandbox box egress=none { agent a on local, other }\n    env g { }\n  }',
    "steps": 'amn run\n  store h "H"\n'
             '  agent a reads h\n  tool t side=read\n  step a ~> t "Called" durationMs=5 cost=0.25\n'
             '  step a "Thought" status=retried\n  step h ..> a',
    "values": 'amn\n  agent a text="5" flag=true other="true" n=-3 f=1.5 e=1e-07 list=a,b '
              'esc="back\\\\slash" empty="" spaced="a b" multi="line1\nline2"',
    "continuation": 'amn\n  models { model m }\n  agent a "A"\n    on m\n    reads prompt:p\n    loop until=done',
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
        text = print_text(parse('amn "T"\n  models { model m "M" }\n  start api\n'
                                '  env sandbox box { agent a "A" on m }\n  start -> a -> end returned'))
        self.assertEqual(text, (
            'amn "T"\n'
            '  models { model m "M" }\n'
            '  start api\n'
            '  env sandbox box {\n'
            '    agent a "A" on m\n'
            '  }\n'
            '  start -> a\n'
            '  a -> end returned\n'))

    def test_long_declarations_wrap_onto_continuation_lines(self):
        text = print_text(parse('amn\n  agent support "Support agent with a long name" '
                                'reads prompt:support-policy, prompt:good-replies '
                                'readwrites store:customer-history loop max=5'))
        lines = text.splitlines()
        self.assertEqual(lines[1], '  agent support "Support agent with a long name"')
        self.assertEqual(lines[2], "    reads support-policy, good-replies")


class FromJson(unittest.TestCase):
    """JSON written by hand or by other tools, not produced by the parser."""

    def test_spec_example(self):
        model = {
            "amn": "0.2",
            "meta": {"title": "Code review system", "generatedBy": "human"},
            "elements": [
                {"id": "start", "kind": "start", "trigger": "human", "channel": "chat"},
                {"id": "cloud", "kind": "environment", "env": "vendor-hosted", "label": "Vendor platform"},
                {"id": "box", "kind": "environment", "env": "sandbox", "in": "cloud", "isolation": "microVM"},
                {"id": "big", "kind": "model", "label": "Large model", "hosting": "vendor-api"},
                {"id": "lead", "kind": "agent", "label": "Review lead", "in": "cloud", "model": "big"},
                {"id": "sec", "kind": "agent", "label": "Security check", "in": "box", "model": ["big"]},
                {"id": "skill", "kind": "skill", "label": "code-review"},
                {"id": "ok", "kind": "gate", "approver": "developer"},
                {"id": "end", "kind": "end", "outcome": "artifact"},
            ],
            "connectors": [
                {"from": "start", "to": "lead", "kind": "sequence"},
                {"from": "lead", "to": "sec", "kind": "delegate", "count": 1},
                {"from": "skill", "to": "lead", "kind": "read"},
                {"from": "lead", "to": "ok", "kind": "sequence"},
                {"from": "ok", "to": "end", "kind": "sequence"},
            ],
        }
        text = print_text(model)
        back = parse(text)
        expected = [dict(e) for e in model["elements"]]
        expected[5]["model"] = "big"  # a one-model list reads back as a string
        self.assertEqual(back["elements"], expected)
        self.assertCountEqual([tuple(sorted(c.items())) for c in back["connectors"]],
                              [tuple(sorted(c.items())) for c in model["connectors"]])
        self.assertIn("# meta.generatedBy: human", text)

    def test_unrepresentable_fields_are_noted(self):
        model = {"amn": "0.2",
                 "elements": [{"id": "a", "kind": "agent", "tags": ["x"]},
                              {"id": "b", "kind": "agent"}],
                 "connectors": [{"from": "a", "to": "b", "kind": "sequence", "id": "c1", "inferred": True}]}
        text = print_text(model)
        self.assertIn("# element a: fields not representable in text: tags", text)
        self.assertIn("fields not representable in text: id, inferred", text)
        self.assertEqual(parse(text)["connectors"], [{"from": "a", "to": "b", "kind": "sequence"}])

    def test_unknown_kind_is_skipped_with_a_note(self):
        model = {"amn": "0.2", "elements": [{"id": "w", "kind": "wizard"}], "connectors": []}
        text = print_text(model)
        self.assertIn("# skipped element 'w'", text)
        self.assertEqual(parse(text)["elements"], [])

    def test_explicit_in_when_container_is_closed(self):
        model = {"amn": "0.2",
                 "elements": [{"id": "g", "kind": "environment"}, {"id": "x", "kind": "agent"},
                              {"id": "y", "kind": "agent", "in": "g"}],
                 "connectors": []}
        self.assertEqual(parse(print_text(model))["elements"], model["elements"])

    def test_gets_does_gives_take_a_line_each(self):
        text = print_text(parse('amn\n  agent a gets="x" does="y"\n  agent b does="z"\n'))
        self.assertRegex(text, r'agent a\n +gets="?x"?\n +does="?y"?\n')
        self.assertRegex(text, r'agent b does="?z"?\n')


if __name__ == "__main__":
    unittest.main()
