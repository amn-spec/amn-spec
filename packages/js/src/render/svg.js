// Draw a laid-out AMN model as a standalone SVG string.

import { AMN_NAME, GATE_GLYPHS, SITE_URL, TYPE_GLYPHS, gateBy } from '../catalogue.js';
import {
  f, glyph, rrect, hexa, doc, cyl, diamond, octa, slab, circleEvent, esc, textWidth, hookBox, detMark, warnMark,
  KIND_GLYPH, START_GLYPH, END_GLYPH, ENV_GLYPH, FAMILY_CLASS, orderMark,
} from './glyphs.js';
import { BRIEF, ORDER_STEP } from './layout.js';
import { ROW_ICON, ROW_MARK, ROW_SIDE, ROW_TEXT_X, rowLineY } from './collapse.js';
import { drawLegend, legendWidth } from './legend.js';

/** Glyph for a store or tool, picked by its `type` when it has one. */
export function typedGlyph(kind, el, fallback) {
  const byType = TYPE_GLYPHS[kind] && TYPE_GLYPHS[kind][el.type];
  return byType || KIND_GLYPH[kind] || fallback;
}

const FONT = "Inter,system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";

export const THEMES = {
  light: { ink: '#111', paper: '#fff', band: '#f4f4f4', ext: '#ececec', badge: '#b8f5d0', badgeInk: '#0b0b0b', accent: '#0b5cff',
    tint: { 'f-actor': '#eef3ff', 'f-cap': '#fff4e4', 'f-ctx': '#f5f0fd', 'f-ctl': '#fdf0ef', 'f-model': '#ebf7ef', 'f-event': '#fff' } },
  dark: { ink: '#e6e6e6', paper: '#15171b', band: '#1d2026', ext: '#2c3037', badge: '#1f5c3b', badgeInk: '#eafff1', accent: '#7aa7ff',
    tint: { 'f-actor': '#1b2333', 'f-cap': '#2b2418', 'f-ctx': '#251f30', 'f-ctl': '#2f1f1f', 'f-model': '#182a20', 'f-event': '#15171b' } },
};

export function css(P, theme = 'light', tint = true) {
  const t = THEMES[theme] || THEMES.light;
  const S = `#${P}`;
  let s = `${S}{color:${t.ink};font-family:${FONT}}` +
    `${S} .paper,${S} .sh,${S} .gp{fill:${t.paper}}${S} .bg{fill:${t.paper}}` +
    `${S} .gf{fill:currentColor;stroke:none}${S} .ext{fill:${t.ext}}` +
    `${S} .badge{fill:${t.badge}}${S} .bl{font-size:10.5px;font-weight:600;fill:${t.badgeInk}}` +
    `${S} .mband{fill:${t.band}}${S} .cbox{fill:none}` +
    `${S} text{fill:currentColor}${S} .nl{font-size:13px}${S} .b{font-weight:600}${S} .s{font-size:11.5px;opacity:.72}${S} .el{font-size:11.5px}` +
    `${S} .lim{font-size:10.5px;font-weight:600}${S} .i{font-style:italic}${S} .card{font-size:11.5px;font-weight:700}` +
    `${S} .cr{font-size:10.5px;opacity:.72}${S} .amn-credit:hover .cr{opacity:1;text-decoration:underline}` +
    `${S} .inferred{opacity:.55}` +
    `${S} .hit{stroke:transparent;fill:none;stroke-width:12}` +
    `${S} .stepn{fill:currentColor}${S} .stept{fill:${t.paper};font-size:10px;font-weight:700}` +
    `${S} .hl{color:${t.accent}}${S} .dim{opacity:.18}`;
  if (tint) for (const [k, v] of Object.entries(t.tint)) s += `${S} .sh.${k}{fill:${v}}`;
  s += `${S} .sh.ext{fill:${t.ext}}`;
  return s;
}

/** Extra rules for the rows of the collapsed view. */
const rowCss = (P) => `#${P} .rl{font-size:12px}#${P} .rs{font-size:11px;opacity:.72}#${P} rect.hit{stroke:none;pointer-events:all}#${P} .dim .dim{opacity:1}`;

