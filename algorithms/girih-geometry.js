// ============================================================
// FILE: algorithms/girih-geometry.js
// ============================================================
// Mathematical source:
//   Peter J. Lu & Paul J. Steinhardt (2007) "Decagonal and
//   Quasi-crystalline Tilings in Medieval Islamic Architecture"
//   Science Vol.315
//   Emil Makovicky (1992) crystallographic analysis

const PHI = (1 + Math.sqrt(5)) / 2; // Golden ratio ≈ 1.6180339887

// ---------------------------------------------------------------------------
// HELPER: rotate a point around origin
// ---------------------------------------------------------------------------
function _rotatePoint(x, y, theta) {
  const c = Math.cos(theta);
  const s = Math.sin(theta);
  return { x: x * c - y * s, y: x * s + y * c };
}

// ---------------------------------------------------------------------------
// rotatePoints — rotate all points around (cx, cy) by theta radians
// ---------------------------------------------------------------------------
function rotatePoints(points, cx, cy, theta) {
  return points.map(p => {
    const dx = p.x - cx;
    const dy = p.y - cy;
    const r = _rotatePoint(dx, dy, theta);
    return { x: r.x + cx, y: r.y + cy };
  });
}

// ---------------------------------------------------------------------------
// translatePoints — translate all points by (dx, dy)
// ---------------------------------------------------------------------------
function translatePoints(points, dx, dy) {
  return points.map(p => ({ x: p.x + dx, y: p.y + dy }));
}

// ---------------------------------------------------------------------------
// edgeMidpoints — midpoint of each edge
// ---------------------------------------------------------------------------
function edgeMidpoints(points) {
  const n = points.length;
  return points.map((p, i) => {
    const q = points[(i + 1) % n];
    return { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, edgeIndex: i };
  });
}

// ---------------------------------------------------------------------------
// _buildPolygon — trace polygon from start using angles and side lengths
// angles: array of absolute heading angles (radians) for each edge
// sides:  array of side lengths
// ---------------------------------------------------------------------------
function _buildPolygon(angles, sides) {
  const pts = [{ x: 0, y: 0 }];
  for (let i = 0; i < angles.length - 1; i++) {
    const prev = pts[pts.length - 1];
    pts.push({
      x: prev.x + sides[i] * Math.cos(angles[i]),
      y: prev.y + sides[i] * Math.sin(angles[i]),
    });
  }
  return pts;
}

// ---------------------------------------------------------------------------
// _centroid — centroid of a polygon
// ---------------------------------------------------------------------------
function _centroid(pts) {
  const n = pts.length;
  let x = 0, y = 0;
  for (const p of pts) { x += p.x; y += p.y; }
  return { x: x / n, y: y / n };
}

// ---------------------------------------------------------------------------
// TILE BUILDERS (all centered at origin, pointing up, side = s)
// ---------------------------------------------------------------------------

// TILE 1 — Toban (Decagon): 10 equal sides, all interior angles 144°
function _toban(s) {
  const r = s / (2 * Math.sin(Math.PI / 10));
  const pts = [];
  for (let i = 0; i < 10; i++) {
    const angle = i * (2 * Math.PI / 10) - Math.PI / 2;
    pts.push({ x: r * Math.cos(angle), y: r * Math.sin(angle) });
  }
  return pts;
}

// TILE 2 — Pange (Pentagon): 5 equal sides, all interior angles 108°
function _pange(s) {
  const r = s / (2 * Math.sin(Math.PI / 5));
  const pts = [];
  for (let i = 0; i < 5; i++) {
    const angle = i * (2 * Math.PI / 5) - Math.PI / 2;
    pts.push({ x: r * Math.cos(angle), y: r * Math.sin(angle) });
  }
  return pts;
}

// TILE 3 — Shesh Band (Elongated Hexagon):
//   Interior angles: 72°, 144°, 144°, 72°, 144°, 144°
//   Sides: s, s*φ, s*φ, s, s*φ, s*φ  (alternating short/long)
function _sheshBand(s) {
  // Exterior angles (turning left = positive)
  // Interior angle θ → exterior = 180° - θ
  // Seq: 72,144,144,72,144,144 → exterior: 108,36,36,108,36,36
  // Sum = 360° ✓
  const deg = Math.PI / 180;
  // Absolute headings starting rightward (0°), turning left by exterior angle
  const interiorAngles = [72, 144, 144, 72, 144, 144].map(a => a * deg);
  const sideLen = [s, s * PHI, s * PHI, s, s * PHI, s * PHI];
  let heading = 0;
  const pts = [{ x: 0, y: 0 }];
  for (let i = 0; i < 5; i++) {
    const prev = pts[pts.length - 1];
    pts.push({
      x: prev.x + sideLen[i] * Math.cos(heading),
      y: prev.y + sideLen[i] * Math.sin(heading),
    });
    // Turn: exterior = π - interior
    heading += (Math.PI - interiorAngles[i]);
  }
  // Center at centroid
  const c = _centroid(pts);
  return pts.map(p => ({ x: p.x - c.x, y: p.y - c.y }));
}

