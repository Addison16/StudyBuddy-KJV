// The growth tree: a port of the drawing routine written and tested for the levels design
// (studybuddy/levels/tree-reference.js in the project files). Pure functions, no dependencies.
// The same person always gets the same tree, because every random choice comes from a seed (their user id).
// The tree only ever gains: more level, more tree. Space colonization after Runions, Lane and Prusinkiewicz (2007).
//
//   const skel = buildSkeleton(userId)                              // once per person, cached
//   const svg  = renderTree(skel, { level, progress, fruit, colors })  // any size, any theme
/* eslint-disable */

export interface TreeNode { x: number; y: number; parent: number; birth: number; kids: number[]; reach: number; r1: number; r2: number; r3: number }
export interface Skeleton { seed: number; nodes: TreeNode[]; bx: number; maxReach: number; lean: number }
export interface TreeColors { ink: string; leaf: [string, string, string]; fruit: string; water: string; soil: string; seed: string }
export interface TreeOptions { level: number; progress?: number; fruit?: number; colors?: TreeColors; title?: string; river?: boolean; fit?: boolean }

function mulberry32(a: number) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 16777619); }
  return h >>> 0;
}

const VIEW = 240;          // the drawing is a 240 by 240 square
const GROUND = 198;        // y of the soil line
const STEP = 4;            // length of one branch segment in the full-grown tree
const INFLUENCE = 34;      // how far a branch tip can sense open space
const KILL = 4.6;            // open space counts as reached inside this distance
const POINTS = 760;        // how much open space the crown is seeded with

/** Grow the full tree once with the space colonization method (Runions, Lane and Prusinkiewicz 2007). */
export function buildSkeleton(seedInput: string | number): Skeleton {
  const seed = typeof seedInput === 'number' ? seedInput >>> 0 : hashSeed(String(seedInput));
  const rnd = mulberry32(seed);
  const lean = (rnd() - 0.5) * 16;                 // each tree leans a little, one way or the other
  const bx = 112 + (rnd() - 0.5) * 8;              // foot of the trunk
  const cx = bx + lean, cy = 88 + (rnd() - 0.5) * 6;
  const rx = 86 + (rnd() - 0.5) * 8, ry = 62 + (rnd() - 0.5) * 6;
  const p1 = rnd() * 6.283, p2 = rnd() * 6.283, p3 = rnd() * 6.283;
  const edge = (th: number) => 1 + 0.12 * Math.sin(2 * th + p1) + 0.08 * Math.sin(3 * th + p2) + 0.05 * Math.sin(5 * th + p3);

  // Open space to grow into: points inside an uneven crown shape with a flattened underside.
  const pts: { x: number; y: number; live: boolean }[] = [];
  let guard = 0;
  while (pts.length < POINTS && guard++ < 40000) {
    const x = cx + (rnd() * 2 - 1) * rx * 1.25, y = cy + (rnd() * 2 - 1) * ry * 1.25;
    const dx = (x - cx) / rx, dy = (y - cy) / ry;
    const r = Math.hypot(dx, dy), th = Math.atan2(dy, dx);
    if (r > edge(th)) continue;
    if (y > cy + ry * 0.62) continue;
    if (x < 6 || x > VIEW - 6 || y < 6) continue;
    pts.push({ x, y, live: true });
  }

  const nodes: TreeNode[] = [];
  const add = (x: number, y: number, parent: number, birth: number) => { nodes.push({ x, y, parent, birth, kids: [], reach: 0, r1: 0, r2: 0, r3: 0 }); const i = nodes.length - 1; if (parent >= 0) nodes[parent].kids.push(i); return i; };

  // The trunk: straight up with a slow sway, until it is close to the crown.
  let cur = add(bx, GROUND, -1, 0);
  const sway = rnd() * 6.283;
  const top = cy + ry * 0.50;
  let ty = GROUND, i = 0;
  while (ty - STEP > top) {
    ty -= STEP; i++;
    const f = (GROUND - ty) / (GROUND - top);
    const tx = bx + lean * 0.55 * f * f + Math.sin(i * 0.45 + sway) * 0.9;
    cur = add(tx, ty, cur, 0);
  }

  // Colonize: every bit of open space pulls on its nearest branch tip, tips step toward the pull.
  let iter = 0;
  while (iter++ < 260) {
    const pull = new Map<number, { x: number; y: number }>();
    let any = false;
    for (const p of pts) {
      if (!p.live) continue;
      let best = -1, bd = INFLUENCE * INFLUENCE;
      for (let n = 0; n < nodes.length; n++) {
        const dx = p.x - nodes[n].x, dy = p.y - nodes[n].y, d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = n; }
      }
      if (best < 0) continue;
      any = true;
      const d = Math.sqrt(bd) || 1;
      const a = pull.get(best) || { x: 0, y: 0 };
      a.x += (p.x - nodes[best].x) / d; a.y += (p.y - nodes[best].y) / d;
      pull.set(best, a);
    }
    if (!any) break;
    let grew = 0;
    for (const [n, a] of pull) {
      let dx = a.x, dy = a.y - 0.06;                  // a slight wish to climb
      const l = Math.hypot(dx, dy) || 1; dx /= l; dy /= l;
      const nx = nodes[n].x + dx * STEP, ny = nodes[n].y + dy * STEP;
      if (ny > GROUND - 14) continue;
      let dup = false;
      for (const k of nodes[n].kids) if (Math.hypot(nodes[k].x - nx, nodes[k].y - ny) < STEP * 0.6) { dup = true; break; }
      if (dup) continue;
      add(nx, ny, n, iter); grew++;
    }
    for (const p of pts) {
      if (!p.live) continue;
      for (let n = nodes.length - 1; n >= 0 && nodes[n].birth === iter; n--) {
        const dx = p.x - nodes[n].x, dy = p.y - nodes[n].y;
        if (dx * dx + dy * dy < KILL * KILL) { p.live = false; break; }
      }
    }
    if (!grew) break;
  }

  // For every node: how many steps of branch lie beyond it (0 at a tip). Young trees hide the far steps.
  for (let n = nodes.length - 1; n >= 0; n--) {
    let h = 0;
    for (const k of nodes[n].kids) h = Math.max(h, nodes[k].reach + 1);
    nodes[n].reach = h;
  }
  const maxReach = nodes[0].reach;
  // Fixed random numbers per node, so leaves and fruit never jump about between drawings.
  for (const n of nodes) { n.r1 = rnd(); n.r2 = rnd(); n.r3 = rnd(); }
  return { seed, nodes, bx, maxReach, lean };
}

