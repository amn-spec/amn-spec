"""Linter: one structural rule, ``invalid`` (an error), and twelve named warnings,
exactly as ``docs/model.md`` defines them. Mirrors ``packages/js/src/lint.js``.

``lint(model)`` returns findings::

    {"rule": "unguarded-write", "severity": "warning", "message": "…", "connector": 3}
    {"rule": "invalid", "severity": "error", "message": "…", "element": "id"}

Document-level findings (for example "no start event") carry neither key;
findings about run steps carry ``"step": n``. Findings are sorted by rule (in
the order of ``catalogue.RULES``), then document-level findings, then element
order, then connector order, then run-step order.
"""

from __future__ import annotations

import json
import re
from collections import deque
from typing import Any, Dict, Iterable, List, Optional, Set, Tuple

from . import catalogue as cat

Finding = Dict[str, Any]

__all__ = ["lint", "has_errors", "unguarded_writes", "describe_connector"]

_ELEMENT_ID = re.compile(r"[A-Za-z][A-Za-z0-9_-]*(\.[A-Za-z][A-Za-z0-9_-]*)?\Z")


def has_errors(findings: Iterable[Finding]) -> bool:
    """True when any finding is an error (rule ``invalid``)."""
    return any(f.get("severity") == "error" for f in findings)


def _is_int(v: Any) -> bool:
    return isinstance(v, int) and not isinstance(v, bool)


def _is_whole(v: Any) -> bool:
    """True for 20 and for 20.0, which JavaScript cannot tell apart."""
    return _is_int(v) or (isinstance(v, float) and v.is_integer())


def _is_number(v: Any) -> bool:
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def _j(v: Any) -> str:
    try:
        return json.dumps(v)
    except (TypeError, ValueError):
        return repr(v)


def describe_connector(c: Dict[str, Any]) -> str:
    """Short description of a connector for messages: ``a ~> pay``."""
    if c.get("kind") == "delegate" and c.get("returns") is False:
        return f"{c.get('from')} =>> {c.get('to')}"
    arrow = cat.KIND_TO_ARROW.get(c.get("kind")) if isinstance(c.get("kind"), str) else None
    return f"{c.get('from')} {arrow} {c.get('to')}" if arrow else f"{c.get('from')} {c.get('kind')} {c.get('to')}"


def _valid_conns(model: Any, by_id: Dict[str, Dict[str, Any]]) -> List[Tuple[int, Dict[str, Any]]]:
    connectors = model.get("connectors") if isinstance(model, dict) and isinstance(model.get("connectors"), list) else []
    return [(i, c) for i, c in enumerate(connectors)
            if isinstance(c, dict) and isinstance(c.get("from"), str) and c["from"] in by_id
            and isinstance(c.get("to"), str) and c["to"] in by_id and c.get("kind") in cat.CONNECTOR_KINDS]


