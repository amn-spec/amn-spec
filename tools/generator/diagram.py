"""Tiny AMN diagram renderer: hand-placed nodes, orthogonal connectors."""
from prims import (rrect, hexa, doc, cyl, diamond, octa, slab, circle_event, glyph, FCLS)

ACT = {"agent": "spark", "orch": "hub", "sub": "spark", "human": "person", "ext": "gear"}
CAP = {"tool": "wrench", "mcp": "plug", "skill": "book", "code": "terminal", "retr": "magnifier", "mcall": "chip"}
CTX = {"prompt": "slash", "fewshot": "list", "artifact": "lines", "memory": "clock", "knowledge": "book"}
EVG = {"human": "person", "a2a": "a2a", "mcp": "plug", "spawn": "spawn", "schedule": "clock", "webhook": "envelope",
       "api": "braces", "result": "back", "artifact": "page", "handoff": "dbl", "escalated": "person", "failed": "cross",
       "silent": "none", "timer": "clock", "error": "bolt"}
SIZE = {"act": (156, 56), "cap": (150, 46), "doc": (128, 54), "cyl": (128, 58), "dia": (54, 54), "oct": (54, 54),
        "ev": (38, 38), "slab": (210, 40)}


def esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def family(k):
    if k in ACT: return "act"
    if k in CAP: return "cap"
    if k in ("prompt", "fewshot", "artifact"): return "doc"
    if k in ("memory", "knowledge"): return "cyl"
    if k in ("decision", "parallel", "evaluator"): return "dia"
    if k in ("guard", "approval"): return "oct"
    if k.split(":")[0] in ("start", "end", "mid"): return "ev"
    if k in ("model", "router"): return "slab"
    raise ValueError(k)


