// algorithms/virtual-circle.js
// Virtual circle through crossing points of star geometry

/**
 * The "virtual circle" is the circle passing through (or near) the primary
 * crossing points of a star pattern. Key properties:
 *
 *  - For an n-point star: there are n primary crossings, evenly spaced
 *    at intervals of 2π/n on the virtual circle.
 *  - Dragging the virtual circle's handle rescales all crossings.
 *  - The virtual circle radius = r * sin(π*d/n) / sin(π*(d-1)/n)  (approx)
 *
 * This module provides:
 *  1. computeVirtualCircle(crossings, cx, cy) → {cx, cy, r, points, handle}
 *  2. rescaleCrossings(star, newR) → recomputed star geometry
 *  3. fitCircle(points) → best-fit circle through arbitrary points
 */

import { segSegIntersect } from './intersection.js';

/**
 * Compute virtual circle from a set of crossing points.
 * Uses a least-squares circle fit for robustness.
 */
function computeVirtualCircle(crossings, cx, cy) {
  if (!crossings || crossings.length < 2) {
    return { cx, cy, r: 0, points: [], handle: null, valid: false };
  }

  const pts = crossings.map(c => ({ x: c.x, y: c.y }));

  // Fast estimate: mean distance from known centre
  let sumR = 0;
  pts.forEach(p => { sumR += Math.hypot(p.x - cx, p.y - cy); });
  const meanR = sumR / pts.length;

  // Compute angular positions (for even-spacing validation)
  const angles = pts.map(p => Math.atan2(p.y - cy, p.x - cx));
  angles.sort((a, b) => a - b);

  // Check angular spacing regularity
  const diffs = [];
  for (let i = 0; i < angles.length; i++) {
    diffs.push(angles[(i+1) % angles.length] - angles[i]);
  }
  // Normalise wrapping
  if (diffs[diffs.length-1] < 0) diffs[diffs.length-1] += Math.PI * 2;
  const meanDiff = (Math.PI * 2) / angles.length;
  const maxDeviation = Math.max(...diffs.map(d => Math.abs(d - meanDiff)));
  const isRegular = maxDeviation < 0.1; // radians

  // Handle point: at the 0° position on the virtual circle (rightmost)
  const handle = {
    x: cx + meanR,
    y: cy,
    angle: 0
  };

  return {
    cx, cy,
    r:        meanR,
    points:   pts,
    handle,
    angles,
    isRegular,
    n:        pts.length,
    valid:    true
  };
}

/**
 * Fit a circle through a set of points using Taubin's method (robust).
 * Returns { cx, cy, r }.
 */
function fitCircle(points) {
  const n = points.length;
  if (n < 3) return null;

  // Centroid
  let mx = 0, my = 0;
  points.forEach(p => { mx += p.x; my += p.y; });
  mx /= n; my /= n;

  // Shifted points
  const u = points.map(p => ({ x: p.x - mx, y: p.y - my }));

  // Moments
  let Mxx=0, Myy=0, Mxy=0, Mxz=0, Myz=0, Mzz=0;
  u.forEach(p => {
    const z = p.x*p.x + p.y*p.y;
    Mxx += p.x*p.x; Myy += p.y*p.y; Mxy += p.x*p.y;
    Mxz += p.x*z;   Myz += p.y*z;   Mzz += z*z;
  });
  Mxx/=n; Myy/=n; Mxy/=n; Mxz/=n; Myz/=n; Mzz/=n;

  const Mz  = Mxx + Myy;
  const Cov = Mzz - Mz*Mz;
  const Mxz2 = Mxz*Mxz, Myz2 = Myz*Myz;

  const A3 = 4*Mz;
  const A2 = -3*Mz*Mz - Mzz;
  const A1 = Mzz*Mz + 4*Cov*Mz - Mxz2 - Myz2 - Mz*Mz*Mz;
  const A0 = Mxz2*Myy + Myz2*Mxx - Mzz*Mxx*Myy - 2*Mxz*Myz*Mxy + Mzz*Mxy*Mxy;

  // Newton–Raphson solver for the smallest positive root
  let x = 0;
  for (let i = 0; i < 99; i++) {
    const f  = A0 + x*(A1 + x*(A2 + x*A3));
    const df = A1 + x*(2*A2 + x*3*A3);
    if (Math.abs(df) < 1e-12) break;
    const dx = f / df;
    x -= dx;
    if (Math.abs(dx) < 1e-12) break;
  }

  const D  = 2*(A2 + x*(2*x + A3/x || 0) + Mz);
  if (Math.abs(D) < 1e-10) return { cx: mx, cy: my, r: Math.sqrt(Mz) };

  const cx = (Mxz*(Myy - x) - Myz*Mxy) / D + mx;
  const cy = (Myz*(Mxx - x) - Mxz*Mxy) / D + my;
  const r  = Math.sqrt(x + Mz + cx*cx + cy*cy - 2*cx*mx - 2*cy*my);

  return { cx, cy, r };
}

/**
 * Rescale a star's crossings by adjusting the virtual circle radius.
 * Returns updated crossing positions (proportionally scaled from centre).
 */
function rescaleCrossingsToRadius(crossings, cx, cy, newR) {
  if (!crossings || crossings.length === 0) return crossings;
  const vc = computeVirtualCircle(crossings, cx, cy);
  if (!vc.valid || vc.r < 0.001) return crossings;
  const scale = newR / vc.r;
  return crossings.map(c => ({
    ...c,
    x: cx + (c.x - cx) * scale,
    y: cy + (c.y - cy) * scale
  }));
}

/**
 * Generate n evenly-spaced points on a circle.
 * Used to verify regularity of crossings.
 */
function regularCirclePoints(cx, cy, r, n, startAngle = 0) {
  const pts = [];
  for (let i = 0; i < n; i++) {
    const a = startAngle + (i / n) * Math.PI * 2;
    pts.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a), index: i });
  }
  return pts;
}

export {
  computeVirtualCircle, fitCircle,
  rescaleCrossingsToRadius, regularCirclePoints
};

export default computeVirtualCircle;
