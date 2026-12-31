// draw.io (diagrams.net) export: a .drawio file with native, editable shapes.
//
// Positions and routes come from the same layout() the SVG renderer uses, so
// both show the same picture. Boxes are containers, connectors are attached to
// the elements they join, and marks are parts of the element they sit on.
// Every shape and connector carries its AMN kind in an `amn` property, with the
// names the draw.io library uses (libraries/drawio). See docs/drawio.md.

import { GATE_GLYPHS, familyOf, gateBy, SITE_URL, TYPE_GLYPHS } from './catalogue.js';
import { ENV_GLYPH, GLYPHS, KIND_GLYPH, FAMILY_CLASS, textWidth, esc, f, docPath } from './render/glyphs.js';
import { BRIEF, layout, ORDER_STEP } from './render/layout.js';
import {
  legendItems, legendWidth, keyColumnWidth, MAX_KEY_ROWS, SAMPLE_W, SAMPLE_H, ITEM_H, PAD, TITLE_H,
} from './render/legend.js';
import { ROW_ICON, ROW_MARK, ROW_SIDE, ROW_TEXT_X, rowLineY } from './render/collapse.js';
import { THEMES, typedGlyph, eventGlyph, depth, pointAlong, CREDIT_TEXT, CREDIT_H, creditWidth } from './render/svg.js';

const T = THEMES.light;
const INK = T.ink;
const PAPER = T.paper;

// ---------------------------------------------------------------- encoding

const B64 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

/** Base64 of a list of byte values. Works the same in Node and browsers. */
function base64(bytes) {
  let s = '';
  for (let i = 0; i < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | ((bytes[i + 1] || 0) << 8) | (bytes[i + 2] || 0);
    s += B64[n >> 18] + B64[(n >> 12) & 63] + (i + 1 < bytes.length ? B64[(n >> 6) & 63] : '=') + (i + 2 < bytes.length ? B64[n & 63] : '=');
  }
  return s;
}

const asciiBytes = (s) => Array.from(s, (c) => c.charCodeAt(0));

/**
 * draw.io's encoding for inline shapes: base64(raw deflate(encodeURIComponent(xml))).
 * The deflate stream uses stored blocks, which every inflater reads, so this
 * needs no compression library and stays synchronous.
 */
export function drawioEncode(xml) {
  const data = asciiBytes(encodeURIComponent(xml));
  const out = [];
  for (let i = 0; i < data.length; i += 65535) {
    const part = data.slice(i, i + 65535), n = part.length;
    out.push(i + n >= data.length ? 1 : 0, n & 255, n >> 8, ~n & 255, (~n >> 8) & 255);
    for (const b of part) out.push(b);
  }
  return base64(out);
}

// ---------------------------------------------------------------- stencils

/** SVG path data (the commands AMN's glyphs use) as draw.io stencil steps. */
function stencilPath(d, k = 1, ox = 0, oy = 0) {
  const tok = d.match(/[A-Za-z]|[-+]?(?:\d+\.?\d*|\.\d+)/g) || [];
  const X = (v) => f(v * k + ox), Y = (v) => f(v * k + oy);
  let s = '', cmd = '', x = 0, y = 0, sx = 0, sy = 0, ctrl = null, i = 0;
  const num = () => Number(tok[i++]);
  while (i < tok.length) {
    if (/[A-Za-z]/.test(tok[i])) cmd = tok[i++];
    const last = ctrl;
    ctrl = null;
    switch (cmd) {
      case 'M': x = sx = num(); y = sy = num(); s += `<move x="${X(x)}" y="${Y(y)}"/>`; cmd = 'L'; break;
      case 'L': x = num(); y = num(); s += `<line x="${X(x)}" y="${Y(y)}"/>`; break;
      case 'H': x = num(); s += `<line x="${X(x)}" y="${Y(y)}"/>`; break;
      case 'V': y = num(); s += `<line x="${X(x)}" y="${Y(y)}"/>`; break;
      case 'C': case 'S': {
        const [x1, y1] = cmd === 'C' ? [num(), num()] : last ? [2 * x - last[0], 2 * y - last[1]] : [x, y];
        const x2 = num(), y2 = num();
        x = num(); y = num(); ctrl = [x2, y2];
        s += `<curve x1="${X(x1)}" y1="${Y(y1)}" x2="${X(x2)}" y2="${Y(y2)}" x3="${X(x)}" y3="${Y(y)}"/>`;
        break;
      }
      case 'A': {
        const rx = num(), ry = num(), rot = num(), large = num(), sweep = num();
        x = num(); y = num();
        s += `<arc rx="${f(rx * k)}" ry="${f(ry * k)}" x-axis-rotation="${f(rot)}" large-arc-flag="${large}" sweep-flag="${sweep}" x="${X(x)}" y="${Y(y)}"/>`;
        break;
      }
      case 'Z': s += '<close/>'; x = sx; y = sy; break;
      default: throw new Error(`drawio: unsupported path command '${cmd}'`);
    }
  }
  return `<path>${s}</path>`;
}

function stencil(w, h, body) {
  return `shape=stencil(${drawioEncode(`<shape w="${f(w)}" h="${f(h)}" aspect="variable" strokewidth="inherit"><foreground>${body}</foreground></shape>`)});`;
}

/** Closed polygons, back to front, as one stencil. */
const polygons = (w, h, ...list) => stencil(w, h, list.map((ps) =>
  stencilPath('M' + ps.map((p) => p.map(f).join(' ')).join('L') + 'Z') + '<fillstroke/>').join(''));

