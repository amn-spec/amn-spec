// AMN glyphs and family shapes, ported from tools/generator/prims.py.
// Everything is outline-only and drawn with currentColor so it themes and
// prints in greyscale. Glyphs are drawn in a 16-unit box centred on 0,0.

/** Format a number compactly (at most 2 decimals), like Python's :g. */
export function f(n) {
  const r = Math.round(n * 100) / 100;
  return Object.is(r, -0) ? '0' : String(r);
}

const SPARK = 'M0 -8C.9 -2.6 2.6 -.9 8 0C2.6 .9 .9 2.6 0 8C-.9 2.6 -2.6 .9 -8 0C-2.6 -.9 -.9 -2.6 0 -8Z';
const PERSON = '<circle cx="0" cy="-3.6" r="3.2"/><path d="M-6.5 7.5C-6.5 2.6 -3.4 .9 0 .9S6.5 2.6 6.5 7.5"/>';

function gear() {
  let s = '<circle cx="0" cy="0" r="2.4"/><circle cx="0" cy="0" r="5.4"/>';
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    s += `<path d="M${(5.4 * Math.cos(a)).toFixed(2)} ${(5.4 * Math.sin(a)).toFixed(2)}L${(7.8 * Math.cos(a)).toFixed(2)} ${(7.8 * Math.sin(a)).toFixed(2)}"/>`;
  }
  return s;
}

