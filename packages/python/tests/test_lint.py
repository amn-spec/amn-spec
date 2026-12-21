"""Linter tests for rules W1 to W12 (docs/model.md section 6)."""

import unittest

from . import _support  # noqa: F401

from amn import has_errors, lint, parse


def rules(model, keep_w14=False):
    # W14 (tool with no provider) is tested on its own; most tests declare bare tools.
    return [(f["rule"], f.get("element", f.get("connector", f.get("step"))))
            for f in lint(model) if keep_w14 or f["rule"] != "W14"]


def doc(elements, connectors=(), views=("structure",), **extra):
    d = {"amn": "0.1", "views": [{"type": v} for v in views], "elements": list(elements),
         "connectors": list(connectors)}
    d.update(extra)
    return d


class Structural(unittest.TestCase):
    def test_clean_model(self):
        m = parse('amn flow\n  models { model m }\n  start api\n  agent a on m\n  start -> a -> end returned')
        self.assertEqual(lint(m), [])
        self.assertFalse(has_errors([]))

    def test_w1_document_shape(self):
        self.assertEqual(rules({"amn": "0.2", "elements": [], "connectors": []}), [("W1", None)])
        self.assertEqual([f["rule"] for f in lint("nonsense")], ["W1"])
        self.assertEqual(len(lint({"amn": "0.1"})), 2)

    def test_w1_one_finding_per_element(self):
        m = doc([{"id": "a", "kind": "agent", "badge": "m"}, {"id": "a", "kind": "wizard"}])
        self.assertEqual(rules(m), [("W1", "a")])
        self.assertIn("duplicate", lint(m)[0]["message"])
        self.assertIn("wizard", lint(m)[0]["message"])

    def test_w1_references(self):
        m = doc([{"id": "s", "kind": "subagent", "parent": "nobody", "in": "nowhere", "badge": "m"},
                 {"id": "t", "kind": "tool", "side": "read", "server": "ghost"},
                 {"id": "e", "kind": "error", "attachedTo": "x"}],
                [{"from": "s", "to": "t", "kind": "zap"}],
                run={"steps": [{"n": 1, "from": "ghost"}]})
        found = rules(m)
        self.assertIn(("W1", "s"), found)
        self.assertIn(("W1", "t"), found)
        self.assertIn(("W1", "e"), found)
        self.assertIn(("W1", 0), found)
        self.assertIn(("W1", 1), [(f["rule"], f.get("step")) for f in lint(m)])

    def test_w1_enums(self):
        m = doc([{"id": "s", "kind": "start", "trigger": "telepathy"},
                 {"id": "e", "kind": "environment"},
                 {"id": "t", "kind": "tool", "side": "sideways"}])
        self.assertEqual(rules(m), [("W1", "s"), ("W1", "e"), ("W1", "t")])

    def test_w1_profile_kinds(self):
        ok = doc([{"id": "r", "kind": "mcp:resource", "extends": "knowledge"}], profiles=[{"prefix": "mcp"}])
        self.assertEqual(lint(ok), [])
        no_ext = doc([{"id": "r", "kind": "mcp:resource"}], profiles=[{"prefix": "mcp"}])
        self.assertEqual(rules(no_ext), [("W1", "r")])
        no_profile = doc([{"id": "r", "kind": "mcp:resource", "extends": "knowledge"}])
        self.assertEqual(rules(no_profile), [("W1", "r")])

    def test_profile_kind_treated_as_extended_kind(self):
        m = parse('amn structure\n  profile x\n  x:bot b "Bot" extends=agent\n  tool t side=read\n  b ~> t')
        self.assertEqual(rules(m), [("W10", "b")])


