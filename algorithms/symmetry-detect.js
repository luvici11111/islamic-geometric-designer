// ============================================================
// FILE: algorithms/symmetry-detect.js
// ============================================================
// Mathematical source:
//   Hermann Weyl "Symmetry" (1952) — mathematical classification.
//   Peter Brass et al. "Research Problems in Discrete Geometry" (2005).
//   Abas & Salman "Symmetries of Islamic Geometrical Patterns" (1995).
// ============================================================

'use strict';

const TOLERANCE = 2.0;       // px — point match tolerance
const DEDUP_TOL = 0.5;       // px — deduplication tolerance
const MIN_SCORE = 0.85;      // minimum fraction for rotational symmetry
const MIN_REFL  = 0.80;      // minimum fraction for reflection axis

// ── Point set extraction ─────────────────────────────────────

/**
 * Extract all significant geometric points from State objects.
 * Returns deduplicated points within DEDUP_TOL px.
 *
 * @param {Array} objects   Array of State objects
 * @returns {Array<{x:number,y:number}>}
 */
function extractSignificantPoints(objects) {
  const raw = [];

  objects.forEach(obj => {
    if (!obj || obj.isConstruction) return;

    // Star/rosette center
    if (obj.cx !== undefined && obj.cy !== undefined) {
      raw.push({ x: obj.cx, y: obj.cy });
    }

    // Path/polygon vertices
    if (Array.isArray(obj.points)) {
      obj.points.forEach(p => {
        if (p && typeof p.x === 'number') raw.push({ x: p.x, y: p.y });
      });
    }

    // Line segment endpoints
    if (obj.type === 'line') {
      if (typeof obj.x1 === 'number') raw.push({ x: obj.x1, y: obj.y1 });
      if (typeof obj.x2 === 'number') raw.push({ x: obj.x2, y: obj.y2 });
    }

    // Segment arrays (from star geometry)
    if (Array.isArray(obj.segments)) {
      obj.segments.forEach(seg => {
        if (seg) {
          if (typeof seg.x1 === 'number') raw.push({ x: seg.x1, y: seg.y1 });
          if (typeof seg.x2 === 'number') raw.push({ x: seg.x2, y: seg.y2 });
        }
      });
    }

    // Named star geometry point arrays
    ['aPoints','bPoints','cPoints','dPoints'].forEach(key => {
      if (Array.isArray(obj[key])) {
        obj[key].forEach(p => {
          if (p && typeof p.x === 'number') raw.push({ x: p.x, y: p.y });
        });
      }
    });
  });

  // Deduplicate
  const result = [];
  raw.forEach(p => {
    const dup = result.some(q =>
      Math.abs(q.x - p.x) < DEDUP_TOL && Math.abs(q.y - p.y) < DEDUP_TOL
    );
    if (!dup) result.push(p);
  });

  return result;
}

/**
 * Compute the centroid of a point set.
 *
 * @param {Array<{x:number,y:number}>} points
 * @returns {{x:number,y:number}}
 */
function computeCentroid(points) {
  if (!points || points.length === 0) return { x: 0, y: 0 };
  const sum = points.reduce((acc, p) => ({ x: acc.x + p.x, y: acc.y + p.y }),
                             { x: 0, y: 0 });
  return { x: sum.x / points.length, y: sum.y / points.length };
}

// ── Rotational symmetry detection ────────────────────────────

/**
 * Rotate a point around a center by angle (radians).
 */
function rotatePoint(p, cx, cy, angle) {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = p.x - cx;
  const dy = p.y - cy;
  return {
    x: cx + dx * cos - dy * sin,
    y: cy + dx * sin + dy * cos
  };
}

/**
 * Check if a point matches any point in the set within tolerance.
 */
function pointInSet(p, set, tol) {
  return set.some(q =>
    Math.abs(q.x - p.x) < tol && Math.abs(q.y - p.y) < tol
  );
}

/**
 * Detect rotational symmetry of a point set around a centroid.
 *
 * Tests orders 2..maxOrder. Returns the highest order with score >= MIN_SCORE.
 *
 * @param {Array<{x:number,y:number}>} points
 * @param {{x:number,y:number}} centroid
 * @param {number} [maxOrder=12]
 * @returns {{order:number, score:number, angle:number}}
 */
