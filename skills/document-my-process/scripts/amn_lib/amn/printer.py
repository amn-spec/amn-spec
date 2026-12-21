"""Printer: AMN JSON model -> canonical AMN text.

For any model produced by :func:`amn.parse`, ``parse(print_text(m)) == m``.

The printer walks the element list and the connector list together so that
re-parsing reproduces both orders exactly:

* elements are declared in model order, nested inside their containers,
  with models inside ``models { }`` blocks;
* ``runs-on``, ``read``, ``write``, ``read-write`` and ``produces``
  connectors become clauses on the declaration of the element that owns
  them, when that keeps the connector order;
* every other connector becomes a one-connector flow statement;
* ``end`` events are written inline in the flow statement that first
  reaches them, as the text syntax requires.

Anything a JSON model can hold that the text syntax cannot express (several
views, extra ``meta`` keys, extra connector fields, nested values) is listed
in a ``#`` comment so that nothing disappears silently.
"""

from __future__ import annotations

import math
import re
from typing import Any, Dict, List, Optional, Set, Tuple

from . import catalogue as cat
from .lexer import kebab_to_camel, typed_value
from .parser import _is_element_id, _is_ident, _is_profile_kind, core_kind

__all__ = ["print_text"]

_INDENT = "  "
_WRAP_AT = 100
_BARE_VALUE = re.compile(r'[^\s{};#"]+\Z')
_CONNECTOR_BASE_KEYS = {"from", "to", "kind"}


# ----------------------------------------------------------------------
# value formatting
# ----------------------------------------------------------------------
def quote(s: str) -> str:
    return '"' + s.replace("\\", "\\\\").replace('"', '\\"') + '"'


def format_value(v: Any) -> Optional[str]:
    """Format an attribute value so that the lexer reads back the same value."""
    if isinstance(v, bool):
        return "true" if v else "false"
    if isinstance(v, int):
        return str(v)
    if isinstance(v, float):
        if math.isnan(v) or math.isinf(v):
            return None
        return repr(v)
    if isinstance(v, str):
        if v and _BARE_VALUE.match(v) and not v.endswith(",") and typed_value(v) == v \
                and not isinstance(typed_value(v), bool):
            return v
        return quote(v)
    return None


def _camel_to_kebab(key: str) -> str:
    return re.sub(r"[A-Z]", lambda m: "-" + m.group(0).lower(), key)


def format_key(key: str) -> Optional[str]:
    """Attribute key as written in text (kebab-case where it round-trips)."""
    kebab = _camel_to_kebab(key)
    if _is_ident(kebab) and kebab_to_camel(kebab) == key:
        return kebab
    if _is_ident(key) and kebab_to_camel(key) == key:
        return key
    return None


def format_label(label: str) -> str:
    """Connector label after ' : '; quoted when the raw form would not survive."""
    if (label and label == label.strip() and not label.startswith('"')
            and not any(ch in label for ch in '#;{}\n\r"')):
        return label
    return quote(label)