const clamp = (v: number, a: number, b: number) => Math.max(a, Math.min(b, v));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const LIGHT: TreeColors = { ink: '#2a2320', leaf: ['#2f6b3a', '#44804a', '#5f9960'], fruit: '#7b2d26', water: '#7fa5c2', soil: '#6a5f57', seed: '#8a6a3c' };
export const NIGHT: TreeColors = { ink: '#ede6da', leaf: ['#8fd19e', '#74b885', '#5e9f70'], fruit: '#e0b866', water: '#6f9cc0', soil: '#a69f94', seed: '#c9a568' };

const f1 = (n: number) => (Math.round(n * 10) / 10).toString();
let clipCount = 0;
/** The drawing is a square this many units on a side, with the soil line at GROUND. */
export { VIEW, GROUND };

function leafPath(x: number, y: number, ang: number, len: number, wid: number) {
  // An almond: base at (x, y), tip len away along ang.
  const c = Math.cos(ang), s = Math.sin(ang);
  const tx = x + c * len, ty = y + s * len;
  const mx = x + c * len * 0.5, my = y + s * len * 0.5;
  const ax = mx - s * wid, ay = my + c * wid, bx = mx + s * wid, by = my - c * wid;
  return `M${f1(x)} ${f1(y)}Q${f1(ax)} ${f1(ay)} ${f1(tx)} ${f1(ty)}Q${f1(bx)} ${f1(by)} ${f1(x)} ${f1(y)}Z`;
}

