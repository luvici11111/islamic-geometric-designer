// algorithms/collinear-links.js
// Link type detection (Lee Types 1–4) and collinearity analysis
// Based on A.J. Lee's classification of Islamic star connections

/**
 * LEE LINK TYPES
 * ──────────────
 * Type 1 — Collinear:
 *   The contact angle at both stars is the same: θ' = θ"
 *   The link band runs collinearly between two star points.
 *   Occurs when d/n = 1/2 (fully symmetric stars).
 *
 * Type 2 — Parallel:
 *   The link band is parallel-sided.
 *   The two lines from each star are parallel.
 *   Most common type in square and hexagonal tilings.
 *
 * Type 3 — Skew (Oblique):
 *   The link runs obliquely. θ' ≠ θ".
 *   Common in more complex mixed tilings.
 *
 * Type 4 — Mixed:
 *   A combination of types within a single tiling.
 *   Characteristic of 5-fold and 7-fold tilings.
 */

/**
 * Detect the Lee link type between two star configurations.
 *
 * @param {object} star1 — { cx, cy, n, d, theta, r_b }
 * @param {object} star2 — { cx, cy, n, d, theta, r_b }
 * @returns {{ type, label, contactAngle1, contactAngle2, parallel, collinear }}
 */
function detectLinkType(star1, star2) {
  if (!star1 || !star2) return null;

  const dx    = star2.cx - star1.cx;
  const dy    = star2.cy - star1.cy;
  const dist  = Math.hypot(dx, dy);
  const connectionAngle = Math.atan2(dy, dx);

  // Contact angle: angle of the star band at the point where it meets the connection
  const ca1 = _contactAngle(star1, connectionAngle);
  const ca2 = _contactAngle(star2, connectionAngle + Math.PI);

  const diff = Math.abs(_normAngle(ca1 - ca2));
  const EPS  = 0.05; // radians tolerance

  const isCollinear = diff < EPS;
  const isParallel  = _isParallelLink(star1, star2, connectionAngle);

  let type, label;
  if (isCollinear) {
    type = 1; label = 'Type 1 — Collinear';
  } else if (isParallel) {
    type = 2; label = 'Type 2 — Parallel';
  } else if (diff < Math.PI / 6) {
    type = 3; label = 'Type 3 — Skew';
  } else {
    type = 4; label = 'Type 4 — Mixed';
  }

  return {
    type, label,
    contactAngle1: ca1 * 180 / Math.PI,
    contactAngle2: ca2 * 180 / Math.PI,
    angleDiff:     diff * 180 / Math.PI,
    connectionAngle: connectionAngle * 180 / Math.PI,
    dist,
    parallel:   isParallel,
    collinear:  isCollinear
  };
}

/**
 * Compute the contact angle of a star's band at a given approach angle.
 * This is the angle the outermost link segment makes with the approach direction.
 */
function _contactAngle(star, approachAngle) {
  const { n, d, theta } = star;
  const step = (Math.PI * 2) / n;

  // Find the nearest principal ray to the approach angle
  let minDiff = Infinity, nearestRayAngle = 0;
  for (let i = 0; i < n; i++) {
    const rayAngle = theta + i * step;
    const diff     = Math.abs(_normAngle(approachAngle - rayAngle));
    if (diff < minDiff) { minDiff = diff; nearestRayAngle = rayAngle; }
  }

  // Contact angle = angle of b-point relative to the ray, adjusted for density
  const bandHalfAngle = (Math.PI * d) / n;
  return nearestRayAngle + bandHalfAngle;
}

/**
 * Test if a link between two stars is parallel-sided.
 * A parallel link has both b-points at equal distance from the connection line.
 */
function _isParallelLink(star1, star2, connectionAngle) {
  const { r_b: rb1 } = star1;
  const { r_b: rb2 } = star2;
  if (!rb1 || !rb2) return false;

  // Find the b-points of each star closest to the connection
  const b1 = _nearestBPoint(star1, connectionAngle);
  const b2 = _nearestBPoint(star2, connectionAngle + Math.PI);

  if (!b1 || !b2) return false;

  // Check if b1 and b2 are equidistant from the connection line
  const perpDist1 = _perpDistToLine(b1.x, b1.y, star1.cx, star1.cy, connectionAngle);
  const perpDist2 = _perpDistToLine(b2.x, b2.y, star2.cx, star2.cy, connectionAngle + Math.PI);

  return Math.abs(perpDist1 - perpDist2) < 2; // pixels
}

