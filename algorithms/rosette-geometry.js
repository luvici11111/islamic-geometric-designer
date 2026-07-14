// algorithms/rosette-geometry.js
// Rosette construction geometry

/**
 * Compute rosette geometry.
 * A rosette is a flower-like motif with n petals radiating from a centre.
 * Each petal has an outer, mid-outer, mid-inner, and inner radius.
 *
 * @param {number} cx
 * @param {number} cy
 * @param {number} n          — number of rays/petals
 * @param {number} r_outer    — outer tip radius
 * @param {number} r_mid_out  — outer midcircle radius
 * @param {number} r_mid_in   — inner midcircle radius
 * @param {number} r_inner    — inner circle radius
 * @param {number} theta      — rotation
 * @param {object} opts
 * @returns {RosetteGeometry}
 */
function computeRosetteGeometry(cx, cy, n, r_outer, r_mid_out, r_mid_in, r_inner, theta = 0, opts = {}) {
  const { lateralType = 'parallel', terminalType = 'collinear' } = opts;

  if (n < 3) throw new Error('Rosette requires at least 3 rays');
  if (r_outer <= 0) throw new Error('Outer radius must be positive');

  const TWO_PI = Math.PI * 2;
  const step   = TWO_PI / n;

  // ── Tip points (outer ring) ───────────────────────────────
  const outerPoints = [];
  for (let i = 0; i < n; i++) {
    const a = theta + i * step;
    outerPoints.push({ x: cx + r_outer * Math.cos(a), y: cy + r_outer * Math.sin(a), index: i, level: 'outer' });
  }

  // ── Outer midcircle (between tips, like b-points in star) ─
  const midOuterPoints = [];
  for (let i = 0; i < n; i++) {
    const a = theta + (i + 0.5) * step;
    midOuterPoints.push({ x: cx + r_mid_out * Math.cos(a), y: cy + r_mid_out * Math.sin(a), index: i, level: 'midOuter' });
  }

  // ── Inner midcircle ───────────────────────────────────────
  const midInnerPoints = [];
  for (let i = 0; i < n; i++) {
    const a = theta + (i + 0.5) * step;
    midInnerPoints.push({ x: cx + r_mid_in * Math.cos(a), y: cy + r_mid_in * Math.sin(a), index: i, level: 'midInner' });
  }

  // ── Inner points ──────────────────────────────────────────
  const innerPoints = [];
  for (let i = 0; i < n; i++) {
    const a = theta + i * step;
    innerPoints.push({ x: cx + r_inner * Math.cos(a), y: cy + r_inner * Math.sin(a), index: i, level: 'inner' });
  }

  const e = { x: cx, y: cy, level: 'e' };

  // ── Build segments ────────────────────────────────────────
  const segments = [];

  for (let i = 0; i < n; i++) {
    const o   = outerPoints[i];
    const moN = midOuterPoints[i];
    const moPrv = midOuterPoints[(i - 1 + n) % n];
    const miN = midInnerPoints[i];
    const miPrv = midInnerPoints[(i - 1 + n) % n];
    const inn = innerPoints[i];

    // Outer terminal: tip → mid-outer
    segments.push({ x1:o.x,   y1:o.y,   x2:moN.x, y2:moN.y,  role:'outer-terminal', pointIdx:i });
    segments.push({ x1:o.x,   y1:o.y,   x2:moPrv.x, y2:moPrv.y, role:'outer-terminal', pointIdx:i });

    // Mid band: mid-outer → mid-inner
    if (lateralType === 'parallel') {
      segments.push({ x1:moN.x,  y1:moN.y,  x2:miN.x,  y2:miN.y,  role:'mid-lateral', pointIdx:i });
      segments.push({ x1:moPrv.x,y1:moPrv.y,x2:miPrv.x,y2:miPrv.y,role:'mid-lateral', pointIdx:i });
    } else if (lateralType === 'convergent') {
      segments.push({ x1:moN.x,  y1:moN.y,  x2:miPrv.x,y2:miPrv.y,role:'mid-lateral-conv', pointIdx:i });
      segments.push({ x1:moPrv.x,y1:moPrv.y,x2:miN.x,  y2:miN.y,  role:'mid-lateral-conv', pointIdx:i });
    }

    // Inner terminal: mid-inner → inner point
    if (terminalType !== 'collinear') {
      segments.push({ x1:miN.x,  y1:miN.y,  x2:inn.x, y2:inn.y, role:'inner-terminal', pointIdx:i });
    }
  }

  // ── Crossings ─────────────────────────────────────────────
  const crossings = _findCrossings(segments);

  // ── Virtual circle ────────────────────────────────────────
  const virtualCircle = _virtualCircle(cx, cy, crossings);

  return {
    type: 'rosette',
    cx, cy, n, r_outer, r_mid_out, r_mid_in, r_inner, theta,
    lateralType, terminalType,
    e,
    outerPoints, midOuterPoints, midInnerPoints, innerPoints,
    segments, crossings, virtualCircle
  };
}

function _findCrossings(segments) {
  const crossings = [];
  const seen = new Set();
  for (let i = 0; i < segments.length; i++) {
    for (let j = i + 1; j < segments.length; j++) {
      if (segments[i].pointIdx === segments[j].pointIdx) continue;
      const pt = _segInt(segments[i], segments[j]);
      if (!pt) continue;
      const key = `${Math.round(pt.x*10)}_${Math.round(pt.y*10)}`;
      if (seen.has(key)) continue;
      seen.add(key);
      crossings.push({ id:`cross_${crossings.length}`, x:pt.x, y:pt.y, segA:i, segB:j, over:'a' });
    }
  }
  return crossings;
}

function _virtualCircle(cx, cy, crossings) {
  if (!crossings.length) return { cx, cy, r: 0, points: [] };
  let s = 0;
  crossings.forEach(c => s += Math.hypot(c.x - cx, c.y - cy));
  return { cx, cy, r: s / crossings.length, points: crossings.map(c => ({ x:c.x, y:c.y })) };
}

function _segInt(s1, s2) {
  const x1=s1.x1,y1=s1.y1,x2=s1.x2,y2=s1.y2;
  const x3=s2.x1,y3=s2.y1,x4=s2.x2,y4=s2.y2;
  const d1x=x2-x1,d1y=y2-y1,d2x=x4-x3,d2y=y4-y3;
  const cross=d1x*d2y-d1y*d2x;
  if(Math.abs(cross)<1e-10) return null;
  const t=((x3-x1)*d2y-(y3-y1)*d2x)/cross;
  const u=((x3-x1)*d1y-(y3-y1)*d1x)/cross;
  if(t>1e-8&&t<1-1e-8&&u>1e-8&&u<1-1e-8) return {x:x1+t*d1x,y:y1+t*d1y};
  return null;
}

export { computeRosetteGeometry };
export default computeRosetteGeometry;