class Semantic(unittest.TestCase):
    def test_w2(self):
        m = parse('amn structure\n  models { model m }\n  agent a on m\n  tool t side=read\n  memory mem\n'
                  '  decision d\n  d ~> t\n  a => t\n  t ..> a\n  a ~> mem\n  agent b on m produces mem')
        self.assertEqual(rules(m), [("W2", 1), ("W2", 2), ("W2", 3), ("W2", 4), ("W2", 6)])

    def test_w3(self):
        m = parse('amn structure\n  models { model m }\n  orchestrator o on m; orchestrator p on m\n'
                  '  subagent one on m; subagent two on m; subagent three on m parent=o; subagent four on m parent=o\n'
                  '  o => one\n  o => two\n  p => two\n  o => four')
        self.assertEqual(rules(m), [("W3", "two")])

    def test_w4(self):
        m = parse('amn flow\n  models { model m }\n  start api\n  agent a on m\n  agent b on m\n  human h\n'
                  '  human lonely\n  start -> a -> end returned\n  b -> end failed\n  a --> h\n  error oops at a\n'
                  '  oops -> end escalated\n  error orphan at b')
        self.assertEqual(rules(m), [("W4", "b"), ("W4", "end-failed")])

    def test_w4_needs_start_and_end(self):
        m = doc([{"id": "a", "kind": "agent", "badge": "m"}], views=("flow",))
        self.assertEqual(rules(m), [("W4", None), ("W4", None), ("W4", "a")])

    def test_w4_only_for_flow_views(self):
        self.assertEqual(lint(doc([{"id": "a", "kind": "agent", "badge": "m"}])), [])

    def test_w5(self):
        base = 'amn flow\n  start api\n  parallel p\n  agent a badge=m\n  agent b badge=m\n  start -> p\n'
        joined = parse(base + '  parallel j\n  p -> a, b\n  a, b -> j -> end returned')
        self.assertEqual(lint(joined), [])
        own_ends = parse(base + '  p -> a, b\n  a -> end returned\n  b -> end failed')
        self.assertEqual(lint(own_ends), [])
        shared = parse(base + '  p -> a, b\n  a, b -> end returned')
        self.assertEqual(rules(shared), [("W5", "p")])

    def test_w6(self):
        base = 'amn flow\n  start api\n  start -> approval ok "OK"{}\n'
        def check(extra, timeout=""):
            text = base.replace("{}", " " + timeout) + extra
            return rules(parse(text))
        self.assertEqual(check("  ok -> end returned\n  ok -> end failed : Declined"), [])
        self.assertEqual(check("  ok -> end returned : Approved\n  ok -> end failed : DENY"), [])
        self.assertEqual(check("  ok -> end returned\n  ok -> end failed"), [("W6", "ok")])
        self.assertEqual(check("  ok -> end returned\n  ok -> end failed : rejected", "timeout=1h"), [("W6", "ok")])
        self.assertEqual(check("  ok -> end returned\n  ok -> end failed : rejected\n  ok -> end silent : timed out",
                               "timeout=1h"), [])

    def test_w7(self):
        m = doc([{"id": "e1", "kind": "environment", "env": "sandbox", "in": "e2"},
                 {"id": "e2", "kind": "environment", "env": "sandbox", "in": "e1"},
                 {"id": "t", "kind": "tool", "side": "read"},
                 {"id": "x", "kind": "tool", "side": "read", "in": "t"}])
        self.assertEqual(rules(m), [("W7", "e1"), ("W7", "e2"), ("W7", "x")])

    def test_w8(self):
        base = ('amn flow\n  models { model m }\n  start api\n  env sandbox box { agent a on m }\n'
                '  boundary third-party { mcp pay tools charge(irreversible), quote(read) }\n')
        unguarded = parse(base + '  start -> a -> end returned\n  a ~> pay.charge\n  a ~> pay.quote\n  a ~> pay')
        self.assertEqual(rules(unguarded), [("W8", 3), ("W8", 5)])
        guarded = parse(base + '  start -> guardrail g type=policy -> a -> end returned\n  a ~> pay.charge')
        self.assertEqual(lint(guarded), [])
        same_side = parse('amn flow\n  models { model m }\n  start api\n  agent a on m\n  tool t side=write provider=custom\n'
                          '  start -> a -> end returned\n  a ~> t')
        self.assertEqual(lint(same_side), [])

    def test_w9_w10_w11(self):
        m = parse('amn structure\n  agent a loop\n  tool t\n  evaluator e badge=judge loop until=good\n'
                  '  modelcall c model=fast\n  a ~> t')
        self.assertEqual(rules(m), [("W9", "t"), ("W10", "a"), ("W11", "a")])

    def test_w12(self):
        m = parse('amn structure\n  agent a badge=m inferred=true\n  agent b badge=m\n'
                  '  tool del side=irreversible\n  a ~> del\n  b ~> del')
        self.assertEqual(rules(m), [("W12", 0)])

    def test_sorting(self):
        m = parse('amn flow\n  agent a loop\n  tool t provider=builtin\n  a ~> t\n  a ~> nothing')
        self.assertEqual([f["rule"] for f in lint(m)], ["W1", "W4", "W4", "W4", "W9", "W10", "W11"])
        self.assertTrue(has_errors(lint(m)))


if __name__ == "__main__":
    unittest.main()


class HooksAndProviders(unittest.TestCase):
    def test_hook_needs_attachment(self):
        m = doc([{"id": "h", "kind": "hook", "event": "pre-tool"}])
        self.assertIn(("W1", "h"), rules(m))

    def test_w13_deterministic_on_model(self):
        m = doc([{"id": "m", "kind": "model"},
                 {"id": "g", "kind": "guardrail", "deterministic": True}],
                [{"kind": "runs-on", "from": "g", "to": "m"}])
        self.assertIn(("W13", "g"), rules(m))

    def test_w14_providers(self):
        m = doc([{"id": "a", "kind": "tool"},
                 {"id": "b", "kind": "tool", "provider": "builtin"},
                 {"id": "c", "kind": "tool", "provider": "api"},
                 {"id": "s", "kind": "external-system"},
                 {"id": "d", "kind": "tool", "provider": "api", "system": "s"},
                 {"id": "e", "kind": "tool", "provider": "warp"}])
        got = rules(m, keep_w14=True)
        self.assertIn(("W14", "a"), got)
        self.assertIn(("W14", "c"), got)
        self.assertNotIn(("W14", "b"), got)
        self.assertNotIn(("W14", "d"), got)
        self.assertIn(("W1", "e"), got)