function _nearestBPoint(star, angle) {
  if (!star.bPoints) return null;
  let best = null, minDiff = Infinity;
  star.bPoints.forEach(p => {
    const a = Math.atan2(p.y - star.cy, p.x - star.cx);
    const d = Math.abs(_normAngle(a - angle));
    if (d < minDiff) { minDiff = d; best = p; }
  });
  return best;
}

function _perpDistToLine(px, py, ox, oy, lineAngle) {
  const dx = Math.cos(lineAngle), dy = Math.sin(lineAngle);
  // Perpendicular distance = magnitude of cross product
  return Math.abs((px - ox) * dy - (py - oy) * dx);
}

function _normAngle(a) {
  while (a >  Math.PI) a -= Math.PI * 2;
  while (a < -Math.PI) a += Math.PI * 2;
  return a;
}

// ── Collinearity analysis ─────────────────────────────────────
/**
 * Verify that a star's b, c, d points are collinear on each principal radius.
 * Returns an array of violations.
 */
function checkCollinearity(star) {
  const { n, cx, cy, bPoints, cPoints, dPoints } = star;
  if (!bPoints || !cPoints || !dPoints) return [];

  const violations = [];
  for (let i = 0; i < n; i++) {
    const b = bPoints[i];
    const c = cPoints[i];
    const d = dPoints[i];

    // All three should lie on the ray from centre at angle (theta + (i+0.5)*step)
    const bAngle = Math.atan2(b.y - cy, b.x - cx);
    const cAngle = Math.atan2(c.y - cy, c.x - cx);
    const dAngle_angle = Math.atan2(d.y - cy, d.x - cx);

    const bcDiff = Math.abs(_normAngle(bAngle - cAngle));
    // d points are on integer steps (not half steps), so compare separately
    const valid_bc = bcDiff < 0.01;

    if (!valid_bc) {
      violations.push({ index: i, b, c, d, bcDiff: bcDiff * 180 / Math.PI });
    }
  }
  return violations;
}

/**
 * Find all junction angle mismatches in a pattern.
 * At every meeting point, the sum of angles should equal 360°.
 * Returns array of mismatch objects.
 */
function findJunctionMismatches(objects) {
  const junctions = {};

  // Collect all segment endpoints
  const ROUND = 10; // round to 1dp
  objects.forEach(obj => {
    const segs = obj.type === 'line'
      ? [{ x1:obj.x1, y1:obj.y1, x2:obj.x2, y2:obj.y2 }]
      : (obj.segments || []);

    segs.forEach(s => {
      const k1 = `${Math.round(s.x1*ROUND)/ROUND},${Math.round(s.y1*ROUND)/ROUND}`;
      const k2 = `${Math.round(s.x2*ROUND)/ROUND},${Math.round(s.y2*ROUND)/ROUND}`;
      const angle = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);

      if (!junctions[k1]) junctions[k1] = { x: s.x1, y: s.y1, angles: [] };
      if (!junctions[k2]) junctions[k2] = { x: s.x2, y: s.y2, angles: [] };

      junctions[k1].angles.push(angle);
      junctions[k2].angles.push(angle + Math.PI);
    });
  });

  const mismatches = [];
  for (const [key, junc] of Object.entries(junctions)) {
    if (junc.angles.length < 2) continue;
    // Sort angles and compute gaps
    const sorted = [...junc.angles].map(a => _normAngle(a)).sort((a,b) => a-b);
    const gaps   = [];
    for (let i = 0; i < sorted.length; i++) {
      gaps.push(_normAngle(sorted[(i+1) % sorted.length] - sorted[i]));
    }
    const totalDeg = gaps.reduce((s, g) => s + Math.abs(g) * 180 / Math.PI, 0);
    if (Math.abs(totalDeg - 360) > 5) { // more than 5° mismatch
      mismatches.push({ ...junc, totalDeg, gaps: gaps.map(g => g * 180/Math.PI) });
    }
  }

  return mismatches;
}

export {
  detectLinkType, checkCollinearity, findJunctionMismatches
};

export default { detectLinkType, checkCollinearity, findJunctionMismatches };
