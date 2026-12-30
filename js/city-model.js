// SPDX-License-Identifier: MIT
// P15 / P15.1: from compact building data to solids whose footprints do not overlap. Every solid is a
// column under a flat or sloping top (top = c + sx·x + sy·y). Heights come from, in this order of
// preference: a surveyed 3D city model, OpenStreetMap's height, floors × 3 m, or nothing (a flat slab).
// Units: decimetres; heights above the terrain grid's base.
import { union, difference, intersect, area, FillRule } from '../maps/vendor/clipper2.js';
import { HEIGHT_MAPPED, HEIGHT_UNKNOWN, ROOF_SHAPES } from './city-data.js';
import { makeTerrain } from './city-terrain.js';

export const HEIGHT_SURVEYED = 3;
export const FLAT_DM = 6; // a footprint without any height data stands this much above its ground

const toPath = (ring) => { const p = []; for (let i = 0; i < ring.length; i += 2) p.push({ x: ring[i], y: ring[i + 1] }); return p; };
const boundsOf = (paths) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const path of paths) for (const { x, y } of path) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
};
export const sizeOf = (paths) => Math.abs(paths.reduce((n, p) => n + area(p), 0));
const meet = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];
const whole = (path) => path.map((p) => ({ x: Math.round(p.x), y: Math.round(p.y) }));

export function grid(cell = 600) {
  const map = new Map();
  const keys = ([x0, y0, x1, y1]) => {
    const out = [];
    for (let i = Math.floor(x0 / cell); i <= Math.floor(x1 / cell); i++) for (let j = Math.floor(y0 / cell); j <= Math.floor(y1 / cell); j++) out.push(`${i},${j}`);
    return out;
  };
  return {
    add(item) { for (const k of keys(item.box)) { if (!map.has(k)) map.set(k, []); map.get(k).push(item); } },
    near(box) { const out = new Set(); for (const k of keys(box)) for (const item of map.get(k) || []) if (meet(item.box, box)) out.add(item); return [...out]; },
  };
}

export const topAt = (s, x, y) => s.top.c + s.top.sx * x + s.top.sy * y;
/** Highest and lowest top over a footprint (a plane takes its extremes at the corners). */
const range = (paths, top) => {
  let lo = Infinity, hi = -Infinity;
  for (const path of paths) for (const { x, y } of path) { const z = top.c + top.sx * x + top.sy * y; lo = Math.min(lo, z); hi = Math.max(hi, z); }
  return [lo, hi];
};

/* ---------- roofs from OpenStreetMap tags ---------- */

/** The smallest rectangle round the points, found over the directions of their edges. */
function orientedBox(path) {
  let best = null;
  for (let i = 0; i < path.length; i++) {
    const a = path[i], b = path[(i + 1) % path.length], len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 1) continue;
    const ux = (b.x - a.x) / len, uy = (b.y - a.y) / len;
    let p0 = Infinity, p1 = -Infinity, q0 = Infinity, q1 = -Infinity;
    for (const { x, y } of path) {
      const p = x * ux + y * uy, q = -x * uy + y * ux;
      p0 = Math.min(p0, p); p1 = Math.max(p1, p); q0 = Math.min(q0, q); q1 = Math.max(q1, q);
    }
    const size = (p1 - p0) * (q1 - q0);
    if (!best || size < best.size) best = { size, ux, uy, p0, p1, q0, q1 };
  }
  if (!best) return null;
  const { ux, uy, p0, p1, q0, q1 } = best, long = p1 - p0 >= q1 - q0;
  const cp = (p0 + p1) / 2, cq = (q0 + q1) / 2;
  return {
    size: best.size,
    cx: cp * ux - cq * uy, cy: cp * uy + cq * ux,
    ax: long ? [ux, uy] : [-uy, ux], // along the longer side
    half: long ? [(p1 - p0) / 2, (q1 - q0) / 2] : [(q1 - q0) / 2, (p1 - p0) / 2],
  };
}

/** top = base + slope · (distance along (dx, dy) from (cx, cy)) */
const slopePlane = (base, dx, dy, slope, cx, cy) => ({ c: base - slope * (dx * cx + dy * cy), sx: slope * dx, sy: slope * dy });

/**
 * Cut a footprint into roof faces under total height `top` (dm above the same base as `ground`), so that
 * the roof is inside the mapped height, never added to it. Returns [{ paths, top }] or null when the shape
 * cannot be made for this footprint.
 */
