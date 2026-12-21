#!/usr/bin/env python3
"""Differential test: the Python implementation against the JavaScript one.

    python3 packages/python/scripts/diff_js.py [-n COUNT] [--seed S] [--keep DIR] [-v]

Generates COUNT (default 300) random but valid AMN texts from a small grammar
that covers every construct of the text syntax (models blocks, multi-element
declarations, clauses and continuation lines, typed and untyped refs, tools,
containers, events, flow statements with fan-outs and labels, inline
declarations, forward references, profiles and run steps), adds every
conformance input, and runs each through both implementations:

* ``parse``: Python ``amn.parse`` versus ``node packages/js/src/cli.js parse FILE``
  (models compared as deep-equal JSON; a syntax error on both sides is a match);
* ``lint``: Python ``amn.lint`` versus ``node packages/js/src/cli.js lint FILE --json``
  (findings compared without ``message`` and with repeated identical entries
  removed, as conformance/README.md describes).

Differences are printed with the input text. Exit status 1 when any differ.
Needs ``node`` on PATH.
"""

from __future__ import annotations

import argparse
import json
import os
import random
import shutil
import subprocess
import sys
import tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from typing import Any, Dict, List, Optional, Tuple

HERE = Path(__file__).resolve()
PACKAGE_ROOT = HERE.parent.parent
REPO_ROOT = PACKAGE_ROOT.parent.parent
JS_CLI = REPO_ROOT / "packages" / "js" / "src" / "cli.js"
sys.path.insert(0, str(PACKAGE_ROOT))

from amn import AmnSyntaxError, lint, parse  # noqa: E402


# ---------------------------------------------------------------------------
# Random AMN generator
# ---------------------------------------------------------------------------

PLAIN = ["agent", "orchestrator", "subagent", "human", "system", "tool", "skill", "exec",
         "retrieval", "modelcall", "prompt", "fewshot", "memory", "knowledge", "artifact",
         "decision", "parallel", "guardrail", "approval", "evaluator"]
REASONING = ["agent", "orchestrator", "subagent", "evaluator", "modelcall"]
ACTORS = ["agent", "orchestrator", "subagent", "human", "system"]
CONTEXT = ["prompt", "fewshot", "memory", "knowledge", "artifact"]
REF_KINDS = ["prompt", "fewshot", "memory", "knowledge", "artifact", "skill", "tool"]
STARTS = ["human", "a2a", "mcp", "parent", "schedule", "event", "api", "webhook", "spawn"]
WAITS = ["human", "a2a", "timer"]
OUTCOMES = ["returned", "artifact", "handoff", "escalated", "failed", "silent", "result"]
ENVS = ["developer-machine", "sandbox", "vendor-hosted", "self-hosted", "client-device", "client"]
ARROWS = ["->", "->", "->", "=>", "=>>", "<=", "~>", "..>", "-->"]
WORDS = ["alpha", "beta", "gamma", "delta", "ops", "core", "edge", "data", "web", "fast"]
LABEL_TEXT = ["ok", "approved", "rejected", "timed out", "fetch diff", "retry later",
              "deny", "send it", "user-facing reply"]


