#!/usr/bin/env python3
"""AMN tools shared by the AMN skills. Python 3.9+, standard library only.

  python3 scripts/amn.py validate model.json            lint + skill checks; exit 1 on errors
  python3 scripts/amn.py page model.json -o report.html --summary "..."
  python3 scripts/amn.py drawio model.json -o report.drawio   editable file for draw.io and Lucid (needs Node.js)
  python3 scripts/amn.py text model.json                JSON -> AMN text
  python3 scripts/amn.py parse model.amn                AMN text -> JSON
  python3 scripts/amn.py skeleton setup|run             starter JSON model to fill in

Every command that reads a model accepts JSON or AMN text, and '-' for stdin.
The AMN library is vendored in scripts/amn_lib (synced from packages/python by
tools/sync_skill_assets.py); the viewer is assets/viewer.js.
"""

from __future__ import annotations

import argparse
import datetime as _dt
import json
import shutil
import subprocess
import sys
from pathlib import Path
from typing import Any, Dict, List, Optional

HERE = Path(__file__).resolve().parent
SKILL_DIR = HERE.parent
VIEWER = SKILL_DIR / "assets" / "viewer.js"
sys.path.insert(0, str(HERE / "amn_lib"))

from amn.cli import _CliError, add_view_option, is_collapsed, load_model  # noqa: E402  (vendored)
from amn.lint import has_errors, lint  # noqa: E402
from amn.page import SecretFoundError, build_page, find_secrets  # noqa: E402
from amn.printer import print_text  # noqa: E402

MAX_STEPS = 200


# ----------------------------------------------------------------------
# validate
# ----------------------------------------------------------------------

def _where(f: Dict[str, Any], model: Dict[str, Any]) -> str:
    if "element" in f:
        return f"element '{f['element']}'"
    if "connector" in f:
        i = f["connector"]
        try:
            c = model["connectors"][i]
            return f"connector {i} ({c.get('from')} {c.get('kind')} {c.get('to')})"
        except (KeyError, IndexError, TypeError, AttributeError):
            return f"connector {i}"
    if "step" in f:
        return f"run step {f['step'] + 1}" if isinstance(f["step"], int) else "run step"
    return "document"


def skill_checks(model: Dict[str, Any]) -> List[Dict[str, Any]]:
    """Checks this skill adds on top of the AMN linter, named like its rules."""
    out: List[Dict[str, Any]] = []
    for path, name in find_secrets(model):
        out.append({"rule": "secret", "severity": "error",
                    "message": f"{path} looks like a secret ({name}); redact it, the page builder will refuse it"})
    meta = model.get("meta") if isinstance(model.get("meta"), dict) else {}
    if not meta.get("title"):
        out.append({"rule": "page-title", "severity": "warning", "message": "meta.title is missing; the page will be called 'AMN diagram'"})
    els = [e for e in model.get("elements") or [] if isinstance(e, dict)]
    by_id = {e.get("id"): e for e in els}
    for i, c in enumerate(model.get("connectors") or []):
        if not isinstance(c, dict) or c.get("kind") != "invoke":
            continue
        src, dst = by_id.get(c.get("from")), by_id.get(c.get("to"))
        if src and dst and src.get("inferred") is True and dst.get("side") == "irreversible":
            out.append({"rule": "inferred-irreversible", "severity": "warning", "connector": i,
                        "message": f"'{src.get('id')}' is only inferred but makes an irreversible call; check it or say why"})
    run = model.get("run") if isinstance(model.get("run"), dict) else {}
    steps = run.get("steps") if isinstance(run.get("steps"), list) else []
    if len(steps) > MAX_STEPS:
        out.append({"rule": "run-size", "severity": "warning",
                    "message": f"{len(steps)} run steps (more than {MAX_STEPS}); collapse them into phases, one step per phase"})
    missing = [i + 1 for i, s in enumerate(steps) if isinstance(s, dict) and not s.get("summary")]
    if missing:
        shown = ", ".join(str(n) for n in missing[:10]) + (" ..." if len(missing) > 10 else "")
        out.append({"rule": "step-summary", "severity": "warning", "message": f"run steps without a summary: {shown}"})
    return out


