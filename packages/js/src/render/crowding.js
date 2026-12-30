// How crowded a laid-out drawing is: lines too close to follow, and labels too
// close to a line, a shape or another label to tell whose they are. layout()
// uses it to decide when a drawing needs more room, and the tests to check it.

import { LABEL_GAP, LINE_GAP, sameFan, segmentsOf } from './tidy.js';

const SHAPE_GAP = 4; // a label may sit nearer to a shape than to a line
const RUN = 10; // lines may be close together for this many pixels, as at a turn

const sameLine = (a, b) => a.from === b.from && a.to === b.to && a.kind === b.kind && a.fromRow === b.fromRow && a.toRow === b.toRow;

/** Space between two boxes {x0, x1, y0, y1}; negative when they overlap. */
const apart = (a, b) => Math.max(a.x0 - b.x1, b.x0 - a.x1, a.y0 - b.y1, b.y0 - a.y1);
const boxOfPiece = (s) => (s.h ? { x0: s.a, x1: s.b, y0: s.c, y1: s.c } : { x0: s.c, x1: s.c, y0: s.a, y1: s.b });

/**
 * @param {ReturnType<import('./layout.js').layout>} L
 * @returns {{lines: {a, b, gap}[], labels: {e, near, gap}[], crossings: number, score: number}}
 *  lines: pairs of connectors that run too close; labels: labels without clear space,
 *  where `near` is the connector or shape in the way; score: how bad the lines and labels are together, 0 when clear
 */
export function crowding(L) {
  const drawn = L.edges.map((e) => ({ e, segs: segmentsOf(e.points) }));
  const lines = [], labels = [];
  let crossings = 0;
  drawn.forEach((p, i) => {
    for (const q of drawn.slice(i + 1)) {
      if (sameLine(p.e, q.e)) continue;
      const fan = sameFan(p.e, q.e);
      let gap = Infinity;
      for (const s of p.segs) for (const t of q.segs) {
        if (s.h === t.h) {
          const d = Math.abs(s.c - t.c), along = Math.min(s.b, t.b) - Math.max(s.a, t.a);
          if (along > RUN && !(fan && d < 0.6)) gap = Math.min(gap, d);
        } else if (!fan && t.c > s.a + 1 && t.c < s.b - 1 && s.c > t.a + 1 && s.c < t.b - 1) crossings++;
      }
      if (gap < LINE_GAP - 0.6) lines.push({ a: p.e, b: q.e, gap });
    }
  });
  const boxes = L.edges.filter((e) => e.labelPos).map((e) => {
    const [x, y] = e.labelPos, { w, h } = e.labelBox;
    return { e, x0: x - w / 2, x1: x + w / 2, y0: y - h / 2, y1: y + h / 2 };
  });
  boxes.forEach((b, i) => {
    let worst = null;
    const see = (near, gap, need) => { if (gap < need && (!worst || gap - need < worst.gap - worst.need)) worst = { e: b.e, near, gap, need }; };
    // on a trunk that several lines share, a label belongs to none of them
    for (const { e, segs } of drawn) if (e !== b.e && !sameLine(e, b.e)) for (const s of segs) see(e, apart(b, boxOfPiece(s)), sameFan(e, b.e) ? -2 : LABEL_GAP - 0.6);
    for (const o of boxes.slice(i + 1)) see(o.e, apart(b, o), LABEL_GAP - 0.6);
    for (const n of Object.values(L.nodes)) see(n, apart(b, { x0: n.x, x1: n.x + n.w, y0: n.y, y1: n.y + n.h }), SHAPE_GAP - 0.6);
    if (worst) labels.push(worst);
  });
  // on top of each other is much worse than a little too near
  const score = lines.reduce((sum, l) => sum + (l.gap < LINE_GAP / 2 ? 4 : 1), 0) + labels.reduce((sum, l) => sum + (l.gap < 0 ? 4 : 2), 0);
  return { lines, labels, crossings, score };
}
