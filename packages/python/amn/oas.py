"""Import an Open Agent Spec (Agent Spec) configuration as an AMN model.

Open Agent Spec (https://github.com/oracle/agent-spec) describes agents and
flows as JSON or YAML components, each with a ``component_type``. Shared
components are written once under ``$referenced_components`` and pointed to
with ``{"$component_ref": id}``. This importer reads that serialised form
(as produced by ``pyagentspec``'s ``AgentSpecSerializer``) and maps it onto
AMN conservatively:

=========================  ==========================================
Agent Spec                 AMN
=========================  ==========================================
Agent                      agent (orchestrator when it manages workers)
  llm_config               model + runs-on
  system_prompt            system-prompt (named only; text not copied)
  tools                    tool + invoke; MCP tools under an mcp-server
  human_in_the_loop        human + message
ManagerWorkers             orchestrator delegating to subagents
Swarm                      agents with handoffs between them
A2AAgent / RemoteAgent /   agent marked remote (badge), no model
OciAgent
Flow                       flow view: nodes and control-flow edges
  StartNode / EndNode      start (api) / end (returned)
  LlmNode                  model-call + runs-on
  AgentNode                the node's agent
  ToolNode / ApiNode       tool (sequence touches it)
  BranchingNode            decision, branch names as labels
  InputMessageNode         wait (intermediate, human)
  OutputMessageNode        wait (intermediate, human) labelled as output
  MapNode / Parallel*      parallel
  FlowNode                 group holding the sub-flow
  anything else            external-system, inferred, original type kept
=========================  ==========================================

Prompt text, prompt templates, headers, URLs' query strings, API keys and
any other secret-looking fields are never copied into the model.
Standard library only.
"""

from __future__ import annotations

import json
import re
from typing import Any, Dict, List, Optional

__all__ = ["from_open_agent_spec", "OasImportError"]

VENDOR_LLMS = {
    "OpenAiConfig": "openai",
    "OciGenAiConfig": "oci",
    "GeminiConfig": "google",
    "OpenAiCompatibleConfig": None,
}
LOCAL_LLMS = {"VllmConfig": "vllm", "OllamaConfig": "ollama"}
AGENT_TYPES = {"Agent", "SpecializedAgent"}
REMOTE_AGENT_TYPES = {"A2AAgent", "RemoteAgent", "OciAgent"}
TOOL_TYPES = {"ServerTool", "ClientTool", "RemoteTool", "BuiltinTool", "MCPTool"}
PARALLEL_NODES = {"MapNode", "ParallelMapNode", "ParallelFlowNode"}


class OasImportError(ValueError):
    """The input is not an Open Agent Spec component this importer understands."""


def _transport(ctype: Any) -> Optional[str]:
    """Agent Spec transport component type -> AMN mcp-server transport."""
    if not isinstance(ctype, str) or not ctype:
        return None
    t = ctype.lower()
    if "stdio" in t:
        return "stdio"
    if "streamable" in t:
        return "streamable-http"
    if "sse" in t:
        return "sse"
    if "http" in t:
        return "http"
    return ctype


def _host(url: Any) -> Optional[str]:
    """The host of an http(s) URL, or None (templated or missing URLs give None)."""
    if not isinstance(url, str) or "{{" in url:
        return None
    from urllib.parse import urlparse
    host = urlparse(url).hostname
    return host or None


def _slug(text: str) -> str:
    s = re.sub(r"[^A-Za-z0-9_-]+", "-", (text or "").lower()).strip("-_")
    if not s or not s[0].isalpha():
        s = "c-" + s if s else "c"
    return s[:48].rstrip("-_") or "c"