const attr = (s, name, dflt = 0) => { const m = s.match(new RegExp(`(?:^|\\s)${name}="([^"]*)"`)); return m ? (name === 'd' || name === 'class' || name === 'transform' ? m[1] : Number(m[1])) : dflt; };

/** A glyph as a 16 x 16 stencil. */
function glyphStencil(name) {
  let body = '';
  for (const [, tag, a] of GLYPHS[name].matchAll(/<(path|circle|rect)\s([^>]*?)\/>/g)) {
    if (tag === 'path') {
      const tf = String(attr(a, 'transform', '')).match(/translate\((\S+) (\S+)\) scale\((\S+)\)/);
      const [tx, ty, k] = tf ? tf.slice(1).map(Number) : [0, 0, 1];
      body += stencilPath(attr(a, 'd', ''), k, tx + 8, ty + 8) + '<stroke/>';
    } else if (tag === 'circle') {
      const r = attr(a, 'r');
      body += `<ellipse x="${f(attr(a, 'cx') - r + 8)}" y="${f(attr(a, 'cy') - r + 8)}" w="${f(2 * r)}" h="${f(2 * r)}"/>` +
        (attr(a, 'class', '') === 'gf' ? '<fillstroke/>' : '<stroke/>');
    } else {
      const w = attr(a, 'width'), h = attr(a, 'height'), rx = attr(a, 'rx');
      const at = `x="${f(attr(a, 'x') + 8)}" y="${f(attr(a, 'y') + 8)}" w="${f(w)}" h="${f(h)}"`;
      body += (rx ? `<roundrect ${at} arcsize="${f((rx / Math.min(w, h)) * 100)}"/>` : `<rect ${at}/>`) + '<stroke/>';
    }
  }
  return stencil(16, 16, body);
}

/** A glyph as a small embedded SVG picture, for apps that skip inline shapes. */
function glyphImage(name, sw) {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64" viewBox="-9 -9 18 18" fill="none" stroke="${INK}" ` +
    `stroke-width="${f(sw)}" stroke-linecap="round" stroke-linejoin="round">` +
    GLYPHS[name].replace(/class="gf"/g, `fill="${INK}"`).replace(/class="gp"/g, `fill="${PAPER}"`) + '</svg>';
  // draw.io leaves ";base64" out of data addresses, because ";" ends a style entry
  return `shape=image;imageAspect=0;image=data:image/svg+xml,${base64(asciiBytes(svg))};`;
}

// ---------------------------------------------------------------- cells

const FONT = 'fontFamily=Helvetica;html=1;';
const PART = 'part=1;movable=0;resizable=0;rotatable=0;editable=0;';

class Cells {
  constructor(icons) {
    this.icons = icons;
    this.out = [];
    this.n = 0;
  }

  cell({ id, value = '', style, parent = '1', props, link, geo, kind, more = '' }) {
    const cid = id || `p${++this.n}`;
    const core = `style="${esc(style)}" ${kind}="1" parent="${esc(parent)}"${more}`;
    if (props || link) {
      const extra = Object.entries({ ...props, link }).filter(([, v]) => v != null && v !== '').map(([k, v]) => ` ${k}="${esc(v)}"`).join('');
      this.out.push(`<UserObject label="${esc(value)}"${extra} id="${esc(cid)}"><mxCell ${core}>${geo}</mxCell></UserObject>`);
    } else {
      this.out.push(`<mxCell id="${esc(cid)}" value="${esc(value)}" ${core}>${geo}</mxCell>`);
    }
    return cid;
  }

  /** A shape. x and y are relative to the parent. */
  vertex(style, x, y, w, h, o = {}) {
    return this.cell({ ...o, style, kind: 'vertex', geo: `<mxGeometry x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" as="geometry"/>` });
  }

  /** A shape that belongs to its parent: a click selects the parent. */
  part(style, x, y, w, h, parent, value = '') {
    return this.vertex(PART + style, x, y, w, h, { parent, value, more: ' connectable="0"' });
  }

  /** A shape that rides on a connector, `at` a fraction of its length, moved by [dx, dy]. */
  onEdge(style, [t, dx, dy], w, h, parent, value = '') {
    return this.cell({ style, value, parent, kind: 'vertex', more: ' connectable="0"',
      geo: `<mxGeometry x="${fine(2 * t - 1)}" width="${f(w)}" height="${f(h)}" relative="1" as="geometry"><mxPoint x="${f(dx - w / 2)}" y="${f(dy - h / 2)}" as="offset"/></mxGeometry>` });
  }

  glyph(name, cx, cy, size, sw, parent) {
    if (!GLYPHS[name]) return;
    if (this.icons === 'image') {
      const s = size * (18 / 16);
      this.part(glyphImage(name, (sw * 16) / size), cx - s / 2, cy - s / 2, s, s, parent);
    } else {
      this.part(glyphStencil(name) + `strokeColor=${INK};fillColor=${INK};strokeWidth=${f(sw)};`, cx - size / 2, cy - size / 2, size, size, parent);
    }
  }

  det(cx, cy, parent, s = 9) {
    this.part(`rounded=0;fillColor=${INK};strokeColor=none;`, cx - s / 2, cy - s / 2, s, s, parent);
  }

  warn(cx, cy, parent, s = 20) {
    const k = s / 20;
    this.part(stencil(20, 17, stencilPath('M10 0L20 17H0Z') + '<fillstroke/><linecap cap="round"/>' + stencilPath('M10 6V11M10 14.2V14.4') + '<stroke/>') +
      `fillColor=${PAPER};strokeColor=${INK};strokeWidth=1.5;`, cx - 10 * k, cy - 9 * k, 20 * k, 17 * k, parent);
  }

