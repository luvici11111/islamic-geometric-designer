// ============================================================
// FILE: algorithms/arabesque.js
// ============================================================
// Mathematical source:
//   L-system theory (Lindenmayer 1968) applied to Islamic arabesque.
//   Prusinkiewicz & Lindenmayer "The Algorithmic Beauty of Plants" (1990)
//   Necipoglu "The Topkapi Scroll" (1995) — geometric analysis of
//   Islamic vegetal ornament.
// ============================================================

'use strict';

// ── Predefined Islamic arabesque L-systems ───────────────────

const ARABESQUE_PRESETS = {
  'simple-spiral': {
    axiom: 'F',
    rules: { 'F': 'FF+[+F-F-F]-[-F+F+F]' },
    angle: 25,
    iterations: 4,
    stepLen: 8,
    scaleFactor: 0.7,
    description: 'Basic spiral branching'
  },
  'islamic-vine': {
    axiom: 'X',
    rules: {
      'X': 'F+[[X]-X]-F[-FX]+X',
      'F': 'FF'
    },
    angle: 22.5,
    iterations: 5,
    stepLen: 6,
    scaleFactor: 0.65,
    description: 'Classic Islamic vine pattern'
  },
  'palmette': {
    axiom: 'F',
    rules: { 'F': 'F[+FF][-FF]F[+F][-F]' },
    angle: 30,
    iterations: 4,
    stepLen: 10,
    scaleFactor: 0.6,
    description: 'Palmette / fan leaf motif'
  },
  'rumi-scroll': {
    axiom: 'A',
    rules: {
      'A': 'F[+A][-A]FA',
      'F': 'FF'
    },
    angle: 27,
    iterations: 5,
    stepLen: 7,
    scaleFactor: 0.72,
    description: 'Rumi-style scroll ornament'
  },
  'half-palmette': {
    axiom: 'F',
    rules: { 'F': 'F[+F[+F][-F]][-F[+F][-F]]' },
    angle: 35,
    iterations: 3,
    stepLen: 12,
    scaleFactor: 0.55,
    description: 'Half-palmette (khatai) leaf'
  }
};

// ── Core L-system engine ─────────────────────────────────────

/**
 * Expand an L-system axiom by applying rewriting rules for a
 * given number of iterations.
 *
 * @param {string} axiom       Initial string, e.g. "F"
 * @param {Object} rules       Map of symbol → replacement string
 * @param {number} iterations  Number of expansion steps (1–6)
 * @returns {string}           Expanded L-system string
 */
function expandLSystem(axiom, rules, iterations) {
  let current = axiom;
  for (let i = 0; i < iterations; i++) {
    let next = '';
    for (let j = 0; j < current.length; j++) {
      const ch = current[j];
      next += (rules[ch] !== undefined) ? rules[ch] : ch;
    }
    current = next;
  }
  return current;
}

/**
 * Execute an L-system string and return drawing commands.
 *
 * Symbol meanings:
 *   F  = draw forward (stem segment)
 *   f  = move forward without drawing
 *   +  = turn left by turnAngle
 *   -  = turn right by turnAngle
 *   [  = push state
 *   ]  = pop state
 *   <  = scale stepLen down by scaleFactor
 *   >  = scale stepLen up by 1/scaleFactor
 *   {  = push state + scale down
 *   }  = pop state + scale up (symmetric with {)
 *
 * @param {string} lString       Expanded L-system string
 * @param {number} startX        Starting X position
 * @param {number} startY        Starting Y position
 * @param {number} startAngle    Starting direction in radians
 * @param {number} stepLen       Initial step length in pixels
 * @param {number} turnAngle     Turn angle in radians
 * @param {number} [scaleFactor=0.7]  Scale factor for < > { }
 * @returns {Array<{type:string,x1:number,y1:number,x2:number,y2:number}>}
 */