export const GLYPHS = {
  spark: `<path d="${SPARK}"/>`,
  hub: '<circle cx="0" cy="0" r="2.6"/><circle cx="-5.6" cy="-4.6" r="2"/><circle cx="5.6" cy="-4.6" r="2"/><circle cx="0" cy="6.2" r="2"/>' +
    '<path d="M-2 -1.6L-4.1 -3.4M2 -1.6L4.1 -3.4M0 2.6V4.2"/>',
  person: PERSON,
  gear: gear(),
  wrench: '<path d="M6.6 -6.6A4.6 4.6 0 0 0 .8 -.9L-6.2 6.1A1.5 1.5 0 0 0 -4.1 8.2L2.9 1.2A4.6 4.6 0 0 0 8.6 -4.6L5.7 -1.7L3.2 -2.2L2.7 -4.7Z"/>',
  plug: '<path d="M-3 -8V-4M3 -8V-4M-6 -4H6V-1A6 6 0 0 1 -6 -1Z M0 5V8"/>',
  book: '<path d="M0 -5C-2 -6.6 -5 -7 -8 -6.5V6C-5 5.5 -2 6 0 7.5C2 6 5 5.5 8 6V-6.5C5 -7 2 -6.6 0 -5ZM0 -5V7.5"/>',
  terminal: '<path d="M-7 -5L-1.5 0L-7 5M0.5 6H7.5"/>',
  magnifier: '<circle cx="-1.6" cy="-1.6" r="5.2"/><path d="M2.3 2.3L7.5 7.5"/>',
  chip: '<rect x="-5" y="-5" width="10" height="10" rx="1.5"/><rect x="-1.8" y="-1.8" width="3.6" height="3.6"/>' +
    '<path d="M-2 -5V-8M2 -5V-8M-2 5V8M2 5V8M-5 -2H-8M-5 2H-8M5 -2H8M5 2H8"/>',
  slash: '<path d="M-6 -4L-2 0L-6 4M5 -7L0 7"/>',
  list: '<circle class="gf" cx="-5.5" cy="-4.5" r="1.3"/><circle class="gf" cx="-5.5" cy="0" r="1.3"/><circle class="gf" cx="-5.5" cy="4.5" r="1.3"/>' +
    '<path d="M-2 -4.5H6.5M-2 0H6.5M-2 4.5H4"/>',
  clock: '<circle cx="0" cy="0" r="7"/><path d="M0 -4V0L3 2"/>',
  lines: '<path d="M-5 -4H5M-5 0H5M-5 4H2"/>',
  frame: '<path d="M-4 -8H-7.5V8H-4M4 -8H7.5V8H4"/><circle class="gf" cx="-2.5" cy="0" r="1.2"/><circle class="gf" cx="0" cy="0" r="1.2"/><circle class="gf" cx="2.5" cy="0" r="1.2"/>',
  plus: '<path d="M0 -6.5V6.5M-6.5 0H6.5"/>',
  check: '<path d="M-6 0L-2 4.5L6 -4.5"/>',
  shield: '<path d="M0 -8L7 -5.2V-.5C7 4 4 6.8 0 8C-4 6.8 -7 4 -7 -.5V-5.2Z"/>',
  loop: '<path d="M6.4 -1.5A6.6 6.6 0 1 0 5.8 3.6"/><path d="M7.2 -6.4L6.4 -1.5L1.8 -2.9"/>',
  lock: '<rect x="-5.5" y="-1" width="11" height="8.5" rx="1.6"/><path d="M-3.2 -1V-3.8A3.2 3.2 0 0 1 3.2 -3.8V-1"/>',
  a2a: `<path transform="translate(-3.6 -3.4) scale(.55)" d="${SPARK}"/><path transform="translate(3.6 3.4) scale(.55)" d="${SPARK}"/><path d="M-.6 .6L.6 -.6"/>`,
  spawn: `<path transform="translate(0 -3.8) scale(.52)" d="${SPARK}"/><path d="M0 2.6V8M-3 5L0 8L3 5"/>`,
  envelope: '<rect x="-7.5" y="-5.5" width="15" height="11" rx="1.4"/><path d="M-7.5 -4.5L0 1.2L7.5 -4.5"/>',
  braces: '<path d="M-3 -7.5C-5.2 -7.5 -5 -5.5 -5 -3.5C-5 -1.5 -5.5 0 -7.5 0C-5.5 0 -5 1.5 -5 3.5C-5 5.5 -5.2 7.5 -3 7.5' +
    'M3 -7.5C5.2 -7.5 5 -5.5 5 -3.5C5 -1.5 5.5 0 7.5 0C5.5 0 5 1.5 5 3.5C5 5.5 5.2 7.5 3 7.5"/>',
  back: '<path d="M6.5 6V1.5A4 4 0 0 0 2.5 -2.5H-6.5M-2.5 -6.5L-6.5 -2.5L-2.5 1.5"/>',
  page: '<path d="M-5 -7.5H2L6 -3.5V7.5H-5ZM2 -7.5V-3.5H6"/>',
  dbl: '<path d="M-7.5 0H5M-2.5 -5L2.5 0L-2.5 5M2.5 -5L7.5 0L2.5 5"/>',
  cross: '<path d="M-5.5 -5.5L5.5 5.5M5.5 -5.5L-5.5 5.5"/>',
  laptop: '<rect x="-6" y="-6.5" width="12" height="9" rx="1.2"/><path d="M-8.5 4.5H8.5L7.3 6.8H-7.3Z"/>',
  sandbox: '<path d="M-1 -8L5.5 -4.5V3L-1 6.5L-7.5 3V-4.5ZM-7.5 -4.5L-1 -1L5.5 -4.5M-1 -1V6.5"/>' +
    '<rect class="gp" x="2.6" y="2.4" width="6" height="5" rx="1"/><path d="M3.9 2.4V1A1.7 1.7 0 0 1 7.3 1V2.4"/>',
  cloud: '<path d="M-4.6 5.5H5A3.6 3.6 0 0 0 5.6 -1.6A5.3 5.3 0 0 0 -4.6 -2.4A4 4 0 0 0 -4.6 5.5Z"/>',
  server: '<rect x="-7" y="-7" width="14" height="6" rx="1.2"/><rect x="-7" y="1" width="14" height="6" rx="1.2"/>' +
    '<circle class="gf" cx="4" cy="-4" r="1"/><circle class="gf" cx="4" cy="4" r="1"/>',
  window: '<rect x="-7.5" y="-6.5" width="15" height="13" rx="1.6"/><path d="M-7.5 -2.5H7.5"/>' +
    '<circle class="gf" cx="-5" cy="-4.5" r=".8"/><circle class="gf" cx="-2.6" cy="-4.5" r=".8"/>',
  layers: '<path d="M-7.5 -2L0 -6L7.5 -2L0 2ZM-7.5 2L0 6L7.5 2"/>',
  branch: '<path d="M-7.5 0H-2.5M-2.5 0L4 -5.5M-2.5 0H4.5M-2.5 0L4 5.5"/><circle cx="6" cy="-5.5" r="1.6"/><circle cx="6.5" cy="0" r="1.6"/><circle cx="6" cy="5.5" r="1.6"/>',
  bolt: '<path d="M2 -8L-4.5 1H0L-2 8L4.5 -1H0Z"/>',
  bookmark: '<path d="M-5 -8H5V8L0 3.8L-5 8Z"/>',
  pointer: '<path d="M-2 4H-7A1 1 0 0 1 -8 3V-6A1 1 0 0 1 -7 -7H7A1 1 0 0 1 8 -6V-1"/>' +
    '<path d="M0.5 -2.5L8 4L4.6 4.6L6.4 8L4.8 8.8L3 5.4L0.5 7.5Z"/>',
  hook: '<circle cx="2.5" cy="-6" r="2"/><path d="M2.5 -4V2.5A4.5 4.5 0 0 1 -6.5 2.5V-1.5M-6.5 -1.5L-4 1"/>',
  passage: '<path d="M-3.5 -8V-3M-3.5 3V8M3.5 -8V-3M3.5 3V8M-8 0H7.5M4.8 -2.8L7.6 0L4.8 2.8"/>',
  none: '',
};

