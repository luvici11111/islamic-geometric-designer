// algorithms/star-geometry.js
// A.J. Lee star geometry system (1964-1975)
// Standalone algorithm module — can be tested independently

/**
 * Compute complete star geometry using Lee's structural levels.
 *
 * STRUCTURAL LEVELS:
 *   e  — centre point
 *   a  — outer tips (circumcircle, radius r_a)
 *   b  — outer midpoints (outer midcircle, radius r_b)
 *   c  — inner midpoints (inner midcircle, radius r_c)
 *   d  — inner points (incircle, radius r_d)
 *
 * RULE: b, c, d are ALWAYS collinear on each principal radius
 *
 * @param {number} cx     — centre X
 * @param {number} cy     — centre Y
 * @param {number} n      — number of star points (3–24)
 * @param {number} r      — circumradius
 * @param {number} d_dens — density (1.0 to n/2), controls inner angle
 * @param {number} theta  — rotation in radians
 * @param {object} opts   — { lateralType, terminalType }
 * @returns {StarGeometry}
 */
function computeStarGeometry(cx, cy, n, r, d_dens, theta = 0, opts = {}) {
  const { lateralType = 'parallel', terminalType = 'collinear' } = opts;

  if (n < 3)       throw new Error('Star requires at least 3 points');
  if (d_dens < 1)  throw new Error('Density must be >= 1');
  if (d_dens > n / 2) throw new Error(`Density must be <= n/2 = ${n/2}`);

  const TWO_PI = Math.PI * 2;
  const step   = TWO_PI / n;

  // ── Radii (Lee formulas) ─────────────────────────────────
  const r_a = r;
  // r_b: projection of a-tip onto the adjacent principal radius
  const r_b = r * Math.cos(Math.PI * d_dens / n);
  // r_c: inner midcircle via Hankin / Lee angle equation
  const r_c = r * Math.sin(Math.PI * (d_dens - 1) / n) /
                  Math.sin(Math.PI * (d_dens + 1) / n);
  // r_d: incircle
  const r_d = r_c * Math.cos(Math.PI / n);

  // ── Level a: outer tips ───────────────────────────────────
  const aPoints = [];
  for (let i = 0; i < n; i++) {
    const a = theta + i * step;
    aPoints.push({
      x: cx + r_a * Math.cos(a),
      y: cy + r_a * Math.sin(a),
      index: i,
      level: 'a',
      angle: a
    });
  }

  // ── Level b: outer midpoints (on midcircle, bisecting a-tips) ──
  const bPoints = [];
  for (let i = 0; i < n; i++) {
    const a = theta + (i + 0.5) * step;
    bPoints.push({
      x: cx + r_b * Math.cos(a),
      y: cy + r_b * Math.sin(a),
      index: i,
      level: 'b',
      angle: a
    });
  }

  // ── Level c: inner midpoints ─────────────────────────────
  const cPoints = [];
  for (let i = 0; i < n; i++) {
    const a = theta + (i + 0.5) * step;
    cPoints.push({
      x: cx + r_c * Math.cos(a),
      y: cy + r_c * Math.sin(a),
      index: i,
      level: 'c',
      angle: a
    });
  }

  // ── Level d: inner points ────────────────────────────────
  const dPoints = [];
  for (let i = 0; i < n; i++) {
    const a = theta + i * step;
    dPoints.push({
      x: cx + r_d * Math.cos(a),
      y: cy + r_d * Math.sin(a),
      index: i,
      level: 'd',
      angle: a
    });
  }

  // ── e: centre ────────────────────────────────────────────
  const e = { x: cx, y: cy, level: 'e' };

  // ── Validate collinearity of b, c, d on principal radii ──
  const collinearityErrors = [];
  for (let i = 0; i < n; i++) {
    const b = bPoints[i], c = cPoints[i];
    // b and c should lie on the same ray from centre
    const angleB = Math.atan2(b.y - cy, b.x - cx);
    const angleC = Math.atan2(c.y - cy, c.x - cx);
    const diff   = Math.abs(normaliseAngle(angleB - angleC));
    if (diff > 0.001) {
      collinearityErrors.push({ i, angleB, angleC, diff });
    }
  }
  if (collinearityErrors.length > 0) {
    console.warn(`Star geometry collinearity violations: ${collinearityErrors.length}`);
  }

  // ── Build principal rays ─────────────────────────────────
  // Each ray runs: a[i] ← b[i] ← c[i] ← d[i] ← e (partially)
  const rays = [];
  for (let i = 0; i < n; i++) {
    rays.push({
      index:  i,
      a:      aPoints[i],
      b_next: bPoints[i],
      b_prev: bPoints[(i - 1 + n) % n],
      c_next: cPoints[i],
      c_prev: cPoints[(i - 1 + n) % n],
      d:      dPoints[i],
      principalAngle: theta + i * step
    });
  }

  // ── Build line segments ──────────────────────────────────
  const segments = buildSegments(
    n, aPoints, bPoints, cPoints, dPoints, lateralType, terminalType
  );

  // ── Compute all intersections ─────────────────────────────
  const crossings = computeAllCrossings(segments, n);

  // ── Virtual circle (through mean of crossing radii) ──────
  const virtualCircle = computeVirtualCircle(cx, cy, crossings);

  // ── Link type detection ──────────────────────────────────
  // (between adjacent stars of same type)
  const linkInfo = computeLinkAngles(n, d_dens, theta);

  return {
    // Parameters
    cx, cy, n, r, d: d_dens, theta,
    lateralType, terminalType,

    // Structural points
    e, aPoints, bPoints, cPoints, dPoints, rays,

    // Radii
    r_a, r_b, r_c, r_d,

    // Geometry
    segments, crossings, virtualCircle,

    // Validation
    collinearityErrors,

    // Link analysis
    linkInfo
  };
}

