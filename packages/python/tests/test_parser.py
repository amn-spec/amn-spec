"""Unit tests for the tricky corners of the text syntax (docs/model.md section 5)."""

import unittest

from . import _support  # noqa: F401  (puts the package on sys.path)

from amn import AmnSyntaxError, parse


def els(model):
    return {e["id"]: e for e in model["elements"]}


def conns(model):
    return [(c["from"], c["kind"], c["to"]) for c in model["connectors"]]


class Header(unittest.TestCase):
    def test_header_sets_view_and_title(self):
        m = parse('amn deployment "My system"\n')
        self.assertEqual(m["views"], [{"type": "deployment"}])
        self.assertEqual(m["meta"], {"title": "My system"})
        self.assertEqual(m["elements"], [])
        self.assertEqual(m["connectors"], [])

    def test_header_without_title_has_no_meta(self):
        self.assertNotIn("meta", parse("amn flow"))

    def test_comments_and_blank_lines_before_header(self):
        m = parse("# a comment\n\n  amn context # trailing\n")
        self.assertEqual(m["views"], [{"type": "context"}])

    def test_bad_view(self):
        with self.assertRaises(AmnSyntaxError) as cm:
            parse("amn sketch")
        self.assertEqual((cm.exception.line, cm.exception.column), (1, 5))

    def test_missing_header(self):
        with self.assertRaises(AmnSyntaxError) as cm:
            parse('\nagent a "A"')
        self.assertEqual(cm.exception.line, 2)


class Tokens(unittest.TestCase):
    def test_semicolons_end_statements(self):
        m = parse('amn structure\n  agent a "A"; agent b "B"; a => b')
        self.assertEqual(list(els(m)), ["a", "b"])
        self.assertEqual(conns(m), [("a", "delegate", "b")])

    def test_comments_are_ignored_outside_strings(self):
        m = parse('amn structure\n  agent a "A # not a comment" # a comment\n')
        self.assertEqual(els(m)["a"]["label"], "A # not a comment")

    def test_string_escapes(self):
        m = parse('amn structure\n  agent a "say \\"hi\\" \\\\ bye"')
        self.assertEqual(els(m)["a"]["label"], 'say "hi" \\ bye')

    def test_attribute_values(self):
        m = parse('amn structure\n  agent a max-turns=5 ratio=0.8 on-call=true quiet=false name=bob '
                  'tags=a,b,c text="5" neg=-2')
        a = els(m)["a"]
        self.assertEqual(a["maxTurns"], 5)
        self.assertEqual(a["ratio"], 0.8)
        self.assertIs(a["onCall"], True)
        self.assertIs(a["quiet"], False)
        self.assertEqual(a["name"], "bob")
        self.assertEqual(a["tags"], "a,b,c")
        self.assertEqual(a["text"], "5")
        self.assertEqual(a["neg"], -2)

    def test_arrows_without_spaces(self):
        m = parse('amn flow\n  agent a-1 "A"; agent b "B"\n  a-1->b\n  a-1-->b\n  a-1=>b\n  a-1=>>b\n  a-1~>b\n  b<=a-1')
        self.assertEqual([c[1] for c in conns(m)], ["sequence", "message", "delegate", "handoff", "invoke", "return"])

    def test_unknown_arrow(self):
        with self.assertRaises(AmnSyntaxError) as cm:
            parse('amn flow\n  agent a "A"\n  a <-> a')
        self.assertIn("<->", cm.exception.message)
        self.assertEqual(cm.exception.line, 3)

    def test_unterminated_string(self):
        with self.assertRaises(AmnSyntaxError) as cm:
            parse('amn flow\n  agent a "A')
        self.assertEqual((cm.exception.line, cm.exception.column), (2, 11))

    def test_unclosed_block(self):
        with self.assertRaises(AmnSyntaxError) as cm:
            parse('amn flow\n  group g {\n    agent a "A"\n')
        self.assertIn("line 2", cm.exception.message)

    def test_unmatched_close(self):
        with self.assertRaises(AmnSyntaxError):
            parse("amn flow\n  }")

    def test_braces_on_their_own_lines(self):
        m = parse('amn structure\n  group g "G"\n  {\n    agent a "A"\n  }\n')
        self.assertEqual(els(m)["a"]["in"], "g")


