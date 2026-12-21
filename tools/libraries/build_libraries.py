#!/usr/bin/env python3
"""Build the AMN editor libraries (draw.io / diagrams.net and Excalidraw).

Stdlib only. Geometry comes from tools/generator/prims.py, the same source
that generates icons/*.svg, so the libraries never drift from the icon set.

    python3 tools/libraries/build_libraries.py            # writes libraries/
    python3 tools/libraries/build_libraries.py --check    # fail if out of date

Outputs:
    libraries/drawio/amn.drawio.xml          draw.io custom shape library
    libraries/excalidraw/amn.excalidrawlib   Excalidraw library (v2)
"""
import base64
import hashlib
import json
import math
import os
import re
import sys
import urllib.parse
import xml.etree.ElementTree as ET
import zlib
from xml.sax.saxutils import escape, quoteattr

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.normpath(os.path.join(HERE, "..", ".."))
sys.dont_write_bytecode = True  # do not leave __pycache__ in tools/generator
sys.path.insert(0, os.path.join(ROOT, "tools", "generator"))
import prims  # noqa: E402  (geometry source of truth)

OUT = os.path.join(ROOT, "libraries")
SOURCE_URL = "https://github.com/joebaldwin95/AMN"
CREATED = 1767225600000  # 2026-01-01T00:00:00Z, fixed for deterministic output
INK = "#1A1A1A"          # draw.io ink
EX_INK = "#1e1e1e"       # Excalidraw default ink


def fmt(v):
    """Short, stable number formatting."""
    v = round(float(v), 2)
    if v == int(v):
        return str(int(v))
    return f"{v:.2f}".rstrip("0").rstrip(".")


# =====================================================================
# 1. Catalogue: 51 symbols + 10 connectors
# =====================================================================
FAMILY_ORDER = ["actor", "capability", "context", "control", "event", "boundary", "environment", "model"]


def catalogue():
    items = []
    for iid, fam, name, g, meaning, _attrs in prims.ICONS:
        title = name
        if fam == "environment":
            title = f"Environment: {name}"
        items.append(dict(id=iid, fam=fam, name=name, title=title, glyph=g, meaning=meaning))
    for iid, name, g, meaning, _a in prims.START:
        items.append(dict(id=f"start-{iid}", fam="event", ev="start", name=name, title=f"Start event: {name}",
                          glyph=g, meaning=meaning))
    for iid, name, g, meaning in [("timer", "Wait: timer", "clock", "Flow waits for a time or timeout"),
                                  ("a2a", "Wait: A2A reply", "a2a", "Flow waits for another agent to answer"),
                                  ("human", "Wait: person", "person", "Flow waits for a person's answer")]:
        items.append(dict(id=f"mid-{iid}", fam="event", ev="mid", name=name, title=f"Intermediate event: {name[6:]}",
                          glyph=g, meaning=meaning))
    for iid, name, g, meaning in prims.END:
        items.append(dict(id=f"end-{iid}", fam="event", ev="end", name=name, title=f"End event: {name}",
                          glyph=g, meaning=meaning))
    items.append(dict(id="error", fam="event", ev="error", name="Error", title="Error boundary event", glyph="bolt",
                      meaning="Sits on an element's edge; leads to retry, fallback or escalation"))
    items.sort(key=lambda it: FAMILY_ORDER.index(it["fam"]))  # stable: keeps prims order inside a family
    return items


# id, name, meaning, dash (draw.io), drawio style, excalidraw (strokeStyle, strokeWidth, start, end)
CONNECTORS = [
    ("sequence", "Sequence", "Then this happens (BPMN sequence flow)",
     "endArrow=block;endFill=1;strokeWidth=1.7;", ("solid", 2, None, "triangle")),
    ("delegate", "Delegate", "Hands a task down and waits for a result; caller keeps control",
     "endArrow=open;endFill=0;startArrow=oval;startFill=0;startSize=7;strokeWidth=1.7;", ("solid", 2, "circle_outline", "arrow")),
    ("handoff", "Handoff", "Transfers control of the conversation; caller does not get it back",
     "endArrow=doubleBlock;endFill=0;strokeWidth=1.7;", ("solid", 2, None, "triangle_outline")),
    ("return", "Return", "Result coming back from a delegation",
     "endArrow=open;endFill=0;dashed=1;dashPattern=6 4;strokeWidth=1.5;", ("dashed", 2, None, "arrow")),
    ("invoke", "Invoke", "Calls a tool, MCP server, skill or model",
     "endArrow=block;endFill=1;endSize=4;strokeWidth=1.2;", ("solid", 1, None, "triangle")),
    ("read-write", "Read / write", "Loads context or persists state; the arrow points the way data moves",
     "endArrow=open;endFill=0;dashed=1;dashPattern=1 3;strokeWidth=1.7;", ("dotted", 2, None, "arrow")),
    ("message", "Message", "Asynchronous message across lanes or to humans",
     "endArrow=open;endFill=0;dashed=1;dashPattern=7 4;strokeWidth=1.5;", ("dashed", 2, None, "arrow")),
    ("produces", "Produces", "Creates or updates an output",
     "endArrow=block;endFill=1;dashed=1;dashPattern=1 3;strokeWidth=1.7;", ("dotted", 2, None, "triangle")),
    ("runs-on", "Runs on", "The model this element uses; bar at the model end",
     "startArrow=none;endArrow=baseDash;endFill=0;endSize=12;dashed=1;dashPattern=8 4;strokeWidth=1.4;", ("dashed", 1, None, "bar")),
    ("attach", "Hook attached to", "Joins a hook to the agent it guards; square at the hook end",
     "startArrow=none;endArrow=box;endFill=1;endSize=6;dashed=1;dashPattern=2 3;strokeWidth=1.4;", ("dotted", 1, None, "bar")),
]


# =====================================================================
# 2. SVG glyph parsing (prims.GLYPHS markup -> primitives)
# =====================================================================
NUM = re.compile(r"[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?")
TOK = re.compile(r"[MmLlHhVvCcSsQqTtAaZz]|[-+]?(?:\d+\.?\d*|\.\d+)(?:[eE][-+]?\d+)?")