  disc(cx, cy, r, parent) {
    this.part(`ellipse;fillColor=${PAPER};strokeColor=${INK};strokeWidth=1.4;`, cx - r, cy - r, 2 * r, 2 * r, parent);
  }

  text(value, x, y, w, h, parent, style = '') {
    return this.vertex(`text;${FONT}strokeColor=none;fillColor=none;align=left;verticalAlign=middle;whiteSpace=nowrap;spacing=0;fontColor=${INK};${style}`, x, y, w, h, { value, parent });
  }
}

const fine = (v) => String(Math.round(v * 1e4) / 1e4);
const PILL = `rounded=1;absoluteArcSize=1;arcSize=20;${FONT}spacing=0;fontColor=${INK};strokeColor=${INK};`;
const NOTE = (s) => `<span style="font-weight:normal;font-size:11.5px;color:#555555">${esc(s)}</span>`;

/** Name in bold, then the smaller lines, broken where the layout broke them. */
const labelHtml = (lines, sub) => [...lines.map((l) => `<b>${esc(l)}</b>`), ...sub.map(NOTE)].join('<br>');

/**
 * The outline of an element: its style and the space it takes, relative to the
 * box the layout gave it. `s` is a drawing shape name from the layout.
 */
function outline(s, kind, w, h, sw, dash) {
  const line = `strokeWidth=${f(sw)};` + (dash ? `dashed=1;dashPattern=${dash};` : '');
  const at = (style, x = 0, y = 0, ww = w, hh = h) => ({ style: style + line, x, y, w: ww, h: hh });
  switch (s) {
    case 'cap': {
      if (kind !== 'mcp-server') return at(`shape=hexagon;perimeter=hexagonPerimeter2;fixedSize=1;size=${f(h * 0.34)};`);
      const hex = (x, y) => [[x + h * 0.34, y], [x + w - h * 0.34, y], [x + w, y + h / 2], [x + w - h * 0.34, y + h], [x + h * 0.34, y + h], [x, y + h / 2]];
      const d = Math.min(5, h * 0.11);
      return at(polygons(w + d, h + d, hex(d, 0), hex(0, d)), 0, -d, w + d, h + d);
    }
    case 'doc': {
      const [d, fold] = docPath(0, 0, w, h, kind === 'artifact');
      return at(stencil(w, h, stencilPath(d) + '<fillstroke/>' + (fold ? stencilPath(fold) + '<stroke/>' : '')));
    }
    case 'cyl': return at(`shape=cylinder3;boundedLbl=0;backgroundOutline=1;size=${f(Math.max(3, h * 0.13))};`);
    case 'slab': return at(`shape=parallelogram;perimeter=parallelogramPerimeter;fixedSize=1;size=${f(h * 0.42)};`);
    case 'dia': return at('rhombus;');
    case 'hook': {
      const n = Math.min(9, h * 0.2);
      return at(polygons(w, h, [[0, 0], [w, 0], [w, h], [0, h], [0, h / 2 + n], [n, h / 2], [0, h / 2 - n]]));
    }
    case 'oct': {
      const c = Math.min(w, h) * 0.29;
      return at(polygons(w, h, [[c, 0], [w - c, 0], [w, c], [w, h - c], [w - c, h], [c, h], [0, h - c], [0, c]]));
    }
    case 'ev': {
      // the end event's thick line stays inside the circle, as in the SVG
      const r = Math.min(w, h) / 2 - (kind === 'end' ? sw / 2 : 0);
      return at('ellipse;', w / 2 - r, h / 2 - r, 2 * r, 2 * r);
    }
    default: return at(`rounded=1;absoluteArcSize=1;arcSize=${h > 30 ? 24 : 14};`);
  }
}

const tint = (family, kind, on) => (kind === 'external-system' ? T.ext : on ? T.tint[FAMILY_CLASS[family]] || PAPER : PAPER);

// where the library's name for a symbol differs from the model's value
const TRIGGER_ID = { event: 'webhook', parent: 'spawn' };
const OUTCOME_ID = { returned: 'result' };

/** The name this symbol has in the draw.io library. */
function libraryName(kind, el, delegated) {
  const typed = (v, ids = {}) => (v ? `${kind}-${ids[v] || v}` : kind);
  switch (kind) {
    case 'agent': return delegated ? 'agent-delegated' : 'agent';
    case 'start': return typed(el.trigger, TRIGGER_ID);
    case 'end': return typed(el.outcome, OUTCOME_ID);
    case 'gate': return gateBy(el) === 'human' ? 'gate' : `gate-${gateBy(el)}`;
    case 'store': case 'tool': return TYPE_GLYPHS[kind][el.type] ? typed(el.type) : kind;
    default: return kind;
  }
}

/** An element's outline, placed on the page. Line ends are measured against this rectangle. */
function nodeOutline(n, dash) {
  // the event circle has a fixed radius of 19, centred in its box
  const event = n.m.shape === 'ev', w = event ? 38 : n.w, h = event ? 38 : n.h;
  const o = outline(n.m.shape, n.kind, w, h, event ? (n.kind === 'end' ? 4.2 : 1.6) : 1.8, dash);
  return { ...o, x: n.x + (n.w - w) / 2 + o.x, y: n.y + (n.h - h) / 2 + o.y };
}