// connector styles: stroke width, dash, end marker, start marker
const STY = {
  sequence: ['1.7', null, 'fill', null],
  delegate: ['1.7', null, 'open', 'dot'],
  handoff: ['1.7', null, 'dopen', null],
  invoke: ['1.2', null, 'vee', null],
  read: ['1.7', '0.1 4', 'open', null],
  write: ['1.7', '0.1 4', 'open', null],
  'read-write': ['1.7', '0.1 4', 'open', 'open'],
  attach: ['1.4', '2 3', 'sq', null],
  // to a model gateway and on to the model: drawn as the calls they are
  'runs-on': ['1.2', null, 'vee', null],
};

function defs(P) {
  const m = (i, w, ref, body) => `<marker id="${P}-${i}" viewBox="0 0 ${w} 10" refX="${ref}" refY="5" markerWidth="${w}" ` +
    `markerHeight="10" markerUnits="userSpaceOnUse" orient="auto-start-reverse">${body}</marker>`;
  return '<defs>' +
    m('fill', 11, 10, '<path d="M0 1L11 5L0 9Z" fill="currentColor"/>') +
    m('vee', 9, 8.5, '<path d="M1 2L8 5L1 8" fill="none" stroke="currentColor" stroke-width="1.4" stroke-linejoin="round"/>') +
    m('open', 11, 10, '<path d="M1 1L10 5L1 9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>') +
    m('dopen', 15, 14, '<path d="M1 1L9 5L1 9M6 1L14 5L6 9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>') +
    m('dot', 10, 5, '<circle cx="5" cy="5" r="3.4" class="paper" stroke="currentColor" stroke-width="1.6"/>') +
    m('sq', 9, 7, '<rect x="1" y="1.5" width="7" height="7" fill="currentColor"/>') +
    '</defs>';
}

/** SVG path data for an orthogonal polyline with rounded corners. */
export function pathD(pts, r = 7) {
  let d = `M${f(pts[0][0])} ${f(pts[0][1])}`;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x0, y0] = pts[i - 1], [x1, y1] = pts[i], [x2, y2] = pts[i + 1];
    const l1 = Math.max(Math.abs(x1 - x0), Math.abs(y1 - y0)), l2 = Math.max(Math.abs(x2 - x1), Math.abs(y2 - y1));
    const rr = Math.min(r, l1 / 2, l2 / 2);
    const sg = (v) => (v > 0) - (v < 0);
    const ax = x1 - rr * sg(x1 - x0), ay = y1 - rr * sg(y1 - y0);
    const bx = x1 + rr * sg(x2 - x1), by = y1 + rr * sg(y2 - y1);
    d += `L${f(ax)} ${f(ay)}Q${f(x1)} ${f(y1)} ${f(bx)} ${f(by)}`;
  }
  const last = pts[pts.length - 1];
  d += `L${f(last[0])} ${f(last[1])}`;
  return d;
}

export function pointAlong(pts, t) {
  let total = 0;
  for (let i = 0; i + 1 < pts.length; i++) total += Math.abs(pts[i + 1][0] - pts[i][0]) + Math.abs(pts[i + 1][1] - pts[i][1]);
  let target = total * t;
  for (let i = 0; i + 1 < pts.length; i++) {
    const L = Math.abs(pts[i + 1][0] - pts[i][0]) + Math.abs(pts[i + 1][1] - pts[i][1]);
    if (target <= L && L > 0) {
      const k = target / L;
      return [pts[i][0] + (pts[i + 1][0] - pts[i][0]) * k, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * k, Math.abs(pts[i + 1][1] - pts[i][1]) < 0.5];
    }
    target -= L;
  }
  const l = pts[pts.length - 1];
  return [l[0], l[1], true];
}