function detectRotationalSymmetry(points, centroid, maxOrder = 12) {
  if (!points || points.length < 2) {
    return { order: 1, score: 0, angle: 2 * Math.PI };
  }

  let bestOrder = 1;
  let bestScore = 0;

  for (let n = 2; n <= maxOrder; n++) {
    const angle = (2 * Math.PI) / n;
    let matched = 0;

    points.forEach(p => {
      const rotated = rotatePoint(p, centroid.x, centroid.y, angle);
      if (pointInSet(rotated, points, TOLERANCE)) {
        matched++;
      }
    });

    const score = points.length > 0 ? matched / points.length : 0;
    if (score >= MIN_SCORE && n > bestOrder) {
      bestOrder = n;
      bestScore = score;
    }
  }

  // If order 1 (no symmetry), compute score vs self
  if (bestOrder === 1) {
    bestScore = 0;
  }

  return {
    order: bestOrder,
    score: bestScore,
    angle: (2 * Math.PI) / bestOrder
  };
}

/**
 * Reflect a point across a line through cx,cy at a given angle.
 */
function reflectPoint(p, cx, cy, axisAngle) {
  const dx = p.x - cx;
  const dy = p.y - cy;
  const cos2 = Math.cos(2 * axisAngle);
  const sin2 = Math.sin(2 * axisAngle);
  return {
    x: cx + dx * cos2 + dy * sin2,
    y: cy + dx * sin2 - dy * cos2
  };
}

/**
 * Detect reflection axes for a pattern with known rotational order.
 *
 * For order n, tests n candidate axes spaced PI/n apart.
 *
 * @param {Array<{x:number,y:number}>} points
 * @param {{x:number,y:number}} centroid
 * @param {number} rotOrder
 * @returns {Array<{angle:number, score:number}>}
 */
function detectReflectionAxes(points, centroid, rotOrder) {
  if (!points || points.length < 2) return [];

  const numAxes = Math.max(rotOrder, 2);
  const axes = [];

  for (let i = 0; i < numAxes; i++) {
    const axisAngle = (i * Math.PI) / numAxes;
    let matched = 0;

    points.forEach(p => {
      const reflected = reflectPoint(p, centroid.x, centroid.y, axisAngle);
      if (pointInSet(reflected, points, TOLERANCE)) {
        matched++;
      }
    });

    const score = points.length > 0 ? matched / points.length : 0;
    if (score >= MIN_REFL) {
      axes.push({ angle: axisAngle, score });
    }
  }

  return axes;
}

// ── Wallpaper group classification ───────────────────────────

/**
 * Classify the wallpaper group based on symmetry properties.
 * Uses simplified IUCr notation for the 17 crystallographic groups.
 *
 * @param {number} rotOrder       Detected rotational order (1,2,3,4,6)
 * @param {number} numReflections Number of detected reflection axes
 * @param {boolean} hasGlide      Whether glide reflection is present
 * @param {boolean} hasCenterOfRot Whether has additional centers of rotation
 * @returns {{group:string, name:string, description:string}}
 */
function classifyWallpaperGroup(rotOrder, numReflections,
                                  hasGlide = false,
                                  hasCenterOfRot = false) {
  // Build a lookup key
  const r = rotOrder;
  const m = numReflections;

  let group, name, description;

  if (r === 6) {
    if (m >= 6) {
      group = 'p6m'; name = 'p6m'; description = 'Hexagonal full symmetry (6-fold + 6 mirrors)';
    } else {
      group = 'p6'; name = 'p6'; description = '6-fold rotational symmetry, no reflections';
    }
  } else if (r === 4) {
    if (m >= 4) {
      if (hasGlide) {
        group = 'p4g'; name = 'p4g'; description = '4-fold rotation + glide reflections';
      } else {
        group = 'p4m'; name = 'p4m'; description = 'Square symmetry (4-fold + 4 mirrors)';
      }
    } else {
      group = 'p4'; name = 'p4'; description = '4-fold rotational symmetry, no reflections';
    }
  } else if (r === 3) {
    if (m >= 3) {
      group = 'p3m1'; name = 'p3m1'; description = '3-fold rotation + 3 mirror axes';
    } else {
      group = 'p3'; name = 'p3'; description = '3-fold rotational symmetry, no reflections';
    }
  } else if (r === 2) {
    if (m >= 4) {
      group = 'pmm'; name = 'pmm'; description = '2-fold rotation + perpendicular mirrors';
    } else if (m >= 2) {
      if (hasGlide) {
        group = 'cmm'; name = 'cmm'; description = '2-fold rotation + mirrors + glide';
      } else {
        group = 'pmm'; name = 'pmm'; description = 'Two perpendicular mirror axes';
      }
    } else if (hasGlide) {
      group = 'pgg'; name = 'pgg'; description = '2-fold rotation + glide reflections';
    } else {
      group = 'p2'; name = 'p2'; description = '2-fold rotational symmetry only';
    }
  } else {
    // rotOrder === 1
    if (m >= 4) {
      group = 'pmm'; name = 'pmm'; description = 'Two perpendicular mirror axes, no rotation';
    } else if (m >= 2) {
      group = 'pm'; name = 'pm'; description = 'Mirror symmetry only (two parallel mirrors)';
    } else if (m >= 1) {
      group = 'pm'; name = 'pm'; description = 'Single mirror axis';
    } else if (hasGlide) {
      group = 'pg'; name = 'pg'; description = 'Glide reflection only';
    } else {
      group = 'p1'; name = 'p1'; description = 'No symmetry (trivial group)';
    }
  }

  return { group, name, description };
}