/** A line of a collapsed agent's list: the small symbol, its name (editable) and what the notes say. */
function drawRow(C, n, r, id, x, y, tinted) {
  const at = (i) => y + rowLineY(r, i) - 4, mid = at(0);
  const { w, h } = ROW_ICON, g = typedGlyph(r.kind, r.el, 'none'), family = familyOf(r.el);
  const o = outline(SHAPE[r.kind] || 'cap', r.kind, w, h, 1.3);
  const fade = r.inferred ? 'opacity=55;textOpacity=55;' : '';
  C.part(`${o.style}strokeColor=${INK};fillColor=${tint(family, r.kind, tinted)};${fade}`, x + ROW_ICON.x + o.x, mid - h / 2 + o.y, o.w, o.h, id);
  C.glyph(g, x + ROW_ICON.x + w / 2, mid + (r.kind === 'store' ? 2 : 0), 10, 1.3, id);
  if (r.det) C.det(x + ROW_ICON.x + 1, mid - h / 2 + 1, id, 7);
  C.text(r.lines.map(esc).join('<br>'), x + ROW_TEXT_X, mid - 8, r.textW + 8, 15 * r.lines.length, id, `fontSize=12;${fade}`);
  if (r.under.length) C.text(r.under.map(esc).join('<br>'), x + ROW_TEXT_X, at(r.lines.length) - 8, n.w - ROW_TEXT_X, 15 * r.under.length, id, 'fontSize=11;fontColor=#555555;');
  if (r.beside) C.text(esc(r.beside), x + n.w - ROW_SIDE - 200, mid - 8, 200, 16, id, 'align=right;fontSize=11;fontColor=#555555;');
  let mx = x + r.markX + ROW_MARK / 2;
  const my = at(r.lines.length - 1);
  const pill = (style, k, size) => { const pw = pillWidth(k, size); C.part(style, mx - pw / 2, my - 9, pw, 18, id, esc(k)); mx += ROW_MARK; };
  if (r.untrusted) { C.warn(mx, my, id, 14); mx += ROW_MARK; }
  if (r.lock) { C.glyph('lock', mx, my, 11, 1.4, id); mx += ROW_MARK; }
  for (const k of r.order) pill(ORDER, k, 11);
  for (const k of r.steps) pill(STEP, k, 10);
}

function drawNode(C, n, id, parent, ox, oy, tinted) {
  const { m, kind, el } = n;
  const dash = n.delegated && m.shape === 'act' ? '5 3' : el.inferred ? '4 3' : null;
  const o = nodeOutline(n, dash);
  const bx = o.x, by = o.y;
  let style = o.style + FONT + `fontSize=13;fontColor=${INK};strokeColor=${INK};fillColor=${tint(n.family, kind, tinted)};recursiveResize=0;`;
  if (el.inferred) style += 'opacity=55;textOpacity=55;';
  if (m.inside) {
    style += `whiteSpace=nowrap;align=left;verticalAlign=${m.rows || m.brief ? 'top' : 'middle'};spacing=0;spacingLeft=${f(m.tx)};`;
    if (m.shape === 'cyl') style += 'spacingTop=9;';
    if (m.rows || m.brief) style += `spacingTop=${f(((m.nameH || m.head) - 16 * m.lines.length - 14 * m.sub.length) / 2 - 5)};`;
    if (n.y > by) style += `spacingTop=${f(n.y - by)};`; // the MCP server's second hexagon
  } else {
    style += 'whiteSpace=nowrap;verticalLabelPosition=bottom;labelPosition=center;align=center;verticalAlign=top;spacingTop=2;';
  }
  C.vertex(style, bx - ox, by - oy, o.w, o.h, { id, parent, value: labelHtml(m.lines, m.sub),
    props: { amn: libraryName(kind, el, n.delegated), amnId: n.id, tooltip: esc(el.description || '') } });

  // everything below sits on the shape: positions from svg.js, made relative to it
  const x = n.x - bx, y = n.y - by, cx = x + n.w / 2, cy = y + (m.nameH || (m.rows ? m.head : n.h)) / 2;
  const { w, h } = n;
  switch (m.shape) {
    case 'act': C.glyph(KIND_GLYPH[kind] || 'spark', x + 24, cy, 18, 1.75, id); break;
    case 'cap': C.glyph(typedGlyph(kind, el, 'wrench'), x + 30, cy, 16, 1.75, id); break;
    case 'doc': C.glyph(KIND_GLYPH[kind] || 'lines', x + 20, cy - 3, 15, 1.75, id); break;
    case 'cyl': C.glyph(typedGlyph(kind, el, 'clock'), x + 20, cy + 3, 15, 1.75, id); break;
    case 'slab': C.glyph(KIND_GLYPH[kind] || 'layers', x + 30, cy, 15, 1.75, id); break;
    case 'hook': C.glyph(KIND_GLYPH.hook, x + 24, cy, 16, 1.75, id); break;
    case 'oct': C.glyph(GATE_GLYPHS[gateBy(el)], cx, cy, 18, 1.75, id); break;
    case 'ev': C.glyph(eventGlyph(n), cx, cy, kind === 'end' ? 15 : 16, 1.75, id); break;
    default:
  }
  if (m.brief) {
    C.part(`line;strokeColor=${INK};strokeWidth=1;opacity=35;`, x, y + m.nameH - 5, w, 10, id);
    const fade = el.inferred ? 'textOpacity=55;' : '';
    for (const r of m.brief) {
      C.text(`<b>${r.word}</b>`, x + BRIEF.x, y + r.y - 1, BRIEF.textX - BRIEF.x, 16, id, `fontSize=11.5;${fade}`);
      C.text(r.lines.map(esc).join('<br>'), x + BRIEF.textX, y + r.y - 1, w - BRIEF.textX, BRIEF.line * r.lines.length + 2, id, `fontSize=11.5;${fade}`);
    }
  }
  if (m.rows) {
    C.part(`line;strokeColor=${INK};strokeWidth=1;opacity=35;`, x, y + m.head - 5, w, 10, id);
    for (const r of m.rows) drawRow(C, n, r, id, x, y, tinted);
  }
  if (m.badge) {
    const [px, py] = m.inside ? [x + w - m.badgeW + 6, y - 9] : [x + w - 8, y - 6];
    C.part(`${PILL}strokeWidth=1.2;fillColor=${T.badge};fontSize=10.5;fontStyle=1;whiteSpace=nowrap;`, px, py, m.badgeW, 18, id, esc(m.badge));
  }
  if (m.loop) {
    const lx = m.inside ? cx : x + w, ly = m.inside ? y + h : y + h - 4;
    if (m.loopText) {
      const px = m.inside ? lx - m.loopW / 2 : lx - 10;
      C.part(`${PILL}strokeWidth=1.4;fillColor=${PAPER};fontSize=10.5;fontStyle=1;whiteSpace=nowrap;align=left;spacingLeft=21;`, px, ly - 10, m.loopW, 20, id, esc(m.loopText));
      C.glyph('loop', px + 11, ly, 11, 1.5, id);
    } else {
      C.disc(lx, ly, 10, id);
      C.glyph('loop', lx, ly, 12, 1.5, id);
    }
  }
  if (m.lock) { C.disc(x + 2, y + 2, 10, id); C.glyph('lock', x + 2, y + 2.5, 11, 1.4, id); }
  if (m.untrusted) C.warn(x + (m.lock || m.det ? 26 : 3), y + 2, id);
  if (m.det) {
    if (m.lock) C.det(x + 2, y + h - 2, id);
    else { const d = m.shape === 'oct' || m.shape === 'dia' ? 4 : 1; C.det(x + d, y + d, id); }
  }
}