class Declarations(unittest.TestCase):
    def test_continuation_lines(self):
        m = parse(
            'amn structure\n'
            '  models { model m "M" }\n'
            '  agent a "A"\n'
            '    on m\n'
            '\n'
            '    reads prompt:p\n'
            '    loop max=3\n'
            '  agent b "B"\n')
        self.assertEqual(conns(m), [("a", "runs-on", "m"), ("p", "read", "a")])
        self.assertEqual(els(m)["a"]["loop"], {"max": 3})
        self.assertNotIn("loop", els(m)["b"])

    def test_continuation_after_non_declaration_is_an_error(self):
        with self.assertRaises(AmnSyntaxError):
            parse('amn flow\n  agent a "A"; agent b "B"\n  a -> b\n  reads prompt:p')

    def test_multi_declaration_shares_trailing_clauses(self):
        m = parse('amn structure\n  models { model fast "F" }\n'
                  '  subagent sec "Security", cor "Correctness", sty on fast reads prompt:p side=x\n')
        e = els(m)
        self.assertEqual([x["id"] for x in m["elements"]], ["fast", "sec", "cor", "sty", "p"])
        self.assertEqual(e["sec"]["label"], "Security")
        self.assertNotIn("label", e["sty"])
        # element-major: as if each element were declared on its own line
        self.assertEqual(conns(m), [
            ("sec", "runs-on", "fast"), ("p", "read", "sec"),
            ("cor", "runs-on", "fast"), ("p", "read", "cor"),
            ("sty", "runs-on", "fast"), ("p", "read", "sty"),
        ])
        # attributes after a ref list belong to the referenced element
        self.assertEqual(e["p"]["side"], "x")
        self.assertNotIn("side", e["sec"])

    def test_on_with_several_models_numbers_them(self):
        m = parse('amn structure\n  models { model a "A"; model b "B"; router r "R" strategy=fallback on a, b }\n'
                  '  agent x "X" on r\n')
        self.assertEqual(m["connectors"], [
            {"from": "r", "to": "a", "kind": "runs-on", "order": 1},
            {"from": "r", "to": "b", "kind": "runs-on", "order": 2},
            {"from": "x", "to": "r", "kind": "runs-on"},
        ])
        self.assertEqual(els(m)["r"]["kind"], "model-router")

    def test_ref_auto_creation_with_attributes_and_in(self):
        m = parse('amn structure\n  env sandbox box "Box" {\n'
                  '    agent a "A" readwrites memory:history scope=user writes artifact:out\n  }\n')
        e = els(m)
        self.assertEqual(e["history"], {"id": "history", "kind": "memory", "label": "history",
                                        "in": "box", "scope": "user"})
        self.assertEqual(e["out"]["kind"], "artifact")
        self.assertEqual(conns(m), [("a", "read-write", "history"), ("a", "write", "out")])

    def test_ref_to_existing_element_is_not_recreated(self):
        m = parse('amn structure\n  prompt sys "System prompt" version=2\n  agent a "A" reads prompt:sys\n')
        self.assertEqual(len(m["elements"]), 2)
        self.assertEqual(els(m)["sys"]["label"], "System prompt")

    def test_ref_declared_later_keeps_position_and_takes_declaration(self):
        m = parse('amn structure\n  agent a "A" reads prompt:sys scope=x\n  group g {\n    prompt sys "Sys"\n  }\n')
        self.assertEqual([x["id"] for x in m["elements"]], ["a", "sys", "g"])
        self.assertEqual(els(m)["sys"], {"id": "sys", "kind": "system-prompt", "label": "Sys", "in": "g", "scope": "x"})

    def test_ref_kind_names_are_accepted(self):
        m = parse('amn structure\n  agent a reads knowledge-source:kb')
        self.assertEqual(els(m)["kb"]["kind"], "knowledge-source")

    def test_bad_ref_kind(self):
        with self.assertRaises(AmnSyntaxError):
            parse('amn structure\n  agent a reads wizard:kb')

    def test_mcp_tools(self):
        m = parse('amn structure\n  boundary third-party {\n    mcp gh "GitHub" tools get_diff(read), post(write), misc\n  }')
        e = els(m)
        self.assertEqual(e["gh.get_diff"], {"id": "gh.get_diff", "kind": "tool", "label": "get_diff",
                                            "in": "third-party", "side": "read", "server": "gh"})
        self.assertEqual(e["gh.post"]["side"], "write")
        self.assertNotIn("side", e["gh.misc"])

    def test_tools_only_on_mcp(self):
        with self.assertRaises(AmnSyntaxError):
            parse('amn structure\n  agent a tools x(read)')

    def test_bad_tool_side(self):
        with self.assertRaises(AmnSyntaxError):
            parse('amn structure\n  mcp s tools x(delete)')

    def test_loop_forms(self):
        m = parse('amn structure\n  agent a loop\n  agent b loop until=done max=50\n')
        self.assertEqual(els(m)["a"]["loop"], {})
        self.assertEqual(els(m)["b"]["loop"], {"until": "done", "max": 50})

    def test_duplicate_id_is_an_error(self):
        with self.assertRaises(AmnSyntaxError) as cm:
            parse('amn structure\n  agent a\n  tool a')
        self.assertIn("line 2", cm.exception.message)

    def test_model_outside_models_block(self):
        with self.assertRaises(AmnSyntaxError):
            parse('amn structure\n  model m "M"')

    def test_models_block_in_environment(self):
        m = parse('amn deployment\n  env self-hosted dc {\n    models { model local "Local" hosting=local }\n  }')
        self.assertEqual(els(m)["local"]["in"], "dc")

    def test_profiles(self):
        m = parse('amn structure\n  profile mcp "0.1"\n  profile a2a\n'
                  '  mcp:resource handbook "Handbook" extends=knowledge\n')
        self.assertEqual(m["profiles"], [{"prefix": "mcp", "version": "0.1"}, {"prefix": "a2a"}])
        self.assertEqual(els(m)["handbook"]["kind"], "mcp:resource")
        self.assertEqual(els(m)["handbook"]["extends"], "knowledge")

    def test_unknown_statement(self):
        with self.assertRaises(AmnSyntaxError) as cm:
            parse('amn structure\n  wizard w "W"')
        self.assertIn("wizard", cm.exception.message)


