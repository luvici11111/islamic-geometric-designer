// ============================================================
// FILE: algorithms/knot-theory.js
// ============================================================
// Mathematical source:
//   P.G. Cromwell "Celtic Knotwork: Mathematical Art" (1993)
//   Craig Kaplan "Computer Generated Celtic Knotwork" (2000)
//   Hankin's method (1925) for deriving interlace from star patterns.
// ============================================================

'use strict';

const EPS = 1e-10;
const CROSS_EPS = 1e-6;

// ── Segment intersection (inline, no imports) ─────────────────

/**
 * Compute the intersection parameter t,u for two segments.
 * Segment A: (s1→s2), Segment B: (s3→s4).
 * Returns null if parallel or no intersection within (0,1).
 *
 * @returns {{t:number, u:number, x:number, y:number}|null}
 */
function _segIntersect(s1, s2, s3, s4) {
  const dx1 = s2.x - s1.x;
  const dy1 = s2.y - s1.y;
  const dx2 = s4.x - s3.x;
  const dy2 = s4.y - s3.y;

  const denom = dx1 * dy2 - dy1 * dx2;
  if (Math.abs(denom) < EPS) return null;  // parallel

  const ddx = s3.x - s1.x;
  const ddy = s3.y - s1.y;

  const t = (ddx * dy2 - ddy * dx2) / denom;
  const u = (ddx * dy1 - ddy * dx1) / denom;

  if (t > CROSS_EPS && t < 1 - CROSS_EPS &&
      u > CROSS_EPS && u < 1 - CROSS_EPS) {
    return {
      t,
      u,
      x: s1.x + t * dx1,
      y: s1.y + t * dy1
    };
  }
  return null;
}

// ── Find all crossings ────────────────────────────────────────

/**
 * Find all pairwise intersections between an array of segments.
 * Each segment: { x1, y1, x2, y2 } or { p1:{x,y}, p2:{x,y} }.
 *
 * @param {Array} segments
 * @returns {Array<{x,y,segA,segB,tA,tB,id}>}
 */
function findAllCrossings(segments) {
  if (!segments || segments.length < 2) return [];

  // Normalize segments to {x1,y1,x2,y2}
  const segs = segments.map(s => {
    if (s.p1) return { x1: s.p1.x, y1: s.p1.y, x2: s.p2.x, y2: s.p2.y };
    return { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2 };
  });

  const crossings = [];
  let idCounter = 0;

  for (let i = 0; i < segs.length; i++) {
    for (let j = i + 1; j < segs.length; j++) {
      const a = segs[i];
      const b = segs[j];
      const hit = _segIntersect(
        { x: a.x1, y: a.y1 }, { x: a.x2, y: a.y2 },
        { x: b.x1, y: b.y1 }, { x: b.x2, y: b.y2 }
      );
      if (hit) {
        crossings.push({
          id: `c${idCounter++}`,
          x: hit.x,
          y: hit.y,
          segA: i,
          segB: j,
          tA: hit.t,
          tB: hit.u
        });
      }
    }
  }

  return crossings;
}

// ── Strand tracing ────────────────────────────────────────────

/**
 * Compute the angle from point p1 to p2 in radians.
 */
function _angle(x1, y1, x2, y2) {
  return Math.atan2(y2 - y1, x2 - x1);
}

/**
 * Angular difference: shortest signed difference between two angles.
 */
function _angleDiff(a, b) {
  let d = b - a;
  while (d > Math.PI) d -= 2 * Math.PI;
  while (d < -Math.PI) d += 2 * Math.PI;
  return d;
}

/**
 * Trace continuous strands through a set of segments, following
 * the "straight-ahead" rule at each crossing.
 *
 * A strand maintains direction through a crossing by choosing the
 * outgoing half-edge with the smallest angular deviation.
 *
 * @param {Array} segments  Array of {x1,y1,x2,y2} or {p1,p2}
 * @returns {Array<{id:string, pieces:Array<{segIdx,t0,t1,x0,y0,x1,y1}>}>}
 */
