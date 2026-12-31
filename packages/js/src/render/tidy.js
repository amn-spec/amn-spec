// Line clarity: after every connector has a first route, find the ones that run
// on top of, too close to, or across another connector, take them up one at a
// time and route them again around the rest. A new route is kept only when it
// scores better under the same measure, so the picture never gets worse.

import { DIRS, DIR_INDEX, Heap, simplify } from './route.js';

/** The space kept between two lines that do not belong together. */
export const LINE_GAP = 20;
/** The space kept around a label. */
export const LABEL_GAP = 8;
const NEAR = 5; // per pixel run closer than LINE_GAP to another line
const OVER = 9; // per pixel drawn on top of another line
const CROSS = 130; // per crossing
const JOIN = 0.35; // discount per pixel shared with a line of the same fan
const BEND = 28;
const SHORT = 30; // for a jog too short to read as a turn
const HUG = 0.4; // per pixel run right beside a shape
const HUG_GAP = 9;
const NO_ROOM = 140; // when the label has no stretch of line to itself
const THROUGH = 600; // for running through the caption of a box
const MAX_PASSES = 8;
// Steps of search allowed for one diagram. Counted, not timed, so the drawing is the same on every machine.
export const MAX_STEPS = 1200000;
const OPPOSITE = { r: 'l', l: 'r', u: 'd', d: 'u' };

/**
 * Two connectors of one fan-out or fan-in: these may share a trunk. In a collapsed box each row is an end of its own.
 * Lines from different shapes that carry a label do not merge, or nobody could tell which label goes with which.
 */
export function sameFan(a, b) {
  if (a.from !== b.from && (a.label || b.label)) return false;
  return a.kind === b.kind && ((a.from === b.from && a.fromRow === b.fromRow) || (a.to === b.to && a.toRow === b.toRow));
}

/** The horizontal and vertical pieces of a polyline: {h, c, a, b}, at `c`, from `a` to `b`. */
export function segmentsOf(points) {
  const out = [];
  for (let i = 0; i + 1 < points.length; i++) {
    const [x1, y1] = points[i], [x2, y2] = points[i + 1];
    const h = Math.abs(y1 - y2) < 0.01;
    out.push(h ? { h, c: y1, a: Math.min(x1, x2), b: Math.max(x1, x2) } : { h, c: x1, a: Math.min(y1, y2), b: Math.max(y1, y2) });
  }
  return out;
}

/** Cost of running from a to b along `c`, next to the parallel lines and across the others. */
function stretchCost(c, a, b, parallel, across) {
  let cost = 0, joined = 0;
  for (const s of parallel) {
    const gap = Math.abs(s.c - c);
    if (gap >= LINE_GAP - 0.01) continue;
    const ov = Math.min(b, s.b) - Math.max(a, s.a);
    if (ov <= 0.01) continue;
    if (s.fan && gap < 0.6) { joined = Math.max(joined, ov); continue; }
    cost += ov * (gap < 3 ? OVER : NEAR);
  }
  // a line may branch off a trunk of its own fan, so only other lines count as crossed
  for (const s of across) if (!s.fan && !s.edge && s.c >= a && s.c < b && s.a < c - 0.01 && s.b > c + 0.01) cost += s.label ? 2 * CROSS : CROSS;
  return cost - joined * JOIN;
}

/** Cost of running just outside the shapes to go around. */
function hugCost(obstacles, h, c, a, b) {
  let cost = 0;
  for (const r of obstacles) {
    const lo = h ? r.y : r.x, hi = lo + (h ? r.h : r.w), p0 = h ? r.x : r.y, p1 = p0 + (h ? r.w : r.h);
    if (c > lo - HUG_GAP && c < hi + HUG_GAP && (c <= lo || c >= hi)) cost += Math.max(0, Math.min(b, p1) - Math.max(a, p0)) * HUG;
  }
  return cost;
}

