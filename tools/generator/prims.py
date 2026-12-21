"""AMN drawing primitives: glyphs, family shapes, icons."""

# ---------- glyphs: drawn in a 16-unit box centred on 0,0 ----------
SPARK = "M0 -8C.9 -2.6 2.6 -.9 8 0C2.6 .9 .9 2.6 0 8C-.9 2.6 -2.6 .9 -8 0C-2.6 -.9 -.9 -2.6 0 -8Z"
PERSON = '<circle cx="0" cy="-3.6" r="3.2"/><path d="M-6.5 7.5C-6.5 2.6 -3.4 .9 0 .9S6.5 2.6 6.5 7.5"/>'


def _gear():
    import math
    s = '<circle cx="0" cy="0" r="2.4"/><circle cx="0" cy="0" r="5.4"/>'
    for i in range(8):
        a = i * math.pi / 4
        s += f'<path d="M{5.4*math.cos(a):.2f} {5.4*math.sin(a):.2f}L{7.8*math.cos(a):.2f} {7.8*math.sin(a):.2f}"/>'
    return s


GLYPHS = {
    "spark": f'<path d="{SPARK}"/>',
    "hub": '<circle cx="0" cy="0" r="2.6"/><circle cx="-5.6" cy="-4.6" r="2"/><circle cx="5.6" cy="-4.6" r="2"/><circle cx="0" cy="6.2" r="2"/>'
           '<path d="M-2 -1.6L-4.1 -3.4M2 -1.6L4.1 -3.4M0 2.6V4.2"/>',
    "person": PERSON,
    "gear": _gear(),
    "wrench": '<path d="M6.6 -6.6A4.6 4.6 0 0 0 .8 -.9L-6.2 6.1A1.5 1.5 0 0 0 -4.1 8.2L2.9 1.2A4.6 4.6 0 0 0 8.6 -4.6L5.7 -1.7L3.2 -2.2L2.7 -4.7Z"/>',
    "plug": '<path d="M-3 -8V-4M3 -8V-4M-6 -4H6V-1A6 6 0 0 1 -6 -1Z M0 5V8"/>',
    "book": '<path d="M0 -5C-2 -6.6 -5 -7 -8 -6.5V6C-5 5.5 -2 6 0 7.5C2 6 5 5.5 8 6V-6.5C5 -7 2 -6.6 0 -5ZM0 -5V7.5"/>',
    "terminal": '<path d="M-7 -5L-1.5 0L-7 5M0.5 6H7.5"/>',
    "magnifier": '<circle cx="-1.6" cy="-1.6" r="5.2"/><path d="M2.3 2.3L7.5 7.5"/>',
    "chip": '<rect x="-5" y="-5" width="10" height="10" rx="1.5"/><rect x="-1.8" y="-1.8" width="3.6" height="3.6"/>'
            '<path d="M-2 -5V-8M2 -5V-8M-2 5V8M2 5V8M-5 -2H-8M-5 2H-8M5 -2H8M5 2H8"/>',
    "slash": '<path d="M-6 -4L-2 0L-6 4M5 -7L0 7"/>',
    "list": '<circle class="gf" cx="-5.5" cy="-4.5" r="1.3"/><circle class="gf" cx="-5.5" cy="0" r="1.3"/><circle class="gf" cx="-5.5" cy="4.5" r="1.3"/>'
            '<path d="M-2 -4.5H6.5M-2 0H6.5M-2 4.5H4"/>',
    "clock": '<circle cx="0" cy="0" r="7"/><path d="M0 -4V0L3 2"/>',
    "lines": '<path d="M-5 -4H5M-5 0H5M-5 4H2"/>',
    "frame": '<path d="M-4 -8H-7.5V8H-4M4 -8H7.5V8H4"/><circle class="gf" cx="-2.5" cy="0" r="1.2"/><circle class="gf" cx="0" cy="0" r="1.2"/><circle class="gf" cx="2.5" cy="0" r="1.2"/>',
    "plus": '<path d="M0 -6.5V6.5M-6.5 0H6.5"/>',
    "check": '<path d="M-6 0L-2 4.5L6 -4.5"/>',
    "hook": '<circle cx="2.5" cy="-6" r="2"/><path d="M2.5 -4V2.5A4.5 4.5 0 0 1 -6.5 2.5V-1.5M-6.5 -1.5L-4 1"/>',
    "shield": '<path d="M0 -8L7 -5.2V-.5C7 4 4 6.8 0 8C-4 6.8 -7 4 -7 -.5V-5.2Z"/>',
    "loop": '<path d="M6.4 -1.5A6.6 6.6 0 1 0 5.8 3.6"/><path d="M7.2 -6.4L6.4 -1.5L1.8 -2.9"/>',
    "lock": '<rect x="-5.5" y="-1" width="11" height="8.5" rx="1.6"/><path d="M-3.2 -1V-3.8A3.2 3.2 0 0 1 3.2 -3.8V-1"/>',
    "a2a": f'<path transform="translate(-3.6 -3.4) scale(.55)" d="{SPARK}"/><path transform="translate(3.6 3.4) scale(.55)" d="{SPARK}"/><path d="M-.6 .6L.6 -.6"/>',
    "spawn": f'<path transform="translate(0 -3.8) scale(.52)" d="{SPARK}"/><path d="M0 2.6V8M-3 5L0 8L3 5"/>',
    "envelope": '<rect x="-7.5" y="-5.5" width="15" height="11" rx="1.4"/><path d="M-7.5 -4.5L0 1.2L7.5 -4.5"/>',
    "braces": '<path d="M-3 -7.5C-5.2 -7.5 -5 -5.5 -5 -3.5C-5 -1.5 -5.5 0 -7.5 0C-5.5 0 -5 1.5 -5 3.5C-5 5.5 -5.2 7.5 -3 7.5'
              'M3 -7.5C5.2 -7.5 5 -5.5 5 -3.5C5 -1.5 5.5 0 7.5 0C5.5 0 5 1.5 5 3.5C5 5.5 5.2 7.5 3 7.5"/>',
    "back": '<path d="M6.5 6V1.5A4 4 0 0 0 2.5 -2.5H-6.5M-2.5 -6.5L-6.5 -2.5L-2.5 1.5"/>',
    "page": '<path d="M-5 -7.5H2L6 -3.5V7.5H-5ZM2 -7.5V-3.5H6"/>',
    "dbl": '<path d="M-7.5 0H5M-2.5 -5L2.5 0L-2.5 5M2.5 -5L7.5 0L2.5 5"/>',
    "cross": '<path d="M-5.5 -5.5L5.5 5.5M5.5 -5.5L-5.5 5.5"/>',
    "laptop": '<rect x="-6" y="-6.5" width="12" height="9" rx="1.2"/><path d="M-8.5 4.5H8.5L7.3 6.8H-7.3Z"/>',
    "sandbox": '<path d="M-1 -8L5.5 -4.5V3L-1 6.5L-7.5 3V-4.5ZM-7.5 -4.5L-1 -1L5.5 -4.5M-1 -1V6.5"/>'
               '<rect class="gp" x="2.6" y="2.4" width="6" height="5" rx="1"/><path d="M3.9 2.4V1A1.7 1.7 0 0 1 7.3 1V2.4"/>',
    "cloud": '<path d="M-4.6 5.5H5A3.6 3.6 0 0 0 5.6 -1.6A5.3 5.3 0 0 0 -4.6 -2.4A4 4 0 0 0 -4.6 5.5Z"/>',
    "server": '<rect x="-7" y="-7" width="14" height="6" rx="1.2"/><rect x="-7" y="1" width="14" height="6" rx="1.2"/>'
              '<circle class="gf" cx="4" cy="-4" r="1"/><circle class="gf" cx="4" cy="4" r="1"/>',
    "window": '<rect x="-7.5" y="-6.5" width="15" height="13" rx="1.6"/><path d="M-7.5 -2.5H7.5"/>'
              '<circle class="gf" cx="-5" cy="-4.5" r=".8"/><circle class="gf" cx="-2.6" cy="-4.5" r=".8"/>',
    "layers": '<path d="M-7.5 -2L0 -6L7.5 -2L0 2ZM-7.5 2L0 6L7.5 2"/>',
    "branch": '<path d="M-7.5 0H-2.5M-2.5 0L4 -5.5M-2.5 0H4.5M-2.5 0L4 5.5"/><circle cx="6" cy="-5.5" r="1.6"/><circle cx="6.5" cy="0" r="1.6"/><circle cx="6" cy="5.5" r="1.6"/>',
    "bolt": '<path d="M2 -8L-4.5 1H0L-2 8L4.5 -1H0Z"/>',
    "none": "",
}