export function roofFaces(paths, roof, ground, height) {
  const [shapeIndex, mapped, direction, across] = roof, shape = ROOF_SHAPES[shapeIndex];
  const outer = paths.reduce((a, b) => (Math.abs(area(b)) > Math.abs(area(a)) ? b : a), paths[0]);
  const box = orientedBox(outer);
  if (!box) return null;
  let [ax, ay] = box.ax, [L, W] = box.half;
  if (across) { [ax, ay] = [-ay, ax]; [L, W] = [W, L]; }
  if (W < 10) return null;
  // Without a mapped roof height: a moderate one, a third of the half width and at most 3 m.
  const rise = Math.min(mapped || Math.min(30, 0.5 * W), height - 10);
  if (rise < 3) return null;
  const top = ground + height, eaves = top - rise, nx = -ay, ny = ax, { cx, cy } = box, far = (L + W) * 4;
  const at = (p, q) => ({ x: Math.round(cx + p * ax + q * nx), y: Math.round(cy + p * ay + q * ny) });
  const cut = (region, plane) => {
    const part = intersect(paths, [region], FillRule.NonZero);
    return sizeOf(part) > 50 ? { paths: part, top: plane } : null;
  };
  const ccw = (pts) => (area(pts) > 0 ? pts : [...pts].reverse());
  const k = rise / W; // height gained per unit towards the ridge
  if (shape === 'skillion') {
    const a = direction >= 0 ? (direction * Math.PI) / 180 : null;
    const [dx, dy] = a === null ? [nx, ny] : [Math.sin(a), Math.cos(a)]; // the way the roof falls
    let lo = Infinity, hi = -Infinity;
    for (const { x, y } of outer) { const v = x * dx + y * dy; lo = Math.min(lo, v); hi = Math.max(hi, v); }
    if (hi - lo < 10) return null;
    const s = rise / (hi - lo);
    return [{ paths, top: { c: eaves + s * hi, sx: -s * dx, sy: -s * dy } }];
  }
  if (shape === 'pyramidal' || shape === 'dome' || shape === 'onion' || shape === 'cone') {
    if (outer.length > 48 || Math.abs(area(outer)) < 0.6 * box.size) return null;
    const apex = { x: Math.round(cx), y: Math.round(cy) }, out = [];
    // A dome is two tiers, steep then flatter; a pyramid or cone is one.
    const tiers = shape === 'dome' || shape === 'onion' ? [[1, 0], [0.7, 0.7], [0, 1]] : [[1, 0], [0, 1]];
    const toward = (p, f) => ({ x: Math.round(cx + (p.x - cx) * f), y: Math.round(cy + (p.y - cy) * f) });
    for (let t = 0; t + 1 < tiers.length; t++) {
      const [[f0, h0], [f1, h1]] = [tiers[t], tiers[t + 1]];
      for (let i = 0; i < outer.length; i++) {
        const a = toward(outer[i], f0), b = toward(outer[(i + 1) % outer.length], f0);
        const c = f1 ? toward(outer[(i + 1) % outer.length], f1) : apex, d = (b.x - a.x) * (c.y - a.y) - (c.x - a.x) * (b.y - a.y);
        if (Math.abs(d) < 100) continue;
        // the plane through the lower edge and one point of the upper one
        const z0 = eaves + rise * h0, up = rise * (h1 - h0);
        const sx = (-up * (b.y - a.y)) / d, sy = (up * (b.x - a.x)) / d, plane = { sx, sy, c: z0 - sx * a.x - sy * a.y };
        const face = cut(ccw(f1 ? [a, b, c, toward(outer[i], f1)] : [a, b, apex]), plane);
        if (face) out.push(face);
      }
    }
    return out.length > 2 ? out : null;
  }
  const hipped = (shape === 'hipped' || shape === 'mansard') && sizeOf(paths) > 0.75 * box.size && L > W * 1.02;
  if (hipped) {
    const ridge = L - W, out = far - ridge; // the hips leave the ridge ends at 45°
    return [
      cut(ccw([at(-ridge, 0), at(ridge, 0), at(far, out), at(-far, out)]), slopePlane(eaves + k * W, nx, ny, -k, cx, cy)),
      cut(ccw([at(-far, -out), at(far, -out), at(ridge, 0), at(-ridge, 0)]), slopePlane(eaves + k * W, nx, ny, k, cx, cy)),
      cut(ccw([at(ridge, 0), at(far, -out), at(far, out)]), slopePlane(eaves + k * L, ax, ay, -k, cx, cy)),
      cut(ccw([at(-ridge, 0), at(-far, out), at(-far, -out)]), slopePlane(eaves + k * L, ax, ay, k, cx, cy)),
    ].filter(Boolean);
  }
  // gabled, and the approximation used for half-hipped, gambrel, round (and hipped on irregular footprints)
  return [
    cut(ccw([at(-far, 0), at(far, 0), at(far, far), at(-far, far)]), slopePlane(eaves + k * W, nx, ny, -k, cx, cy)),
    cut(ccw([at(-far, -far), at(far, -far), at(far, 0), at(-far, 0)]), slopePlane(eaves + k * W, nx, ny, k, cx, cy)),
  ].filter(Boolean);
}