function borderCost(borders, h, c, a, b) {
  let cost = 0;
  for (const r of borders) {
    const lo = h ? r.y : r.x, hi = lo + (h ? r.h : r.w), p0 = h ? r.x : r.y, p1 = p0 + (h ? r.w : r.h);
    if (c > lo && c < hi) cost += ((p0 >= a && p0 < b ? 1 : 0) + (p1 >= a && p1 < b ? 1 : 0)) * (r.allowed ? 4 : 600);
    // a line drawn along the edge of a box reads as part of the box
    const ov = Math.min(b, p1) - Math.max(a, p0);
    if (ov > 0) cost += ((Math.abs(c - lo) < LINE_GAP ? 1 : 0) + (Math.abs(c - hi) < LINE_GAP ? 1 : 0)) * ov * NEAR;
  }
  return cost;
}

const isJog = (segs, i) => i > 0 && i < segs.length - 1 && segs[i].b - segs[i].a < 10;

/** Does the path have a stretch of its own, clear of every other line, long enough for its label? */
function hasRoom(points, label, hs, vs) {
  if (!label) return true;
  for (const s of segmentsOf(points)) {
    const need = s.h ? label.w + 16 : label.h + 14, half = (s.h ? label.h : label.w) / 2 + LABEL_GAP;
    if (s.b - s.a < need) continue;
    const taken = [[s.b, s.b]];
    for (const o of s.h ? hs : vs) if (!o.edge && Math.abs(o.c - s.c) < half) taken.push([o.a, o.b]);
    for (const o of s.h ? vs : hs) if (!o.edge && o.a < s.c + half && o.b > s.c - half) taken.push([o.c, o.c]);
    taken.sort((p, q) => p[0] - q[0]);
    let free = s.a;
    for (const [a, b] of taken) {
      if (Math.min(a, s.b) - free >= need) return true;
      free = Math.max(free, b);
    }
  }
  return false;
}

/** Cost of running through the words of a caption. */
function throughCost(captions, points) {
  let cost = 0;
  for (const s of segmentsOf(points)) for (const r of captions) {
    const [x0, x1, y0, y1] = s.h ? [s.a, s.b, s.c, s.c] : [s.c, s.c, s.a, s.b];
    if (x0 < r.x + r.w && x1 > r.x && y0 < r.y + r.h && y1 > r.y) cost += THROUGH;
  }
  return cost;
}

/** Score of a whole polyline against the other lines. */
function pathCost(points, hs, vs, borders, obstacles, label) {
  let cost = Math.max(0, points.length - 2) * BEND + (hasRoom(points, label, hs, vs) ? 0 : NO_ROOM);
  const segs = segmentsOf(points);
  segs.forEach((s, i) => {
    cost += s.b - s.a + borderCost(borders, s.h, s.c, s.a, s.b) + hugCost(obstacles, s.h, s.c, s.a, s.b) + stretchCost(s.c, s.a, s.b, s.h ? hs : vs, s.h ? vs : hs);
    if (isJog(segs, i)) cost += SHORT;
  });
  return cost;
}

/** The part of a path's score that could be saved by going another way. */
function clash(points, hs, vs, label) {
  let cost = hasRoom(points, label, hs, vs) ? 0 : NO_ROOM;
  segmentsOf(points).forEach((s, i, segs) => {
    cost += Math.max(0, stretchCost(s.c, s.a, s.b, s.h ? hs : vs, s.h ? vs : hs)) + (isJog(segs, i) ? SHORT : 0);
  });
  return cost;
}

function sortedLines(values, lo, hi) {
  const s = values.filter((v) => v >= lo && v <= hi).sort((a, b) => a - b);
  const out = [];
  for (const v of s) if (!out.length || v - out[out.length - 1] > 1.5) out.push(v);
  return out;
}

/**
 * Cheapest orthogonal route from any start port to any end port.
 * A port is {x, y, dir, stub, cost, own}: `dir` is the side of the shape it sits
 * on, `stub` how far to run straight from it, and `own` keeps other lines, even of
 * the same fan, off that run so a label can sit there.
 */