function drawContainer(C, c, id, parent, ox, oy) {
  const el = c.el || {};
  const outside = el.trust === 'third-party' || el.trust === 'untrusted';
  const box = outside ? 'rounded=0;dashed=1;dashPattern=9 4 2 4;fillColor=none;'
    : `swimlane;startSize=6;horizontal=1;swimlaneLine=0;swimlaneFillColor=none;rounded=0;fillColor=${INK};` + (el.inferred ? 'dashed=1;dashPattern=4 3;opacity=55;' : '');
  C.vertex(`${box}${FONT}strokeColor=${INK};strokeWidth=1.8;container=1;collapsible=0;pointerEvents=0;recursiveResize=0;`, c.x - ox, c.y - oy, c.w, c.h, { id, parent,
    props: { amn: outside && !ENV_GLYPH[el.env] ? 'env-third-party' : `env-${el.env || 'none'}`, amnId: c.virtual ? null : c.id } });
  // the tab holds the name, so it can be edited with a double-click
  const tab = C.vertex(`rounded=1;absoluteArcSize=1;arcSize=8;${FONT}fontSize=13;fontStyle=1;fontColor=${INK};strokeColor=${INK};fillColor=${PAPER};strokeWidth=1.6;` +
    'whiteSpace=nowrap;align=left;verticalAlign=middle;spacing=0;spacingLeft=30;recursiveResize=0;', 0, -28, c.tabW, 28, { parent: id, value: esc(c.label), more: ' connectable="0"' });
  C.glyph(outside && !ENV_GLYPH[el.env] ? 'lock' : ENV_GLYPH[el.env] || 'server', 16, 14, 15, 1.6, tab);
  if (outside && ENV_GLYPH[el.env]) C.glyph('lock', c.tabW - 14, 14, 12, 1.5, tab);
  if (el.deterministic === true) C.det(1, 1, tab);
  if (c.sub) C.text(NOTE(c.sub), 12, 10, textWidth(c.sub, 11.5) + 8, 18, id);
}

// line style per connector, matching svg.js
const ARROW = {
  fill: (e) => `${e}Arrow=block;${e}Fill=1;${e}Size=6;`,
  open: (e) => `${e}Arrow=open;${e}Fill=0;${e}Size=7;`,
  vee: (e) => `${e}Arrow=open;${e}Fill=0;${e}Size=5;`,
  dopen: (e) => `${e}Arrow=doubleBlock;${e}Fill=0;${e}Size=6;`,
  dot: (e) => `${e}Arrow=oval;${e}Fill=0;${e}Size=7;`,
  sq: (e) => `${e}Arrow=box;${e}Fill=1;${e}Size=5;`,
};
const LINE = {
  sequence: [1.7, '', 'fill'], delegate: [1.7, '', 'open', 'dot'], handoff: [1.7, '', 'dopen'], invoke: [1.2, '', 'vee'],
  read: [1.7, '1 3', 'open'], write: [1.7, '1 3', 'open'], 'read-write': [1.7, '1 3', 'open', 'open'],
  attach: [1.4, '2 3', 'sq'], 'runs-on': [1.2, '', 'vee'],
};

function lineStyle(kind, inferred) {
  const [sw, dash0, end, start] = LINE[kind] || LINE.sequence;
  const dash = dash0 || (inferred ? '3 3' : '');
  return `edgeStyle=orthogonalEdgeStyle;rounded=1;arcSize=14;${FONT}fontSize=11.5;fontColor=${INK};labelBackgroundColor=${PAPER};strokeColor=${INK};strokeWidth=${f(sw)};` +
    (dash ? `dashed=1;dashPattern=${dash};` : '') + ARROW[end]('end') + (start ? ARROW[start]('start') : 'startArrow=none;');
}

