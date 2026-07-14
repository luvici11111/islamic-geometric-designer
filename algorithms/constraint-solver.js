// algorithms/constraint-solver.js
// Geometric constraint solver for Islamic Geometric Designer
// Pure math module — no State, Canvas, or DOM imports
// ═══════════════════════════════════════════════════════════════

/**
 * حل قيد مسافة ثابتة بين نقطتين.
 * يُعيد النقطتين المعدَّلتين بحيث تكون المسافة بينهما = targetDist.
 *
 * @param {{x,y}} p1
 * @param {{x,y}} p2
 * @param {number} targetDist
 * @param {number} stiffness  — 0..1 (افتراضي 0.5)
 * @returns {{ p1:{x,y}, p2:{x,y}, error:number }}
 */
function constraintDistance(p1, p2, targetDist, stiffness = 0.5) {
  const dx   = p2.x - p1.x;
  const dy   = p2.y - p1.y;
  const dist = Math.hypot(dx, dy);

  if (dist < 1e-10) {
    // النقطتان متطابقتان — أبعد p2 قليلاً
    return {
      p1: { ...p1 },
      p2: { x: p1.x + targetDist, y: p1.y },
      error: targetDist
    };
  }

  const error  = dist - targetDist;
  const nx     = dx / dist;            // اتجاه الوحدة
  const ny     = dy / dist;
  const half   = error * stiffness * 0.5;

  return {
    p1: { x: p1.x + nx * half,  y: p1.y + ny * half  },
    p2: { x: p2.x - nx * half,  y: p2.y - ny * half  },
    error: Math.abs(error)
  };
}

/**
 * قيد التناظر: يعكس نقطة حول محور (ax1,ay1)→(ax2,ay2).
 *
 * @param {{x,y}} point    — النقطة المراد تناظرها
 * @param {{x,y}} axisA    — نقطة أولى على محور التناظر
 * @param {{x,y}} axisB    — نقطة ثانية على محور التناظر
 * @returns {{x,y}}        — انعكاس النقطة
 */
function constraintSymmetric(point, axisA, axisB) {
  const dx  = axisB.x - axisA.x;
  const dy  = axisB.y - axisA.y;
  const len2 = dx * dx + dy * dy;

  if (len2 < 1e-10) return { ...point }; // المحور نقطة — لا تغيير

  // إسقاط النقطة على المحور
  const t   = ((point.x - axisA.x) * dx + (point.y - axisA.y) * dy) / len2;
  const fx  = axisA.x + t * dx;
  const fy  = axisA.y + t * dy;

  // الانعكاس = 2 × foot - point
  return {
    x: 2 * fx - point.x,
    y: 2 * fy - point.y
  };
}

/**
 * قيد دائري: يُثبّت نقطة على محيط دائرة.
 * يُعيد أقرب نقطة على الدائرة للنقطة المُعطاة.
 *
 * @param {{x,y}} point    — النقطة المراد تثبيتها
 * @param {{x,y}} center   — مركز الدائرة
 * @param {number} radius  — نصف قطر الدائرة
 * @returns {{x,y,angle}}  — النقطة على الدائرة + زاويتها
 */
function constraintCircular(point, center, radius) {
  const dx    = point.x - center.x;
  const dy    = point.y - center.y;
  const dist  = Math.hypot(dx, dy);
  const angle = Math.atan2(dy, dx);

  if (dist < 1e-10) {
    // النقطة في المركز — ضعها على الزاوية 0
    return { x: center.x + radius, y: center.y, angle: 0 };
  }

  return {
    x:     center.x + (dx / dist) * radius,
    y:     center.y + (dy / dist) * radius,
    angle
  };
}

/**
 * قيد المسافات المتساوية (Equal Distance).
 * يُرتّب مجموعة نقاط بحيث تكون المسافات بينها متساوية.
 *
 * @param {{x,y}[]} points   — قائمة النقاط (مرتّبة مسبقاً)
 * @param {string}  mode     — 'linear' | 'circular'
 * @returns {{x,y}[]}        — النقاط بعد التوزيع المتساوي
 */