def glyph(name, cx, cy, size=16, sw=1.75):
    s = size / 16
    return (f'<g transform="translate({cx:g} {cy:g}) scale({s:g})" fill="none" stroke="currentColor" '
            f'stroke-width="{sw/s:.3g}" stroke-linecap="round" stroke-linejoin="round">{GLYPHS[name]}</g>')


# ---------- shapes, given a bounding box ----------
def _a(cls, sw, dash=None, extra=""):
    d = f' stroke-dasharray="{dash}"' if dash else ""
    return f'class="sh {cls}" stroke="currentColor" stroke-width="{sw:g}" stroke-linejoin="round"{d}{extra}'


def p(*pts):
    return " ".join(f"{x:g},{y:g}" for x, y in pts)


def rrect(x, y, w, h, cls, sw=2, r=None, dash=None):
    r = h * 0.26 if r is None else r
    return f'<rect x="{x:g}" y="{y:g}" width="{w:g}" height="{h:g}" rx="{r:g}" {_a(cls, sw, dash)}/>'


def hexa(x, y, w, h, cls, sw=2, dash=None, mask=""):
    i = h * 0.34
    return f'<polygon points="{p((x+i,y),(x+w-i,y),(x+w,y+h/2),(x+w-i,y+h),(x+i,y+h),(x,y+h/2))}" {_a(cls, sw, dash, mask)}/>'