function lSystemToPoints(lString, startX, startY, startAngle,
                          stepLen, turnAngle, scaleFactor = 0.7) {
  const commands = [];
  const stack = [];

  let x = startX;
  let y = startY;
  let angle = startAngle;
  let step = stepLen;

  for (let i = 0; i < lString.length; i++) {
    const ch = lString[i];

    switch (ch) {
      case 'F': {
        // Draw forward
        const nx = x + step * Math.cos(angle);
        const ny = y + step * Math.sin(angle);
        commands.push({ type: 'line', x1: x, y1: y, x2: nx, y2: ny });
        x = nx;
        y = ny;
        break;
      }
      case 'f': {
        // Move forward without drawing
        x = x + step * Math.cos(angle);
        y = y + step * Math.sin(angle);
        commands.push({ type: 'move', x1: x, y1: y, x2: x, y2: y });
        break;
      }
      case '+':
        angle -= turnAngle;
        break;
      case '-':
        angle += turnAngle;
        break;
      case '[':
      case '{':
        stack.push({ x, y, angle, step });
        if (ch === '{') step *= scaleFactor;
        break;
      case ']':
      case '}': {
        const saved = stack.pop();
        if (saved) {
          x = saved.x;
          y = saved.y;
          angle = saved.angle;
          step = saved.step;
        }
        break;
      }
      case '<':
        step *= scaleFactor;
        break;
      case '>':
        step /= scaleFactor;
        break;
      // Ignore unknown symbols (e.g., 'X', 'A' used as variables)
      default:
        break;
    }
  }

  return commands;
}

// ── Leaf generation ───────────────────────────────────────────

/**
 * Generate a leaf polygon at a given position and orientation.
 *
 * @param {number} cx        Center X of the leaf base
 * @param {number} cy        Center Y of the leaf base
 * @param {number} angle     Direction the leaf points (radians)
 * @param {number} size      Length of the leaf
 * @param {string} [leafType='oval']  'oval'|'pointed'|'lobed'|'trefoil'
 * @returns {Array<{x:number,y:number}>}  Polygon points (closed)
 */
function generateLeaf(cx, cy, angle, size, leafType = 'oval') {
  const points = [];
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);

  /**
   * Rotate and translate a local point to world space.
   */
  function toWorld(lx, ly) {
    return {
      x: cx + lx * cos - ly * sin,
      y: cy + lx * sin + ly * cos
    };
  }

  switch (leafType) {

    case 'oval': {
      // Ellipse approximated with 12 points
      // width = size*0.4, height = size, oriented along angle
      const hw = size * 0.4;
      const hh = size;
      const N = 12;
      for (let i = 0; i < N; i++) {
        const t = (i / N) * 2 * Math.PI;
        // Local space: leaf grows in +X direction
        const lx = hh * Math.cos(t);
        const ly = hw * Math.sin(t);
        points.push(toWorld(lx, ly));
      }
      break;
    }

    case 'pointed': {
      // Pointed almond (vesica piscis style)
      // Tip at front (+X), base at back (-X)
      const N = 16;
      for (let i = 0; i < N; i++) {
        const t = (i / N) * 2 * Math.PI;
        const r = size * 0.4 * Math.abs(Math.sin(t / 2));
        const lx = size * 0.5 * Math.cos(t);
        const ly = r * Math.sin(t);
        points.push(toWorld(lx, ly));
      }
      break;
    }

    case 'lobed': {
      // 3-lobed leaf — three lobes arranged in a fan
      const lobeR = size * 0.3;
      const lobeCount = 3;
      for (let l = 0; l < lobeCount; l++) {
        const lobeAngle = (l - 1) * (Math.PI / 4); // spread over 90°
        const lobeCx = size * 0.5 * Math.cos(lobeAngle);
        const lobeCy = size * 0.35 * Math.sin(lobeAngle);
        const N = 8;
        for (let i = 0; i < N; i++) {
          const t = (i / N) * 2 * Math.PI;
          const lx = lobeCx + lobeR * Math.cos(t);
          const ly = lobeCy + lobeR * Math.sin(t);
          points.push(toWorld(lx, ly));
        }
      }
      break;
    }

    case 'trefoil': {
      // 3 petals arranged 120° apart, each a small circle
      const petalR = size * 0.3;
      const petalDist = size * 0.35;
      for (let l = 0; l < 3; l++) {
        const pa = (l / 3) * 2 * Math.PI;
        const pcx = petalDist * Math.cos(pa);
        const pcy = petalDist * Math.sin(pa);
        const N = 8;
        for (let i = 0; i < N; i++) {
          const t = (i / N) * 2 * Math.PI;
          const lx = pcx + petalR * Math.cos(t);
          const ly = pcy + petalR * Math.sin(t);
          points.push(toWorld(lx, ly));
        }
      }
      break;
    }

    default:
      // Fallback: simple circle
      for (let i = 0; i < 8; i++) {
        const t = (i / 8) * 2 * Math.PI;
        points.push(toWorld(size * 0.3 * Math.cos(t),
                            size * 0.3 * Math.sin(t)));
      }
      break;
  }

  return points;
}

