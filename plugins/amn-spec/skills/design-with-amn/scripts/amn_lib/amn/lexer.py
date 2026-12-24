"""Tokenizer for the AMN text syntax."""

from __future__ import annotations

import re
from dataclasses import dataclass
from typing import Any, List, Optional


class AmnSyntaxError(ValueError):
    """Raised when AMN text cannot be parsed.

    ``line`` and ``column`` are 1-based and point at the offending token.
    """

    def __init__(self, message: str, line: int = 0, column: int = 0):
        self.message = message
        self.line = line
        self.column = column
        where = f"line {line}, column {column}: " if line else ""
        super().__init__(f"{where}{message}")


# Token types
WORD = "word"        # identifiers, refs (k:id), dotted ids (server.tool)
STRING = "string"    # "double quoted"
NUMBER = "number"    # bare number (fan-out cardinality, profile version)
ATTR = "attr"        # key=value, value already typed
ARROW = "arrow"      # -> => =>> ~> ..>
PUNCT = "punct"      # , { } [ ] ( ) ; *
NEWLINE = "newline"
LABEL = "label"      # the text after a standalone ':' in a flow statement
EOF = "eof"


@dataclass
class Token:
    type: str
    value: Any
    line: int
    col: int
    key: Optional[str] = None      # for ATTR tokens
    quoted: bool = False           # for ATTR/LABEL tokens whose value was a string

    def describe(self) -> str:
        if self.type == EOF:
            return "end of file"
        if self.type == NEWLINE:
            return "end of line"
        if self.type == STRING:
            return f'string "{self.value}"'
        if self.type == ATTR:
            return f"attribute '{self.key}='"
        if self.type == LABEL:
            return "label"
        return f"'{self.value}'"


_NUMBER_RE = re.compile(r"-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?\Z")
_ARROWS = ("=>>", "..>", "->", "=>", "~>")  # longest first
_ARROW_LIST = "->, =>, =>>, ~>, ..>"


def _unknown_arrow(bad: str) -> str:
    old = ""
    if bad == "-->":
        old = " ('-->' was removed: use '->' into an a2a or event start)"
    elif bad == "<=":
        old = " ('<=' was removed: a delegate returns by default)"
    return f"unknown arrow '{bad}'; arrows are {_ARROW_LIST}{old}"
_PUNCT = ",{}[]();*"
# Characters that end a bare attribute value.
_VALUE_STOP = set(" \t\r\n{};#\"")


def kebab_to_camel(key: str) -> str:
    """``max-turns`` -> ``maxTurns``."""
    parts = key.split("-")
    out = parts[0]
    for p in parts[1:]:
        out += p[:1].upper() + p[1:] if p else ""
    return out


def typed_value(raw: str) -> Any:
    """Convert a bare attribute value to a JSON value."""
    if raw == "true":
        return True
    if raw == "false":
        return False
    if _NUMBER_RE.match(raw):
        if re.fullmatch(r"-?\d+", raw):
            return int(raw)
        return float(raw)
    return raw


def _is_ident_start(ch: str) -> bool:
    return len(ch) == 1 and ch.isascii() and ch.isalpha()


def _is_ident_char(ch: str) -> bool:
    return len(ch) == 1 and ch.isascii() and (ch.isalnum() or ch in "_-")