class Containers(unittest.TestCase):
    def test_nesting_sets_innermost_in(self):
        m = parse('amn deployment\n  env vendor-hosted cloud "Cloud" region=eu {\n'
                  '    env sandbox box isolation=microVM {\n      agent a "A"\n    }\n    agent b\n  }\n  agent c\n')
        e = els(m)
        self.assertEqual(e["cloud"], {"id": "cloud", "kind": "environment", "label": "Cloud",
                                      "env": "vendor-hosted", "region": "eu"})
        self.assertEqual(e["box"]["in"], "cloud")
        self.assertEqual(e["a"]["in"], "box")
        self.assertEqual(e["b"]["in"], "cloud")
        self.assertNotIn("in", e["c"])

    def test_client_alias(self):
        self.assertEqual(els(parse("amn deployment\n  env client phone {}"))["phone"]["env"], "client-device")

    def test_bad_env_kind(self):
        with self.assertRaises(AmnSyntaxError):
            parse("amn deployment\n  env laptop box {}")

    def test_boundary_level_and_id_dedupe(self):
        m = parse('amn structure\n  boundary third-party { tool a side=read }\n'
                  '  boundary third-party "Partner B" { tool b side=read }\n'
                  '  boundary untrusted level=internal {}\n  boundary dmz {}\n')
        e = els(m)
        self.assertEqual(e["third-party"]["level"], "third-party")
        self.assertEqual(e["third-party-2"], {"id": "third-party-2", "kind": "trust-boundary",
                                              "label": "Partner B", "level": "third-party"})
        self.assertEqual(e["b"]["in"], "third-party-2")
        self.assertEqual(e["untrusted"]["level"], "internal")
        self.assertNotIn("level", e["dmz"])

    def test_window_and_group(self):
        m = parse('amn context\n  window ctx "Context" budget=200000 {\n    group g { prompt p }\n  }')
        e = els(m)
        self.assertEqual(e["ctx"]["kind"], "context-window")
        self.assertEqual(e["ctx"]["budget"], 200000)
        self.assertEqual(e["g"]["in"], "ctx")
        self.assertEqual(e["p"]["in"], "g")