/**
 * Generate an Archimedean spiral stem.
 *
 * @param {number} cx            Center X
 * @param {number} cy            Center Y
 * @param {number} startAngle    Starting angle in radians
 * @param {number} turns         Number of full turns
 * @param {number} radius        Maximum radius
 * @param {number} [pointsPerTurn=16]  Resolution
 * @returns {Array<{x:number,y:number}>}
 */
function spiralStem(cx, cy, startAngle, turns, radius,
                     pointsPerTurn = 16) {
  const points = [];
  const totalSteps = Math.round(turns * pointsPerTurn);
  const tMax = turns * 2 * Math.PI;

  for (let i = 0; i <= totalSteps; i++) {
    const t = (i / totalSteps) * tMax;
    const r = radius * (t / tMax);
    points.push({
      x: cx + r * Math.cos(startAngle + t),
      y: cy + r * Math.sin(startAngle + t)
    });
  }

  return points;
}

// ── Main export function ──────────────────────────────────────

/**
 * Generate a complete arabesque motif at (cx, cy).
 *
 * @param {number} cx       Center X on canvas
 * @param {number} cy       Center Y on canvas
 * @param {string|Object} preset  Key from ARABESQUE_PRESETS or config
 * @param {Object} [options]
 * @param {number}  [options.rotation=0]       Rotation in degrees
 * @param {number}  [options.scale=1]          Scale multiplier
 * @param {boolean} [options.mirrorX=false]    Add horizontal mirror
 * @param {boolean} [options.mirrorY=false]    Add vertical mirror
 * @param {boolean} [options.addLeaves=true]   Add leaf shapes
 * @param {string}  [options.leafType='oval']  Leaf type
 * @param {number}  [options.leafFrequency=1]  Add leaf every N endpoints
 * @returns {{stems:Array, leaves:Array, bounds:Object, preset:string}}
 */