def parse_path(d, tf=(1.0, 0.0, 0.0)):
    """Parse an SVG path into absolute subpaths. tf = (scale, tx, ty).

    Returns a list of subpaths: [ [('M',x,y), ('L',x,y), ('C',..6), ('Q',..4), ('A',rx,ry,rot,large,sweep,x,y)], closed ]
    """
    s, tx, ty = tf
    T = lambda x, y: (x * s + tx, y * s + ty)
    toks = TOK.findall(d)
    i, cmd = 0, None
    cx = cy = sx = sy = 0.0
    lc = None  # last cubic control point (untransformed)
    subs, cur = [], None

    def nums(n):
        nonlocal i
        v = [float(t) for t in toks[i:i + n]]
        i += n
        return v

    while i < len(toks):
        t = toks[i]
        if re.match(r"[A-Za-z]", t):
            cmd = t
            i += 1
            if cmd in "Zz":
                if cur:
                    cur[1] = True
                cx, cy = sx, sy
                lc = None
                continue
        rel = cmd.islower()
        C = cmd.upper()
        ox, oy = (cx, cy) if rel else (0.0, 0.0)
        if C == "M":
            x, y = nums(2)
            cx, cy = x + ox, y + oy
            sx, sy = cx, cy
            cur = [[("M",) + T(cx, cy)], False]
            subs.append(cur)
            cmd = "l" if rel else "L"
            lc = None
        elif C in "LHV":
            if C == "L":
                x, y = nums(2)
                cx, cy = x + ox, y + oy
            elif C == "H":
                (x,) = nums(1)
                cx = x + (cx if rel else 0)
            else:
                (y,) = nums(1)
                cy = y + (cy if rel else 0)
            cur[0].append(("L",) + T(cx, cy))
            lc = None
        elif C in "CS":
            if C == "C":
                x1, y1, x2, y2, x, y = nums(6)
                x1, y1 = x1 + ox, y1 + oy
            else:
                x2, y2, x, y = nums(4)
                x1, y1 = (2 * cx - lc[0], 2 * cy - lc[1]) if lc else (cx, cy)
            x2, y2, x, y = x2 + ox, y2 + oy, x + ox, y + oy
            cur[0].append(("C",) + T(x1, y1) + T(x2, y2) + T(x, y))
            lc = (x2, y2)
            cx, cy = x, y
        elif C == "Q":
            x1, y1, x, y = nums(4)
            cur[0].append(("Q",) + T(x1 + ox, y1 + oy) + T(x + ox, y + oy))
            cx, cy = x + ox, y + oy
            lc = None
        elif C == "A":
            rx, ry, rot, la, sw, x, y = nums(7)
            cur[0].append(("A", rx * s, ry * s, rot, int(la), int(sw)) + T(x + ox, y + oy))
            cx, cy = x + ox, y + oy
            lc = None
        else:
            raise ValueError(f"unsupported path command {cmd}")
    return subs


def parse_transform(t):
    if not t:
        return (1.0, 0.0, 0.0)
    m = re.search(r"translate\(([^)]*)\)", t)
    tx, ty = (float(v) for v in NUM.findall(m.group(1))) if m else (0.0, 0.0)
    m = re.search(r"scale\(([^)]*)\)", t)
    sc = float(NUM.findall(m.group(1))[0]) if m else 1.0
    return (sc, tx, ty)


def parse_markup(markup):
    """Glyph markup (16-unit box centred on 0,0) -> primitives."""
    out = []
    for tag, attrs in re.findall(r"<(path|circle|rect)\s([^>]*?)/>", markup):
        a = dict(re.findall(r'([\w-]+)="([^"]*)"', attrs))
        dot = a.get("class") == "gf"
        if tag == "path":
            for sub in parse_path(a["d"], parse_transform(a.get("transform"))):
                out.append(("path", sub))
        elif tag == "circle":
            out.append(("circle", float(a["cx"]), float(a["cy"]), float(a["r"]), dot))
        else:
            out.append(("rect", float(a["x"]), float(a["y"]), float(a["width"]), float(a["height"]), float(a.get("rx", 0))))
    return out


def glyph_prims(name):
    return parse_markup(prims.GLYPHS[name])


# ----- flattening (for Excalidraw polylines) -----
def _arc_points(x0, y0, rx, ry, phi, fa, fs, x, y, n=None):
    """SVG endpoint arc -> points (excluding start)."""
    if rx == 0 or ry == 0:
        return [(x, y)]
    phi = math.radians(phi)
    cp, sp = math.cos(phi), math.sin(phi)
    dx, dy = (x0 - x) / 2, (y0 - y) / 2
    x1p, y1p = cp * dx + sp * dy, -sp * dx + cp * dy
    lam = (x1p ** 2) / rx ** 2 + (y1p ** 2) / ry ** 2
    if lam > 1:
        rx, ry = rx * math.sqrt(lam), ry * math.sqrt(lam)
    num = rx * rx * ry * ry - rx * rx * y1p * y1p - ry * ry * x1p * x1p
    den = rx * rx * y1p * y1p + ry * ry * x1p * x1p
    co = math.sqrt(max(0.0, num / den)) if den else 0.0
    if fa == fs:
        co = -co
    cxp, cyp = co * rx * y1p / ry, -co * ry * x1p / rx
    cx = cp * cxp - sp * cyp + (x0 + x) / 2
    cy = sp * cxp + cp * cyp + (y0 + y) / 2
    ang = lambda ux, uy, vx, vy: math.atan2(ux * vy - uy * vx, ux * vx + uy * vy)
    t1 = ang(1, 0, (x1p - cxp) / rx, (y1p - cyp) / ry)
    dt = ang((x1p - cxp) / rx, (y1p - cyp) / ry, (-x1p - cxp) / rx, (-y1p - cyp) / ry)
    if not fs and dt > 0:
        dt -= 2 * math.pi
    elif fs and dt < 0:
        dt += 2 * math.pi
    n = n or max(4, int(abs(dt) / (math.pi / 10)))
    pts = []
    for k in range(1, n + 1):
        t = t1 + dt * k / n
        px, py = rx * math.cos(t), ry * math.sin(t)
        pts.append((cp * px - sp * py + cx, sp * px + cp * py + cy))
    return pts


