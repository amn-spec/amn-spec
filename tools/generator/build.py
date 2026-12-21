import json, os, re, subprocess, sys, html
sys.path.insert(0, os.path.dirname(__file__))
HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.join(HERE, "..", "..")
from prims import *
from diagram import Diagram, esc
from examples import code_review, claims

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
for iid, name, g, meaning in [("timer", "Wait: timer", "clock", "Flow waits for a time or timeout"),
                              ("a2a", "Wait: A2A reply", "a2a", "Flow waits for another agent to answer"),
                              ("human", "Wait: person", "person", "Flow waits for a person's answer")]:
    catalogue.append((f"mid-{iid}", "event", name, event_body("mid", g), meaning, ""))
catalogue.append(("error", "event", "Error boundary", error_event_body(), "Sits on an element's edge; leads to retry, fallback or escalation", ""))

sources = {}
for iid, fam, name, inner, *_ in catalogue:
    src = standalone(inner, name)
    sources[iid] = src
    open(f"{OUT}/icons/amn-{iid}.svg", "w").write(src)

# ---------- diagrams ----------
FILE_CSS = ("<style>svg{color:#111;font-family:Inter,system-ui,sans-serif}.sh,.paper,.gp{fill:#fff}.dgenv{fill:none}.gf{fill:currentColor;stroke:none}"
            ".ext{fill:#ececec}.badge{fill:#b8f5d0}.bl{font-size:10.5px;font-weight:600;fill:#0b0b0b}.mband{fill:#f4f4f4}"
            ".nl{font-size:13px;fill:currentColor}.b{font-weight:600}.s{font-size:11.5px;opacity:.72}.el{font-size:11.5px;fill:currentColor}</style>")
diagrams = {}
KEY_MODELS = {"code-review": "08-code-review.json", "insurance-claims": "09-insurance-claims.json"}
for key, fn, label in [("code-review", code_review, "AMN flow and deployment view of a code review agent"),
                       ("insurance-claims", claims, "AMN flow and deployment view of an insurance claim processing agent")]:
    svg = fn().render(label)
    # Every AMN diagram carries a key. The reference renderer draws it from the matching conformance model.
    vw, vh = (float(v) for v in re.search(r'viewBox="0 0 ([\d.]+) ([\d.]+)"', svg).groups())
    keyd = json.loads(subprocess.run(["node", os.path.join(HERE, "legend_svg.mjs"), os.path.join(ROOT, "conformance", "valid", KEY_MODELS[key]), str(int(vw)), "k" + key.replace("-", "")],
                                     check=True, capture_output=True, text=True).stdout)
    diagrams[key] = svg + keyd["svg"]
    body = svg.replace('<svg ', '<svg xmlns="http://www.w3.org/2000/svg" ', 1).replace("<defs>", FILE_CSS + '<rect width="100%" height="100%" fill="#fff"/><defs>', 1)
    body = re.sub(r'^<svg ', f'<svg x="0" y="0" width="{vw:g}" height="{vh:g}" ', body)
    keysvg = re.sub(r'^<svg ', f'<svg x="0" y="{vh:g}" ', keyd["svg"])
    th, tw = vh + keyd["height"], max(vw, keyd["width"])
    file_svg = (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {tw:g} {th:g}" width="{tw:g}" height="{th:g}" role="img" aria-label="{label}, with key">'
                f'{body}{keysvg}</svg>')
    open(f"{OUT}/examples/{key}.svg", "w").write(file_svg)

# ---------- connectors ----------
CONN = [("seq", "Sequence", "Solid, filled arrow", "Any flow node → any flow node", "Then this happens", "->"),
        ("delegate", "Delegate", "Solid, open arrow, circle at source", "Orchestrator or agent → agent", "Hands a task down and waits; caller keeps control", "=>"),
        ("handoff", "Handoff", "Solid, double open arrow", "Agent → agent", "Transfers control; caller does not get it back", "=>>"),
        ("return", "Return", "Dashed, open arrow", "Subagent → caller", "Result coming back from a delegation", "(implied)"),
        ("invoke", "Invoke", "Thin solid, small filled arrow", "Actor → capability", "Calls a tool, MCP server, skill or model", "~>"),
        ("rw", "Read / write", "Dotted, arrow points the way data moves", "Actor ↔ context", "Loads context or persists state", "..>"),
        ("message", "Message", "Dashed, open arrow, envelope midpoint", "Across lanes or to humans", "Asynchronous message", "-->"),
        ("produces", "Produces", "Dotted, filled arrow", "Actor → artifact", "Creates or updates an output", "(none yet)"),
        ("runs", "Runs on", "Long dash, no head, bar at the model end", "Actor → model or router", "The model this element uses", "on")]


def conn_svg(t, i):
    d = Diagram(f"k{i}", 240, 40, "")
    e = dict(t=t, label="", lpos=None, card=None)
    return (f'<svg viewBox="0 0 240 40" class="dg conn" role="img" aria-label="{t} connector">{d.defs()}'
            + d.draw_edge(e, [(14, 20), (224, 20)]) + "</svg>")