function search({ starts, ends, obstacles, borders, hs, vs, bounds, work }) {
  const inside = (x, y) => obstacles.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h);
  const tipOf = (p) => { const d = DIRS[DIR_INDEX[p.dir]]; return [p.x + d[0] * p.stub, p.y + d[1] * p.stub]; };
  const S = starts.map((p) => ({ p, tip: tipOf(p) })).filter((q) => !inside(...q.tip));
  const T = ends.map((p) => ({ p, tip: tipOf(p) })).filter((q) => !inside(...q.tip));
  if (!S.length || !T.length) return null;

  const must = [[], []];
  for (const q of [...S, ...T]) { must[0].push(q.tip[0]); must[1].push(q.tip[1]); }
  const rawX = [bounds.x0 + 14, bounds.x1 - 14], rawY = [bounds.y0 + 14, bounds.y1 - 14];
  for (const r of obstacles) { for (const d of [2, HUG_GAP + 1]) { rawX.push(r.x - d, r.x + r.w + d); rawY.push(r.y - d, r.y + r.h + d); } }
  for (const r of borders) {
    rawX.push(r.x - 14, r.x + 14, r.x + r.w - 14, r.x + r.w + 14);
    rawY.push(r.y - 14, r.y + 14, r.y + r.h - 14, r.y + r.h + 14);
  }
  for (const s of vs) {
    if (s.edge) { rawX.push(s.c + s.edge * LINE_GAP); continue; }
    rawX.push(s.c - LINE_GAP, s.c + LINE_GAP);
    if (s.fan) must[0].push(s.c);
  }
  for (const s of hs) {
    if (s.edge) { rawY.push(s.c + s.edge * LINE_GAP); continue; }
    rawY.push(s.c - LINE_GAP, s.c + LINE_GAP);
    if (s.fan) must[1].push(s.c);
  }
  const grid = (raw, exact, lo, hi) => {
    const base = sortedLines([...raw, ...exact], lo, hi);
    const mids = [];
    for (let i = 0; i + 1 < base.length; i++) if (base[i + 1] - base[i] > 20) mids.push((base[i] + base[i + 1]) / 2);
    // ports and trunks must be hit exactly; other lines give way to them
    const keep = [...base, ...mids].filter((v) => !exact.some((e) => e !== v && Math.abs(e - v) <= 3));
    return [...new Set([...keep, ...exact])].sort((a, b) => a - b);
  };
  const xs = grid(rawX, must[0], bounds.x0, bounds.x1), ys = grid(rawY, must[1], bounds.y0, bounds.y1);
  const nx = xs.length, ny = ys.length;
  const at = (arr, v) => arr.findIndex((a) => Math.abs(a - v) < 0.01);

  // cost of each step along each grid line, worked out when first needed
  const stepsH = new Array(ny), stepsV = new Array(nx);
  const steps = (h, k) => {
    const store = h ? stepsH : stepsV;
    if (store[k]) return store[k];
    const c = h ? ys[k] : xs[k], along = h ? xs : ys;
    const blocks = obstacles.filter((r) => (h ? c > r.y && c < r.y + r.h : c > r.x && c < r.x + r.w)).map((r) => (h ? [r.x, r.x + r.w] : [r.y, r.y + r.h]));
    const par = (h ? hs : vs).filter((s) => Math.abs(s.c - c) < LINE_GAP);
    const acr = (h ? vs : hs).filter((s) => s.a < c && s.b > c);
    const near = obstacles.filter((r) => (h ? c > r.y - HUG_GAP && c < r.y + r.h + HUG_GAP : c > r.x - HUG_GAP && c < r.x + r.w + HUG_GAP));
    const rims = borders.filter((r) => (h ? c > r.y - LINE_GAP && c < r.y + r.h + LINE_GAP : c > r.x - LINE_GAP && c < r.x + r.w + LINE_GAP));
    const out = new Float64Array(along.length);
    for (let i = 0; i + 1 < along.length; i++) {
      const a = along[i], b = along[i + 1];
      out[i] = blocks.some(([p, q]) => b > p && a < q) ? Infinity
        : b - a + borderCost(rims, h, c, a, b) + hugCost(near, h, c, a, b) + stretchCost(c, a, b, par, acr);
    }
    return (store[k] = out);
  };

  const N = nx * ny * 4;
  work.steps += N / 8; // setting up the grid counts too
  const dist = new Float64Array(N).fill(Infinity), prev = new Int32Array(N).fill(-1);
  const from = new Map(), goals = new Map();
  const stubCost = (q) => {
    const h = q.p.dir === 'l' || q.p.dir === 'r';
    const [a, b] = h ? [q.p.x, q.tip[0]] : [q.p.y, q.tip[1]];
    const lo = Math.min(a, b), hi = Math.max(a, b), c = h ? q.p.y : q.p.x;
    const own = (list) => (q.p.own ? list.map((s) => ({ ...s, fan: false })) : list);
    return q.p.cost + hi - lo + borderCost(borders, h, c, lo, hi) + stretchCost(c, lo, hi, own(h ? hs : vs), own(h ? vs : hs));
  };
  for (const q of T) {
    const cell = at(ys, q.tip[1]) * nx + at(xs, q.tip[0]);
    if (!goals.has(cell)) goals.set(cell, []);
    goals.get(cell).push({ q, dir: DIR_INDEX[OPPOSITE[q.p.dir]], cost: stubCost(q) });
  }
  // distance to the box around the end ports: never more than the real distance
  const gx = T.map((q) => q.tip[0]), gy = T.map((q) => q.tip[1]);
  const [x0, x1, y0, y1] = [Math.min(...gx), Math.max(...gx), Math.min(...gy), Math.max(...gy)];
  const floor = Math.min(...[...goals.values()].flat().map((g) => g.cost));
  const guess = (i, j) => (Math.max(0, x0 - xs[i], xs[i] - x1) + Math.max(0, y0 - ys[j], ys[j] - y1)) * (1 - JOIN) + floor;
  const heap = new Heap();
  for (const q of S) {
    const i = at(xs, q.tip[0]), j = at(ys, q.tip[1]);
    const st = ((j * nx + i) << 2) | DIR_INDEX[q.p.dir], c = stubCost(q);
    if (c < dist[st]) { dist[st] = c; from.set(st, q); heap.push(c + guess(i, j), st); }
  }
  let best = null, bestCost = Infinity;
  const done = new Uint8Array(N);
  while (heap.size) {
    const st = heap.pop();
    if (done[st]) continue;
    done[st] = 1;
    work.steps += 1;
    const d = st & 3, cell = st >> 2, i = cell % nx, j = (cell / nx) | 0, g = dist[st];
    if (g + guess(i, j) >= bestCost) break;
    for (const goal of goals.get(cell) || []) {
      if (((d + 2) & 3) === goal.dir) continue;
      const c = g + goal.cost + (d === goal.dir ? 0 : BEND);
      if (c < bestCost) { bestCost = c; best = { st, q: goal.q }; }
    }
    for (let nd = 0; nd < 4; nd++) {
      if (((d + 2) & 3) === nd) continue;
      const ni = i + DIRS[nd][0], nj = j + DIRS[nd][1];
      if (ni < 0 || nj < 0 || ni >= nx || nj >= ny) continue;
      const h = nd === 0 || nd === 2;
      const c = steps(h, h ? j : i)[h ? Math.min(i, ni) : Math.min(j, nj)];
      if (c === Infinity) continue;
      const ns = ((nj * nx + ni) << 2) | nd;
      const ng = g + c + (nd === d ? 0 : BEND);
      if (ng < dist[ns] - 1e-9) { dist[ns] = ng; prev[ns] = st; from.delete(ns); heap.push(ng + guess(ni, nj), ns); }
    }
  }
  if (!best) return null;
  const pts = [[best.q.p.x, best.q.p.y]];
  let st = best.st;
  for (;;) {
    const cell = st >> 2;
    pts.push([xs[cell % nx], ys[(cell / nx) | 0]]);
    if (prev[st] < 0 || from.has(st)) break;
    st = prev[st];
  }
  const q = from.get(st);
  pts.push([q.p.x, q.p.y]);
  return { points: simplify(pts.reverse()), start: q.p, end: best.q.p };
}