function traceStrands(segments) {
  if (!segments || segments.length === 0) return [];

  // Normalize
  const segs = segments.map((s, i) => {
    if (s.p1) return { x1: s.p1.x, y1: s.p1.y, x2: s.p2.x, y2: s.p2.y, idx: i };
    return { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2, idx: i };
  });

  const crossings = findAllCrossings(segments);

  // Build a map: segIdx → sorted list of crossings along that segment
  const crossingsOnSeg = {};
  segs.forEach((_, i) => { crossingsOnSeg[i] = []; });

  crossings.forEach(c => {
    crossingsOnSeg[c.segA].push({ t: c.tA, crossing: c, role: 'A' });
    crossingsOnSeg[c.segB].push({ t: c.tB, crossing: c, role: 'B' });
  });

  // Sort crossings along each segment by t
  segs.forEach((_, i) => {
    crossingsOnSeg[i].sort((a, b) => a.t - b.t);
  });

  // Build "half-edges": each crossing generates 4 half-edges
  // (arrive from A, depart A, arrive from B, depart B)
  // We pair them by "straight-ahead" rule:
  //   the arrive-from-A half-edge pairs with the depart closest to 180° away
  //
  // We represent the network as: for each (segIdx, direction) pair,
  // what is the next (segIdx, direction) after crossing?

  // Each segment has two traversal directions: forward (dir=0) and backward (dir=1)
  // At each crossing, a forward traversal of segA meets segB at some point.
  // The "straight-ahead" continuation from arriving-forward-on-A through this crossing
  // should depart on the path with least angle change.

  // Build a graph of pieces. A piece is defined by (segIdx, t_start, t_end).
  // Build piece list for each segment
  const piecesOnSeg = {};
  segs.forEach((seg, i) => {
    const ts = [0, ...crossingsOnSeg[i].map(c => c.t), 1];
    // deduplicate
    const uniq = [...new Set(ts)].sort((a, b) => a - b);
    piecesOnSeg[i] = [];
    for (let k = 0; k < uniq.length - 1; k++) {
      const t0 = uniq[k];
      const t1 = uniq[k + 1];
      const x0 = seg.x1 + t0 * (seg.x2 - seg.x1);
      const y0 = seg.y1 + t0 * (seg.y2 - seg.y1);
      const x1 = seg.x1 + t1 * (seg.x2 - seg.x1);
      const y1 = seg.y1 + t1 * (seg.y2 - seg.y1);
      piecesOnSeg[i].push({ segIdx: i, t0, t1, x0, y0, x1, y1 });
    }
  });

  // For each crossing, pair half-edges using straight-ahead rule
  // Half-edge: { segIdx, pieceEndIdx, direction } where direction is 'forward'/'backward'
  // We build an adjacency: "end of piece P" → "start of piece Q"

  // Key: `${segIdx}-${pieceIdx}-end` → `${segIdx}-${pieceIdx}-start`
  // We track which pieces have been visited

  // Simplified strand tracing: follow each piece end to the next piece
  // via the straight-ahead rule at crossings.

  // Build crossing lookup by position
  const crossingByPos = {};
  crossings.forEach(c => {
    const key = `${c.x.toFixed(3)},${c.y.toFixed(3)}`;
    crossingByPos[key] = c;
  });

  // For each piece end, find which crossing it connects to (if any)
  // and determine the straight-ahead continuation

  // Build adjacency: pieceKey → next pieceKey
  // pieceKey = `${segIdx}-${pieceIndex}-fwd` or `-bwd`

  function pieceKey(segIdx, pIdx, fwd) {
    return `${segIdx}-${pIdx}-${fwd ? 'fwd' : 'bwd'}`;
  }

  const nextPiece = {};  // pieceKey → pieceKey

  // For each crossing, connect the four half-edges
  crossings.forEach(c => {
    // Segment A pieces ending/starting at t=c.tA
    const piecesA = piecesOnSeg[c.segA];
    const piecesB = piecesOnSeg[c.segB];

    // Find piece on segA that ends at tA (forward), and piece that starts at tA (forward)
    const aEndIdx = piecesA.findIndex(p => Math.abs(p.t1 - c.tA) < 1e-9);
    const aStartIdx = piecesA.findIndex(p => Math.abs(p.t0 - c.tA) < 1e-9);
    const bEndIdx = piecesB.findIndex(p => Math.abs(p.t1 - c.tB) < 1e-9);
    const bStartIdx = piecesB.findIndex(p => Math.abs(p.t0 - c.tB) < 1e-9);

    // Determine angles of the 4 half-edges at the crossing
    const seg_a = segs[c.segA];
    const seg_b = segs[c.segB];
    const aFwdAngle = _angle(seg_a.x1, seg_a.y1, seg_a.x2, seg_a.y2);
    const bFwdAngle = _angle(seg_b.x1, seg_b.y1, seg_b.x2, seg_b.y2);

    // "Straight-ahead" from arriving on A forward → depart on A forward (if it exists)
    // but if the angle to B forward is closer to 0 diff, prefer B.
    // Standard rule: pair the two half-edges that are closest to collinear (180° diff)

    // The 4 directed angles at crossing:
    // arriveA = aFwdAngle + π (direction we arrived from)
    // departA = aFwdAngle
    // arriveB = bFwdAngle + π
    // departB = bFwdAngle

    // Pairing: find which departure is most collinear with each arrival
    const angA = aFwdAngle;
    const angB = bFwdAngle;

    // Angular difference between A-forward and B-forward
    const diffAB = Math.abs(_angleDiff(angA, angB));

    // If they are close to collinear (diff ≈ π), A and B are the "straight" pairs
    // Otherwise A-fwd pairs with A-fwd (straight through) and B-fwd with B-fwd
    const straightThrough = diffAB > Math.PI / 2;  // more than 90° apart → crossing

    if (straightThrough) {
      // A forward → A forward (straight through crossing)
      // B forward → B forward
      if (aEndIdx >= 0 && aStartIdx >= 0) {
        nextPiece[pieceKey(c.segA, aEndIdx, true)]  = pieceKey(c.segA, aStartIdx, true);
        nextPiece[pieceKey(c.segA, aStartIdx, false)] = pieceKey(c.segA, aEndIdx, false);
      }
      if (bEndIdx >= 0 && bStartIdx >= 0) {
        nextPiece[pieceKey(c.segB, bEndIdx, true)]  = pieceKey(c.segB, bStartIdx, true);
        nextPiece[pieceKey(c.segB, bStartIdx, false)] = pieceKey(c.segB, bEndIdx, false);
      }
    } else {
      // A forward → B forward (they are nearly collinear)
      if (aEndIdx >= 0 && bStartIdx >= 0) {
        nextPiece[pieceKey(c.segA, aEndIdx, true)]  = pieceKey(c.segB, bStartIdx, true);
        nextPiece[pieceKey(c.segB, bStartIdx, false)] = pieceKey(c.segA, aEndIdx, false);
      }
      if (bEndIdx >= 0 && aStartIdx >= 0) {
        nextPiece[pieceKey(c.segB, bEndIdx, true)]  = pieceKey(c.segA, aStartIdx, true);
        nextPiece[pieceKey(c.segA, aStartIdx, false)] = pieceKey(c.segB, bEndIdx, false);
      }
    }
  });

  // Now trace strands by following nextPiece links
  const visited = new Set();
  const strands = [];
  let strandId = 0;

  segs.forEach((_, segIdx) => {
    const pieces = piecesOnSeg[segIdx];
    pieces.forEach((piece, pIdx) => {
      const startKey = pieceKey(segIdx, pIdx, true);
      if (visited.has(startKey)) return;

      // Trace a strand starting from this piece
      const strandPieces = [];
      let current = startKey;
      let iterations = 0;
      const maxIter = segs.length * 10 + 100;

      while (current && !visited.has(current) && iterations < maxIter) {
        visited.add(current);
        // Parse key
        const parts = current.split('-');
        const si = parseInt(parts[0]);
        const pi = parseInt(parts[1]);
        const fwd = parts[2] === 'fwd';

        const pc = piecesOnSeg[si][pi];
        if (!pc) break;

        strandPieces.push({
          segIdx: si,
          t0: fwd ? pc.t0 : pc.t1,
          t1: fwd ? pc.t1 : pc.t0,
          x0: fwd ? pc.x0 : pc.x1,
          y0: fwd ? pc.y0 : pc.y1,
          x1: fwd ? pc.x1 : pc.x0,
          y1: fwd ? pc.y1 : pc.y0
        });

        current = nextPiece[current] || null;
        iterations++;
      }

      if (strandPieces.length > 0) {
        strands.push({ id: `strand-${strandId++}`, pieces: strandPieces });
      }
    });
  });

  return strands;
}

