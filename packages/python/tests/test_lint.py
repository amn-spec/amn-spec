"""Linter tests: the structural rule ``invalid`` and the twelve named warnings."""

import unittest

from . import _support  # noqa: F401

from amn import has_errors, lint, parse
from amn.catalogue import RULES
from amn.lint import unguarded_writes

M = 'models { model m "M" }'


def rules(text, keep_provider=False):
    """Rule names found for AMN text. tool-provider and environment-stated are tested on their own."""
    return [f["rule"] for f in lint(parse(text))
            if f["rule"] != "environment-stated" and (keep_provider or f["rule"] != "tool-provider")]


class Lint(unittest.TestCase):
    def test_clean_flow(self):
        self.assertEqual(rules(f'amn\n{M}\nstart api\nagent a "A" on m\nstart -> a -> end returned gives=x'), [])
        self.assertFalse(has_errors([]))

    def test_invalid_schema_essentials(self):
        f = lint({
            "amn": "0.2",
            "mode": "replay",
            "elements": [
                {"id": "s", "kind": "start"},
                {"id": "e", "kind": "end", "outcome": "won"},
                {"id": "v", "kind": "environment", "env": "moon", "trust": "maybe"},
                {"id": "t", "kind": "tool", "side": "maybe", "in": "nowhere"},
                {"id": "x", "kind": "orchestrator"},
                {"id": "h", "kind": "hook"},
                {"id": "g", "kind": "gate", "by": "magic"},
                {"id": "bad id", "kind": "agent", "model": "ghost"},
            ],
            "connectors": [{"from": "s", "to": "e", "kind": "teleport", "count": 0},
                           {"from": "s", "to": "e", "kind": "sequence", "returns": False}],
            "run": {"steps": [{"from": "ghost", "status": "meh"}]},
        })
        self.assertTrue(has_errors(f))
        msgs = "\n".join(x["message"] for x in f if x["rule"] == "invalid")
        for s in ['"mode"', 'needs "trigger"', '"outcome"', '"env"', '"trust"', '"side"', '"in": "nowhere"',
                  'unknown kind "orchestrator"', 'needs "attachedTo"', '"by"', "not a valid identifier",
                  '"model": "ghost"', "unknown connector kind", '"count"', "belong on a delegate",
                  '"from": "ghost"', '"status"']:
            self.assertIn(s, msgs)
        self.assertEqual([x["rule"] for x in lint(None)], ["invalid"])
        self.assertEqual(lint({"amn": "0.1", "elements": [], "connectors": []})[0]["rule"], "invalid")

    def test_store_and_tool_types(self):
        ok = parse('amn\nmodels { model m "M" }\nstart api\nenv sandbox box {\nagent a "A" on m reads store:n, store:k\n'
                   'store n "N" type=memory\nstore k "K" type=knowledge\n'
                   'tool c "C" type=code side=write provider=builtin\ntool w "W" type=computer side=write provider=builtin\n}\n'
                   'start -> a -> end returned gives=x\na ~> c\na ~> w')
        self.assertEqual(lint(ok), [])
        bad = lint({"amn": "0.2", "elements": [{"id": "s", "kind": "store", "type": "vector"},
                                                 {"id": "t", "kind": "tool", "type": "robot", "side": "read", "provider": "custom"}],
                    "connectors": []})
        msgs = "\n".join(f["message"] for f in bad if f["rule"] == "invalid")
        self.assertIn('"type": "vector"', msgs)
        self.assertIn('"type": "robot"', msgs)

    def test_invalid_connector_endpoints(self):
        found = rules(f'amn\n{M}\nagent a "A" on m\nprompt p "P"\ntool t "T" side=read\nt => a\na ~> p\np ..> t')
        self.assertEqual([r for r in found if r == "invalid"], ["invalid"] * 3)
        ok = rules(f'amn\n{M}\nagent a "A" on m\ngate g "G" by=model on m\ntool t "T" side=read\ng ~> t\na ..> store s "S"')
        self.assertNotIn("invalid", ok)

    def test_invalid_model_and_hook_targets(self):
        self.assertIn("invalid", rules(f'amn\n{M}\nagent a "A" on m\nagent b "B" model=a'))
        self.assertIn("invalid", rules(f'amn\n{M}\ntool t "T" side=read\nhook h "H" at t event=pre-tool'))

    def test_flow_complete(self):
        self.assertEqual(rules(f'amn\n{M}\nagent a "A" on m'), ["flow-complete", "flow-complete"])
        ok = f'amn\n{M}\nstart api\nagent a "A" on m\nhuman h "Ops"\nstart -> a -> end returned gives=x'
        self.assertEqual(rules(ok), [])
        self.assertEqual(rules(ok + '\nagent lost "Lost" on m'), ["flow-complete"])
        self.assertEqual(rules(ok + '\nagent w "Worker" on m\na => w'), [])

    def test_gate_reject_path(self):
        head = f'amn\n{M}\nstart api\nagent a "A" on m\nstart -> a -> gate ok "OK"'
        self.assertEqual(rules(head + "\nok -> end returned gives=x\nok -> end failed : Declined"), [])
        self.assertEqual(rules(head + "\nok -> end returned gives=x\nok -> end failed"), ["gate-reject-path"])
        self.assertEqual(rules(head + " timeout=1h\nok -> end returned gives=x : APPROVED\nok -> end failed : Deny\n"
                                      "ok -> end silent : Timed out"), [])
        self.assertEqual(rules(f'amn\n{M}\nstart api\nagent a "A" on m\nstart -> a -> gate c "Check" by=code -> end returned gives=x'), [])

    def test_unguarded_write(self):
        head = f'amn\n{M}\nstart api\nenv sandbox box {{ agent a "A" on m }}\nmcp srv "S" tools look(read), send(write)'
        self.assertEqual(rules(head + "\nstart -> a -> end returned gives=x\na ~> srv"), ["unguarded-write"])
        self.assertEqual(rules(head + "\nstart -> a -> end returned gives=x\na ~> srv.look"), [])
        self.assertEqual(rules(head + '\nstart -> gate g "G" by=code -> a -> end returned gives=x\na ~> srv.send'), [])
        self.assertEqual(rules(head + '\nhook h "H" at a event=pre-tool effect=block\nstart -> a -> end returned gives=x\na ~> srv.send'), [])
        self.assertEqual(rules(f'amn\n{M}\nstart api\nenv sandbox box {{ agent a "A" on m; tool t "T" side=write }}\n'
                               "start -> a -> end returned gives=x\na ~> t"), [])
        model = parse(head + "\nstart -> a -> end returned gives=x\na ~> srv.send")
        self.assertEqual([(x["from"], x["to"], x["side"]) for x in unguarded_writes(model)], [("a", "srv.send", "write")])

    def test_tools_reach_stores_artifacts_and_systems(self):
        head = f'amn\n{M}\nstart api\nagent a "A" on m\nstart -> a -> end returned gives=x\n'
        for ok in ('tool t "T" side=read provider=builtin reads store:s\na ~> t',
                   'tool t "T" side=write provider=custom writes artifact:f readwrites store:s\na ~> t',
                   'mcp x "X" tools find(read), save(write) readwrites store:s\na ~> x',
                   'mcp x "X" tools find(read)\nstore s "S"\ns ..> x.find\na ~> x.find',
                   'system crm "CRM"\ntool t "T" side=read provider=builtin system=crm\na ~> t'):
            self.assertEqual(rules(head + ok, keep_provider=True), [], ok)
        for given in ("prompt:p", "skill:k"):
            self.assertEqual(rules(head + f'tool t "T" side=read provider=builtin reads {given}\na ~> t'), ["invalid"])

    def test_direct_store_write(self):
        head = f'amn\n{M}\nstart api\nagent a "A" on m\nstart -> a -> end returned gives=x\n'
        self.assertEqual(rules(head + 'a ..> store s "S"'), ["direct-store-write"])
        self.assertEqual(rules(head + 'agent b "B" on m readwrites store:s\na => b'), ["direct-store-write"])
        self.assertEqual(rules(f'amn\n{M}\nstart api\nmodelcall c "C" on m writes store:s\nstart -> c -> end returned gives=x'),
                         ["direct-store-write"])
        self.assertEqual(rules(head + 'store s "S"\ns ..> a'), [])
        self.assertEqual(rules(head + 'a ..> artifact f "F"'), [])
        self.assertEqual(rules(head + 'human h "Clerk" writes store:s'), [])

    def test_tool_rules(self):
        self.assertEqual(rules(f'amn\n{M}\nstart api\nagent a "A" on m\nstart -> a -> end returned gives=x\n'
                               'tool t "T" provider=builtin\na ~> t'), ["tool-side-effect"])
        r = rules(f'amn\n{M}\nstart api\nagent a "A" on m\nstart -> a -> end returned gives=x\ntool t "T" side=read\n'
                  'tool b "B" side=read provider=builtin\ntool c "C" side=read provider=api\nsystem s "S"\n'
                  'tool d "D" side=read provider=api system=s\nmcp x "X" tools y(read)\n'
                  "a ~> t\na ~> b\na ~> c\na ~> d\na ~> x.y", keep_provider=True)
        self.assertEqual(r, ["tool-provider", "tool-provider"])

    def test_model_rules(self):
        self.assertEqual(rules(f'amn\n{M}\nstart api\nagent a "A"\nstart -> a -> end returned gives=x'), ["model-stated"])
        self.assertEqual(rules(f'amn\n{M}\nstart api\nagent a "A" on m\nstart -> a -> gate g "G" by=model -> end returned gives=x'),
                         ["model-stated"])
        self.assertEqual(rules(f'amn\n{M}\nstart api\nagent a "A" on m\nstart -> a -> gate g "G" by=code on m -> end returned gives=x'),
                         ["deterministic-no-model"])
        self.assertEqual(rules(f'amn\n{M}\nstart api\nagent a "A" on m\nhook h "H" at a event=pre-tool effect=block\n'
                               "start -> a -> end returned gives=x"), [])

    def test_environment_stated(self):
        def where(decl):
            f = lint(parse(f"amn\n{M}\nstart api\n{decl}\nstart -> a -> end returned gives=x"))
            return [x["element"] for x in f if x["rule"] == "environment-stated"]
        self.assertEqual(where('agent a "A" on m'), ["a"])
        self.assertEqual(where('env box "Box" { agent a "A" on m }'), ["a"])
        self.assertEqual(where('env sandbox box { agent a "A" on m }'), [])
        self.assertEqual(where('env sandbox box { env inner "Inner" { agent a "A" on m } }'), [])
        self.assertEqual(where('env third-party { agent a "A" on m }'), [])
        self.assertEqual(where('modelcall a "A" on m'), [])

    def test_no_internet(self):
        def at(inside, rest, egress="none"):
            f = lint(parse(f'amn\n{M}\nstart api\nenv sandbox box egress={egress} {{\nagent a "A" on m\n{inside}\n}}\n'
                           f"start -> a -> end returned gives=x\n{rest}"))
            return [x.get("element", x.get("connector")) for x in f if x["rule"] == "no-internet"]
        host = 'env third-party { mcp x "X" transport=http tools look(read) }\n'
        store = 'env third-party { store s "S" }\n'
        self.assertEqual(at("", host + "a ~> x.look"), [2])
        self.assertEqual(at("", host + "a ~> x.look", "allowlist"), [])
        self.assertEqual(at("", 'env vendor-hosted v { agent b "B" on m }\na => b'), [2])
        self.assertEqual(at('gate g "G"', host + "a -> g -> x.look"), [3])
        self.assertEqual(at('env inner "Inner" { agent b "B" on m }\na => b', host + "b ~> x.look"), [3])
        self.assertEqual(at('tool t "T" side=read provider=api system=s\na ~> t', 'system s "S"'), ["t"])
        self.assertEqual(at('tool t "T" side=read provider=builtin\na ~> t', store + "s ..> t"), [3])
        self.assertEqual(at("", store + "s ..> a"), [])
        self.assertEqual(at("", 'env self-hosted h { tool t "T" side=read provider=custom }\na ~> t'), [])

    def test_loop_limit(self):
        self.assertEqual(rules(f'amn\n{M}\nstart api\nagent a "A" on m loop\nstart -> a -> end returned gives=x'), ["loop-limit"])
        self.assertEqual(rules(f'amn\n{M}\nstart api\nagent a "A" on m loop max=5\nstart -> a -> end returned gives=x'), [])
        self.assertEqual(rules(f'amn\n{M}\nstart api\nagent a "A" on m loop budget=$5\nstart -> a -> end returned gives=x'), [])

    def test_findings_are_sorted_by_rule_order(self):
        f = lint(parse('amn\ntool t "T" provider=builtin\nagent a "A" loop\nagent s "S"\na ~> s\nt ~> a'))
        order = [RULES.index(x["rule"]) for x in f]
        self.assertEqual(order, sorted(order))
        self.assertEqual(f[0]["rule"], "invalid")


if __name__ == "__main__":
    unittest.main()