def cmd_validate(args: argparse.Namespace) -> int:
    model = load_model(args.file)
    findings = lint(model) + skill_checks(model)
    if args.json:
        print(json.dumps(findings, indent=2, ensure_ascii=False))
        return 1 if has_errors(findings) else 0
    for f in findings:
        print(f"{f['rule']} {f['severity']}: {_where(f, model)}: {f['message']}")
    errors = sum(1 for f in findings if f["severity"] == "error")
    warnings = len(findings) - errors
    els = model.get("elements") if isinstance(model.get("elements"), list) else []
    cons = model.get("connectors") if isinstance(model.get("connectors"), list) else []
    run = model.get("run") if isinstance(model.get("run"), dict) else {}
    steps = run.get("steps") if isinstance(run.get("steps"), list) else []
    verdict = "FAILED" if errors else "OK"
    mode = "run report" if model.get("mode") == "run" else "diagram"
    print(f"{verdict}: {args.file}: {mode}, {len(els)} elements, {len(cons)} connectors, {len(steps)} run steps; "
          f"{errors} error(s), {warnings} warning(s)")
    if errors:
        print("Fix every error ('invalid', 'secret') before building the page. Warnings are advice.")
    return 1 if errors else 0


# ----------------------------------------------------------------------
# page
# ----------------------------------------------------------------------

def cmd_page(args: argparse.Namespace) -> int:
    model = load_model(args.file)
    secrets = find_secrets(model)
    if secrets:
        raise _CliError(str(SecretFoundError(secrets)))
    findings = lint(model)
    if has_errors(findings) and not args.allow_errors:
        raise _CliError(f"{args.file} has lint errors; run 'python3 scripts/amn.py validate {args.file}' "
                        "and fix them (or pass --allow-errors)")
    viewer_path = Path(args.viewer) if args.viewer else VIEWER
    if not viewer_path.is_file():
        raise _CliError(f"viewer not found: {viewer_path}")
    try:
        html = build_page(model, viewer_js=viewer_path.read_text(encoding="utf-8"),
                          title=args.title, summary=args.summary, date=args.date,
                          collapsed=is_collapsed(args, model))
    except SecretFoundError as e:
        raise _CliError(str(e)) from e
    if args.output == "-":
        sys.stdout.write(html)
    else:
        out = Path(args.output)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_text(html, encoding="utf-8")
        print(f"wrote {out} ({len(html) // 1024} KB)", file=sys.stderr)
    return 0


# ----------------------------------------------------------------------
# drawio
# ----------------------------------------------------------------------

# The layout lives in the viewer bundle, so this runs the bundle in Node: model on stdin, file on stdout.
_DRAWIO_JS = (
    "globalThis.window = globalThis; require(process.argv[1]);"
    "const o = JSON.parse(process.argv[2]);"
    "const m = JSON.parse(require('fs').readFileSync(0, 'utf8'));"
    "process.stdout.write(window.AMN.toDrawio(m, o));"
)