class Gen:
    def __init__(self, rng: random.Random):
        self.r = rng
        self.n = 0
        self.ids: List[Tuple[str, str]] = []   # (id, keyword) declared or ref-created
        self.models: List[str] = []
        self.forward: List[str] = []           # ids used before their declaration
        self.lines: List[str] = []
        self.depth = 0

    def fresh(self, base: Optional[str] = None) -> str:
        self.n += 1
        return f"{base or self.r.choice(WORDS)}{self.n}"

    def label(self) -> str:
        if self.r.random() < 0.5:
            return ""
        text = self.r.choice(["Main agent", "Ask the user", 'Quote \\"x\\"', "Store; db", "Plan # 1", "Café"])
        return f' "{text}"'

    def attr(self) -> str:
        key = self.r.choice(["max-turns", "owner", "scope", "budget", "custom-key", "flag", "ratio", "tags"])
        val = self.r.choice(["5", "true", "false", "x-y", '"quoted value"', "a,b", "1.5", "-3", "user"])
        return f"{key}={val}"

    def emit(self, line: str) -> None:
        self.lines.append("  " * self.depth + line)

    def any_id(self) -> str:
        if self.ids and self.r.random() < 0.9:
            return self.r.choice(self.ids)[0]
        # forward reference: declared later
        id_ = self.fresh("fwd")
        self.forward.append(id_)
        return id_

    # -- pieces -------------------------------------------------------------
    def clauses(self, kw: str, allow_cont: bool = True) -> str:
        parts: List[str] = []
        cont: List[str] = []
        if kw in REASONING and self.models and self.r.random() < 0.7:
            ms = self.r.sample(self.models, k=min(len(self.models), self.r.choice([1, 1, 2])))
            parts.append("on " + ", ".join(ms))
        if kw in ACTORS + REASONING:
            for clause in ("reads", "writes", "readwrites", "produces"):
                if self.r.random() < 0.25:
                    refs = []
                    for _ in range(self.r.choice([1, 1, 2])):
                        if self.r.random() < 0.75:
                            k = "artifact" if clause == "produces" else self.r.choice(REF_KINDS if clause == "reads" else CONTEXT)
                            rid = self.fresh("ctx")
                            refs.append(f"{k}:{rid}")
                            self.ids.append((rid, k))
                        else:
                            refs.append(self.any_id())
                    text = f"{clause} " + ", ".join(refs)
                    if self.r.random() < 0.3:
                        text += " " + self.attr()
                    (cont if allow_cont and self.r.random() < 0.4 else parts).append(text)
        if self.r.random() < 0.3:
            parts.append(self.attr())
        if kw in ACTORS + ["parallel"] and self.r.random() < 0.15:
            loop = self.r.choice(["loop", "loop max=3", 'loop until="done" max=5'])
            parts.append(loop)
            if self.r.random() < 0.3:
                parts.append(self.attr())
        out = (" " + " ".join(parts)) if parts else ""
        for c in cont:
            out += "\n" + "  " * (self.depth + 1) + c
        return out

    def declaration(self) -> None:
        kw = self.r.choice(PLAIN)
        n = self.r.choice([1, 1, 1, 2, 3])
        names = []
        for _ in range(n):
            if self.forward and self.r.random() < 0.3:
                id_ = self.forward.pop(0)
            else:
                id_ = self.fresh()
            names.append(id_ + self.label())
            self.ids.append((id_, kw))
        extra = ""
        if kw == "tool" and self.r.random() < 0.8:
            extra = " side=" + self.r.choice(["read", "write", "irreversible"])
        if kw == "approval" and self.r.random() < 0.3:
            extra += " timeout=1h"
        self.emit(f"{kw} " + ", ".join(names) + extra + self.clauses(kw))

    def mcp(self) -> None:
        id_ = self.fresh("srv")
        tools = []
        for _ in range(self.r.choice([1, 2, 3])):
            t = self.fresh("t")
            side = self.r.choice(["", "(read)", "(write)", "(irreversible)"])
            tools.append(t + side)
            self.ids.append((f"{id_}.{t}", "tool"))
        self.ids.append((id_, "mcp"))
        tail = " " + self.attr() if self.r.random() < 0.3 else ""
        if self.r.random() < 0.3:
            self.emit(f"mcp {id_}{self.label()}{tail}")
            self.emit("  tools " + ", ".join(tools))
        else:
            self.emit(f"mcp {id_}{self.label()} tools " + ", ".join(tools) + tail)

    def models_block(self) -> None:
        lines = []
        for _ in range(self.r.choice([1, 2, 3])):
            m = self.fresh("m")
            lines.append(f"model {m}{self.label()}" + (" provider=acme" if self.r.random() < 0.3 else ""))
            self.models.append(m)
            self.ids.append((m, "model"))
        if self.r.random() < 0.3:
            r_ = self.fresh("router")
            lines.append(f"router {r_} strategy=fallback on " + ", ".join(self.models[-2:]))
            self.models.append(r_)
            self.ids.append((r_, "router"))
        if self.r.random() < 0.4:
            self.emit("models { " + "; ".join(lines) + " }")
        else:
            self.emit("models {")
            for ln in lines:
                self.emit("  " + ln)
            self.emit("}")

    def event(self) -> None:
        kind = self.r.choice(["start", "start", "wait", "error"])
        if kind == "start":
            use_id = self.r.random() < 0.5
            id_ = self.fresh("s") if use_id else None
            via = " via chat" if self.r.random() < 0.3 else ""
            self.emit(f"start {self.r.choice(STARTS)}{' ' + id_ if id_ else ''}{self.label()}{via}")
            if id_:
                self.ids.append((id_, "start"))
        elif kind == "wait":
            id_ = self.fresh("w") if self.r.random() < 0.5 else None
            self.emit(f"wait {self.r.choice(WAITS)}{' ' + id_ if id_ else ''}{self.label()}")
            if id_:
                self.ids.append((id_, "wait"))
        elif self.ids:
            id_ = self.fresh("err") if self.r.random() < 0.5 else None
            self.emit(f"error{' ' + id_ if id_ else ''}{self.label()} at {self.any_id()}")
            if id_:
                self.ids.append((id_, "error"))

    def node(self) -> str:
        p = self.r.random()
        if p < 0.12:
            kw = self.r.choice(["approval", "decision", "guardrail", "agent", "parallel"])
            id_ = self.fresh()
            self.ids.append((id_, kw))
            return f"{kw} {id_}{self.label()}" + (self.clauses(kw, allow_cont=False) if self.r.random() < 0.4 else "")
        if p < 0.2:
            return f"end {self.r.choice(OUTCOMES)}{self.label()}"
        return self.any_id()

    def flow(self) -> None:
        if not self.ids:
            return
        parts = [", ".join(self.node() for _ in range(self.r.choice([1, 1, 2])))]
        for _ in range(self.r.choice([1, 1, 2, 3])):
            arrow = self.r.choice(ARROWS)
            if self.r.random() < 0.15:
                arrow += self.r.choice(["[3]", "[*, async]", "[2, parallel]", "[*]"])
            parts.append(arrow)
            parts.append(", ".join(self.node() for _ in range(self.r.choice([1, 1, 2]))))
        line = " ".join(parts)
        if self.r.random() < 0.35:
            lab = self.r.choice(LABEL_TEXT)
            style = self.r.random()
            if style < 0.2:
                line += f' : "{lab}; quoted"'
            elif style < 0.4:
                line += f" : {lab} # trailing comment"
            else:
                line += f" : {lab}"
        self.emit(line)

    def step(self) -> None:
        if not self.ids:
            return
        a = self.any_id()
        if self.r.random() < 0.5:
            line = f"step {a} {self.r.choice(ARROWS)} {self.any_id()}"
        else:
            line = f"step {a}"
        if self.r.random() < 0.6:
            line += ' "Did a thing"'
        if self.r.random() < 0.5:
            line += " durationMs=120 tokens=40 status=" + self.r.choice(["ok", "error"])
        self.emit(line)

    def container(self, budget: int) -> None:
        kw = self.r.choice(["env", "boundary", "boundary", "group", "window"])
        if kw == "env":
            head = f"env {self.r.choice(ENVS)} {self.fresh('env')}"
        elif kw == "boundary":
            bid = self.r.choice(["internal", "third-party", "untrusted", self.fresh("zone")])
            head = f"boundary {bid}"
        elif kw == "group":
            head = f"group {self.fresh('grp')}"
        else:
            head = f"window {self.fresh('win')}" + (" budget=8000" if self.r.random() < 0.5 else "")
        head += self.label()
        self.emit(head + " {")
        self.depth += 1
        self.body(budget)
        self.depth -= 1
        self.emit("}")

    def body(self, budget: int) -> None:
        for _ in range(budget):
            p = self.r.random()
            if p < 0.35:
                self.declaration()
            elif p < 0.45:
                self.mcp()
            elif p < 0.55:
                self.event()
            elif p < 0.8:
                self.flow()
            elif p < 0.88 and self.depth < 2:
                self.container(max(1, budget // 2))
            elif p < 0.92 and self.depth == 0:
                self.models_block()
            else:
                self.step()

    def document(self) -> str:
        view = self.r.choice(["flow", "flow", "structure", "run", "context", "deployment"])
        title = ' "Generated"' if self.r.random() < 0.7 else ""
        self.emit(f"amn {view}{title}")
        if self.r.random() < 0.15:
            self.emit('profile acme "0.1"')
            self.emit(f"acme:thing {self.fresh('p')} extends=tool side=read")
        if self.r.random() < 0.8:
            self.models_block()
        if self.r.random() < 0.6:
            self.emit(f"start {self.r.choice(STARTS)}")
            self.ids.append(("start", "start"))
        self.body(self.r.randint(4, 14))
        # declare leftover forward references so most documents are valid
        for f in self.forward:
            if self.r.random() < 0.9:
                self.emit(f"{self.r.choice(PLAIN)} {f}")
        if self.r.random() < 0.6 and self.ids:
            self.emit(f"{self.any_id()} -> end returned")
        text = "\n".join(self.lines) + "\n"
        if self.r.random() < 0.2:
            # Join some top-level lines with ';'.
            text = text.replace("\nstep ", "; step ")
        return text


def generate(count: int, seed: int) -> List[Tuple[str, str]]:
    out = []
    for i in range(count):
        g = Gen(random.Random(seed * 100003 + i))
        out.append((f"gen-{seed}-{i:04d}", g.document()))
    return out


def conformance_inputs() -> List[Tuple[str, str, str]]:
    """(name, text, suffix) for every conformance input."""
    out = []
    for folder in ("valid", "lint", "invalid"):
        for p in sorted((REPO_ROOT / "conformance" / folder).iterdir()):
            if p.suffix == ".amn" or (p.suffix == ".json" and not p.name.endswith((".lint.json", ".expected.json"))
                                      and folder == "lint"):
                out.append((f"{folder}/{p.name}", p.read_text(encoding="utf-8"), p.suffix))
    return out


# ---------------------------------------------------------------------------
# Running both sides
# ---------------------------------------------------------------------------

def norm_findings(findings: Any) -> Any:
    if not isinstance(findings, list):
        return findings
    out: List[Dict[str, Any]] = []
    for f in findings:
        g = {k: v for k, v in f.items() if k != "message"}
        if not out or out[-1] != g:
            if g not in out:
                out.append(g)
    return out


def run_python(text: str, suffix: str) -> Tuple[Any, Any]:
    try:
        model = json.loads(text) if suffix == ".json" else parse(text)
    except AmnSyntaxError:
        return "syntax-error", None
    return model, norm_findings(lint(model))


def run_js(path: str, suffix: str) -> Tuple[Any, Any]:
    if suffix == ".json":
        model: Any = json.loads(Path(path).read_text(encoding="utf-8"))
    else:
        p = subprocess.run(["node", str(JS_CLI), "parse", path], capture_output=True, text=True)
        if p.returncode != 0:
            if "syntax error" in p.stderr:
                return "syntax-error", None
            raise RuntimeError(f"js parse failed on {path}: {p.stderr}")
        model = json.loads(p.stdout)
    p = subprocess.run(["node", str(JS_CLI), "lint", path, "--json"], capture_output=True, text=True)
    if p.returncode not in (0, 1):
        raise RuntimeError(f"js lint failed on {path}: {p.stderr}")
    return model, norm_findings(json.loads(p.stdout))


def compare(name: str, text: str, suffix: str, tmp: Path) -> Optional[str]:
    path = tmp / (name.replace("/", "_") + ("" if name.endswith(suffix) else suffix))
    path.write_text(text, encoding="utf-8")
    py_model, py_lint = run_python(text, suffix)
    js_model, js_lint = run_js(str(path), suffix)
    problems = []
    if py_model != js_model:
        problems.append("model differs:\n  python: " + json.dumps(py_model, sort_keys=True)
                        + "\n  js:     " + json.dumps(js_model, sort_keys=True))
    elif py_lint != js_lint:
        problems.append("findings differ:\n  python: " + json.dumps(py_lint, sort_keys=True)
                        + "\n  js:     " + json.dumps(js_lint, sort_keys=True))
    if not problems:
        return None
    return f"=== {name}\n{text}\n" + "\n".join(problems)


def main(argv: Optional[List[str]] = None) -> int:
    ap = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    ap.add_argument("-n", "--count", type=int, default=300, help="number of generated documents")
    ap.add_argument("--seed", type=int, default=1, help="random seed")
    ap.add_argument("--keep", help="also write the generated .amn files to this directory")
    ap.add_argument("-v", "--verbose", action="store_true", help="print every difference in full")
    ap.add_argument("--max-report", type=int, default=10, help="differences to print (without -v)")
    args = ap.parse_args(argv)
    if shutil.which("node") is None:
        print("diff_js: node is not on PATH", file=sys.stderr)
        return 2

    cases = [(n, t, s) for n, t, s in conformance_inputs()]
    cases += [(n, t, ".amn") for n, t in generate(args.count, args.seed)]
    if args.keep:
        os.makedirs(args.keep, exist_ok=True)
        for n, t, s in cases:
            if n.startswith("gen-"):
                Path(args.keep, n + s).write_text(t, encoding="utf-8")

    with tempfile.TemporaryDirectory(prefix="amn-diff-") as tmpdir:
        tmp = Path(tmpdir)
        with ThreadPoolExecutor(max_workers=os.cpu_count() or 4) as pool:
            results = list(pool.map(lambda c: compare(c[0], c[1], c[2], tmp), cases))
    diffs = [r for r in results if r]
    shown = diffs if args.verbose else diffs[: args.max_report]
    for d in shown:
        print(d, end="\n\n")
    errors = sum(1 for n, t, s in cases if s == ".amn" and run_python(t, s)[0] == "syntax-error")
    print(f"{len(cases)} inputs ({len(cases) - args.count} conformance, {args.count} generated; "
          f"{errors} rejected by the parser), {len(diffs)} differ")
    return 1 if diffs else 0


if __name__ == "__main__":
    sys.exit(main())