// ── Over/under assignment ─────────────────────────────────────

/**
 * Assign over/under to each crossing using 2-coloring (BFS).
 * Ensures alternation rule: consecutive crossings on same strand
 * alternate over/under.
 *
 * @param {Array} strands    From traceStrands()
 * @param {Array} crossings  From findAllCrossings()
 * @returns {Array<{crossingId:string, strandAOver:boolean}>}
 */
function assignOverUnder(strands, crossings) {
  if (!crossings || crossings.length === 0) return [];

  // Build adjacency: for each crossing, find which strands pass through it
  // and which crossing is "next" along each strand (for alternation)

  // Map crossingId → { crossingId, strandA, strandB }
  const crossingMap = {};
  crossings.forEach(c => {
    crossingMap[c.id] = { ...c, strandA: null, strandB: null };
  });

  // For each strand, find the sequence of crossings it passes through
  // We identify a crossing by checking if a piece's endpoints match crossing coords
  const strandCrossings = {};  // strandId → [crossingId in order]

  strands.forEach(strand => {
    const visited = [];
    strand.pieces.forEach(piece => {
      // Check if this piece's endpoints match any crossing
      crossings.forEach(c => {
        const atStart = (
          Math.abs(piece.x0 - c.x) < 1.0 && Math.abs(piece.y0 - c.y) < 1.0
        );
        const atEnd = (
          Math.abs(piece.x1 - c.x) < 1.0 && Math.abs(piece.y1 - c.y) < 1.0
        );
        if ((atStart || atEnd) && !visited.includes(c.id)) {
          visited.push(c.id);
        }
      });
    });
    strandCrossings[strand.id] = visited;
  });

  // Assign strandA/strandB roles at each crossing
  crossings.forEach(c => {
    const cm = crossingMap[c.id];
    strands.forEach(strand => {
      if (strandCrossings[strand.id].includes(c.id)) {
        if (cm.strandA === null) {
          cm.strandA = strand.id;
        } else if (cm.strandB === null && strand.id !== cm.strandA) {
          cm.strandB = strand.id;
        }
      }
    });
  });

  // BFS 2-coloring: color[crossingId] = true (A over) | false (B over)
  const color = {};
  const assignments = [];

  // For each strand, consecutive crossings must alternate
  // Build constraint edges: (crossingId_i, crossingId_j) must be opposite colors
  // if they are consecutive on the same strand

  const constraintGraph = {};  // crossingId → [{neighbor, mustFlip}]
  crossings.forEach(c => {
    constraintGraph[c.id] = [];
  });

  strands.forEach(strand => {
    const cids = strandCrossings[strand.id];
    for (let i = 0; i < cids.length - 1; i++) {
      // Consecutive crossings must have opposite over/under for this strand
      constraintGraph[cids[i]].push({ neighbor: cids[i + 1], mustFlip: true });
      constraintGraph[cids[i + 1]].push({ neighbor: cids[i], mustFlip: true });
    }
  });

  // BFS 2-coloring
  const queue = [];
  crossings.forEach(c => {
    if (color[c.id] === undefined) {
      color[c.id] = true;  // strandA is over
      queue.push(c.id);

      while (queue.length > 0) {
        const curr = queue.shift();
        const currColor = color[curr];
        (constraintGraph[curr] || []).forEach(edge => {
          const expectedColor = edge.mustFlip ? !currColor : currColor;
          if (color[edge.neighbor] === undefined) {
            color[edge.neighbor] = expectedColor;
            queue.push(edge.neighbor);
          }
          // If contradiction, keep existing (best-effort)
        });
      }
    }
  });

  crossings.forEach(c => {
    assignments.push({
      crossingId: c.id,
      strandAOver: color[c.id] !== false
    });
  });

  return assignments;
}