function drawEdge(P, e) {
  const [sw, dash0, end, start] = STY[e.kind] || STY.sequence;
  const inferred = e.connector && e.connector.inferred;
  const dash = dash0 || (inferred ? '3 3' : null);
  let a = dash ? ` stroke-dasharray="${dash}"` : '';
  if (dash === '0.1 4') a += ' stroke-linecap="round"';
  const d = pathD(e.points);
  let s = `<path class="ln" d="${d}" fill="none" stroke="currentColor" stroke-width="${sw}"${a} marker-end="url(#${P}-${end})"` +
    (start ? ` marker-start="url(#${P}-${start})"` : '') + '/>';
  s += `<path class="hit" d="${d}"/>`;
  for (const g of e.gates) {
    if (g.o === 'v') {
      s += `<rect x="${f(g.x - 4)}" y="${f(g.y - 7)}" width="8" height="14" rx="1.5" class="paper" stroke="currentColor" stroke-width="1.5"/>` +
        `<path d="M${f(g.x)} ${f(g.y - 7)}V${f(g.y + 7)}" stroke="currentColor" stroke-width="1.5"/>`;
    } else {
      s += `<rect x="${f(g.x - 7)}" y="${f(g.y - 4)}" width="14" height="8" rx="1.5" class="paper" stroke="currentColor" stroke-width="1.5"/>` +
        `<path d="M${f(g.x - 7)} ${f(g.y)}H${f(g.x + 7)}" stroke="currentColor" stroke-width="1.5"/>`;
    }
  }
  return s;
}

function drawEdgeText(e) {
  let s = '';
  if ((e.label || e.context) && e.labelPos) {
    const [x, y] = e.labelPos;
    const { w, h, lines } = e.labelBox;
    s += `<rect x="${f(x - w / 2)}" y="${f(y - h / 2)}" width="${f(w)}" height="${f(h)}" rx="4" class="paper" opacity=".92"/>`;
    lines.forEach((l, i) => {
      s += `<text x="${f(x)}" y="${f(y - h / 2 + 14 + i * 15)}" text-anchor="middle" class="el${e.context && i === lines.length - 1 ? ' i' : ''}">${esc(l)}</text>`;
    });
  }
  // a fan-out count sits once at the fork, just after the source
  const first = e.points[0], next = e.points[1] || first;
  if (e.card != null && e.card !== '') {
    const hor = Math.abs(next[1] - first[1]) < 0.5;
    const tx = hor ? first[0] + 8 * Math.sign(next[0] - first[0] || 1) : first[0] + 8;
    const ty = hor ? first[1] - 7 : first[1] + 18 * Math.sign(next[1] - first[1] || 1);
    s += `<text x="${f(tx)}" y="${f(ty)}" text-anchor="${hor && next[0] < first[0] ? 'end' : 'start'}" class="card">${esc(e.card === '*' ? '× each' : '×' + e.card)}</text>`;
  }
  if (e.orderPos) {
    const [x, y] = e.orderPos;
    e.order.forEach((n, i) => { s += orderMark(x + (i - (e.order.length - 1) / 2) * ORDER_STEP, y, n); });
  }
  if (e.steps && e.steps.length) {
    const [x, y] = e.stepPos || pointAlong(e.points, 0.32);
    e.steps.forEach((n, i) => { s += stepBadge(x + i * 20, y, n); });
  }
  return s;
}

function stepBadge(x, y, n) {
  const t = String(n);
  const w = Math.max(18, textWidth(t, 10, true) + 10);
  return `<g class="step" data-step="${esc(t)}"><rect x="${f(x - w / 2)}" y="${f(y - 9)}" width="${f(w)}" height="18" rx="9" class="stepn"/>` +
    `<text x="${f(x)}" y="${f(y + 3.6)}" text-anchor="middle" class="stept">${esc(t)}</text></g>`;
}

function badge(x, y, text) {
  const bw = textWidth(text, 10.5, true) + 14;
  return `<rect x="${f(x)}" y="${f(y)}" width="${f(bw)}" height="18" rx="9" class="badge" stroke="currentColor" stroke-width="1.2"/>` +
    `<text x="${f(x + bw / 2)}" y="${f(y + 13)}" text-anchor="middle" class="bl">${esc(text)}</text>`;
}

export function eventGlyph(n) {
  const el = n.el;
  if (n.kind === 'start') return START_GLYPH[el.trigger] || 'none';
  return END_GLYPH[el.outcome] || 'none';
}