class Lexer:
    def __init__(self, text: str):
        self.text = text.replace("\r\n", "\n").replace("\r", "\n")
        self.pos = 0
        self.line = 1
        self.col = 1
        self.tokens: List[Token] = []

    # -- helpers ---------------------------------------------------------
    def _peek(self, offset: int = 0) -> str:
        i = self.pos + offset
        return self.text[i] if i < len(self.text) else ""

    def _advance(self, n: int = 1) -> None:
        for _ in range(n):
            if self.pos >= len(self.text):
                return
            if self.text[self.pos] == "\n":
                self.line += 1
                self.col = 1
            else:
                self.col += 1
            self.pos += 1

    def _error(self, msg: str, line: Optional[int] = None, col: Optional[int] = None) -> AmnSyntaxError:
        return AmnSyntaxError(msg, line or self.line, col or self.col)

    def _add(self, type_: str, value: Any, line: int, col: int, **kw: Any) -> None:
        self.tokens.append(Token(type_, value, line, col, **kw))

    # -- scanners --------------------------------------------------------
    def _string(self) -> str:
        line, col = self.line, self.col
        self._advance()  # opening quote
        out = []
        while True:
            ch = self._peek()
            if ch == "":
                raise self._error("unterminated string (missing closing \")", line, col)
            if ch == "\\" and self._peek(1) in ('"', "\\"):
                out.append(self._peek(1))
                self._advance(2)
                continue
            if ch == '"':
                self._advance()
                return "".join(out)
            out.append(ch)
            self._advance()

    def _word(self) -> str:
        """An identifier, possibly with ``:`` (ref / profile kind) and ``.`` (server.tool) parts."""
        start = self.pos
        while True:
            ch = self._peek()
            if _is_ident_char(ch):
                if ch == "-" and self._peek(1) == ">":
                    break  # start of ->
                self._advance()
            elif ch in ".:" and _is_ident_start(self._peek(1)):
                self._advance()
            else:
                break
        return self.text[start:self.pos]

    def _attr_value(self, key: str, line: int, col: int) -> None:
        self._advance()  # '='
        vline, vcol = self.line, self.col
        if self._peek() == '"':
            value = self._string()
            self._add(ATTR, value, line, col, key=key, quoted=True)
            return
        start = self.pos
        in_options = self._in_brackets()
        while self._peek() and self._peek() not in _VALUE_STOP and not (in_options and self._peek() == "]"):
            self._advance()
        raw = self.text[start:self.pos]
        trailing = 0
        while raw.endswith(",") and len(raw) > 1:
            raw = raw[:-1]
            trailing += 1
        if not raw or raw == ",":
            raise self._error(f"missing value after '{key}='", vline, vcol)
        self._add(ATTR, typed_value(raw), line, col, key=key)
        for i in range(trailing):
            self._add(PUNCT, ",", self.line, self.col - trailing + i)

    def _in_brackets(self) -> bool:
        """True between a delegate's ``[`` and its ``]``."""
        for t in reversed(self.tokens):
            if t.type == NEWLINE or (t.type == PUNCT and t.value in "[]"):
                return t.value == "["
        return False

    def _label(self, line: int, col: int) -> None:
        """Text after a standalone ':' runs to the end of the line (or a '#')."""
        self._advance()  # ':'
        while self._peek() in (" ", "\t"):
            self._advance()
        if self._peek() == '"':
            sline, scol = self.line, self.col
            value = self._string()
            while self._peek() in (" ", "\t"):
                self._advance()
            if self._peek() not in ("", "\n", "#"):
                raise self._error("unexpected text after quoted label")
            self._add(LABEL, value, sline, scol, quoted=True)
            return
        start = self.pos
        while self._peek() not in ("", "\n", "#"):
            self._advance()
        text = self.text[start:self.pos].strip()
        if not text:
            raise self._error("empty label after ':'", line, col)
        self._add(LABEL, text, line, col)

    # -- main loop -------------------------------------------------------
    def tokenize(self) -> List[Token]:
        while self.pos < len(self.text):
            ch = self._peek()
            line, col = self.line, self.col
            if ch in " \t":
                self._advance()
            elif ch == "\n":
                self._add(NEWLINE, "\n", line, col)
                self._advance()
            elif ch == "#":
                while self._peek() not in ("", "\n"):
                    self._advance()
            elif ch == '"':
                self._add(STRING, self._string(), line, col)
            elif any(self.text.startswith(a, self.pos) for a in _ARROWS):
                arrow = next(a for a in _ARROWS if self.text.startswith(a, self.pos))
                nxt = self._peek(len(arrow))
                if nxt in (">", "-", "<", "="):
                    bad = arrow + nxt
                    raise self._error(_unknown_arrow(bad))
                self._add(ARROW, arrow, line, col)
                self._advance(len(arrow))
            elif ch == "<" or (ch in "-=~." and self._peek(1) != "" and self._peek(1) in "<>-=~."):
                j = self.pos
                while j < len(self.text) and self.text[j] in "<>-=~.":
                    j += 1
                bad = self.text[self.pos:j]
                raise self._error(_unknown_arrow(bad))
            elif ch == ":":
                self._label(line, col)
            elif ch in _PUNCT:
                self._add(PUNCT, ch, line, col)
                self._advance()
            elif ch.isdigit() or (ch == "-" and self._peek(1).isdigit()):
                start = self.pos
                self._advance()
                while self._peek().isdigit() or (self._peek() == "." and self._peek(1).isdigit()):
                    self._advance()
                self._add(NUMBER, self.text[start:self.pos], line, col)
            elif _is_ident_start(ch):
                word = self._word()
                if self._peek() == "=" and self._peek(1) != ">":
                    if ":" in word or "." in word:
                        raise self._error(f"invalid attribute name '{word}'", line, col)
                    self._attr_value(kebab_to_camel(word), line, col)
                else:
                    self._add(WORD, word, line, col)
            else:
                raise self._error(f"unexpected character '{ch}'")
        self._add(EOF, None, self.line, self.col)
        return self.tokens


def tokenize(text: str) -> List[Token]:
    return Lexer(text).tokenize()