def docpath(x, y, w, h, fold=False):
    b = y + h
    c = min(w, h) * 0.24
    top = f"M{x:g} {y:g}H{x+w-c:g}L{x+w:g} {y+c:g}" if fold else f"M{x:g} {y:g}H{x+w:g}"
    d = (top + f"V{b-3:g}C{x+w*.78:g} {b-9:g} {x+w*.55:g} {b+3.5:g} {x+w*.3:g} {b-1.5:g}"
         f"C{x+w*.18:g} {b-4:g} {x+w*.08:g} {b-3.5:g} {x:g} {b-1:g}Z")
    return d, (f"M{x+w-c:g} {y:g}V{y+c:g}H{x+w:g}" if fold else "")


def doc(x, y, w, h, cls, sw=2, fold=False, mask=""):
    d, f = docpath(x, y, w, h, fold)
    s = f'<path d="{d}" {_a(cls, sw, None, mask)}/>'
    if f:
        s += f'<path d="{f}" fill="none" stroke="currentColor" stroke-width="{sw:g}" stroke-linejoin="round"/>'
    return s


def cyl(x, y, w, h, cls, sw=2):
    ry = max(3, h * 0.13)
    rx = w / 2
    return (f'<path d="M{x:g} {y+ry:g}V{y+h-ry:g}A{rx:g} {ry:g} 0 0 0 {x+w:g} {y+h-ry:g}V{y+ry:g}" {_a(cls, sw)}/>'
            f'<ellipse cx="{x+rx:g}" cy="{y+ry:g}" rx="{rx:g}" ry="{ry:g}" {_a(cls, sw)}/>')


def diamond(x, y, w, h, cls, sw=2):
    return f'<polygon points="{p((x+w/2,y),(x+w,y+h/2),(x+w/2,y+h),(x,y+h/2))}" {_a(cls, sw)}/>'


def octa(x, y, w, h, cls, sw=2):
    c = min(w, h) * 0.29
    return (f'<polygon points="{p((x+c,y),(x+w-c,y),(x+w,y+c),(x+w,y+h-c),(x+w-c,y+h),(x+c,y+h),(x,y+h-c),(x,y+c))}" '
            f'{_a(cls, sw)}/>')


def slab(x, y, w, h, cls, sw=2):
    s = h * 0.42
    return f'<polygon points="{p((x+s,y),(x+w,y),(x+w-s,y+h),(x,y+h))}" {_a(cls, sw)}/>'


def circle_event(cx, cy, r, kind, cls="f-event"):
    if kind == "start":
        return f'<circle cx="{cx:g}" cy="{cy:g}" r="{r:g}" {_a(cls, 1.6)}/>'
    if kind == "end":
        return f'<circle cx="{cx:g}" cy="{cy:g}" r="{r-1.5:g}" {_a(cls, 4.2)}/>'
    # intermediate
    return (f'<circle cx="{cx:g}" cy="{cy:g}" r="{r:g}" {_a(cls, 1.5)}/>'
            f'<circle cx="{cx:g}" cy="{cy:g}" r="{r-3.4:g}" fill="none" stroke="currentColor" stroke-width="1.5"/>')