def flatten(sub, n=10):
    segs, closed = sub
    pts = []
    for seg in segs:
        op = seg[0]
        if op in "ML":
            pts.append(seg[1:3])
        elif op == "C":
            (x0, y0) = pts[-1]
            x1, y1, x2, y2, x3, y3 = seg[1:]
            for k in range(1, n + 1):
                t = k / n
                mt = 1 - t
                pts.append((mt ** 3 * x0 + 3 * mt * mt * t * x1 + 3 * mt * t * t * x2 + t ** 3 * x3,
                            mt ** 3 * y0 + 3 * mt * mt * t * y1 + 3 * mt * t * t * y2 + t ** 3 * y3))
        elif op == "Q":
            (x0, y0) = pts[-1]
            x1, y1, x2, y2 = seg[1:]
            for k in range(1, n + 1):
                t = k / n
                mt = 1 - t
                pts.append((mt * mt * x0 + 2 * mt * t * x1 + t * t * x2, mt * mt * y0 + 2 * mt * t * y1 + t * t * y2))
        elif op == "A":
            rx, ry, rot, la, sw, x, y = seg[1:]
            pts.extend(_arc_points(pts[-1][0], pts[-1][1], rx, ry, rot, la, sw, x, y))
    if closed and pts and (abs(pts[0][0] - pts[-1][0]) > 1e-6 or abs(pts[0][1] - pts[-1][1]) > 1e-6):
        pts.append(pts[0])
    return pts, closed


# =====================================================================
# 3. draw.io stencils (inline, so the library needs nothing external)
# =====================================================================
def drawio_compress(text):
    """Same encoding as draw.io's Graph.compress: base64(deflateRaw(encodeURIComponent(text)))."""
    data = urllib.parse.quote(text, safe="-_.!~*'()").encode("ascii")
    co = zlib.compressobj(9, zlib.DEFLATED, -15)
    return base64.b64encode(co.compress(data) + co.flush()).decode("ascii")


def drawio_decompress(b64):
    return urllib.parse.unquote(zlib.decompress(base64.b64decode(b64), -15).decode("ascii"))


def stencil_path(subs, ox=0.0, oy=0.0, k=1.0):
    """Subpaths -> <path> body, transformed by (x*k+ox, y*k+oy)."""
    P = lambda x, y: f'x="{fmt(x * k + ox)}" y="{fmt(y * k + oy)}"'
    s = ""
    for segs, closed in subs:
        for seg in segs:
            op = seg[0]
            if op == "M":
                s += f"<move {P(*seg[1:3])}/>"
            elif op == "L":
                s += f"<line {P(*seg[1:3])}/>"
            elif op == "C":
                a = seg[1:]
                s += (f'<curve x1="{fmt(a[0]*k+ox)}" y1="{fmt(a[1]*k+oy)}" x2="{fmt(a[2]*k+ox)}" y2="{fmt(a[3]*k+oy)}" '
                      f'x3="{fmt(a[4]*k+ox)}" y3="{fmt(a[5]*k+oy)}"/>')
            elif op == "Q":
                a = seg[1:]
                s += f'<quad x1="{fmt(a[0]*k+ox)}" y1="{fmt(a[1]*k+oy)}" x2="{fmt(a[2]*k+ox)}" y2="{fmt(a[3]*k+oy)}"/>'
            elif op == "A":
                rx, ry, rot, la, sw, x, y = seg[1:]
                s += (f'<arc rx="{fmt(rx*k)}" ry="{fmt(ry*k)}" x-axis-rotation="{fmt(rot)}" large-arc-flag="{la}" '
                      f'sweep-flag="{sw}" x="{fmt(x*k+ox)}" y="{fmt(y*k+oy)}"/>')
        if closed:
            s += "<close/>"
    return f"<path>{s}</path>"


def glyph_stencil(name):
    """A glyph as a 16x16 stencil (coordinates shifted from -8..8 to 0..16), stroke-only."""
    body = ""
    for pr in glyph_prims(name):
        if pr[0] == "path":
            body += stencil_path([pr[1]], 8, 8) + "<stroke/>"
        elif pr[0] == "circle":
            _, cx, cy, r, dot = pr
            body += f'<ellipse x="{fmt(cx - r + 8)}" y="{fmt(cy - r + 8)}" w="{fmt(2*r)}" h="{fmt(2*r)}"/>'
            body += "<fillstroke/>" if dot else "<stroke/>"
        else:
            _, x, y, w, h, rx = pr
            if rx:
                body += (f'<roundrect x="{fmt(x+8)}" y="{fmt(y+8)}" w="{fmt(w)}" h="{fmt(h)}" '
                         f'arcsize="{fmt(rx / min(w, h) * 100)}"/><stroke/>')
            else:
                body += f'<rect x="{fmt(x+8)}" y="{fmt(y+8)}" w="{fmt(w)}" h="{fmt(h)}"/><stroke/>'
    return (f'<shape name="amn-{name}" w="16" h="16" aspect="fixed" strokewidth="inherit">'
            f'<foreground>{body}</foreground></shape>')


def outline_stencil(name, w, h, parts):
    """parts: list of (kind, subpaths) with kind 'fill' (fill+stroke) or 'stroke'."""
    body = ""
    for kind, subs in parts:
        body += stencil_path(subs) + ("<fillstroke/>" if kind == "fill" else "<stroke/>")
    return (f'<shape name="amn-{name}" w="{fmt(w)}" h="{fmt(h)}" aspect="variable" strokewidth="inherit">'
            f'<foreground>{body}</foreground></shape>')


def poly(*pts):
    segs = [("M",) + tuple(pts[0])] + [("L",) + tuple(p) for p in pts[1:]]
    return [segs, True]


def octagon_pts(x, y, w, h):
    c = min(w, h) * 0.29
    return [(x + c, y), (x + w - c, y), (x + w, y + c), (x + w, y + h - c), (x + w - c, y + h), (x + c, y + h),
            (x, y + h - c), (x, y + c)]


def hexagon_pts(x, y, w, h, i=None):
    i = h * 0.34 if i is None else i
    return [(x + i, y), (x + w - i, y), (x + w, y + h / 2), (x + w - i, y + h), (x + i, y + h), (x, y + h / 2)]


def slab_pts(x, y, w, h):
    s = h * 0.42
    return [(x + s, y), (x + w, y), (x + w - s, y + h), (x, y + h)]


def doc_subs(x, y, w, h, fold=False):
    d, f = prims.docpath(x, y, w, h, fold)
    main = parse_path(d)
    return main, (parse_path(f) if f else [])


# =====================================================================
# 4. draw.io library
# =====================================================================
FONT = "fontFamily=Helvetica;fontSize=13;fontStyle=1;fontColor=#111111;html=1;whiteSpace=wrap;"
NODE = f"strokeColor={INK};fillColor=#FFFFFF;" + FONT
BELOW = "whiteSpace=nowrap;verticalLabelPosition=bottom;verticalAlign=top;labelPosition=center;align=center;spacingTop=2;"
LEFT = "align=left;verticalAlign=middle;"