// TILE 4 — Sormeh Dan (Bowtie / Butterfly):
//   Interior angles: 72°, 72°, 216°, 72°, 72°, 216°
//   All sides equal s
function _sormehDan(s) {
  const deg = Math.PI / 180;
  const interiorAngles = [72, 72, 216, 72, 72, 216].map(a => a * deg);
  let heading = 0;
  const pts = [{ x: 0, y: 0 }];
  for (let i = 0; i < 5; i++) {
    const prev = pts[pts.length - 1];
    pts.push({
      x: prev.x + s * Math.cos(heading),
      y: prev.y + s * Math.sin(heading),
    });
    heading += (Math.PI - interiorAngles[i]);
  }
  const c = _centroid(pts);
  return pts.map(p => ({ x: p.x - c.x, y: p.y - c.y }));
}

// TILE 5 — Tabl (Rhombus): 4 equal sides, angles 72°, 108°, 72°, 108°
function _tabl(s) {
  const deg72 = 72 * Math.PI / 180;
  // Start from (0,0), go right, then turn
  const pts = [
    { x: 0, y: 0 },
    { x: s, y: 0 },
    { x: s + s * Math.cos(Math.PI - deg72), y: s * Math.sin(Math.PI - deg72) },
    { x: s * Math.cos(Math.PI - deg72), y: s * Math.sin(Math.PI - deg72) },
  ];
  const c = _centroid(pts);
  return pts.map(p => ({ x: p.x - c.x, y: p.y - c.y }));
}

// ---------------------------------------------------------------------------
// computeStrapwork — internal decorative lines connecting edge midpoints
// ---------------------------------------------------------------------------
function computeStrapwork(points, tileType) {
  const mids = edgeMidpoints(points);
  const n = mids.length;
  const lines = [];

  switch (tileType) {
    case 'toban': {
      // Connect midpoint[i] to midpoint[i+2] (every other), forming star pattern
      for (let i = 0; i < n; i++) {
        const j = (i + 2) % n;
        lines.push({ x1: mids[i].x, y1: mids[i].y, x2: mids[j].x, y2: mids[j].y });
      }
      break;
    }
    case 'pange': {
      // Connect midpoint[i] to midpoint[i+1] (adjacent pairs, wrap)
      for (let i = 0; i < n; i++) {
        const j = (i + 1) % n;
        lines.push({ x1: mids[i].x, y1: mids[i].y, x2: mids[j].x, y2: mids[j].y });
      }
      break;
    }
    case 'shesh-band': {
      // 6 edges: indices 0,1,2,3,4,5
      // Long sides: 1,2,4,5 (φ*s) → connect long to adjacent short midpoints
      // Short sides: 0,3
      // Pattern: 0↔1, 0↔5, 3↔2, 3↔4, and cross: 1↔4, 2↔5
      const pairs = [[0,1],[0,5],[3,2],[3,4],[1,4],[2,5]];
      for (const [a, b] of pairs) {
        if (a < n && b < n) {
          lines.push({ x1: mids[a].x, y1: mids[a].y, x2: mids[b].x, y2: mids[b].y });
        }
      }
      break;
    }
    case 'sormeh-dan': {
      // Bowtie: connect midpoints across the two lobes
      // Edges 0,1 (first lobe) connect to 3,4 (second lobe)
      // Reflex edges: 2 and 5
      const pairs = [[0,3],[1,4],[0,4],[1,3]];
      for (const [a, b] of pairs) {
        if (a < n && b < n) {
          lines.push({ x1: mids[a].x, y1: mids[a].y, x2: mids[b].x, y2: mids[b].y });
        }
      }
      break;
    }
    case 'tabl': {
      // Rhombus: connect midpoints of opposite pairs
      // Edge 0 ↔ 2, Edge 1 ↔ 3
      lines.push({ x1: mids[0].x, y1: mids[0].y, x2: mids[2].x, y2: mids[2].y });
      lines.push({ x1: mids[1].x, y1: mids[1].y, x2: mids[3].x, y2: mids[3].y });
      break;
    }
    default:
      break;
  }
  return lines;
}