/** A glyph centred on cx,cy at the given size. */
export function glyph(name, cx, cy, size = 16, sw = 1.75) {
  const body = GLYPHS[name];
  if (!body) return '';
  const s = size / 16;
  return `<g transform="translate(${f(cx)} ${f(cy)}) scale(${Number(s.toFixed(4))})" fill="none" stroke="currentColor" ` +
    `stroke-width="${Number((sw / s).toPrecision(3))}" stroke-linecap="round" stroke-linejoin="round">${body}</g>`;
}

// ---------- glyph choice per kind ----------
export const KIND_GLYPH = {
  agent: 'spark', human: 'person', 'external-system': 'gear',
  tool: 'wrench', 'mcp-server': 'plug', 'model-call': 'chip',
  prompt: 'slash', skill: 'book', store: 'none', artifact: 'lines',
  decision: 'none', gate: 'person', gateway: 'passage', model: 'layers', hook: 'hook',
};
export const START_GLYPH = { human: 'person', a2a: 'a2a', mcp: 'plug', parent: 'spawn', spawn: 'spawn', schedule: 'clock',
  event: 'envelope', webhook: 'envelope', api: 'braces' };
export const END_GLYPH = { returned: 'back', result: 'back', artifact: 'page', handoff: 'dbl', escalated: 'person',
  failed: 'cross', silent: 'none' };
export const ENV_GLYPH = { 'developer-machine': 'laptop', sandbox: 'sandbox', 'vendor-hosted': 'cloud',
  'self-hosted': 'server', 'client-device': 'window', client: 'window' };

// ---------- shapes, given a bounding box ----------
function attrs(cls, sw, dash, extra = '') {
  const d = dash ? ` stroke-dasharray="${dash}"` : '';
  return `class="sh ${cls}" stroke="currentColor" stroke-width="${f(sw)}" stroke-linejoin="round"${d}${extra}`;
}

export function pts(...ps) {
  return ps.map(([x, y]) => `${f(x)},${f(y)}`).join(' ');
}

