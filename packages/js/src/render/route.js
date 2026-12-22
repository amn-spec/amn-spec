// Orthogonal connector routing on a sparse grid (A* over grid lines placed
// around obstacles). Used for connectors the layered layout cannot route
// directly: back edges, runs-on lines to the model band, links into
// containers placed above their partner, and fallbacks after collisions.

export const DIRS = [[1, 0], [0, 1], [-1, 0], [0, -1]]; // right, down, left, up
export const DIR_INDEX = { r: 0, d: 1, l: 2, u: 3 };

/** Remove repeated and collinear points. */
export function simplify(points) {
  const out = [];
  for (const p of points) {
    const q = [Math.round(p[0] * 100) / 100, Math.round(p[1] * 100) / 100];
    const last = out[out.length - 1];
    if (last && Math.abs(last[0] - q[0]) < 0.01 && Math.abs(last[1] - q[1]) < 0.01) continue;
    out.push(q);
  }
  for (let i = out.length - 2; i >= 1; i--) {
    const a = out[i - 1], b = out[i], c = out[i + 1];
    if ((Math.abs(a[0] - b[0]) < 0.01 && Math.abs(b[0] - c[0]) < 0.01) ||
        (Math.abs(a[1] - b[1]) < 0.01 && Math.abs(b[1] - c[1]) < 0.01)) out.splice(i, 1);
  }
  return out;
}

/** True if the orthogonal polyline crosses any rectangle interior (shrunk by `pad`). */
export function pathHits(points, rects, pad = 0) {
  for (let i = 0; i + 1 < points.length; i++) {
    const [x1, y1] = points[i], [x2, y2] = points[i + 1];
    const minx = Math.min(x1, x2), maxx = Math.max(x1, x2), miny = Math.min(y1, y2), maxy = Math.max(y1, y2);
    for (const r of rects) {
      if (maxx > r.x + pad && minx < r.x + r.w - pad && maxy > r.y + pad && miny < r.y + r.h - pad) return r;
    }
  }
  return null;
}

export class Heap {
  constructor() { this.k = []; this.v = []; }
  get size() { return this.k.length; }
  push(key, val) {
    const k = this.k, v = this.v;
    let i = k.length;
    k.push(key); v.push(val);
    while (i > 0) {
      const p = (i - 1) >> 1;
      if (k[p] < key || (k[p] === key && v[p] <= val)) break;
      k[i] = k[p]; v[i] = v[p]; i = p;
    }
    k[i] = key; v[i] = val;
  }
  pop() {
    const k = this.k, v = this.v;
    const top = v[0];
    const lk = k.pop(), lv = v.pop();
    if (k.length) {
      let i = 0;
      const n = k.length;
      for (;;) {
        let c = 2 * i + 1;
        if (c >= n) break;
        if (c + 1 < n && (k[c + 1] < k[c] || (k[c + 1] === k[c] && v[c + 1] < v[c]))) c++;
        if (k[c] > lk || (k[c] === lk && v[c] >= lv)) break;
        k[i] = k[c]; v[i] = v[c]; i = c;
      }
      k[i] = lk; v[i] = lv;
    }
    return top;
  }
}

function uniqSorted(arr) {
  const s = [...arr].map((x) => Math.round(x * 2) / 2).sort((a, b) => a - b);
  const out = [];
  for (const x of s) if (!out.length || x - out[out.length - 1] > 1.5) out.push(x);
  return out;
}

/**
 * Route between two ports.
 * @param {object} o
 *  start: {x, y, dir}  port on the source and the direction to leave in ('r','d','l','u')
 *  end:   {x, y, dir}  port on the target and the direction to arrive in (direction of travel)
 *  startStub, endStub: how far to travel straight from/into the ports
 *  obstacles: [{x,y,w,h}] hard obstacles (already inflated)
 *  borders:   [{x,y,w,h,allowed}] container borders; crossing a not-allowed border costs a lot
 *  occupied:  { h: Map(y -> [{a,b,g}]), v: Map(x -> [{a,b,g}]) } segments used by other connectors
 *  group: string; segments of the same group may be shared for free
 *  bounds: {x0,y0,x1,y1}
 * @returns {{points:number[][], cost:number}|null}
 */
