"""Tests for the Open Agent Spec importer. Sample inputs in tests/data/oas/ were
serialised with the official pyagentspec library (Agent Spec 25.4)."""
import json
import unittest
from pathlib import Path

from amn import lint, has_errors, parse, print_text
from amn.oas import from_open_agent_spec, OasImportError

DATA = Path(__file__).resolve().parent / "data" / "oas"


def load(name):
    return from_open_agent_spec((DATA / name).read_text())


def kinds(model):
    return {e["id"]: e["kind"] for e in model["elements"]}


class OasImportTest(unittest.TestCase):
    def test_every_sample_lints_without_errors_and_round_trips(self):
        for f in sorted(DATA.glob("*.json")):
            with self.subTest(sample=f.name):
                model = load(f.name)
                self.assertFalse(has_errors(lint(model)), lint(model))
                self.assertEqual(parse(print_text(model))["elements"], model["elements"])

    def test_agent_maps_model_tools_and_prompt(self):
        m = load("agent.json")
        k = kinds(m)
        self.assertEqual(k["support-agent"], "agent")
        self.assertEqual(k["gpt-4-1"], "model")
        self.assertEqual(k["crm"], "mcp-server")
        self.assertEqual(k["crm.lookup_customer"], "tool")
        refund = next(e for e in m["elements"] if e["id"] == "issue_refund")
        self.assertEqual(refund["side"], "write")  # RemoteTool POST
        conns = {(c["from"], c["to"], c["kind"]) for c in m["connectors"]}
        agent = next(e for e in m["elements"] if e["id"] == "support-agent")
        self.assertEqual(agent["model"], "gpt-4-1")
        self.assertEqual(k["support-agent-prompt"], "prompt")
        self.assertIn(("support-agent-prompt", "support-agent", "read"), conns)

    def test_prompt_text_and_urls_are_never_copied(self):
        for f in sorted(DATA.glob("*.json")):
            text = json.dumps(load(f.name))
            self.assertNotIn("You help customers", text)
            self.assertNotIn("Classify {{question}}", text)
            self.assertNotIn("https://", text)

    def test_flow_nodes_and_branches(self):
        m = load("flow.json")
        k = kinds(m)
        self.assertEqual(k["start"], "start")
        self.assertEqual(k["classify"], "model-call")
        self.assertEqual(k["route"], "decision")
        self.assertEqual(k["end"], "end")
        labels = {(c["from"], c["to"]): c.get("label") for c in m["connectors"] if c["kind"] == "sequence"}
        self.assertEqual(labels[("route", "support-agent")], "refund")
        self.assertEqual(labels[("route", "search_orders")], "other")
        self.assertEqual(m["amn"], "0.2")
        self.assertNotIn("views", m)

    def test_manager_workers(self):
        m = load("mw.json")
        k = kinds(m)
        self.assertEqual(k["support-agent"], "agent")
        self.assertEqual(k["billing-worker"], "agent")
        self.assertIn({"from": "support-agent", "to": "billing-worker", "kind": "delegate"}, m["connectors"])
        self.assertEqual(k["user"], "human")

    def test_swarm_and_unknown_components(self):
        doc = {
            "component_type": "Swarm", "id": "s", "name": "Desk",
            "first_agent": {"$component_ref": "a"},
            "relationships": [[{"$component_ref": "a"}, {"$component_ref": "b"}]],
            "$referenced_components": {
                "a": {"component_type": "Agent", "id": "a", "name": "Triage"},
                "b": {"component_type": "A2AAgent", "id": "b", "name": "Partner"},
            },
        }
        m = from_open_agent_spec(doc)
        self.assertIn({"from": "triage", "to": "partner", "kind": "delegate", "returns": False}, m["connectors"])
        partner = next(e for e in m["elements"] if e["id"] == "partner")
        self.assertEqual(partner["badge"], "remote")
        odd = from_open_agent_spec({"component_type": "Flow", "name": "F", "nodes": [
            {"component_type": "StartNode", "id": "1", "name": "s"},
            {"component_type": "FancyNode", "id": "2", "name": "x"}],
            "control_flow_connections": [{"component_type": "ControlFlowEdge", "from_node": {"$component_ref": "1"},
                                          "to_node": {"$component_ref": "2"}}],
            "$referenced_components": {}})
        x = next(e for e in odd["elements"] if e["id"] == "x")
        self.assertTrue(x["inferred"])
        self.assertEqual(x["oasType"], "FancyNode")

    def test_rejects_non_components(self):
        with self.assertRaises(OasImportError):
            from_open_agent_spec({"hello": 1})
        with self.assertRaises(OasImportError):
            from_open_agent_spec({"component_type": "Agent", "name": "a", "tools": [{"$component_ref": "missing"}]})


if __name__ == "__main__":
    unittest.main()


class OasProvidersTest(unittest.TestCase):
    def test_every_tool_says_what_provides_it(self):
        import json, os
        from amn.oas import from_open_agent_spec
        from amn.lint import lint
        here = os.path.join(os.path.dirname(__file__), "data", "oas")
        for name in sorted(os.listdir(here)):
            model = from_open_agent_spec(json.load(open(os.path.join(here, name))))
            self.assertEqual([f for f in lint(model) if f["rule"] in ("tool-provider", "flow-complete")], [], name)
            for el in model["elements"]:
                if el["kind"] == "tool" and el.get("provider") == "api":
                    self.assertIn(el.get("system"), {e["id"] for e in model["elements"]})