class _Importer:
    def __init__(self, doc: Dict[str, Any]):
        self.refs: Dict[str, Any] = {}
        self._collect_refs(doc)
        self.elements: List[Dict[str, Any]] = []
        self.connectors: List[Dict[str, Any]] = []
        self.by_component: Dict[str, str] = {}  # Agent Spec id -> AMN id
        self.systems: Dict[str, str] = {}  # URL host -> external-system id
        self.ids: set = set()

    # ----- plumbing -----
    def _collect_refs(self, node: Any) -> None:
        if isinstance(node, dict):
            if "component_type" in node and isinstance(node.get("id"), str):
                self.refs.setdefault(node["id"], node)
            for key, val in node.items():
                if key == "$referenced_components" and isinstance(val, dict):
                    for cid, comp in val.items():
                        self.refs[cid] = comp
                self._collect_refs(val)
        elif isinstance(node, list):
            for item in node:
                self._collect_refs(item)

    def resolve(self, comp: Any) -> Any:
        seen = 0
        while isinstance(comp, dict) and "$component_ref" in comp and seen < 50:
            ref = comp["$component_ref"]
            if ref not in self.refs:
                raise OasImportError(f"unresolved $component_ref {ref!r}")
            comp = self.refs[ref]
            seen += 1
        return comp

    def new_id(self, base: str) -> str:
        cand = _slug(base)
        n = 2
        out = cand
        while out in self.ids:
            out = f"{cand}-{n}"
            n += 1
        self.ids.add(out)
        return out

    def add(self, kind: str, name: str, comp: Optional[Dict[str, Any]] = None, **fields: Any) -> str:
        if comp is not None and comp.get("id") in self.by_component:
            return self.by_component[comp["id"]]
        eid = self.new_id(fields.pop("id_hint", None) or name)
        el: Dict[str, Any] = {"id": eid, "kind": kind, "label": name}
        desc = comp.get("description") if comp else None
        if isinstance(desc, str) and desc.strip():
            el["description"] = desc.strip()
        for k, v in fields.items():
            if v is not None:
                el[k] = v
        self.elements.append(el)
        if comp is not None and comp.get("id"):
            self.by_component[comp["id"]] = eid
        return eid

    def connect(self, frm: str, to: str, kind: str, label: Optional[str] = None) -> None:
        for c in self.connectors:
            if c["from"] == frm and c["to"] == to and c["kind"] == kind and c.get("label") == label:
                return
        con: Dict[str, Any] = {"from": frm, "to": to, "kind": kind}
        if label:
            con["label"] = label
        self.connectors.append(con)

    # ----- components -----
    def model(self, cfg: Any) -> Optional[str]:
        cfg = self.resolve(cfg)
        if not isinstance(cfg, dict):
            return None
        ctype = cfg.get("component_type", "")
        name = cfg.get("model_id") or cfg.get("name") or "Model"
        fields: Dict[str, Any] = {"modelId": cfg.get("model_id")}
        if ctype in LOCAL_LLMS:
            fields["hosting"] = "local"
            fields["provider"] = LOCAL_LLMS[ctype]
        elif ctype in VENDOR_LLMS:
            fields["hosting"] = "vendor-api"
            fields["provider"] = VENDOR_LLMS[ctype]
        fields["oasType"] = ctype or None
        return self.add("model", name, cfg, **fields)

    def tool(self, comp: Any) -> Optional[str]:
        comp = self.resolve(comp)
        if not isinstance(comp, dict):
            return None
        ctype = comp.get("component_type", "")
        name = comp.get("name") or "tool"
        if comp.get("id") in self.by_component:
            return self.by_component[comp["id"]]
        if ctype == "MCPTool":
            transport = self.resolve(comp.get("client_transport")) or {}
            server_name = transport.get("name") or "MCP server"
            server = self.add("mcp-server", server_name, transport if transport.get("id") else None,
                              transport=_transport(transport.get("component_type")))
            tid = f"{server}.{_slug(name)}"
            if tid in self.ids:
                return tid
            self.ids.add(tid)
            el = {"id": tid, "kind": "tool", "label": name, "server": server}
            if comp.get("description"):
                el["description"] = comp["description"]
            self.elements.append(el)
            if comp.get("id"):
                self.by_component[comp["id"]] = tid
            return tid
        side = None
        if ctype == "RemoteTool" or ctype == "ApiNode":
            method = str(comp.get("http_method") or "GET").upper()
            side = "read" if method in ("GET", "HEAD", "OPTIONS") else "write"
        fields: Dict[str, Any] = {"side": side, "oasType": ctype or None}
        if ctype in ("RemoteTool", "ApiNode"):
            # an HTTP call: the service it calls is an external system
            fields["provider"] = "api"
            host = _host(comp.get("url"))
            if host:
                sid = self.systems.get(host)
                if sid is None:
                    sid = self.add("external-system", host)
                    self.systems[host] = sid
                fields["system"] = sid
        elif ctype == "BuiltinTool":
            fields["provider"] = "builtin"
        else:
            # ServerTool runs in the agent's own process; ClientTool in the caller's code
            fields["provider"] = "custom"
        if ctype == "ClientTool":
            fields["executes"] = "client"
        if comp.get("requires_confirmation"):
            fields["requiresConfirmation"] = True
        return self.add("tool", name, comp, **fields)

    def agent(self, comp: Any, kind: str = "agent") -> Optional[str]:
        comp = self.resolve(comp)
        if not isinstance(comp, dict):
            return None
        if comp.get("id") in self.by_component:
            return self.by_component[comp["id"]]
        ctype = comp.get("component_type", "")
        name = comp.get("name") or "Agent"
        if ctype in REMOTE_AGENT_TYPES:
            return self.add("agent", name, comp, badge="remote", remote=True, oasType=ctype)
        if ctype == "ManagerWorkers":
            return self.manager_workers(comp)
        if ctype == "Swarm":
            return self.swarm(comp)
        if ctype == "Flow":
            return self.flow(comp, group=True)
        if ctype not in AGENT_TYPES:
            return self.add("external-system", name, comp, inferred=True, oasType=ctype or None)
        aid = self.add(kind, name, comp)
        llm = comp.get("llm_config")
        if llm:
            mid = self.model(llm)
            if mid:
                self.connect(aid, mid, "runs-on")
        if comp.get("system_prompt"):
            pid = self.add("system-prompt", f"{name} prompt", None, id_hint=f"{aid}-prompt",
                           description="Named only: the prompt text is not copied")
            self.connect(pid, aid, "read")
        for t in comp.get("tools") or []:
            tid = self.tool(t)
            if tid:
                self.connect(aid, tid, "invoke")
        for box in comp.get("toolboxes") or []:
            box = self.resolve(box)
            if isinstance(box, dict):
                transport = self.resolve(box.get("client_transport")) or {}
                sid = self.add("mcp-server", box.get("name") or transport.get("name") or "Toolbox", box,
                               transport=transport.get("component_type"))
                self.connect(aid, sid, "invoke")
        if comp.get("human_in_the_loop"):
            hid = self.user()
            self.connect(aid, hid, "message", "asks")
        return aid

    def user(self) -> str:
        for el in self.elements:
            if el["kind"] == "human" and el["id"].startswith("user"):
                return el["id"]
        return self.add("human", "User", None, id_hint="user", role="end user")

    def manager_workers(self, comp: Dict[str, Any]) -> str:
        mgr = self.agent(comp.get("group_manager"), kind="orchestrator")
        if mgr is None:
            mgr = self.add("orchestrator", comp.get("name") or "Manager", None)
        for el in self.elements:
            if el["id"] == mgr and el["kind"] == "agent":
                el["kind"] = "orchestrator"
        if comp.get("id"):
            self.by_component.setdefault(comp["id"], mgr)
        for w in comp.get("workers") or []:
            wid = self.agent(w, kind="subagent")
            if wid:
                self.connect(mgr, wid, "delegate")
        return mgr

    def swarm(self, comp: Dict[str, Any]) -> str:
        first = self.agent(comp.get("first_agent"))
        for pair in comp.get("relationships") or []:
            if isinstance(pair, (list, tuple)) and len(pair) == 2:
                a, b = self.agent(pair[0]), self.agent(pair[1])
                if a and b:
                    self.connect(a, b, "handoff")
        if comp.get("id") and first:
            self.by_component.setdefault(comp["id"], first)
        return first or self.add("agent", comp.get("name") or "Swarm", comp)

    def flow(self, comp: Dict[str, Any], group: bool = False) -> str:
        container = None
        if group:
            container = self.add("group", comp.get("name") or "Sub-flow", comp)
        node_ids: Dict[str, str] = {}
        for raw in comp.get("nodes") or []:
            node = self.resolve(raw)
            if not isinstance(node, dict):
                continue
            nid = self.node(node)
            if nid and container:
                for el in self.elements:
                    if el["id"] == nid and "in" not in el:
                        el["in"] = container
            if nid:
                node_ids[node.get("id")] = nid
        for raw in comp.get("control_flow_connections") or []:
            edge = self.resolve(raw)
            if not isinstance(edge, dict):
                continue
            a = node_ids.get((self.resolve(edge.get("from_node")) or {}).get("id"))
            b = node_ids.get((self.resolve(edge.get("to_node")) or {}).get("id"))
            if a and b:
                branch = edge.get("from_branch")
                self.connect(a, b, "sequence", branch if branch and branch != "next" else None)
        if container:
            return container
        if node_ids:
            return next(iter(node_ids.values()))
        return self.add("group", comp.get("name") or "Flow", comp)

    def node(self, node: Dict[str, Any]) -> Optional[str]:
        ctype = node.get("component_type", "")
        name = node.get("name") or ctype
        if ctype == "StartNode":
            return self.add("start", name, node, trigger="api")
        if ctype == "EndNode":
            return self.add("end", name, node, outcome="returned")
        if ctype == "LlmNode":
            nid = self.add("model-call", name, node)
            if node.get("llm_config"):
                mid = self.model(node["llm_config"])
                if mid:
                    self.connect(nid, mid, "runs-on")
            return nid
        if ctype == "AgentNode":
            aid = self.agent(node.get("agent"))
            if aid and node.get("id"):
                self.by_component[node["id"]] = aid
            return aid
        if ctype == "ToolNode":
            tid = self.tool(node.get("tool"))
            if tid and node.get("id"):
                self.by_component[node["id"]] = tid
            return tid
        if ctype == "ApiNode":
            return self.tool(node)
        if ctype == "BranchingNode":
            return self.add("decision", name, node)
        if ctype in ("InputMessageNode", "OutputMessageNode"):
            label = name if ctype == "InputMessageNode" else f"{name} (to user)"
            return self.add("intermediate", label, node, trigger="human", oasType=ctype)
        if ctype in PARALLEL_NODES:
            return self.add("parallel", name, node, oasType=ctype)
        if ctype == "FlowNode":
            sub = self.resolve(node.get("subflow"))
            if isinstance(sub, dict):
                gid = self.flow(sub, group=True)
                if node.get("id"):
                    self.by_component[node["id"]] = gid
                return gid
        if ctype == "CatchExceptionNode":
            return self.add("decision", name, node, oasType=ctype)
        return self.add("external-system", name, node, inferred=True, oasType=ctype or None,
                        description=f"Agent Spec {ctype or 'component'}, not mapped to a core AMN kind")


