"""Build a self-contained HTML page for an AMN model (the document-my-process report).

The page inlines the viewer bundle (``packages/js/dist/amn.js``, which defines
the ``<amn-viewer>`` custom element) and the model JSON. Without a bundle it
falls back to a small built-in view: the model's text form and a JSON download
link, so the page still works.

Before anything is written, every string in the model is checked against
common secret patterns; :func:`build_page` raises :class:`SecretFoundError`
rather than inline a secret.
"""

from __future__ import annotations

import datetime as _dt
import html
import json
import os
import re
import urllib.parse
from pathlib import Path
from typing import Any, Dict, Iterator, List, Optional, Pattern, Tuple, Union

from .catalogue import AMN_NAME, SITE_URL

__all__ = [
    "SECRET_PATTERNS",
    "SecretFoundError",
    "build_page",
    "find_secrets",
    "find_viewer_bundle",
    "load_viewer",
]

# ----------------------------------------------------------------------
# secret detection
# ----------------------------------------------------------------------

_PLACEHOLDER = re.compile(r"^(?:<[^>]*>|\*+|x+|\$\{[^}]*\}|\{\{[^}]*\}\}|\[?redacted\]?|changeme)$", re.I)

SECRET_PATTERNS: List[Tuple[str, Pattern[str]]] = [
    ("aws-access-key", re.compile(r"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b")),
    ("github-token", re.compile(r"\bgh[pousr]_[A-Za-z0-9]{20,}")),
    ("github-pat", re.compile(r"\bgithub_pat_[A-Za-z0-9_]{20,}")),
    ("slack-token", re.compile(r"\bxox[abpr]-[A-Za-z0-9-]{10,}")),
    ("anthropic-key", re.compile(r"\bsk-ant-(?=[A-Za-z_-]*\d)[A-Za-z0-9_-]{20,}")),
    ("openai-key", re.compile(r"\bsk-(?!ant-)(?:proj-|live-|test-)?(?=[A-Za-z_-]*\d)[A-Za-z0-9_-]{20,}")),
    ("private-key", re.compile(r"-----BEGIN (?:[A-Z0-9]+ )*PRIVATE KEY-----")),
    ("google-api-key", re.compile(r"\bAIza[0-9A-Za-z_-]{35}")),
    ("stripe-key", re.compile(r"\b[sr]k_(?:live|test)_[A-Za-z0-9]{16,}")),
    ("gitlab-token", re.compile(r"\bglpat-[A-Za-z0-9_-]{20,}")),
    ("npm-token", re.compile(r"\bnpm_[A-Za-z0-9]{36}\b")),
    ("jwt", re.compile(r"\beyJ[A-Za-z0-9_-]{5,}\.eyJ[A-Za-z0-9_-]{5,}\.[A-Za-z0-9_-]*")),
    ("bearer-token", re.compile(r"\b[Bb]earer\s+[A-Za-z0-9\-._~+/]{20,}=*")),
    ("password-assignment", re.compile(
        r"(?i)\b(?:password|passwd|pwd|secret|client_secret|token|access_token|api[_-]?key)"
        r"\s*[=:]\s*[\"']?([^\s\"',;]{8,})")),
]


class SecretFoundError(ValueError):
    """Raised by :func:`build_page` when the model contains a likely secret.

    ``findings`` is a list of ``(path, pattern_name)``; the secret itself is
    never included in the message.
    """

    def __init__(self, findings: List[Tuple[str, str]]):
        self.findings = findings
        listed = ", ".join(f"{path} ({name})" for path, name in findings[:10])
        more = f" and {len(findings) - 10} more" if len(findings) > 10 else ""
        super().__init__(
            f"refusing to build the page: the model contains what looks like a secret at {listed}{more}. "
            "Redact it and try again.")


def _walk_strings(value: Any, path: str) -> Iterator[Tuple[str, str]]:
    if isinstance(value, str):
        yield path, value
    elif isinstance(value, dict):
        for k, v in value.items():
            key = str(k)
            yield f"{path}.{key}" if path else key, key
            yield from _walk_strings(v, f"{path}.{key}" if path else key)
    elif isinstance(value, (list, tuple)):
        for i, v in enumerate(value):
            yield from _walk_strings(v, f"{path}[{i}]")