export function rrect(x, y, w, h, cls, sw = 2, r = null, dash = null) {
  const rr = r == null ? h * 0.26 : r;
  return `<rect x="${f(x)}" y="${f(y)}" width="${f(w)}" height="${f(h)}" rx="${f(rr)}" ${attrs(cls, sw, dash)}/>`;
}

export function hexa(x, y, w, h, cls, sw = 2, dash = null) {
  const i = h * 0.34;
  return `<polygon points="${pts([x + i, y], [x + w - i, y], [x + w, y + h / 2], [x + w - i, y + h], [x + i, y + h], [x, y + h / 2])}" ${attrs(cls, sw, dash)}/>`;
}

export function docPath(x, y, w, h, fold = false) {
  const b = y + h;
  const c = Math.min(w, h) * 0.24;
  const top = fold ? `M${f(x)} ${f(y)}H${f(x + w - c)}L${f(x + w)} ${f(y + c)}` : `M${f(x)} ${f(y)}H${f(x + w)}`;
  const d = top + `V${f(b - 3)}C${f(x + w * 0.78)} ${f(b - 9)} ${f(x + w * 0.55)} ${f(b + 3.5)} ${f(x + w * 0.3)} ${f(b - 1.5)}` +
    `C${f(x + w * 0.18)} ${f(b - 4)} ${f(x + w * 0.08)} ${f(b - 3.5)} ${f(x)} ${f(b - 1)}Z`;
  return [d, fold ? `M${f(x + w - c)} ${f(y)}V${f(y + c)}H${f(x + w)}` : ''];
}

export function doc(x, y, w, h, cls, sw = 2, fold = false, dash = null) {
  const [d, fd] = docPath(x, y, w, h, fold);
  let s = `<path d="${d}" ${attrs(cls, sw, dash)}/>`;
  if (fd) s += `<path d="${fd}" fill="none" stroke="currentColor" stroke-width="${f(sw)}" stroke-linejoin="round"/>`;
  return s;
}

export function cyl(x, y, w, h, cls, sw = 2, dash = null) {
  const ry = Math.max(3, h * 0.13);
  const rx = w / 2;
  return `<path d="M${f(x)} ${f(y + ry)}V${f(y + h - ry)}A${f(rx)} ${f(ry)} 0 0 0 ${f(x + w)} ${f(y + h - ry)}V${f(y + ry)}" ${attrs(cls, sw, dash)}/>` +
    `<ellipse cx="${f(x + rx)}" cy="${f(y + ry)}" rx="${f(rx)}" ry="${f(ry)}" ${attrs(cls, sw, dash)}/>`;
}

export function diamond(x, y, w, h, cls, sw = 2, dash = null) {
  return `<polygon points="${pts([x + w / 2, y], [x + w, y + h / 2], [x + w / 2, y + h], [x, y + h / 2])}" ${attrs(cls, sw, dash)}/>`;
}

export function octa(x, y, w, h, cls, sw = 2, dash = null) {
  const c = Math.min(w, h) * 0.29;
  return `<polygon points="${pts([x + c, y], [x + w - c, y], [x + w, y + c], [x + w, y + h - c], [x + w - c, y + h], [x + c, y + h], [x, y + h - c], [x, y + c])}" ${attrs(cls, sw, dash)}/>`;
}

/** Hook: a square-cornered block with a notch on the left, where it attaches. */
export function hookBox(x, y, w, h, cls, sw = 2, dash = null) {
  const n = Math.min(9, h * 0.2), my = y + h / 2;
  return `<polygon points="${pts([x, y], [x + w, y], [x + w, y + h], [x, y + h], [x, my + n], [x + n, my], [x, my - n])}" ${attrs(cls, sw, dash)}/>`;
}

/** Deterministic mark: a solid square on the top-left corner (code, not a model). */
export function detMark(x, y, s = 9) {
  return `<rect class="amn-det" x="${f(x - s / 2)}" y="${f(y - s / 2)}" width="${f(s)}" height="${f(s)}" fill="currentColor"/>`;
}

