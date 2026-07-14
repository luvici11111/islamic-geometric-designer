// algorithms/intersection.js
// Line/segment/circle intersection math

/**
 * Segment–segment intersection.
 * Returns { x, y, t, u } or null.
 * t ∈ [0,1] on seg1, u ∈ [0,1] on seg2.
 */
function segSegIntersect(x1,y1,x2,y2, x3,y3,x4,y4) {
  const d1x=x2-x1, d1y=y2-y1;
  const d2x=x4-x3, d2y=y4-y3;
  const cross = d1x*d2y - d1y*d2x;
  if (Math.abs(cross) < 1e-10) return null; // parallel
  const t = ((x3-x1)*d2y - (y3-y1)*d2x) / cross;
  const u = ((x3-x1)*d1y - (y3-y1)*d1x) / cross;
  if (t >= 0 && t <= 1 && u >= 0 && u <= 1) {
    return { x: x1+t*d1x, y: y1+t*d1y, t, u };
  }
  return null;
}

/**
 * Infinite line–segment intersection (line through p1-p2, segment p3-p4).
 */
function lineSegIntersect(x1,y1,x2,y2, x3,y3,x4,y4) {
  const d1x=x2-x1, d1y=y2-y1;
  const d2x=x4-x3, d2y=y4-y3;
  const cross = d1x*d2y - d1y*d2x;
  if (Math.abs(cross) < 1e-10) return null;
  const u = ((x3-x1)*d1y - (y3-y1)*d1x) / cross;
  if (u >= 0 && u <= 1) {
    const t = ((x3-x1)*d2y - (y3-y1)*d2x) / cross;
    return { x: x1+t*d1x, y: y1+t*d1y, t, u };
  }
  return null;
}

/**
 * Line–circle intersection.
 * Returns array of 0, 1, or 2 points.
 */
function lineCircleIntersect(x1,y1,x2,y2, cx,cy,r) {
  const dx = x2-x1, dy = y2-y1;
  const fx = x1-cx, fy = y1-cy;
  const a = dx*dx + dy*dy;
  const b = 2*(fx*dx + fy*dy);
  const c = fx*fx + fy*fy - r*r;
  let disc = b*b - 4*a*c;
  if (disc < 0) return [];
  disc = Math.sqrt(disc);
  const t1 = (-b - disc) / (2*a);
  const t2 = (-b + disc) / (2*a);
  const pts = [];
  pts.push({ x: x1+t1*dx, y: y1+t1*dy, t: t1 });
  if (Math.abs(t1-t2) > 1e-10)
    pts.push({ x: x1+t2*dx, y: y1+t2*dy, t: t2 });
  return pts;
}

/**
 * Segment–circle intersection (only returns points where t ∈ [0,1]).
 */
function segCircleIntersect(x1,y1,x2,y2, cx,cy,r) {
  return lineCircleIntersect(x1,y1,x2,y2,cx,cy,r).filter(p => p.t >= 0 && p.t <= 1);
}

/**
 * Circle–circle intersection.
 * Returns array of 0, 1, or 2 points.
 */
function circleCircleIntersect(cx1,cy1,r1, cx2,cy2,r2) {
  const dx = cx2-cx1, dy = cy2-cy1;
  const dist = Math.hypot(dx, dy);
  if (dist > r1+r2+1e-10)             return []; // too far
  if (dist < Math.abs(r1-r2)-1e-10)  return []; // one inside other
  if (dist < 1e-10)                   return []; // concentric
  const a   = (r1*r1 - r2*r2 + dist*dist) / (2*dist);
  const h2  = r1*r1 - a*a;
  const h   = h2 < 0 ? 0 : Math.sqrt(h2);
  const mx  = cx1 + a*dx/dist;
  const my  = cy1 + a*dy/dist;
  if (h < 1e-10) return [{ x: mx, y: my }];
  return [
    { x: mx + h*dy/dist, y: my - h*dx/dist },
    { x: mx - h*dy/dist, y: my + h*dx/dist }
  ];
}

/**
 * Point–to–segment distance.
 */
function ptSegDist(px,py, x1,y1,x2,y2) {
  const dx=x2-x1, dy=y2-y1;
  const len2 = dx*dx + dy*dy;
  if (len2 < 1e-10) return Math.hypot(px-x1, py-y1);
  const t = Math.max(0, Math.min(1, ((px-x1)*dx + (py-y1)*dy) / len2));
  return Math.hypot(px - (x1+t*dx), py - (y1+t*dy));
}

/**
 * Point in polygon test (ray casting).
 */
function pointInPolygon(px, py, points) {
  let inside = false;
  for (let i = 0, j = points.length-1; i < points.length; j = i++) {
    const xi = points[i].x, yi = points[i].y;
    const xj = points[j].x, yj = points[j].y;
    if (((yi > py) !== (yj > py)) && px < (xj-xi)*(py-yi)/(yj-yi)+xi)
      inside = !inside;
  }
  return inside;
}

/**
 * Perpendicular foot from point P onto line through A-B.
 */
function perpendicularFoot(px,py, ax,ay,bx,by) {
  const dx=bx-ax, dy=by-ay;
  const len2 = dx*dx + dy*dy;
  if (len2 < 1e-10) return { x: ax, y: ay };
  const t = ((px-ax)*dx + (py-ay)*dy) / len2;
  return { x: ax+t*dx, y: ay+t*dy, t };
}

/**
 * Angle at vertex B in triangle A-B-C (in degrees).
 */
function angleBetween(ax,ay,bx,by,cx,cy) {
  const v1x=ax-bx, v1y=ay-by;
  const v2x=cx-bx, v2y=cy-by;
  const dot = v1x*v2x + v1y*v2y;
  const mag = Math.hypot(v1x,v1y) * Math.hypot(v2x,v2y);
  if (mag < 1e-10) return 0;
  return Math.acos(Math.max(-1, Math.min(1, dot/mag))) * 180 / Math.PI;
}

export {
  segSegIntersect, lineSegIntersect,
  lineCircleIntersect, segCircleIntersect, circleCircleIntersect,
  ptSegDist, pointInPolygon, perpendicularFoot, angleBetween
};

export default {
  segSegIntersect, lineSegIntersect,
  lineCircleIntersect, segCircleIntersect, circleCircleIntersect,
  ptSegDist, pointInPolygon, perpendicularFoot, angleBetween
};