/** Where a page point falls on a route: [fraction of its length, dx, dy from there]. */
function place(pts, [x, y]) {
  let total = 0, best = [Infinity, 0, 0, 0];
  for (let i = 0; i + 1 < pts.length; i++) {
    const [ax, ay] = pts[i], ux = pts[i + 1][0] - ax, uy = pts[i + 1][1] - ay, len = Math.hypot(ux, uy);
    if (!len) continue;
    const k = Math.max(0, Math.min(1, ((x - ax) * ux + (y - ay) * uy) / (len * len)));
    const dx = x - ax - k * ux, dy = y - ay - k * uy, d = Math.hypot(dx, dy);
    if (d < best[0]) best = [d, total + k * len, dx, dy];
    total += len;
  }
  return [total ? best[1] / total : 0.5, best[2], best[3]];
}

function points(pts, ox, oy) {
  const p = ([x, y], as) => `<mxPoint x="${f(x - ox)}" y="${f(y - oy)}"${as ? ` as="${as}"` : ''}/>`;
  const mid = pts.slice(1, -1);
  return p(pts[0], 'sourcePoint') + p(pts[pts.length - 1], 'targetPoint') + (mid.length ? `<Array as="points">${mid.map((q) => p(q)).join('')}</Array>` : '');
}

const between = (v, a, len) => fine(len ? (v - a) / len : 0.5);

function drawEdge(C, e, id, boxes, parent, ox, oy) {
  const pts = e.points, a = boxes.get(e.from), b = boxes.get(e.to), first = pts[0], last = pts[pts.length - 1];
  const end = (name, box, [x, y]) => (box ? `${name}X=${between(x, box.x, box.w)};${name}Y=${between(y, box.y, box.h)};${name}Dx=0;${name}Dy=0;${name}Perimeter=0;` : '');
  const c = e.connector || {};
  const style = lineStyle(e.kind, c.inferred) + end('exit', a, first) + end('entry', b, last);
  let value = '', gx = '', offset = '';
  if ((e.label || e.context) && e.labelPos) {
    const lines = e.labelBox.lines;
    value = lines.map((l, i) => (e.context && i === lines.length - 1 ? `<i>${esc(l)}</i>` : esc(l))).join('<br>');
    const [t, dx, dy] = place(pts, e.labelPos);
    gx = ` x="${fine(2 * t - 1)}"`;
    offset = `<mxPoint x="${f(dx)}" y="${f(dy)}" as="offset"/>`;
  }
  C.cell({ id, value, style, parent, kind: 'edge', more: (a ? ` source="${esc(a.id)}"` : '') + (b ? ` target="${esc(b.id)}"` : ''),
    props: { amn: e.kind === 'handoff' ? 'delegate-no-return' : e.kind, amnImplied: c.synthetic ? 'true' : null },
    geo: `<mxGeometry${gx} relative="1" as="geometry">${points(pts, ox, oy)}${offset}</mxGeometry>` });
  for (const g of e.gates) {
    const v = g.o === 'v', w = v ? 8 : 14, h = v ? 14 : 8;
    C.onEdge(riskyMark(v), place(pts, [g.x, g.y]), w, h, id);
  }
  if (c.synthetic) return;
  if (e.card != null && e.card !== '') {
    const t = e.card === '*' ? '× each' : '×' + e.card, w = textWidth(t, 11.5, true) + 2, next = pts[1] || first;
    const hor = Math.abs(next[1] - first[1]) < 0.5, back = next[0] < first[0];
    const mid = hor ? [first[0] + (8 + w / 2) * (back ? -1 : 1), first[1] - 11] : [first[0] + 8 + w / 2, first[1] + 14 * Math.sign(next[1] - first[1] || 1)];
    C.onEdge(`text;${FONT}spacing=0;align=center;verticalAlign=middle;fontSize=11.5;fontStyle=1;fontColor=${INK};`, place(pts, mid), w, 14, id, esc(t));
  }
  if (e.orderPos) {
    e.order.forEach((n, i) => orderMark(C, place(pts, [e.orderPos[0] + (i - (e.order.length - 1) / 2) * ORDER_STEP, e.orderPos[1]]), n, id));
  }
  if (e.steps && e.steps.length) {
    const [x, y] = e.stepPos || pointAlong(pts, 0.32);
    e.steps.forEach((n, i) => { C.onEdge(STEP, place(pts, [x + i * 20, y]), pillWidth(n, 10), 18, id, esc(n)); });
  }
}

const riskyMark = (v) => stencil(v ? 8 : 14, v ? 14 : 8, (v ? '<roundrect x="0" y="0" w="8" h="14" arcsize="18"/>' : '<roundrect x="0" y="0" w="14" h="8" arcsize="18"/>') +
  '<fillstroke/>' + stencilPath(v ? 'M4 0V14' : 'M0 4H14') + '<stroke/>') + `fillColor=${PAPER};strokeColor=${INK};strokeWidth=1.5;`;
const STEP = `${PILL}fillColor=${INK};fontColor=${PAPER};fontSize=10;fontStyle=1;`;
const pillWidth = (n, size) => Math.max(18, textWidth(String(n), size, true) + 10);
const ORDER = `${PILL}strokeWidth=1.5;fillColor=${PAPER};fontSize=11;fontStyle=1;`;
const orderMark = (C, at, n, id) => C.onEdge(ORDER, at, pillWidth(n, 11), 18, id, esc(n));

// ---------------------------------------------------------------- key

const SHAPE = { store: 'cyl', prompt: 'doc', skill: 'doc', artifact: 'doc', hook: 'hook', gate: 'oct', decision: 'dia', gateway: 'slab', model: 'slab', start: 'ev', end: 'ev' };

