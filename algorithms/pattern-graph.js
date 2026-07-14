// algorithms/pattern-graph.js
// Pattern relationship graph for Islamic geometric designs
// Source: Kaplan (2002) "Computer Graphics and Geometric Ornamental Design" Ch.3
// Uses IslamicEngine.detectLinkType (loaded as global in renderer)
// Pure math module — no State, Canvas, or DOM imports

// detectLinkType متاحة عبر window.IslamicEngine الذي يُحمَّل قبل هذا الملف
const _detectLinkType = () =>
  (typeof window !== 'undefined' && window.IslamicEngine?.detectLinkType) || null;

/**
 * بناء غراف العلاقات بين النجوم في التصميم.
 *
 * @param {object[]} stars              — كائنات من State بنوع 'star' أو 'rosette'
 *                                        كل كائن يحتوي: { id, cx, cy, n, d, r, theta, r_b }
 * @param {number}   proximityThreshold — أقصى مسافة لاعتبار نجمتين مترابطتين
 * @returns {PatternGraph}
 */
function buildPatternGraph(stars, proximityThreshold = null) {
  const nodes = stars.map(s => ({
    id:    s.id,
    star:  s,
    cx:    s.cx,
    cy:    s.cy,
    edges: []
  }));

  const byId = {};
  nodes.forEach(n => { byId[n.id] = n; });

  const edges = [];

  // حساب عتبة القرب التلقائية إذا لم تُحدَّد
  if (!proximityThreshold && stars.length > 1) {
    const dists = [];
    for (let i=0; i<stars.length; i++) {
      for (let j=i+1; j<stars.length; j++) {
        dists.push(Math.hypot(
          stars[i].cx - stars[j].cx,
          stars[i].cy - stars[j].cy
        ));
      }
    }
    dists.sort((a,b) => a-b);
    // استخدم المسافة الوسطى × 1.5 كعتبة
    proximityThreshold = dists[Math.floor(dists.length/2)] * 1.5;
  }

  // بناء الحواف بين النجوم المتجاورة
  for (let i=0; i<nodes.length; i++) {
    for (let j=i+1; j<nodes.length; j++) {
      const na   = nodes[i], nb = nodes[j];
      const dist = Math.hypot(na.cx-nb.cx, na.cy-nb.cy);

      if (dist > (proximityThreshold || Infinity)) continue;

      let linkInfo = null;
      try {
        const fn = _detectLinkType();
        if (fn) {
          linkInfo = fn(
            { ...na.star, r_b: na.star.r_b || na.star.r * 0.8 },
            { ...nb.star, r_b: nb.star.r_b || nb.star.r * 0.8 }
          );
        }
      } catch (_) {
        // IslamicEngine غير محمّل بعد — نكمل بدونه
      }

      const edge = {
        id:             `edge_${edges.length}`,
        from:           na.id,
        to:             nb.id,
        dist,
        linkType:       linkInfo?.type        || 0,
        linkLabel:      linkInfo?.label       || 'proximity',
        compatible:     _areCompatible(na.star, nb.star),
        contactAngle1:  linkInfo?.contactAngle1  || 0,
        contactAngle2:  linkInfo?.contactAngle2  || 0,
        connectionAngle: linkInfo?.connectionAngle || 0
      };

      edges.push(edge);
      na.edges.push(edge.id);
      nb.edges.push(edge.id);
    }
  }

  return {
    nodes,
    edges,
    byId,

    // ── تحليلات الغراف ──────────────────────────────────────

    /** هل النمط متصل بالكامل؟ */
    isConnected: () => _isConnected(nodes, edges),

    /** النجوم المعزولة (بدون روابط) */
    isolated: () => nodes.filter(n => n.edges.length === 0),

    /** عدد الروابط لكل نجمة */
    degree: (id) => byId[id]?.edges.length || 0,

    /** كل النجوم المرتبطة بنجمة محددة */
    neighbors: (id) => {
      const n = byId[id];
      if (!n) return [];
      return edges
        .filter(e => e.from===id || e.to===id)
        .map(e => byId[e.from===id ? e.to : e.from])
        .filter(Boolean);
    },

    /** النجوم المتوافقة هندسياً مع نجمة محددة */
    compatibleNeighbors: (id) => {
      const n = byId[id];
      if (!n) return [];
      return edges
        .filter(e => (e.from===id||e.to===id) && e.compatible)
        .map(e => byId[e.from===id ? e.to : e.from])
        .filter(Boolean);
    },

    /** إيجاد أقصر مسار بين نجمتين (BFS) */
    shortestPath: (fromId, toId) => _bfs(nodes, edges, byId, fromId, toId),

    /** تجميع النجوم في مجموعات متصلة */
    connectedComponents: () => _connectedComponents(nodes, edges, byId)
  };
}

// ── تحليل التوافق ─────────────────────────────────────────────

/**
 * هل نجمتان متوافقتان هندسياً؟
 * النجوم المتوافقة: نفس عدد الأطراف أو مضاعفاته
 */
function _areCompatible(s1, s2) {
  if (s1.n === s2.n) return true;
  if (s1.n % s2.n === 0 || s2.n % s1.n === 0) return true;
  // توافق 6-4، 12-4، 12-6، 8-4
  const compatPairs = [[4,8],[4,12],[6,12],[3,6],[3,12]];
  const a=Math.min(s1.n,s2.n), b=Math.max(s1.n,s2.n);
  return compatPairs.some(([x,y])=>x===a&&y===b);
}

