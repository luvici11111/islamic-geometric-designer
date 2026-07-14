// ============================================================
// FILE: algorithms/bezier-smooth.js
// ============================================================
// Mathematical source:
//   Philip J. Schneider (1990) "An Algorithm for Automatically
//   Fitting Digitized Curves" — Graphics Gems I, Chapter 11
//   Catmull-Rom spline tangent estimation

// ---------------------------------------------------------------------------
// perpendicularDistance — distance from point to infinite line
// ---------------------------------------------------------------------------
function perpendicularDistance(point, lineStart, lineEnd) {
  const dx = lineEnd.x - lineStart.x;
  const dy = lineEnd.y - lineStart.y;
  const lenSq = dx * dx + dy * dy;
  if (lenSq === 0) {
    const ex = point.x - lineStart.x;
    const ey = point.y - lineStart.y;
    return Math.sqrt(ex * ex + ey * ey);
  }
  // Signed area / length
  const num = Math.abs(dy * point.x - dx * point.y + lineEnd.x * lineStart.y - lineEnd.y * lineStart.x);
  return num / Math.sqrt(lenSq);
}

// ---------------------------------------------------------------------------
// rdp — Ramer-Douglas-Peucker simplification
// ---------------------------------------------------------------------------
function rdp(points, epsilon = 1.0) {
  if (points.length < 3) return points.slice();

  function _rdpRecurse(pts, start, end, eps, result) {
    let maxDist = 0;
    let maxIdx = start;
    for (let i = start + 1; i < end; i++) {
      const d = perpendicularDistance(pts[i], pts[start], pts[end]);
      if (d > maxDist) { maxDist = d; maxIdx = i; }
    }
    if (maxDist > eps) {
      _rdpRecurse(pts, start, maxIdx, eps, result);
      result.push(pts[maxIdx]);
      _rdpRecurse(pts, maxIdx, end, eps, result);
    }
  }

  const result = [points[0]];
  _rdpRecurse(points, 0, points.length - 1, epsilon, result);
  result.push(points[points.length - 1]);
  return result;
}

// ---------------------------------------------------------------------------
// evaluateBezier — cubic Bezier at parameter t ∈ [0,1]
// ---------------------------------------------------------------------------
function evaluateBezier(p0, p1, p2, p3, t) {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const mt3 = mt2 * mt;
  const t2 = t * t;
  const t3 = t2 * t;
  return {
    x: mt3 * p0.x + 3 * mt2 * t * p1.x + 3 * mt * t2 * p2.x + t3 * p3.x,
    y: mt3 * p0.y + 3 * mt2 * t * p1.y + 3 * mt * t2 * p2.y + t3 * p3.y,
  };
}

// ---------------------------------------------------------------------------
// bezierDerivative — tangent vector at parameter t
// ---------------------------------------------------------------------------
function bezierDerivative(p0, p1, p2, p3, t) {
  const mt = 1 - t;
  const mt2 = mt * mt;
  const t2 = t * t;
  return {
    x: 3 * (mt2 * (p1.x - p0.x) + 2 * mt * t * (p2.x - p1.x) + t2 * (p3.x - p2.x)),
    y: 3 * (mt2 * (p1.y - p0.y) + 2 * mt * t * (p2.y - p1.y) + t2 * (p3.y - p2.y)),
  };
}

// ---------------------------------------------------------------------------
// chordLengthParameterize — t[i] = cumulative chord length, normalized
// ---------------------------------------------------------------------------
function chordLengthParameterize(points) {
  const n = points.length;
  const t = new Array(n).fill(0);
  for (let i = 1; i < n; i++) {
    const dx = points[i].x - points[i - 1].x;
    const dy = points[i].y - points[i - 1].y;
    t[i] = t[i - 1] + Math.sqrt(dx * dx + dy * dy);
  }
  const total = t[n - 1];
  if (total > 0) for (let i = 1; i < n; i++) t[i] /= total;
  return t;
}

// ---------------------------------------------------------------------------
// catmullRomTangent — Catmull-Rom tangent at curr
// ---------------------------------------------------------------------------
function catmullRomTangent(prev, curr, next, tension = 0.5) {
  return {
    x: tension * (next.x - prev.x),
    y: tension * (next.y - prev.y),
  };
}