/** The small symbol at the start of a row: the shape and glyph the element has when it is drawn on its own. */
function rowSymbol(r, x, y) {
  const { w, h } = ROW_ICON, cx = x + w / 2, cy = y + h / 2, g = typedGlyph(r.kind, r.el, 'none');
  if (r.kind === 'tool') return hexa(x, y, w, h, 'f-cap', 1.3) + glyph(g, cx, cy, 10, 1.3);
  if (r.kind === 'hook') return hookBox(x, y, w, h, 'f-ctl', 1.3) + glyph(g, cx + 1, cy, 10, 1.3);
  if (r.kind === 'store') return cyl(x + 2, y, w - 4, h, 'f-ctx', 1.3) + glyph(g, cx, cy + 2, 9, 1.3);
  return doc(x + 1, y, w - 2, h, 'f-ctx', 1.3) + glyph(g, cx, cy - 1, 10, 1.3);
}

/** One line of a collapsed agent's list. It keeps the id of the element it stands for. */
function drawRow(n, r) {
  const { x, w } = n, y = n.y + r.y, mid = n.y + rowLineY(r, 0) - 4;
  let s = `<rect class="hit" x="${f(x + 4)}" y="${f(y)}" width="${f(w - 8)}" height="${f(r.h)}" stroke="none"/>` + rowSymbol(r, x + ROW_ICON.x, mid - ROW_ICON.h / 2);
  if (r.det) s += detMark(x + ROW_ICON.x + 1, mid - ROW_ICON.h / 2 + 1, 7);
  r.lines.forEach((l, i) => { s += `<text x="${f(x + ROW_TEXT_X)}" y="${f(n.y + rowLineY(r, i))}" class="rl">${esc(l)}</text>`; });
  r.under.forEach((l, i) => { s += `<text x="${f(x + ROW_TEXT_X)}" y="${f(n.y + rowLineY(r, r.lines.length + i))}" class="rl rs">${esc(l)}</text>`; });
  if (r.beside) s += `<text x="${f(x + w - ROW_SIDE)}" y="${f(mid + 4)}" text-anchor="end" class="rl rs">${esc(r.beside)}</text>`;
  let mx = x + r.markX + ROW_MARK / 2;
  const my = n.y + rowLineY(r, r.lines.length - 1) - 4;
  const mark = (t) => { s += t; mx += ROW_MARK; };
  if (r.untrusted) mark(warnMark(mx, my, 14));
  if (r.lock) mark(glyph('lock', mx, my, 11, 1.4));
  for (const k of r.order) mark(orderMark(mx, my, k));
  for (const k of r.steps) mark(stepBadge(mx, my, k));
  return `<g class="amn-el amn-row${r.inferred ? ' inferred' : ''}"${attrList({ 'data-id': r.id, 'data-kind': r.el.kind, 'data-holds': r.targets.length ? r.targets.join(' ') : null })}>${s}</g>`;
}