function ground(colors: TreeColors, withRiver: boolean) {
  let s = `<path d="M22 ${GROUND + 1}C60 ${GROUND - 3} 96 ${GROUND - 2} 124 ${GROUND}S190 ${GROUND + 2} 220 ${GROUND - 1}" fill="none" stroke="${colors.soil}" stroke-width="1.4" stroke-linecap="round"/>`;
  for (const [gx, gh] of [[40, 5], [46, 3.5], [171, 4.5], [177, 3], [203, 4]]) s += `<path d="M${gx} ${GROUND}q1 -${gh} -1.5 -${gh + 2}" fill="none" stroke="${colors.soil}" stroke-width="1" stroke-linecap="round"/>`;
  if (withRiver) {
    const wave = (y: number, x0: number, x1: number, ph: number) => { let d = `M${x0} ${y}`; for (let x = x0, k = 0; x < x1; x += 14, k++) d += `q3.5 ${(k + ph) % 2 ? -3 : 3} 7 0t7 0`; return d; };
    s += `<g fill="none" stroke="${colors.water}" stroke-width="1.5" stroke-linecap="round">`;
    s += `<path d="${wave(GROUND + 12, 142, 226, 0)}" opacity=".95"/><path d="${wave(GROUND + 21, 128, 232, 1)}" opacity=".75"/><path d="${wave(GROUND + 30, 150, 220, 0)}" opacity=".55"/></g>`;
  }
  return s;
}

/** Levels 1 to 9: a seed, then a sprout. Drawn by rule, not from the skeleton. */
function renderSeedling(skel: Skeleton, level: number, progress: number, colors: TreeColors) {
  const bx = skel.bx, lean = skel.lean >= 0 ? 1 : -1;
  let s = '';
  const g = level + progress;                         // 1.0 up to 9.99
  // The seed sits under the soil until level 5.
  if (level < 5) {
    const sy = GROUND + 9;
    s += `<path d="M${f1(bx - 5)} ${sy}q5 -6 10 0q-5 6 -10 0Z" fill="${colors.seed}"/>`;
    if (g >= 1.5) s += `<path d="M${f1(bx)} ${sy + 3}q${-2 * lean} 5 ${1 * lean} 9" fill="none" stroke="${colors.soil}" stroke-width="1.1" stroke-linecap="round" opacity=".8"/>`;
    if (g >= 2.5) s += `<path d="M${f1(bx - 2 * lean)} ${sy + 6}q${-4 * lean} 2 ${-6 * lean} 6" fill="none" stroke="${colors.soil}" stroke-width=".9" stroke-linecap="round" opacity=".7"/>`;
  }
  if (g < 2) return s;
  const h = g < 5 ? lerp(4, 20, (g - 2) / 3) : lerp(22, 52, (g - 5) / 5);
  const bend = lean * h * 0.16;
  const topx = bx + bend, topy = GROUND - h;
  const from = level < 5 ? GROUND + 6 : GROUND;
  s += `<path d="M${f1(bx)} ${from}Q${f1(bx - bend * 0.6)} ${f1(GROUND - h * 0.5)} ${f1(topx)} ${f1(topy)}" fill="none" stroke="${level < 5 ? colors.leaf[1] : colors.ink}" stroke-width="${f1(level < 5 ? 1.6 : lerp(1.6, 2.6, (g - 5) / 5))}" stroke-linecap="round"/>`;
  const pointOn = (t: number): [number, number] => {                              // a point on the stem curve, t from 0 (soil) to 1 (top)
    const x0 = bx, y0 = GROUND, x1 = bx - bend * 0.6, y1 = GROUND - h * 0.5, x2 = topx, y2 = topy;
    const u = 1 - t;
    return [u * u * x0 + 2 * u * t * x1 + t * t * x2, u * u * y0 + 2 * u * t * y1 + t * t * y2];
  };
  const leaves: [number, number, number][] = [];
  if (level < 5) {
    if (g >= 3) { leaves.push([1, -1, 0.35 + 0.65 * clamp(g - 3, 0, 1)]); leaves.push([1, 1, 0.35 + 0.65 * clamp(g - 3, 0, 1)]); }
  } else {
    const count = 2 + Math.floor((g - 5) * 1.4 + 0.001);  // 2 at level 5, up to 8 by level 9
    for (let k = 0; k < count; k++) leaves.push([1 - k * (0.72 / Math.max(count - 1, 1)), k % 2 ? 1 : -1, k === count - 1 && count > 2 ? 0.5 + 0.5 * progress : 1]);
  }
  for (const [t, side, grow] of leaves) {
    const [x, y] = pointOn(t);
    const ang = -Math.PI / 2 + side * (level < 5 ? 0.95 : 1.05) + lean * 0.1;
    const len = (level < 5 ? 6.5 : 8.5) * grow;
    s += `<path d="${leafPath(x, y, ang, len, len * 0.34)}" fill="${colors.leaf[side > 0 ? 0 : 1]}"/>`;
  }
  if (level >= 5) s += `<path d="${leafPath(topx, topy, -Math.PI / 2 + lean * 0.25, 6, 2)}" fill="${colors.leaf[2]}"/>`;
  return s;
}