# Default sizes: tools/generator/diagram.py SIZE
SZ = {"actor": (160, 56), "capability": (150, 46), "doc": (128, 54), "cyl": (128, 58), "dia": (54, 54),
      "oct": (54, 54), "ev": (40, 40), "slab": (210, 40), "box": (320, 190)}


class DrawioEntry:
    def __init__(self):
        self.cells = []
        self.n = 1

    def nid(self):
        self.n += 1
        return str(self.n)

    def vertex(self, style, x, y, w, h, value="", parent="1", amn=None, rel=None):
        cid = self.nid()
        if rel is not None:  # relative geometry: fraction of parent + pixel offset
            geo = (f'<mxGeometry x="{fmt(rel[0])}" y="{fmt(rel[1])}" width="{fmt(w)}" height="{fmt(h)}" relative="1" as="geometry">'
                   f'<mxPoint x="{fmt(x)}" y="{fmt(y)}" as="offset"/></mxGeometry>')
        else:
            geo = f'<mxGeometry x="{fmt(x)}" y="{fmt(y)}" width="{fmt(w)}" height="{fmt(h)}" as="geometry"/>'
        cell_attrs = f'style={quoteattr(style)} vertex="1" parent="{parent}"'
        if amn:
            self.cells.append(f'<UserObject label={quoteattr(value)} amn={quoteattr(amn)} id="{cid}">'
                              f'<mxCell {cell_attrs}>{geo}</mxCell></UserObject>')
        else:
            self.cells.append(f'<mxCell id="{cid}" value={quoteattr(value)} {cell_attrs}>{geo}</mxCell>')
        return cid

    def glyph(self, name, parent, size, rel, off, sw=1.75, color=INK):
        """Glyph child: an inline stencil that keeps its size when the parent is resized."""
        style = (f"shape=stencil({drawio_compress(glyph_stencil(name))});strokeColor={color};fillColor={color};"
                 f"strokeWidth={fmt(sw * size / 16)};aspect=fixed;movable=0;resizable=0;rotatable=0;"
                 f"connectable=0;editable=0;deletable=1;html=1;")
        return self.vertex(style, off[0] - size / 2, off[1] - size / 2, size, size, parent=parent, rel=rel)

    def edge(self, style, w, amn, value=""):
        cid = self.nid()
        geo = (f'<mxGeometry width="{fmt(w)}" relative="1" as="geometry">'
               f'<mxPoint x="0" y="10" as="sourcePoint"/><mxPoint x="{fmt(w)}" y="10" as="targetPoint"/></mxGeometry>')
        self.cells.append(f'<UserObject label={quoteattr(value)} amn={quoteattr(amn)} id="{cid}">'
                          f'<mxCell style={quoteattr(style)} edge="1" parent="1">{geo}</mxCell></UserObject>')
        return cid

    def xml(self):
        return ('<mxGraphModel><root><mxCell id="0"/><mxCell id="1" parent="0"/>'
                + "".join(self.cells) + "</root></mxGraphModel>")