// ── Validation ────────────────────────────────────────────────

/**
 * Validate over/under assignments: every crossing assigned,
 * no strand has two consecutive crossings of same type.
 *
 * @param {Array} strands
 * @param {Array} crossings
 * @param {Array} assignments
 * @returns {{valid:boolean, violations:Array<string>}}
 */
function validateInterlace(strands, crossings, assignments) {
  const violations = [];
  const assignMap = {};
  assignments.forEach(a => { assignMap[a.crossingId] = a.strandAOver; });

  // Check all crossings assigned
  crossings.forEach(c => {
    if (assignMap[c.id] === undefined) {
      violations.push(c.id);
    }
  });

  // Check alternation per strand
  // Build crossing sequences per strand
  const strandCrossSeq = {};
  strands.forEach(s => { strandCrossSeq[s.id] = []; });

  strands.forEach(strand => {
    strand.pieces.forEach(piece => {
      crossings.forEach(c => {
        const atStart = Math.abs(piece.x0 - c.x) < 1.0 && Math.abs(piece.y0 - c.y) < 1.0;
        if (atStart && !strandCrossSeq[strand.id].includes(c.id)) {
          strandCrossSeq[strand.id].push(c.id);
        }
      });
    });
  });

  // Check each strand for alternation violations
  strands.forEach(strand => {
    const seq = strandCrossSeq[strand.id];
    for (let i = 0; i < seq.length - 1; i++) {
      const a1 = assignMap[seq[i]];
      const a2 = assignMap[seq[i + 1]];
      if (a1 !== undefined && a2 !== undefined && a1 === a2) {
        if (!violations.includes(seq[i])) {
          violations.push(seq[i]);
        }
      }
    }
  });

  return {
    valid: violations.length === 0,
    violations
  };
}