function drawNode(n) {
  const { x, y, w, h, kind, m } = n;
  const cx = x + w / 2, cy = y + (m.nameH || (m.rows ? m.head : h)) / 2;
  const inferred = !!n.el.inferred;
  const dash = inferred ? '4 3' : null;
  const fc = FAMILY_CLASS[n.family] || 'f-actor';
  let s = '';
  let tx = null;
  switch (m.shape) {
    case 'act': {
      const c = fc + (kind === 'external-system' ? ' ext' : '');
      // an agent that something delegates to is drawn dashed: it runs for its caller
      s += rrect(x, y, w, h, c, 1.8, 12, n.delegated ? '5 3' : dash);
      s += glyph(KIND_GLYPH[kind] || 'spark', x + 24, cy, 18);
      tx = x + m.tx;
      break;
    }
    case 'cap':
      if (kind === 'mcp-server') s += hexa(x + 5, y - 5, w, h, fc, 1.4, dash);
      s += hexa(x, y, w, h, fc, 1.8, dash) + glyph(typedGlyph(kind, n.el, 'wrench'), x + 30, cy, 16);
      tx = x + m.tx;
      break;
    case 'doc':
      s += doc(x, y, w, h, fc, 1.8, kind === 'artifact', dash) + glyph(KIND_GLYPH[kind] || 'lines', x + 20, cy - 3, 15);
      tx = x + m.tx;
      break;
    case 'cyl':
      s += cyl(x, y, w, h, fc, 1.8, dash) + glyph(typedGlyph(kind, n.el, 'clock'), x + 20, cy + 3, 15);
      tx = x + m.tx;
      break;
    case 'slab':
      s += slab(x, y, w, h, fc, 1.8, dash) + glyph(KIND_GLYPH[kind] || 'layers', x + 30, cy, 15);
      tx = x + m.tx;
      break;
    case 'dia':
      s += diamond(x, y, w, h, fc, 1.8, dash);
      break;
    case 'hook':
      s += hookBox(x, y, w, h, fc, 1.8, dash) + glyph(KIND_GLYPH.hook, x + 24, cy, 16);
      tx = x + m.tx;
      break;
    case 'oct':
      s += octa(x, y, w, h, fc, 1.8, dash) + glyph(GATE_GLYPHS[gateBy(n.el)], cx, cy, 18);
      break;
    case 'ev':
      s += circleEvent(cx, cy, 19, kind === 'start' ? 'start' : 'end', 'f-event', dash);
      s += glyph(eventGlyph(n), cx, cy, kind === 'end' ? 15 : 16);
      break;
    default:
      s += rrect(x, y, w, h, fc, 1.8, 12, dash);
  }
  if (m.inside) {
    const lines = m.lines, sub = m.sub;
    const total = lines.length * 16 + sub.length * 14;
    let ty = cy - total / 2 + (m.shape === 'cyl' ? 17 : 12); // clear of a cylinder's lid
    for (const l of lines) { s += `<text x="${f(tx)}" y="${f(ty)}" class="nl b">${esc(l)}</text>`; ty += 16; }
    for (const l of sub) { s += `<text x="${f(tx)}" y="${f(ty - 1)}" class="nl s">${esc(l)}</text>`; ty += 14; }
  } else {
    let ly = y + h + 15;
    for (const l of m.lines) { s += `<text x="${f(cx)}" y="${f(ly)}" text-anchor="middle" class="nl b">${esc(l)}</text>`; ly += 15; }
    for (const l of m.sub) {
      // what an end gives is part of the diagram's message, so it is drawn in full ink
      const text = kind === 'end' ? esc(l).replace(/^Gives /, '<tspan class="b">Gives</tspan> ') : esc(l);
      s += `<text x="${f(cx)}" y="${f(ly)}" text-anchor="middle" class="${kind === 'end' ? 'el' : 'nl s'}">${text}</text>`;
      ly += 15;
    }
  }
  if (m.brief) {
    s += `<path d="M${f(x)} ${f(y + m.nameH)}H${f(x + w)}" stroke="currentColor" stroke-width="1" opacity=".35"/>`;
    for (const r of m.brief) {
      s += `<text x="${f(x + BRIEF.x)}" y="${f(y + r.y + 11)}" class="el b">${r.word}</text>`;
      r.lines.forEach((l, i) => { s += `<text x="${f(x + BRIEF.textX)}" y="${f(y + r.y + 11 + i * BRIEF.line)}" class="el">${esc(l)}</text>`; });
    }
  }
  if (m.rows) s += `<path d="M${f(x)} ${f(y + m.head)}H${f(x + w)}" stroke="currentColor" stroke-width="1" opacity=".35"/>` + m.rows.map((r) => drawRow(n, r)).join('');
  if (m.badge) {
    if (m.inside) s += badge(x + w - m.badgeW + 6, y - 9, m.badge);
    else s += badge(x + w - 8, y - 6, m.badge);
  }
  if (m.loop) {
    const lx = m.inside ? cx : x + w, ly = m.inside ? y + h : y + h - 4;
    const lp = n.el.loop || {};
    const tip = [lp.until ? `until ${lp.until}` : '', lp.max != null ? `max ${lp.max}` : '', lp.budget != null ? `budget ${lp.budget}` : ''].filter(Boolean).join(', ');
    s += `<g class="loop"><title>${esc('Loop' + (tip ? ': ' + tip : ''))}</title>`;
    if (m.loopText) {
      const px = m.inside ? lx - m.loopW / 2 : lx - 10;
      s += `<rect x="${f(px)}" y="${f(ly - 10)}" width="${f(m.loopW)}" height="20" rx="10" class="paper" stroke="currentColor" stroke-width="1.4"/>` +
        glyph('loop', px + 11, ly, 11, 1.5) + `<text x="${f(px + 21)}" y="${f(ly + 3.8)}" class="lim">${esc(m.loopText)}</text></g>`;
    } else {
      s += `<circle cx="${f(lx)}" cy="${f(ly)}" r="10" class="paper" stroke="currentColor" stroke-width="1.4"/>` + glyph('loop', lx, ly, 12, 1.5) + '</g>';
    }
  }
  if (m.lock) {
    s += `<circle cx="${f(x + 2)}" cy="${f(y + 2)}" r="10" class="paper" stroke="currentColor" stroke-width="1.4"/>` + glyph('lock', x + 2, y + 2.5, 11, 1.4);
  }
  if (m.untrusted) s += warnMark(x + (m.lock || m.det ? 26 : 3), y + 2);
  if (m.det) {
    // on shapes without corners, put the mark at the top-left of the bounding box
    s += m.lock ? detMark(x + 2, y + h - 2) : detMark(x + (m.shape === 'oct' || m.shape === 'dia' ? 4 : 1), y + (m.shape === 'oct' || m.shape === 'dia' ? 4 : 1));
  }
  return s;
}