# ---------- the catalogue ----------
# (id, family, name, shape spec, glyph, meaning, attributes)
FAMILIES = [
    ("actor", "Actors", "Rounded rectangle", "Things that reason and decide."),
    ("capability", "Capabilities", "Hexagon", "Things an actor can invoke."),
    ("context", "Context", "Document and cylinder", "Things that shape what an actor knows."),
    ("control", "Control", "Diamond and octagon", "Things that shape the order of work."),
    ("event", "Events", "Circle", "Where a flow starts, waits and ends. Border says when, marker says how."),
    ("boundary", "Boundaries", "Dashed container", "What shares a trust level, or belongs together."),
    ("environment", "Runtime environments", "Container with a thick top edge", "Where an agent session actually runs."),
    ("model", "Models", "Flat slab in the model band", "The foundation layer every actor runs on."),
]

ICONS = [
    # actors
    ("agent", "actor", "Agent", "spark", "An LLM-driven loop that plans, calls capabilities and produces output", "model, system prompt ref, max turns"),
    ("orchestrator", "actor", "Orchestrator", "hub", "An agent whose main job is routing work to other agents", "routing strategy (planner, router, supervisor)"),
    ("subagent", "actor", "Subagent", "spark", "An agent spawned by another for a scoped task, with isolated context", "spawned by, context passed, returns"),
    ("human", "actor", "Human", "person", "A person who supplies input, approves, or receives output", "role"),
    ("external-system", "actor", "External system", "gear", "Non-agent software the system talks to (API, database, CI)", "owner, trust level"),
    # capabilities
    ("tool", "capability", "Tool", "wrench", "A single callable function with a schema", "name, side effects (read, write, irreversible), provider (built-in, MCP server, API + system, custom code)"),
    ("mcp-server", "capability", "MCP server", "plug", "A Model Context Protocol server exposing tools, resources and prompts", "transport (stdio = local, HTTP = remote), host, tools exposed"),
    ("skill", "capability", "Skill", "book", "Packaged instructions and files loaded on demand into context", "name, trigger description, files"),
    ("code-execution", "capability", "Code execution", "terminal", "A sandbox where the agent runs code it wrote", "runtime, network access"),
    ("retrieval", "capability", "Retrieval", "magnifier", "Search over a corpus or the web that returns context", "index, top-k"),
    ("model-call", "capability", "Model call", "chip", "A bare LLM call with no agent loop (classifier, summariser, judge)", "model, purpose"),
    # context
    ("system-prompt", "context", "System prompt", "slash", "Standing instructions for an agent", "version, source"),
    ("few-shot", "context", "Few-shot examples", "list", "Worked examples placed in context to steer output", "count, selection (static, retrieved)"),
    ("memory", "context", "Memory", "clock", "State that persists across turns or sessions", "scope (turn, session, user, project), store"),
    ("knowledge-source", "context", "Knowledge source", "book", "A corpus the system reads but does not write", "type (docs, vector index, wiki)"),
    ("artifact", "context", "Artifact", "lines", "An output the system produces and others consume", "format, destination"),
    ("context-window", "context", "Context window", "frame", "What is actually loaded into one actor at one time", "token budget"),
    # control
    ("decision", "control", "Decision", "none", "Exclusive choice: one branch is taken", "condition"),
    ("parallel", "control", "Parallel", "plus", "Fan-out to branches that run at once, and the join that waits", "join rule (all, first, quorum)"),
    ("loop", "control", "Loop", "loop", "Badge on an actor or group: repeat until a condition or limit", "until, max iterations"),
    ("guardrail", "control", "Guardrail", "shield", "A check that can block or rewrite input or output", "type (policy, schema, PII, injection)"),
    ("hook", "control", "Hook", "hook", "Deterministic code that runs at a fixed point in an agent's lifecycle (session start, before or after a tool call, before a reply) and can block, change or add context", "attached to, event, matcher, effect (block, modify, inject, allow, log)"),
    ("deterministic", "control", "Deterministic mark", "none", "Solid square on an element's top-left corner: it is plain code, not a model, so it gives the same result every time", "deterministic=true (always on for hooks)"),
    ("approval", "control", "Approval", "person", "A human-in-the-loop gate; flow pauses until a person decides", "approver, timeout, default"),
    ("evaluator", "control", "Evaluator", "check", "A model or rule that scores output and routes on the score", "criteria, threshold"),
    # boundaries
    ("trust-boundary", "boundary", "Trust boundary", "lock", "Everything inside shares a trust level; crossing arrows get a gate mark", "level (internal, third-party, untrusted)"),
    ("group", "boundary", "Group / swimlane", "none", "Visual grouping by team, environment or phase", "label"),
    # environments
    ("env-developer-machine", "environment", "Developer machine", "laptop", "A person's own computer, with their files and credentials", "OS, file access scope, permission mode"),
    ("env-sandbox", "environment", "Sandbox", "sandbox", "An isolated VM or container made for the session and thrown away", "isolation, network egress, lifetime"),
    ("env-vendor-hosted", "environment", "Vendor-hosted", "cloud", "The model or platform vendor's infrastructure", "vendor, region, data retention"),
    ("env-self-hosted", "environment", "Self-hosted", "server", "Infrastructure the team operates: cloud account, Kubernetes, on-prem", "provider, region, scaling"),
    ("env-client-device", "environment", "Client device", "window", "A browser or app on the end user's device", "host app, permissions"),
    # models
    ("model", "model", "Model", "layers", "A specific LLM or other model the system calls", "provider, model id, hosting, modalities, context window"),
    ("model-router", "model", "Model router", "branch", "Picks a model per request by cost, task or fallback order", "strategy (route, cascade, fallback), models"),
]