export function astar(o) {
  const sd = DIR_INDEX[o.start.dir], ed = DIR_INDEX[o.end.dir];
  const s0 = [o.start.x, o.start.y];
  const s1 = [o.start.x + DIRS[sd][0] * o.startStub, o.start.y + DIRS[sd][1] * o.startStub];
  const e0 = [o.end.x, o.end.y];
  const e1 = [o.end.x - DIRS[ed][0] * o.endStub, o.end.y - DIRS[ed][1] * o.endStub];
  const obs = o.obstacles;
  const inside = (x, y) => obs.some((r) => x > r.x && x < r.x + r.w && y > r.y && y < r.y + r.h);
  if (inside(s1[0], s1[1]) || inside(e1[0], e1[1])) return null;

  const b = o.bounds;
  const xsRaw = [s1[0], e1[0], b.x0, b.x1];
  const ysRaw = [s1[1], e1[1], b.y0, b.y1];
  for (const r of obs) { xsRaw.push(r.x - 4, r.x + r.w + 4); ysRaw.push(r.y - 4, r.y + r.h + 4); }
  for (const r of o.borders) {
    xsRaw.push(r.x - 12, r.x + 12, r.x + r.w - 12, r.x + r.w + 12);
    ysRaw.push(r.y - 12, r.y + 12, r.y + r.h - 12, r.y + r.h + 12);
  }
  for (const x of o.extraXs || []) xsRaw.push(x);
  for (const y of o.extraYs || []) ysRaw.push(y);
  let xs = uniqSorted(xsRaw.filter((x) => x >= b.x0 && x <= b.x1));
  let ys = uniqSorted(ysRaw.filter((y) => y >= b.y0 && y <= b.y1));
  // midpoints so lines can run down the middle of gaps
  const mids = (arr) => {
    const out = [...arr];
    for (let i = 0; i + 1 < arr.length; i++) if (arr[i + 1] - arr[i] > 24) out.push((arr[i] + arr[i + 1]) / 2);
    return uniqSorted(out);
  };
  xs = mids(xs); ys = mids(ys);
  // make sure the stub ends are exactly on the grid
  const snap = (arr, v) => { if (!arr.some((a) => Math.abs(a - v) < 0.01)) { arr.push(v); arr.sort((p, q) => p - q); } };
  snap(xs, s1[0]); snap(xs, e1[0]); snap(ys, s1[1]); snap(ys, e1[1]);
  const nx = xs.length, ny = ys.length;
  const xi = (v) => xs.findIndex((a) => Math.abs(a - v) < 0.01);
  const yi = (v) => ys.findIndex((a) => Math.abs(a - v) < 0.01);

  // blocked intervals per line
  const vBlock = xs.map((x) => obs.filter((r) => x > r.x && x < r.x + r.w).map((r) => [r.y, r.y + r.h]));
  const hBlock = ys.map((y) => obs.filter((r) => y > r.y && y < r.y + r.h).map((r) => [r.x, r.x + r.w]));
  const blockedV = (i, ya, yb) => vBlock[i].some(([a, c]) => yb > a && ya < c);
  const blockedH = (j, xa, xb) => hBlock[j].some(([a, c]) => xb > a && xa < c);
  // border crossings per line
  const vBorder = xs.map((x) => {
    const out = [];
    for (const r of o.borders) if (x > r.x && x < r.x + r.w) out.push([r.y, r.allowed], [r.y + r.h, r.allowed]);
    return out;
  });
  const hBorder = ys.map((y) => {
    const out = [];
    for (const r of o.borders) if (y > r.y && y < r.y + r.h) out.push([r.x, r.allowed], [r.x + r.w, r.allowed]);
    return out;
  });
  const borderCost = (list, a, c) => {
    let cost = 0;
    for (const [p, allowed] of list) if (p > a && p < c) cost += allowed ? 4 : 600;
    return cost;
  };
  const occ = o.occupied || { h: new Map(), v: new Map() };
  const overlapCost = (map, key, a, c) => {
    const list = map.get(Math.round(key));
    if (!list) return 0;
    let cost = 0;
    let seenSame = false;
    for (const s of list) {
      if (s.g === o.group) { if (seenSame) continue; seenSame = true; }
      const ov = Math.min(c, s.b) - Math.max(a, s.a);
      if (ov <= 0.5) continue;
      if (s.g === o.group) { cost -= ov * (o.shareDiscount || 0); continue; }
      cost += 40 + ov * 2;
    }
    return cost;
  };

  const BEND = 28;
  const N = nx * ny * 4;
  const dist = new Float64Array(N).fill(Infinity);
  const prev = new Int32Array(N).fill(-1);
  const si = xi(s1[0]), sj = yi(s1[1]), ei = xi(e1[0]), ej = yi(e1[1]);
  if (si < 0 || sj < 0 || ei < 0 || ej < 0) return null;
  const startState = ((sj * nx + si) << 2) | sd;
  dist[startState] = 0;
  const heap = new Heap();
  const h = (i, j) => Math.abs(xs[i] - xs[ei]) + Math.abs(ys[j] - ys[ej]);
  heap.push(h(si, sj), startState);
  let best = -1, bestCost = Infinity;
  while (heap.size) {
    const st = heap.pop();
    const d = st & 3, cell = st >> 2, i = cell % nx, j = (cell / nx) | 0;
    const g = dist[st];
    if (g + h(i, j) >= bestCost) break;
    if (i === ei && j === ej) {
      let extra = 0;
      if (d !== ed) extra = ((d + 2) & 3) === ed ? Infinity : BEND;
      if (g + extra < bestCost) { bestCost = g + extra; best = st; }
      continue;
    }
    for (let nd = 0; nd < 4; nd++) {
      if (((d + 2) & 3) === nd) continue; // no U-turns
      const ni = i + DIRS[nd][0], nj = j + DIRS[nd][1];
      if (ni < 0 || nj < 0 || ni >= nx || nj >= ny) continue;
      let cost;
      if (nd === 0 || nd === 2) {
        const a = Math.min(xs[i], xs[ni]), c = Math.max(xs[i], xs[ni]);
        if (blockedH(j, a, c)) continue;
        cost = c - a + borderCost(hBorder[j], a, c) + overlapCost(occ.h, ys[j], a, c);
      } else {
        const a = Math.min(ys[j], ys[nj]), c = Math.max(ys[j], ys[nj]);
        if (blockedV(i, a, c)) continue;
        cost = c - a + borderCost(vBorder[i], a, c) + overlapCost(occ.v, xs[i], a, c);
      }
      if (nd !== d) cost += BEND;
      const ns = ((nj * nx + ni) << 2) | nd;
      const ng = g + cost;
      if (ng < dist[ns]) {
        dist[ns] = ng;
        prev[ns] = st;
        heap.push(ng + h(ni, nj), ns);
      }
    }
  }
  if (best < 0) return null;
  const pts = [];
  for (let st = best; st >= 0; st = prev[st]) {
    const cell = st >> 2;
    pts.push([xs[cell % nx], ys[(cell / nx) | 0]]);
    if (st === startState) break;
  }
  pts.reverse();
  return { points: simplify([s0, ...pts, e0]), cost: bestCost };
}

/** Register a routed path's segments as occupied. */
export function occupy(occ, points, group) {
  for (let i = 0; i + 1 < points.length; i++) {
    const [x1, y1] = points[i], [x2, y2] = points[i + 1];
    if (Math.abs(y1 - y2) < 0.01) {
      const k = Math.round(y1);
      if (!occ.h.has(k)) occ.h.set(k, []);
      occ.h.get(k).push({ a: Math.min(x1, x2), b: Math.max(x1, x2), g: group });
    } else if (Math.abs(x1 - x2) < 0.01) {
      const k = Math.round(x1);
      if (!occ.v.has(k)) occ.v.set(k, []);
      occ.v.get(k).push({ a: Math.min(y1, y2), b: Math.max(y1, y2), g: group });
    }
  }
}
