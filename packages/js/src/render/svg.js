// Draw a laid-out AMN model as a standalone SVG string.

import {
  f, glyph, rrect, hexa, doc, cyl, diamond, octa, slab, circleEvent, esc, textWidth, hookBox, detMark,
  KIND_GLYPH, START_GLYPH, END_GLYPH, ENV_GLYPH, FAMILY_CLASS,
} from './glyphs.js';
import { drawLegend, legendWidth } from './legend.js';

const FONT = "Inter,system-ui,-apple-system,'Segoe UI',Roboto,'Helvetica Neue',Arial,sans-serif";

const THEMES = {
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
    `${S} .card{font-size:11.5px;font-weight:700}` +
    `${S} .inferred{opacity:.55}` +
    `${S} .hit{stroke:transparent;fill:none;stroke-width:12}` +
    `${S} .stepn{fill:currentColor}${S} .stept{fill:${t.paper};font-size:10px;font-weight:700}` +
    `${S} .hl{color:${t.accent}}${S} .dim{opacity:.18}`;
  if (tint) for (const [k, v] of Object.entries(t.tint)) s += `${S} .sh.${k}{fill:${v}}`;
  s += `${S} .sh.ext{fill:${t.ext}}`;
  return s;
}

// connector styles: stroke width, dash, end marker, start marker
const STY = {
  sequence: ['1.7', null, 'fill', null],
  delegate: ['1.7', null, 'open', 'dot'],
  handoff: ['1.7', null, 'dopen', null],
  return: ['1.5', '6 4', 'open', null],
  invoke: ['1.2', null, 'small', null],
  read: ['1.7', '0.1 4', 'open', null],
  write: ['1.7', '0.1 4', 'open', null],
  'read-write': ['1.7', '0.1 4', 'open', 'open'],
  message: ['1.5', '7 4', 'open', null],
  produces: ['1.7', '0.1 4', 'fill', null],
  'runs-on': ['1.4', '12 6', 'bar', null],
  attach: ['1.4', '2 3', 'sq', null],
};

