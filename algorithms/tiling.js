// algorithms/tiling.js
// Tiling systems and rhomb arrangements for Islamic patterns

/**
 * Supported tiling types:
 *   square   — 4.4.4.4 grid
 *   hex      — 3.3.3.3.3.3 triangular / 6.6.6 hexagonal dual
 *   octagon  — 4.8.8 (squares + octagons)
 *   rhomb    — rhombic tiling using two rhomb shapes
 *   star12   — 12-fold star tiling
 *   penrose  — Penrose P2 (kite + dart approximation)
 */

// ── Square tiling ─────────────────────────────────────────────
function squareTiling(originX, originY, cellSize, cols, rows) {
  const cells = [];
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const x = originX + c * cellSize;
      const y = originY + r * cellSize;
      cells.push({
        type: 'square', cx: x + cellSize/2, cy: y + cellSize/2,
        corners: [
          { x, y }, { x: x+cellSize, y }, { x: x+cellSize, y: y+cellSize }, { x, y: y+cellSize }
        ],
        row: r, col: c
      });
    }
  }
  return cells;
}

// ── Hexagonal tiling (flat-top hexagons) ──────────────────────
function hexTiling(originX, originY, r, cols, rows) {
  const w = r * 2;
  const h = Math.sqrt(3) * r;
  const cells = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const cx = originX + col * (w * 0.75) + w / 2;
      const cy = originY + row * h + (col % 2 === 1 ? h / 2 : 0) + h / 2;
      const corners = [];
      for (let i = 0; i < 6; i++) {
        const a = (Math.PI / 3) * i;
        corners.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
      }
      cells.push({ type: 'hex', cx, cy, r, corners, row, col });
    }
  }
  return cells;
}

// ── Octagon + square tiling (4.8.8) ──────────────────────────
function octagonSquareTiling(originX, originY, octR, cols, rows) {
  // Each octagon has 8 vertices, connected by small squares
  const cells = [];
  const a = octR * Math.sin(Math.PI / 8) * 2; // side length of octagon
  const step = octR * Math.cos(Math.PI / 8) * 2 + a; // centre-to-centre distance... approx

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = originX + c * step;
      const cy = originY + r * step;
      const corners = [];
      for (let i = 0; i < 8; i++) {
        const angle = (Math.PI / 4) * i + Math.PI / 8;
        corners.push({ x: cx + octR * Math.cos(angle), y: cy + octR * Math.sin(angle) });
      }
      cells.push({ type: 'octagon', cx, cy, r: octR, corners, row: r, col: c });

      // Small connecting squares between octagons
      if (c < cols - 1 && r < rows - 1) {
        const sqCx = cx + step / 2;
        const sqCy = cy + step / 2;
        const hs = a / 2;
        cells.push({
          type: 'square-connector',
          cx: sqCx, cy: sqCy,
          corners: [
            { x: sqCx - hs, y: sqCy - hs }, { x: sqCx + hs, y: sqCy - hs },
            { x: sqCx + hs, y: sqCy + hs }, { x: sqCx - hs, y: sqCy + hs }
          ],
          row: r, col: c
        });
      }
    }
  }
  return cells;
}

// ── Rhombic tiling ────────────────────────────────────────────
/**
 * Two-rhomb tiling using a thin rhomb (angle α) and a thick rhomb (angle β).
 * For a 10-fold pattern: α = 36°, β = 72° (Penrose-like).
 * For a  8-fold pattern: α = 45°, β = 90°.
 * For a 12-fold pattern: α = 30°, β = 60°.
 */
function rhombTiling(originX, originY, side, n, cols, rows) {
  const alpha = Math.PI / n;         // thin rhomb half-angle
  const beta  = (Math.PI * 2) / n;  // thick rhomb half-angle
  const cells = [];

  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const cx = originX + c * side * 1.8;
      const cy = originY + r * side * 1.2;
      const isThin = (r + c) % 2 === 0;
      const halfAngle = isThin ? alpha : beta;

      // Rhomb: 4 vertices using the two diagonal directions
      const d1x = Math.cos(halfAngle), d1y = Math.sin(halfAngle);
      const d2x = Math.cos(-halfAngle), d2y = Math.sin(-halfAngle);
      const hs  = side / 2;

      cells.push({
        type: isThin ? 'rhomb-thin' : 'rhomb-thick',
        cx, cy,
        corners: [
          { x: cx - hs*d1x - hs*d2x, y: cy - hs*d1y - hs*d2y },
          { x: cx + hs*d1x - hs*d2x, y: cy + hs*d1y - hs*d2y },
          { x: cx + hs*d1x + hs*d2x, y: cy + hs*d1y + hs*d2y },
          { x: cx - hs*d1x + hs*d2x, y: cy - hs*d1y + hs*d2y }
        ],
        halfAngle,
        row: r, col: c
      });
    }
  }
  return cells;
}

// ── 12-fold star tiling ───────────────────────────────────────
function star12Tiling(originX, originY, r, cols, rows) {
  // 12-fold star tiling: squares, triangles, and hexagons
  const h = r * Math.sqrt(3);
  const cells = [];
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < cols; col++) {
      const cx = originX + col * r * 3;
      const cy = originY + row * h;
      // Generate a 12-gon (dodecagon) at each position
      const corners = [];
      for (let i = 0; i < 12; i++) {
        const a = (Math.PI / 6) * i;
        corners.push({ x: cx + r * Math.cos(a), y: cy + r * Math.sin(a) });
      }
      cells.push({ type: 'dodecagon', cx, cy, r, corners, row, col });
    }
  }
  return cells;
}

// ── Cell to segments ──────────────────────────────────────────
function cellToSegments(cell) {
  const segs = [];
  const pts  = cell.corners;
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    segs.push({ x1: a.x, y1: a.y, x2: b.x, y2: b.y });
  }
  return segs;
}

// ── Tiling to full segment list ───────────────────────────────
function tilingToSegments(cells) {
  const all = [];
  cells.forEach(cell => all.push(...cellToSegments(cell)));
  return deduplicateSegments(all);
}

function deduplicateSegments(segs) {
  const seen = new Set();
  return segs.filter(s => {
    const k1 = `${r2(s.x1)},${r2(s.y1)}_${r2(s.x2)},${r2(s.y2)}`;
    const k2 = `${r2(s.x2)},${r2(s.y2)}_${r2(s.x1)},${r2(s.y1)}`;
    if (seen.has(k1) || seen.has(k2)) return false;
    seen.add(k1);
    return true;
  });
}

function r2(v) { return Math.round(v * 100) / 100; }

export {
  squareTiling, hexTiling, octagonSquareTiling,
  rhombTiling, star12Tiling,
  cellToSegments, tilingToSegments
};

export default { squareTiling, hexTiling, octagonSquareTiling, rhombTiling, star12Tiling };