def find_secrets(model: Any) -> List[Tuple[str, str]]:
    """Return ``(path, pattern_name)`` for every string that looks like a secret.

    ``path`` is like ``elements[3].description``.
    """
    found: List[Tuple[str, str]] = []
    for path, text in _walk_strings(model, ""):
        for name, pattern in SECRET_PATTERNS:
            for m in pattern.finditer(text):
                if name == "password-assignment" and _PLACEHOLDER.match(m.group(1)):
                    continue
                found.append((path, name))
                break
    # de-duplicate, keep order
    seen = set()
    out = []
    for item in found:
        if item not in seen:
            seen.add(item)
            out.append(item)
    return out


# ----------------------------------------------------------------------
# viewer bundle
# ----------------------------------------------------------------------

def find_viewer_bundle(start: Optional[Union[str, Path]] = None) -> Optional[Path]:
    """Look for ``packages/js/dist/amn.js`` next to this package, or above ``start`` when given.

    The current directory is not searched: the page runs this file, so it must
    not come from whatever folder the command happens to run in.
    """
    candidates: List[Path] = []
    env = os.environ.get("AMN_VIEWER_JS")
    if env:
        candidates.append(Path(env))
    here = Path(__file__).resolve()
    # packages/python/amn/page.py -> packages/js/dist/amn.js
    candidates.append(here.parent.parent.parent / "js" / "dist" / "amn.js")
    if start is not None:
        base = Path(start).resolve()
        for d in [base, *base.parents]:
            candidates.append(d / "packages" / "js" / "dist" / "amn.js")
    for c in candidates:
        if c.is_file():
            return c
    return None


def load_viewer(path: Optional[Union[str, Path]] = None) -> Optional[str]:
    """Read the viewer bundle from ``path`` (or the default location); None if absent."""
    if path is not None:
        p = Path(path)
        if not p.is_file():
            raise FileNotFoundError(f"viewer bundle not found: {p}")
        return p.read_text(encoding="utf-8")
    found = find_viewer_bundle()
    return found.read_text(encoding="utf-8") if found else None


# ----------------------------------------------------------------------
# page
# ----------------------------------------------------------------------

_STYLE = """
:root { color-scheme: light dark; --fg: #111; --bg: #fff; --muted: #555; --line: #ddd; --accent: #b8f5d0; }
@media (prefers-color-scheme: dark) { :root { --fg: #f2f2f2; --bg: #111; --muted: #aaa; --line: #333; } }
* { box-sizing: border-box; }
body { margin: 0; font: 16px/1.5 system-ui, -apple-system, "Segoe UI", Roboto, sans-serif; color: var(--fg); background: var(--bg); }
header { padding: 24px 32px 16px; border-bottom: 1px solid var(--line); }
header h1 { margin: 0 0 4px; font-size: 1.6rem; font-weight: 650; }
header h1::after { content: ""; display: block; width: 48px; height: 4px; margin-top: 8px; background: var(--accent); }
.summary { max-width: 72ch; margin: 12px 0 0; }
.meta { margin: 8px 0 0; color: var(--muted); font-size: .875rem; }
main { padding: 16px 32px 32px; }
amn-viewer { display: block; min-height: 70vh; border: 1px solid var(--line); }
pre.amn-text { margin: 0; padding: 16px; overflow: auto; border: 1px solid var(--line); background: transparent;
  font: 13px/1.45 ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; }
a.download { display: inline-block; margin: 12px 0; padding: 6px 12px; color: #111; background: var(--accent);
  border-radius: 4px; text-decoration: none; font-weight: 600; }
footer { padding: 0 32px 24px; color: var(--muted); font-size: .8rem; }
footer a { color: inherit; }
""".strip()


def _json_script_safe(model_json: str) -> str:
    """JSON text safe inside <script>: every ``</`` becomes ``<\\/`` (a valid JSON escape)."""
    return model_json.replace("</", "<\\/").replace("<!--", "\\u003c!--")


def _js_script_safe(code: str) -> str:
    """JavaScript safe inside <script>.

    Only ``</script`` can end the element early, so only that is escaped: a
    blanket ``</`` rewrite would corrupt regular expressions such as ``/</g``.
    """
    return re.sub(r"</(script)", r"<\\/\1", code, flags=re.I)


# Past any of these the collapsed view is usually easier to read (BIG in packages/js/src/render/collapse.js).
_BIG = {"elements": 30, "skills": 4, "subagents": 4}