// ── Gap computation for rendering ────────────────────────────

/**
 * Compute gap regions for under-strands at each crossing.
 * The gap is the portion of the under-strand that should be
 * hidden (not drawn) to show the over-strand passing above it.
 *
 * @param {Array} crossings    From findAllCrossings()
 * @param {Array} assignments  From assignOverUnder()
 * @param {number} [gapWidth=5]  Half-width of gap in pixels
 * @returns {Array<{crossingId, segIdx, t0, t1}>}
 */
function computeGapRegions(crossings, assignments, gapWidth = 5) {
  const assignMap = {};
  assignments.forEach(a => { assignMap[a.crossingId] = a.strandAOver; });

  const gaps = [];

  crossings.forEach(c => {
    const strandAOver = assignMap[c.id] !== false;

    // segA is the "A strand" at this crossing
    // If strandAOver → segB goes under → gap on segB at tB
    // If !strandAOver → segA goes under → gap on segA at tA

    if (strandAOver) {
      // segB is under — compute gap on segB
      // We need the length of segB to convert pixel gap to t-parameter gap
      // We don't have the segments array here, but we have tB
      // Estimate: gap of gapWidth pixels on each side of crossing
      // We need segment length — store a delta in t units
      // Without segment length we use a fixed delta in t
      const dt = 0.05;  // approximate — caller should adjust if needed
      gaps.push({
        crossingId: c.id,
        segIdx: c.segB,
        t0: Math.max(0, c.tB - dt),
        t1: Math.min(1, c.tB + dt)
      });
    } else {
      const dt = 0.05;
      gaps.push({
        crossingId: c.id,
        segIdx: c.segA,
        t0: Math.max(0, c.tA - dt),
        t1: Math.min(1, c.tA + dt)
      });
    }
  });

  return gaps;
}

/**
 * Compute gap regions with accurate pixel-to-t conversion
 * when segment geometry is available.
 *
 * @param {Array} crossings
 * @param {Array} assignments
 * @param {Array} segments     Original segments for length computation
 * @param {number} [gapWidth=5]
 * @returns {Array<{crossingId, segIdx, t0, t1}>}
 */
function computeGapRegionsAccurate(crossings, assignments, segments, gapWidth = 5) {
  const assignMap = {};
  assignments.forEach(a => { assignMap[a.crossingId] = a.strandAOver; });

  // Normalize segments
  const segs = (segments || []).map(s => {
    if (s.p1) return { x1: s.p1.x, y1: s.p1.y, x2: s.p2.x, y2: s.p2.y };
    return { x1: s.x1, y1: s.y1, x2: s.x2, y2: s.y2 };
  });

  const gaps = [];

  crossings.forEach(c => {
    const strandAOver = assignMap[c.id] !== false;

    const underSegIdx = strandAOver ? c.segB : c.segA;
    const underT = strandAOver ? c.tB : c.tA;

    // Compute segment length for accurate dt
    let dt = 0.05;
    if (segs[underSegIdx]) {
      const seg = segs[underSegIdx];
      const segLen = Math.hypot(seg.x2 - seg.x1, seg.y2 - seg.y1);
      if (segLen > 0) {
        dt = gapWidth / segLen;
      }
    }

    gaps.push({
      crossingId: c.id,
      segIdx: underSegIdx,
      t0: Math.max(0, underT - dt),
      t1: Math.min(1, underT + dt)
    });
  });

  return gaps;
}

// ── Renderable strands ────────────────────────────────────────

/**
 * Build final renderable strand data, splitting strands at gap regions.
 *
 * Each strand may be split into multiple polylines by the under-gap regions.
 *
 * @param {Array} strands      From traceStrands()
 * @param {Array} crossings    From findAllCrossings()
 * @param {Array} assignments  From assignOverUnder()
 * @param {number} [gapWidth=5]
 * @param {Array} [segments]   Original segments (for accurate gaps)
 * @returns {Array<{strandId:string, polylines:Array<Array<{x,y}>>}>}
 */