function drawKey(C, L, W, top, tinted) {
  const items = legendItems(L);
  if (!items.length) return 0;
  const colW = keyColumnWidth(items), rows = Math.min(MAX_KEY_ROWS, items.length);
  const height = TITLE_H + rows * ITEM_H + PAD;
  const key = C.vertex(`group;${FONT}container=1;collapsible=0;recursiveResize=0;fillColor=none;strokeColor=none;`, 0, top, W, height, { id: 'key', props: { amn: 'key' }, more: ' connectable="0"' });
  C.vertex(`line;strokeColor=${INK};strokeWidth=1;opacity=25;`, PAD, -4, W - 2 * PAD, 10, { parent: key });
  C.text(`<b>Key</b> &nbsp;${NOTE('AMN symbols used in this diagram')}`, PAD, 8, 260, 18, key, 'fontSize=11.5;');
  items.forEach((it, i) => {
    const x = PAD + Math.floor(i / rows) * colW, y = TITLE_H + (i % rows) * ITEM_H;
    sample(C, it, x, y, key, tinted);
    C.text(esc(it.label), x + SAMPLE_W + 10, y, textWidth(it.label, 12) + 8, SAMPLE_H, key, 'fontSize=11.5;');
  });
  return height;
}

function sample(C, it, x, y, key, tinted) {
  const cx = x + SAMPLE_W / 2, cy = y + SAMPLE_H / 2;
  const line = (kind, extra = '') => C.cell({ style: lineStyle(kind, false) + extra, parent: key, kind: 'edge',
    geo: `<mxGeometry relative="1" as="geometry">${points([[x + 3, cy], [x + SAMPLE_W - 3, cy]], 0, 0)}</mxGeometry>` });
  if (it.conn) return void line(it.conn);
  if (it.mark) {
    const plain = () => line('sequence', 'endArrow=none;');
    const pill = (w, text, fill, more = '') => C.part(`${PILL}strokeWidth=1.4;fillColor=${fill};fontSize=10.5;fontStyle=1;whiteSpace=nowrap;${more}`, cx - w / 2, cy - 9, w, 18, key, text);
    const box = (more, r) => C.part(`rounded=1;absoluteArcSize=1;arcSize=${r};strokeWidth=1.5;strokeColor=${INK};${more}`, x + 4, y + 3, SAMPLE_W - 8, SAMPLE_H - 6, key);
    switch (it.mark) {
      case 'gate': C.onEdge(riskyMark(true), [0.5, 0, 0], 8, 14, plain()); break;
      case 'order': orderMark(C, [0.5, 0, 0], 1, plain()); break;
      case 'context': C.onEdge(`text;${FONT}align=center;verticalAlign=middle;fontSize=11.5;fontStyle=2;fontColor=${INK};fillColor=${PAPER};spacing=0;`, [0.5, 0, 0], 30, 16, plain(), 'brief'); break;
      case 'row-store': C.text('← →', cx - 16, y, 32, SAMPLE_H, key, 'align=center;fontSize=12;'); break;
      case 'card': C.text('<b>×n</b>', cx - 10, y, 20, SAMPLE_H, key, 'align=center;fontSize=11.5;'); break;
      case 'badge': pill(42, 'Model', T.badge); break;
      case 'limits': pill(46, 'max', PAPER, 'align=left;spacingLeft=20;'); C.glyph('loop', cx - 12, cy, 11, 1.5, key); break;
      case 'loop': C.disc(cx, cy, 10, key); C.glyph('loop', cx, cy, 12, 1.5, key); break;
      case 'lock': C.disc(cx, cy, 10, key); C.glyph('lock', cx, cy + 0.5, 11, 1.4, key); break;
      case 'untrusted': C.warn(cx, cy, key, 22); break;
      case 'det': box(`fillColor=${tint('control', '', tinted)};`, 4); C.det(x + 5, y + 4, key, 8); break;
      case 'inferred': box(`fillColor=${tint('actor', '', tinted)};dashed=1;dashPattern=4 3;opacity=55;`, 14); break;
      default:
    }
    return;
  }
  if (it.kind === 'environment') {
    const ex = x + 4, ey = y + 3, ew = SAMPLE_W - 8, eh = SAMPLE_H - 5;
    C.part(`rounded=0;fillColor=none;strokeColor=${INK};strokeWidth=1.5;${it.el.outside ? 'dashed=1;dashPattern=7 3 2 3;' : ''}`, ex, ey, ew, eh, key);
    if (!it.el.outside) C.part(`rounded=0;fillColor=${INK};strokeColor=none;`, ex, ey - 1, ew, 4, key);
    if (it.el.code) C.det(x + 5, y + 4, key, 8);
    else C.glyph(it.el.outside ? 'lock' : ENV_GLYPH[it.el.env] || 'server', cx, cy + 2, 11, 1.5, key);
    return;
  }
  const shape = SHAPE[it.kind] || (it.family === 'capability' ? 'cap' : 'act');
  const square = shape === 'oct' || shape === 'dia' || shape === 'ev';
  const w = square ? 26 : SAMPLE_W - (shape === 'cyl' || shape === 'doc' ? 16 : 6), h = square ? 26 : 22;
  const o = outline(shape, it.kind, w, h, it.kind === 'end' ? 3 : 1.5, it.delegated ? '4 2.5' : null);
  C.part(`${o.style}strokeColor=${INK};fillColor=${tint(it.family, it.kind, tinted)};`, cx - w / 2 + o.x, cy - h / 2 + o.y, o.w, o.h, key);
  const g = shape === 'ev' ? eventGlyph(it) : shape === 'oct' ? GATE_GLYPHS[gateBy(it.el)] : it.kind === 'model' ? 'none' : typedGlyph(it.kind, it.el, 'none');
  C.glyph(g, shape === 'hook' ? cx + 3 : cx, cy + (shape === 'cyl' ? 2 : 0), 11, 1.4, key);
  if (it.kind === 'hook' || (it.kind === 'gate' && it.el.by === 'code')) C.det(cx - w / 2 + 1, cy - h / 2 + 1, key, 7);
}