def cmd_drawio(args: argparse.Namespace) -> int:
    model = load_model(args.file)
    secrets = find_secrets(model)
    if secrets:
        raise _CliError(str(SecretFoundError(secrets)))
    if has_errors(lint(model)):
        raise _CliError(f"{args.file} has lint errors; run 'python3 scripts/amn.py validate {args.file}' and fix them")
    node = shutil.which("node")
    if not node:
        raise _CliError("the draw.io export needs Node.js, which is not installed here. Build the page instead: "
                        "its 'draw.io' button downloads the same file")
    opts: Dict[str, Any] = {"icons": args.icons, "collapsed": is_collapsed(args, model)}
    if args.run:
        opts["view"] = "run"
    r = subprocess.run([node, "-e", _DRAWIO_JS, str(VIEWER), json.dumps(opts)],
                       input=json.dumps(model).encode("utf-8"), stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if r.returncode:
        raise _CliError("the draw.io export failed: " + r.stderr.decode("utf-8", "replace").strip())
    if args.output == "-":
        sys.stdout.write(r.stdout.decode("utf-8"))
    else:
        out = Path(args.output)
        out.parent.mkdir(parents=True, exist_ok=True)
        out.write_bytes(r.stdout)
        print(f"wrote {out} ({len(r.stdout) // 1024} KB)", file=sys.stderr)
    return 0


# ----------------------------------------------------------------------
# text / parse
# ----------------------------------------------------------------------

def _emit(out: Optional[str], content: str) -> None:
    if out and out != "-":
        Path(out).write_text(content, encoding="utf-8")
    else:
        sys.stdout.write(content)


def cmd_text(args: argparse.Namespace) -> int:
    _emit(args.output, print_text(load_model(args.file)))
    return 0


def cmd_parse(args: argparse.Namespace) -> int:
    _emit(args.output, json.dumps(load_model(args.file), indent=2, ensure_ascii=False) + "\n")
    return 0


# ----------------------------------------------------------------------
# skeleton
# ----------------------------------------------------------------------

def skeleton(which: str) -> Dict[str, Any]:
    """A starter model. Rename, delete and add elements to match what you observed."""
    today = _dt.date.today().isoformat()
    elements: List[Dict[str, Any]] = [
        {"id": "main", "kind": "model", "label": "Your model", "provider": "vendor",
         "hosting": "vendor-api", "description": "The model you run on, as named in your context"},
        {"id": "start", "kind": "start", "label": "User asks", "trigger": "human", "channel": "cli"},
        {"id": "box", "kind": "environment", "label": "Developer machine", "env": "developer-machine",
         "description": "Where you run: developer-machine, sandbox, vendor-hosted, self-hosted or client-device"},
        {"id": "me", "kind": "agent", "label": "Coding agent", "in": "box", "model": "main",
         "gets": "What you started with", "does": "The judgement you make, in a few words",
         "description": "You. One sentence on your role"},
        {"id": "sys", "kind": "prompt", "label": "System prompt", "in": "box",
         "description": "Summarised, never pasted"},
        {"id": "project-memory", "kind": "store", "label": "Project instructions file", "scope": "project",
         "type": "memory", "in": "box"},
        {"id": "skill-1", "kind": "skill", "label": "A skill you loaded", "in": "box"},
        {"id": "shell", "kind": "tool", "label": "Shell", "type": "code", "side": "write", "provider": "builtin", "in": "box"},
        {"id": "edit", "kind": "tool", "label": "Edit file", "side": "write", "provider": "builtin", "in": "box",
         "description": "provider: builtin (part of your harness), api (with system), or custom"},
        {"id": "hook-1", "kind": "hook", "label": "A hook your harness runs", "attachedTo": "me", "event": "pre-tool",
         "effect": "block", "in": "box", "inferred": True,
         "description": "Deterministic script at a lifecycle point. Delete if you have none"},
        {"id": "third-party", "kind": "environment", "label": "Third-party services", "trust": "third-party"},
        {"id": "srv", "kind": "mcp-server", "label": "An MCP server", "transport": "http", "in": "third-party"},
        {"id": "srv.search", "kind": "tool", "label": "search", "side": "read", "server": "srv", "in": "third-party"},
        {"id": "helper", "kind": "agent", "label": "A helper agent you delegated to", "in": "box", "model": "main",
         "does": "What it decided or worked out", "gives": "What it handed back",
         "inferred": True, "description": "Mark inferred: true for anything you did not observe directly"},
    ]
    connectors: List[Dict[str, Any]] = [
        {"from": "sys", "to": "me", "kind": "read"},
        {"from": "project-memory", "to": "me", "kind": "read"},
        {"from": "skill-1", "to": "me", "kind": "read"},
        {"from": "start", "to": "me", "kind": "sequence"},
        {"from": "me", "to": "shell", "kind": "invoke"},
        {"from": "me", "to": "edit", "kind": "invoke"},
        {"from": "me", "to": "srv.search", "kind": "invoke"},
        {"from": "me", "to": "helper", "kind": "delegate", "label": "subtask"},
    ]
    model: Dict[str, Any] = {
        "amn": "0.2",
        "meta": {"title": "My setup", "description": "One paragraph: what this agent is and where it runs.",
                 "generatedBy": "agent", "created": today, "model": "Your model"},
        "elements": elements,
        "connectors": connectors,
    }
    elements.append({"id": "result", "kind": "artifact", "label": "Result", "format": "patch", "in": "box"})
    elements.append({"id": "end-returned", "kind": "end", "label": "Result returned", "outcome": "returned",
                     "gives": "What the user received"})
    connectors.append({"from": "me", "to": "result", "kind": "write"})
    connectors.append({"from": "me", "to": "end-returned", "kind": "sequence"})
    if which == "run":
        model["mode"] = "run"
        model["meta"]["title"] = "How I did the task"
        model["meta"]["description"] = "One paragraph: what was asked, what you did, what came out."
        model["run"] = {"steps": [
            {"n": 1, "from": "start", "to": "me", "kind": "sequence", "summary": "Received the request", "phase": "Understand"},
            {"n": 2, "from": "me", "to": "srv.search", "kind": "invoke", "summary": "Searched for the relevant code",
             "durationMs": 900, "status": "ok", "phase": "Understand"},
            {"n": 3, "from": "me", "to": "helper", "kind": "delegate", "summary": "Delegated a subtask",
             "status": "ok", "phase": "Change"},
            {"n": 4, "from": "me", "to": "edit", "kind": "invoke", "summary": "Edited one file", "status": "ok", "phase": "Change"},
            {"n": 5, "from": "me", "to": "shell", "kind": "invoke", "summary": "Ran the tests: all passed",
             "durationMs": 12000, "status": "ok", "phase": "Verify"},
            {"n": 6, "from": "me", "to": "end-returned", "kind": "sequence", "summary": "Reported the result", "phase": "Deliver"},
        ]}
    return model


def cmd_skeleton(args: argparse.Namespace) -> int:
    _emit(args.output, json.dumps(skeleton(args.which), indent=2, ensure_ascii=False) + "\n")
    if args.output and args.output != "-":
        print(f"wrote {args.output}; now rename, delete and add elements to match what you observed",
              file=sys.stderr)
    return 0


# ----------------------------------------------------------------------

def build_parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="amn.py", description="AMN tools shared by the AMN skills")
    sub = p.add_subparsers(dest="command", metavar="COMMAND")
    sub.required = True

    sp = sub.add_parser("validate", help="AMN lint plus skill checks (secrets, title, inferred irreversible calls, run size); exit 1 on errors")
    sp.add_argument("file", help="model as .json or .amn ('-' for stdin)")
    sp.add_argument("--json", action="store_true", help="print findings as JSON")
    sp.set_defaults(func=cmd_validate)

    sp = sub.add_parser("page", help="build one offline HTML page (refuses secrets)")
    sp.add_argument("file", help="model as .json or .amn ('-' for stdin)")
    sp.add_argument("-o", "--output", default="report.html", help="output file (default report.html, '-' for stdout)")
    add_view_option(sp)
    sp.add_argument("--title", help="page title (default meta.title)")
    sp.add_argument("--summary", help="one paragraph shown under the title (default meta.description)")
    sp.add_argument("--date", help="date shown on the page (default meta.created, else today)")
    sp.add_argument("--viewer", help="viewer bundle (default assets/viewer.js)")
    sp.add_argument("--allow-errors", action="store_true", help="build even when the model has lint errors")
    sp.set_defaults(func=cmd_page)

    sp = sub.add_parser("drawio", help="export an editable .drawio file for draw.io and Lucid (needs Node.js; refuses secrets)")
    sp.add_argument("file", help="model as .json or .amn ('-' for stdin)")
    sp.add_argument("-o", "--output", default="report.drawio", help="output file (default report.drawio, '-' for stdout)")
    add_view_option(sp)
    sp.add_argument("--run", action="store_true", help="number the lines with the recorded run steps")
    sp.add_argument("--icons", choices=["shape", "image"], default="shape",
                    help="'image' embeds the icons as pictures, for apps that lose the default ones")
    sp.set_defaults(func=cmd_drawio)

    sp = sub.add_parser("text", help="JSON model -> AMN text")
    sp.add_argument("file")
    sp.add_argument("-o", "--output")
    sp.set_defaults(func=cmd_text)

    sp = sub.add_parser("parse", help="AMN text -> JSON model")
    sp.add_argument("file")
    sp.add_argument("-o", "--output")
    sp.set_defaults(func=cmd_parse)

    sp = sub.add_parser("skeleton", help="print a starter JSON model")
    sp.add_argument("which", choices=["setup", "run"], help="'setup' for your setup, 'run' for a run report")
    sp.add_argument("-o", "--output")
    sp.set_defaults(func=cmd_skeleton)
    return p


def main(argv: Optional[List[str]] = None) -> int:
    args = build_parser().parse_args(argv)
    try:
        return args.func(args)
    except _CliError as e:
        print(f"amn: {e}", file=sys.stderr)
        return 1


if __name__ == "__main__":
    sys.exit(main())