class _Printer:
    def __init__(self, model: Dict[str, Any]):
        self.model = model
        els = model.get("elements") if isinstance(model.get("elements"), list) else []
        self.elements: List[Dict[str, Any]] = [e for e in els if isinstance(e, dict)]
        cons = model.get("connectors") if isinstance(model.get("connectors"), list) else []
        self.connectors: List[Dict[str, Any]] = [c for c in cons if isinstance(c, dict)]
        self.by_id: Dict[str, Dict[str, Any]] = {}
        for e in self.elements:
            if isinstance(e.get("id"), str):
                self.by_id.setdefault(e["id"], e)
        self.lines: List[str] = []
        self.stack: List[str] = []          # open container ids
        self.models_buf: Optional[List[str]] = None
        self.emitted: Set[str] = set()      # ids declared so far (mirrors the parser's table)
        self.consumed: Set[int] = set()     # connector indices already written out of order

    # ------------------------------------------------------------------
    # output helpers
    # ------------------------------------------------------------------
    def indent(self, extra: int = 0) -> str:
        return _INDENT * (1 + len(self.stack) + extra)

    def emit(self, text: str) -> None:
        self.close_models()
        self.lines.append(self.indent() + text)

    def note(self, text: str) -> None:
        self.emit("# " + text.replace("\n", " "))

    def close_models(self) -> None:
        if self.models_buf is None:
            return
        buf, self.models_buf = self.models_buf, None
        one_line = "models { " + "; ".join(buf) + " }"
        if len(buf) <= 3 and len(self.indent() + one_line) <= 80:
            self.lines.append(self.indent() + one_line)
        else:
            self.lines.append(self.indent() + "models {")
            for item in buf:
                self.lines.append(self.indent(1) + item)
            self.lines.append(self.indent() + "}")

    def close_to(self, depth: int) -> None:
        if len(self.stack) > depth:
            self.close_models()
        while len(self.stack) > depth:
            self.stack.pop()
            if self.lines and self.lines[-1].endswith("{") and not self.lines[-1].lstrip().startswith("#"):
                self.lines[-1] += " }"
            else:
                self.lines.append(self.indent() + "}")

    def alloc(self, base: str) -> str:
        if base not in self.emitted:
            return base
        n = 2
        while f"{base}-{n}" in self.emitted:
            n += 1
        return f"{base}-{n}"

    # ------------------------------------------------------------------
    # element helpers
    # ------------------------------------------------------------------
    def kind(self, id_: Any) -> Optional[str]:
        el = self.by_id.get(id_) if isinstance(id_, str) else None
        return core_kind(el) if el is not None else None

    def place(self, el: Dict[str, Any]) -> Optional[str]:
        """Move to the right container block for ``el``.

        Returns the container to write as an explicit ``in=`` attribute when the
        element cannot be nested (its container is closed already or missing).
        """
        parent = el.get("in")
        if parent is None:
            self.close_to(0)
            return None
        if isinstance(parent, str) and parent in self.stack:
            self.close_to(self.stack.index(parent) + 1)
            return None
        return parent

    def attrs(self, el: Dict[str, Any], skip: Set[str], explicit_in: Any = None) -> Tuple[List[str], List[str]]:
        """``key=value`` parts for the fields of ``el`` not in ``skip``; plus notes."""
        parts: List[str] = []
        lost: List[str] = []
        if explicit_in is not None:
            v = format_value(explicit_in)
            if v is None:
                lost.append("in")
            else:
                parts.append(f"in={v}")
        for k, v in el.items():
            if k in skip or k in ("id", "kind", "in", "loop") or (k == "label" and isinstance(v, str)):
                continue
            key = format_key(k)
            val = format_value(v)
            if key is None or val is None:
                lost.append(k)
                continue
            parts.append(f"{key}={val}")
        return parts, lost

    def loop_part(self, el: Dict[str, Any], lost: List[str]) -> List[str]:
        if "loop" not in el:
            return []
        loop = el["loop"]
        if not isinstance(loop, dict):
            lost.append("loop")
            return []
        parts = ["loop"]
        for k, v in loop.items():
            key, val = format_key(k), format_value(v)
            if key is None or val is None:
                lost.append(f"loop.{k}")
                continue
            parts.append(f"{key}={val}")
        return [" ".join(parts)]

    def write_decl(self, head: str, clauses: List[str], lost: List[str], what: str) -> None:
        """Write one declaration, wrapping clauses onto continuation lines if long."""
        if lost:
            self.note(f"{what}: fields not representable in text: {', '.join(lost)}")
        line = " ".join([head] + clauses)
        if len(self.indent() + line) <= _WRAP_AT or not clauses:
            self.emit(line)
            return
        self.emit(head)
        for c in clauses:
            self.lines.append(self.indent(1) + c)

    # ------------------------------------------------------------------
    # connector helpers
    # ------------------------------------------------------------------
    def extras(self, c: Dict[str, Any], allowed: Set[str]) -> List[str]:
        return [k for k in c if k not in _CONNECTOR_BASE_KEYS and k not in allowed]

    def arrow_for(self, c: Dict[str, Any]) -> Optional[str]:
        k = c.get("kind")
        if k not in cat.KIND_TO_ARROW:
            return None
        reads_from_context = self.kind(c.get("from")) in cat.READ_SOURCE_KINDS
        if k == "read" and not reads_from_context:
            return None
        if k == "write" and reads_from_context:
            return None
        if not (isinstance(c.get("from"), str) and _is_element_id(c["from"])
                and isinstance(c.get("to"), str) and _is_element_id(c["to"])):
            return None
        return cat.KIND_TO_ARROW[k]

    def clause_owner(self, c: Dict[str, Any]) -> Optional[str]:
        """Element whose declaration should carry ``c`` as a clause, if any."""
        k = c.get("kind")
        if k in ("runs-on", "read-write", "produces"):
            return c.get("from")
        if k in ("read", "write") and (not self.extras(c, set()) or self.arrow_for(c) is None):
            return c.get("to") if k == "read" else c.get("from")
        return None

    def can_take_clauses(self, el: Dict[str, Any]) -> bool:
        k = el.get("kind")
        return self.head_for(el) is not None and k not in cat.CONTAINER_KINDS

    def _clause_ref_ok(self, c: Dict[str, Any]) -> bool:
        other = c.get("from") if c.get("kind") == "read" else c.get("to")
        return isinstance(other, str) and _is_element_id(other)

    def take_clauses(self, el: Dict[str, Any], j: int) -> Tuple[List[str], int]:
        """Clauses for ``el``: the run of connectors at ``j`` it owns, plus any later
        clause-only connector it owns (which could not be written anywhere else)."""
        id_ = el.get("id")
        picked: List[Dict[str, Any]] = []
        n = len(self.connectors)
        while j < n:
            if j in self.consumed:
                j += 1
                continue
            c = self.connectors[j]
            if self.clause_owner(c) != id_ or not self._clause_ref_ok(c):
                break
            picked.append(c)
            j += 1
        for k in range(j, n):
            c = self.connectors[k]
            if k not in self.consumed and self.clause_owner(c) == id_ and self._clause_ref_ok(c) \
                    and self.arrow_for(c) is None:
                picked.append(c)
                self.consumed.add(k)
        return self.format_clauses(id_, picked), j

    def format_clauses(self, id_: Any, picked: List[Dict[str, Any]]) -> List[str]:
        out: List[str] = []
        i = 0
        while i < len(picked):
            c = picked[i]
            k = c["kind"]
            if k == "runs-on":
                # "on a, b, c" when the orders are 1, 2, 3 …
                group = [c]
                if c.get("order") == 1:
                    while i + len(group) < len(picked):
                        d = picked[i + len(group)]
                        if d.get("kind") == "runs-on" and d.get("order") == len(group) + 1:
                            group.append(d)
                        else:
                            break
                lost: List[str] = []
                if "order" in c and len(group) == 1:
                    lost.append("order")
                for g in group:
                    lost += self.extras(g, {"order"})
                if lost:
                    self.note(f"connector {id_} runs-on {c['to']}: fields not representable in text: "
                              f"{', '.join(sorted(set(lost)))}")
                out.append("on " + ", ".join(g["to"] for g in group))
                i += len(group)
                continue
            other_key = "from" if k == "read" else "to"
            refs = []
            while i < len(picked) and picked[i]["kind"] == k:
                d = picked[i]
                lost = self.extras(d, set())
                if lost:
                    self.note(f"connector {d.get('from')} {k} {d.get('to')}: fields not representable in text: "
                              f"{', '.join(lost)}")
                refs.append(d[other_key])
                i += 1
            out.append(f"{cat.CLAUSE_CONNECTORS[k]} " + ", ".join(refs))
        return out

    def flow_statement(self, c: Dict[str, Any], left: Optional[str] = None, right: Optional[str] = None) -> None:
        arrow = self.arrow_for(c)
        assert arrow is not None
        fan = ""
        card, mode = c.get("cardinality"), c.get("mode")
        lost = self.extras(c, {"label", "cardinality", "mode"})
        card_ok = card == "*" or (isinstance(card, int) and not isinstance(card, bool) and card >= 1)
        if card is not None and not card_ok:
            lost.append("cardinality")
        mode_ok = mode in cat.CONNECTOR_MODES
        if mode is not None and not mode_ok:
            lost.append("mode")
        if card_ok and mode_ok:
            fan = f"[{card}, {mode}]"
        elif card_ok:
            fan = f"[{card}]"
        elif mode_ok:
            fan = f"[{mode}]"
        text = f"{left or c['from']} {arrow}{fan} {right or c['to']}"
        label = c.get("label")
        if label is not None:
            if isinstance(label, str):
                text += " : " + format_label(label)
            else:
                lost.append("label")
        if lost:
            self.note(f"connector {c['from']} {c['kind']} {c['to']}: fields not representable in text: {', '.join(lost)}")
        self.emit(text)

    # ------------------------------------------------------------------
    # declarations
    # ------------------------------------------------------------------
    def head_for(self, el: Dict[str, Any]) -> Optional[str]:
        """The keyword used to declare ``el`` (None when it cannot be written)."""
        kind = el.get("kind")
        id_ = el.get("id")
        if not isinstance(id_, str) or not _is_element_id(id_) or not isinstance(kind, str):
            return None
        if id_ in cat.CLAUSE_KEYWORDS and kind not in cat.CONTAINER_KINDS:
            return None  # "agent on" would read as a clause
        if kind in cat.KIND_TO_KEYWORD:
            return cat.KIND_TO_KEYWORD[kind]
        if isinstance(kind, str) and _is_profile_kind(kind):
            return kind
        return None

    def declare(self, el: Dict[str, Any], i: int, j: int, inline_end: bool = False) -> Tuple[int, int]:
        """Write the declaration of element ``i``; may consume connectors from ``j``."""
        kw = self.head_for(el)
        if kw is None:
            self.note(f"skipped element {el.get('id')!r} of kind {el.get('kind')!r}: cannot be written in text")
            return i + 1, j
        kind = el["kind"]
        id_ = el["id"]
        what = f"element {id_}"
        explicit_in = self.place(el)
        label = el.get("label")
        label_part = [quote(label)] if isinstance(label, str) else []
        skip: Set[str] = set()

        if kind in cat.CONTAINER_KINDS:
            head = [kw]
            if kind == "environment":
                env = el.get("env")
                if env not in cat.ENV_KINDS:
                    self.note(f"element {id_}: environment kind {env!r} is not valid; written as 'sandbox'")
                    env = "sandbox"
                head.append(env)
                skip.add("env")
                head.append(id_)
            elif kind == "trust-boundary":
                written = id_
                m = re.fullmatch(r"(.+)-(\d+)", id_)
                if m and m.group(1) in self.emitted and self.alloc(m.group(1)) == id_:
                    written = m.group(1)
                level = el.get("level")
                if written in cat.TRUST_LEVELS:
                    if level == written:
                        skip.add("level")
                    elif level is None:
                        self.note(f"element {id_}: boundary will read back with level={written}")
                head.append(written)
            else:
                head.append(id_)
            attrs, lost = self.attrs(el, skip, explicit_in)
            self.write_decl(" ".join(head + label_part + attrs), [], lost + (["loop"] if "loop" in el else []), what)
            self.lines[-1] += " {"
            self.emitted.add(id_)
            self.stack.append(id_)
            return i + 1, j

        if kind in cat.MODEL_KINDS:
            attrs, lost = self.attrs(el, skip, explicit_in)
            self.emitted.add(id_)
            clauses, j = self.take_clauses(el, j)
            loop = self.loop_part(el, lost)
            if lost:
                self.note(f"{what}: fields not representable in text: {', '.join(lost)}")
            if self.models_buf is None:
                self.models_buf = []
            self.models_buf.append(" ".join([kw, id_] + label_part + attrs + clauses + loop))
            return i + 1, j

        head: List[str] = [kw]
        tail: List[str] = []   # head parts that must stay on the first line after the label
        if kind == "start":
            trig = el.get("trigger")
            if trig not in cat.START_TRIGGERS:
                self.note(f"element {id_}: start trigger {trig!r} is not valid; written as 'event'")
                trig = "event"
            head.append(trig)
            skip.add("trigger")
            if self.alloc("start") != id_:
                head.append(id_)
        elif kind == "intermediate":
            trig = el.get("trigger")
            if trig not in cat.WAIT_TRIGGERS:
                self.note(f"element {id_}: wait trigger {trig!r} is not valid; written as 'event'")
                trig = "event"
            head.append(trig)
            skip.add("trigger")
            if self.alloc("wait") != id_:
                head.append(id_)
        elif kind == "error":
            if self.alloc("error") != id_:
                head.append(id_)
            at = el.get("attachedTo")
            if isinstance(at, str) and _is_element_id(at):
                tail.append(f"at {at}")
                skip.add("attachedTo")
        elif kind == "end":
            outcome = el.get("outcome")
            if outcome not in cat.END_OUTCOMES:
                self.note(f"element {id_}: end outcome {outcome!r} is not valid; written as 'returned'")
                outcome = "returned"
            head.append(outcome)
            skip.add("outcome")
            if self.alloc(f"end-{outcome}") != id_:
                head.append(id_)
        else:
            head.append(id_)
            at = el.get("attachedTo")
            if kind == "hook" and isinstance(at, str) and _is_element_id(at):
                tail.append(f"at {at}")
                skip.add("attachedTo")

        if kind == "start" and isinstance(el.get("channel"), str):
            ch = el["channel"]
            tail.append("via " + (ch if _is_ident(ch) and ch not in cat.CLAUSE_KEYWORDS else quote(ch)))
            skip.add("channel")

        tools: List[str] = []
        consumed = 0
        if core_kind(el) == "mcp-server":
            tools, consumed = self.tool_entries(el, i)
            for t in self.elements[i + 1:i + 1 + consumed]:
                self.emitted.add(t["id"])
        attrs, lost = self.attrs(el, skip, explicit_in)
        self.emitted.add(id_)
        clauses = []
        if tools:
            clauses.append("tools " + ", ".join(tools))
        more, j = self.take_clauses(el, j) if not inline_end else ([], j)
        clauses += more
        clauses += self.loop_part(el, lost)
        self.write_decl(" ".join(head + label_part + tail + attrs), clauses, lost, what)
        return i + 1 + consumed, j

    def tool_entries(self, server: Dict[str, Any], i: int) -> Tuple[List[str], int]:
        """Tools right after an mcp server that a ``tools`` clause reproduces."""
        out: List[str] = []
        n = i + 1
        while n < len(self.elements):
            t = self.elements[n]
            name = t.get("label")
            if not (t.get("kind") == "tool" and isinstance(name, str) and _is_ident(name)
                    and t.get("id") == f"{server['id']}.{name}" and t.get("server") == server["id"]
                    and t.get("in") == server.get("in") and ("in" in t) == ("in" in server)
                    and set(t) <= {"id", "kind", "label", "side", "server", "in"}
                    and t.get("side", "read") in cat.SIDES
                    and t["id"] not in self.emitted):
                break
            out.append(f"{name}({t['side']})" if "side" in t else name)
            n += 1
        return out, n - i - 1

    def inline_end(self, el: Dict[str, Any], c: Dict[str, Any]) -> bool:
        """Can ``el`` (an end event) be written inline in connector ``c``'s statement?"""
        if el.get("kind") != "end" or el.get("outcome") not in cat.END_OUTCOMES:
            return False
        if self.alloc(f"end-{el['outcome']}") != el.get("id"):
            return False
        if self.arrow_for(c) is None or c.get("from") == c.get("to"):
            return False
        if el["id"] not in (c.get("from"), c.get("to")):
            return False
        parent = el.get("in")
        if parent is not None and parent not in self.stack:
            return False
        for k, v in el.items():
            if k in ("id", "kind", "label", "in", "outcome"):
                continue
            if format_key(k) is None or format_value(v) is None:
                return False
        return "label" not in el or isinstance(el["label"], str)

    def end_text(self, el: Dict[str, Any]) -> str:
        parts = ["end", el["outcome"]]
        if isinstance(el.get("label"), str):
            parts.append(quote(el["label"]))
        attrs, _ = self.attrs(el, {"outcome"})
        return " ".join(parts + attrs)

    # ------------------------------------------------------------------
    # main
    # ------------------------------------------------------------------
    def run(self) -> str:
        m = self.model
        views = m.get("views") if isinstance(m.get("views"), list) else []
        view_types = [v.get("type") for v in views if isinstance(v, dict)]
        view = view_types[0] if view_types and view_types[0] in cat.VIEWS else "structure"
        meta = m.get("meta") if isinstance(m.get("meta"), dict) else {}
        header = f"amn {view}"
        if isinstance(meta.get("title"), str):
            header += " " + quote(meta["title"])
        out_head = [header]
        lost_meta = [k for k in meta if k != "title"]
        for k in lost_meta:
            out_head.append(f"{_INDENT}# meta.{k}: {str(meta[k])}".replace("\n", " "))
        if len(view_types) > 1 or any(len(v) > 1 for v in views if isinstance(v, dict)):
            out_head.append(f"{_INDENT}# views: {', '.join(str(t) for t in view_types)} (the text form keeps only the first)")
        for p in m.get("profiles") or []:
            if isinstance(p, dict) and isinstance(p.get("prefix"), str):
                line = f"{_INDENT}profile {p['prefix']}"
                if p.get("version") is not None:
                    line += " " + quote(str(p["version"]))
                out_head.append(line)
        self.lines = out_head

        i = j = 0
        n_el, n_c = len(self.elements), len(self.connectors)
        while i < n_el or j < n_c:
            if j < n_c and j in self.consumed:
                j += 1
                continue
            el = self.elements[i] if i < n_el else None
            c = self.connectors[j] if j < n_c else None
            if c is not None and not all(isinstance(c.get(k), str) for k in ("from", "to", "kind")):
                self.note(f"skipped connector {j}: 'from', 'to' and 'kind' must be strings")
                j += 1
                continue
            if c is None:
                assert el is not None
                i, j = self.declare(el, i, j)
                continue
            owner = self.clause_owner(c)
            if owner is not None and el is not None and owner == el.get("id") and self.can_take_clauses(el):
                i, j = self.declare(el, i, j)
                continue
            if owner is not None and (el is None or owner in self.emitted or owner not in self.by_id
                                      or not self.can_take_clauses(self.by_id[owner])):
                # The owner is already written (or cannot carry clauses): use an arrow if possible.
                if self.arrow_for(c) is not None:
                    self.close_models()
                    self.flow_statement(c)
                else:
                    self.note(f"connector {c.get('from')} {c.get('kind')} {c.get('to')} "
                              f"cannot be written at this point in text")
                j += 1
                continue
            if owner is not None:
                assert el is not None
                i, j = self.declare(el, i, j)
                continue
            # c is an arrow connector (or not printable at all)
            if self.arrow_for(c) is None:
                self.note(f"connector {c.get('from')} {c.get('kind')!r} {c.get('to')} cannot be written in text")
                j += 1
                continue
            if el is not None and el.get("kind") == "end" and self.inline_end(el, c):
                self.place(el)
                self.emitted.add(el["id"])
                left = self.end_text(el) if c["from"] == el["id"] else None
                right = self.end_text(el) if c["to"] == el["id"] else None
                self.flow_statement(c, left, right)
                i += 1
                j += 1
                continue
            pending = [x for x in (c.get("from"), c.get("to")) if x in self.by_id and x not in self.emitted]
            if el is not None and pending:
                i, j = self.declare(el, i, j)
                continue
            # Write the statement at the level the next element needs, so flow
            # statements do not linger inside a container block for no reason.
            if el is None:
                self.close_to(0)
            else:
                self.place(el)
            self.close_models()
            self.flow_statement(c)
            j += 1
        self.close_to(0)

        steps = m.get("run", {}).get("steps") if isinstance(m.get("run"), dict) else None
        for n, s in enumerate(steps or [], 1):
            if isinstance(s, dict):
                self.emit(self.step_text(s, n))
        return "\n".join(self.lines) + "\n"

    def step_text(self, s: Dict[str, Any], n: int) -> str:
        parts = ["step", str(s.get("from"))]
        skip = {"from", "summary", "n"}
        to, kind = s.get("to"), s.get("kind")
        if isinstance(to, str) and _is_element_id(to) and kind in cat.KIND_TO_ARROW:
            fake = {"from": s.get("from"), "to": to, "kind": kind}
            arrow = self.arrow_for(fake)
            if arrow is not None:
                parts += [arrow, to]
                skip |= {"to", "kind"}
        if isinstance(s.get("summary"), str):
            parts.append(quote(s["summary"]))
        else:
            skip.discard("summary")
        if s.get("n", n) != n:
            parts.append(f"n={format_value(s['n'])}")
        for k, v in s.items():
            if k in skip:
                continue
            key, val = format_key(k), format_value(v)
            if key is not None and val is not None:
                parts.append(f"{key}={val}")
        return " ".join(parts)


def print_text(model: Dict[str, Any]) -> str:
    """Print a model as canonical AMN text."""
    if not isinstance(model, dict):
        raise TypeError("print_text expects an AMN model dict")
    return _Printer(model).run()