function generateArabesque(cx, cy, preset, options = {}) {
  const {
    rotation = 0,
    scale = 1,
    mirrorX = false,
    mirrorY = false,
    addLeaves = true,
    leafType = 'oval',
    leafFrequency = 1
  } = options;

  // Resolve preset config
  let config;
  let presetName;
  if (typeof preset === 'string' && ARABESQUE_PRESETS[preset]) {
    config = Object.assign({}, ARABESQUE_PRESETS[preset]);
    presetName = preset;
  } else if (typeof preset === 'object' && preset !== null) {
    config = Object.assign({}, preset);
    presetName = preset.name || 'custom';
  } else {
    config = Object.assign({}, ARABESQUE_PRESETS['simple-spiral']);
    presetName = 'simple-spiral';
  }

  // Apply scale
  const effectiveStep = (config.stepLen || 8) * scale;

  // Starting angle: grow upward by default (-π/2), offset by rotation
  const startAngle = (-Math.PI / 2) + (rotation * Math.PI / 180);

  // Expand L-system
  const lStr = expandLSystem(config.axiom, config.rules,
                              config.iterations || 4);

  // Convert L-system to commands (centered at origin first)
  const turnAngleRad = (config.angle || 25) * Math.PI / 180;
  const rawCommands = lSystemToPoints(
    lStr, 0, 0, startAngle,
    effectiveStep, turnAngleRad,
    config.scaleFactor || 0.7
  );

  // Translate to (cx, cy)
  const stems = rawCommands
    .filter(c => c.type === 'line')
    .map(c => ({
      type: 'line',
      x1: cx + c.x1,
      y1: cy + c.y1,
      x2: cx + c.x2,
      y2: cy + c.y2
    }));

  // Mirror copies
  const allStems = [...stems];

  if (mirrorX) {
    stems.forEach(s => {
      allStems.push({
        type: 'line',
        x1: 2 * cx - s.x1, y1: s.y1,
        x2: 2 * cx - s.x2, y2: s.y2
      });
    });
  }

  if (mirrorY) {
    const baseStems = mirrorX ? [...stems] : stems;
    baseStems.forEach(s => {
      allStems.push({
        type: 'line',
        x1: s.x1, y1: 2 * cy - s.y1,
        x2: s.x2, y2: 2 * cy - s.y2
      });
    });
    if (mirrorX) {
      stems.forEach(s => {
        allStems.push({
          type: 'line',
          x1: 2 * cx - s.x1, y1: 2 * cy - s.y1,
          x2: 2 * cx - s.x2, y2: 2 * cy - s.y2
        });
      });
    }
  }

  // Find terminal endpoints (endpoints that are only the END of a segment,
  // not the start of any other segment) for leaf placement
  const leaves = [];
  if (addLeaves) {
    // Build set of all segment starts
    const startSet = new Set(
      allStems.map(s => `${s.x2.toFixed(2)},${s.y2.toFixed(2)}`)
    );
    const endSet = new Set(
      allStems.map(s => `${s.x1.toFixed(2)},${s.y1.toFixed(2)}`)
    );

    let terminalCount = 0;
    allStems.forEach(s => {
      const key = `${s.x2.toFixed(2)},${s.y2.toFixed(2)}`;
      // Terminal = endpoint that is not the start of another segment
      const isTerminal = !endSet.has(key);
      if (isTerminal) {
        terminalCount++;
        if ((terminalCount - 1) % leafFrequency === 0) {
          // Determine leaf angle from segment direction
          const la = Math.atan2(s.y2 - s.y1, s.x2 - s.x1);
          const leafSize = effectiveStep * 1.5;
          const pts = generateLeaf(s.x2, s.y2, la, leafSize, leafType);
          leaves.push({
            points: pts,
            cx: s.x2,
            cy: s.y2
          });
        }
      }
    });
  }

  // Compute bounds
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  allStems.forEach(s => {
    minX = Math.min(minX, s.x1, s.x2);
    minY = Math.min(minY, s.y1, s.y2);
    maxX = Math.max(maxX, s.x1, s.x2);
    maxY = Math.max(maxY, s.y1, s.y2);
  });
  leaves.forEach(leaf => {
    leaf.points.forEach(p => {
      minX = Math.min(minX, p.x);
      minY = Math.min(minY, p.y);
      maxX = Math.max(maxX, p.x);
      maxY = Math.max(maxY, p.y);
    });
  });

  return {
    stems: allStems,
    leaves,
    bounds: { minX, minY, maxX, maxY },
    preset: presetName
  };
}

// ── Exports ───────────────────────────────────────────────────

export {
  generateArabesque,
  expandLSystem,
  lSystemToPoints,
  generateLeaf,
  spiralStem,
  ARABESQUE_PRESETS
};

export default generateArabesque;