// ============================================================
// FILE: algorithms/boolean-ops.js
// ============================================================
// Mathematical source:
//   Sutherland & Hodgman (1974) "Reentrant Polygon Clipping"
//   Greiner & Hormann (1998) "Efficient Clipping of Arbitrary Polygons"

// ---------------------------------------------------------------------------
// polygonArea — signed area (positive = CCW)
// ---------------------------------------------------------------------------
function polygonArea(polygon) {
  const n = polygon.length;
  let area = 0;
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    area += polygon[i].x * polygon[j].y;
    area -= polygon[j].x * polygon[i].y;
  }
  return area / 2;
}

// ---------------------------------------------------------------------------
// ensureCCW / ensureCW
// ---------------------------------------------------------------------------
function ensureCCW(polygon) {
  return polygonArea(polygon) < 0 ? polygon.slice().reverse() : polygon.slice();
}

function ensureCW(polygon) {
  return polygonArea(polygon) > 0 ? polygon.slice().reverse() : polygon.slice();
}

// ---------------------------------------------------------------------------
// polygonBoundingBox
// ---------------------------------------------------------------------------
function polygonBoundingBox(polygon) {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  for (const p of polygon) {
    if (p.x < minX) minX = p.x;
    if (p.y < minY) minY = p.y;
    if (p.x > maxX) maxX = p.x;
    if (p.y > maxY) maxY = p.y;
  }
  return { minX, minY, maxX, maxY };
}

// ---------------------------------------------------------------------------
// polygonsCentroid
// ---------------------------------------------------------------------------
function polygonsCentroid(polygon) {
  const n = polygon.length;
  let x = 0, y = 0;
  for (const p of polygon) { x += p.x; y += p.y; }
  return { x: x / n, y: y / n };
}

// ---------------------------------------------------------------------------
// deduplicatePolygonPoints
// ---------------------------------------------------------------------------
function deduplicatePolygonPoints(polygon, tolerance = 0.01) {
  if (polygon.length === 0) return [];
  const tol2 = tolerance * tolerance;
  const result = [polygon[0]];
  for (let i = 1; i < polygon.length; i++) {
    const prev = result[result.length - 1];
    const curr = polygon[i];
    const dx = curr.x - prev.x;
    const dy = curr.y - prev.y;
    if (dx * dx + dy * dy > tol2) result.push(curr);
  }
  // Also check last vs first
  if (result.length > 1) {
    const last = result[result.length - 1];
    const first = result[0];
    const dx = last.x - first.x;
    const dy = last.y - first.y;
    if (dx * dx + dy * dy <= tol2) result.pop();
  }
  return result;
}

// ---------------------------------------------------------------------------
// isPointInsidePolygon — ray casting
// ---------------------------------------------------------------------------
function isPointInsidePolygon(point, polygon) {
  const n = polygon.length;
  let inside = false;
  let j = n - 1;
  for (let i = 0; i < n; j = i++) {
    const xi = polygon[i].x, yi = polygon[i].y;
    const xj = polygon[j].x, yj = polygon[j].y;
    const intersect = yi > point.y !== yj > point.y &&
      point.x < (xj - xi) * (point.y - yi) / (yj - yi) + xi;
    if (intersect) inside = !inside;
  }
  return inside;
}

// ---------------------------------------------------------------------------
// segmentIntersectForBoolean — segment-segment intersection (exclusive)
// Returns {x, y, tAB, tCD} or null
// ---------------------------------------------------------------------------
function segmentIntersectForBoolean(p1, p2, p3, p4) {
  const dx1 = p2.x - p1.x, dy1 = p2.y - p1.y;
  const dx2 = p4.x - p3.x, dy2 = p4.y - p3.y;
  const denom = dx1 * dy2 - dy1 * dx2;
  if (Math.abs(denom) < 1e-10) return null; // parallel
  const dx3 = p3.x - p1.x, dy3 = p3.y - p1.y;
  const tAB = (dx3 * dy2 - dy3 * dx2) / denom;
  const tCD = (dx3 * dy1 - dy3 * dx1) / denom;
  if (tAB <= 0 || tAB >= 1 || tCD <= 0 || tCD >= 1) return null;
  return {
    x: p1.x + tAB * dx1,
    y: p1.y + tAB * dy1,
    tAB,
    tCD,
  };
}