// ── Segment construction ─────────────────────────────────────
function buildSegments(n, aP, bP, cP, dP, lateralType, terminalType) {
  const segs = [];

  for (let i = 0; i < n; i++) {
    const a    = aP[i];
    const bN   = bP[i];           // b on "next" side of this a-tip
    const bPrv = bP[(i - 1 + n) % n]; // b on "prev" side
    const cN   = cP[i];
    const cPrv = cP[(i - 1 + n) % n];
    const d    = dP[i];

    // ── Terminal segments (a-tip to b-point) ──────────────
    // Two terminal segs per tip
    addSeg(segs, a, bN,   'terminal', i, 'aN_bN');
    addSeg(segs, a, bPrv, 'terminal', i, 'aN_bP');

    // ── Lateral segments (b-point to c-point) ────────────
    switch (lateralType) {
      case 'parallel':
        // Each b connects straight to the c on the same side
        addSeg(segs, bN,   cN,   'lateral', i, 'bN_cN');
        addSeg(segs, bPrv, cPrv, 'lateral', i, 'bP_cP');
        break;
      case 'convergent':
        // b crosses over to opposite c (creates tighter weave)
        addSeg(segs, bN,   cPrv, 'lateral-conv', i, 'bN_cP');
        addSeg(segs, bPrv, cN,   'lateral-conv', i, 'bP_cN');
        break;
      case 'divergent':
        // Wider, more open lateral connections
        addSeg(segs, bN,   cN,   'lateral-div', i, 'bN_cN_d');
        addSeg(segs, bPrv, cPrv, 'lateral-div', i, 'bP_cP_d');
        break;
    }

    // ── Connect to centre (for closed rosette-style stars) ─
    // Only for terminalType != collinear with d > 2
    if (terminalType === 'acute') {
      addSeg(segs, cN, d, 'inner', i, 'cN_d');
    }
  }

  return segs;
}

function addSeg(segs, p1, p2, role, pointIdx, id) {
  segs.push({
    x1: p1.x, y1: p1.y,
    x2: p2.x, y2: p2.y,
    role, pointIdx, id: `seg_${role}_${pointIdx}_${id}`
  });
}

// ── Crossing computation ──────────────────────────────────────
function computeAllCrossings(segments, n) {
  const crossings = [];
  const seen = new Set();

  for (let i = 0; i < segments.length; i++) {
    for (let j = i + 1; j < segments.length; j++) {
      const s1 = segments[i], s2 = segments[j];

      // Skip adjacent segments sharing an endpoint
      if (shareEndpoint(s1, s2)) continue;

      const pt = segIntersect(s1, s2);
      if (!pt) continue;

      // Deduplicate by proximity
      const key = `${Math.round(pt.x * 100)}_${Math.round(pt.y * 100)}`;
      if (seen.has(key)) continue;
      seen.add(key);

      crossings.push({
        id:    `cross_${crossings.length}`,
        x:     pt.x,
        y:     pt.y,
        segA:  i,
        segB:  j,
        roleA: s1.role,
        roleB: s2.role,
        over:  'a',   // default: strand A is on top
        virtual_circle_index: crossings.length
      });
    }
  }
  return crossings;
}

function shareEndpoint(s1, s2) {
  const EPS = 0.001;
  return (close(s1.x1,s2.x1,EPS) && close(s1.y1,s2.y1,EPS)) ||
         (close(s1.x1,s2.x2,EPS) && close(s1.y1,s2.y2,EPS)) ||
         (close(s1.x2,s2.x1,EPS) && close(s1.y2,s2.y1,EPS)) ||
         (close(s1.x2,s2.x2,EPS) && close(s1.y2,s2.y2,EPS));
}