/** Untrusted input mark: a warning triangle where text written by outsiders gets in. */
export function warnMark(cx, cy, s = 20) {
  const k = s / 20;
  const at = (dx, dy) => `${f(cx + dx * k)} ${f(cy + dy * k)}`;
  return `<g class="amn-untrusted"><path d="M${at(0, -9)}L${at(10, 8)}H${f(cx - 10 * k)}Z" class="paper" stroke="currentColor" stroke-width="1.5" stroke-linejoin="round"/>` +
    `<path d="M${at(0, -3)}V${f(cy + 2.4 * k)}M${at(0, 5.3)}V${f(cy + 5.4 * k)}" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round"/></g>`;
}

export function slab(x, y, w, h, cls, sw = 2, dash = null) {
  const s = h * 0.42;
  return `<polygon points="${pts([x + s, y], [x + w, y], [x + w - s, y + h], [x, y + h])}" ${attrs(cls, sw, dash)}/>`;
}

/** Event circle: start thin, intermediate double, end thick. */
export function circleEvent(cx, cy, r, kind, cls = 'f-event', dash = null) {
  if (kind === 'start') return `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" ${attrs(cls, 1.6, dash)}/>`;
  if (kind === 'end') return `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r - 1.5)}" ${attrs(cls, 4.2, dash)}/>`;
  return `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r)}" ${attrs(cls, 1.5, dash)}/>` +
    `<circle cx="${f(cx)}" cy="${f(cy)}" r="${f(r - 3.4)}" fill="none" stroke="currentColor" stroke-width="1.5"/>`;
}

export const FAMILY_CLASS = { actor: 'f-actor', capability: 'f-cap', context: 'f-ctx', control: 'f-ctl', event: 'f-event',
  boundary: 'f-bnd', environment: 'f-env', model: 'f-model' };

// ---------- text measurement (approximate, Inter-like metrics) ----------
const NARROW = new Set("iljt.,:;'|!`()[]{} I".split(''));
const MID = new Set('frJ-"/\\*'.split(''));
const WIDE = new Set('mwMW@%&'.split(''));

/** Approximate rendered width of a string in px. */
export function textWidth(s, size = 13, bold = false) {
  let w = 0;
  for (const ch of String(s)) {
    let e;
    if (NARROW.has(ch)) e = 0.29;
    else if (MID.has(ch)) e = 0.39;
    else if (WIDE.has(ch)) e = 0.86;
    else if (ch >= 'A' && ch <= 'Z') e = 0.66;
    else if (ch >= '0' && ch <= '9') e = 0.58;
    else if (ch.charCodeAt(0) > 0x2000) e = 0.9;
    else e = 0.56;
    w += e;
  }
  return w * size * (bold ? 1.05 : 1);
}

/** Wrap text into lines of at most `max` px. Breaks at spaces and after commas. */
export function wrapText(s, max, size = 13, bold = false) {
  const words = String(s).split(/ +/);
  const lines = [];
  let cur = '';
  for (const w of words) {
    const t = cur ? cur + ' ' + w : w;
    if (cur && textWidth(t, size, bold) > max) {
      lines.push(cur);
      cur = w;
    } else cur = t;
  }
  if (cur) lines.push(cur);
  return lines.length ? lines : [''];
}

export function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

/** A caller's intended order, on the line: a number in an open circle. The numbers of a recorded run are filled. */
export function orderMark(x, y, n) {
  const t = String(n);
  const w = Math.max(18, textWidth(t, 11, true) + 10);
  return `<g class="amn-order" data-order="${esc(t)}"><rect x="${f(x - w / 2)}" y="${f(y - 9)}" width="${f(w)}" height="18" rx="9" class="paper" stroke="currentColor" stroke-width="1.5"/>` +
    `<text x="${f(x)}" y="${f(y + 4)}" text-anchor="middle" class="card">${esc(t)}</text></g>`;
}