function drawContainer(c) {
  const { x, y, w, h } = c;
  const dash = c.el && c.el.inferred ? '4 3' : null;
  let s = '';
  // an environment; one that belongs to someone else gets a dash-dot border and a lock
  const tabw = c.tabW;
  const outside = c.el && (c.el.trust === 'third-party' || c.el.trust === 'untrusted');
  const g = outside && !ENV_GLYPH[c.el.env] ? 'lock' : ENV_GLYPH[c.el.env] || 'server';
  const border = outside ? '9 4 2 4' : dash;
  s += `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="4" class="cbox" stroke="currentColor" stroke-width="1.8"${border ? ` stroke-dasharray="${border}"` : ''}/>`;
  if (!outside) s += `<path d="M${f(x + 2)} ${f(y + 1.5)}H${f(x + w - 2)}" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>`;
  s += `<path d="M${f(x)} ${f(y)}V${f(y - 24)}Q${f(x)} ${f(y - 28)} ${f(x + 4)} ${f(y - 28)}H${f(x + tabw - 4)}Q${f(x + tabw)} ${f(y - 28)} ${f(x + tabw)} ${f(y - 24)}V${f(y)}" class="paper" stroke="currentColor" stroke-width="1.6"/>` +
    glyph(g, x + 16, y - 14, 15, 1.6) + `<text x="${f(x + 30)}" y="${f(y - 9.5)}" class="nl b">${esc(c.label)}</text>`;
  if (outside && ENV_GLYPH[c.el.env]) s += glyph('lock', x + tabw - 14, y - 14, 12, 1.5);
  // plain code runs the steps inside: the same corner square, on the tab
  if (c.el && c.el.deterministic === true) s += detMark(x + 1, y - 27);
  if (c.sub) s += `<text x="${f(x + 12)}" y="${f(y + 24)}" class="nl s">${esc(c.sub)}</text>`;
  return s;
}

export function depth(id, L) {
  let d = 0;
  let p = L.containers[id] && L.containers[id].parent;
  const seen = new Set();
  while (p != null && L.containers[p] && !seen.has(p)) { seen.add(p); d++; p = L.containers[p].parent; }
  return d;
}

function attrList(o) {
  return Object.entries(o).filter(([, v]) => v != null).map(([k, v]) => ` ${k}="${esc(v)}"`).join('');
}

export const CREDIT_TEXT = `Made with ${AMN_NAME} · ${SITE_URL.replace(/^https?:\/\//, '')}`;
export const CREDIT_H = 24;
const CREDIT_PAD = 16;

/** Width the credit line needs on its own. */
export const creditWidth = () => Math.ceil(textWidth(CREDIT_TEXT, 10.5, false)) + 2 * CREDIT_PAD;

/** The line that leads back to the notation. The address is written out so it survives a screenshot or an <img>. */
function drawCredit(W, top) {
  return `<a class="amn-credit" href="${esc(SITE_URL)}" target="_blank" rel="noopener">` +
    `<text x="${f(W - CREDIT_PAD)}" y="${f(top + 12)}" text-anchor="end" class="cr">${esc(CREDIT_TEXT)}</text></a>`;
}

