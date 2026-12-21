import json, os, re, sys, html
sys.path.insert(0, os.path.dirname(__file__))
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..", "..")
from prims import *
from diagram import Diagram, esc

OUT = sys.argv[1] if len(sys.argv) > 1 else os.path.join(os.path.dirname(os.path.abspath(__file__)), "..", "..", "build", "reference")
os.makedirs(f"{OUT}/icons", exist_ok=True)
os.makedirs(f"{OUT}/examples", exist_ok=True)

# ---------- icon set ----------
catalogue = []  # (file id, family, name, inner, meaning, attrs)
for iid, fam, name, g, meaning, attrs in ICONS:
    catalogue.append((iid, fam, name, icon_body(iid, fam, g), meaning, attrs))
for iid, name, g, meaning, attrs in START:
    catalogue.append((f"start-{iid}", "event", name, event_body("start", g), meaning, attrs))
for iid, name, g, meaning in END:
    catalogue.append((f"end-{iid}", "event", name, event_body("end", g), meaning, ""))

sources = {}
for iid, fam, name, inner, *_ in catalogue:
    src = standalone(inner, name)
    sources[iid] = src
    open(f"{OUT}/icons/amn-{iid}.svg", "w").write(src)

# ---------- diagrams ----------
# The worked examples are the reference renderer's own output for conformance
# fixtures 08 and 09 (examples/rendered/, kept up to date by CI), key included.
diagrams = {}
for key, base in [("code-review", "08-code-review"), ("insurance-claims", "09-insurance-claims")]:
    svg = open(os.path.join(ROOT, "examples", "rendered", base + ".svg"), encoding="utf-8").read().strip()
    diagrams[key] = svg
    open(f"{OUT}/examples/{key}.svg", "w").write(svg + "\n")

# ---------- connectors ----------
CONN = [("seq", "Sequence", "Solid, filled arrow", "Any flow node → any flow node", "Then this happens", "->"),
        ("delegate", "Delegate", "Solid, open arrow, circle at source", "Agent or person → agent", "Hands a task down and waits for the result", "=>"),
        ("handoff", "Delegate, no return", "Solid, double open arrow", "Agent → agent", "Hands control over; the caller does not get it back", "=>>"),
        ("invoke", "Invoke", "Thin solid, open arrow", "Actor → tool, MCP server or model call", "Calls a capability", "~>"),
        ("rw", "Read / write", "Dotted, arrow points the way data moves", "Tool ↔ store or artifact; context → actor", "Data a tool reaches, or context an actor was given", "..>")]


def conn_svg(t, i):
    d = Diagram(f"k{i}", 240, 40, "")
    e = dict(t=t, label="", lpos=None, card=None)
    return (f'<svg viewBox="0 0 240 40" class="dg conn" role="img" aria-label="{t} connector">{d.defs()}'
            + d.draw_edge(e, [(14, 20), (224, 20)]) + "</svg>")


# ---------- anatomy figure ----------
def anatomy():
    d = Diagram("an", 560, 330, "")
    d.node("a", "agent", 280, 160, "Triage agent", "answers support tickets", badge="Large", loop=True, w=220)
    n = d.nodes["a"]
    body = d.draw_node(n)
    x, y, w, h = n["x"], n["y"], n["w"], n["h"]
    callouts = [((x + 24, y + h / 2), (40, 240), "Glyph says which kind", "start"),
                ((x + w * .5, y), (280, 48), "Outline says which family", "middle"),
                ((x + w - 10, y - 9), (520, 60), "Model badge: the model it uses", "end"),
                ((x + w / 2, y + h + 10), (280, 300), "Loop badge: runs its own agent loop", "middle")]
    s = ""
    for (px, py), (tx, ty), label, anc in callouts:
        s += (f'<path d="M{px:g} {py:g}L{tx:g} {ty + (-5 if ty > py else 5):g}" stroke="currentColor" stroke-width="1" opacity=".55"/>'
              f'<circle cx="{px:g}" cy="{py:g}" r="2.5" fill="currentColor"/>'
              f'<text x="{tx:g}" y="{ty + (10 if ty > py else 0):g}" text-anchor="{anc}" class="nl b">{esc(label)}</text>')
    return (f'<svg viewBox="0 0 560 330" class="dg anat" role="img" aria-label="Anatomy of an AMN symbol">{d.defs()}{s}{body}</svg>')


# ---------- construction grid ----------
def grid_fig():
    lines = "".join(f'<path d="M{i} 0V48M0 {i}H48" stroke="currentColor" stroke-width=".08" opacity=".5"/>' for i in range(0, 49, 2))
    keys = ('<rect x="4" y="4" width="40" height="40" fill="none" stroke="#e8251a" stroke-width=".25" stroke-dasharray="1 .6"/>'
            '<rect x="16" y="16" width="16" height="16" fill="none" stroke="#e8251a" stroke-width=".25"/>'
            '<circle cx="24" cy="24" r="20" fill="none" stroke="#e8251a" stroke-width=".2" opacity=".6"/>')
    body = icon_body("agent", "actor", "spark")
    return f'<svg viewBox="-1 -1 50 50" class="grid" role="img" aria-label="Agent icon on the 48-unit construction grid">{lines}{keys}{body}</svg>'


# ---------- page ----------
FAM = {f[0]: f for f in FAMILIES}
TINT = [("actor", "f-actor"), ("capability", "f-cap"), ("context", "f-ctx"), ("control", "f-ctl"),
        ("environment", "f-env"), ("model", "f-model")]