function constraintEqualDist(points, mode = 'linear') {
  if (points.length < 2) return points;

  if (mode === 'linear') {
    const first = points[0];
    const last  = points[points.length - 1];
    const n     = points.length - 1;
    const dx    = (last.x - first.x) / n;
    const dy    = (last.y - first.y) / n;
    return points.map((_, i) => ({ x: first.x + i * dx, y: first.y + i * dy }));
  }

  if (mode === 'circular') {
    // حساب المركز كمتوسط النقاط
    const cx = points.reduce((s, p) => s + p.x, 0) / points.length;
    const cy = points.reduce((s, p) => s + p.y, 0) / points.length;

    // حساب متوسط نصف القطر
    const r  = points.reduce((s, p) => s + Math.hypot(p.x - cx, p.y - cy), 0) / points.length;

    // توزيع متساوٍ على الدائرة
    const step = (Math.PI * 2) / points.length;
    return points.map((_, i) => ({
      x: cx + r * Math.cos(i * step),
      y: cy + r * Math.sin(i * step)
    }));
  }

  return points;
}

/**
 * محلل القيود الرئيسي.
 * يأخذ قائمة نقاط وقائمة قيود ويُطبّقها بالتكرار.
 *
 * @param {{id,x,y,fixed?}[]}  points      — النقاط
 * @param {{type,params}[]}    constraints  — القيود
 * @param {number}             iterations   — عدد التكرارات (افتراضي 20)
 * @returns {{id,x,y}[]}                   — النقاط بعد الحل
 */
function solve(points, constraints, iterations = 20) {
  // بناء خريطة id → نقطة
  const map = {};
  points.forEach(p => { map[p.id] = { ...p }; });

  for (let iter = 0; iter < iterations; iter++) {
    let totalError = 0;

    for (const c of constraints) {
      switch (c.type) {

        case 'distance': {
          const pa = map[c.idA], pb = map[c.idB];
          if (!pa || !pb) break;
          if (pa.fixed && pb.fixed) break;

          const result = constraintDistance(pa, pb, c.distance, c.stiffness || 0.5);
          totalError += result.error;

          if (!pa.fixed) { map[c.idA].x = result.p1.x; map[c.idA].y = result.p1.y; }
          if (!pb.fixed) { map[c.idB].x = result.p2.x; map[c.idB].y = result.p2.y; }
          break;
        }

        case 'circular': {
          const p = map[c.id];
          if (!p || p.fixed) break;

          const result = constraintCircular(p, c.center, c.radius);
          map[c.id].x = result.x;
          map[c.id].y = result.y;
          totalError += Math.abs(Math.hypot(p.x - c.center.x, p.y - c.center.y) - c.radius);
          break;
        }

        case 'symmetric': {
          const pa = map[c.idA], pb = map[c.idB];
          if (!pa || !pb || !c.axisA || !c.axisB) break;

          const reflected = constraintSymmetric(pa, c.axisA, c.axisB);
          const errX = reflected.x - pb.x;
          const errY = reflected.y - pb.y;
          totalError += Math.hypot(errX, errY);

          if (!pb.fixed) {
            map[c.idB].x += errX * 0.5;
            map[c.idB].y += errY * 0.5;
          }
          if (!pa.fixed) {
            const reflB = constraintSymmetric(pb, c.axisA, c.axisB);
            map[c.idA].x = (map[c.idA].x + reflB.x) * 0.5;
            map[c.idA].y = (map[c.idA].y + reflB.y) * 0.5;
          }
          break;
        }

        case 'equal-dist': {
          const pts = c.ids.map(id => map[id]).filter(Boolean);
          if (pts.length < 2) break;
          const result = constraintEqualDist(pts, c.mode || 'linear');
          result.forEach((rp, i) => {
            if (c.ids[i] && !map[c.ids[i]]?.fixed) {
              map[c.ids[i]].x = rp.x;
              map[c.ids[i]].y = rp.y;
            }
          });
          break;
        }
      }
    }

    // توقف مبكر إذا كان الخطأ صغيراً جداً
    if (totalError < 0.1) break;
  }

  return Object.values(map);
}

/**
 * تطبيق قيود نمط صلب (Rigid Group).
 * يُحرّك جميع نقاط المجموعة بنفس القدر عند تحريك أي منها.
 *
 * @param {{id,x,y}[]}  members   — أعضاء المجموعة
 * @param {string}      movedId   — id العضو الذي تحرّك
 * @param {{x,y}}       delta     — مقدار الحركة
 * @returns {{id,x,y}[]}          — جميع الأعضاء بعد الإزاحة
 */
function constraintRigidGroup(members, movedId, delta) {
  return members.map(m => ({
    ...m,
    x: m.x + delta.x,
    y: m.y + delta.y
  }));
}

export {
  constraintDistance,
  constraintSymmetric,
  constraintCircular,
  constraintEqualDist,
  constraintRigidGroup,
  solve
};

export default {
  constraintDistance,
  constraintSymmetric,
  constraintCircular,
  constraintEqualDist,
  constraintRigidGroup,
  solve
};