class Events(unittest.TestCase):
    def test_start_ids_and_channel(self):
        m = parse('amn flow\n  start human "Asks" via chat\n  start webhook\n  start spawn named "Named"\n  start api\n')
        e = m["elements"]
        self.assertEqual([x["id"] for x in e], ["start", "start-2", "named", "start-3"])
        self.assertEqual(e[0], {"id": "start", "kind": "start", "label": "Asks", "trigger": "human", "channel": "chat"})
        self.assertEqual(e[1]["trigger"], "event")
        self.assertEqual(e[2]["trigger"], "parent")

    def test_unknown_trigger(self):
        with self.assertRaises(AmnSyntaxError):
            parse("amn flow\n  start sometimes")

    def test_end_ids_are_numbered(self):
        m = parse('amn flow\n  start api\n  agent a\n  a -> end returned\n  a -> end result "Again"\n'
                  '  a -> end failed\n  a -> end returned')
        ends = [x for x in m["elements"] if x["kind"] == "end"]
        self.assertEqual([x["id"] for x in ends], ["end-returned", "end-returned-2", "end-failed", "end-returned-3"])
        self.assertEqual(ends[1], {"id": "end-returned-2", "kind": "end", "label": "Again", "outcome": "returned"})

    def test_end_inside_container_gets_in(self):
        m = parse('amn flow\n  start api\n  group g {\n    start -> end silent\n  }')
        self.assertEqual(els(m)["end-silent"]["in"], "g")

    def test_wait_and_error(self):
        m = parse('amn flow\n  agent a\n  wait timer "Tomorrow"\n  wait human ok\n  error at a\n  error boom "Boom" at a\n')
        e = els(m)
        self.assertEqual(e["wait"], {"id": "wait", "kind": "intermediate", "label": "Tomorrow", "trigger": "timer"})
        self.assertEqual(e["ok"]["trigger"], "human")
        self.assertEqual(e["error"], {"id": "error", "kind": "error", "attachedTo": "a"})
        self.assertEqual(e["boom"]["attachedTo"], "a")