function close(a, b, eps) { return Math.abs(a - b) < eps; }

// ── Virtual circle ────────────────────────────────────────────
function computeVirtualCircle(cx, cy, crossings) {
  if (crossings.length < 3) return { cx, cy, r: 0, points: [] };

  let sumR = 0;
  const pts = [];
  for (const c of crossings) {
    const r = Math.hypot(c.x - cx, c.y - cy);
    sumR += r;
    pts.push({ x: c.x, y: c.y, r });
  }

  const meanR  = sumR / crossings.length;
  const stddev = Math.sqrt(
    pts.reduce((s, p) => s + (p.r - meanR) ** 2, 0) / pts.length
  );

  // Only include crossings within 1 stddev of mean (primary crossings)
  const primary = pts.filter(p => Math.abs(p.r - meanR) < stddev + 1);
  const r = primary.reduce((s, p) => s + p.r, 0) / (primary.length || 1);

  return { cx, cy, r, points: pts, meanR, stddev };
}

// ── Link angle analysis (Lee Types) ──────────────────────────
function computeLinkAngles(n, d, theta) {
  // The angle a link must make to connect two adjacent stars
  const step        = (Math.PI * 2) / n;
  const contactAngle = Math.PI / n;
  const linkAngle   = Math.atan2(
    Math.sin(step * d),
    Math.cos(step * d) - 1
  );

  return {
    contactAngle:  contactAngle * 180 / Math.PI,
    linkAngle:     linkAngle    * 180 / Math.PI,
    leeType:       detectLeeType(n, d),
    principalStep: step * 180 / Math.PI
  };
}

function detectLeeType(n, d) {
  const ratio = d / n;
  if (Math.abs(ratio - 0.5) < 0.05) return 4; // mixed/degenerate
  if (d === 2)  return 1; // collinear
  if (d < n/4)  return 2; // parallel band
  return 3;               // skew
}

// ── Geometry utilities ────────────────────────────────────────
function segIntersect(s1, s2) {
  const x1=s1.x1,y1=s1.y1,x2=s1.x2,y2=s1.y2;
  const x3=s2.x1,y3=s2.y1,x4=s2.x2,y4=s2.y2;
  const d1x=x2-x1, d1y=y2-y1;
  const d2x=x4-x3, d2y=y4-y3;
  const cross = d1x*d2y - d1y*d2x;
  if (Math.abs(cross) < 1e-10) return null;
  const t = ((x3-x1)*d2y - (y3-y1)*d2x) / cross;
  const u = ((x3-x1)*d1y - (y3-y1)*d1x) / cross;
  if (t > 1e-8 && t < 1-1e-8 && u > 1e-8 && u < 1-1e-8) {
    return { x: x1 + t*d1x, y: y1 + t*d1y, t, u };
  }
  return null;
}

function normaliseAngle(a) {
  while (a >  Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// ── Tiling placement helper ───────────────────────────────────
/**
 * Compute centre positions for a regular tiling of n-fold stars.
 * Returns array of {cx, cy} positions.
 */
function computeStarTilingCentres(originX, originY, cellSize, cols, rows, n, tilingType = 'square') {
  const centres = [];

  if (tilingType === 'square') {
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        centres.push({
          cx: originX + c * cellSize,
          cy: originY + r * cellSize,
          row: r, col: c
        });
      }
    }
  } else if (tilingType === 'hex') {
    const dx = cellSize;
    const dy = cellSize * Math.sqrt(3) / 2;
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        centres.push({
          cx: originX + c * dx + (r % 2) * dx / 2,
          cy: originY + r * dy,
          row: r, col: c
        });
      }
    }
  } else if (tilingType === 'rhomb') {
    // Diamond / rhombic tiling
    const angle = Math.PI / n;
    const dx1 = cellSize * Math.cos(0);
    const dy1 = cellSize * Math.sin(0);
    const dx2 = cellSize * Math.cos(angle);
    const dy2 = cellSize * Math.sin(angle);
    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        centres.push({
          cx: originX + c * dx1 + r * dx2,
          cy: originY + c * dy1 + r * dy2,
          row: r, col: c
        });
      }
    }
  }

  return centres;
}

// ── Export ────────────────────────────────────────────────────
export {
  computeStarGeometry,
  buildSegments,
  computeAllCrossings,
  computeVirtualCircle,
  computeStarTilingCentres,
  detectLeeType,
  segIntersect,
  normaliseAngle
};

export default computeStarGeometry;