// ---------------------------------------------------------------- file

/**
 * Export a model as a draw.io file (.drawio): uncompressed XML with native
 * shapes, one page. Lucidchart can import the same file.
 *
 * @param {object} model AMN JSON model
 * @param {{view?: string|object, tint?: boolean, legend?: boolean, credit?: boolean, collapsed?: boolean, icons?: 'shape'|'image'}} [opts]
 *   icons: 'shape' draws the glyphs as draw.io shapes (default), 'image' embeds
 *   them as small SVG pictures, for apps that skip draw.io's inline shapes
 * @returns {string}
 */
export function toDrawio(model, opts = {}) {
  const L = layout(model, opts);
  const tinted = opts.tint !== false;
  const C = new Cells(opts.icons === 'image' ? 'image' : 'shape');
  const credit = opts.credit !== false;
  const W = Math.max(L.width, opts.legend === false ? 0 : legendWidth(L), credit ? creditWidth() : 0);
  const title = model && model.meta && model.meta.title ? String(model.meta.title) : 'AMN diagram';

  if (L.band) {
    const b = L.band;
    C.vertex(`rounded=0;${FONT}fillColor=${T.band};strokeColor=none;align=left;verticalAlign=top;spacing=0;spacingLeft=16;spacingTop=7;fontSize=11.5;fontStyle=1;fontColor=${INK};`,
      0, b.y, W, b.h, { id: 'band', value: esc(b.label), more: ' connectable="0"' });
  }

  const cellId = (id) => `amn-${id}`;
  const containers = Object.values(L.containers).sort((p, q) => depth(p.id, L) - depth(q.id, L));
  const nodes = Object.values(L.nodes);
  const boxes = new Map(containers.map((c) => [c.id, { id: cellId(c.id), x: c.x, y: c.y, w: c.w, h: c.h }]));
  for (const n of nodes) {
    const { x, y, w, h } = nodeOutline(n);
    boxes.set(n.id, { id: cellId(n.id), x, y, w, h });
  }
  /** The cell to put things in, and where its corner is on the page. */
  const home = (id) => (id != null && L.containers[id] ? [cellId(id), L.containers[id].x, L.containers[id].y] : ['1', 0, 0]);
  /** Boxes around an element, innermost first. */
  const around = (id) => {
    const up = [];
    let p = (L.nodes[id] || L.containers[id] || {}).parent;
    while (p != null && L.containers[p] && !up.includes(p)) { up.push(p); p = L.containers[p].parent; }
    return up;
  };
  // A line lives in the innermost box that holds both ends, so it moves with that box.
  // Lines with text come last, so other lines do not cross it.
  const lines = L.edges.map((e, i) => {
    const other = around(e.to);
    return { e, id: `line-${i}`, box: around(e.from).find((p) => other.includes(p)), text: e.labelPos || e.orderPos || (e.steps && e.steps.length) ? 1 : 0 };
  }).sort((p, q) => p.text - q.text);
  const drawLines = (inBox) => {
    for (const l of lines) if ((l.box != null) === inBox) drawEdge(C, l.e, l.id, boxes, ...home(l.box));
  };

  // Back to front, as in the SVG: lines under elements. Boxes have no fill, so lines show through them.
  drawLines(false);
  for (const c of containers) drawContainer(C, c, cellId(c.id), ...home(c.parent));
  drawLines(true);
  for (const n of nodes) drawNode(C, n, cellId(n.id), ...home(n.parent), tinted);
  for (const [id, ns] of Object.entries(L.view.elementSteps || {})) {
    const n = L.nodes[id];
    if (!n) continue;
    const b = boxes.get(id);
    ns.forEach((k, i) => {
      const w = pillWidth(k, 10);
      C.part(STEP, n.x + (n.m.untrusted ? 26 : 4) + i * 22 - w / 2 - b.x, n.y - 11 - b.y, w, 18, cellId(id), esc(k));
    });
  }

  let H = L.height;
  if (opts.legend !== false) H += drawKey(C, L, W, L.height, tinted);
  if (credit) {
    C.vertex(`text;${FONT}strokeColor=none;fillColor=none;align=right;verticalAlign=middle;whiteSpace=nowrap;spacing=0;fontSize=10.5;fontColor=#555555;`,
      W - PAD - creditWidth(), H, creditWidth(), 16, { id: 'credit', value: esc(CREDIT_TEXT), link: SITE_URL });
    H += CREDIT_H;
  }
  return `<mxfile host="${esc(SITE_URL.replace(/^https?:\/\//, ''))}"><diagram id="amn" name="${esc(title)}">` +
    `<mxGraphModel grid="1" gridSize="10" guides="1" tooltips="1" connect="1" arrows="1" fold="1" page="0" pageScale="1" pageWidth="${f(W)}" pageHeight="${f(H)}" math="0" shadow="0">` +
    `<root><mxCell id="0"/><mxCell id="1" parent="0"/>\n${C.out.join('\n')}\n</root></mxGraphModel></diagram></mxfile>\n`;
}