START = [("human", "Human", "person", "A person starts the run from chat, CLI, IDE or another UI", "channel"),
         ("a2a", "Agent-to-agent (A2A)", "a2a", "Another agent calls this one over an agent protocol such as A2A", "protocol, caller, agent card"),
         ("mcp", "MCP or tool call", "plug", "This agent is exposed as an MCP server or tool and another agent calls it", "server, tool name"),
         ("spawn", "Parent spawn", "spawn", "A parent agent spawned this agent as a subagent", "parent, context passed"),
         ("schedule", "Schedule", "clock", "A time-based trigger such as cron", "schedule"),
         ("webhook", "Event or webhook", "envelope", "Webhook, queue message, file change, PR opened", "source, event type"),
         ("api", "API or SDK call", "braces", "Application code calls the agent directly", "endpoint, SDK")]
END = [("result", "Result returned", "back", "Output goes back to whoever started the run"),
       ("artifact", "Artifact delivered", "page", "The run ends by producing a PR, file or page"),
       ("handoff", "Handoff", "dbl", "Control passes to another agent and this flow ends"),
       ("escalated", "Escalated", "person", "A person takes over to finish the work"),
       ("failed", "Failed", "cross", "The run ends in error after retries are used up"),
       ("silent", "Silent", "none", "No output, as in fire-and-forget jobs")]

FCLS = {"actor": "f-actor", "capability": "f-cap", "context": "f-ctx", "control": "f-ctl", "event": "f-event",
        "boundary": "f-bnd", "environment": "f-env", "model": "f-model"}

_uid = [0]


def uid(pfx):
    _uid[0] += 1
    return f"{pfx}{_uid[0]}"