def drawio_symbol(it):
    e = DrawioEntry()
    fam, iid, g, label = it["fam"], it["id"], it["glyph"], it["name"]
    amn = iid
    if fam == "actor":
        w, h = SZ["actor"]
        st = NODE + LEFT + "rounded=1;absoluteArcSize=1;arcSize=24;strokeWidth=1.8;spacingLeft=40;spacingRight=8;"
        if iid == "orchestrator":
            st = st.replace("rounded=1;", "shape=ext;double=1;rounded=1;").replace("strokeWidth=1.8", "strokeWidth=1.5")
        if iid == "subagent":
            st += "dashed=1;dashPattern=5 3;"
        if iid == "external-system":
            st = st.replace("fillColor=#FFFFFF", "fillColor=#ECECEC")
        p = e.vertex(st, 0, 0, w, h, label, amn=amn)
        e.glyph(g, p, 18, (0, 0.5), (24, 0))
        return e, w, h
    if fam == "capability":
        w, h = SZ["capability"]
        if iid == "mcp-server":
            d = 6
            back = poly(*hexagon_pts(d, 0, w, h))
            front = poly(*hexagon_pts(0, d, w, h))
            sten = outline_stencil("mcp-server", w + d, h + d, [("fill", [back]), ("fill", [front])])
            st = (NODE + LEFT + f"shape=stencil({drawio_compress(sten)});strokeWidth=1.8;"
                  f"spacingLeft=44;spacingRight=18;spacingTop={d};")
            p = e.vertex(st, 0, 0, w + d, h + d, label, amn=amn)
            e.glyph(g, p, 16, (0, 0.5), (30, d / 2))
            return e, w + d, h + d
        st = (NODE + LEFT + f"shape=hexagon;perimeter=hexagonPerimeter2;fixedSize=1;size={fmt(h*0.34)};"
              "strokeWidth=1.8;spacingLeft=44;spacingRight=14;")
        p = e.vertex(st, 0, 0, w, h, label, amn=amn)
        e.glyph(g, p, 16, (0, 0.5), (30, 0))
        return e, w, h
    if fam == "context":
        if iid in ("memory", "knowledge-source"):
            w, h = SZ["cyl"]
            st = NODE + LEFT + "shape=cylinder3;boundedLbl=1;backgroundOutline=1;size=7;strokeWidth=1.8;spacingLeft=34;spacingTop=4;"
            p = e.vertex(st, 0, 0, w, h, label, amn=amn)
            e.glyph(g, p, 15, (0, 0.5), (20, 3))
            return e, w, h
        if iid == "context-window":
            w, h = 220, 130
            sten = outline_stencil("context-window", w, h, [
                ("stroke", parse_path(f"M28 0H0V{h}H28M{w-28} 0H{w}V{h}H{w-28}"))])
            st = (FONT + f"strokeColor={INK};fillColor=none;shape=stencil({drawio_compress(sten)});strokeWidth=2.4;"
                  "container=1;collapsible=0;verticalAlign=top;align=center;spacingTop=4;")
            e.vertex(st, 0, 0, w, h, label, amn=amn)
            return e, w, h
        w, h = SZ["doc"]
        if iid == "artifact":
            main, fold = doc_subs(0, 0, w, h, fold=True)
            sten = outline_stencil("artifact", w, h, [("fill", main), ("stroke", fold)])
            st = NODE + LEFT + f"shape=stencil({drawio_compress(sten)});strokeWidth=1.8;spacingLeft=34;spacingRight=14;spacingBottom=6;"
            p = e.vertex(st, 0, 0, w, h, label, amn=amn)
            e.glyph(g, p, 15, (0, 0.5), (20, -3))
            return e, w, h
        if iid == "few-shot":
            d = 6
            back, _ = doc_subs(d, 0, w, h)
            front, _ = doc_subs(0, d, w, h)
            sten = outline_stencil("few-shot", w + d, h + d, [("fill", back), ("fill", front)])
            st = (NODE + LEFT + f"shape=stencil({drawio_compress(sten)});strokeWidth=1.8;spacingLeft=34;"
                  f"spacingRight=10;spacingTop={d};spacingBottom=6;")
            p = e.vertex(st, 0, 0, w + d, h + d, label, amn=amn)
            e.glyph(g, p, 15, (0, 0.5), (20, d / 2 - 3))
            return e, w + d, h + d
        st = NODE + LEFT + "shape=document;size=0.2;boundedLbl=1;strokeWidth=1.8;spacingLeft=34;spacingRight=8;"
        p = e.vertex(st, 0, 0, w, h, label, amn=amn)
        e.glyph(g, p, 15, (0, 0.5), (20, -3))
        return e, w, h
    if fam == "control":
        if iid == "loop":
            w = h = 28
            st = NODE.replace("whiteSpace=wrap;", "") + BELOW + "ellipse;aspect=fixed;strokeWidth=1.4;"
            p = e.vertex(st, 0, 0, w, h, label, amn=amn)
            e.glyph(g, p, 17, (0.5, 0.5), (0, 0), sw=1.6)
            return e, w, h
        if iid == "hook":
            w, h = SZ["capability"]
            n = h * 0.2
            sten = outline_stencil("hook", w, h, [("fill", [poly((0, 0), (w, 0), (w, h), (0, h), (0, h / 2 + n), (n, h / 2), (0, h / 2 - n))])])
            st = NODE + LEFT + f"shape=stencil({drawio_compress(sten)});strokeWidth=1.8;spacingLeft=40;spacingRight=8;"
            p = e.vertex(st, 0, 0, w, h, label, amn=amn)
            e.glyph(g, p, 16, (0, 0.5), (24, 0))
            e.vertex(f"rounded=0;fillColor={INK};strokeColor=none;movable=0;resizable=0;connectable=0;html=1;", -4.5, -4.5, 9, 9, parent=p)
            return e, w, h
        if iid == "deterministic":
            w = h = 12
            p = e.vertex(f"rounded=0;fillColor={INK};strokeColor=none;html=1;" + BELOW, 0, 0, w, h, label, amn=amn)
            return e, w, h
        if iid in ("guardrail", "approval"):
            w, h = SZ["oct"]
            sten = outline_stencil("octagon", w, h, [("fill", [poly(*octagon_pts(0, 0, w, h))])])
            st = NODE.replace("whiteSpace=wrap;", "") + BELOW + f"shape=stencil({drawio_compress(sten)});strokeWidth=1.8;"
            p = e.vertex(st, 0, 0, w, h, label, amn=amn)
            e.glyph(g, p, 18, (0.5, 0.5), (0, 0))
            return e, w, h
        w, h = SZ["dia"]
        st = NODE.replace("whiteSpace=wrap;", "") + BELOW + "rhombus;strokeWidth=1.8;"
        p = e.vertex(st, 0, 0, w, h, label, amn=amn)
        if g != "none":
            e.glyph(g, p, 17, (0.5, 0.5), (0, 0), sw=2.4 if iid == "parallel" else 1.9)
        return e, w, h
    if fam == "event":
        ev = it["ev"]
        if ev == "error":
            w = h = 26
            st = NODE.replace("whiteSpace=wrap;", "") + BELOW + "ellipse;shape=doubleEllipse;aspect=fixed;strokeWidth=1.4;"
            p = e.vertex(st, 0, 0, w, h, label, amn=amn)
            e.glyph(g, p, 12, (0.5, 0.5), (0, 0), sw=1.6)
            return e, w, h
        w, h = SZ["ev"]
        sw = {"start": 1.5, "mid": 1.5, "end": 4}[ev]
        shape = "ellipse;shape=doubleEllipse;" if ev == "mid" else "ellipse;"
        st = NODE.replace("whiteSpace=wrap;", "") + BELOW + f"{shape}aspect=fixed;strokeWidth={fmt(sw)};"
        p = e.vertex(st, 0, 0, w, h, label, amn=amn)
        if g != "none":
            e.glyph(g, p, 15 if ev == "end" else 16, (0.5, 0.5), (0, 0))
        return e, w, h
    if fam in ("boundary", "environment"):
        w, h = SZ["box"]
        tab_h = 26
        y0 = tab_h
        if fam == "environment":
            st = (FONT + f"swimlane;startSize=6;horizontal=1;fillColor={INK};swimlaneFillColor=none;strokeColor={INK};"
                  "strokeWidth=1.8;collapsible=0;swimlaneLine=0;container=1;rounded=0;")
            tab_text = it["name"]
        elif iid == "trust-boundary":
            st = (FONT + f"rounded=1;absoluteArcSize=1;arcSize=12;dashed=1;dashPattern=9 4 2 4;strokeWidth=1.6;"
                  f"strokeColor={INK};fillColor=none;container=1;collapsible=0;")
            tab_text = "Trust boundary"
        else:
            st = (FONT + f"rounded=1;absoluteArcSize=1;arcSize=12;dashed=1;dashPattern=6 4;strokeWidth=1.6;"
                  f"strokeColor={INK};fillColor=none;container=1;collapsible=0;")
            tab_text = "Group"
        p = e.vertex(st, 0, y0, w, h, "", amn=amn)
        has_g = g != "none"
        tab_w = max(120, len(tab_text) * 8 + (40 if has_g else 20))
        tab_st = (NODE + "rounded=1;absoluteArcSize=1;arcSize=8;strokeWidth=1.5;align=left;verticalAlign=middle;"
                  f"spacingLeft={30 if has_g else 8};fontSize=12;movable=1;resizable=1;connectable=0;")
        tab = e.vertex(tab_st, 0, -tab_h, tab_w, tab_h, tab_text, parent=p)
        if has_g:
            e.glyph(g, tab, 15 if fam == "environment" else 13, (0, 0.5), (16, 0), sw=1.6)
        return e, w, h + y0
    if fam == "model":
        w, h = SZ["slab"]
        st = (NODE + LEFT + f"shape=parallelogram;perimeter=parallelogramPerimeter;fixedSize=1;size={fmt(h*0.42)};"
              "strokeWidth=1.8;spacingLeft=46;spacingRight=20;")
        p = e.vertex(st, 0, 0, w, h, label, amn=amn)
        e.glyph(g, p, 15, (0, 0.5), (32, 0))
        return e, w, h
    raise ValueError(iid)