/**
 * Untangle routed connectors in place.
 * @param {object} o
 *  lines: [{e, points, starts, ends, borders, label}] one per drawn line, where e has {from, to, kind},
 *         and starts and ends are functions returning the ports the line may use,
 *         and label is the size {w, h} of its label, if any
 *  obstacles: [{x, y, w, h}] shapes to go around, already inflated
 *  captions: [{x, y, w, h}] the words under the tabs of boxes, which no line may run through
 *  bounds: {x0, y0, x1, y1}
 * @returns {number} the steps of search it took
 */
export function tidy({ lines, obstacles, captions = [], bounds }) {
  const pieces = new Map(lines.map((l) => [l, segmentsOf(l.points)]));
  // The other lines, as l has to treat them. The last stretch of a labelled line is
  // kept free for its label: a line that starts at the same shape must fork before it.
  const others = (l) => {
    const hs = [], vs = [];
    for (const o of lines) {
      if (o === l) continue;
      const fan = sameFan(o.e, l.e), forks = o.e.from === l.e.from;
      const segs = pieces.get(o);
      segs.forEach((s, i) => {
        const list = s.h ? hs : vs;
        const need = o.label ? (s.h ? o.label.w + 30 : o.label.h + 24) : 0;
        if (!need || i < segs.length - 1) { list.push({ c: s.c, a: s.a, b: s.b, fan }); return; }
        // the whole stretch is asked for, even while the line itself is still squeezed
        const kept = Math.abs(o.points[o.points.length - 1][s.h ? 0 : 1] - s.b) < 0.01 ? [s.b - need, s.b] : [s.a, s.a + need];
        if (s.a < kept[0]) list.push({ c: s.c, a: s.a, b: kept[0], fan });
        if (s.b > kept[1]) list.push({ c: s.c, a: kept[1], b: s.b, fan });
        list.push({ c: s.c, a: kept[0], b: kept[1], fan: fan && !forks, label: true });
        // a label is wider than its line: lines beside it keep off its edge, not only off the line
        const out = (s.h ? o.label.h : o.label.w) / 2 + LABEL_GAP - LINE_GAP;
        if (out > 0) for (const side of [-1, 1]) list.push({ c: s.c + side * out, a: kept[0], b: kept[1], fan: false, edge: side });
      });
    }
    return { hs, vs };
  };
  // ports the current path uses count the same as they would for a new path
  const portCost = (ports, p) => {
    const hit = ports.find((q) => Math.abs(q.x - p[0]) < 1 && Math.abs(q.y - p[1]) < 3);
    return hit ? hit.cost : 0;
  };
  // a line is tried again only if some other line has moved since
  let moves = 0;
  const work = { steps: 0 };
  const triedAt = new Map();
  for (let pass = 0; pass < MAX_PASSES; pass++) {
    const queue = lines.map((l, i) => { const { hs, vs } = others(l); return { l, i, bad: clash(l.points, hs, vs, l.label) + throughCost(captions, l.points) }; })
      .filter((q) => q.bad > 20).sort((a, b) => b.bad - a.bad || a.i - b.i);
    let changed = false;
    for (const { l } of queue) {
      if (work.steps > MAX_STEPS) return work.steps;
      const { hs, vs } = others(l);
      if (triedAt.get(l) === moves || clash(l.points, hs, vs, l.label) + throughCost(captions, l.points) <= 20) continue;
      const starts = l.starts(), ends = l.ends();
      // the best route, and the best that keeps a straight run into the shape for the label
      const found = (l.label ? [false, true] : [false]).map((own) => search({ starts, ends: ends.filter((p) => !!p.own === own), obstacles, borders: l.borders, hs, vs, bounds, work }));
      const score = (pts) => throughCost(captions, pts) + pathCost(pts, hs, vs, l.borders, obstacles, l.label) + portCost(starts, pts[0]) + portCost(ends, pts[pts.length - 1]);
      let best = null, least = score(l.points) - 5;
      for (const f of found) if (f && score(f.points) < least) { least = score(f.points); best = f; }
      if (best) {
        l.points = best.points;
        l.moved = true;
        pieces.set(l, segmentsOf(best.points));
        changed = true;
        moves += 1;
      }
      triedAt.set(l, moves);
    }
    if (!changed) break; // everything is as clear as it will get
  }
  return work.steps;
}