/** Turn a layout into a standalone SVG document string. */
export function toSVG(L, model, opts = {}) {
  const P = String(opts.idPrefix || 'amn').replace(/[^A-Za-z0-9_-]/g, '') || 'amn';
  const theme = opts.theme === 'dark' ? 'dark' : 'light';
  const tint = opts.tint !== false;
  const meta = (model && model.meta) || {};
  const title = meta.title ? String(meta.title) : 'AMN diagram';
  const aria = `AMN ${L.view.type === 'run' ? 'run' : 'diagram'}: ${title}`;
  // The key is at most 4 rows deep and grows sideways, so a long key can make the canvas wider than the drawing.
  const credit = opts.credit !== false;
  const W = Math.max(L.width, opts.legend === false ? 0 : legendWidth(L), credit ? creditWidth() : 0);
  const legend = opts.legend === false ? { svg: '', height: 0 } : drawLegend(L, W, L.height, P);
  const H = L.height + legend.height + (credit ? CREDIT_H : 0);
  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" id="${P}" class="amn amn-${theme}${tint ? ' amn-tint' : ''}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(aria)}" data-view="${esc(L.view.type)}"${L.collapsed ? ' data-collapsed="true"' : ''}>`);
  out.push(`<title>${esc(title)}</title>`);
  if (meta.description) out.push(`<desc>${esc(meta.description)}</desc>`);
  out.push(`<style>${css(P, theme, tint)}${L.collapsed ? rowCss(P) : ''}</style>`);
  out.push(defs(P));
  out.push(`<rect class="bg" x="0" y="0" width="${W}" height="${H}"/>`);
  if (L.band) {
    const b = L.band;
    out.push(`<g class="amn-band"><rect x="0" y="${f(b.y)}" width="${f(W)}" height="${f(b.h)}" class="mband"/>` +
      `<path d="M0 ${f(b.y)}H${f(W)}" stroke="currentColor" stroke-width="1" stroke-dasharray="2 4" opacity=".5"/>` +
      `<text x="16" y="${f(b.y + 20)}" class="el b">${esc(b.label)}</text></g>`);
  }
  const conts = Object.values(L.containers).sort((a, b) => depth(a.id, L) - depth(b.id, L));
  for (const c of conts) {
    const cls = 'amn-el amn-container' + (c.el && c.el.inferred ? ' inferred' : '');
    out.push(`<g class="${cls}"${attrList({ 'data-id': c.virtual ? null : c.id, 'data-kind': c.kind, 'data-virtual': c.virtual ? 'true' : null })}>${drawContainer(c)}</g>`);
  }
  for (const e of L.edges) {
    if (e.connector && e.connector.synthetic) {
      // implied by the model (hook attachment, API tool to its system): not a connector, so no index
      out.push(`<g class="amn-implied" data-kind="${esc(e.kind)}" data-from="${esc(e.from)}" data-to="${esc(e.to)}">${drawEdge(P, e)}</g>`);
      continue;
    }
    out.push(`<g class="amn-conn" data-index="${e.connectorIndex}" data-kind="${esc(e.kind)}" data-from="${esc(e.connector.from)}" data-to="${esc(e.connector.to)}">${drawEdge(P, e)}</g>`);
  }
  const nodes = Object.values(L.nodes);
  for (const n of nodes) {
    const cls = 'amn-el' + (n.el.inferred ? ' inferred' : '');
    out.push(`<g class="${cls}" data-id="${esc(n.id)}" data-kind="${esc(n.el.kind)}" data-family="${esc(n.family)}">${drawNode(n)}</g>`);
  }
  for (const e of L.edges) {
    if (e.connector && e.connector.synthetic) continue;
    const t = drawEdgeText(e);
    if (t) out.push(`<g class="amn-conn-label" data-index="${e.connectorIndex}">${t}</g>`);
  }
  const es = L.view.elementSteps || {};
  for (const [id, ns] of Object.entries(es)) {
    const n = L.nodes[id];
    if (!n) continue;
    out.push(`<g class="amn-el-steps" data-id="${esc(id)}">${ns.map((k, i) => stepBadge(n.x + (n.m.untrusted ? 26 : 4) + i * 22, n.y - 2, k)).join('')}</g>`);
  }
  if (legend.svg) out.push(legend.svg);
  if (credit) out.push(drawCredit(W, H - CREDIT_H));
  out.push('</svg>');
  return out.join('');
}