def big_reason(model: Dict[str, Any]) -> str:
    """Why a model counts as big, in words, or '' when it does not."""
    els = [e for e in model.get("elements") or [] if isinstance(e, dict)]
    agents = {e.get("id") for e in els if e.get("kind") == "agent"}
    counts = {
        "elements": len(els),
        "skills": sum(e.get("kind") == "skill" for e in els),
        "subagents": len({c.get("to") for c in model.get("connectors") or []
                          if isinstance(c, dict) and c.get("kind") == "delegate"} & agents),
    }
    return next((f"{n} {what}" for what, n in counts.items() if n > _BIG[what]), "")


def build_page(model: Dict[str, Any], *, viewer_js: Optional[str] = None,
               title: Optional[str] = None, summary: Optional[str] = None,
               date: Optional[str] = None, collapsed: bool = False) -> str:
    """Return one self-contained HTML document showing ``model``.

    ``viewer_js`` is the source of the viewer bundle that defines
    ``<amn-viewer>``. When it is ``None`` or empty the page uses a built-in
    fallback (text form plus a JSON download link).

    ``collapsed`` opens the page in the collapsed view, where each agent lists
    its tools, skills and own stores inside its box. A button switches views.

    Raises :class:`SecretFoundError` if any string in the model (or the title
    and summary) looks like a secret.
    """
    secrets = find_secrets(model)
    secrets += [(n, p) for n, v in (("title", title), ("summary", summary)) if v
                for _, p in find_secrets(v)]
    if secrets:
        raise SecretFoundError(secrets)

    meta = model.get("meta") if isinstance(model.get("meta"), dict) else {}
    page_title = title or meta.get("title") or "AMN diagram"
    page_summary = summary if summary is not None else meta.get("description")
    day = date or meta.get("created") or _dt.date.today().isoformat()
    meta_bits = [html.escape(str(day))]
    if meta.get("model"):
        meta_bits.append("model: " + html.escape(str(meta["model"])))
    if meta.get("generatedBy"):
        meta_bits.append("generated by " + html.escape(str(meta["generatedBy"])))

    model_json = json.dumps(model, ensure_ascii=False, indent=2)
    safe_json = _json_script_safe(model_json)
    parts = [
        "<!DOCTYPE html>",
        '<html lang="en">',
        "<head>",
        '<meta charset="utf-8">',
        '<meta name="viewport" content="width=device-width, initial-scale=1">',
        '<meta name="generator" content="amn-notation (Python)">',
        f"<title>{html.escape(str(page_title))}</title>",
        f"<style>\n{_STYLE}\n</style>",
        "</head>",
        "<body>",
        "<header>",
        f"<h1>{html.escape(str(page_title))}</h1>",
    ]
    if page_summary:
        parts.append(f'<p class="summary">{html.escape(str(page_summary))}</p>')
    parts += [
        f'<p class="meta">{" · ".join(meta_bits)}</p>',
        "</header>",
        "<main>",
        f'<script type="application/json" id="amn-model">{safe_json}</script>',
    ]
    if viewer_js:
        parts += [
            f'<amn-viewer src="#amn-model"{" collapsed" if collapsed else ""}></amn-viewer>',
            f"<script>\n{_js_script_safe(viewer_js)}\n</script>",
            "<script>\n(function () {\n"
            "  var el = document.querySelector('amn-viewer');\n"
            "  var data = document.getElementById('amn-model');\n"
            "  if (el && data) { try { el.model = JSON.parse(data.textContent); } catch (e) { console.error(e); } }\n"
            "})();\n</script>",
        ]
    else:
        from .printer import print_text  # local import: printer is optional for callers

        try:
            text = print_text(model)
        except Exception:  # never fail the page because of the text form
            text = model_json
        href = "data:application/json;charset=utf-8," + urllib.parse.quote(model_json)
        filename = re.sub(r"[^A-Za-z0-9_-]+", "-", str(page_title)).strip("-").lower() or "model"
        parts += [
            f'<a class="download" href="{html.escape(href)}" download="{html.escape(filename)}.amn.json">'
            "Download the JSON model</a>",
            f'<pre class="amn-text">{html.escape(text)}</pre>',
        ]
    parts += [
        "</main>",
        f'<footer>Made with <a href="{SITE_URL}">{AMN_NAME}</a>.</footer>',
        "</body>",
        "</html>",
    ]
    return "\n".join(parts) + "\n"