// ── خوارزميات الغراف ─────────────────────────────────────────

function _isConnected(nodes, edges) {
  if (nodes.length === 0) return true;
  const visited = new Set();
  const queue   = [nodes[0].id];
  const adjMap  = _buildAdjMap(edges);

  while (queue.length > 0) {
    const id = queue.shift();
    if (visited.has(id)) continue;
    visited.add(id);
    (adjMap[id] || []).forEach(nid => {
      if (!visited.has(nid)) queue.push(nid);
    });
  }
  return visited.size === nodes.length;
}

function _bfs(nodes, edges, byId, fromId, toId) {
  const adjMap  = _buildAdjMap(edges);
  const visited = { [fromId]: true };
  const queue   = [{ id: fromId, path: [fromId] }];

  while (queue.length > 0) {
    const { id, path } = queue.shift();
    if (id === toId) return path.map(i => byId[i]);
    for (const nid of (adjMap[id] || [])) {
      if (!visited[nid]) {
        visited[nid] = true;
        queue.push({ id: nid, path: [...path, nid] });
      }
    }
  }
  return null; // لا يوجد مسار
}

function _connectedComponents(nodes, edges, byId) {
  const adjMap  = _buildAdjMap(edges);
  const visited = new Set();
  const comps   = [];

  nodes.forEach(n => {
    if (visited.has(n.id)) return;
    const comp  = [];
    const queue = [n.id];
    while (queue.length > 0) {
      const id = queue.shift();
      if (visited.has(id)) continue;
      visited.add(id);
      comp.push(byId[id]);
      (adjMap[id] || []).forEach(nid => {
        if (!visited.has(nid)) queue.push(nid);
      });
    }
    comps.push(comp);
  });

  return comps;
}

function _buildAdjMap(edges) {
  const map = {};
  edges.forEach(e => {
    if (!map[e.from]) map[e.from] = [];
    if (!map[e.to])   map[e.to]   = [];
    map[e.from].push(e.to);
    map[e.to].push(e.from);
  });
  return map;
}

// ── اقتراح مواضع نجوم جديدة ──────────────────────────────────

/**
 * اقتراح مواضع لنجوم إضافية لإكمال النمط.
 *
 * @param {PatternGraph} graph
 * @param {number}       spacing   — المسافة المطلوبة بين النجوم
 * @param {string}       gridType  — 'square' | 'hex' | 'radial'
 * @returns {object[]} — [{ cx, cy, suggestedN, basedOn, reason }]
 */
function suggestStarPositions(graph, spacing, gridType = 'square') {
  const suggestions = [];
  const existing    = new Set(
    graph.nodes.map(n => `${Math.round(n.cx)},${Math.round(n.cy)}`)
  );

  graph.nodes.forEach(node => {
    const offsets = _gridOffsets(gridType, spacing);
    offsets.forEach(({ dx, dy }) => {
      const cx  = Math.round(node.cx + dx);
      const cy  = Math.round(node.cy + dy);
      const key = `${cx},${cy}`;
      if (existing.has(key)) return;
      existing.add(key);
      suggestions.push({
        cx, cy,
        suggestedN: node.star.n,
        basedOn:    node.id,
        reason:     `${gridType} grid from star ${node.id}`
      });
    });
  });

  return suggestions;
}

function _gridOffsets(gridType, spacing) {
  switch (gridType) {
    case 'hex': {
      const h = spacing * Math.sqrt(3) / 2;
      return [
        { dx:  spacing,    dy: 0  }, { dx: -spacing,   dy: 0  },
        { dx:  spacing/2,  dy: h  }, { dx: -spacing/2, dy: h  },
        { dx:  spacing/2,  dy: -h }, { dx: -spacing/2, dy: -h }
      ];
    }
    case 'radial': {
      const offsets = [];
      for (let i=0; i<6; i++) {
        const a = (i/6) * Math.PI * 2;
        offsets.push({ dx: Math.cos(a)*spacing, dy: Math.sin(a)*spacing });
      }
      return offsets;
    }
    default: // square
      return [
        { dx:  spacing, dy: 0       }, { dx: -spacing, dy: 0       },
        { dx:  0,       dy: spacing }, { dx:  0,       dy: -spacing }
      ];
  }
}

// ── حساب الفراغات البينية ─────────────────────────────────────

/**
 * حساب المسافات البينية بين جميع النجوم المتجاورة.
 */
function analyzeSpacing(graph) {
  if (graph.edges.length === 0) return null;

  const dists = graph.edges.map(e => e.dist);
  dists.sort((a,b) => a-b);

  const mean   = dists.reduce((s,d)=>s+d,0) / dists.length;
  const stddev = Math.sqrt(
    dists.reduce((s,d)=>s+(d-mean)**2,0) / dists.length
  );
  const isUniform = stddev < mean * 0.1; // أقل من 10% تشتت = موحّد

  return {
    min:       dists[0],
    max:       dists[dists.length-1],
    mean:      Math.round(mean   * 10) / 10,
    stddev:    Math.round(stddev * 10) / 10,
    isUniform,
    histogram: _histogram(dists, 5)
  };
}

function _histogram(values, bins) {
  const min = values[0], max = values[values.length-1];
  const w   = (max - min) / bins || 1;
  const h   = new Array(bins).fill(0);
  values.forEach(v => {
    const i = Math.min(bins-1, Math.floor((v-min)/w));
    h[i]++;
  });
  return h;
}

export {
  buildPatternGraph,
  suggestStarPositions,
  analyzeSpacing
};

export default buildPatternGraph;