def from_open_agent_spec(doc: Any) -> Dict[str, Any]:
    """Convert a serialised Open Agent Spec component (dict or JSON text) into an AMN model."""
    if isinstance(doc, (str, bytes)):
        doc = json.loads(doc)
    if not isinstance(doc, dict) or "component_type" not in doc:
        raise OasImportError("expected an Open Agent Spec component: a JSON object with component_type")
    imp = _Importer(doc)
    root = imp.resolve(doc)
    ctype = root.get("component_type")
    if ctype == "Flow":
        imp.flow(root)
        view = "flow"
    else:
        entry = imp.agent(root)
        start = imp.add("start", "User asks", None, id_hint="start", trigger="human")
        if entry:
            imp.connect(start, entry, "sequence")
            end = imp.add("end", "Answer", None, id_hint="end", outcome="returned")
            imp.connect(entry, end, "sequence")
        view = "flow"
    meta: Dict[str, Any] = {"title": root.get("name") or "Imported agent", "generatedBy": "amn import oas"}
    if root.get("agentspec_version"):
        meta["source"] = f"Open Agent Spec {root['agentspec_version']}"
    if isinstance(root.get("description"), str) and root["description"].strip():
        meta["description"] = root["description"].strip()
    # Elements must precede nothing in particular, but keep events first for readability.
    return {"amn": "0.1", "meta": meta, "views": [{"type": view}],
            "elements": imp.elements, "connectors": imp.connectors}
