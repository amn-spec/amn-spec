"""Parser: AMN text syntax -> AMN JSON model (a plain ``dict``).

The mapping follows ``docs/model.md`` section 5. Entry point: :func:`parse`.
"""

from __future__ import annotations

from typing import Any, Dict, List, Optional, Tuple

from . import catalogue as cat
from .lexer import (
    ARROW, ATTR, EOF, LABEL, NEWLINE, NUMBER, PUNCT, STRING, WORD,
    AmnSyntaxError, Token, tokenize,
)

__all__ = ["parse", "AmnSyntaxError"]

Element = Dict[str, Any]

_ORDERED_KEYS = ("id", "kind", "label", "in")


def _is_ident(word: str) -> bool:
    return bool(word) and word[0].isascii() and word[0].isalpha() and all(
        c.isascii() and (c.isalnum() or c in "_-") for c in word
    )


def _is_element_id(word: str) -> bool:
    """An ident, or ``server.tool`` (idents joined by dots)."""
    return all(_is_ident(p) for p in word.split("."))


def core_kind(element: Element) -> Optional[str]:
    """The core kind of an element, or ``None``."""
    kind = element.get("kind")
    if isinstance(kind, str) and kind in cat.ELEMENT_KINDS:
        return kind
    return None


def _removed_hint(word: str) -> Optional[str]:
    hint = cat.REMOVED_KEYWORDS.get(word)
    return f"'{word}' is not in AMN 0.2: {hint}" if hint else None