/* ---------- solids ---------- */

const prepared = new WeakMap();

/**
 * { terrain, solids, groups }. A solid: { g, paths, box, top: {c, sx, sy}, base (null: stands on the ground),
 * src, lo, hi }. A group is one building: { id, name, h (m above the ground at its foot), roofZ (m in
 * the terrain's height system), src, parts, cx, cy, box, rest, roof (how it was made), ground }.
 */
export function prepare(data) {
  if (prepared.has(data)) return prepared.get(data);
  const terrain = makeTerrain(data.terrain);
  const items = data.b.map(([id, part, h, src, min, name, rings, roof]) => {
    const paths = union(rings.map(toPath), FillRule.EvenOdd);
    return { id, part, h, src, min, name, roof, paths, box: boundsOf(paths), size: sizeOf(paths) };
  }).filter((it) => it.size > 0);

  const outlines = grid(), groups = new Map(), partsOf = new Map();
  for (const it of items) if (!it.part) outlines.add(it);
  for (const part of items.filter((it) => it.part)) {
    let home = null, most = 0.5 * part.size;
    for (const b of outlines.near(part.box)) {
      const inside = sizeOf(intersect(part.paths, b.paths, FillRule.NonZero));
      if (inside > most) { home = b; most = inside; }
    }
    part.owner = home;
    if (home) { if (!partsOf.has(home)) partsOf.set(home, []); partsOf.get(home).push(part); }
  }
  const group = (it) => {
    const owner = it.owner || it;
    if (!groups.has(owner.id)) {
      const [x0, y0, x1, y1] = owner.box;
      // The ground a height is measured from: the mean under the outline, for all parts of one building.
      const points = owner.paths.flatMap((p) => p.flatMap((a, i) => {
        const b = p[(i + 1) % p.length];
        return [a, { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 }];
      }));
      const under = points.map((p) => terrain.z(p.x, p.y));
      groups.set(owner.id, {
        id: owner.id, name: owner.name, h: null, roofZ: null, src: HEIGHT_UNKNOWN, parts: 0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, box: owner.box, rest: false, roof: 'flat', covers: new Set(),
        ground: { mean: under.reduce((a, b) => a + b, 0) / under.length, low: Math.min(...under), high: Math.max(...under) },
      });
    }
    return groups.get(owner.id);
  };

  // Surveyed roofs replace everything OpenStreetMap says about a building's shape.
  const surveyed = new Map((data.model || []).filter(([id, faces]) => faces.length).map((e) => [e[0], e[1]]));
  const candidates = [];
  const flat = (z) => ({ c: z, sx: 0, sy: 0 });
  const add = (it, paths, extra = {}) => {
    const g = group(it);
    if (surveyed.has(g.id)) return;
    const slab = it.h === null;
    // A slab follows the lie of the land; other heights stand on the group's ground, at least a storey
    // above the highest ground at its foot.
    let top;
    if (slab) {
      const p = terrain.planeAt((it.box[0] + it.box[2]) / 2, (it.box[1] + it.box[3]) / 2);
      top = { c: p.c + FLAT_DM, sx: p.sx, sy: p.sy };
    } else top = flat(Math.max(g.ground.mean + it.h, g.ground.high + Math.min(it.h, 25)));
    const base = it.min ? g.ground.mean + it.min : null;
    if (!slab && it.roof && !extra.rest) {
      const faces = roofFaces(paths, it.roof, top.c - it.h, it.h);
      if (faces) {
        g.roof = it.roof[1] ? 'mapped' : 'assumed';
        for (const f of faces) candidates.push({ g, paths: f.paths, top: f.top, base, src: it.src });
        return;
      }
      g.roof = 'simplified';
    }
    candidates.push({ g, paths, top, base, src: slab ? HEIGHT_UNKNOWN : it.src, ...extra });
  };
  for (const it of items) {
    if (it.part) {
      if (it.h === null && it.owner && it.owner.h !== null) continue;
      add(it, it.paths);
      group(it).parts++;
      continue;
    }
    const parts = (partsOf.get(it) || []).filter((p) => p.h !== null || it.h === null);
    if (!parts.length) { add(it, it.paths); continue; }
    const rest = difference(it.paths, union(parts.flatMap((p) => p.paths), FillRule.NonZero), FillRule.NonZero);
    const g = group(it);
    if (sizeOf(rest) > 0.08 * it.size) { add(it, rest, { rest: true }); g.rest = true; }
    g.name ||= parts.find((p) => p.name)?.name || '';
  }
  for (const [id, faces] of surveyed) {
    const g = groups.get(id);
    if (!g) continue;
    g.roof = 'surveyed';
    for (const [c, sx, sy, rings] of faces) {
      // One ring needs no tidying; it was made by the same clipping library.
      const paths = rings.length === 1 ? [toPath(rings[0])] : union(rings.map(toPath), FillRule.EvenOdd);
      if (paths.length === 1 && area(paths[0]) < 0) paths[0].reverse();
      candidates.push({ g, paths, top: { c, sx: sx / 10000, sy: sy / 10000 }, base: null, src: HEIGHT_SURVEYED, surveyed: true });
    }
  }

  // Cut lower volumes where higher ones stand in them, so that footprints no longer overlap.
  for (const s of candidates) { s.box = boundsOf(s.paths); [s.lo, s.hi] = range(s.paths, s.top); }
  const order = candidates.map((s, i) => ({ s, i })).sort((a, b) => Number(Boolean(b.s.surveyed)) - Number(Boolean(a.s.surveyed)) || b.s.hi - a.s.hi || b.s.lo - a.s.lo || a.i - b.i);
  const placed = grid(), solids = [];
  for (const { s } of order) {
    // The surveyed faces of one building were cut apart when the data was made.
    const taller = placed.near(s.box).filter((q) => (q.base === null || q.base <= (s.base ?? -Infinity)) && !(q.surveyed && s.surveyed && q.g === s.g));
    if (taller.length) {
      const before = sizeOf(s.paths);
      s.paths = difference(s.paths, taller.flatMap((q) => q.paths), FillRule.NonZero);
      // Mapped twice over: whoever takes most of a building's footprint must be drawn wherever that building is.
      if (sizeOf(s.paths) < 0.5 * before) for (const q of taller) if (q.g !== s.g) q.g.covers.add(s.g);
      if (sizeOf(s.paths) < 100) continue; // under 1 m²
      s.box = boundsOf(s.paths);
      [s.lo, s.hi] = range(s.paths, s.top);
    }
    placed.add(s);
    solids.push(s);
  }
  // A building's height is that of its highest solid above the ground at its foot.
  for (const s of solids) {
    if (s.src === HEIGHT_UNKNOWN) continue;
    // A surveyed height is read from the lowest ground at the building (as the city's register does); a mapped
    // one from the middle of its ground, which is where it was stood.
    const h = (s.hi - (s.src === HEIGHT_SURVEYED ? s.g.ground.low : s.g.ground.mean)) / 10;
    if (s.g.h === null || h > s.g.h) { s.g.h = h; s.g.src = s.src; s.g.roofZ = (data.terrain?.base ?? 0) + s.hi / 10; }
  }
  // A plain mapped building reports the figure that was mapped, not the slope under it.
  for (const it of items) {
    const g = !it.part && groups.get(it.id);
    if (g && g.src !== HEIGHT_SURVEYED && !g.parts && it.h !== null) { g.h = it.h / 10; g.src = it.src === HEIGHT_MAPPED ? HEIGHT_MAPPED : it.src; }
  }
  const out = { terrain, solids, groups };
  prepared.set(data, out);
  return out;
}
export const roundPath = whole;
