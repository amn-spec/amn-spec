"""Linter: well-formedness rules W1 to W12 (docs/model.md section 6).

``lint(model)`` returns findings::

    {"rule": "W8", "severity": "warning", "message": "…", "element": "id"}
    {"rule": "W1", "severity": "error",   "message": "…", "connector": 3}

Document-level findings (for example "no start event") carry neither key;
findings about run steps carry ``"step": n``. Findings are sorted by rule
number, then element order, then connector order.
"""

from __future__ import annotations

from collections import deque
from typing import Any, Dict, Iterable, List, Optional, Set, Tuple

from . import catalogue as cat

Finding = Dict[str, Any]

__all__ = ["lint", "has_errors"]


def has_errors(findings: Iterable[Finding]) -> bool:
    """True when any finding has severity ``error``."""
    return any(f.get("severity") == "error" for f in findings)


def _str(v: Any) -> Optional[str]:
    return v if isinstance(v, str) else None


class _Linter:
    def __init__(self, model: Any):
        self.model = model if isinstance(model, dict) else {}
        self.raw_model = model
        els = self.model.get("elements")
        cons = self.model.get("connectors")
        self.elements: List[Any] = els if isinstance(els, list) else []
        self.connectors: List[Any] = cons if isinstance(cons, list) else []
        run = self.model.get("run")
        steps = run.get("steps") if isinstance(run, dict) else None
        self.steps: List[Any] = steps if isinstance(steps, list) else []
        self.findings: List[Tuple[Tuple[int, int, int, int], Finding]] = []

        self.by_id: Dict[str, Dict[str, Any]] = {}
        self.index: Dict[str, int] = {}
        for i, el in enumerate(self.elements):
            if isinstance(el, dict) and isinstance(el.get("id"), str) and el["id"] not in self.by_id:
                self.by_id[el["id"]] = el
                self.index[el["id"]] = i
        # Sanitised views for W2–W12: elements with a string id, and connectors
        # whose from/to/kind are strings or None (W1 reports anything else).
        self.els: List[Dict[str, Any]] = [
            e for e in self.elements if isinstance(e, dict) and isinstance(e.get("id"), str)
        ]
        self.conns: List[Tuple[int, Dict[str, Any]]] = [
            (i, {**c, "from": _str(c.get("from")), "to": _str(c.get("to")), "kind": _str(c.get("kind"))})
            for i, c in enumerate(self.connectors) if isinstance(c, dict)
        ]
        profiles = self.model.get("profiles")
        self.prefixes: Set[str] = {
            p["prefix"] for p in (profiles if isinstance(profiles, list) else [])
            if isinstance(p, dict) and isinstance(p.get("prefix"), str)
        }

    # -- helpers ------------------------------------------------------------
    def add(self, rule: str, message: str, *, element: Optional[str] = None,
            element_index: Optional[int] = None, connector: Optional[int] = None,
            step: Optional[int] = None) -> None:
        f: Finding = {"rule": rule, "severity": cat.rule_severity(rule), "message": message}
        # sort key: document-level, then elements, then connectors, then steps
        if element is not None or element_index is not None:
            if element is not None:
                f["element"] = element
            idx = element_index if element_index is not None else self.index.get(element, 10 ** 9)
            key = (int(rule[1:]), 1, idx, 0)
        elif connector is not None:
            f["connector"] = connector
            key = (int(rule[1:]), 2, connector, 0)
        elif step is not None:
            f["step"] = step
            key = (int(rule[1:]), 3, step, 0)
        else:
            key = (int(rule[1:]), 0, 0, 0)
        key = key[:3] + (len(self.findings),)
        self.findings.append((key, f))

    def kind(self, id_or_el: Any) -> Optional[str]:
        """Core kind of an element (profile kinds resolve through ``extends``)."""
        el = self.by_id.get(id_or_el) if isinstance(id_or_el, str) else id_or_el
        if not isinstance(el, dict):
            return None
        k = el.get("kind")
        if isinstance(k, str) and k in cat.ELEMENT_KINDS:
            return k
        if isinstance(k, str) and ":" in k:
            ext = el.get("extends")
            if isinstance(ext, str):
                return cat.resolve_kind_name(ext)
        return None

    def side_of(self, id_: Any) -> Optional[str]:
        el = self.by_id.get(id_) if isinstance(id_, str) else None
        if el is None:
            return None
        side = _str(el.get("side"))
        if side in cat.SIDE_RANK:
            return side
        if self.kind(el) == "mcp-server":
            best = None
            for other in self.els:
                if other.get("server") == el.get("id") and _str(other.get("side")) in cat.SIDE_RANK:
                    if best is None or cat.SIDE_RANK[other["side"]] > cat.SIDE_RANK[best]:
                        best = other["side"]
            return best
        return None

    def container_chain(self, id_: str) -> List[str]:
        chain: List[str] = []
        seen = {id_}
        cur = self.by_id.get(id_)
        while isinstance(cur, dict) and isinstance(cur.get("in"), str):
            parent = cur["in"]
            if parent in seen or parent not in self.by_id:
                break
            seen.add(parent)
            chain.append(parent)
            cur = self.by_id[parent]
        return chain

    # -- rules --------------------------------------------------------------
    def run(self) -> List[Finding]:
        self.w1()
        self.w2()
        self.w3()
        self.w4()
        self.w5()
        self.w6()
        self.w7()
        self.w8()
        self.w9()
        self.w10()
        self.w11()
        self.w12()
        self.w13()
        self.w14()
        self.findings.sort(key=lambda kf: kf[0])
        return [f for _, f in self.findings]

    def w1(self) -> None:
        """Structural checks. At most one W1 finding per element, connector or step:
        several problems with the same target are joined into one message."""
        grouped: Dict[Any, Tuple[Dict[str, Any], List[str]]] = {}

        def add(rule: str, message: str, **kw: Any) -> None:
            if not kw:
                self.add(rule, message)
                return
            key = (kw.get("element_index"), kw.get("connector"), kw.get("step"))
            grouped.setdefault(key, (kw, []))[1].append(message)

        self._w1(add)
        for kw, messages in grouped.values():  # dicts keep insertion order
            self.add("W1", "; ".join(messages), **kw)

    def _w1(self, add: Any) -> None:
        m = self.raw_model
        if not isinstance(m, dict):
            add("W1", "the document is not a JSON object")
            return
        if m.get("amn") != cat.AMN_VERSION:
            add("W1", f"'amn' must be \"{cat.AMN_VERSION}\"")
        if not isinstance(m.get("elements"), list):
            add("W1", "'elements' must be a list")
        if not isinstance(m.get("connectors"), list):
            add("W1", "'connectors' must be a list")
        views = m.get("views")
        if views is not None:
            if not isinstance(views, list):
                add("W1", "'views' must be a list")
            else:
                for v in views:
                    t = v.get("type") if isinstance(v, dict) else None
                    if t not in cat.VIEWS:
                        add("W1", f"unknown view type {t!r}; expected one of: {', '.join(cat.VIEWS)}")
        profiles = m.get("profiles")
        if profiles is not None and (not isinstance(profiles, list) or not all(
                isinstance(p, dict) and isinstance(p.get("prefix"), str) for p in profiles)):
            add("W1", "'profiles' must be a list of { prefix, version }")

        seen: Set[str] = set()
        for i, el in enumerate(self.elements):
            if not isinstance(el, dict):
                add("W1", f"element {i} is not an object", element_index=i)
                continue
            id_ = el.get("id")
            if not isinstance(id_, str) or not id_:
                add("W1", f"element {i} has no 'id'", element_index=i)
                id_ = None
            elif id_ in seen:
                add("W1", f"duplicate id '{id_}'", element=id_, element_index=i)
            else:
                seen.add(id_)
            label = id_ if id_ else f"element {i}"
            kw: Dict[str, Any] = {"element_index": i}
            if id_:
                kw["element"] = id_
            kind = el.get("kind")
            if not isinstance(kind, str) or not kind:
                add("W1", f"'{label}' has no 'kind'", **kw)
            elif kind not in cat.ELEMENT_KINDS:
                if ":" in kind:
                    prefix = kind.split(":", 1)[0]
                    ext = el.get("extends")
                    if prefix not in self.prefixes:
                        add("W1", f"'{label}' has profile kind '{kind}' but profile '{prefix}' is not listed in 'profiles'", **kw)
                    elif not isinstance(ext, str) or cat.resolve_kind_name(ext) is None:
                        add("W1", f"'{label}' has profile kind '{kind}' without an 'extends' naming a core kind", **kw)
                else:
                    add("W1", f"'{label}' has unknown kind '{kind}'", **kw)
            for field in ("in", "parent", "server", "attachedTo"):
                if field in el and (not isinstance(el[field], str) or el[field] not in self.by_id):
                    add("W1", f"'{label}' has '{field}' = {el[field]!r}, which is not an element", **kw)
            for msg in self._enum_problems(el):
                add("W1", f"'{label}' {msg}", **kw)

        for i, c in enumerate(self.connectors):
            if not isinstance(c, dict):
                add("W1", f"connector {i} is not an object", connector=i)
                continue
            for end in ("from", "to"):
                v = c.get(end)
                if not isinstance(v, str) or v not in self.by_id:
                    add("W1", f"connector {i} '{end}' = {v!r} is not an element", connector=i)
            k = c.get("kind")
            if k not in cat.CONNECTOR_KINDS:
                add("W1", f"connector {i} has unknown kind {k!r}", connector=i)
            card = c.get("cardinality")
            if card is not None and card != "*" and not (
                    isinstance(card, int) and not isinstance(card, bool) and card >= 1):
                add("W1", f"connector {i} has invalid cardinality {card!r}", connector=i)
            if c.get("mode") is not None and c.get("mode") not in cat.CONNECTOR_MODES:
                add("W1", f"connector {i} has invalid mode {c.get('mode')!r}", connector=i)
            order = c.get("order")
            if order is not None and not (isinstance(order, int) and not isinstance(order, bool) and order >= 1):
                add("W1", f"connector {i} has invalid order {order!r}", connector=i)

        for i, s in enumerate(self.steps):
            n = s.get("n", i + 1) if isinstance(s, dict) else i + 1
            if not isinstance(s, dict):
                add("W1", f"run step {n} is not an object", step=n)
                continue
            if not isinstance(s.get("from"), str) or s["from"] not in self.by_id:
                add("W1", f"run step {n} 'from' = {s.get('from')!r} is not an element", step=n)
            if "to" in s and (not isinstance(s["to"], str) or s["to"] not in self.by_id):
                add("W1", f"run step {n} 'to' = {s.get('to')!r} is not an element", step=n)
            if "kind" in s and s["kind"] not in cat.CONNECTOR_KINDS:
                add("W1", f"run step {n} has unknown kind {s['kind']!r}", step=n)
            if "status" in s and s["status"] not in cat.STEP_STATUSES:
                add("W1", f"run step {n} has unknown status {s['status']!r}", step=n)

    def _enum_problems(self, el: Dict[str, Any]) -> List[str]:
        out: List[str] = []
        kind = el.get("kind")

        def check(field: str, allowed: Tuple[str, ...], required: bool = False) -> None:
            if field not in el:
                if required:
                    out.append(f"has no '{field}' (one of: {', '.join(allowed)})")
            elif el[field] not in allowed:
                out.append(f"has {field} = {el[field]!r}; expected one of: {', '.join(allowed)}")

        if kind == "start":
            check("trigger", cat.START_TRIGGERS, required=True)
        elif kind == "end":
            check("outcome", cat.END_OUTCOMES, required=True)
        elif kind == "intermediate":
            check("trigger", cat.WAIT_TRIGGERS)
        elif kind == "error":
            if "attachedTo" not in el:
                out.append("has no 'attachedTo'")
        elif kind == "environment":
            check("env", cat.ENV_KINDS, required=True)
            check("egress", cat.EGRESS)
        elif kind == "trust-boundary":
            check("level", cat.TRUST_LEVELS)
        elif kind == "memory":
            check("scope", cat.MEMORY_SCOPES)
        elif kind == "parallel":
            check("join", cat.PARALLEL_JOINS)
        elif kind == "hook":
            if "attachedTo" not in el:
                out.append("has no 'attachedTo'")
        elif kind == "tool":
            check("provider", cat.TOOL_PROVIDERS)
        if "deterministic" in el and not isinstance(el["deterministic"], bool):
            out.append("has a non-boolean 'deterministic'")
        if "side" in el:
            check("side", cat.SIDES)
        if "inferred" in el and not isinstance(el["inferred"], bool):
            out.append("has a non-boolean 'inferred'")
        if "loop" in el and not isinstance(el["loop"], dict):
            out.append("has a 'loop' that is not an object")
        return out

    def w2(self) -> None:
        actor = cat.ACTOR_KINDS
        reasoning = cat.REASONING_KINDS
        rules = {
            "delegate": (actor, actor, "an actor", "an actor"),
            "handoff": (actor, actor, "an actor", "an actor"),
            "return": (actor, actor, "an actor", "an actor"),
            "invoke": (actor | {"evaluator", "guardrail"}, cat.CAPABILITY_KINDS,
                       "an actor, evaluator or guardrail", "a capability"),
            "runs-on": (reasoning | {"guardrail", "model-router"}, cat.MODEL_KINDS,
                        "a reasoning element, guardrail or model router", "a model or model router"),
            "read": (cat.CONTEXT_KINDS | {"skill"}, actor | reasoning,
                     "a context element or skill", "an actor or reasoning element"),
            "write": (actor | reasoning, cat.CONTEXT_KINDS, "an actor or reasoning element", "a context element"),
            "read-write": (actor | reasoning, cat.CONTEXT_KINDS, "an actor or reasoning element", "a context element"),
            "produces": (actor | reasoning, frozenset({"artifact"}), "an actor or reasoning element", "an artifact"),
        }
        for i, c in self.conns:
            k = c.get("kind")
            if k not in rules:
                continue
            f, t = c.get("from"), c.get("to")
            if f not in self.by_id or t not in self.by_id:
                continue  # W1 already reports it
            src_ok, dst_ok, src_desc, dst_desc = rules[k]
            fk, tk = self.kind(f), self.kind(t)
            if fk is None or tk is None:
                continue  # unknown kind: W1 already reports it
            if fk not in src_ok:
                self.add("W2", f"{k} from '{f}' ({fk}) must start at {src_desc}", connector=i)
            elif tk not in dst_ok:
                self.add("W2", f"{k} into '{t}' ({tk}) must end at {dst_desc}", connector=i)

    def w3(self) -> None:
        for el in self.els:
            if not isinstance(el, dict) or self.kind(el) != "subagent" or not isinstance(el.get("id"), str):
                continue
            id_ = el["id"]
            parents = {c.get("from") for _, c in self.conns if c.get("kind") == "delegate" and c.get("to") == id_}
            if el.get("parent") is not None:
                parents.add(el["parent"] if isinstance(el["parent"], str) else repr(el["parent"]))
            if len(parents) == 0:
                self.add("W3", f"subagent '{id_}' has no parent: nothing delegates to it and it has no 'parent'", element=id_)
            elif len(parents) > 1:
                names = ", ".join(sorted(str(p) for p in parents))
                self.add("W3", f"subagent '{id_}' has {len(parents)} parents ({names}); it must have exactly one", element=id_)

    def _flow_ids(self) -> List[str]:
        touched = set()
        for _, c in self.conns:
            if c.get("kind") == "sequence":
                touched.add(c.get("from"))
                touched.add(c.get("to"))
        out = []
        for el in self.els:
            if isinstance(el, dict) and isinstance(el.get("id"), str) and self.index.get(el["id"]) is not None \
                    and self.by_id[el["id"]] is el:
                if self.kind(el) in cat.FLOW_KINDS or el["id"] in touched:
                    out.append(el["id"])
        return out

    def _succ(self, kinds: Iterable[str]) -> Dict[str, List[str]]:
        ks = set(kinds)
        succ: Dict[str, List[str]] = {}
        for _, c in self.conns:
            if c.get("kind") in ks and isinstance(c.get("from"), str) and isinstance(c.get("to"), str):
                succ.setdefault(c["from"], []).append(c["to"])
        return succ

    def w4(self) -> None:
        views = self.model.get("views")
        if not isinstance(views, list) or not any(isinstance(v, dict) and v.get("type") == "flow" for v in views):
            return
        starts = [e["id"] for e in self.els if isinstance(e, dict) and self.kind(e) == "start"
                  and isinstance(e.get("id"), str)]
        ends = [e for e in self.els if isinstance(e, dict) and self.kind(e) == "end"]
        if not starts:
            self.add("W4", "a flow view needs at least one start event")
        if not ends:
            self.add("W4", "a flow view needs at least one end event")
        succ = self._succ(cat.FLOW_CONNECTORS)
        # error events hang off the element they are attached to
        for e in self.els:
            if isinstance(e, dict) and self.kind(e) == "error" and isinstance(e.get("attachedTo"), str) \
                    and isinstance(e.get("id"), str):
                succ.setdefault(e["attachedTo"], []).append(e["id"])
        reached = set(starts)
        queue = deque(starts)
        while queue:
            n = queue.popleft()
            for m in succ.get(n, []):
                if m not in reached:
                    reached.add(m)
                    queue.append(m)
        for id_ in self._flow_ids():
            el = self.by_id[id_]
            k = self.kind(el)
            if id_ in reached or k == "error":
                continue
            if k == "human":
                touching = [c for _, c in self.conns if c.get("from") == id_ or c.get("to") == id_]
                if all(c.get("kind") == "message" for c in touching):
                    continue
            if k == "external-system" and any(
                    isinstance(t, dict) and self.kind(t) == "tool" and t.get("system") == id_ for t in self.els) \
                    and not any((c.get("from") == id_ or c.get("to") == id_) and c.get("kind") in cat.FLOW_CONNECTORS
                                for _, c in self.conns):
                continue
            self.add("W4", f"'{id_}' is not reachable from a start event", element=id_)

    def w5(self) -> None:
        seq = self._succ(["sequence"])
        incoming: Dict[str, int] = {}
        for _, c in self.conns:
            if c.get("kind") == "sequence":
                incoming[c.get("to")] = incoming.get(c.get("to"), 0) + 1
        parallels = {e["id"] for e in self.els if isinstance(e, dict) and self.kind(e) == "parallel"
                     and isinstance(e.get("id"), str)}
        for el in self.els:
            if not isinstance(el, dict) or el.get("id") not in parallels or self.by_id.get(el["id"]) is not el:
                continue
            split = el["id"]
            outs = seq.get(split, [])
            if len(outs) < 2:
                continue
            # 1. a join (another parallel with >= 2 incoming sequences) is reachable
            seen = {split}
            queue = deque(outs)
            joined = False
            while queue:
                n = queue.popleft()
                if n in seen:
                    continue
                seen.add(n)
                if n in parallels and n != split and incoming.get(n, 0) >= 2:
                    joined = True
                    break
                queue.extend(seq.get(n, []))
            if joined:
                continue
            # 2. every branch ends in its own end event: each branch reaches an end
            #    (without passing another parallel) that no other branch reaches.
            def ends_from(first: str, split: str = split) -> Set[str]:
                q = deque([first])
                visited: Set[str] = set()
                found: Set[str] = set()
                while q:
                    n = q.popleft()
                    if n in visited:
                        continue
                    visited.add(n)
                    if n in parallels and n != split:
                        continue
                    if self.kind(n) == "end":
                        found.add(n)
                    q.extend(seq.get(n, []))
                return found

            branch_ends = [ends_from(b) for b in outs]
            if all(
                own - set().union(*(e for k, e in enumerate(branch_ends) if k != b))
                for b, own in enumerate(branch_ends)
            ):
                continue
            self.add("W5", f"parallel split '{split}' has no matching join and not every branch ends in its own end event",
                     element=split)

    def w6(self) -> None:
        for el in self.els:
            if not isinstance(el, dict) or self.kind(el) != "approval" or not isinstance(el.get("id"), str):
                continue
            id_ = el["id"]
            outs = [c for _, c in self.conns if c.get("kind") == "sequence" and c.get("from") == id_]
            approved = rejected = timed = False
            unlabeled = [c for c in outs if not (isinstance(c.get("label"), str) and c["label"].strip())]
            for c in outs:
                lab = c.get("label")
                if not isinstance(lab, str):
                    continue
                low = lab.lower()
                if "approv" in low:
                    approved = True
                if "reject" in low or "declin" in low or "deny" in low:
                    rejected = True
                if "time" in low:
                    timed = True
            if len(unlabeled) == 1:
                approved = True
            missing = []
            if not approved:
                missing.append("approved")
            if not rejected:
                missing.append("rejected")
            if "timeout" in el and el.get("timeout") is not None and not timed:
                missing.append("timed out")
            if missing:
                self.add("W6", f"approval '{id_}' has no {' or '.join(missing)} branch", element=id_)

    def w7(self) -> None:
        for el in self.els:
            if not isinstance(el, dict) or not isinstance(el.get("id"), str) or self.by_id.get(el["id"]) is not el:
                continue
            id_ = el["id"]
            parent = el.get("in")
            if not isinstance(parent, str) or parent not in self.by_id:
                continue
            if self.kind(parent) not in cat.CONTAINER_KINDS:
                self.add("W7", f"'{id_}' is in '{parent}', which is not a container", element=id_)
                continue
            seen = {id_}
            cur = parent
            while isinstance(cur, str) and cur in self.by_id:
                if cur in seen:
                    self.add("W7", f"the containers holding '{id_}' form a cycle", element=id_)
                    break
                seen.add(cur)
                cur = self.by_id[cur].get("in")

    def w8(self) -> None:
        back: Dict[str, List[str]] = {}
        for _, c in self.conns:
            if c.get("kind") in cat.FLOW_CONNECTORS and isinstance(c.get("from"), str) and isinstance(c.get("to"), str):
                back.setdefault(c["to"], []).append(c["from"])
        for i, c in self.conns:
            if c.get("kind") != "invoke":
                continue
            f, t = c.get("from"), c.get("to")
            if f not in self.by_id or t not in self.by_id:
                continue
            if self.side_of(t) not in ("write", "irreversible"):
                continue
            fc = [x for x in self.container_chain(f) if self.kind(x) in ("environment", "trust-boundary")]
            tc = [x for x in self.container_chain(t) if self.kind(x) in ("environment", "trust-boundary")]
            if not (set(fc) ^ set(tc)):
                continue
            guarded = False
            seen = {f}
            queue = deque(back.get(f, []))
            while queue:
                n = queue.popleft()
                if n in seen:
                    continue
                seen.add(n)
                if self.kind(n) in ("guardrail", "approval"):
                    guarded = True
                    break
                queue.extend(back.get(n, []))
            if not guarded:
                self.add("W8", f"'{f}' invokes '{t}' ({self.side_of(t)}) across a boundary "
                               f"with no guardrail or approval before it", connector=i)

    def w9(self) -> None:
        for el in self.els:
            if isinstance(el, dict) and self.kind(el) == "tool" and "side" not in el:
                self.add("W9", f"tool '{el.get('id')}' does not state its side (read, write or irreversible)",
                         element=el.get("id"))

    def w10(self) -> None:
        has_runs_on = {c.get("from") for _, c in self.conns if c.get("kind") == "runs-on"}
        for el in self.els:
            if isinstance(el, dict) and self.kind(el) in cat.REASONING_KINDS:
                id_ = el.get("id")
                if id_ not in has_runs_on and "badge" not in el and "model" not in el:
                    self.add("W10", f"'{id_}' reasons but has no runs-on connector or model badge", element=id_)

    def w11(self) -> None:
        for el in self.els:
            if isinstance(el, dict) and isinstance(el.get("loop"), dict):
                loop = el["loop"]
                if "until" not in loop and "max" not in loop:
                    self.add("W11", f"the loop on '{el.get('id')}' has no stop condition (until) or maximum (max)",
                             element=el.get("id"))

    def w12(self) -> None:
        for i, c in self.conns:
            if c.get("kind") != "invoke":
                continue
            f, t = c.get("from"), c.get("to")
            src = self.by_id.get(f) if isinstance(f, str) else None
            if src is None or src.get("inferred") is not True:
                continue
            if self.side_of(t) == "irreversible":
                self.add("W12", f"inferred element '{f}' invokes irreversible '{t}'", connector=i)


    def w13(self) -> None:
        runs = {c.get("from") for _, c in self.conns if c.get("kind") == "runs-on"}
        for el in self.els:
            if not isinstance(el, dict):
                continue
            if (self.kind(el) == "hook" or el.get("deterministic") is True) and el.get("id") in runs:
                self.add("W13", f"'{el.get('id')}' is deterministic (a hook or deterministic=true) but runs on a model",
                         element=el.get("id"))

    def w14(self) -> None:
        for el in self.els:
            if not isinstance(el, dict) or self.kind(el) != "tool" or "server" in el:
                continue
            id_, provider = el.get("id"), el.get("provider")
            if provider in ("builtin", "custom"):
                continue
            if provider == "api":
                if not (isinstance(el.get("system"), str) and el["system"] in self.by_id):
                    self.add("W14", f"tool '{id_}' calls an API but does not name the system it calls (system=<id>)",
                             element=id_)
            elif provider == "mcp":
                self.add("W14", f"tool '{id_}' says provider=mcp but names no server", element=id_)
            else:
                self.add("W14", f"tool '{id_}' does not say what provides it (provider=builtin, mcp, api or custom)",
                         element=id_)


def lint(model: Any) -> List[Finding]:
    """Check a model against W1 to W12; return the sorted findings."""
    return _Linter(model).run()