class Diagram:
    def __init__(self, pfx, W, H, title):
        self.p, self.W, self.H, self.title = pfx, W, H, title
        self.nodes, self.edges, self.boxes, self.extra, self.bands = {}, [], [], [], []

    # ----- content -----
    def node(self, nid, kind, cx, cy, label, sub="", badge=None, loop=False, lock=False, w=None, lab="s"):
        f = family(kind)
        W, H = SIZE[f]
        if w: W = w
        self.nodes[nid] = dict(k=kind, f=f, x=cx - W / 2, y=cy - H / 2, w=W, h=H, cx=cx, cy=cy,
                               label=label, sub=sub, badge=badge, loop=loop, lock=lock, lab=lab)

    def box(self, kind, x, y, w, h, label, glyph_name=None, sub=""):
        self.boxes.append(dict(k=kind, x=x, y=y, w=w, h=h, label=label, g=glyph_name, sub=sub))

    def band(self, y, h, label):
        self.bands.append((y, h, label))

    def edge(self, a, b, t="seq", label="", via=None, lpos=None, mx=None, my=None, card=None, gate=True):
        self.edges.append(dict(a=a, b=b, t=t, label=label, via=via, lpos=lpos, mx=mx, my=my, card=card, gate=gate))

    # ----- geometry -----
    def port(self, spec):
        nid, _, side = spec.partition(".")
        side = side or "r"
        fr = 0.5
        if "@" in side:
            side, f = side.split("@")
            fr = float(f)
        n = self.nodes[nid]
        x, y, w, h = n["x"], n["y"], n["w"], n["h"]
        if side == "B":
            lines = len(n["label"].split("\n")) + (1 if n["sub"] else 0)
            return (x + w / 2, y + h + 15 * lines + 4), "b"
        if n["f"] == "slab" and side in "tb":
            pass
        return {"l": (x, y + h * fr), "r": (x + w, y + h * fr), "t": (x + w * fr, y), "b": (x + w * fr, y + h)}[side], side

    def route(self, e):
        p1, s1 = self.port(e["a"])
        p2, s2 = self.port(e["b"])
        if e["via"]:
            return [p1] + list(e["via"]) + [p2]
        h1, h2 = s1 in "lr", s2 in "lr"
        if h1 and h2:
            if abs(p1[1] - p2[1]) < .5: return [p1, p2]
            mx = e["mx"] if e["mx"] is not None else (p1[0] + p2[0]) / 2
            return [p1, (mx, p1[1]), (mx, p2[1]), p2]
        if not h1 and not h2:
            if abs(p1[0] - p2[0]) < .5: return [p1, p2]
            my = e["my"] if e["my"] is not None else (p1[1] + p2[1]) / 2
            return [p1, (p1[0], my), (p2[0], my), p2]
        if h1: return [p1, (p2[0], p1[1]), p2]
        return [p1, (p1[0], p2[1]), p2]

    # ----- drawing -----
    def path_d(self, pts, r=7):
        d = f"M{pts[0][0]:g} {pts[0][1]:g}"
        for i in range(1, len(pts) - 1):
            (x0, y0), (x1, y1), (x2, y2) = pts[i - 1], pts[i], pts[i + 1]
            l1 = max(abs(x1 - x0), abs(y1 - y0)); l2 = max(abs(x2 - x1), abs(y2 - y1))
            rr = min(r, l1 / 2, l2 / 2)
            ax = x1 - rr * ((x1 > x0) - (x1 < x0)); ay = y1 - rr * ((y1 > y0) - (y1 < y0))
            bx = x1 + rr * ((x2 > x1) - (x2 < x1)); by = y1 + rr * ((y2 > y1) - (y2 < y1))
            d += f"L{ax:g} {ay:g}Q{x1:g} {y1:g} {bx:g} {by:g}"
        d += f"L{pts[-1][0]:g} {pts[-1][1]:g}"
        return d

    def defs(self):
        P = self.p
        m = lambda i, w, ref, body, h=None: (f'<marker id="{P}-{i}" viewBox="0 0 {w} 10" refX="{ref}" refY="5" markerWidth="{w}" '
                                             f'markerHeight="10" markerUnits="userSpaceOnUse" orient="auto-start-reverse">{body}</marker>')
        return ("<defs>"
                + m("fill", 11, 10, '<path d="M0 1L11 5L0 9Z" fill="currentColor"/>')
                + m("small", 8, 7.5, '<path d="M0 2L8 5L0 8Z" fill="currentColor"/>')
                + m("open", 11, 10, '<path d="M1 1L10 5L1 9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>')
                + m("dopen", 15, 14, '<path d="M1 1L9 5L1 9M6 1L14 5L6 9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>')
                + m("dot", 10, 5, '<circle cx="5" cy="5" r="3.4" class="paper" stroke="currentColor" stroke-width="1.6"/>')
                + m("bar", 10, 5, '<path d="M5 0V10" stroke="currentColor" stroke-width="3"/>')
                + "</defs>")

    STY = {"seq": ("1.7", None, "fill", None), "delegate": ("1.7", None, "open", "dot"),
           "handoff": ("1.7", None, "dopen", None), "return": ("1.5", "6 4", "open", None),
           "invoke": ("1.2", None, "small", None), "rw": ("1.7", "0.1 4", "open", None),
           "message": ("1.5", "7 4", "open", None), "produces": ("1.7", "0.1 4", "fill", None),
           "runs": ("1.4", "12 6", "bar", None)}

    def draw_edge(self, e, pts):
        sw, dash, end, start = self.STY[e["t"]]
        P = self.p
        a = f' stroke-dasharray="{dash}"' if dash else ""
        if e["t"] in ("rw", "produces"): a += ' stroke-linecap="round"'
        if e["t"] == "runs": a += ' opacity=".8"'
        s = (f'<path d="{self.path_d(pts)}" fill="none" stroke="currentColor" stroke-width="{sw}"{a} '
             f'marker-end="url(#{P}-{end})"' + (f' marker-start="url(#{P}-{start})"' if start else "") + "/>")
        # longest segment midpoint
        best, mid, hor = -1, None, True
        for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
            L = abs(x1 - x0) + abs(y1 - y0)
            if L > best: best, mid, hor = L, ((x0 + x1) / 2, (y0 + y1) / 2), abs(x1 - x0) > abs(y1 - y0)
        if e["t"] == "message":
            x, y = mid
            s += (f'<g transform="translate({x:g} {y:g})"><rect x="-7" y="-5" width="14" height="10" rx="1.5" class="paper" stroke="currentColor" stroke-width="1.3"/>'
                  f'<path d="M-7 -4L0 1L7 -4" fill="none" stroke="currentColor" stroke-width="1.3"/></g>')
            mid = (x, y - 14) if hor else (x + 12, y)
        if e["label"]:
            x, y = e["lpos"] or mid
            lines = e["label"].split("\n")
            wpx = max(len(l) for l in lines) * 6.4 + 10
            hpx = 15 * len(lines) + 4
            s += f'<rect x="{x - wpx/2:g}" y="{y - hpx/2:g}" width="{wpx:g}" height="{hpx:g}" rx="4" class="paper"/>'
            for i, l in enumerate(lines):
                s += f'<text x="{x:g}" y="{y - hpx/2 + 14 + i*15:g}" text-anchor="middle" class="el">{esc(l)}</text>'
        if e["card"]:
            x, y = pts[-1]
            s += f'<text x="{x - 14:g}" y="{y - 7:g}" text-anchor="end" class="el b">{esc(e["card"])}</text>'
        return s

    def gates(self, pts):
        out = []
        for b in [b for b in self.boxes if b["k"] in ("env", "trust")]:
            X0, Y0, X1, Y1 = b["x"], b["y"], b["x"] + b["w"], b["y"] + b["h"]
            for (x0, y0), (x1, y1) in zip(pts, pts[1:]):
                if abs(y0 - y1) < .5:  # horizontal
                    for X in (X0, X1):
                        if min(x0, x1) < X < max(x0, x1) and Y0 < y0 < Y1: out.append((X, y0, "v"))
                else:
                    for Y in (Y0, Y1):
                        if min(y0, y1) < Y < max(y0, y1) and X0 < x0 < X1: out.append((x0, Y, "h"))
        s = ""
        for x, y, o in out:
            if o == "v":
                s += f'<rect x="{x-4:g}" y="{y-7:g}" width="8" height="14" rx="1.5" class="paper" stroke="currentColor" stroke-width="1.5"/><path d="M{x:g} {y-7:g}V{y+7:g}" stroke="currentColor" stroke-width="1.5"/>'
            else:
                s += f'<rect x="{x-7:g}" y="{y-4:g}" width="14" height="8" rx="1.5" class="paper" stroke="currentColor" stroke-width="1.5"/><path d="M{x-7:g} {y:g}H{x+7:g}" stroke="currentColor" stroke-width="1.5"/>'
        return s

    def draw_box(self, b):
        x, y, w, h = b["x"], b["y"], b["w"], b["h"]
        k = b["k"]
        tabw = len(b["label"]) * 7.3 + (40 if b["g"] else 18)
        if k == "env":
            s = (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="4" class="sh f-env dgenv" stroke="currentColor" stroke-width="1.8"/>'
                 f'<path d="M{x+2} {y+1.5}H{x+w-2}" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>'
                 f'<path d="M{x} {y}V{y-24}Q{x} {y-28} {x+4} {y-28}H{x+tabw-4}Q{x+tabw} {y-28} {x+tabw} {y-24}V{y}" class="sh f-env" stroke="currentColor" stroke-width="1.6"/>'
                 + glyph(b["g"], x + 16, y - 14, 15, 1.6)
                 + f'<text x="{x+30}" y="{y-9.5}" class="nl b">{esc(b["label"])}</text>')
            if b["sub"]:
                s += f'<text x="{x+12}" y="{y+24}" class="nl s">{esc(b["sub"])}</text>'
            return s
        dash = "9 4 2 4" if k == "trust" else "6 4"
        s = (f'<rect x="{x}" y="{y}" width="{w}" height="{h}" rx="6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="{dash}"/>'
             f'<rect x="{x}" y="{y-22}" width="{tabw}" height="22" rx="4" class="paper" stroke="currentColor" stroke-width="1.4"/>')
        if b["g"]:
            s += glyph(b["g"], x + 14, y - 11, 12, 1.5) + f'<text x="{x+27}" y="{y-6.5}" class="el b">{esc(b["label"])}</text>'
        else:
            s += f'<text x="{x+9}" y="{y-6.5}" class="el b">{esc(b["label"])}</text>'
        return s

    def draw_node(self, n):
        k, f, x, y, w, h = n["k"], n["f"], n["x"], n["y"], n["w"], n["h"]
        cx, cy = n["cx"], n["cy"]
        s = ""
        inner_text = True
        if f == "act":
            c = FCLS["actor"] + (" ext" if k == "ext" else "")
            if k == "orch":
                s += rrect(x, y, w, h, c, 1.5, 12) + f'<rect x="{x+4}" y="{y+4}" width="{w-8}" height="{h-8}" rx="8" fill="none" stroke="currentColor" stroke-width="1.5"/>'
            else:
                s += rrect(x, y, w, h, c, 1.8, 12, "5 3" if k == "sub" else None)
            s += glyph(ACT[k], x + 24, cy, 18)
            tx = x + 44
        elif f == "cap":
            s += hexa(x, y, w, h, FCLS["capability"], 1.8)
            if k == "mcp":
                s = hexa(x + 5, y - 5, w, h, FCLS["capability"], 1.4) + s
            s += glyph(CAP[k], x + 30, cy, 16)
            tx = x + 46
        elif f == "doc":
            s += doc(x, y, w, h, FCLS["context"], 1.8, fold=(k == "artifact"))
            s += glyph(CTX[k], x + 20, cy - 3, 15)
            tx = x + 36
        elif f == "cyl":
            s += cyl(x, y, w, h, FCLS["context"], 1.8) + glyph(CTX[k], x + 20, cy + 3, 15)
            tx = x + 36
        elif f == "dia":
            s += diamond(x, y, w, h, FCLS["control"], 1.8)
            if k != "decision":
                s += glyph({"parallel": "plus", "evaluator": "check"}[k], cx, cy, 17, 2.4 if k == "parallel" else 1.9)
            inner_text = False
        elif f == "oct":
            s += octa(x, y, w, h, FCLS["control"], 1.8) + glyph({"guard": "shield", "approval": "person"}[k], cx, cy, 18)
            inner_text = False
        elif f == "ev":
            kind, m = k.split(":")
            s += circle_event(cx, cy, 19, {"start": "start", "end": "end", "mid": "mid"}[kind])
            s += glyph(EVG[m], cx, cy, 16 if kind != "end" else 15)
            inner_text = False
        elif f == "slab":
            s += slab(x, y, w, h, FCLS["model"], 1.8) + glyph("branch" if k == "router" else "layers", x + 30, cy, 15)
            tx = x + 46
        if inner_text:
            if n["sub"]:
                s += f'<text x="{tx}" y="{cy-3}" class="nl b">{esc(n["label"])}</text><text x="{tx}" y="{cy+13}" class="nl s">{esc(n["sub"])}</text>'
            else:
                s += f'<text x="{tx}" y="{cy+4.5}" class="nl b">{esc(n["label"])}</text>'
        elif n["lab"] == "nw":
            s += f'<text x="{x + w*0.3}" y="{y + 6}" text-anchor="end" class="nl b">{esc(n["label"])}</text>'
        elif n["lab"] == "ne":
            s += f'<text x="{x + w*0.72}" y="{y + 8}" class="nl b">{esc(n["label"])}</text>'
        elif n["lab"] == "w":
            for i, line in enumerate(n["label"].split("\n")):
                s += f'<text x="{x - 6}" y="{cy - 3 + i*15}" text-anchor="end" class="nl b">{esc(line)}</text>'
        elif n["lab"] == "e":
            s += f'<text x="{x + w + 8}" y="{cy - 8}" class="nl b">{esc(n["label"])}</text>'
        else:
            ly = y + h + 15
            for i, line in enumerate(n["label"].split("\n")):
                s += f'<text x="{cx}" y="{ly + i*15}" text-anchor="middle" class="nl b">{esc(line)}</text>'
            if n["sub"]:
                s += f'<text x="{cx}" y="{ly + 15*len(n["label"].split(chr(10)))}" text-anchor="middle" class="nl s">{esc(n["sub"])}</text>'
        # badges
        if n["badge"]:
            bw = len(n["badge"]) * 6.6 + 14
            bx, by = x + w - bw + 6, y - 9
            if f in ("dia", "oct", "ev"): bx, by = x + w - 8, y - 6
            s += (f'<rect x="{bx}" y="{by}" width="{bw}" height="18" rx="9" class="badge" stroke="currentColor" stroke-width="1.2"/>'
                  f'<text x="{bx + bw/2}" y="{by + 13}" text-anchor="middle" class="bl">{esc(n["badge"])}</text>')
        if n["loop"]:
            s += f'<circle cx="{cx}" cy="{y+h}" r="10" class="paper" stroke="currentColor" stroke-width="1.4"/>' + glyph("loop", cx, y + h, 12, 1.5)
        if n["lock"]:
            s += f'<circle cx="{x+2}" cy="{y+2}" r="10" class="paper" stroke="currentColor" stroke-width="1.4"/>' + glyph("lock", x + 2, y + 2.5, 11, 1.4)
        return f'<g>{s}</g>'

    def render(self, label):
        out = [f'<svg viewBox="0 0 {self.W} {self.H}" class="dg" role="img" aria-label="{esc(label)}">', self.defs()]
        for y, h, lab in self.bands:
            out.append(f'<rect x="0" y="{y}" width="{self.W}" height="{h}" class="mband"/>'
                       f'<path d="M0 {y}H{self.W}" stroke="currentColor" stroke-width="1" stroke-dasharray="2 4" opacity=".5"/>'
                       f'<text x="16" y="{y+20}" class="el b">{esc(lab)}</text>')
        for b in self.boxes:
            out.append(self.draw_box(b))
        routed = [(e, self.route(e)) for e in self.edges]
        for e, pts in routed:
            out.append(self.draw_edge(e, pts))
        for n in self.nodes.values():
            out.append(self.draw_node(n))
        for e, pts in routed:
            if e["gate"] and e["t"] != "runs":
                out.append(self.gates(pts))
        out.append("</svg>")
        return "".join(out)