def card(iid, fam, name, inner, meaning, attrs):
    a = f'<p class="at">{esc(attrs)}</p>' if attrs else ""
    return (f'<article class="ic" id="i-{iid}"><div class="iv">{svg_icon(inner, 64, name)}</div>'
            f'<div><h4>{esc(name)}</h4><p>{esc(meaning)}</p>{a}'
            f'<button type="button" class="cp" data-id="{iid}">Copy SVG</button></div></article>')


fam_sections = ""
for fid, fname, shape, desc in FAMILIES:
    if fid == "event":
        continue
    items = [c for c in catalogue if c[1] == fid]
    fam_sections += (f'<section class="fam" id="f-{fid}"><header><h3>{esc(fname)}</h3><p><b>{esc(shape)}.</b> {esc(desc)}</p></header>'
                     f'<div class="cards">{"".join(card(*c) for c in items)}</div></section>')

ev_cols = ""
for title, pre, note in [("Start", "start-", "Thin border. Marker = how the agent was invoked."),
                         ("End", "end-", "Thick border. Marker = how the result leaves.")]:
    items = [c for c in catalogue if c[0].startswith(pre)]
    ev_cols += (f'<div class="evc"><h3>{title}</h3><p>{note}</p><div class="cards one">{"".join(card(*c) for c in items)}</div></div>')

conn_rows = "".join(
    f'<tr><td>{conn_svg(t, i)}</td><td><b>{n}</b><br><span class="mut">{lh}</span></td><td>{ft}</td><td>{m}</td><td><code>{esc(tok)}</code></td></tr>'
    for i, (t, n, lh, ft, m, tok) in enumerate(CONN))

fam_strip = ""
for fid, fname, shape, desc in FAMILIES:
    first = next(c for c in catalogue if c[1] == fid)
    fam_strip += f'<a href="#f-{fid}" class="fs">{svg_icon(first[3], 44, fname)}<span>{esc(fname)}</span></a>'

small = "".join(f'<span title="{esc(c[2])}">{svg_icon(c[3], 24, c[2])}</span>' for c in catalogue)

swatches = "".join(f'<li><span class="sw {cls}"></span>{fid.capitalize()}</li>' for fid, cls in TINT)

CR_SYNTAX = open(os.path.join(ROOT, "conformance", "valid", "08-code-review.amn"), encoding="utf-8").read().rstrip()
IC_SYNTAX = open(os.path.join(ROOT, "conformance", "valid", "09-insurance-claims.amn"), encoding="utf-8").read().rstrip()

CR_STEPS = [("Two ways in", "A GitHub event or a maintainer typing /review. Both pass a code gate (the octagon with the solid square) that scans for injection and secrets."),
            ("One lead, three reviewers", "The review lead reads its prompt and checklist skill, keeps repo conventions in a project store through its memory tool, fetches the diff through the third-party GitHub MCP server, then delegates to three agents. They are dashed because something delegates to them."),
            ("Each reviewer has one tool", "Security searches advisories, correctness runs the tests, style runs a linter. Every tool says what it does (reads) and what provides it."),
            ("An independent judge", "A model call on a different vendor's model dedupes and scores the findings. The decision ends one of three ways: request changes, approve, or hand to a maintainer."),
            ("Models without the lines", "Each element names its model in a green badge, and the model band lists them. There are no lines to the models, except through a gateway.")]
IC_STEPS = [("Three channels, one intake", "A policyholder in the app, an inbound email and a broker's agent over A2A all start the same flow. A code gate redacts PII before anything reaches the orchestrator."),
            ("Data goes through tools", "The orchestrator searches the policy store and updates the claim history by calling two tools."),
            ("Three specialists", "A document reader extracts fields with a vision model call, a coverage check looks up the policy admin API, and a fraud screen calls a local classifier."),
            ("A model call scores, a decision routes", "Fraud signals hand off to the investigations agent. High-confidence small claims pay automatically. Everything else goes to a claims handler."),
            ("A person approves, with a timeout", "The gate pauses the flow. Approved pays, rejected sends a decline letter, and timed out escalates after 48 hours."),
            ("Where the data and models live", "Claim data stays in the self-hosted EU environment, and the fraud model runs inside it. The payment provider is someone else's system (dash-dot, with a lock), behind an irreversible API tool.")]


def steps(items):
    return "<ol class='steps'>" + "".join(f"<li><b>{esc(a)}</b> {esc(b)}</li>" for a, b in items) + "</ol>"


page = open(os.path.join(os.path.dirname(__file__), "page.html")).read()
for k, v in {"{{ANATOMY}}": anatomy(), "{{FAMSTRIP}}": fam_strip, "{{FAMILIES}}": fam_sections, "{{EVENTS}}": ev_cols,
             "{{CONNECTORS}}": conn_rows, "{{GRID}}": grid_fig(), "{{SMALL}}": small, "{{SWATCHES}}": swatches,
             "{{CR}}": diagrams["code-review"], "{{IC}}": diagrams["insurance-claims"],
             "{{CR_SYNTAX}}": esc(CR_SYNTAX), "{{IC_SYNTAX}}": esc(IC_SYNTAX),
             "{{CR_STEPS}}": steps(CR_STEPS), "{{IC_STEPS}}": steps(IC_STEPS),
             "{{COUNT}}": str(len(catalogue)),
             "{{SOURCES}}": json.dumps(sources).replace("</", "<\\/"),
             "{{FILES}}": "".join(f'<a href="icons/amn-{c[0]}.svg">amn-{c[0]}.svg</a>' for c in catalogue)}.items():
    page = page.replace(k, v)
open(f"{OUT}/index.html", "w").write(page)
print(len(catalogue), "icons;", len(page) // 1024, "KB page")