function defs(P) {
  const m = (i, w, ref, body) => `<marker id="${P}-${i}" viewBox="0 0 ${w} 10" refX="${ref}" refY="5" markerWidth="${w}" ` +
    `markerHeight="10" markerUnits="userSpaceOnUse" orient="auto-start-reverse">${body}</marker>`;
  return '<defs>' +
    m('fill', 11, 10, '<path d="M0 1L11 5L0 9Z" fill="currentColor"/>') +
    m('small', 8, 7.5, '<path d="M0 2L8 5L0 8Z" fill="currentColor"/>') +
    m('open', 11, 10, '<path d="M1 1L10 5L1 9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>') +
    m('dopen', 15, 14, '<path d="M1 1L9 5L1 9M6 1L14 5L6 9" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/>') +
    m('dot', 10, 5, '<circle cx="5" cy="5" r="3.4" class="paper" stroke="currentColor" stroke-width="1.6"/>') +
    m('bar', 10, 5, '<path d="M5 0V10" stroke="currentColor" stroke-width="3"/>') +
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

function pointAlong(pts, t) {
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

function longestMid(pts) {
  let best = -1, mid = pts[0], hor = true;
  for (let i = 0; i + 1 < pts.length; i++) {
    const [x0, y0] = pts[i], [x1, y1] = pts[i + 1];
    const L = Math.abs(x1 - x0) + Math.abs(y1 - y0);
    if (L > best) { best = L; mid = [(x0 + x1) / 2, (y0 + y1) / 2]; hor = Math.abs(x1 - x0) > Math.abs(y1 - y0); }
  }
  return [mid[0], mid[1], hor];
}

function drawEdge(P, e) {
  const [sw, dash0, end, start] = STY[e.kind] || STY.sequence;
  const inferred = e.connector && e.connector.inferred;
  const dash = dash0 || (inferred ? '3 3' : null);
  let a = dash ? ` stroke-dasharray="${dash}"` : '';
  if (dash === '0.1 4') a += ' stroke-linecap="round"';
  if (e.kind === 'runs-on') a += ' opacity=".65"';
  const d = pathD(e.points);
  let s = `<path class="ln" d="${d}" fill="none" stroke="currentColor" stroke-width="${sw}"${a} marker-end="url(#${P}-${end})"` +
    (start ? ` marker-start="url(#${P}-${start})"` : '') + '/>';
  s += `<path class="hit" d="${d}"/>`;
  if (e.kind === 'message') {
    const [x, y] = longestMid(e.points);
    s += `<g transform="translate(${f(x)} ${f(y)})"><rect x="-7" y="-5" width="14" height="10" rx="1.5" class="paper" stroke="currentColor" stroke-width="1.3"/>` +
      '<path d="M-7 -4L0 1L7 -4" fill="none" stroke="currentColor" stroke-width="1.3"/></g>';
  }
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
  if (e.label && e.labelPos) {
    const [x, y] = e.labelPos;
    const { w, h, lines } = e.labelBox;
    s += `<rect x="${f(x - w / 2)}" y="${f(y - h / 2)}" width="${f(w)}" height="${f(h)}" rx="4" class="paper" opacity=".92"/>`;
    lines.forEach((l, i) => {
      s += `<text x="${f(x)}" y="${f(y - h / 2 + 14 + i * 15)}" text-anchor="middle" class="el">${esc(l)}</text>`;
    });
  }
  const last = e.points[e.points.length - 1], prev = e.points[e.points.length - 2] || last;
  if (e.card != null && e.card !== '') {
    const hor = Math.abs(prev[1] - last[1]) < 0.5;
    const tx = hor ? last[0] - 16 * Math.sign(last[0] - prev[0] || 1) : last[0] + 8;
    const ty = hor ? last[1] - 7 : last[1] - 16 * Math.sign(last[1] - prev[1] || 1) + 4;
    s += `<text x="${f(tx)}" y="${f(ty)}" text-anchor="${hor && last[0] > prev[0] ? 'end' : 'start'}" class="card">${esc(e.card === '*' ? '*' : '×' + e.card)}</text>`;
  }
  if (e.kind === 'runs-on' && e.order != null) {
    s += `<circle cx="${f(last[0] + 11)}" cy="${f(last[1] - 11)}" r="7.5" class="paper" stroke="currentColor" stroke-width="1.2"/>` +
      `<text x="${f(last[0] + 11)}" y="${f(last[1] - 7.3)}" text-anchor="middle" class="el b" style="font-size:10px">${esc(e.order)}</text>`;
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

function eventGlyph(n) {
  const el = n.el;
  if (n.kind === 'start' || n.kind === 'intermediate') return START_GLYPH[el.trigger] || (n.kind === 'start' ? 'none' : 'clock');
  if (n.kind === 'end') return END_GLYPH[el.outcome] || 'none';
  return 'bolt';
}

function drawNode(n) {
  const { x, y, w, h, kind, m } = n;
  const cx = x + w / 2, cy = y + h / 2;
  const inferred = !!n.el.inferred;
  const dash = inferred ? '4 3' : null;
  const fc = FAMILY_CLASS[n.family] || 'f-actor';
  let s = '';
  let tx = null;
  switch (m.shape) {
    case 'act': {
      const c = fc + (kind === 'external-system' ? ' ext' : '');
      if (kind === 'orchestrator') {
        s += rrect(x, y, w, h, c, 1.5, 12, dash) + `<rect x="${f(x + 4)}" y="${f(y + 4)}" width="${f(w - 8)}" height="${f(h - 8)}" rx="8" fill="none" stroke="currentColor" stroke-width="1.5"${dash ? ` stroke-dasharray="${dash}"` : ''}/>`;
      } else s += rrect(x, y, w, h, c, 1.8, 12, kind === 'subagent' ? '5 3' : dash);
      s += glyph(KIND_GLYPH[kind] || 'spark', x + 24, cy, 18);
      tx = x + m.tx;
      break;
    }
    case 'cap':
      if (kind === 'mcp-server') s += hexa(x + 5, y - 5, w, h, fc, 1.4, dash);
      s += hexa(x, y, w, h, fc, 1.8, dash) + glyph(KIND_GLYPH[kind] || 'wrench', x + 30, cy, 16);
      tx = x + m.tx;
      break;
    case 'doc':
      if (kind === 'few-shot') s += doc(x + 5, y - 5, w, h, fc, 1.4, false, dash);
      s += doc(x, y, w, h, fc, 1.8, kind === 'artifact', dash) + glyph(KIND_GLYPH[kind] || 'lines', x + 20, cy - 3, 15);
      tx = x + m.tx;
      break;
    case 'cyl':
      s += cyl(x, y, w, h, fc, 1.8, dash) + glyph(KIND_GLYPH[kind] || 'clock', x + 20, cy + 3, 15);
      tx = x + m.tx;
      break;
    case 'slab':
      s += slab(x, y, w, h, fc, 1.8, dash) + glyph(KIND_GLYPH[kind] || 'layers', x + 30, cy, 15);
      tx = x + m.tx;
      break;
    case 'dia':
      s += diamond(x, y, w, h, fc, 1.8, dash);
      if (kind !== 'decision') s += glyph(KIND_GLYPH[kind], cx, cy, 17, kind === 'parallel' ? 2.4 : 1.9);
      break;
    case 'hook':
      s += hookBox(x, y, w, h, fc, 1.8, dash) + glyph(KIND_GLYPH.hook, x + 24, cy, 16);
      tx = x + m.tx;
      break;
    case 'oct':
      s += octa(x, y, w, h, fc, 1.8, dash) + glyph(KIND_GLYPH[kind], cx, cy, 18);
      break;
    case 'ev':
      s += circleEvent(cx, cy, 19, kind === 'start' ? 'start' : kind === 'end' ? 'end' : 'mid', 'f-event', dash);
      s += glyph(eventGlyph(n), cx, cy, kind === 'end' ? 15 : 16);
      break;
    case 'error':
      s += circleEvent(cx, cy, 11, 'mid', 'f-event') + glyph('bolt', cx, cy, 11, 1.6);
      break;
    default:
      s += rrect(x, y, w, h, fc, 1.8, 12, dash);
  }
  if (m.inside) {
    const lines = m.lines, sub = m.sub;
    const total = lines.length * 16 + sub.length * 14;
    let ty = cy - total / 2 + 12;
    for (const l of lines) { s += `<text x="${f(tx)}" y="${f(ty)}" class="nl b">${esc(l)}</text>`; ty += 16; }
    for (const l of sub) { s += `<text x="${f(tx)}" y="${f(ty - 1)}" class="nl s">${esc(l)}</text>`; ty += 14; }
  } else if (m.shape === 'error') {
    if (m.lines[0] && m.lines[0] !== 'Error') s += `<text x="${f(x + w + 4)}" y="${f(y + h + 10)}" class="el">${esc(m.lines[0])}</text>`;
  } else {
    let ly = y + h + 15;
    for (const l of m.lines) { s += `<text x="${f(cx)}" y="${f(ly)}" text-anchor="middle" class="nl b">${esc(l)}</text>`; ly += 15; }
    for (const l of m.sub) { s += `<text x="${f(cx)}" y="${f(ly)}" text-anchor="middle" class="nl s">${esc(l)}</text>`; ly += 15; }
  }
  if (m.badge) {
    if (m.inside) s += badge(x + w - m.badgeW + 6, y - 9, m.badge);
    else s += badge(x + w - 8, y - 6, m.badge);
  }
  if (m.loop) {
    const lx = m.inside ? cx : x + w, ly = m.inside ? y + h : y + h - 4;
    const lp = n.el.loop || {};
    const tip = [lp.until ? `until ${lp.until}` : '', lp.max != null ? `max ${lp.max}` : ''].filter(Boolean).join(', ');
    s += `<g class="loop"><title>${esc('Loop' + (tip ? ': ' + tip : ''))}</title><circle cx="${f(lx)}" cy="${f(ly)}" r="10" class="paper" stroke="currentColor" stroke-width="1.4"/>` +
      glyph('loop', lx, ly, 12, 1.5) + '</g>';
  }
  if (m.lock) {
    s += `<circle cx="${f(x + 2)}" cy="${f(y + 2)}" r="10" class="paper" stroke="currentColor" stroke-width="1.4"/>` + glyph('lock', x + 2, y + 2.5, 11, 1.4);
  }
  if (m.det) {
    // on shapes without corners, put the mark at the top-left of the bounding box
    s += m.lock ? detMark(x + 2, y + h - 2) : detMark(x + (m.shape === 'oct' || m.shape === 'dia' ? 4 : 1), y + (m.shape === 'oct' || m.shape === 'dia' ? 4 : 1));
  }
  return s;
}

function drawContainer(c) {
  const { x, y, w, h, kind } = c;
  const dash = c.el && c.el.inferred ? '4 3' : null;
  let s = '';
  if (kind === 'environment') {
    const tabw = c.tabW;
    const g = ENV_GLYPH[c.el.env] || 'server';
    s += `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="4" class="cbox" stroke="currentColor" stroke-width="1.8"${dash ? ` stroke-dasharray="${dash}"` : ''}/>` +
      `<path d="M${f(x + 2)} ${f(y + 1.5)}H${f(x + w - 2)}" stroke="currentColor" stroke-width="5" stroke-linecap="round"/>` +
      `<path d="M${f(x)} ${f(y)}V${f(y - 24)}Q${f(x)} ${f(y - 28)} ${f(x + 4)} ${f(y - 28)}H${f(x + tabw - 4)}Q${f(x + tabw)} ${f(y - 28)} ${f(x + tabw)} ${f(y - 24)}V${f(y)}" class="paper" stroke="currentColor" stroke-width="1.6"/>` +
      glyph(g, x + 16, y - 14, 15, 1.6) + `<text x="${f(x + 30)}" y="${f(y - 9.5)}" class="nl b">${esc(c.label)}</text>`;
    if (c.sub) s += `<text x="${f(x + 12)}" y="${f(y + 24)}" class="nl s">${esc(c.sub)}</text>`;
    return s;
  }
  if (kind === 'context-window') {
    s += `<path d="M${f(x + 16)} ${f(y)}H${f(x)}V${f(y + h)}H${f(x + 16)}M${f(x + w - 16)} ${f(y)}H${f(x + w)}V${f(y + h)}H${f(x + w - 16)}" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>` +
      glyph('frame', x + 22, y + 16, 13, 1.5) + `<text x="${f(x + 34)}" y="${f(y + 20.5)}" class="el b">${esc(c.label)}</text>`;
    if (c.sub) s += `<text x="${f(x + 40 + textWidth(c.label, 11.5, true))}" y="${f(y + 20.5)}" class="el s">${esc(c.sub)}</text>`;
    return s;
  }
  const trust = kind === 'trust-boundary';
  s += `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-dasharray="${trust ? '9 4 2 4' : '6 4'}"/>` +
    `<rect x="${f(x)}" y="${f(y - 22)}" width="${f(c.tabW)}" height="22" rx="4" class="paper" stroke="currentColor" stroke-width="1.4"/>`;
  if (trust) s += glyph('lock', x + 14, y - 11, 12, 1.5) + `<text x="${f(x + 27)}" y="${f(y - 6.5)}" class="el b">${esc(c.label)}</text>`;
  else s += `<text x="${f(x + 9)}" y="${f(y - 6.5)}" class="el b">${esc(c.label)}</text>`;
  if (c.sub) s += `<text x="${f(x + 12)}" y="${f(y + 20)}" class="el s">${esc(c.sub)}</text>`;
  return s;
}

function depth(id, L) {
  let d = 0;
  let p = L.containers[id] && L.containers[id].parent;
  const seen = new Set();
  while (p != null && L.containers[p] && !seen.has(p)) { seen.add(p); d++; p = L.containers[p].parent; }
  return d;
}

function attrList(o) {
  return Object.entries(o).filter(([, v]) => v != null).map(([k, v]) => ` ${k}="${esc(v)}"`).join('');
}

/** Turn a layout into a standalone SVG document string. */
export function toSVG(L, model, opts = {}) {
  const P = String(opts.idPrefix || 'amn').replace(/[^A-Za-z0-9_-]/g, '') || 'amn';
  const theme = opts.theme === 'dark' ? 'dark' : 'light';
  const tint = opts.tint !== false;
  const meta = (model && model.meta) || {};
  const title = meta.title ? String(meta.title) : 'AMN diagram';
  const aria = `AMN ${L.view.type} view: ${title}`;
  // The key is at most 4 rows deep and grows sideways, so a long key can make the canvas wider than the drawing.
  const W = opts.legend === false ? L.width : Math.max(L.width, legendWidth(L));
  const legend = opts.legend === false ? { svg: '', height: 0 } : drawLegend(L, W, L.height, P);
  const H = L.height + legend.height;
  const out = [];
  out.push(`<svg xmlns="http://www.w3.org/2000/svg" id="${P}" class="amn amn-${theme}${tint ? ' amn-tint' : ''}" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}" role="img" aria-label="${esc(aria)}" data-view="${esc(L.view.type)}">`);
  out.push(`<title>${esc(title)}</title>`);
  if (meta.description) out.push(`<desc>${esc(meta.description)}</desc>`);
  out.push(`<style>${css(P, theme, tint)}</style>`);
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
  const nodes = Object.values(L.nodes).sort((a, b) => (a.kind === 'error') - (b.kind === 'error'));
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
    out.push(`<g class="amn-el-steps" data-id="${esc(id)}">${ns.map((k, i) => stepBadge(n.x + 4 + i * 22, n.y - 2, k)).join('')}</g>`);
  }
  if (legend.svg) out.push(legend.svg);
  out.push('</svg>');
  return out.join('');
}