ENVELOPE = ('<shape name="amn-envelope" w="16" h="12" aspect="fixed" strokewidth="inherit"><foreground>'
            '<roundrect x="0.5" y="0.5" w="15" h="11" arcsize="14"/><fillstroke/>'
            '<path><move x="0.5" y="1.5"/><line x="8" y="7"/><line x="15.5" y="1.5"/></path><stroke/>'
            '</foreground></shape>')


def drawio_connector(cid, name, style):
    e = DrawioEntry()
    w = 160
    st = (f"edgeStyle=orthogonalEdgeStyle;rounded=1;arcSize=12;html=1;strokeColor={INK};fontColor=#111111;"
          "fontSize=11;labelBackgroundColor=#FFFFFF;endSize=10;" + style)
    eid = e.edge(st, w, cid)
    if cid == "message":
        e.vertex(f"shape=stencil({drawio_compress(ENVELOPE)});strokeColor={INK};fillColor=#FFFFFF;strokeWidth=1.3;"
                 "connectable=0;movable=0;resizable=0;editable=0;html=1;", -8, -6, 16, 12, parent=eid, rel=(0, 0))
    return e, w, 20


def build_drawio(items):
    entries, meta = [], []
    for it in items:
        e, w, h = drawio_symbol(it)
        xml = e.xml()
        ET.fromstring(xml)  # well-formed
        entries.append({"xml": drawio_compress(xml), "w": w, "h": h, "aspect": "fixed",
                        "title": f"AMN · {it['title']}"})
        meta.append(dict(id=it["id"], family=it["fam"], title=f"AMN · {it['title']}", meaning=it["meaning"],
                         w=w, h=h, kind="vertex"))
    for cid, name, meaning, style, _ex in CONNECTORS:
        e, w, h = drawio_connector(cid, name, style)
        xml = e.xml()
        ET.fromstring(xml)
        entries.append({"xml": drawio_compress(xml), "w": w, "h": h, "aspect": "fixed",
                        "title": f"AMN · Connector: {name}"})
        meta.append(dict(id=cid, family="connector", title=f"AMN · Connector: {name}", meaning=meaning,
                         w=w, h=h, kind="edge"))
    text = "<mxlibrary>" + json.dumps(entries, ensure_ascii=False, separators=(",", ":")) + "</mxlibrary>\n"
    return text, meta


def validate_drawio(text, expected):
    root = ET.fromstring(text)
    assert root.tag == "mxlibrary", root.tag
    data = json.loads(root.text)
    assert len(data) == expected, (len(data), expected)
    titles = set()
    for ent in data:
        for k in ("xml", "w", "h", "title", "aspect"):
            assert k in ent, (k, ent.get("title"))
        assert ent["title"] not in titles, ent["title"]
        titles.add(ent["title"])
        model = ET.fromstring(drawio_decompress(ent["xml"]))
        assert model.tag == "mxGraphModel"
        r = model.find("root")
        ids = set()
        for c in r:
            cell = c if c.tag == "mxCell" else c.find("mxCell")
            cid = c.get("id")
            assert cid and cid not in ids, cid
            ids.add(cid)
            par = cell.get("parent")
            assert par is None or par in ids, (ent["title"], cid, par)
            style = cell.get("style") or ""
            for m in re.finditer(r"stencil\(([^)]*)\)", style):
                ET.fromstring(drawio_decompress(m.group(1)))  # stencil XML is well-formed
        assert {"0", "1"} <= ids
    return data


# =====================================================================
# 5. Excalidraw library
# =====================================================================
def h32(s):
    return int(hashlib.sha256(s.encode()).hexdigest()[:8], 16) % 2_000_000_000


def hid(s, n=20):
    alphabet = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ"
    v = int(hashlib.sha256(s.encode()).hexdigest(), 16)
    out = ""
    for _ in range(n):
        v, r = divmod(v, 62)
        out += alphabet[r]
    return out


class ExGroup:
    def __init__(self, key):
        self.key = key
        self.gid = hid("group:" + key)
        self.els = []

    def _base(self, typ, x, y, w, h, **kw):
        k = f"{self.key}:{len(self.els)}:{typ}"
        el = {
            "id": hid("el:" + k), "type": typ, "x": round(x, 2), "y": round(y, 2),
            "width": round(w, 2), "height": round(h, 2), "angle": 0,
            "strokeColor": kw.get("stroke", EX_INK), "backgroundColor": kw.get("bg", "transparent"),
            "fillStyle": kw.get("fill", "solid"), "strokeWidth": kw.get("sw", 2),
            "strokeStyle": kw.get("style", "solid"), "roughness": kw.get("rough", 1), "opacity": 100,
            "groupIds": [self.gid], "frameId": None, "roundness": kw.get("roundness"),
            "seed": h32("seed:" + k), "version": 1, "versionNonce": h32("nonce:" + k),
            "isDeleted": False, "boundElements": None, "updated": CREATED, "link": None, "locked": False,
        }
        self.els.append(el)
        return el

    def rect(self, x, y, w, h, rounded=True, **kw):
        return self._base("rectangle", x, y, w, h, roundness={"type": 3} if rounded else None, **kw)

    def ellipse(self, x, y, w, h, **kw):
        return self._base("ellipse", x, y, w, h, roundness=None, **kw)

    def diamond(self, x, y, w, h, **kw):
        return self._base("diamond", x, y, w, h, roundness=None, **kw)

    def line(self, pts, closed=False, typ="line", **kw):
        x0, y0 = pts[0]
        rel = [[round(px - x0, 2), round(py - y0, 2)] for px, py in pts]
        xs = [p[0] for p in rel]
        ys = [p[1] for p in rel]
        el = self._base(typ, x0, y0, max(xs) - min(xs), max(ys) - min(ys), roundness=kw.pop("roundness", None), **kw)
        el.update({"points": rel, "lastCommittedPoint": None, "startBinding": None, "endBinding": None,
                   "startArrowhead": kw.get("start"), "endArrowhead": kw.get("end")})
        if typ == "line":
            el["polygon"] = bool(closed)
        else:
            el["elbowed"] = False
        return el

    def text(self, x, y, s, size=16, align="left", valign="top", **kw):
        lines = s.split("\n")
        w = max(len(l) for l in lines) * size * 0.6
        h = size * 1.25 * len(lines)
        if align == "center":
            x -= w / 2
        if valign == "middle":
            y -= h / 2
        el = self._base("text", x, y, w, h, roundness=None, rough=1, sw=1, **kw)
        el.update({"text": s, "fontSize": size, "fontFamily": 1, "textAlign": align, "verticalAlign": "top",
                   "containerId": None, "originalText": s, "lineHeight": 1.25, "baseline": round(size * 0.9),
                   "autoResize": True})
        return el

    def glyph(self, name, cx, cy, size, sw=1.5):
        k = size / 16
        for pr in glyph_prims(name):
            if pr[0] == "path":
                pts, closed = flatten(pr[1])
                pts = [(cx + px * k, cy + py * k) for px, py in pts]
                self.line(pts, closed=closed, sw=sw, rough=0)
            elif pr[0] == "circle":
                _, x, y, r, dot = pr
                self.ellipse(cx + (x - r) * k, cy + (y - r) * k, 2 * r * k, 2 * r * k, sw=sw, rough=0,
                             bg=EX_INK if dot else "transparent")
            else:
                _, x, y, w, h, rx = pr
                self.rect(cx + x * k, cy + y * k, w * k, h * k, rounded=rx > 0, sw=sw, rough=0)