class FlowStatements(unittest.TestCase):
    BASE = 'amn flow\n  start api\n  agent a "A"; agent b "B"; agent c "C"\n'

    def test_chain_and_fan_out(self):
        m = parse(self.BASE + "  start -> a, b -> c")
        self.assertEqual(conns(m), [("start", "sequence", "a"), ("start", "sequence", "b"),
                                    ("a", "sequence", "c"), ("b", "sequence", "c")])

    def test_label_applies_to_last_arrow_only(self):
        m = parse(self.BASE + "  start -> a -> b, c : go, now >= 0.9 and < 5 GBP # comment")
        self.assertNotIn("label", m["connectors"][0])
        self.assertEqual([c.get("label") for c in m["connectors"][1:]], ["go, now >= 0.9 and < 5 GBP"] * 2)

    def test_quoted_label(self):
        m = parse(self.BASE + '  a -> b : "x # y; z"')
        self.assertEqual(m["connectors"][0]["label"], "x # y; z")

    def test_label_without_space_before_colon(self):
        m = parse(self.BASE + "  a -> b: yes")
        self.assertEqual(m["connectors"][0]["label"], "yes")

    def test_fanout(self):
        m = parse(self.BASE + "  a =>[3, parallel] b, c\n  a =>[*, async] c\n  a =>[2] b\n  a =>[async] b")
        self.assertEqual(m["connectors"][0], {"from": "a", "to": "b", "kind": "delegate",
                                              "cardinality": 3, "mode": "parallel"})
        self.assertEqual(m["connectors"][2]["cardinality"], "*")
        self.assertEqual(m["connectors"][2]["mode"], "async")
        self.assertEqual(m["connectors"][3], {"from": "a", "to": "b", "kind": "delegate", "cardinality": 2})
        self.assertEqual(m["connectors"][4], {"from": "a", "to": "b", "kind": "delegate", "mode": "async"})

    def test_bad_fanout(self):
        with self.assertRaises(AmnSyntaxError):
            parse(self.BASE + "  a =>[0] b")
        with self.assertRaises(AmnSyntaxError):
            parse(self.BASE + "  a =>[3, eventually] b")

    def test_dotted_read_vs_write(self):
        m = parse('amn structure\n  agent a "A"\n  memory mem "M"\n  skill sk\n  a ..> mem\n  mem ..> a\n'
                  '  sk ..> a\n  later ..> a\n  mcp:resource r extends=knowledge\n  r ..> a\n  a ..> late2\n'
                  '  memory later\n')
        self.assertEqual([c["kind"] for c in m["connectors"]], ["write", "read", "read", "read", "read", "write"])

    def test_inline_declarations(self):
        m = parse(self.BASE + '  a -> approval ok "Sign-off" approver=lead -> end artifact "Done" -> c')
        e = els(m)
        self.assertEqual(e["ok"], {"id": "ok", "kind": "approval", "label": "Sign-off", "approver": "lead"})
        self.assertEqual(conns(m), [("a", "sequence", "ok"), ("ok", "sequence", "end-artifact"),
                                    ("end-artifact", "sequence", "c")])

    def test_server_tool_target(self):
        m = parse('amn flow\n  agent a\n  mcp orders tools refund(irreversible)\n  a ~> orders.refund')
        self.assertEqual(conns(m), [("a", "invoke", "orders.refund")])

    def test_undeclared_reference_parses_and_lints_w1(self):
        from amn import lint
        m = parse("amn flow\n  start api\n  start -> ghost")
        self.assertEqual(conns(m), [("start", "sequence", "ghost")])
        self.assertIn(("W1", 0), [(f["rule"], f.get("connector")) for f in lint(m)])

    def test_ref_with_kind_in_flow_is_an_error(self):
        with self.assertRaises(AmnSyntaxError):
            parse(self.BASE + "  a -> prompt:p")

    def test_label_outside_flow_is_an_error(self):
        with self.assertRaises(AmnSyntaxError):
            parse('amn flow\n  agent a "A" : nope')


class Steps(unittest.TestCase):
    def test_steps(self):
        m = parse('amn run\n  agent a; tool t side=read; memory mem\n'
                  '  step a ~> t "Called" durationMs=640 status=ok\n'
                  '  step a "Thought"\n'
                  '  step mem ..> a\n'
                  '  step a ..> mem tokens=10\n')
        self.assertEqual(m["run"]["steps"], [
            {"n": 1, "from": "a", "to": "t", "kind": "invoke", "summary": "Called", "durationMs": 640, "status": "ok"},
            {"n": 2, "from": "a", "summary": "Thought"},
            {"n": 3, "from": "mem", "to": "a", "kind": "read"},
            {"n": 4, "from": "a", "to": "mem", "kind": "write", "tokens": 10},
        ])

    def test_no_steps_no_run(self):
        self.assertNotIn("run", parse("amn run"))


if __name__ == "__main__":
    unittest.main()