// ---------------------------------------------------------------------------
// _leastSquaresFitCubic — fit ONE cubic Bezier to points[first..last]
// using precomputed u[] (chord-length parameters)
// Returns {p0, p1, p2, p3}
// ---------------------------------------------------------------------------
function _leastSquaresFitCubic(points, first, last, u, tHat1, tHat2) {
  const n = last - first + 1;
  const p0 = points[first];
  const p3 = points[last];

  // Build matrix A and rhs
  let C00 = 0, C01 = 0, C11 = 0;
  let X0 = 0, X1 = 0;

  for (let i = 0; i < n; i++) {
    const ui = u[i];
    const mt = 1 - ui;
    const b0 = mt * mt * mt;
    const b1 = 3 * mt * mt * ui;
    const b2 = 3 * mt * ui * ui;
    const b3 = ui * ui * ui;

    const a1x = tHat1.x * b1;
    const a1y = tHat1.y * b1;
    const a2x = tHat2.x * b2;
    const a2y = tHat2.y * b2;

    C00 += a1x * a1x + a1y * a1y;
    C01 += a1x * a2x + a1y * a2y;
    C11 += a2x * a2x + a2y * a2y;

    const px = points[first + i].x - (b0 * p0.x + b3 * p3.x);
    const py = points[first + i].y - (b0 * p0.y + b3 * p3.y);
    X0 += a1x * px + a1y * py;
    X1 += a2x * px + a2y * py;
  }

  const det = C00 * C11 - C01 * C01;
  let alpha1, alpha2;
  if (Math.abs(det) < 1e-10) {
    const dist = Math.hypot(p3.x - p0.x, p3.y - p0.y) / 3;
    alpha1 = dist;
    alpha2 = dist;
  } else {
    alpha1 = (X0 * C11 - X1 * C01) / det;
    alpha2 = (C00 * X1 - C01 * X0) / det;
  }

  // Guard: if alpha is negative, fall back to chord/3
  const segLen = Math.hypot(p3.x - p0.x, p3.y - p0.y);
  if (alpha1 < 1e-6 || alpha2 < 1e-6) {
    alpha1 = segLen / 3;
    alpha2 = segLen / 3;
  }

  return {
    p0,
    p1: { x: p0.x + tHat1.x * alpha1, y: p0.y + tHat1.y * alpha1 },
    p2: { x: p3.x + tHat2.x * alpha2, y: p3.y + tHat2.y * alpha2 },
    p3,
  };
}

// ---------------------------------------------------------------------------
// _maxError — max squared distance from points to Bezier
// Returns {maxDist, splitIndex}
// ---------------------------------------------------------------------------
function _maxError(points, first, last, bezier, u) {
  let maxDist = 0;
  let splitIdx = Math.floor((last - first + 1) / 2) + first;

  for (let i = first + 1; i < last; i++) {
    const pt = evaluateBezier(bezier.p0, bezier.p1, bezier.p2, bezier.p3, u[i - first]);
    const dx = points[i].x - pt.x;
    const dy = points[i].y - pt.y;
    const d = dx * dx + dy * dy;
    if (d > maxDist) { maxDist = d; splitIdx = i; }
  }
  return { maxDist: Math.sqrt(maxDist), splitIdx };
}

