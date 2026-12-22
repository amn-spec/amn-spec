"""Command line interface: ``amn parse | print | fmt | lint | page``."""

from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional

from .lexer import AmnSyntaxError
from .lint import has_errors, lint
from .page import SecretFoundError, big_reason, build_page, find_secrets, load_viewer
from .parser import parse
from .printer import print_text


class _CliError(Exception):
    pass


def _read(path: str) -> str:
    if path == "-":
        return sys.stdin.read()
    try:
        return Path(path).read_text(encoding="utf-8")
    except OSError as e:
        raise _CliError(f"{path}: {e.strerror or e}") from e


def load_model(path: str) -> Dict[str, Any]:
    """Load a model from AMN text or JSON (JSON when the content starts with '{')."""
    text = _read(path)
    if text.lstrip().startswith("{"):
        try:
            model = json.loads(text)
        except json.JSONDecodeError as e:
            raise _CliError(f"{path}:{e.lineno}:{e.colno}: invalid JSON: {e.msg}") from e
        if not isinstance(model, dict):
            raise _CliError(f"{path}: the JSON document is not an object")
        return model
    try:
        return parse(text)
    except AmnSyntaxError as e:
        raise _CliError(f"{path}:{e.line}:{e.column}: syntax error: {e.message}") from e


def _write(out: Optional[str], content: str) -> None:
    if out and out != "-":
        Path(out).write_text(content, encoding="utf-8")
    else:
        sys.stdout.write(content)


def _dump(model: Dict[str, Any]) -> str:
    return json.dumps(model, indent=2, ensure_ascii=False) + "\n"


def cmd_parse(args: argparse.Namespace) -> int:
    _write(args.output, _dump(load_model(args.file)))
    return 0


def cmd_print(args: argparse.Namespace) -> int:
    _write(args.output, print_text(load_model(args.file)))
    return 0


def cmd_fmt(args: argparse.Namespace) -> int:
    text = print_text(load_model(args.file))
    if args.write:
        if args.file == "-":
            raise _CliError("--write needs a file, not stdin")
        Path(args.file).write_text(text, encoding="utf-8")
    else:
        _write(args.output, text)
    return 0


def _describe(f: Dict[str, Any]) -> str:
    if "element" in f:
        return f"element '{f['element']}'"
    if "connector" in f:
        return f"connector {f['connector']}"
    if "step" in f:
        return f"step {f['step']}"
    return "document"


def cmd_lint(args: argparse.Namespace) -> int:
    findings = lint(load_model(args.file))
    if args.json:
        sys.stdout.write(json.dumps(findings, indent=2, ensure_ascii=False) + "\n")
    else:
        for f in findings:
            print(f"{args.file}: {f['rule']} {f['severity']}: {_describe(f)}: {f['message']}")
        errors = sum(1 for f in findings if f["severity"] == "error")
        warnings = len(findings) - errors
        if findings:
            print(f"{errors} error(s), {warnings} warning(s)", file=sys.stderr)
    return 1 if has_errors(findings) else 0


def add_view_option(parser: argparse.ArgumentParser) -> None:
    parser.add_argument("--view", choices=["exploded", "collapsed"],
                        help="exploded (default) draws every tool, skill and store as its own shape; "
                             "collapsed lists them inside each agent")


def is_collapsed(args: argparse.Namespace, model: Dict[str, Any]) -> bool:
    """Read ``--view``; when nobody chose and the diagram is big, say that the collapsed view exists."""
    big = big_reason(model) if args.view is None else ""
    if big:
        print(f"note: drew the exploded view. With {big}, --view collapsed may be easier to read "
              "(--view exploded hides this note)", file=sys.stderr)
    return args.view == "collapsed"


def cmd_page(args: argparse.Namespace) -> int:
    model = load_model(args.file)
    secrets = find_secrets(model)
    if secrets:  # refuse before doing anything else
        raise _CliError(str(SecretFoundError(secrets)))
    try:
        viewer = load_viewer(args.viewer)
    except FileNotFoundError as e:
        raise _CliError(str(e)) from e
    if viewer is None:
        print("amn: viewer bundle (packages/js/dist/amn.js) not found, pass it with --viewer; using the built-in text view",
              file=sys.stderr)
    try:
        page = build_page(model, viewer_js=viewer, title=args.title, summary=args.summary,
                          collapsed=is_collapsed(args, model))
    except SecretFoundError as e:
        raise _CliError(str(e)) from e
    _write(args.output, page)
    if args.output and args.output != "-":
        print(f"amn: wrote {args.output}", file=sys.stderr)
    return 0


def cmd_import(args: argparse.Namespace) -> int:
    from .oas import from_open_agent_spec, OasImportError
    try:
        model = from_open_agent_spec(_read(args.file))
    except (OasImportError, ValueError) as e:
        raise _CliError(f"cannot import {args.file}: {e}") from e
    _write(args.output, _dump(model))
    return 0


def build_arg_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="amn", description="AMN (Agent Modelling Notation) tools")
    sub = p.add_subparsers(dest="command", metavar="COMMAND")
    sub.required = True

    sp = sub.add_parser("parse", help="parse AMN text to JSON")
    sp.add_argument("file", help="AMN text file ('-' for stdin)")
    sp.add_argument("-o", "--output", help="write the JSON here instead of stdout")
    sp.set_defaults(func=cmd_parse)

    sp = sub.add_parser("print", help="print a JSON model as AMN text")
    sp.add_argument("file", help="JSON model file ('-' for stdin)")
    sp.add_argument("-o", "--output", help="write the text here instead of stdout")
    sp.set_defaults(func=cmd_print)

    sp = sub.add_parser("fmt", help="reformat AMN text canonically")
    sp.add_argument("file", help="AMN text file ('-' for stdin)")
    sp.add_argument("-o", "--output", help="write the text here instead of stdout")
    sp.add_argument("-w", "--write", action="store_true", help="rewrite the file in place")
    sp.set_defaults(func=cmd_fmt)

    sp = sub.add_parser("lint", help="check the AMN lint rules (exit 1 on errors)")
    sp.add_argument("file", help="AMN text or JSON file ('-' for stdin)")
    sp.add_argument("--json", action="store_true", help="print findings as JSON")
    sp.set_defaults(func=cmd_lint)

    sp = sub.add_parser("page", help="build a self-contained HTML page")
    sp.add_argument("file", help="AMN text or JSON file ('-' for stdin)")
    sp.add_argument("-o", "--output", default="report.html", help="output HTML file (default report.html, '-' for stdout)")
    sp.add_argument("--viewer", help="path to the viewer bundle (default packages/js/dist/amn.js)")
    add_view_option(sp)
    sp.add_argument("--title", help="page title (default meta.title)")
    sp.add_argument("--summary", help="one-paragraph summary shown under the title")
    sp.set_defaults(func=cmd_page)

    sp = sub.add_parser("import", help="convert another format into an AMN JSON model")
    sp.add_argument("format", choices=["oas"], help="oas: Open Agent Spec (Agent Spec) JSON")
    sp.add_argument("file", help="input file ('-' for stdin)")
    sp.add_argument("-o", "--output", help="write the JSON here instead of stdout")
    sp.set_defaults(func=cmd_import)
    return p


def main(argv: Optional[List[str]] = None) -> int:
    args = build_arg_parser().parse_args(argv)
    try:
        return args.func(args)
    except _CliError as e:
        print(f"amn: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":  # pragma: no cover
    sys.exit(main())