// ---------------------------------------------------------------------------
// computeGirihTile — main entry point
// ---------------------------------------------------------------------------
function computeGirihTile(type, cx, cy, sideLength, theta = 0) {
  let rawPoints;
  switch (type) {
    case 'toban':     rawPoints = _toban(sideLength);     break;
    case 'pange':     rawPoints = _pange(sideLength);     break;
    case 'shesh-band': rawPoints = _sheshBand(sideLength); break;
    case 'sormeh-dan': rawPoints = _sormehDan(sideLength); break;
    case 'tabl':      rawPoints = _tabl(sideLength);      break;
    default:
      throw new Error(`Unknown Girih tile type: "${type}"`);
  }

  // Apply rotation then translation to (cx, cy)
  let points = rotatePoints(rawPoints, 0, 0, theta);
  points = translatePoints(points, cx, cy);

  const strapwork = computeStrapwork(points, type);

  return { points, strapwork };
}

// ---------------------------------------------------------------------------
// getGirihJoiningRules — valid neighbor tiles and alignment angles
// Based on Lu & Steinhardt (2007) Table 1
// ---------------------------------------------------------------------------
function getGirihJoiningRules(type) {
  const deg = Math.PI / 180;
  switch (type) {
    case 'toban':
      return [
        { neighborType: 'pange',     edgeIndex: 0, rotationNeeded: 180 * deg },
        { neighborType: 'shesh-band',edgeIndex: 2, rotationNeeded: 0 },
        { neighborType: 'tabl',      edgeIndex: 4, rotationNeeded: 36 * deg },
        { neighborType: 'sormeh-dan',edgeIndex: 6, rotationNeeded: 72 * deg },
        { neighborType: 'toban',     edgeIndex: 8, rotationNeeded: 180 * deg },
      ];
    case 'pange':
      return [
        { neighborType: 'toban',     edgeIndex: 0, rotationNeeded: 180 * deg },
        { neighborType: 'shesh-band',edgeIndex: 1, rotationNeeded: 36 * deg },
        { neighborType: 'sormeh-dan',edgeIndex: 2, rotationNeeded: 108 * deg },
        { neighborType: 'tabl',      edgeIndex: 3, rotationNeeded: 144 * deg },
        { neighborType: 'pange',     edgeIndex: 4, rotationNeeded: 180 * deg },
      ];
    case 'shesh-band':
      return [
        { neighborType: 'toban',      edgeIndex: 0, rotationNeeded: 0 },
        { neighborType: 'tabl',       edgeIndex: 1, rotationNeeded: 72 * deg },
        { neighborType: 'sormeh-dan', edgeIndex: 2, rotationNeeded: 144 * deg },
        { neighborType: 'pange',      edgeIndex: 3, rotationNeeded: 36 * deg },
        { neighborType: 'shesh-band', edgeIndex: 4, rotationNeeded: 180 * deg },
        { neighborType: 'tabl',       edgeIndex: 5, rotationNeeded: 108 * deg },
      ];
    case 'sormeh-dan':
      return [
        { neighborType: 'toban',     edgeIndex: 0, rotationNeeded: 72 * deg },
        { neighborType: 'pange',     edgeIndex: 1, rotationNeeded: 108 * deg },
        { neighborType: 'shesh-band',edgeIndex: 3, rotationNeeded: 144 * deg },
        { neighborType: 'tabl',      edgeIndex: 4, rotationNeeded: 36 * deg },
      ];
    case 'tabl':
      return [
        { neighborType: 'toban',      edgeIndex: 0, rotationNeeded: 36 * deg },
        { neighborType: 'shesh-band', edgeIndex: 1, rotationNeeded: 72 * deg },
        { neighborType: 'sormeh-dan', edgeIndex: 2, rotationNeeded: 36 * deg },
        { neighborType: 'pange',      edgeIndex: 3, rotationNeeded: 144 * deg },
      ];
    default:
      return [];
  }
}

export {
  computeGirihTile,
  computeStrapwork,
  getGirihJoiningRules,
  edgeMidpoints,
  rotatePoints,
  translatePoints,
};
export default computeGirihTile;