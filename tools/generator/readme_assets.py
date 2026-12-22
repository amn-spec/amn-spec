"""Build the images used by the repository README.

    python3 tools/generator/readme_assets.py

Reads the icon SVGs in icons/ and writes light and dark versions of the
banner, the symbol sheet and the connector legend to docs/assets/.
No dependencies beyond the Python standard library.
"""
import os
import re

ROOT = os.path.normpath(os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", ".."))
ICONS = os.path.join(ROOT, "icons")
OUT = os.path.join(ROOT, "docs", "assets")
FONT = "-apple-system,BlinkMacSystemFont,'Segoe UI','Noto Sans',Helvetica,Arial,sans-serif"
MONO = "ui-monospace,SFMono-Regular,'SF Mono',Menlo,Consolas,monospace"

THEMES = {
    "light": dict(bg="#ffffff", fg="#111111", muted="#57606a", line="#d0d7de", card="#f6f8fa", accent="#b8f5d0", accent_fg="#0b0b0b"),
    "dark": dict(bg="#0d1117", fg="#e6edf3", muted="#9198a1", line="#30363d", card="#161b22", accent="#b8f5d0", accent_fg="#0b0b0b"),
}


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


_cache = {}


def icon(name, x, y, size, color, prefix):
    """Inline icons/amn-<name>.svg as a nested <svg> at (x, y)."""
    if name not in _cache:
        src = open(os.path.join(ICONS, f"amn-{name}.svg"), encoding="utf-8").read()
        src = re.sub(r"<metadata>.*?</metadata>", "", src, flags=re.S)
        src = re.sub(r"<title>.*?</title>", "", src, flags=re.S)
        inner = src[src.index(">") + 1: src.rindex("</svg>")]
        _cache[name] = inner
    inner = _cache[name]
    # keep mask ids unique when the same icon appears in several files or twice in one
    inner = re.sub(r'id="([^"]+)"', lambda m: f'id="{prefix}-{m.group(1)}"', inner)
    inner = re.sub(r"url\(#([^)]+)\)", lambda m: f"url(#{prefix}-{m.group(1)})", inner)
    return (f'<svg x="{x}" y="{y}" width="{size}" height="{size}" viewBox="0 0 48 48" color="{color}">'
            f"{inner}</svg>")


def doc(w, h, body, title, t):
    return (f'<svg xmlns="http://www.w3.org/2000/svg" width="{w}" height="{h}" viewBox="0 0 {w} {h}" '
            f'role="img" aria-label="{esc(title)}"><title>{esc(title)}</title>'
            f'<rect width="{w}" height="{h}" rx="12" fill="{t["bg"]}"/>{body}</svg>\n')


def save(name, svg):
    with open(os.path.join(OUT, name), "w", encoding="utf-8") as f:
        f.write(svg)


# ---------------------------------------------------------------- banner
def arrow(x1, y, x2, color):
    return (f'<line x1="{x1}" y1="{y}" x2="{x2 - 9}" y2="{y}" stroke="{color}" stroke-width="2"/>'
            f'<path d="M{x2 - 11} {y - 5}L{x2} {y}L{x2 - 11} {y + 5}Z" fill="{color}"/>')


def banner(theme):
    t = THEMES[theme]
    w, h = 1280, 400
    b = []
    # subtle dot grid on the right
    b.append(f'<defs><pattern id="g-{theme}" width="24" height="24" patternUnits="userSpaceOnUse">'
             f'<circle cx="1.5" cy="1.5" r="1.1" fill="{t["line"]}"/></pattern></defs>')
    b.append(f'<rect x="640" y="0" width="640" height="{h}" fill="url(#g-{theme})" opacity=".9"/>')
    # wordmark
    b.append(f'<text x="72" y="178" font-family="{FONT}" font-size="112" font-weight="800" '
             f'letter-spacing="-4" fill="{t["fg"]}">AMN</text>')
    b.append(f'<rect x="76" y="44" width="112" height="30" rx="15" fill="{t["accent"]}"/>'
             f'<text x="132" y="64" text-anchor="middle" font-family="{FONT}" font-size="14" font-weight="700" '
             f'fill="{t["accent_fg"]}">v0.2 draft</text>')
    b.append(f'<text x="76" y="228" font-family="{FONT}" font-size="30" font-weight="600" fill="{t["fg"]}">'
             f"Agent Modelling Notation</text>")
    b.append(f'<text x="76" y="272" font-family="{FONT}" font-size="20" fill="{t["muted"]}">'
             f"An open visual language for agentic AI systems.</text>")
    b.append(f'<text x="76" y="300" font-family="{FONT}" font-size="20" fill="{t["muted"]}">'
             f"See what runs where, on which model, and who approves.</text>")
    # mini diagram card
    cx, cy, cw, ch = 680, 52, 540, 300
    b.append(f'<rect x="{cx}" y="{cy}" width="{cw}" height="{ch}" rx="14" fill="{t["bg"]}" stroke="{t["line"]}" stroke-width="1.5"/>')
    fg, mu = t["fg"], t["muted"]
    # env container (sandbox) behind agent and tools
    ex, ey, ew, eh = 790, 112, 290, 216
    b.append(f'<rect x="{ex}" y="{ey}" width="{ew}" height="{eh}" rx="6" fill="none" stroke="{fg}" stroke-width="1.4"/>'
             f'<rect x="{ex}" y="{ey}" width="{ew}" height="5" fill="{fg}"/>'
             f'<text x="{ex + 10}" y="{ey + 22}" font-family="{FONT}" font-size="12" font-weight="600" fill="{mu}">Sandbox</text>')
    s = 56
    row = 150
    nodes = [("start-human", 706, row, "Person asks"),
             ("gate", 974, row, "Approve"),
             ("end-artifact", 1120, row, "Pull request")]
    for name, x, y, label in nodes:
        b.append(icon(name, x, y, s, fg, f"bn{theme}{name}"))
        b.append(f'<text x="{x + s / 2}" y="{y + s + 18}" text-anchor="middle" font-family="{FONT}" '
                 f'font-size="13" fill="{fg}">{esc(label)}</text>')
    # the agent as diagrams draw it, a box with its glyph and name inside, so lines can leave its lower edge
    ax, ay, aw, ah = 812, row + s / 2 - 22, 120, 44
    b.append(f'<rect x="{ax}" y="{ay}" width="{aw}" height="{ah}" rx="10" fill="{t["bg"]}" stroke="{fg}" stroke-width="2"/>')
    b.append(icon("agent", ax + 20, ay + 11, 22, fg, f"bn{theme}agent").replace('viewBox="0 0 48 48"', 'viewBox="14 14 20 20"'))
    b.append(f'<text x="{ax + 52}" y="{ay + 27}" font-family="{FONT}" font-size="14" font-weight="600" fill="{fg}">Agent</text>')
    b.append(arrow(706 + s - 2, row + s / 2, ax - 1, fg))
    b.append(arrow(ax + aw + 1, row + s / 2, 974 + 4, fg))
    b.append(arrow(974 + s - 4, row + s / 2, 1120 + 6, fg))
    # what the agent calls and reads, straight below it, inside the sandbox
    for name, x, label in [("mcp-server", 818, "MCP server"), ("skill", 888, "Skill")]:
        b.append(icon(name, x, 252, 40, fg, f"bn{theme}{name}"))
        b.append(f'<text x="{x + 20}" y="{252 + 56}" text-anchor="middle" font-family="{FONT}" '
                 f'font-size="12" fill="{mu}">{esc(label)}</text>')
    below = ay + ah + 1
    b.append(f'<path d="M838 {below}V253M833.5 246.5L838 253.5L842.5 246.5" stroke="{fg}" stroke-width="1.3" stroke-linejoin="round" fill="none"/>')
    b.append(f'<path d="M908 256V{below + 1}" stroke="{fg}" stroke-width="1.8" stroke-dasharray="0.1 4" stroke-linecap="round" fill="none"/>'
             f'<path d="M903 {below + 9}L908 {below}L913 {below + 9}" stroke="{fg}" stroke-width="1.6" stroke-linejoin="round" fill="none"/>')
    # model band
    b.append(f'<text x="{cx + 20}" y="{cy + 34}" font-family="{MONO}" font-size="12" fill="{mu}">amn</text>')
    b.append(f'<text x="{cx + cw - 20}" y="{cy + 34}" text-anchor="end" font-family="{FONT}" font-size="12" fill="{mu}">'
             f"shape says kind · line says relation</text>")
    return doc(w, h, "".join(b), "AMN, Agent Modelling Notation: an open visual language for agentic AI systems", t)


# ---------------------------------------------------------------- symbol sheet
ROWS = [
    ("Actors", "rounded rectangle · reason and decide",
     [("agent", "Agent"), ("agent-delegated", "Delegated agent"), ("human", "Human"), ("external-system", "External system")]),
    ("Capabilities", "hexagon · things an actor calls",
     [("tool", "Tool"), ("tool-code", "Tool: runs code"), ("tool-computer", "Tool: computer use"), ("mcp-server", "MCP server"), ("model-call", "Model call")]),
    ("Context", "document and cylinder · what an actor knows",
     [("prompt", "Prompt"), ("skill", "Skill"), ("store", "Store"), ("store-memory", "Agent memory"), ("store-knowledge", "Knowledge base"), ("artifact", "Artifact")]),
    ("Control", "diamond, octagon, notched block",
     [("decision", "Decision"), ("gate", "Gate: person"), ("gate-code", "Gate: code"), ("gate-model", "Gate: model"), ("hook", "Hook"), ("deterministic", "Deterministic"), ("loop", "Loop"), ("untrusted", "Untrusted input")]),
    ("Start events", "thin circle · marker says who invoked it",
     [("start-human", "Human"), ("start-a2a", "Agent (A2A)"), ("start-mcp", "MCP / tool"), ("start-spawn", "Parent spawn"), ("start-schedule", "Schedule"), ("start-webhook", "Webhook"), ("start-api", "API / SDK")]),
    ("End events", "thick circle · marker says how it ends",
     [("end-result", "Result"), ("end-artifact", "Artifact"), ("end-handoff", "Handoff"), ("end-escalated", "Escalated"), ("end-failed", "Failed"), ("end-silent", "Silent")]),
    ("Environments", "thick-top container · where it runs",
     [("env-developer-machine", "Dev machine"), ("env-sandbox", "Sandbox"), ("env-vendor-hosted", "Vendor-hosted"), ("env-self-hosted", "Self-hosted"), ("env-client-device", "Client device"), ("env-third-party", "Third party")]),
    ("Models", "slab · the model an element uses",
     [("gateway", "Gateway"), ("model", "Model")]),
]


def sheet(theme):
    t = THEMES[theme]
    w = 1280
    left, cell, s, rh, top = 48, 115, 52, 104, 96
    h = top + len(ROWS) * rh + 28
    b = [f'<text x="{left}" y="56" font-family="{FONT}" font-size="26" font-weight="700" fill="{t["fg"]}">The AMN symbol set</text>',
         f'<text x="{w - left}" y="56" text-anchor="end" font-family="{FONT}" font-size="15" fill="{t["muted"]}">'
         f"{sum(len(r[2]) for r in ROWS)} symbols · the outline names the family, the glyph names the kind</text>"]
    for i, (fam, sub, items) in enumerate(ROWS):
        y = top + i * rh
        if i % 2 == 0:
            b.append(f'<rect x="24" y="{y - 6}" width="{w - 48}" height="{rh}" rx="10" fill="{t["card"]}"/>')
        b.append(f'<text x="{left}" y="{y + 38}" font-family="{FONT}" font-size="17" font-weight="700" fill="{t["fg"]}">{esc(fam)}</text>')
        b.append(f'<text x="{left}" y="{y + 60}" font-family="{FONT}" font-size="12.5" fill="{t["muted"]}">{esc(sub)}</text>')
        for j, (name, label) in enumerate(items):
            x = 340 + j * cell
            b.append(icon(name, x + (cell - s) / 2 - 20, y + 6, s, t["fg"], f"sh{theme}{name}"))
            b.append(f'<text x="{x + cell / 2 - 20}" y="{y + s + 28}" text-anchor="middle" font-family="{FONT}" '
                     f'font-size="12.5" fill="{t["fg"]}">{esc(label)}</text>')
    return doc(w, h, "".join(b), "The AMN symbol set grouped by family", t)


# ---------------------------------------------------------------- connector legend
CONNECTORS = [
    ("Sequence", "->", "then this happens"),
    ("Delegate", "=>", "hand a task down, wait for it"),
    ("Delegate, no return", "=>>", "give control away for good"),
    ("Invoke", "~>", "call a tool, MCP tool or model"),
    ("Read / write", "..>", "tool's data, or context given"),
]


def connector(kind, x1, x2, y, c):
    L = []
    def line(dash="", sw=2, end=None):
        e = x2 if end is None else end
        d = f' stroke-dasharray="{dash}"' if dash else ""
        L.append(f'<line x1="{x1}" y1="{y}" x2="{e}" y2="{y}" stroke="{c}" stroke-width="{sw}"{d}/>')
    filled = lambda size=11: L.append(f'<path d="M{x2 - size} {y - size * .45}L{x2} {y}L{x2 - size} {y + size * .45}Z" fill="{c}"/>')
    open_ = lambda off=0: L.append(f'<path d="M{x2 - 10 - off} {y - 5}L{x2 - off} {y}L{x2 - 10 - off} {y + 5}" fill="none" stroke="{c}" stroke-width="1.8" stroke-linejoin="round" stroke-linecap="round"/>')
    if kind == "Sequence":
        line(end=x2 - 9); filled()
    elif kind == "Delegate":
        L.append(f'<circle cx="{x1 + 4}" cy="{y}" r="4" fill="none" stroke="{c}" stroke-width="1.8"/>')
        L.append(f'<line x1="{x1 + 8}" y1="{y}" x2="{x2 - 1}" y2="{y}" stroke="{c}" stroke-width="2"/>'); open_()
    elif kind == "Delegate, no return":
        line(end=x2 - 1); open_(); open_(6)
    elif kind == "Return":
        line("6 4", end=x2 - 1); open_()
    elif kind == "Invoke":
        line(sw=1.3, end=x2 - 1)
        L.append(f'<path d="M{x2 - 7} {y - 3.5}L{x2} {y}L{x2 - 7} {y + 3.5}" fill="none" stroke="{c}" stroke-width="1.4" stroke-linejoin="round"/>')
    elif kind == "Read / write":
        line("1.5 4", end=x2 - 2); L[-1] = L[-1].replace('/>', ' stroke-linecap="round"/>'); open_()
    elif kind == "Message":
        line("6 4", end=x2 - 1); open_()
        mx = (x1 + x2) / 2
        L.append(f'<rect x="{mx - 9}" y="{y - 6.5}" width="18" height="13" rx="1.5" fill="{THEME_BG}" stroke="{c}" stroke-width="1.5"/>'
                 f'<path d="M{mx - 9} {y - 6}L{mx} {y + 1}L{mx + 9} {y - 6}" fill="none" stroke="{c}" stroke-width="1.5"/>')
    elif kind == "Produces":
        line("1.5 4", end=x2 - 9); L[-1] = L[-1].replace('/>', ' stroke-linecap="round"/>'); filled()
    elif kind == "Runs on":
        line("12 6")
        L.append(f'<line x1="{x2}" y1="{y - 7}" x2="{x2}" y2="{y + 7}" stroke="{c}" stroke-width="2.4"/>')
    elif kind == "Hook attached":
        line("2 3", sw=1.6, end=x2 - 8)
        L.append(f'<rect x="{x2 - 9}" y="{y - 4.5}" width="9" height="9" fill="{c}"/>')
    return "".join(L)


THEME_BG = "#fff"


def legend(theme):
    global THEME_BG
    t = THEMES[theme]
    THEME_BG = t["bg"]
    w, cols, cw, rh, top = 1280, 3, 400, 92, 92
    h = top + -(-len(CONNECTORS) // cols) * rh + 24
    b = [f'<text x="48" y="56" font-family="{FONT}" font-size="26" font-weight="700" fill="{t["fg"]}">Four connectors, one with a no-return form</text>',
         f'<text x="{w - 48}" y="56" text-anchor="end" font-family="{FONT}" font-size="15" fill="{t["muted"]}">'
         f"line style carries the relation, the head carries direction</text>"]
    for i, (name, tok, meaning) in enumerate(CONNECTORS):
        col, row = i % cols, i // cols
        x, y = 40 + col * (cw + 0), top + row * rh
        b.append(f'<rect x="{x}" y="{y}" width="{cw - 16}" height="{rh - 14}" rx="10" fill="{t["card"]}"/>')
        b.append(connector(name, x + 22, x + 132, y + 39, t["fg"]))
        b.append(f'<text x="{x + 156}" y="{y + 34}" font-family="{FONT}" font-size="16" font-weight="700" fill="{t["fg"]}">{esc(name)}</text>')
        if tok:
            b.append(f'<text x="{x + cw - 34}" y="{y + 34}" text-anchor="end" font-family="{MONO}" font-size="14" fill="{t["muted"]}">{esc(tok)}</text>')
        b.append(f'<text x="{x + 156}" y="{y + 56}" font-family="{FONT}" font-size="13" fill="{t["muted"]}">{esc(meaning)}</text>')
    return doc(w, h, "".join(b), "The AMN connectors", t)


if __name__ == "__main__":
    os.makedirs(OUT, exist_ok=True)
    for theme in THEMES:
        save(f"banner-{theme}.svg", banner(theme))
        save(f"symbols-{theme}.svg", sheet(theme))
        save(f"connectors-{theme}.svg", legend(theme))
    print("wrote", sorted(os.listdir(OUT)))