// ── Main detection function ───────────────────────────────────

/**
 * Full symmetry analysis pipeline for a set of objects.
 *
 * @param {Array} objects  Array of State objects
 * @returns {{centroid, rotational, reflections, wallpaper, summary}}
 */
function analyzeSymmetry(objects) {
  const points = extractSignificantPoints(objects);
  const centroid = computeCentroid(points);

  const rotational = detectRotationalSymmetry(points, centroid, 12);
  const reflections = detectReflectionAxes(points, centroid, rotational.order);

  const wallpaper = classifyWallpaperGroup(
    rotational.order,
    reflections.length,
    false,
    false
  );

  const reflStr = reflections.length > 0
    ? ` + ${reflections.length} mirror ${reflections.length === 1 ? 'axis' : 'axes'}`
    : '';
  const summary = `${rotational.order}-fold rotational${reflStr} → ${wallpaper.group}`;

  return {
    centroid,
    rotational,
    reflections,
    wallpaper,
    summary
  };
}

// ── Symmetry suggestions ──────────────────────────────────────

/**
 * Suggest transformations that would complete or strengthen the
 * detected symmetry.
 *
 * @param {Array} objects              State objects
 * @param {Object} detectedSymmetry    Result from analyzeSymmetry()
 * @returns {Array<{type:string, angle:number, description:string}>}
 */
function suggestMissingSymmetry(objects, detectedSymmetry) {
  const suggestions = [];
  const { rotational, reflections } = detectedSymmetry;

  // Suggest completing rotation to next common Islamic order
  const islamicOrders = [4, 6, 8, 12];
  const current = rotational.order;
  const nextOrder = islamicOrders.find(o => o > current);
  if (nextOrder && rotational.score < 0.95) {
    suggestions.push({
      type: 'rotation',
      angle: (2 * Math.PI) / nextOrder,
      description: `Add ${nextOrder}-fold rotational symmetry (common in Islamic patterns)`
    });
  }

  // If we have rotation but no reflections, suggest adding them
  if (rotational.order >= 4 && reflections.length === 0) {
    suggestions.push({
      type: 'reflection',
      angle: 0,
      description: `Add ${rotational.order} reflection axes to achieve ${rotational.order === 6 ? 'p6m' : 'p4m'} symmetry`
    });
  }

  // Suggest completing partial reflection symmetry
  const expectedReflections = rotational.order >= 2 ? rotational.order : 1;
  if (reflections.length > 0 && reflections.length < expectedReflections) {
    suggestions.push({
      type: 'reflection',
      angle: reflections[0].angle + Math.PI / rotational.order,
      description: `Add ${expectedReflections - reflections.length} more reflection ${expectedReflections - reflections.length === 1 ? 'axis' : 'axes'} to complete symmetry`
    });
  }

  return suggestions;
}

// ── Exports ───────────────────────────────────────────────────

export {
  analyzeSymmetry,
  detectRotationalSymmetry,
  detectReflectionAxes,
  classifyWallpaperGroup,
  extractSignificantPoints,
  computeCentroid,
  suggestMissingSymmetry
};

export default analyzeSymmetry;