class _Parser:
    def __init__(self, text: str):
        self.toks: List[Token] = tokenize(text)
        self.pos = 0
        self.meta: Dict[str, Any] = {}
        self.run_mode = False
        self.elements: List[Element] = []
        self.by_id: Dict[str, Element] = {}
        self.decl_line: Dict[str, int] = {}
        self.placeholders: set = set()
        self.connectors: List[Dict[str, Any]] = []
        self.steps: List[Dict[str, Any]] = []
        self.rw_pending: List[Tuple[Dict[str, Any], str]] = []
        self.deferred_attrs: List[Tuple[str, Dict[str, Any]]] = []
        self.containers: List[str] = []

    # ------------------------------------------------------------------
    # token helpers
    # ------------------------------------------------------------------
    def peek(self, k: int = 0) -> Token:
        i = min(self.pos + k, len(self.toks) - 1)
        return self.toks[i]

    def next(self) -> Token:
        t = self.toks[self.pos]
        if t.type != EOF:
            self.pos += 1
        return t

    def is_punct(self, ch: str, k: int = 0) -> bool:
        t = self.peek(k)
        return t.type == PUNCT and t.value == ch

    def error(self, msg: str, tok: Optional[Token] = None) -> AmnSyntaxError:
        tok = tok or self.peek()
        return AmnSyntaxError(msg, tok.line, tok.col)

    def expect_word(self, what: str) -> Token:
        t = self.peek()
        if t.type != WORD:
            raise self.error(f"expected {what}, found {t.describe()}")
        return self.next()

    def expect_punct(self, ch: str, what: str = "") -> Token:
        t = self.peek()
        if not (t.type == PUNCT and t.value == ch):
            raise self.error(f"expected '{ch}'{what}, found {t.describe()}")
        return self.next()

    def end_statement(self) -> None:
        t = self.peek()
        if t.type == NEWLINE or (t.type == PUNCT and t.value == ";"):
            self.next()
        elif t.type == EOF or (t.type == PUNCT and t.value == "}"):
            pass
        elif t.type == LABEL:
            raise self.error("a ': label' is only allowed at the end of a flow statement", t)
        else:
            raise self.error(f"unexpected {t.describe()}", t)

    def skip_separators(self) -> None:
        while self.peek().type == NEWLINE or self.is_punct(";"):
            self.next()

    # ------------------------------------------------------------------
    # model helpers
    # ------------------------------------------------------------------
    def container(self) -> Optional[str]:
        return self.containers[-1] if self.containers else None

    def alloc_id(self, base: str) -> str:
        if base not in self.by_id:
            return base
        n = 2
        while f"{base}-{n}" in self.by_id:
            n += 1
        return f"{base}-{n}"

    def declare(self, id_: str, kind: str, label: Optional[str], tok: Token,
                fields: Optional[Dict[str, Any]] = None) -> Element:
        """Create (or complete a ref-created placeholder for) one element."""
        if not _is_element_id(id_):
            raise self.error(f"invalid id '{id_}': an id is a letter followed by letters, digits, '-' or '_'", tok)
        new: Element = {"id": id_, "kind": kind}
        if label is not None:
            new["label"] = label
        if self.container() is not None:
            new["in"] = self.container()
        for k, v in (fields or {}).items():
            new[k] = v
        if id_ in self.by_id:
            if id_ not in self.placeholders:
                raise self.error(
                    f"duplicate id '{id_}' (first declared on line {self.decl_line.get(id_, '?')})", tok)
            # A ref (k:id) created this element earlier: the declaration wins,
            # attributes set through the ref are kept, the position is kept.
            el = self.by_id[id_]
            self.placeholders.discard(id_)
            kept = {k: v for k, v in el.items() if k not in _ORDERED_KEYS}
            el.clear()
            el.update(new)
            for k, v in kept.items():
                el.setdefault(k, v)
            self.decl_line[id_] = tok.line
            return el
        self.elements.append(new)
        self.by_id[id_] = new
        self.decl_line[id_] = tok.line
        return new

    def ref_element(self, word: str, tok: Token, owner: Element) -> str:
        """Resolve a clause ref (``k:id`` or ``id``), creating ``k:id`` elements."""
        if ":" in word:
            k, _, id_ = word.partition(":")
            kind = cat.resolve_kind_name(k)
            if kind is None:
                raise self.error(f"unknown kind '{k}' in ref '{word}'", tok)
            if not _is_element_id(id_):
                raise self.error(f"invalid id in ref '{word}'", tok)
            if id_ not in self.by_id:
                el: Element = {"id": id_, "kind": kind, "label": id_}
                if owner.get("in") is not None:
                    el["in"] = owner["in"]
                self.elements.append(el)
                self.by_id[id_] = el
                self.placeholders.add(id_)
            return id_
        if not _is_element_id(word):
            raise self.error(f"invalid element reference '{word}'", tok)
        return word

    def set_attrs(self, id_: str, attrs: Dict[str, Any]) -> None:
        if not attrs:
            return
        if id_ in self.by_id:
            self.by_id[id_].update(attrs)
        else:
            self.deferred_attrs.append((id_, attrs))

    def connect(self, from_: str, to: str, kind: str, **extra: Any) -> Dict[str, Any]:
        c: Dict[str, Any] = {"from": from_, "to": to, "kind": kind}
        c.update({k: v for k, v in extra.items() if v is not None})
        self.connectors.append(c)
        return c

    # ------------------------------------------------------------------
    # document
    # ------------------------------------------------------------------
    def parse(self) -> Dict[str, Any]:
        self.skip_separators()
        t = self.peek()
        if not (t.type == WORD and t.value == "amn"):
            raise self.error("an AMN document must start with 'amn [\"Title\"]' or 'amn run [\"Title\"]'", t)
        self.next()
        vt = self.peek()
        if vt.type == WORD and vt.value == "run":
            self.next()
            self.run_mode = True
        elif vt.type == WORD:
            old = " (AMN 0.2 has one diagram instead of views)" if vt.value in cat.OLD_VIEWS else ""
            raise self.error(f"unexpected '{vt.value}'; the header is 'amn [\"Title\"]' or 'amn run [\"Title\"]'{old}", vt)
        if self.peek().type == STRING:
            self.meta["title"] = self.next().value
        self.end_statement()
        self.statements(None)
        return self.finish()

    def statements(self, opener: Optional[Token]) -> None:
        """Parse statements until EOF (top level) or the matching '}'."""
        while True:
            self.skip_separators()
            t = self.peek()
            if t.type == EOF:
                if opener is not None:
                    raise self.error(f"unclosed block: '{{' on line {opener.line} has no matching '}}'", t)
                return
            if t.type == PUNCT and t.value == "}":
                if opener is None:
                    raise self.error("unmatched '}'", t)
                self.next()
                return
            self.statement()
            self.end_statement()

    def statement_has_arrow(self) -> bool:
        i = self.pos
        while True:
            t = self.toks[i]
            if t.type in (NEWLINE, EOF, LABEL) or (t.type == PUNCT and t.value in ";{}"):
                return False
            if t.type == ARROW:
                return True
            i += 1

    def statement(self) -> None:
        t = self.peek()
        if t.type != WORD:
            raise self.error(f"expected a statement, found {t.describe()}", t)
        w = t.value
        nxt = self.peek(1)
        if w == "amn":
            raise self.error("the 'amn' header may only appear once, on the first line", t)
        if w == "step" and nxt.type == WORD:
            return self.step()
        if self.statement_has_arrow():
            return self.flow()
        if w == "models":
            return self.models_block()
        if w in cat.CONTAINER_KEYWORDS:
            return self.container_decl()
        if w in cat.EVENT_KEYWORDS:
            self.event_decl(inline=False)
            return None
        if w in cat.CONTINUATION_KEYWORDS:
            raise self.error(
                f"'{w}' continues a declaration, but the statement before it is not a declaration", t)
        if w in cat.PLAIN_DECLARATION_KEYWORDS:
            self.declaration(inline=False)
            return None
        if w in cat.MODEL_KEYWORDS:
            raise self.error(f"'{w}' declarations must be inside a 'models {{ … }}' block", t)
        hint = _removed_hint(w)
        if hint:
            raise self.error(hint, t)
        raise self.error(
            f"unknown statement '{w}': expected a declaration keyword (agent, tool, …) or a flow statement (a -> b)", t)

    # ------------------------------------------------------------------
    # declarations and clauses
    # ------------------------------------------------------------------
    def declaration(self, inline: bool) -> List[str]:
        kw_tok = self.next()
        kw = kw_tok.value
        kind = cat.KEYWORD_TO_KIND.get(kw, kw)
        names: List[Tuple[str, Optional[str], Token]] = []
        while True:
            id_tok = self.expect_word(f"an id after '{kw}'")
            if id_tok.value in cat.CLAUSE_KEYWORDS:
                raise self.error(f"expected an id after '{kw}', found the clause keyword '{id_tok.value}'", id_tok)
            label = self.next().value if self.peek().type == STRING else None
            names.append((id_tok.value, label, id_tok))
            if not inline and self.is_punct(",") and self.peek(1).type == WORD \
                    and self.peek(1).value not in cat.CLAUSE_KEYWORDS:
                self.next()
                continue
            break
        targets = [self.declare(i, kind, lab, tok) for i, lab, tok in names]
        clauses = self.clauses(inline)
        self.apply_clauses(targets, clauses)
        return [e["id"] for e in targets]

    def clauses(self, inline: bool) -> List[Tuple[Any, ...]]:
        out: List[Tuple[Any, ...]] = []
        while True:
            t = self.peek()
            if t.type == NEWLINE:
                j = self.pos
                while self.toks[j].type == NEWLINE:
                    j += 1
                cont = self.toks[j]
                if cont.type == ATTR and cont.key in ("gets", "does", "gives"):
                    self.pos = j
                    continue
                if inline:
                    return out
                after = self.toks[j + 1] if j + 1 < len(self.toks) else cont
                if cont.type == WORD and cont.value in cat.CONTINUATION_KEYWORDS and after.type != ARROW:
                    self.pos = j
                    continue
                return out
            if t.type == ATTR:
                self.next()
                out.append(("attr", t.key, t.value, t))
                continue
            if t.type != WORD or t.value not in cat.CLAUSE_KEYWORDS:
                return out
            kw = self.next().value
            if kw == "on":
                out.append(("on", self.word_list("a model id after 'on'"), t))
            elif kw in ("reads", "writes", "readwrites"):
                refs = self.word_list(f"a ref after '{kw}'")
                attrs = {}
                while self.peek().type == ATTR:
                    a = self.next()
                    attrs[a.key] = a.value
                out.append(("refs", kw, refs, attrs, t))
            elif kw == "tools":
                out.append(("tools", self.tool_list(), t))
            elif kw == "loop":
                loop = {}
                while self.peek().type == ATTR:
                    a = self.next()
                    loop[a.key] = a.value
                out.append(("loop", loop, t))
            elif kw == "via":
                v = self.peek()
                if v.type not in (WORD, STRING):
                    raise self.error(f"expected a channel after 'via', found {v.describe()}")
                self.next()
                out.append(("via", v.value, t))
            elif kw == "at":
                target = self.expect_word("an element id after 'at'")
                out.append(("at", target.value, target))

    def word_list(self, what: str) -> List[Token]:
        items = [self.expect_word(what)]
        while self.is_punct(",") and self.peek(1).type == WORD:
            self.next()
            items.append(self.next())
        return items

    def tool_list(self) -> List[Tuple[str, Optional[str], Token]]:
        items = []
        while True:
            name = self.expect_word("a tool name after 'tools'")
            if not _is_ident(name.value):
                raise self.error(f"invalid tool name '{name.value}'", name)
            side = None
            if self.is_punct("("):
                self.next()
                s = self.expect_word("a side effect (read, write or irreversible)")
                if s.value not in cat.SIDES:
                    raise self.error(f"unknown side '{s.value}'; expected read, write or irreversible", s)
                side = s.value
                self.expect_punct(")", " to close the tool's side effect")
            items.append((name.value, side, name))
            if self.is_punct(",") and self.peek(1).type == WORD:
                self.next()
                continue
            return items

    def apply_clauses(self, targets: List[Element], clauses: List[Tuple[Any, ...]]) -> None:
        # Element-major: each declared element in turn takes every clause in
        # written order, exactly as if it had been declared on its own line.
        for el in targets:
            for clause in clauses:
                self.apply_clause(el, clause)

    def apply_clause(self, el: Element, clause: Tuple[Any, ...]) -> None:
        ctype = clause[0]
        if ctype == "attr":
            el[clause[1]] = clause[2]
        elif ctype == "on":
            models = clause[1]
            for m in models:
                if not _is_element_id(m.value):
                    raise self.error(f"invalid model id '{m.value}'", m)
            el["model"] = models[0].value if len(models) == 1 else [m.value for m in models]
        elif ctype == "refs":
            _, kw, refs, attrs, _tok = clause
            for r in refs:
                rid = self.ref_element(r.value, r, el)
                if kw == "reads":
                    self.connect(rid, el["id"], "read")
                elif kw == "writes":
                    self.connect(el["id"], rid, "write")
                else:
                    self.connect(el["id"], rid, "read-write")
                self.set_attrs(rid, attrs)
        elif ctype == "tools":
            tools, tok = clause[1], clause[2]
            if core_kind(el) != "mcp-server":
                raise self.error("'tools' is only allowed on an 'mcp' declaration", tok)
            for name, side, ntok in tools:
                tid = f"{el['id']}.{name}"
                if tid in self.by_id and tid not in self.placeholders:
                    raise self.error(f"duplicate tool '{tid}'", ntok)
                saved = self.containers
                self.containers = [el["in"]] if el.get("in") is not None else []
                fields: Dict[str, Any] = {}
                if side is not None:
                    fields["side"] = side
                fields["server"] = el["id"]
                self.declare(tid, "tool", name, ntok, fields)
                self.containers = saved
        elif ctype == "loop":
            el["loop"] = dict(clause[1])
        elif ctype == "via":
            if el["kind"] != "start":
                raise self.error("'via' is only allowed on a 'start' event", clause[2])
            el["channel"] = clause[1]
        elif ctype == "at":
            if el["kind"] != "hook":
                raise self.error("'at' is only allowed on a 'hook'", clause[2])
            el["attachedTo"] = clause[1]

    # ------------------------------------------------------------------
    # events
    # ------------------------------------------------------------------
    def event_decl(self, inline: bool) -> str:
        kw_tok = self.next()
        kw = kw_tok.value
        fields: Dict[str, Any] = {}
        if kw == "start":
            tt = self.peek()
            allowed = cat.START_TRIGGERS
            aliases = cat.START_TRIGGER_ALIASES
            if tt.type != WORD or (tt.value not in allowed and tt.value not in aliases):
                found = tt.value if tt.type == WORD else tt.describe()
                raise self.error(f"unknown start trigger '{found}'; expected one of: {', '.join(allowed)}", tt)
            self.next()
            fields["trigger"] = aliases.get(tt.value, tt.value)
            base = "start"
            kind = "start"
        else:  # end
            ot = self.peek()
            if ot.type != WORD or (ot.value not in cat.END_OUTCOMES and ot.value not in cat.END_OUTCOME_ALIASES):
                found = ot.value if ot.type == WORD else ot.describe()
                raise self.error(f"unknown end outcome '{found}'; expected one of: {', '.join(cat.END_OUTCOMES)}", ot)
            self.next()
            outcome = cat.END_OUTCOME_ALIASES.get(ot.value, ot.value)
            fields["outcome"] = outcome
            base = f"end-{outcome}"
            kind = "end"
        id_tok = None
        # 'end' takes no id inside a flow statement (it is always new).
        if not (kw == "end" and inline):
            if self.peek().type == WORD and self.peek().value not in cat.CLAUSE_KEYWORDS:
                id_tok = self.next()
        label = self.next().value if self.peek().type == STRING else None
        id_ = id_tok.value if id_tok else self.alloc_id(base)
        el = self.declare(id_, kind, label, id_tok or kw_tok, fields)
        clauses = self.clauses(inline)
        self.apply_clauses([el], clauses)
        return el["id"]

    # ------------------------------------------------------------------
    # containers and models
    # ------------------------------------------------------------------
    def open_block(self) -> None:
        """Parse an optional '{ … }' block after a container header."""
        j = self.pos
        while self.toks[j].type == NEWLINE:
            j += 1
        t = self.toks[j]
        if t.type == PUNCT and t.value == "{":
            self.pos = j + 1
            self.statements(t)

    def container_decl(self) -> None:
        """``env [<env-kind>] <id> ["Label"] [attrs] { … }``; the kind is optional."""
        self.next()
        fields: Dict[str, Any] = {}
        et = self.peek()
        if et.type == WORD and self.peek(1).type == WORD:
            if et.value not in cat.ENV_KINDS and et.value not in cat.ENV_KIND_ALIASES:
                raise self.error(
                    f"unknown environment kind '{et.value}'; expected one of: "
                    f"{', '.join(cat.ENV_KINDS)} (or client)", et)
            self.next()
            fields["env"] = cat.ENV_KIND_ALIASES.get(et.value, et.value)
        id_tok = self.expect_word("an id after 'env'")
        id_ = id_tok.value
        label = self.next().value if self.peek().type == STRING else None
        attrs: Dict[str, Any] = {}
        while self.peek().type == ATTR:
            a = self.next()
            attrs[a.key] = a.value
        if id_ in cat.TRUST_LEVELS:
            if id_ in self.by_id and id_ not in self.placeholders:
                id_ = self.alloc_id(id_)
        el = self.declare(id_, "environment", label, id_tok, fields)
        el.update(attrs)
        if "trust" not in el and id_tok.value in cat.TRUST_LEVELS and id_tok.value != "internal":
            el["trust"] = id_tok.value
        self.containers.append(el["id"])
        try:
            self.open_block()
        finally:
            self.containers.pop()

    def models_block(self) -> None:
        self.next()
        j = self.pos
        while self.toks[j].type == NEWLINE:
            j += 1
        opener = self.toks[j]
        if not (opener.type == PUNCT and opener.value == "{"):
            raise self.error("expected '{' after 'models'", opener)
        self.pos = j + 1
        while True:
            self.skip_separators()
            t = self.peek()
            if t.type == EOF:
                raise self.error(f"unclosed block: '{{' on line {opener.line} has no matching '}}'", t)
            if t.type == PUNCT and t.value == "}":
                self.next()
                return
            if t.type != WORD or t.value not in cat.MODEL_KEYWORDS:
                raise self.error(
                    f"only 'model' declarations are allowed inside 'models {{ … }}', found {t.describe()}", t)
            self.declaration(inline=False)
            self.end_statement()

    # ------------------------------------------------------------------
    # step
    # ------------------------------------------------------------------
    def step(self) -> None:
        self.next()
        frm = self.expect_word("the acting element after 'step'")
        s: Dict[str, Any] = {"from": frm.value}
        if self.peek().type == ARROW:
            arrow = self.next()
            to = self.expect_word(f"a target after '{arrow.value}'")
            s["to"] = to.value
            kind = cat.ARROWS[arrow.value]
            if kind == "read/write":
                self.rw_pending.append((s, frm.value))
                kind = "write"
            s["kind"] = kind
        if self.peek().type == STRING:
            s["summary"] = self.next().value
        while self.peek().type == ATTR:
            a = self.next()
            s[a.key] = a.value
        self.steps.append(s)

    # ------------------------------------------------------------------
    # flow statements
    # ------------------------------------------------------------------
    def flow(self) -> None:
        groups = [self.nodes()]
        links: List[Tuple[Token, Dict[str, Any]]] = []
        while self.peek().type == ARROW:
            arrow = self.next()
            fan: Dict[str, Any] = {"returns": False} if arrow.value == "=>>" else {}
            if self.is_punct("["):
                delegate = arrow.value in ("=>", "=>>")
                if not delegate and cat.ARROWS[arrow.value] not in cat.ORDER_KINDS:
                    raise self.error(f"'{arrow.value}' takes no options in '[…]'")
                self.next()
                if delegate:
                    fan.update(self.fanout())
                self.order(fan)
            links.append((arrow, fan))
            groups.append(self.nodes())
        if not links:
            raise self.error("expected an arrow (->, =>, =>>, ~>, ..>)")
        label = self.next().value if self.peek().type == LABEL else None
        for i, (arrow, fan) in enumerate(links):
            kind = cat.ARROWS[arrow.value]
            is_last = i == len(links) - 1
            for left in groups[i]:
                for right in groups[i + 1]:
                    c = self.connect(left, right, "write" if kind == "read/write" else kind,
                                     label=label if is_last else None, **fan)
                    if kind == "read/write":
                        self.rw_pending.append((c, left))

    def nodes(self) -> List[str]:
        out = [self.node()]
        while self.is_punct(","):
            self.next()
            out.append(self.node())
        return out

    def node(self) -> str:
        t = self.peek()
        if t.type != WORD:
            raise self.error(f"expected an element id, found {t.describe()}", t)
        w = t.value
        nxt = self.peek(1)
        if nxt.type == WORD:
            if w in cat.EVENT_KEYWORDS:
                return self.event_decl(inline=True)
            if w in cat.PLAIN_DECLARATION_KEYWORDS:
                return self.declaration(inline=True)[0]
            if w in cat.CONTAINER_KEYWORDS or w in cat.MODEL_KEYWORDS or w == "models":
                raise self.error(f"'{w}' cannot be declared inside a flow statement", t)
            hint = _removed_hint(w)
            if hint:
                raise self.error(hint, t)
            raise self.error(f"unexpected '{nxt.value}' after '{w}': separate nodes with ',' or use an arrow", nxt)
        if ":" in w:
            raise self.error(
                f"'{w}' is not an element id; write a connector label as 'a -> b : label' (with a space before ':')", t)
        if not _is_element_id(w):
            raise self.error(f"invalid element id '{w}'", t)
        self.next()
        return w

    def fanout(self) -> Dict[str, Any]:
        """The ``count, async, context=full|brief`` part of ``[…]``: each is optional, in that order."""
        out: Dict[str, Any] = {}
        t = self.peek()
        if t.type == NUMBER:
            self.next()
            if not t.value.isdigit() or int(t.value) < 1:
                raise self.error(f"a fan-out count must be a whole number of at least 1 or '*', found '{t.value}'", t)
            out["count"] = int(t.value)
        elif t.type == PUNCT and t.value == "*":
            self.next()
            out["count"] = "*"
        elif t.type not in (WORD, ATTR):
            raise self.error(
                f"expected a count (a number or '*'), 'async', 'context=' or 'order=' in '[…]', found {t.describe()}", t)
        if out and self.is_punct(","):
            self.next()
        m = self.peek()
        if m.type == WORD:
            if m.value != "async":
                raise self.error(f"unknown mode '{m.value}'; expected async", m)
            self.next()
            out["async"] = True
            if self.is_punct(","):
                self.next()
        a = self.peek()
        if a.type == ATTR and a.key == "context":
            if a.value not in cat.CONTEXT_MODES:
                raise self.error(f"unknown context '{a.value}'; expected one of {', '.join(cat.CONTEXT_MODES)}", a)
            self.next()
            out["context"] = a.value
            if self.is_punct(",") and self.peek(1).type == ATTR:
                self.next()
        return out

    def order(self, fan: Dict[str, Any]) -> None:
        """``order=<n>``, the last option in ``[…]``; the only one on ``->`` and ``~>``."""
        if not (self.is_punct("]") and fan):
            a = self.peek()
            if a.type != ATTR or a.key != "order":
                raise self.error(
                    f"unknown option {a.describe()}; expected order=1, or context=full or context=brief on a delegate", a)
            if isinstance(a.value, bool) or not isinstance(a.value, int) or a.value < 1:
                raise self.error(f'"order" must be a whole number from 1, found {a.value!r}', a)
            self.next()
            fan["order"] = a.value
        self.expect_punct("]", " to close the options")

    # ------------------------------------------------------------------
    # finish
    # ------------------------------------------------------------------
    def finish(self) -> Dict[str, Any]:
        for id_, attrs in self.deferred_attrs:
            if id_ in self.by_id:
                self.by_id[id_].update(attrs)
        for c, left in self.rw_pending:
            el = self.by_id.get(left)
            if el is not None and core_kind(el) in cat.READ_SOURCE_KINDS:
                c["kind"] = "read"
            else:
                c["kind"] = "write"
        doc: Dict[str, Any] = {"amn": cat.AMN_VERSION}
        if self.meta:
            doc["meta"] = self.meta
        if self.run_mode:
            doc["mode"] = "run"
        doc["elements"] = self.elements
        doc["connectors"] = self.connectors
        if self.steps:
            steps = []
            for i, s in enumerate(self.steps, 1):
                ordered = {"n": s.pop("n", i)}
                ordered.update(s)
                steps.append(ordered)
            doc["run"] = {"steps": steps}
        return doc


def parse(text: str) -> Dict[str, Any]:
    """Parse AMN text into a JSON-compatible model ``dict``.

    Raises :class:`AmnSyntaxError` (with ``line`` and ``column``) on bad input.
    """
    return _Parser(text).parse()