def unguarded_writes(model: Any) -> List[Dict[str, Any]]:
    """The invoke connectors that fire ``unguarded-write``: a write or irreversible
    call that crosses an environment edge, with no gate at or upstream of the
    caller along flow connectors, and no blocking or modifying hook on the caller.
    """
    elements = model.get("elements") if isinstance(model, dict) and isinstance(model.get("elements"), list) else []
    by_id: Dict[str, Dict[str, Any]] = {}
    for e in elements:
        if isinstance(e, dict) and isinstance(e.get("id"), str) and e["id"] not in by_id:
            by_id[e["id"]] = e
    conns = _valid_conns(model, by_id)

    def kind(id_: Any) -> Optional[str]:
        e = by_id.get(id_) if isinstance(id_, str) else None
        return e.get("kind") if e is not None else None

    def env_chain(id_: str) -> Set[str]:
        res: Set[str] = set()
        seen = {id_}
        cur = by_id[id_].get("in")
        while isinstance(cur, str) and cur in by_id and cur not in seen:
            seen.add(cur)
            if kind(cur) == "environment":
                res.add(cur)
            cur = by_id[cur].get("in")
        return res

    def side_of(id_: str) -> Optional[str]:
        el = by_id[id_]
        if "side" in el:
            return el["side"] if el["side"] in cat.SIDES else None
        if kind(id_) != "mcp-server":
            return None
        best: Optional[str] = None
        for t in by_id.values():
            if t.get("server") != id_ or t.get("side") not in cat.SIDES or t.get("kind") != "tool":
                continue
            if best is None or cat.SIDE_RANK[t["side"]] > cat.SIDE_RANK[best]:
                best = t["side"]
        return best

    backward: Dict[str, List[str]] = {}
    for _, c in conns:
        if c["kind"] in cat.FLOW_CONNECTORS:
            backward.setdefault(c["to"], []).append(c["from"])
    hooked = {e.get("attachedTo") for e in by_id.values()
              if e.get("kind") == "hook" and e.get("effect") in ("block", "modify")}

    def guarded(id_: str) -> bool:
        if id_ in hooked:
            return True
        seen: Set[str] = set()
        queue = deque([id_])
        while queue:
            n = queue.popleft()
            if n in seen:
                continue
            seen.add(n)
            if kind(n) == "gate":
                return True
            queue.extend(backward.get(n, []))
        return False

    res: List[Dict[str, Any]] = []
    for index, c in conns:
        if c["kind"] != "invoke":
            continue
        side = side_of(c["to"])
        if side not in ("write", "irreversible"):
            continue
        a, b = env_chain(c["from"]), env_chain(c["to"])
        if a != b and not guarded(c["from"]):
            res.append({"connector": index, "from": c["from"], "to": c["to"], "side": side})
    return res