def wrap2(label, limit):
    """Split a long label onto two lines at the space nearest its middle (Excalidraw text does not wrap)."""
    if len(label) <= limit or " " not in label:
        return label
    spaces = [i for i, ch in enumerate(label) if ch == " "]
    i = min(spaces, key=lambda k: abs(k - len(label) / 2))
    return label[:i] + "\n" + label[i + 1:]


def ex_symbol(it):
    g = ExGroup(it["id"])
    fam, iid, gl, label = it["fam"], it["id"], it["glyph"], it["name"]
    if fam in ("actor", "capability", "context") and iid != "context-window":
        label = wrap2(label, 11)
    if fam == "actor":
        w, h = 180, 64
        if iid == "orchestrator":
            g.rect(0, 0, w, h)
            g.rect(6, 6, w - 12, h - 12)
        else:
            kw = {}
            if iid == "subagent":
                kw["style"] = "dashed"
            if iid == "external-system":
                kw.update(bg="#e9ecef", fill="solid")
            g.rect(0, 0, w, h, **kw)
        g.glyph(gl, 30, h / 2, 22)
        g.text(54, h / 2, label, valign="middle")
    elif fam == "capability":
        w, h = 170, 52
        if iid == "mcp-server":
            d = 7
            # back hexagon: only the part that shows above/right of the front one
            back = hexagon_pts(d, -d, w, h)
            front_top_y = 0
            # where the back's upper-left edge meets the front's top edge
            (ax, ay), (bx, by) = back[5], back[0]
            t = (front_top_y - by) / (ay - by)
            p_start = (bx + (ax - bx) * t, front_top_y)
            # where the back's lower-right edge meets the front's upper-right edge
            (cx_, cy_), (dx_, dy_) = back[2], back[3]
            (ex_, ey_), (fx_, fy_) = (w - h * 0.34, 0), (w, h / 2)
            den = (cx_ - dx_) * (ey_ - fy_) - (cy_ - dy_) * (ex_ - fx_)
            u = ((cx_ - ex_) * (ey_ - fy_) - (cy_ - ey_) * (ex_ - fx_)) / den
            p_end = (cx_ + (dx_ - cx_) * u, cy_ + (dy_ - cy_) * u)
            g.line([p_start, back[0], back[1], back[2], p_end])
        g.line(hexagon_pts(0, 0, w, h) + [hexagon_pts(0, 0, w, h)[0]], closed=True)
        g.glyph(gl, 34, h / 2, 20)
        g.text(56, h / 2, label, valign="middle")
    elif fam == "context":
        w, h = 150, 64
        if iid in ("memory", "knowledge-source"):
            ry = 8
            g.ellipse(0, 0, w, 2 * ry)
            arc = [(0, ry)] + [(w / 2 - w / 2 * math.cos(math.pi * k / 16), h - ry + ry * math.sin(math.pi * k / 16))
                               for k in range(17)] + [(w, ry)]
            g.line(arc)
            g.glyph(gl, 24, h / 2 + 4, 18)
            g.text(42, h / 2 + 4, label, valign="middle")
        elif iid == "context-window":
            w, h = 240, 140
            g.line([(30, 0), (0, 0), (0, h), (30, h)], sw=3)
            g.line([(w - 30, 0), (w, 0), (w, h), (w - 30, h)], sw=3)
            g.text(w / 2, 8, label, align="center")
        else:
            if iid == "few-shot":
                d = 7
                back, _ = doc_subs(d, -d, w, h)
                pts, _ = flatten(back[0])
                # keep the top and right edges of the back document (the part not hidden by the front one)
                right = [p for p in pts if p[0] >= w - 0.01 and p[1] < h - 6]
                g.line([(d, 0), (d, -d), (w + d, -d)] + right[1:] + [(w, right[-1][1])])
            main, fold = doc_subs(0, 0, w, h, fold=(iid == "artifact"))
            pts, _ = flatten(main[0])
            g.line(pts, closed=True)
            for sub in fold:
                g.line(flatten(sub)[0])
            g.glyph(gl, 24, h / 2 - 4, 18)
            g.text(42, h / 2 - 4, label, valign="middle")
    elif fam == "control":
        if iid == "loop":
            w = h = 34
            g.ellipse(0, 0, w, h)
            g.glyph(gl, w / 2, h / 2, 20)
        elif iid == "hook":
            w, h = 170, 52
            n = h * 0.2
            g.line([(0, 0), (w, 0), (w, h), (0, h), (0, h / 2 + n), (n, h / 2), (0, h / 2 - n), (0, 0)], closed=True)
            g.rect(-6, -6, 12, 12, rounded=False, bg=EX_INK, sw=1, rough=0)
            g.glyph(gl, 28, h / 2, 20)
            g.text(46, h / 2, label, valign="middle")
            return g
        elif iid == "deterministic":
            w = h = 16
            g.rect(0, 0, w, h, rounded=False, bg=EX_INK, sw=1, rough=0)
        elif iid in ("guardrail", "approval"):
            w = h = 64
            pts = octagon_pts(0, 0, w, h)
            g.line(pts + [pts[0]], closed=True)
            g.glyph(gl, w / 2, h / 2, 24)
        else:
            w = h = 64
            g.diamond(0, 0, w, h)
            if gl != "none":
                g.glyph(gl, w / 2, h / 2, 22, sw=2.5 if iid == "parallel" else 1.8)
        g.text(w / 2, h + 6, label, align="center")
    elif fam == "event":
        ev = it["ev"]
        if ev == "error":
            w = h = 34
            g.ellipse(0, 0, w, h, sw=1)
            g.ellipse(4, 4, w - 8, h - 8, sw=1)
            g.glyph(gl, w / 2, h / 2, 16)
        else:
            w = h = 48
            if ev == "start":
                g.ellipse(0, 0, w, h, sw=1)
            elif ev == "mid":
                g.ellipse(0, 0, w, h, sw=1)
                g.ellipse(5, 5, w - 10, h - 10, sw=1)
            else:
                g.ellipse(0, 0, w, h, sw=4)
            if gl != "none":
                g.glyph(gl, w / 2, h / 2, 20 if ev != "end" else 18)
        g.text(w / 2, h + 6, label, align="center")
    elif fam in ("boundary", "environment"):
        w, h = 320, 190
        tab_h = 30
        has_g = gl != "none"
        name = {"trust-boundary": "Trust boundary", "group": "Group"}.get(iid, label)
        tab_w = max(130, len(name) * 9 + (44 if has_g else 22))
        if fam == "environment":
            g.rect(0, 0, w, h, rounded=False)
            g.line([(0, 0), (w, 0)], sw=4)
            g.rect(0, -tab_h, tab_w, tab_h, rounded=False)
        else:
            g.rect(0, 0, w, h, style="dashed")
            g.rect(0, -tab_h, tab_w, tab_h, rounded=False)
        if has_g:
            g.glyph(gl, 18, -tab_h / 2, 18 if fam == "environment" else 16)
        g.text(36 if has_g else 10, -tab_h / 2, name, valign="middle")
    elif fam == "model":
        w, h = 230, 46
        pts = slab_pts(0, 0, w, h)
        g.line(pts + [pts[0]], closed=True)
        g.glyph(gl, 38, h / 2, 18)
        g.text(56, h / 2, label, valign="middle")
    else:
        raise ValueError(iid)
    return g