function buildRenderableStrands(strands, crossings, assignments,
                                  gapWidth = 5, segments = null) {
  const gaps = segments
    ? computeGapRegionsAccurate(crossings, assignments, segments, gapWidth)
    : computeGapRegions(crossings, assignments, gapWidth);

  // Build a map: segIdx → list of gap intervals [t0, t1]
  const gapsBySegIdx = {};
  gaps.forEach(g => {
    if (!gapsBySegIdx[g.segIdx]) gapsBySegIdx[g.segIdx] = [];
    gapsBySegIdx[g.segIdx].push({ t0: g.t0, t1: g.t1 });
  });
  // Sort and merge gap intervals per segment
  Object.keys(gapsBySegIdx).forEach(si => {
    gapsBySegIdx[si].sort((a, b) => a.t0 - b.t0);
  });

  const result = [];

  strands.forEach(strand => {
    const polylines = [];
    let currentLine = [];

    strand.pieces.forEach(piece => {
      const si = piece.segIdx;
      const gapsForSeg = gapsBySegIdx[si] || [];

      // Determine traversal direction
      const forward = piece.t1 > piece.t0;
      const t_start = piece.t0;
      const t_end = piece.t1;

      // Collect gap intervals that overlap with [min(t0,t1), max(t0,t1)]
      const tMin = Math.min(t_start, t_end);
      const tMax = Math.max(t_start, t_end);
      const relevantGaps = gapsForSeg.filter(g => g.t1 > tMin && g.t0 < tMax);

      if (relevantGaps.length === 0) {
        // No gaps — add start and end points
        if (currentLine.length === 0) {
          currentLine.push({ x: piece.x0, y: piece.y0 });
        }
        currentLine.push({ x: piece.x1, y: piece.y1 });
      } else {
        // Split at gaps
        // Build list of "draw" intervals by removing gaps from [t_start, t_end]
        // We work in the piece's parameter space

        // All breakpoints: start, gap boundaries, end
        let breakpoints = [t_start];
        relevantGaps.forEach(g => {
          const g0 = Math.max(g.t0, tMin);
          const g1 = Math.min(g.t1, tMax);
          breakpoints.push(g0, g1);
        });
        breakpoints.push(t_end);
        // Sort in traversal direction
        breakpoints.sort((a, b) => forward ? a - b : b - a);

        // Pair breakpoints: [draw, gap, draw, gap, ...]
        // The first interval is draw, then gap, then draw, etc.
        // Whether an interval is a draw or gap depends on if it overlaps a gap

        function interpolate(t) {
          // Segment we are on
          // piece.x0 corresponds to t0, piece.x1 to t1
          const frac = (t - piece.t0) / (piece.t1 - piece.t0);
          return {
            x: piece.x0 + frac * (piece.x1 - piece.x0),
            y: piece.y0 + frac * (piece.y1 - piece.y0)
          };
        }

        function isInGap(t) {
          return relevantGaps.some(g => t > g.t0 && t < g.t1);
        }

        // Walk through breakpoints in pairs
        for (let bi = 0; bi < breakpoints.length - 1; bi++) {
          const tA = breakpoints[bi];
          const tB = breakpoints[bi + 1];
          const tMid = (tA + tB) / 2;

          if (isInGap(tMid)) {
            // This interval is a gap — end the current polyline
            if (currentLine.length > 1) {
              // Add endpoint at gap start
              const pt = interpolate(tA);
              if (currentLine.length > 0) currentLine.push(pt);
              polylines.push(currentLine);
            }
            currentLine = [];
          } else {
            // This interval is drawn
            const ptA = interpolate(tA);
            const ptB = interpolate(tB);
            if (currentLine.length === 0) {
              currentLine.push(ptA);
            }
            currentLine.push(ptB);
          }
        }
      }
    });

    // Flush remaining polyline
    if (currentLine.length > 1) {
      polylines.push(currentLine);
    }

    result.push({
      strandId: strand.id,
      polylines
    });
  });

  return result;
}

// ── Exports ───────────────────────────────────────────────────

export {
  traceStrands,
  findAllCrossings,
  assignOverUnder,
  validateInterlace,
  computeGapRegions,
  computeGapRegionsAccurate,
  buildRenderableStrands
};

export default {
  traceStrands,
  assignOverUnder,
  buildRenderableStrands
};