def icon_body(iid, fam, g):
    """Return the inner SVG of a 48x48 icon."""
    c = FCLS[fam]
    if fam == "actor":
        if iid == "orchestrator":
            return rrect(3, 9, 42, 30, c, 1.6, 8) + rrect(6.5, 12.5, 35, 23, "", 1.6, 5.5).replace('class="sh "', 'fill="none"') + glyph(g, 24, 24, 15)
        if iid == "subagent":
            return rrect(4, 10, 40, 28, c, 2, 8, "4 3") + glyph(g, 24, 24, 15)
        if iid == "external-system":
            return rrect(4, 10, 40, 28, c + " ext", 2, 8) + glyph(g, 24, 24, 15)
        return rrect(4, 10, 40, 28, c, 2, 8) + glyph(g, 24, 24, 15)
    if fam == "capability":
        if iid == "mcp-server":
            m = uid("m")
            mask = (f'<mask id="{m}"><rect x="0" y="0" width="48" height="48" fill="#fff"/>'
                    f'<polygon points="{p((14,11),(34,11),(43,26),(34,41),(14,41),(5,26))}" fill="#000" stroke="#000" stroke-width="5"/></mask>')
            back = f'<polygon points="{p((17,6),(37,6),(46,21),(37,36),(17,36),(8,21))}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" mask="url(#{m})"/>'
            front = f'<polygon points="{p((14,11),(34,11),(43,26),(34,41),(14,41),(5,26))}" {_a(c, 2)}/>'
            return mask + back + front + glyph(g, 24, 26, 14)
        return hexa(3, 8, 42, 32, c) + glyph(g, 24, 24, 15)
    if fam == "context":
        if iid in ("memory", "knowledge-source"):
            return cyl(9, 6, 30, 36, c) + glyph(g, 24, 26, 13)
        if iid == "artifact":
            return doc(9, 6, 30, 36, c, fold=True) + glyph(g, 22.5, 22, 14)
        if iid == "few-shot":
            m = uid("m")
            dfront, _ = docpath(7, 10, 28, 32)
            dback, _ = docpath(13, 5, 28, 32)
            return (f'<mask id="{m}"><rect width="48" height="48" fill="#fff"/><path d="{dfront}" fill="#000" stroke="#000" stroke-width="5"/></mask>'
                    f'<path d="{dback}" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" mask="url(#{m})"/>'
                    f'<path d="{dfront}" {_a(c, 2)}/>' + glyph(g, 21, 24.5, 13))
        if iid == "context-window":
            return (f'<path d="M15 6H7V42H15M33 6H41V42H33" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>'
                    + doc(13, 12, 10, 13, c, 1.4) + cyl(25, 12, 10, 13, c, 1.4)
                    + f'<rect x="13" y="29" width="22" height="7" rx="2" {_a(c, 1.4)}/>')
        return doc(9, 6, 30, 36, c) + glyph(g, 24, 22, 14)
    if fam == "control":
        if iid in ("guardrail", "approval"):
            return octa(4, 4, 40, 40, c) + glyph(g, 24, 24, 16)
        if iid == "loop":
            return glyph(g, 24, 24, 30, 2.4)
        if iid == "hook":
            return (f'<polygon points="{p((4,10),(44,10),(44,38),(4,38),(4,30),(10,24),(4,18))}" {_a(c, 2)}/>'
                    + glyph(g, 25, 24, 16) + '<rect x="1" y="7" width="8" height="8" class="gf"/>')
        if iid == "deterministic":
            return (f'<rect x="8" y="12" width="34" height="26" rx="2" {_a(c, 2)}/>'
                    '<rect x="3" y="7" width="11" height="11" class="gf"/>')
        if iid == "parallel":
            return diamond(3, 3, 42, 42, c) + glyph(g, 24, 24, 16, 2.6)
        return diamond(3, 3, 42, 42, c) + glyph(g, 24, 24, 15)
    if fam == "boundary":
        if iid == "trust-boundary":
            return (f'<rect x="4" y="13" width="40" height="30" rx="3" {_a(c, 2, "7 3 1.5 3")}/>'
                    f'<rect x="4" y="5" width="16" height="8" rx="1.5" class="sh f-bnd" stroke="currentColor" stroke-width="1.6"/>'
                    + glyph("lock", 12, 9.2, 7, 1.4))
        return (f'<rect x="4" y="13" width="40" height="30" rx="3" {_a(c, 2, "4 3")}/>'
                f'<rect x="4" y="5" width="16" height="8" rx="1.5" class="sh f-bnd" stroke="currentColor" stroke-width="1.6"/>')
    if fam == "environment":
        return (f'<rect x="4" y="13" width="40" height="30" rx="2.5" {_a(c, 2)}/>'
                f'<path d="M4 13.5H44" stroke="currentColor" stroke-width="4.5" stroke-linecap="round"/>'
                f'<path d="M5 11V6.5Q5 5 6.5 5H19Q20.5 5 20.5 6.5V11" fill="none" stroke="currentColor" stroke-width="1.6"/>'
                + glyph(g, 24, 28.5, 15))
    if fam == "model":
        return slab(2, 13, 44, 22, c) + glyph(g, 24, 24, 14)
    raise ValueError(iid)


def event_body(kind, g):
    s = circle_event(24, 24, 19 if kind != "end" else 19, kind)
    return s + glyph(g, 24, 24, 16 if kind != "end" else 15)


def error_event_body():
    return ('<rect x="3" y="4" width="34" height="24" rx="6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="3 3" opacity=".55"/>'
            + circle_event(31, 31, 13, "mid") + glyph("bolt", 31, 31, 12, 1.6))


def svg_icon(inner, size=48, label=""):
    return (f'<svg viewBox="0 0 48 48" width="{size}" height="{size}" role="img" aria-label="{label}">{inner}</svg>')


def standalone(inner, label):
    """A file-ready SVG: no CSS, outline style, themes via currentColor."""
    import re
    s = re.sub(r'class="sh[^"]*"', 'fill="none"', inner)
    s = s.replace('class="gf"', 'fill="currentColor" stroke="none"')
    s = s.replace('class="gp"', 'fill="none"')
    return (f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" width="48" height="48" '
            f'color="#111"><title>AMN {label}</title>{s}</svg>')