// ---------------------------------------------------------------------------
// _leftTangent / _rightTangent — endpoint tangent unit vectors
// ---------------------------------------------------------------------------
function _leftTangent(points, end) {
  const dx = points[end + 1].x - points[end].x;
  const dy = points[end + 1].y - points[end].y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

function _rightTangent(points, end) {
  const dx = points[end - 1].x - points[end].x;
  const dy = points[end - 1].y - points[end].y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

function _centerTangent(points, center) {
  const dx = points[center - 1].x - points[center + 1].x;
  const dy = points[center - 1].y - points[center + 1].y;
  const len = Math.hypot(dx, dy) || 1;
  return { x: dx / len, y: dy / len };
}

// ---------------------------------------------------------------------------
// _fitCubicRecurse — Schneider recursive fit
// ---------------------------------------------------------------------------
function _fitCubicRecurse(points, first, last, tHat1, tHat2, maxError, segments) {
  const n = last - first + 1;

  // Only 2 points: straight line
  if (n === 2) {
    const dist = Math.hypot(points[last].x - points[first].x, points[last].y - points[first].y) / 3;
    segments.push({
      p0: points[first],
      p1: { x: points[first].x + tHat1.x * dist, y: points[first].y + tHat1.y * dist },
      p2: { x: points[last].x + tHat2.x * dist,  y: points[last].y + tHat2.y * dist },
      p3: points[last],
    });
    return;
  }

  // Parameterize
  const uRaw = chordLengthParameterize(points.slice(first, last + 1));

  // Fit cubic
  let bezier = _leastSquaresFitCubic(points, first, last, uRaw, tHat1, tHat2);
  let { maxDist, splitIdx } = _maxError(points, first, last, bezier, uRaw);

  if (maxDist < maxError) {
    segments.push(bezier);
    return;
  }

  // Iterative reparameterization (Newton-Raphson, up to 4 iters)
  if (maxDist < maxError * maxError) {
    let u = uRaw.slice();
    for (let iter = 0; iter < 4; iter++) {
      const uPrime = _reparameterize(points, first, last, u, bezier);
      bezier = _leastSquaresFitCubic(points, first, last, uPrime, tHat1, tHat2);
      const err = _maxError(points, first, last, bezier, uPrime);
      if (err.maxDist < maxError) { segments.push(bezier); return; }
      maxDist = err.maxDist;
      splitIdx = err.splitIdx;
      u = uPrime;
    }
  }

  // Split and recurse
  const tHatCenter = _centerTangent(points, splitIdx);
  const tHatCenterNeg = { x: -tHatCenter.x, y: -tHatCenter.y };
  _fitCubicRecurse(points, first, splitIdx, tHat1, tHatCenterNeg, maxError, segments);
  _fitCubicRecurse(points, splitIdx, last, tHatCenter, tHat2, maxError, segments);
}

// ---------------------------------------------------------------------------
// _reparameterize — Newton-Raphson reparameterization
// ---------------------------------------------------------------------------
function _reparameterize(points, first, last, u, bezier) {
  const { p0, p1, p2, p3 } = bezier;
  return u.map((ui, i) => {
    if (i === 0 || i === u.length - 1) return ui;
    const pt = points[first + i];
    const q = evaluateBezier(p0, p1, p2, p3, ui);
    const q1 = bezierDerivative(p0, p1, p2, p3, ui);
    const num = q1.x * (q.x - pt.x) + q1.y * (q.y - pt.y);
    const denDot = q1.x * q1.x + q1.y * q1.y;
    // second derivative for Newton step
    const mt = 1 - ui;
    const q2x = 6 * (mt * (p2.x - 2 * p1.x + p0.x) + ui * (p3.x - 2 * p2.x + p1.x));
    const q2y = 6 * (mt * (p2.y - 2 * p1.y + p0.y) + ui * (p3.y - 2 * p2.y + p1.y));
    const den = denDot + (q.x - pt.x) * q2x + (q.y - pt.y) * q2y;
    if (Math.abs(den) < 1e-10) return ui;
    const newU = ui - num / den;
    // clamp to [0,1]
    return Math.max(0, Math.min(1, newU));
  });
}

// ---------------------------------------------------------------------------
// fitCubicBezier — main Schneider fit
// ---------------------------------------------------------------------------
function fitCubicBezier(points, maxError = 2.0) {
  if (points.length < 2) return [];
  if (points.length === 2) {
    const p0 = points[0], p3 = points[1];
    const dx = (p3.x - p0.x) / 3, dy = (p3.y - p0.y) / 3;
    return [{ p0, p1: { x: p0.x + dx, y: p0.y + dy }, p2: { x: p3.x - dx, y: p3.y - dy }, p3 }];
  }

  const tHat1 = _leftTangent(points, 0);
  const tHat2 = _rightTangent(points, points.length - 1);
  const segments = [];
  _fitCubicRecurse(points, 0, points.length - 1, tHat1, tHat2, maxError, segments);
  return segments;
}

// ---------------------------------------------------------------------------
// bezierToPoints — sample Bezier segments back to point array
// ---------------------------------------------------------------------------
function bezierToPoints(segments, samplesPerSegment = 12) {
  const result = [];
  for (let s = 0; s < segments.length; s++) {
    const { p0, p1, p2, p3 } = segments[s];
    const start = s === 0 ? 0 : 1; // avoid duplicating junction points
    for (let i = start; i <= samplesPerSegment; i++) {
      result.push(evaluateBezier(p0, p1, p2, p3, i / samplesPerSegment));
    }
  }
  return result;
}

// ---------------------------------------------------------------------------
// smoothPointsWithBezier — fast Catmull-Rom smooth
// ---------------------------------------------------------------------------
function smoothPointsWithBezier(points, tension = 0.5, closed = false) {
  const n = points.length;
  if (n < 2) return points.slice();
  if (n === 2) return points.slice();

  const result = [];
  const SAMPLES = 8;

  for (let i = 0; i < n - 1; i++) {
    const prev = points[i === 0 ? (closed ? n - 1 : 0) : i - 1];
    const curr = points[i];
    const next = points[i + 1];
    const afterNext = points[i + 2 < n ? i + 2 : (closed ? (i + 2) % n : n - 1)];

    // Catmull-Rom control points
    const t1 = catmullRomTangent(prev, curr, next, tension);
    const t2 = catmullRomTangent(curr, next, afterNext, tension);

    // Convert to cubic Bezier control points
    const p0 = curr;
    const p1 = { x: curr.x + t1.x / 3, y: curr.y + t1.y / 3 };
    const p2 = { x: next.x - t2.x / 3, y: next.y - t2.y / 3 };
    const p3 = next;

    const startSample = i === 0 ? 0 : 1;
    for (let j = startSample; j <= SAMPLES; j++) {
      result.push(evaluateBezier(p0, p1, p2, p3, j / SAMPLES));
    }
  }

  return result;
}

export {
  fitCubicBezier,
  bezierToPoints,
  catmullRomTangent,
  smoothPointsWithBezier,
  chordLengthParameterize,
  evaluateBezier,
  bezierDerivative,
  rdp,
  perpendicularDistance,
};
export default fitCubicBezier;