// ---------------------------------------------------------------------------
// Greiner-Hormann vertex list node
// ---------------------------------------------------------------------------
function _makeNode(x, y) {
  return {
    x, y,
    next: null,
    prev: null,
    neighbour: null, // corresponding node in other polygon
    entry: false,    // true = entry, false = exit
    alpha: 0,        // parameter along edge (for intersections)
    intersect: false,
    checked: false,
  };
}

function _insertNode(node, start, end) {
  // Insert intersection node sorted by alpha between start and end
  let curr = start;
  while (curr !== end && curr.alpha < node.alpha) curr = curr.next;
  node.next = curr;
  node.prev = curr.prev;
  if (curr.prev) curr.prev.next = node;
  curr.prev = node;
}

// ---------------------------------------------------------------------------
// _buildList — build doubly-linked circular list from points array
// ---------------------------------------------------------------------------
function _buildList(points) {
  const nodes = points.map(p => _makeNode(p.x, p.y));
  const n = nodes.length;
  for (let i = 0; i < n; i++) {
    nodes[i].next = nodes[(i + 1) % n];
    nodes[i].prev = nodes[(i - 1 + n) % n];
  }
  return nodes[0]; // head
}

// ---------------------------------------------------------------------------
// _listToArray — extract point array from linked list (skip intersect nodes)
//   or extract all (with intersect) for traversal
// ---------------------------------------------------------------------------
function _listToArray(head, skipIntersect = false) {
  const result = [];
  let curr = head;
  do {
    if (!skipIntersect || !curr.intersect) result.push({ x: curr.x, y: curr.y });
    curr = curr.next;
  } while (curr !== head);
  return result;
}

// ---------------------------------------------------------------------------
// findIntersections — Phase 1 of Greiner-Hormann
// ---------------------------------------------------------------------------
function findIntersections(polyA, polyB) {
  const listA = _buildList(polyA);
  const listB = _buildList(polyB);

  // Walk all edges of A vs all edges of B
  let edgeA = listA;
  do {
    let edgeB = listB;
    do {
      const ix = segmentIntersectForBoolean(
        edgeA, edgeA.next,
        edgeB, edgeB.next
      );
      if (ix) {
        const nodeA = _makeNode(ix.x, ix.y);
        nodeA.alpha = ix.tAB;
        nodeA.intersect = true;

        const nodeB = _makeNode(ix.x, ix.y);
        nodeB.alpha = ix.tCD;
        nodeB.intersect = true;

        nodeA.neighbour = nodeB;
        nodeB.neighbour = nodeA;

        _insertNode(nodeA, edgeA, edgeA.next);
        _insertNode(nodeB, edgeB, edgeB.next);
      }
      edgeB = edgeB.next;
    } while (edgeB !== listB);
    edgeA = edgeA.next;
  } while (edgeA !== listA);

  // Mark entry/exit for polyA relative to polyB
  let insideA = isPointInsidePolygon(listA, polyB);
  let curr = listA;
  do {
    if (curr.intersect) {
      curr.entry = !insideA;
      insideA = !insideA;
    }
    curr = curr.next;
  } while (curr !== listA);

  // Mark entry/exit for polyB relative to polyA
  let insideB = isPointInsidePolygon(listB, polyA);
  curr = listB;
  do {
    if (curr.intersect) {
      curr.entry = !insideB;
      insideB = !insideB;
    }
    curr = curr.next;
  } while (curr !== listB);

  return { listA, listB };
}

// ---------------------------------------------------------------------------
// _countUncheckedIntersections
// ---------------------------------------------------------------------------
function _countUnchecked(head) {
  let count = 0;
  let curr = head;
  do {
    if (curr.intersect && !curr.checked) count++;
    curr = curr.next;
  } while (curr !== head);
  return count;
}