# ---------- anatomy figure ----------
def anatomy():
    d = Diagram("an", 560, 330, "")
    d.node("a", "agent", 280, 160, "Triage agent", "answers support tickets", badge="Large", loop=True, lock=True, w=220)
    n = d.nodes["a"]
    body = d.draw_node(n)
    x, y, w, h = n["x"], n["y"], n["w"], n["h"]
    # budget badge bottom-right
    body += (f'<rect x="{x+w-62}" y="{y+h-9}" width="70" height="18" rx="9" class="paper" stroke="currentColor" stroke-width="1.2"/>'
             f'<text x="{x+w-27}" y="{y+h+4}" text-anchor="middle" class="bl inkl">≤ 40 turns</text>')
    callouts = [((x + 2, y + 2), (20, 60), "Lock: needs credentials", "start"),
                ((x + 24, y + h / 2), (40, 240), "Glyph says which kind", "start"),
                ((x + w * .5, y), (280, 48), "Outline says which family", "middle"),
                ((x + w - 10, y - 9), (520, 60), "Model badge", "end"),
                ((x + w / 2, y + h + 10), (280, 300), "Loop badge: runs its own agent loop", "middle"),
                ((x + w, y + h), (520, 260), "Budget or limit", "end")]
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
                         ("Intermediate", "mid-", "Double border. A wait inside the flow, using start markers."),
                         ("End", "end-", "Thick border. Marker = how the result leaves.")]:
    items = [c for c in catalogue if c[0].startswith(pre)]
    if pre == "mid-":
        items.append([c for c in catalogue if c[0] == "error"][0])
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

CR_SYNTAX = """amn flow "Code review agent"

env sandbox ci "CI microVM" {
  start webhook pr "PR opened"
  start human ask "/review"
  guard scan "Injection + secret scan"
  orchestrator lead "Review lead" on large loop
  prompt sys "System prompt"
  skill checklist "Checklist"
  memory conv "Repo conventions"
  subagent sec "Security", cor "Correctness", sty "Style + tests" on fast
  retrieval adv "Advisory search"
  code run "Run tests"
  tool lint "Linter"
  evaluator judge "Dedupe + score" on judge
}
boundary third-party {
  mcp gh "GitHub MCP"
}
model large "Large model" vendor-a
model fast "Fast model" vendor-a
model judge "Judge model" vendor-b

pr, ask -> scan -> lead
sys, checklist, conv ..> lead
lead ..> conv
lead ~> gh "fetch diff, post review"
lead =>[3, parallel] sec, cor, sty
sec ~> adv
cor ~> run
sty ~> lint
sec, cor, sty -> judge -> decision verdict
verdict -> end artifact "Request changes" : blocking issues
verdict -> end artifact "Approve" : clean
verdict -> end escalated "Maintainer" : unsure"""

IC_SYNTAX = """amn flow "Insurance claim processing agent"

env self-hosted insurer "Insurer cloud, EU" {
  start human app "Claim filed"
  start webhook mail "Claim email"
  start a2a broker "Broker agent"
  guard pii "PII redaction"
  orchestrator orch "Claims orchestrator" on large loop
  knowledge policy "Policy wording"
  memory history "Claim history"
  subagent reader "Document reader" on vision
  subagent coverage "Coverage check", fraud "Fraud screen" on large
  call extract "Extract fields" on vision
  tool pas "Policy admin API"
  call classify "Fraud classifier" on fraud-model
  evaluator score "Confidence + amount"
  approval handler "Claims handler" timeout 48h
  model fraud-model "Fraud model" local
}
boundary third-party {
  tool pay "Payments API" irreversible
}
model large "Large model" vendor-api eu
model vision "Vision model" vendor-api eu

app, mail, broker -> pii -> orch
policy ..> orch
orch ..> history
orch =>[3, parallel] reader, coverage, fraud
reader ~> extract
coverage ~> pas
fraud ~> classify
reader, coverage, fraud -> score
score -> end handoff "SIU agent" : fraud signal
score -> decision route
route -> pay : auto, >= 0.9 and < 5000 GBP
route -> handler : refer
handler -> pay : approve
handler -> end artifact "Decline letter" : reject
handler.timer -> end escalated "Senior adjuster" : timeout
pay -> end result "Decision sent\""""

CR_STEPS = [("Two ways in", "A GitHub webhook or a maintainer typing /review. Both start events cross the sandbox edge, so both get a gate mark and pass a guardrail first."),
            ("One lead, three reviewers", "The review lead reads its prompt, the checklist skill and repo conventions, fetches the diff through the third-party GitHub MCP server, then delegates to three subagents in parallel."),
            ("Each reviewer has one capability", "Security searches advisories, correctness runs the tests inside this sandbox, style runs a read-only linter. Results return to the join."),
            ("An independent judge", "A judge on a different vendor's model dedupes and scores the findings. The decision ends in one of three ways: request changes, approve, or hand to a maintainer."),
            ("Two model tiers plus a judge", "The model band shows the lead on a large model, the three reviewers on a fast one, and the judge on vendor B.")]
IC_STEPS = [("Three channels, one intake", "A policyholder in the app, an inbound email and a broker's agent over A2A all start the same flow. PII is redacted before anything reaches the orchestrator."),
            ("Context the orchestrator carries", "It reads the policy wording (read-only knowledge) and reads and writes the claim history memory."),
            ("Three specialists in parallel", "A document reader extracts fields from photos and receipts with a vision model call, a coverage check reads the policy admin system, and a fraud screen calls a classifier."),
            ("A rule-based evaluator routes", "Fraud signals hand off to the investigations agent. High-confidence small claims pay automatically. Everything else goes to a claims handler."),
            ("A human gate with a timeout", "The approval octagon pauses the flow. Approve pays, reject sends a decline letter, and the timer boundary event escalates after 48 hours."),
            ("Where the data and models live", "Claim data stays in the self-hosted EU environment. The fraud model's weights run inside it. The large and vision models are vendor APIs, and the payment provider is third party behind an irreversible, credentialed tool.")]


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
