"""AMN (Agent Modelling Notation) reference implementation in Python.

>>> from amn import parse, print_text, lint
>>> model = parse('amn flow\\n  start api\\n  start -> end returned')
>>> [f["rule"] for f in lint(model)]
[]
"""

from .lexer import AmnSyntaxError
from .parser import parse
from .printer import print_text
from .lint import lint, has_errors
from .page import build_page, find_secrets, SecretFoundError
from .oas import from_open_agent_spec, OasImportError

__version__ = "0.2.0"

__all__ = [
    "AmnSyntaxError",
    "parse",
    "print_text",
    "lint",
    "has_errors",
    "build_page",
    "find_secrets",
    "SecretFoundError",
    "from_open_agent_spec",
    "OasImportError",
    "__version__",
]