def ex_connector(cid, name, ex):
    style, sw, start, end = ex
    g = ExGroup("connector:" + cid)
    w = 220
    g.line([(0, 0), (w, 0)], typ="arrow", style=style, sw=sw, start=start, end=end, roundness={"type": 2})
    if cid == "message":
        g.rect(w / 2 - 10, -7, 20, 14, rounded=False, sw=1.5, rough=0, bg="#ffffff")
        g.line([(w / 2 - 10, -7), (w / 2, 1), (w / 2 + 10, -7)], sw=1.5, rough=0)
    g.text(0, -34 if cid == "message" else -28, name, size=16)
    return g


def build_excalidraw(items):
    lib_items = []
    for it in items:
        g = ex_symbol(it)
        lib_items.append({"id": hid("item:" + it["id"]), "status": "published", "name": f"AMN · {it['title']}",
                          "created": CREATED, "elements": g.els})
    for cid, name, _m, _s, ex in CONNECTORS:
        g = ex_connector(cid, name, ex)
        lib_items.append({"id": hid("item:connector:" + cid), "status": "published",
                          "name": f"AMN · Connector: {name}", "created": CREATED, "elements": g.els})
    doc = {"type": "excalidrawlib", "version": 2, "source": SOURCE_URL, "libraryItems": lib_items}
    return json.dumps(doc, indent=1, ensure_ascii=False) + "\n"


EX_COMMON = ["id", "type", "x", "y", "width", "height", "angle", "strokeColor", "backgroundColor", "fillStyle",
             "strokeWidth", "strokeStyle", "roughness", "opacity", "groupIds", "frameId", "roundness", "seed",
             "version", "versionNonce", "isDeleted", "boundElements", "updated", "link", "locked"]
EX_TYPE = {"text": ["text", "fontSize", "fontFamily", "textAlign", "verticalAlign", "containerId", "originalText",
                    "lineHeight", "autoResize"],
           "line": ["points", "lastCommittedPoint", "startBinding", "endBinding", "startArrowhead", "endArrowhead"],
           "arrow": ["points", "lastCommittedPoint", "startBinding", "endBinding", "startArrowhead", "endArrowhead"]}
EX_HEADS = {None, "arrow", "bar", "dot", "circle", "circle_outline", "triangle", "triangle_outline", "diamond",
            "diamond_outline"}


def validate_excalidraw(text, expected):
    doc = json.loads(text)
    assert doc["type"] == "excalidrawlib" and doc["version"] == 2
    items = doc["libraryItems"]
    assert len(items) == expected, len(items)
    ids = set()
    for it in items:
        for k in ("id", "status", "name", "created", "elements"):
            assert k in it, k
        gids = set()
        for el in it["elements"]:
            for k in EX_COMMON + EX_TYPE.get(el["type"], []):
                assert k in el, (it["name"], el["type"], k)
            assert el["id"] not in ids, el["id"]
            ids.add(el["id"])
            gids.add(tuple(el["groupIds"]))
            if el["type"] in ("line", "arrow"):
                assert el["points"][0] == [0, 0]
                assert el["startArrowhead"] in EX_HEADS and el["endArrowhead"] in EX_HEADS
        assert len(gids) == 1, it["name"]  # one shared group per item
    return doc


# =====================================================================
def main():
    check = "--check" in sys.argv
    items = catalogue()
    assert len(items) == 51, len(items)
    drawio, meta = build_drawio(items)
    validate_drawio(drawio, 51 + len(CONNECTORS))
    exc = build_excalidraw(items)
    validate_excalidraw(exc, 51 + len(CONNECTORS))
    files = {os.path.join(OUT, "drawio", "amn.drawio.xml"): drawio,
             os.path.join(OUT, "excalidraw", "amn.excalidrawlib"): exc}
    stale = []
    for path, content in files.items():
        old = open(path, encoding="utf-8").read() if os.path.exists(path) else None
        if old != content:
            stale.append(os.path.relpath(path, ROOT))
            if not check:
                os.makedirs(os.path.dirname(path), exist_ok=True)
                with open(path, "w", encoding="utf-8", newline="\n") as f:
                    f.write(content)
    if check:
        if stale:
            print("out of date: " + ", ".join(stale))
            sys.exit(1)
        print("libraries are up to date")
    else:
        print(f"draw.io: {len(meta)} entries; excalidraw: {len(meta)} items"
              + (f"; wrote {', '.join(stale)}" if stale else "; no changes"))


if __name__ == "__main__":
    main()