def lint(model: Any) -> List[Finding]:
    """Check a model and return its findings (see the module docstring)."""
    out: List[Tuple[Tuple[int, int, int, int], Finding]] = []
    elements: List[Any] = []

    def report(rule: str, message: str, element: Optional[int] = None,
               connector: Optional[int] = None, step: Optional[int] = None) -> None:
        f: Finding = {"rule": rule, "severity": cat.rule_severity(rule), "message": message}
        group, index = 0, 0
        if element is not None:
            group, index = 1, element
            el = elements[element]
            f["element"] = el["id"] if isinstance(el, dict) and isinstance(el.get("id"), str) else f"#{element}"
        elif connector is not None:
            group, index = 2, connector
            f["connector"] = connector
        elif step is not None:
            group, index = 3, step
            f["step"] = step
        out.append(((cat.RULES.index(rule), group, index, len(out)), f))

    def bad(message: str, **where: int) -> None:
        report("invalid", message, **where)

    if not isinstance(model, dict):
        bad("the document is not a JSON object")
        return [f for _, f in out]

    # -- invalid: document structure ------------------------------------------
    if model.get("amn") != cat.AMN_VERSION:
        bad(f'"amn" must be "{cat.AMN_VERSION}"')
    if not isinstance(model.get("elements"), list):
        bad('"elements" must be an array')
    if not isinstance(model.get("connectors"), list):
        bad('"connectors" must be an array')
    if "mode" in model and model.get("mode") != "run":
        bad('"mode" must be "run" when present')
    elements = model["elements"] if isinstance(model.get("elements"), list) else []
    connectors: List[Any] = model["connectors"] if isinstance(model.get("connectors"), list) else []
    run = model.get("run")
    steps: List[Any] = run["steps"] if isinstance(run, dict) and isinstance(run.get("steps"), list) else []

    # -- invalid: elements ------------------------------------------------------
    by_id: Dict[str, Dict[str, Any]] = {}
    index_of: Dict[str, int] = {}
    kind_of: Dict[str, Optional[str]] = {}

    def check_enum(el: Dict[str, Any], i: int, field: str, allowed: Tuple[str, ...], required: bool = False) -> None:
        if field not in el:
            if required:
                bad(f'{el.get("kind")} needs "{field}" (one of {", ".join(allowed)})', element=i)
            return
        if el[field] not in allowed:
            bad(f'"{field}": {_j(el[field])} is not one of {", ".join(allowed)}', element=i)

    def check_fields(el: Dict[str, Any], i: int) -> None:
        for f in ("label", "description", "badge"):
            if f in el and not isinstance(el[f], str):
                bad(f'"{f}" must be a string', element=i)
        for f in ("x", "y", "w", "h"):
            if f in el and not _is_number(el[f]):
                bad(f'"{f}" must be a number', element=i)
        if "inferred" in el and not isinstance(el["inferred"], bool):
            bad('"inferred" must be true or false', element=i)
        if "deterministic" in el and not isinstance(el["deterministic"], bool):
            bad('"deterministic" must be true or false', element=i)
        if "untrusted" in el:
            if not isinstance(el["untrusted"], bool):
                bad('"untrusted" must be true or false', element=i)
            if el.get("kind") in cat.ELEMENT_KINDS and el["kind"] not in cat.UNTRUSTED_KINDS:
                bad('"untrusted" belongs on a start, tool, MCP server, store or external system', element=i)
        if "model" in el:
            m = el["model"]
            if not isinstance(m, str) and not (isinstance(m, list) and m and all(isinstance(x, str) for x in m)):
                bad('"model" must be a model id or a list of model ids', element=i)
        if "loop" in el:
            if not isinstance(el["loop"], dict):
                bad('"loop" must be an object', element=i)
            else:
                if "max" in el["loop"] and not _is_number(el["loop"]["max"]):
                    bad('"loop.max" must be a number', element=i)
                if "budget" in el["loop"] and not isinstance(el["loop"]["budget"], str):
                    bad('"loop.budget" must be text with its unit, such as "$5"', element=i)
        if "maxTurns" in el or "budget" in el:
            if el.get("kind") in cat.ELEMENT_KINDS and el["kind"] not in cat.CAP_KINDS:
                bad('"maxTurns" and "budget" belong on an agent or an environment', element=i)
            else:
                if "maxTurns" in el and not (_is_whole(el["maxTurns"]) and el["maxTurns"] >= 1):
                    bad('"maxTurns" must be a whole number from 1', element=i)
                if "budget" in el and not isinstance(el["budget"], str):
                    bad('"budget" must be text with its unit, such as "$5" or "200k tokens"', element=i)
        for f in ("gets", "does", "gives"):
            if f not in el:
                continue
            if el.get("kind") in cat.ELEMENT_KINDS and f not in cat.BRIEF_KINDS.get(el["kind"], ()):
                bad(f'"{f}" belongs on {"an agent or an end" if f == "gives" else "an agent"}', element=i)
            elif not isinstance(el[f], str):
                bad(f'"{f}" must be a string', element=i)
        if "sites" in el:
            if el.get("kind") in cat.ELEMENT_KINDS and el["kind"] != "environment":
                bad('"sites" belongs on an environment', element=i)
            elif not isinstance(el["sites"], str):
                bad('"sites" must be text, such as "github.com, npm"', element=i)
            elif el.get("egress") != "allowlist":
                bad('"sites" lists the approved sites, so it needs egress=allowlist', element=i)
        if "side" in el:
            check_enum(el, i, "side", cat.SIDES)
        k = el.get("kind")
        if k == "start":
            check_enum(el, i, "trigger", cat.START_TRIGGERS, True)
        elif k == "end":
            check_enum(el, i, "outcome", cat.END_OUTCOMES, True)
        elif k == "hook":
            if "attachedTo" not in el:
                bad('hook needs "attachedTo" (write: hook id "Label" at <agent>)', element=i)
        elif k == "tool":
            check_enum(el, i, "provider", cat.TOOL_PROVIDERS)
            check_enum(el, i, "type", cat.TOOL_TYPES)
        elif k == "gate":
            check_enum(el, i, "by", cat.GATE_BY)
        elif k == "environment":
            check_enum(el, i, "env", cat.ENV_KINDS)
            check_enum(el, i, "egress", cat.EGRESS)
            check_enum(el, i, "trust", cat.TRUST_LEVELS)
        elif k == "store":
            check_enum(el, i, "scope", cat.STORE_SCOPES)
            check_enum(el, i, "type", cat.STORE_TYPES)

    for i, el in enumerate(elements):
        if not isinstance(el, dict):
            bad("element is not an object", element=i)
            continue
        id_ = el.get("id")
        if not isinstance(id_, str) or not id_:
            bad('element has no "id"', element=i)
        elif not _ELEMENT_ID.match(id_):
            bad(f'id "{id_}" is not a valid identifier', element=i)
        if isinstance(id_, str) and id_:
            if id_ in by_id:
                bad(f'duplicate id "{id_}"', element=i)
            else:
                by_id[id_] = el
                index_of[id_] = i
        k: Optional[str] = None
        if not isinstance(el.get("kind"), str) or not el.get("kind"):
            bad('element has no "kind"', element=i)
        elif el["kind"] in cat.ELEMENT_KINDS:
            k = el["kind"]
        else:
            bad(f'unknown kind "{el["kind"]}"', element=i)
        if isinstance(id_, str) and index_of.get(id_) == i:
            kind_of[id_] = k
        check_fields(el, i)

    def kind(id_: Any) -> Optional[str]:
        return kind_of.get(id_) if isinstance(id_, str) else None

    def kind_in(id_: Any, kinds: Iterable[str]) -> bool:
        k = kind(id_)
        return k is not None and k in kinds

    def label(id_: Any) -> str:
        return f'{kind(id_) or "element"} "{id_}"'

    ids = list(by_id)

    def known(v: Any) -> bool:
        return isinstance(v, str) and v in by_id

    # References from elements.
    for i, el in enumerate(elements):
        if not isinstance(el, dict):
            continue
        for f in ("in", "server", "attachedTo", "system"):
            if f in el and not known(el[f]):
                bad(f'"{f}": "{el[f]}" names no element', element=i)
        if "gateway" in el:
            g = el["gateway"]
            if el.get("kind") != "model":
                bad('"gateway" belongs on a model', element=i)
            elif not known(g):
                bad(f'"gateway": "{g}" names no element', element=i)
            elif kind(g) != "gateway":
                bad(f'"gateway": "{g}" is not a gateway', element=i)
        for m in cat.models_of(el):
            if m not in by_id:
                bad(f'"model": "{m}" names no element', element=i)
            elif kind(m) != "model":
                bad(f'"model": "{m}" is a {kind(m) or "non-model"}, not a model', element=i)
        if "server" in el and known(el["server"]) and kind(el["server"]) != "mcp-server":
            bad(f'"server": "{el["server"]}" is not an MCP server', element=i)
        if el.get("kind") == "hook" and "attachedTo" in el and known(el["attachedTo"]) and kind(el["attachedTo"]) != "agent":
            bad(f'hook "{el.get("id")}" is attached to {label(el["attachedTo"])}; hooks attach to an agent', element=i)
        if "in" not in el or not known(el["in"]):
            continue
        if kind(el["in"]) not in cat.CONTAINER_KINDS:
            bad(f'"in": "{el["in"]}" is a {kind(el["in"]) or "non-container"}, not an environment', element=i)
            continue
        seen = {el.get("id")}
        cur = el["in"]
        while known(cur):
            if cur in seen:
                bad(f'the "in" chain of "{el.get("id")}" loops back to "{cur}"', element=i)
                break
            seen.add(cur)
            cur = by_id[cur].get("in")

    # -- invalid: connectors and steps ------------------------------------------
    # callers that number their calls; only these can also number a plain arrow
    ordered = [c.get("from") for c in connectors
               if isinstance(c, dict) and "order" in c and c.get("kind") in ("delegate", "invoke")]
    for i, c in enumerate(connectors):
        if not isinstance(c, dict):
            bad("connector is not an object", connector=i)
            continue
        for end in ("from", "to"):
            if not isinstance(c.get(end), str):
                bad(f'connector has no "{end}"', connector=i)
            elif c[end] not in by_id:
                bad(f'"{end}": "{c[end]}" names no element', connector=i)
        if c.get("kind") not in cat.CONNECTOR_KINDS:
            bad(f"unknown connector kind {_j(c.get('kind'))}", connector=i)
        if "label" in c and not isinstance(c["label"], str):
            bad('"label" must be a string', connector=i)
        if "count" in c and c["count"] != "*" and not (_is_int(c["count"]) and c["count"] >= 1):
            bad('"count" must be a whole number from 1, or "*"', connector=i)
        for f in ("returns", "async", "inferred"):
            if f in c and not isinstance(c[f], bool):
                bad(f'"{f}" must be true or false', connector=i)
        if "context" in c and c["context"] not in cat.CONTEXT_MODES:
            bad(f'"context": {_j(c["context"])} is not one of {", ".join(cat.CONTEXT_MODES)}', connector=i)
        if ("returns" in c or "count" in c or "async" in c or "context" in c) and c.get("kind") != "delegate":
            bad('"returns", "count", "async" and "context" belong on a delegate connector', connector=i)
        if "order" in c:
            if not (_is_int(c["order"]) and c["order"] >= 1):
                bad('"order" must be a whole number from 1', connector=i)
            if c.get("kind") not in cat.ORDER_KINDS:
                bad('"order" belongs on a delegate, invoke or sequence connector', connector=i)
            elif c["kind"] == "sequence" and c.get("from") not in ordered:
                bad(f'"order" on a sequence needs a numbered call from "{c.get("from")}" too; '
                    "on its own the arrow already shows the order", connector=i)
    for i, s in enumerate(steps):
        if not isinstance(s, dict):
            bad("run step is not an object", step=i)
            continue
        if not isinstance(s.get("from"), str):
            bad('run step has no "from"', step=i)
        elif s["from"] not in by_id:
            bad(f'"from": "{s["from"]}" names no element', step=i)
        if "to" in s and not known(s["to"]):
            bad(f'"to": "{s["to"]}" names no element', step=i)
        if "kind" in s and s["kind"] not in cat.CONNECTOR_KINDS:
            bad(f"unknown step kind {_j(s['kind'])}", step=i)
        if "status" in s and s["status"] not in cat.STEP_STATUSES:
            bad(f'"status" must be one of {", ".join(cat.STEP_STATUSES)}', step=i)
        if "n" in s and not (_is_int(s["n"]) and s["n"] >= 1):
            bad('"n" must be a whole number from 1', step=i)

    conns = _valid_conns(model, by_id)

    # -- invalid: connector endpoints ---------------------------------------------
    def is_gate(id_: str) -> bool:
        return kind(id_) == "gate"

    def is_tool(id_: str) -> bool:
        """Tools and MCP servers reach stores and artifacts for the actor that calls them."""
        return kind(id_) in ("tool", "mcp-server")

    def is_data(id_: str) -> bool:
        return kind(id_) in ("store", "artifact")

    for index, c in conns:
        frm, to, ck = c["from"], c["to"], c["kind"]
        ok, expect = True, ""
        if ck == "delegate":
            ok = kind(frm) in ("agent", "human") and kind(to) == "agent"
            expect = "from an agent or person to an agent"
        elif ck == "invoke":
            ok = (kind_in(frm, cat.ACTOR_KINDS) or kind(frm) == "model-call" or is_gate(frm)) \
                and kind_in(to, cat.CAPABILITY_KINDS)
            expect = "from an actor, model call or gate to a tool, MCP server or model call"
        elif ck == "read":
            ok = (kind_in(frm, cat.CONTEXT_KINDS) and (
                kind_in(to, cat.ACTOR_KINDS) or kind_in(to, cat.REASONING_KINDS) or is_gate(to))) \
                or (is_data(frm) and is_tool(to))
            expect = ("from a prompt, skill, store or artifact to an actor, model call or gate, "
                      "or from a store or artifact to a tool or MCP server")
        elif ck in ("write", "read-write"):
            ok = (kind_in(frm, cat.ACTOR_KINDS) or kind_in(frm, cat.REASONING_KINDS) or is_tool(frm)) and is_data(to)
            expect = "from an actor, model call, tool or MCP server to a store or artifact"
        if not ok:
            bad(f"{ck} connector goes from {label(frm)} to {label(to)}; it must go {expect}", connector=index)

    # -- flow-complete --------------------------------------------------------------
    touched_by_sequence = {x for _, c in conns if c["kind"] == "sequence" for x in (c["from"], c["to"])}

    def is_flow_node(id_: str) -> bool:
        return kind_in(id_, cat.FLOW_KINDS) or id_ in touched_by_sequence

    starts = [i for i in ids if kind(i) == "start"]
    if not starts:
        report("flow-complete", "the diagram has no start event: say how the run begins (start human, start a2a, …)")
    if not any(kind(i) == "end" for i in ids):
        report("flow-complete", "the diagram has no end event: say how the run ends (end returned, end failed, …)")
    forward: Dict[str, List[str]] = {}
    for _, c in conns:
        if c["kind"] in cat.FLOW_CONNECTORS:
            forward.setdefault(c["from"], []).append(c["to"])
    reached = set(starts)
    queue = deque(starts)
    while queue:
        n = queue.popleft()
        for nxt in forward.get(n, []):
            if nxt not in reached:
                reached.add(nxt)
                queue.append(nxt)
    if starts:
        for id_ in ids:
            if not is_flow_node(id_) or id_ in reached:
                continue
            k = kind(id_)
            if k in ("human", "external-system") and not any(
                    (c["from"] == id_ or c["to"] == id_) and c["kind"] in cat.FLOW_CONNECTORS for _, c in conns):
                continue
            report("flow-complete", f"{label(id_)} cannot be reached from a start event", element=index_of[id_])

    # -- return-stated ----------------------------------------------------------------
    for id_ in ids:
        el = by_id[id_]
        if kind(id_) != "end" or el.get("outcome") != "returned" or el.get("label"):
            continue
        if isinstance(el.get("gives"), str) and el["gives"].strip():
            continue
        report("return-stated",
               f'{label(id_)} does not say what comes back: name it (end returned "Refund confirmed") or add gives="…"',
               element=index_of[id_])

    # -- gate-reject-path -------------------------------------------------------------
    for id_ in ids:
        if kind(id_) != "gate":
            continue
        el = by_id[id_]
        if cat.gate_by(el) != "human":
            continue
        outs = [c for _, c in conns if c["kind"] == "sequence" and c["from"] == id_]
        labels = [c["label"].lower() if isinstance(c.get("label"), str) else "" for c in outs]
        unlabeled = sum(1 for c in outs if not isinstance(c.get("label"), str) or c.get("label") == "")
        approved = any("approv" in lb for lb in labels) or unlabeled == 1
        rejected = any("reject" in lb or "declin" in lb or "deny" in lb for lb in labels)
        needs_timeout = el.get("timeout") is not None
        timed_out = any("time" in lb for lb in labels)
        missing = []
        if not approved:
            missing.append("approved")
        if not rejected:
            missing.append("rejected")
        if needs_timeout and not timed_out:
            missing.append("timed out")
        if missing:
            report("gate-reject-path",
                   f'approval gate "{id_}" has no {", ".join(missing)} branch{"es" if len(missing) > 1 else ""}',
                   element=index_of[id_])

    # -- unguarded-write ----------------------------------------------------------------
    for f in unguarded_writes(model):
        report("unguarded-write",
               f'{f["side"]} call into {label(f["to"])} crosses into another environment with no gate before '
               f'"{f["from"]}" and no blocking hook on it', connector=f["connector"])

    # -- direct-store-write -------------------------------------------------------------
    for index, c in conns:
        if c["kind"] not in ("write", "read-write") or not kind_in(c["from"], cat.REASONING_KINDS) \
                or kind(c["to"]) != "store":
            continue
        report("direct-store-write",
               f'{label(c["from"])} writes straight to {label(c["to"])}; call a tool that writes it '
               f'(tool <id> side=write … writes {c["to"]})', connector=index)

    # -- tool-side-effect, tool-provider ------------------------------------------------
    for id_ in ids:
        if kind(id_) != "tool":
            continue
        el = by_id[id_]
        at = index_of[id_]
        if "side" not in el:
            report("tool-side-effect", f'tool "{id_}" does not say what it does: side=read, write or irreversible',
                   element=at)
        if "server" in el:
            continue
        provider = el.get("provider")
        if provider in ("builtin", "custom"):
            continue
        if provider == "api":
            if not known(el.get("system")):
                report("tool-provider",
                       f'tool "{id_}" calls an API but does not name the system it calls (system=<id>)', element=at)
            continue
        if provider == "mcp":
            report("tool-provider",
                   f'tool "{id_}" says provider=mcp but names no server (declare it with mcp <id> tools …)', element=at)
            continue
        report("tool-provider",
               f'tool "{id_}" does not say what provides it: built into the harness (provider=builtin), an MCP '
               f'server, an API (provider=api system=<id>) or your own code (provider=custom)', element=at)

    # -- model-stated, environment-stated, no-internet, deterministic-no-model, loop-limit ------
    def boxes_of(id_: str) -> List[str]:
        """Ids of the boxes around an element, innermost first."""
        res: List[str] = []
        seen = {id_}
        cur = by_id[id_].get("in")
        while known(cur) and cur not in seen:
            seen.add(cur)
            if kind(cur) == "environment":
                res.append(cur)
            cur = by_id[cur].get("in")
        return res

    def someone_elses(box: str) -> bool:
        return by_id[box].get("trust", "internal") != "internal"

    def placed(id_: str) -> bool:
        """Whether a box around an element says what it is: a kind, or someone else's place."""
        return any("env" in by_id[box] or someone_elses(box) for box in boxes_of(id_))

    def sealed_box(from_: str, to: str) -> Optional[str]:
        """The no-internet box that a call from one element to another would have to
        leave to reach an outside service, if any. An outside service sits in
        someone else's or a vendor's box that is not also around the caller, or is
        an external system in no box that says where it is.
        """
        around = boxes_of(from_)
        target = boxes_of(to)
        sealed = next((box for box in around if by_id[box].get("egress") == "none" and box not in target), None)
        if sealed is None:
            return None
        outside = any(box not in around and (someone_elses(box) or by_id[box].get("env") == "vendor-hosted")
                      for box in target) or (kind(to) == "external-system" and not placed(to))
        return sealed if outside else None

    def calls_out(from_: str, to: str, box: str) -> str:
        return (f'{label(from_)} calls {label(to)}, an outside service, but its box "{box}" says no internet '
                f"(egress=none): call it from outside the box, or write egress=allowlist")

    tools = {"tool", "mcp-server"}
    for index, c in conns:
        # the end that does the reaching: a tool fetches what it reads, an agent is given it
        from_, to = c["from"], c["to"]
        if c["kind"] == "read":
            if kind(to) not in tools:
                continue
            from_, to = to, from_
        elif c["kind"] == "sequence" and kind(to) not in tools:
            continue
        box = sealed_box(from_, to)
        if box is not None:
            report("no-internet", calls_out(from_, to, box), connector=index)

    for id_ in ids:
        el = by_id[id_]
        at = index_of[id_]
        det = cat.is_deterministic(el)
        needs_model = kind_in(id_, cat.REASONING_KINDS) or (kind(id_) == "gate" and cat.gate_by(el) == "model")
        if needs_model and not det and not cat.models_of(el) and "badge" not in el:
            report("model-stated", f"{label(id_)} uses a model but does not say which one (write: on <model>)",
                   element=at)
        if kind(id_) == "agent" and not placed(id_):
            report("environment-stated",
                   f"{label(id_)} does not say where it runs: put it in a box that does (env sandbox, "
                   f"developer-machine, vendor-hosted, self-hosted, client-device or third-party)", element=at)
        if kind(id_) in tools and known(el.get("system")):
            box = sealed_box(id_, el["system"])
            if box is not None:
                report("no-internet", calls_out(id_, el["system"], box), element=at)
        if det and cat.models_of(el):
            report("deterministic-no-model",
                   f"{label(id_)} is plain code (a hook, a code gate or deterministic=true) but names a model",
                   element=at)
        loop = el.get("loop")
        if isinstance(loop, dict) and not {"until", "max", "budget"} & loop.keys():
            report("loop-limit", f'the loop on "{id_}" has no stop condition (until), maximum (max) or budget', element=at)

    out.sort(key=lambda x: x[0])
    return [f for _, f in out]
