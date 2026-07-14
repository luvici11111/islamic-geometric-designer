// algorithms/region-detect.js
// Closed region detection using Half-Edge Data Structure
// Source: de Berg et al. "Computational Geometry" Ch.2 — DCEL/Half-Edge
// Pure math module — no State, Canvas, or DOM imports

const SNAP_DIST = 0.5; // pixels — نقطتان تعتبران متطابقتين إذا كانتا أقرب من هذا

/**
 * اكتشاف جميع المناطق المغلقة من مجموعة خطوط.
 *
 * @param {object[]} segments — [{ x1,y1,x2,y2 }]
 * @returns {object[]} regions — [{ id, polygon:[{x,y}], area, centroid, segments }]
 */
function detectRegions(segments) {
  if (!segments || segments.length === 0) return [];

  // ── 1. بناء قاموس النقاط المتفردة ────────────────────────
  const { vertices, edges } = _buildGraph(segments);

  if (edges.length === 0) return [];

  // ── 2. بناء هيكل Half-Edge ────────────────────────────────
  const halfEdges = _buildHalfEdges(edges, vertices);

  // ── 3. استخراج الوجوه (Faces) ────────────────────────────
  const faces = _extractFaces(halfEdges, vertices);

  // ── 4. تصفية الوجه الخارجي (أكبر مساحة سالبة) ───────────
  const regions = _filterOuterFace(faces);

  return regions;
}

// ── بناء الغراف ───────────────────────────────────────────────

function _buildGraph(segments) {
  const vertices = [];
  const vtxMap   = {};
  const edges    = [];

  const _getOrAdd = (x, y) => {
    const key = `${Math.round(x/SNAP_DIST)*SNAP_DIST},${Math.round(y/SNAP_DIST)*SNAP_DIST}`;
    if (vtxMap[key] === undefined) {
      vtxMap[key] = vertices.length;
      vertices.push({ id: vertices.length, x, y, edges: [] });
    }
    return vtxMap[key];
  };

  segments.forEach((s, i) => {
    const v1 = _getOrAdd(s.x1, s.y1);
    const v2 = _getOrAdd(s.x2, s.y2);
    if (v1 === v2) return; // نقطة لا خط
    edges.push({ id: i, v1, v2, seg: s });
  });

  return { vertices, edges };
}

// ── بناء Half-Edges ───────────────────────────────────────────

function _buildHalfEdges(edges, vertices) {
  const halfEdges = [];

  edges.forEach((e, i) => {
    // كل حافة تنتج نصفَي حافة: forward و backward
    const he1 = { id: i*2,   from: e.v1, to: e.v2, twin: i*2+1, next: -1, face: -1 };
    const he2 = { id: i*2+1, from: e.v2, to: e.v1, twin: i*2,   next: -1, face: -1 };
    halfEdges.push(he1, he2);
    vertices[e.v1].edges.push(he1.id);
    vertices[e.v2].edges.push(he2.id);
  });

  // ربط next لكل half-edge:
  // next(he) = الحافة التالية التي تخرج من to(he)
  // وتكون الأقرب زاوياً بالاتجاه العكسي للساعة
  halfEdges.forEach(he => {
    const from = vertices[he.from];
    const to   = vertices[he.to];
    const inAngle = Math.atan2(
      from.y - to.y,
      from.x - to.x
    );

    // جميع الحوافنصفية الخارجة من to
    const outgoing = to.edges
      .map(eid => halfEdges[eid])
      .filter(h => h.from === he.to);

    if (outgoing.length === 0) return;

    // رتّب حسب الزاوية من inAngle باتجاه عكس الساعة
    outgoing.sort((a, b) => {
      const va = vertices[a.to], vb = vertices[b.to];
      const aa = _normAngle(Math.atan2(va.y-to.y, va.x-to.x) - inAngle);
      const ab = _normAngle(Math.atan2(vb.y-to.y, vb.x-to.x) - inAngle);
      return aa - ab;
    });

    // next هو أول outgoing بعد الزاوية المعاكسة (smallest positive angle)
    he.next = outgoing[0].id;
  });

  return halfEdges;
}

// ── استخراج الوجوه ────────────────────────────────────────────

function _extractFaces(halfEdges, vertices) {
  const visited = new Set();
  const faces   = [];

  halfEdges.forEach(startHe => {
    if (visited.has(startHe.id) || startHe.next < 0) return;

    const polygon = [];
    let   he      = startHe;
    let   steps   = 0;

    do {
      if (visited.has(he.id)) break;
      visited.add(he.id);
      polygon.push({ x: vertices[he.from].x, y: vertices[he.from].y });
      he = halfEdges[he.next];
      steps++;
    } while (he.id !== startHe.id && steps < halfEdges.length);

    if (polygon.length < 3) return;

    const area     = _signedArea(polygon);
    const centroid = _centroid(polygon);

    faces.push({
      id:         `region_${faces.length}`,
      polygon,
      area:       Math.abs(area),
      signedArea: area,
      centroid,
      segments:   _polygonToSegments(polygon)
    });
  });

  return faces;
}