/**
 * Draw the tree.
 *   level     1 and up
 *   progress  0 to 1, how far through the current level
 *   fruit     how many books are finished (0 to 66)
 *   colors    LIGHT, NIGHT, or the app's own tokens
 *   river     draw the water (off for very small sizes)
 */
export function renderTree(skel: Skeleton, opts: TreeOptions): string {
  const level = Math.max(1, Math.floor(opts.level || 1));
  const progress = clamp(opts.progress || 0, 0, 1);
  const fruit = clamp(opts.fruit || 0, 0, 66);
  const colors = opts.colors || LIGHT;
  const title = opts.title || '';
  let body = ground(colors, opts.river !== false);

  if (level < 10) {
    body += renderSeedling(skel, level, progress, colors);
  } else {
    const t = clamp((level - 10) / 40, 0, 1);
    const scale = lerp(0.40, 1, Math.pow(t, 0.85));
    const hide = Math.round(lerp(Math.min(9, skel.maxReach * 0.22), 0, Math.pow(t, 0.8)));   // far steps a young tree has not grown yet
    const nodes = skel.nodes;
    const show = nodes.map((n) => n.reach >= hide);
    // Thickness by the pipe rule: a branch carries the sum of what grows beyond it.
    const rad: number[] = new Array(nodes.length).fill(0);
    for (let n = nodes.length - 1; n >= 0; n--) {
      if (!show[n]) continue;
      let sum = 0;
      for (const k of nodes[n].kids) if (show[k]) sum += Math.pow(rad[k], 2.6);
      rad[n] = sum > 0 ? Math.pow(sum, 1 / 2.6) * 1.012 : 0.34;
    }
    const maxR = rad[0] || 1;
    const trunk = lerp(1.6, 7.4, Math.pow(t, 0.9));       // half-width of the trunk at the soil, in drawing units
    const wOf = (n: number) => Math.max(0.3, (rad[n] / maxR) * trunk);
    const X = (n: number) => skel.bx + (nodes[n].x - skel.bx) * scale;
    const Y = (n: number) => GROUND + (nodes[n].y - GROUND) * scale;

    let wood = '';
    for (let n = 1; n < nodes.length; n++) {
      if (!show[n]) continue;
      const p = nodes[n].parent;
      wood += `<path d="M${f1(X(p))} ${f1(Y(p))}L${f1(X(n))} ${f1(Y(n))}" stroke-width="${f1(wOf(n) * 2)}"/>`;
    }
    // A flare where the trunk meets the soil.
    const fl = trunk * 1.75, fh = trunk * 3.2;
    wood += `<path d="M${f1(skel.bx - fl)} ${GROUND + 0.8}C${f1(skel.bx - trunk * 1.05)} ${f1(GROUND - 0.5)} ${f1(skel.bx - trunk * 0.98)} ${f1(GROUND - fh * 0.5)} ${f1(skel.bx - trunk * 0.9)} ${f1(GROUND - fh)}L${f1(skel.bx + trunk * 0.9)} ${f1(GROUND - fh)}C${f1(skel.bx + trunk * 0.98)} ${f1(GROUND - fh * 0.5)} ${f1(skel.bx + trunk * 1.05)} ${f1(GROUND - 0.5)} ${f1(skel.bx + fl)} ${GROUND + 0.8}Z" fill="${colors.ink}" stroke="none"/>`;
    const clip = `sbt${skel.seed.toString(36)}${level}${(clipCount++).toString(36)}`;
    body += `<clipPath id="${clip}"><rect x="0" y="0" width="${VIEW}" height="${GROUND + 0.9}"/></clipPath><g fill="none" stroke="${colors.ink}" stroke-linecap="round" clip-path="url(#${clip})">${wood}</g>`;

    // Leaves sit on the outer few steps of what is showing. The last quarter fill in as the level goes on.
    const slots: number[] = [];
    for (let n = 1; n < nodes.length; n++) {
      if (!show[n]) continue;
      const out = nodes[n].reach - hide;                 // 0 at the showing tip
      if (out > 6) continue;
      if (out > 1 && out <= 4 && nodes[n].r1 > 0.72) continue;
      if (out > 4 && nodes[n].r1 > 0.4) continue;
      slots.push(n);
    }
    slots.sort((a, b) => nodes[a].r2 - nodes[b].r2);
    const full = slots.length;
    const shown = Math.round(full * (0.74 + 0.26 * progress));
    const leafLen = lerp(7.2, 8.6, t);
    const layers: string[] = ['', '', ''];
    for (let k = 0; k < shown; k++) {
      const n = slots[k], nd = nodes[n], p = nodes[nd.parent];
      const dir = Math.atan2(nd.y - p.y, nd.x - p.x);
      const ang = dir + (nd.r1 - 0.5) * 2.2;
      const len = leafLen * (0.78 + nd.r3 * 0.44);
      const tint = Math.floor(nd.r2 * 2.999);
      layers[tint] += leafPath(X(n), Y(n), ang, len, len * 0.33);
      if (nd.r3 > 0.3) layers[(tint + 1) % 3] += leafPath(X(n), Y(n), ang + (nd.r1 > 0.5 ? 1.25 : -1.25), len * 0.86, len * 0.3);
    }
    body += `<path d="${layers[2]}" fill="${colors.leaf[2]}"/><path d="${layers[1]}" fill="${colors.leaf[1]}"/><path d="${layers[0]}" fill="${colors.leaf[0]}"/>`;

    // Fruit: one for each finished book, hung where there is room.
    if (fruit > 0) {
      const cand = slots.slice(0, shown).filter((n) => nodes[n].reach - hide <= 2).sort((a, b) => nodes[a].r3 - nodes[b].r3);
      const placed: { n: number; x: number; y: number }[] = [];
      for (const gap of [15, 11, 8, 5, 0]) {
        for (const n of cand) {
          if (placed.length >= fruit) break;
          const x = X(n), y = Y(n) + 3.4;
          if (placed.some((q) => q.n === n)) continue;
          if (placed.some((q) => Math.hypot(q.x - x, q.y - y) < gap)) continue;
          placed.push({ n, x, y });
        }
        if (placed.length >= fruit) break;
      }
      let fr = '';
      for (const q of placed) fr += `<circle cx="${f1(q.x)}" cy="${f1(q.y)}" r="2.7"/>`;
      body += `<g fill="${colors.fruit}">${fr}</g>`;
    }
  }
  const label = title ? `<title>${title}</title>` : '';
  // The camera sits close to a seed and pulls back as the plant grows.
  const side = opts.fit === false ? VIEW : level < 5 ? 92 : level < 10 ? 132 : level < 20 ? lerp(168, 204, (level - 10) / 10) : level < 30 ? lerp(204, VIEW, (level - 20) / 10) : VIEW;
  const vx = clamp(skel.bx - side / 2 + (VIEW - side) * 0.06, 0, VIEW - side), vy = Math.min(VIEW - side, GROUND + 36 - side);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="${f1(vx)} ${f1(Math.max(0, vy))} ${f1(side)} ${f1(side)}" role="img"${title ? '' : ' aria-hidden="true"'}>${label}${body}</svg>`;
}