// ---------------------------------------------------------------------------
// traverseGreinerHormann — Phase 2
// ---------------------------------------------------------------------------
function traverseGreinerHormann(listA, listB, operation) {
  // Determine traversal direction based on operation
  // union: entry->exit on A, entry->exit on B (forward)
  // intersect: entry->exit on A, entry->exit on B
  // subtract: A entry, B exit (reversed)

  let wantEntryA, wantEntryB;
  switch (operation) {
    case 'union':
      wantEntryA = false; // start at exit
      wantEntryB = false;
      break;
    case 'intersect':
      wantEntryA = true;  // start at entry
      wantEntryB = true;
      break;
    case 'subtract':
      wantEntryA = false; // start at exit on A
      wantEntryB = true;  // start at entry on B
      break;
    default:
      wantEntryA = false;
      wantEntryB = false;
  }

  const polygons = [];

  // Reset checked flags
  let c = listA;
  do { c.checked = false; c = c.next; } while (c !== listA);
  c = listB;
  do { c.checked = false; c = c.next; } while (c !== listB);

  while (_countUnchecked(listA) > 0) {
    // Find first unchecked intersection matching wantEntryA
    let curr = listA;
    while (curr) {
      if (curr.intersect && !curr.checked && curr.entry === !wantEntryA) break;
      curr = curr.next;
      if (curr === listA) { curr = null; break; }
    }
    if (!curr) break;

    const polygon = [];
    let onA = true;
    let start = curr;

    do {
      curr.checked = true;
      polygon.push({ x: curr.x, y: curr.y });

      if (onA) {
        curr = curr.next;
        while (!curr.intersect) {
          polygon.push({ x: curr.x, y: curr.y });
          curr = curr.next;
        }
        curr.checked = true;
        curr = curr.neighbour; // switch to B
        onA = false;
      } else {
        // Determine direction on B
        const forward = operation === 'subtract';
        curr = forward ? curr.next : curr.prev;
        while (!curr.intersect) {
          polygon.push({ x: curr.x, y: curr.y });
          curr = forward ? curr.next : curr.prev;
        }
        curr.checked = true;
        curr = curr.neighbour; // switch back to A
        onA = true;
      }
    } while (curr !== start);

    if (polygon.length >= 3) polygons.push(polygon);
  }

  return polygons;
}

// ---------------------------------------------------------------------------
// _boundingBoxesOverlap — quick reject
// ---------------------------------------------------------------------------
function _boundingBoxesOverlap(a, b) {
  const ba = polygonBoundingBox(a);
  const bb = polygonBoundingBox(b);
  return !(ba.maxX < bb.minX || bb.maxX < ba.minX ||
           ba.maxY < bb.minY || bb.maxY < ba.minY);
}

// ---------------------------------------------------------------------------
// _runBooleanOp — shared entry
// ---------------------------------------------------------------------------
function _runBooleanOp(polyA, polyB, operation) {
  const A = deduplicatePolygonPoints(ensureCCW(polyA));
  const B = deduplicatePolygonPoints(ensureCCW(polyB));

  if (!_boundingBoxesOverlap(A, B)) {
    if (operation === 'union') return [A, B];
    if (operation === 'subtract') return [A];
    if (operation === 'intersect') return null;
    if (operation === 'xor') return [A, B];
  }

  const { listA, listB } = findIntersections(A, B);

  // Check if there are any intersections
  let hasIntersections = false;
  let cur = listA;
  do { if (cur.intersect) { hasIntersections = true; break; } cur = cur.next; } while (cur !== listA);

  if (!hasIntersections) {
    // Containment cases
    const aInB = isPointInsidePolygon(A[0], B);
    const bInA = isPointInsidePolygon(B[0], A);

    if (operation === 'union') {
      if (aInB) return [B];
      if (bInA) return [A];
      return [A, B];
    }
    if (operation === 'intersect') {
      if (aInB) return [A];
      if (bInA) return [B];
      return null;
    }
    if (operation === 'subtract') {
      if (aInB) return null;
      if (bInA) {
        // A contains B: result is A with B as hole (simplified: return A for now)
        return [A];
      }
      return [A];
    }
    if (operation === 'xor') {
      return [A, B];
    }
  }

  const result = traverseGreinerHormann(listA, listB, operation);
  return result.length > 0 ? result : null;
}

// ---------------------------------------------------------------------------
// PUBLIC API
// ---------------------------------------------------------------------------
function polygonUnion(polyA, polyB) {
  return _runBooleanOp(polyA, polyB, 'union') || [polyA, polyB];
}

function polygonSubtract(polyA, polyB) {
  return _runBooleanOp(polyA, polyB, 'subtract') || [polyA];
}

function polygonIntersect(polyA, polyB) {
  return _runBooleanOp(polyA, polyB, 'intersect');
}

function polygonXor(polyA, polyB) {
  return _runBooleanOp(polyA, polyB, 'xor') || [polyA, polyB];
}

export {
  polygonUnion,
  polygonSubtract,
  polygonIntersect,
  polygonXor,
  findIntersections,
  traverseGreinerHormann,
  isPointInsidePolygon,
  segmentIntersectForBoolean,
  polygonArea,
  ensureCCW,
  ensureCW,
  polygonBoundingBox,
  polygonsCentroid,
  deduplicatePolygonPoints,
};
export default { polygonUnion, polygonSubtract, polygonIntersect, polygonXor };