// ── تصفية الوجه الخارجي ───────────────────────────────────────

function _filterOuterFace(faces) {
  if (faces.length === 0) return [];

  // الوجه الخارجي له أكبر مساحة وتوجّه سالب (CW)
  // نحتفظ فقط بالوجوه ذات التوجّه الموجب (CCW) = المناطق الداخلية
  return faces
    .filter(f => f.signedArea > 0)
    .map((f, i) => ({ ...f, id: `region_${i}` }));
}

// ── دوال هندسية مساعدة ────────────────────────────────────────

function _signedArea(polygon) {
  let area = 0;
  const n  = polygon.length;
  for (let i = 0; i < n; i++) {
    const a = polygon[i], b = polygon[(i+1) % n];
    area += (a.x * b.y - b.x * a.y);
  }
  return area / 2;
}

function _centroid(polygon) {
  let cx = 0, cy = 0, area = 0;
  const n = polygon.length;
  for (let i = 0; i < n; i++) {
    const a     = polygon[i], b = polygon[(i+1) % n];
    const cross = a.x*b.y - b.x*a.y;
    cx   += (a.x + b.x) * cross;
    cy   += (a.y + b.y) * cross;
    area += cross;
  }
  area /= 2;
  if (Math.abs(area) < 1e-10) {
    const sx = polygon.reduce((s,p)=>s+p.x,0)/n;
    const sy = polygon.reduce((s,p)=>s+p.y,0)/n;
    return { x: sx, y: sy };
  }
  return { x: cx/(6*area), y: cy/(6*area) };
}

function _polygonToSegments(polygon) {
  const segs = [];
  const n    = polygon.length;
  for (let i = 0; i < n; i++) {
    const a = polygon[i], b = polygon[(i+1) % n];
    segs.push({ x1:a.x, y1:a.y, x2:b.x, y2:b.y });
  }
  return segs;
}

function _normAngle(a) {
  while (a <= 0)        a += Math.PI * 2;
  while (a > Math.PI*2) a -= Math.PI * 2;
  return a;
}

/**
 * اختبار إذا كانت نقطة داخل منطقة (Ray Casting)
 * مفيد لأداة Fill لتحديد أي منطقة نقر عليها المستخدم
 */
function pointInRegion(px, py, region) {
  return _pointInPolygon(px, py, region.polygon);
}

function _pointInPolygon(px, py, polygon) {
  let inside = false;
  const n = polygon.length;
  for (let i = 0, j = n-1; i < n; j = i++) {
    const xi=polygon[i].x, yi=polygon[i].y;
    const xj=polygon[j].x, yj=polygon[j].y;
    if (((yi>py)!==(yj>py)) && px<(xj-xi)*(py-yi)/(yj-yi)+xi)
      inside = !inside;
  }
  return inside;
}

/**
 * إيجاد المنطقة التي تحتوي على نقطة محددة
 * تُستخدم من أداة Fill عند النقر على Canvas
 */
function findRegionAt(px, py, regions) {
  // ابحث في المناطق الأصغر أولاً (الأكثر تحديداً)
  const sorted = [...regions].sort((a,b) => a.area - b.area);
  return sorted.find(r => pointInRegion(px, py, r)) || null;
}

/**
 * دمج مجموعات من الخطوط من كائنات State المختلفة
 * تُستخدم قبل استدعاء detectRegions
 */
function extractSegmentsFromObjects(objects) {
  const segs = [];
  objects.forEach(obj => {
    if (!obj.visible || obj.isConstruction) return;
    if (obj.segments) {
      segs.push(...obj.segments.map(s => ({
        x1:s.x1, y1:s.y1, x2:s.x2, y2:s.y2
      })));
    }
    if (obj.type === 'line') {
      segs.push({ x1:obj.x1, y1:obj.y1, x2:obj.x2, y2:obj.y2 });
    }
    if (obj.points && obj.points.length > 1) {
      for (let i=0; i<obj.points.length-1; i++) {
        const a=obj.points[i], b=obj.points[i+1];
        segs.push({ x1:a.x, y1:a.y, x2:b.x, y2:b.y });
      }
      if (obj.closed && obj.points.length > 2) {
        const a=obj.points[obj.points.length-1], b=obj.points[0];
        segs.push({ x1:a.x, y1:a.y, x2:b.x, y2:b.y });
      }
    }
  });
  return segs;
}

export {
  detectRegions, pointInRegion, findRegionAt,
  extractSegmentsFromObjects
};

export default detectRegions;