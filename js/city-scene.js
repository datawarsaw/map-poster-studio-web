// SPDX-License-Identifier: MIT
// P15 City Art, P15.1: buildings and ground drawn as an axonometric model. Pure geometry, shared by the
// preview, PNG, SVG, PDF, Print PDF, UHD and by picking a building with the pointer.
//
// Hidden surfaces: buildings and pieces of ground are columns whose footprints do not overlap. Each is
// split, as seen from the current angle, into slices that are trapezoids on the plan. Such convex pieces
// have a clear front-to-back order, and since the eye looks from above, that order is also the order to
// paint them in, whatever the heights and roof slopes.
import { union, difference, intersect, area, inflatePaths, JoinType, EndType, FillRule, simplifyPaths } from '../maps/vendor/clipper2.js';
import { HEIGHT_MAPPED, HEIGHT_FROM_LEVELS, HEIGHT_UNKNOWN, LEVEL_M, MIN_RADIUS, MAX_RADIUS, packagedData, validateData, CITY_FRAMES } from './city-data.js';
import { prepare, grid, sizeOf, topAt, roundPath, HEIGHT_SURVEYED } from './city-model.js';

export { prepare };

export const CITY_STYLES = {
  mono: {
    name: 'Monochrome', bg: '#F4F1EA', text: '#1F1E1B', ground: '#E3DFD5', green: '#D2D6C8', water: '#BCC7CF', road: '#F8F6F1',
    roof: '#FBFAF7', light: '#D6D2C9', dark: '#77736C', line: '#3F3C37', lineMm: 0.05, shadow: '#C2BDB1', side: '#B3ADA1', flat: '#D3CEC2',
  },
  blueprint: {
    name: 'Blueprint', bg: '#0F2F57', text: '#E8F1FF', ground: '#123963', green: '#154270', water: '#0B2749', road: '#1D4C80',
    roof: '#2B649F', light: '#24588F', dark: '#143C69', line: '#CFE4FF', lineMm: 0.07, shadow: '#0C2A4F', side: '#0B2749', flat: '#17426F',
  },
  model: {
    name: 'Architectural model', bg: '#EFEAE0', text: '#2B2620', ground: '#E8E0CE', green: '#C7CEAF', water: '#AFC6CF', road: '#F6F1E6',
    roof: '#FFFDF7', light: '#F1E9D8', dark: '#B2A489', line: '#9B8E74', lineMm: 0.035, shadow: '#C4B89F', side: '#A9835A', flat: '#DCD3BF',
  },
};
export const HIGHLIGHTS = { red: '#D9482B', amber: '#E2A016', blue: '#2F7FD1', green: '#3C9A5F' };

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const num = (v, lo, hi, or) => (Number.isFinite(v) ? clamp(v, lo, hi) : or);

export const DEFAULT_CITY = { style: 'mono', yaw: 30, pitch: 40, sunAz: 225, sunAlt: 38, shadows: true, marks: true, legend: true, shape: 'circle', highlight: 'red', selected: '' };

/** A clean copy of the city settings, or null. data: { ref: a packaged frame } or { own: compact data }. */
export function validateCity(raw, { strict = false } = {}) {
  const no = (why) => { if (strict) throw new Error(why); return null; };
  if (raw === undefined || raw === null) return null;
  if (typeof raw !== 'object' || !raw.data || ![raw.lat, raw.lon].every(Number.isFinite) || Math.abs(raw.lat) > 85 || Math.abs(raw.lon) > 180) {
    return no('Its city art is damaged.');
  }
  let data;
  if (typeof raw.data.ref === 'string') {
    if (!Object.hasOwn(CITY_FRAMES, raw.data.ref)) return no('It uses a city frame this studio does not have.');
    data = { ref: raw.data.ref };
  } else {
    try { data = checked.has(raw.data.own) ? raw.data : { own: validateData(raw.data.own) }; } catch (err) { return no(err.message); }
    checked.add(data.own);
  }
  return {
    style: Object.hasOwn(CITY_STYLES, raw.style) ? raw.style : DEFAULT_CITY.style,
    yaw: ((Math.round(num(raw.yaw, -3600, 3600, DEFAULT_CITY.yaw)) % 360) + 360) % 360,
    pitch: num(raw.pitch, 20, 75, DEFAULT_CITY.pitch),
    sunAz: ((Math.round(num(raw.sunAz, -3600, 3600, DEFAULT_CITY.sunAz)) % 360) + 360) % 360,
    sunAlt: num(raw.sunAlt, 10, 80, DEFAULT_CITY.sunAlt),
    shadows: raw.shadows !== false, marks: raw.marks !== false, legend: raw.legend !== false,
    shape: raw.shape === 'square' ? 'square' : 'circle',
    highlight: Object.hasOwn(HIGHLIGHTS, raw.highlight) ? raw.highlight : DEFAULT_CITY.highlight,
    selected: /^[wr]\d{1,15}$/.test(raw.selected) ? raw.selected : '',
    lat: raw.lat, lon: raw.lon,
    radius: num(raw.radius, MIN_RADIUS, MAX_RADIUS, 250),
    data,
  };
}
const checked = new WeakSet(); // own data already validated

/** The building data of a poster's city settings, or null while a packaged extract is still loading. */
export const cityData = (city) => (city?.data?.ref ? packagedData(city.data.ref) : city?.data?.own ?? null);

/** What the frame holds, for the panel and the legend: counts of buildings by the source of their height. */
export function cityStats(city, data) {
  const { groups, terrain } = prepare(data), frame = frameOf(city, data), counts = [0, 0, 0, 0];
  let parts = 0, total = 0, roofs = 0;
  for (const g of groups.values()) {
    if (!inFrame(frame, g)) continue;
    counts[g.src]++; parts += g.parts; total++;
    if (g.roof !== 'flat' && g.roof !== 'simplified') roofs++;
  }
  return {
    total, parts, roofs, terrain: terrain.has,
    surveyed: counts[HEIGHT_SURVEYED], mapped: counts[HEIGHT_MAPPED], levels: counts[HEIGHT_FROM_LEVELS], unknown: counts[HEIGHT_UNKNOWN],
  };
}

const M_DEG = 111195.08;
/** The frame's centre in data coordinates (decimetres) and its half size. */
function frameOf(city, data) {
  const kx = M_DEG * Math.cos((data.o[0] * Math.PI) / 180) * 10, ky = M_DEG * 10;
  return { x: (city.lon - data.o[1]) * kx, y: (city.lat - data.o[0]) * ky, r: city.radius * 10, shape: city.shape };
}
const inFrame = (f, g) => (f.shape === 'square'
  ? Math.abs(g.cx - f.x) <= f.r && Math.abs(g.cy - f.y) <= f.r
  : Math.hypot(g.cx - f.x, g.cy - f.y) <= f.r);

/** Move the centre of a frame by metres east and north. */
export const shiftCity = (city, east, north) => ({
  lat: clamp(city.lat + north / M_DEG, -85, 85), lon: city.lon + east / (M_DEG * Math.cos((city.lat * Math.PI) / 180)),
});

/* ---------- the view ---------- */

/** Ground coordinates to view coordinates: u to the right, d towards the eye. */
export function viewOf(yaw) {
  const a = (yaw * Math.PI) / 180 + 1e-5; // the tilt keeps walls from lying exactly along the line of sight
  const cs = Math.cos(a), sn = Math.sin(a);
  return {
    to: (x, y) => [x * cs - y * sn, -(x * sn + y * cs)],
    back: (u, d) => [u * cs - d * sn, -u * sn - d * cs],
  };
}

/**
 * Split a footprint (rings of [u, d], even-odd) into slices: trapezoids between neighbouring corner
 * positions. back* and front* are the d of the far and near side; wall is the near side's edge.
 */
export function slices(rings) {
  const edges = [], cuts = [];
  for (const ring of rings) {
    for (let i = 0; i < ring.length; i++) {
      let a = ring[i], b = ring[(i + 1) % ring.length];
      cuts.push(a[0]);
      if (Math.abs(a[0] - b[0]) < 1e-9) continue;
      if (a[0] > b[0]) [a, b] = [b, a];
      edges.push({ u0: a[0], d0: a[1], u1: b[0], d1: b[1] });
    }
  }
  cuts.sort((a, b) => a - b);
  const out = [], at = (e, u) => e.d0 + ((e.d1 - e.d0) * (u - e.u0)) / (e.u1 - e.u0);
  for (let i = 1; i < cuts.length; i++) {
    const uL = cuts[i - 1], uR = cuts[i];
    if (uR - uL < 1e-7) continue;
    const mid = (uL + uR) / 2;
    const across = edges.filter((e) => e.u0 <= mid && e.u1 > mid).sort((a, b) => at(a, mid) - at(b, mid));
    for (let k = 0; k + 1 < across.length; k += 2) {
      const back = across[k], front = across[k + 1];
      out.push({ uL, uR, backL: at(back, uL), backR: at(back, uR), frontL: at(front, uL), frontR: at(front, uR), back, wall: front });
    }
  }
  return out;
}

const dAt = (s, u, l, r) => s[l] + ((s[r] - s[l]) * (u - s.uL)) / (s.uR - s.uL);

/** Order slices from the far side to the near side. */
export function paintOrder(list) {
  const n = list.length, after = list.map(() => []), waiting = new Int32Array(n);
  let width = 0;
  for (const s of list) width += s.uR - s.uL;
  const bin = Math.max(30, (width / Math.max(1, n)) * 3), bins = new Map();
  list.forEach((s, i) => {
    for (let b = Math.floor(s.uL / bin); b <= Math.floor(s.uR / bin); b++) { if (!bins.has(b)) bins.set(b, []); bins.get(b).push(i); }
  });
  for (const [b, members] of bins) {
    for (let x = 0; x < members.length; x++) {
      for (let y = x + 1; y < members.length; y++) {
        const i = members[x], j = members[y], p = list[i], q = list[j];
        const lo = Math.max(p.uL, q.uL), hi = Math.min(p.uR, q.uR);
        if (hi - lo <= 1e-6 || Math.floor(lo / bin) !== b) continue; // each pair once
        const u = (lo + hi) / 2;
        const pb = dAt(p, u, 'backL', 'backR'), pf = dAt(p, u, 'frontL', 'frontR');
        const qb = dAt(q, u, 'backL', 'backR'), qf = dAt(q, u, 'frontL', 'frontR');
        // Apart on the ground: the farther first. One above the other: the lower first.
        const first = pf <= qb + 0.5 ? i : qf <= pb + 0.5 ? j : p.z0 !== q.z0 ? (p.z0 < q.z0 ? i : j) : pf + pb < qf + qb ? i : j;
        const then = first === i ? j : i;
        after[first].push(then);
        waiting[then]++;
      }
    }
  }
  const depth = (i) => list[i].backL + list[i].backR + list[i].frontL + list[i].frontR;
  // Kahn's order; among those free to go, the farthest first. A ring of overlaps is broken at its farthest.
  const heap = [];
  const push = (i) => {
    heap.push(i);
    for (let c = heap.length - 1; c > 0;) { const p = (c - 1) >> 1; if (depth(heap[p]) <= depth(heap[c])) break; [heap[p], heap[c]] = [heap[c], heap[p]]; c = p; }
  };
  const pop = () => {
    const top = heap[0], last = heap.pop();
    if (heap.length) {
      heap[0] = last;
      for (let p = 0; ;) {
        let c = 2 * p + 1;
        if (c >= heap.length) break;
        if (c + 1 < heap.length && depth(heap[c + 1]) < depth(heap[c])) c++;
        if (depth(heap[p]) <= depth(heap[c])) break;
        [heap[p], heap[c]] = [heap[c], heap[p]]; p = c;
      }
    }
    return top;
  };
  const done = new Uint8Array(n), out = [];
  let rest = null;
  for (let i = 0; i < n; i++) if (!waiting[i]) push(i);
  while (out.length < n) {
    if (!heap.length) {
      rest ||= [...list.keys()].sort((a, b) => depth(b) - depth(a));
      while (done[rest[rest.length - 1]]) rest.pop();
      push(rest.pop());
    }
    const i = pop();
    if (done[i]) continue;
    done[i] = 1;
    out.push(list[i]);
    for (const j of after[i]) if (!--waiting[j] && !done[j]) push(j);
  }
  return out;
}

const circle = (r, n = 96) => Array.from({ length: n }, (_, i) => [r * Math.cos((i * 2 * Math.PI) / n), r * Math.sin((i * 2 * Math.PI) / n)]);
/** The frame's outline around (0, 0), decimetres, anticlockwise. */
const outline = (f) => (f.shape === 'square' ? [[-f.r, -f.r], [f.r, -f.r], [f.r, f.r], [-f.r, f.r]] : circle(f.r));

/* ---------- the ground of a frame ---------- */

const ROAD_DM = [140, 100, 70, 35];
const toPaths = (rings) => rings.map((r) => { const p = []; for (let i = 0; i < r.length; i += 2) p.push({ x: r[i], y: r[i + 1] }); return p; });
const boundsOf = (paths) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const path of paths) for (const { x, y } of path) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
};

const framed = new WeakMap(); // prepared: the last frames made ready

/** The solids of a frame and the ground between them, cut into pieces that know what covers them
 *  (water, park, street). Data coordinates; independent of the view and the sun. */
function frameWorld(data, frame) {
  const base = prepare(data), key = [frame.x.toFixed(0), frame.y.toFixed(0), frame.r, frame.shape].join(' ');
  if (!framed.has(base)) framed.set(base, new Map());
  const kept = framed.get(base);
  if (kept.has(key)) return kept.get(key);
  const solids = base.solids.filter((s) => inFrame(frame, s.g) || [...s.g.covers].some((g) => inFrame(frame, g)));
  const clip = [outline(frame).map(([x, y]) => ({ x: Math.round(x + frame.x), y: Math.round(y + frame.y) }))];
  // Even-odd over all of them together, as before: a lawn mapped inside a park keeps its own outline.
  const water = union(data.water.flatMap(toPaths), FillRule.EvenOdd);
  const green = union(data.green.flatMap(toPaths), FillRule.EvenOdd);
  const roads = [0, 1, 2, 3].flatMap((cls) => {
    const lines = data.roads.filter((r) => r[0] === cls).map((r) => toPaths([r[1]])[0])
      .filter((p) => p.some((v) => Math.abs(v.x - frame.x) <= frame.r + 500 && Math.abs(v.y - frame.y) <= frame.r + 500));
    return lines.length ? inflatePaths(lines, ROAD_DM[cls] / 2, JoinType.Round, EndType.Round, 2, 4) : [];
  });
  // Streets, water and parks are long shapes with many corners: they are first cut into squares, so that each
  // piece of ground is compared only with what lies in its own square.
  const layers = [['water', water], ['road', roads], ['green', green]].map(([kind, paths]) => {
    const whole = paths.length ? intersect(union(paths, FillRule.NonZero), clip, FillRule.NonZero) : [];
    return [kind, { whole, box: whole.map((p) => boundsOf([p])), squares: new Map() }];
  });
  const SQUARE = 1600;
  const near = (layer, [x0, y0, x1, y1]) => {
    const i = Math.floor(x0 / SQUARE), j = Math.floor(y0 / SQUARE);
    if (x1 > (i + 1) * SQUARE || y1 > (j + 1) * SQUARE) { // a large piece: take what meets it
      return layer.whole.filter((p, k) => { const b = layer.box[k]; return b[0] < x1 && b[2] > x0 && b[1] < y1 && b[3] > y0; });
    }
    const key = `${i},${j}`;
    if (!layer.squares.has(key)) {
      const a = i * SQUARE, b = j * SQUARE;
      const square = [{ x: a, y: b }, { x: a + SQUARE, y: b }, { x: a + SQUARE, y: b + SQUARE }, { x: a, y: b + SQUARE }];
      layer.squares.set(key, layer.whole.length ? intersect(layer.whole, [square], FillRule.NonZero) : []);
    }
    return layer.squares.get(key);
  };
  const built = grid();
  for (const s of solids) if (s.base === null) built.add(s);
  const within2 = (x, y) => (frame.shape === 'square' ? Math.max(Math.abs(x - frame.x), Math.abs(y - frame.y)) : Math.hypot(x - frame.x, y - frame.y) * 1.002) <= frame.r;

  const ground = [];
  for (const cell of base.terrain.pieces(frame.x - frame.r, frame.y - frame.r, frame.x + frame.r, frame.y + frame.r)) {
    let paths = [cell.ring.map(([x, y]) => ({ x: Math.round(x), y: Math.round(y) }))];
    if (!paths[0].every((p) => within2(p.x, p.y))) paths = intersect(paths, clip, FillRule.NonZero);
    if (!paths.length) continue;
    let box = boundsOf(paths);
    const under = built.near(box);
    if (under.length) paths = difference(paths, under.flatMap((s) => s.paths), FillRule.NonZero);
    if (sizeOf(paths) < 50) continue;
    box = boundsOf(paths);
    const overlays = [];
    let free = paths;
    for (const [kind, layer] of layers) {
      if (!free.length) break;
      const shape = near(layer, box);
      if (!shape.length) continue;
      const part = intersect(free, shape, FillRule.NonZero);
      if (sizeOf(part) < 20) continue;
      overlays.push([kind, part]);
      free = difference(free, shape, FillRule.NonZero);
    }
    ground.push({ paths, box, top: { c: cell.c, sx: cell.sx, sy: cell.sy }, overlays });
  }
  const world = { terrain: base.terrain, solids, ground, clip, built, covered: new Map() };
  kept.set(key, world);
  if (kept.size > 3) kept.delete(kept.keys().next().value);
  return world;
}

/**
 * Is the side of a solid above the edge a–b wholly taken up by a neighbour on the other side that stands at
 * least as high? (nx, ny) points out of the solid. Such a side is never seen and throws no shadow of its own.
 */
export function covered(world, solid, a, b, nx, ny) {
  const len = Math.hypot(b.x - a.x, b.y - a.y) || 1, ox = (nx / Math.hypot(nx, ny)) * 1.5, oy = (ny / Math.hypot(nx, ny)) * 1.5;
  const steps = Math.min(12, Math.max(2, Math.ceil(len / 25)));
  let near = null;
  for (let i = 0; i <= steps; i++) {
    const f = 0.04 + (0.92 * i) / steps, x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
    near ||= world.built.near([Math.min(a.x, b.x) - 3, Math.min(a.y, b.y) - 3, Math.max(a.x, b.x) + 3, Math.max(a.y, b.y) + 3]);
    const height = topAt(solid, x, y) - 2;
    if (!near.some((q) => q !== solid && topAt(q, x, y) >= height && within(q.paths, x + ox, y + oy))) return false;
  }
  return true;
}

/** The edges of a solid that are open to the air: [[path index, edge index]], found once. */
function openEdges(world, solid) {
  let found = world.covered.get(solid);
  if (found) return found;
  found = solid.paths.map((path) => path.map((a, i) => {
    const b = path[(i + 1) % path.length]; // outer rings run anticlockwise, holes clockwise: the outside is to the right
    return solid.base !== null || !covered(world, solid, a, b, b.y - a.y, a.x - b.x);
  }));
  world.covered.set(solid, found);
  return found;
}

/* ---------- the sun ---------- */

/** Unit vector on the ground towards the sun (x east, y north), and the sun's climb per unit of ground. */
export function sunOf(city) {
  const a = (city.sunAz * Math.PI) / 180, h = (city.sunAlt * Math.PI) / 180;
  return { x: Math.sin(a), y: Math.cos(a), tan: Math.tan(h), alt: h, v: [Math.sin(a) * Math.cos(h), Math.cos(a) * Math.cos(h), Math.sin(h)] };
}

/** How much direct light a surface of this slope takes: the cosine between its normal and the sun. */
const lightOn = (top, sun) => Math.max(0, (-top.sx * sun.v[0] - top.sy * sun.v[1] + sun.v[2]) / Math.hypot(top.sx, top.sy, 1));

/**
 * Where one solid shades a surface { c, sx, sy }: the solid's footprint swept away from the sun until each
 * point of its top reaches that surface. null: the surface is turned away from the sun altogether.
 */
export function sweepOn(solid, receiver, sun, open = null) {
  const fall = sun.tan - (receiver.sx * sun.x + receiver.sy * sun.y); // height lost per unit away from the sun
  if (fall <= 0.02) return null;
  const quads = [];
  for (let p = 0; p < solid.paths.length; p++) {
    const path = solid.paths[p];
    const thrown = path.map(({ x, y }) => {
      const t = Math.max(0, (topAt(solid, x, y) - (receiver.c + receiver.sx * x + receiver.sy * y)) / fall);
      return { x: Math.round(x - sun.x * t), y: Math.round(y - sun.y * t), t };
    });
    for (let i = 0; i < path.length; i++) {
      const j = (i + 1) % path.length;
      if ((thrown[i].t <= 0 && thrown[j].t <= 0) || (open && !open[p][i])) continue;
      const q = roundPath([path[i], path[j], thrown[j], thrown[i]]), turn = area(q);
      if (Math.abs(turn) > 4) quads.push(turn > 0 ? q : q.reverse());
    }
    const roof = roundPath(thrown), turn = area(roof);
    if (Math.abs(turn) > 4) quads.push(area(path) > 0 === turn > 0 ? roof : roof.reverse());
  }
  return quads;
}

const lit = new WeakMap(); // world: the shadows of the last sun
const sunKey = (city) => `${city.sunAz} ${city.sunAlt}`;

/** The plane nearest to the points [x, y, z]. */
function planeThrough(points) {
  let mx = 0, my = 0, mz = 0;
  for (const [x, y, z] of points) { mx += x / points.length; my += y / points.length; mz += z / points.length; }
  let xx = 0, xy = 0, yy = 0, xz = 0, yz = 0;
  for (const [x, y, z] of points) { const a = x - mx, b = y - my, c = z - mz; xx += a * a; xy += a * b; yy += b * b; xz += a * c; yz += b * c; }
  const d = xx * yy - xy * xy;
  if (d < 1) return { c: mz, sx: 0, sy: 0 };
  const sx = (xz * yy - yz * xy) / d, sy = (yz * xx - xz * xy) / d;
  return { c: mz - sx * mx - sy * my, sx, sy };
}

/**
 * Shadows of a world for one sun, in data coordinates: on each piece of ground, on each roof, and along
 * each wall that faces the sun. Turning the view does not change them.
 */
function shadowsOf(city, world) {
  const key = sunKey(city);
  const had = lit.get(world);
  if (had?.key === key) return had;
  const sun = sunOf(city), low = world.terrain.low;
  // Every solid, indexed by all the ground its shadow can reach.
  const casters = grid();
  for (const s of world.solids) {
    if (s.src === HEIGHT_UNKNOWN) continue;
    const reach = Math.min(3000, Math.max(0, s.hi - low) / sun.tan), [x0, y0, x1, y1] = s.box;
    casters.add({ s, box: [x0 - Math.max(0, sun.x) * reach, y0 - Math.max(0, sun.y) * reach, x1 - Math.min(0, sun.x) * reach, y1 - Math.min(0, sun.y) * reach] });
  }
  // Every solid's extent across and towards the sun: a shadow only ever falls straight away from it.
  const extent = (paths) => {
    let p0 = Infinity, p1 = -Infinity, q0 = Infinity, q1 = -Infinity;
    for (const path of paths) {
      for (const { x, y } of path) {
        const p = x * sun.y - y * sun.x, q = x * sun.x + y * sun.y;
        p0 = Math.min(p0, p); p1 = Math.max(p1, p); q0 = Math.min(q0, q); q1 = Math.max(q1, q);
      }
    }
    return { p0, p1, q0, q1 };
  };
  const reach = new Map(world.solids.map((s) => [s, extent(s.paths)]));
  const sweeps = new Map();
  const onto = (s, top) => {
    // Planes that agree to half a metre and one in a hundred share a sweep.
    const k = `${Math.round(top.c / 5)} ${Math.round(top.sx * 100)} ${Math.round(top.sy * 100)}`;
    if (!sweeps.has(s)) sweeps.set(s, new Map());
    const mine = sweeps.get(s);
    if (!mine.has(k)) mine.set(k, sweepOn(s, top, sun, openEdges(world, s))?.map((q) => ({ q, box: boundsOf([q]) })) ?? null);
    return mine.get(k);
  };
  // The shadow quads that can fall on a receiver; true: it is turned away from the sun altogether.
  const gather = (receiver, floor, skip) => {
    const quads = [], [rx0, ry0, rx1, ry1] = receiver.box;
    const fall = sun.tan - (receiver.top.sx * sun.x + receiver.top.sy * sun.y);
    if (fall <= 0.02) return true;
    const here = extent(receiver.paths);
    for (const { s } of casters.near(receiver.box)) {
      if (s === skip || s.hi <= floor + 3) continue;
      const there = reach.get(s);
      if (there.p0 >= here.p1 || there.p1 <= here.p0 || there.q1 <= here.q0) continue; // not between it and the sun
      const [x0, y0, x1, y1] = s.box, { c, sx, sy } = receiver.top; // could this caster reach at all?
      const t = (s.hi - (c + Math.min(sx * x0, sx * x1) + Math.min(sy * y0, sy * y1))) / fall;
      if (x0 - Math.max(0, sun.x) * t > rx1 || x1 - Math.min(0, sun.x) * t < rx0 || y0 - Math.max(0, sun.y) * t > ry1 || y1 - Math.min(0, sun.y) * t < ry0) continue;
      for (const { q, box } of onto(s, receiver.top)) if (box[0] < rx1 && box[2] > rx0 && box[1] < ry1 && box[3] > ry0) quads.push(q);
    }
    return quads;
  };
  // 25 cm of a shadow's edge is nothing to see; the corners it saves are many.
  const cast = (quads, paths) => {
    if (!quads.length) return null;
    const out = simplifyPaths(intersect(quads, paths, FillRule.NonZero), 2.5, false).filter((ring) => ring.length > 2);
    return sizeOf(out) > 30 ? out : null;
  };
  const shade = (receiver, floor, skip) => {
    const quads = gather(receiver, floor, skip);
    return quads === true ? receiver.paths : cast(quads, receiver.paths);
  };
  const lowest = (piece) => Math.min(...piece.paths.flatMap((p) => p.map(({ x, y }) => topAt(piece, x, y))));
  const ground = new Map(), roofs = new Map();
  const put = (piece, out) => {
    if (!out) return;
    const on = piece.overlays.map(([kind, paths]) => [kind, intersect(paths, out, FillRule.NonZero)]).filter(([, paths]) => paths.length);
    ground.set(piece, { paths: out, on });
  };
  // Where the pieces of ground in one square of 80 m lie near one plane, their shadow is found once for all
  // of them; on broken ground, piece by piece.
  const squares = new Map();
  for (const piece of world.ground) {
    const k = `${Math.floor(piece.box[0] / 800)},${Math.floor(piece.box[1] / 800)}`;
    if (!squares.has(k)) squares.set(k, []);
    squares.get(k).push(piece);
  }
  for (const pieces of squares.values()) {
    const paths = pieces.flatMap((p) => p.paths), box = boundsOf(paths);
    const points = pieces.flatMap((p) => p.paths.flatMap((ring) => ring.map(({ x, y }) => [x, y, topAt(p, x, y)])));
    const top = planeThrough(points);
    const flat = pieces.length > 1 && points.every(([x, y, z]) => Math.abs(z - (top.c + top.sx * x + top.sy * y)) <= 8);
    let quads = flat ? gather({ paths, box, top }, Math.min(...points.map((p) => p[2])), null) : null;
    if (quads !== null && quads !== true && quads.length) quads = union(quads, FillRule.NonZero);
    for (const piece of pieces) put(piece, quads === null || quads === true ? shade(piece, lowest(piece), null) : cast(quads, piece.paths));
  }
  for (const s of world.solids) {
    const out = shade(s, s.lo, s);
    if (out) roofs.set(s, out);
  }
  const walls = new Map();
  const found = { key, sun, ground, roofs, walls, casters, reach };
  lit.set(world, found);
  return found;
}

/** Is (x, y) inside the rings (even-odd)? */
const within = (paths, x, y) => {
  let hit = false;
  for (const ring of paths) {
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
      const a = ring[i], b = ring[j];
      if ((a.y > y) !== (b.y > y) && x < a.x + ((b.x - a.x) * (y - a.y)) / (b.y - a.y)) hit = !hit;
    }
  }
  return hit;
};

/** The height up to which a wall point is in shadow: the highest sight of the sun blocked by any solid. */
export function shadeHeight(x, y, occluders, sun) {
  let best = -Infinity;
  for (const s of occluders) {
    let t = Infinity;
    for (const ring of s.paths) {
      for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const a = ring[j], ex = ring[i].x - a.x, ey = ring[i].y - a.y, d = sun.x * ey - sun.y * ex;
        if (Math.abs(d) < 1e-9) continue;
        const along = ((a.x - x) * ey - (a.y - y) * ex) / d, side = ((a.x - x) * sun.y - (a.y - y) * sun.x) / d;
        if (along > 0.05 && side >= 0 && side <= 1 && along < t) t = along;
      }
    }
    if (within(s.paths, x, y)) t = 0;
    if (t === Infinity) continue;
    best = Math.max(best, topAt(s, x + sun.x * t, y + sun.y * t) - t * sun.tan);
  }
  return best;
}

/**
 * Shadow along the wall from a to b: [[f, z]] with f from 0 to 1 along the wall and z the height the shadow
 * reaches there. Sampled every 1.5 m and at the shadows of every corner that can fall on the wall.
 */
function wallShadow(found, world, a, b) {
  const key = `${a.x} ${a.y} ${b.x} ${b.y}`;
  if (found.walls.has(key)) return found.walls.get(key);
  const { sun, casters } = found;
  const ex = b.x - a.x, ey = b.y - a.y, len = Math.hypot(ex, ey);
  // The wall's outward side is the one towards the sun (this is only asked for walls facing it).
  let nx = ey / len, ny = -ex / len;
  if (nx * sun.x + ny * sun.y < 0) { nx = -nx; ny = -ny; }
  const pa = a.x * sun.y - a.y * sun.x, pb = b.x * sun.y - b.y * sun.x, p0 = Math.min(pa, pb), p1 = Math.max(pa, pb);
  const back = Math.min(a.x * sun.x + a.y * sun.y, b.x * sun.x + b.y * sun.y);
  const foot = Math.min(world.terrain.z(a.x, a.y), world.terrain.z(b.x, b.y));
  const occluders = casters.near([Math.min(a.x, b.x) - 2, Math.min(a.y, b.y) - 2, Math.max(a.x, b.x) + 2, Math.max(a.y, b.y) + 2]).map((c) => c.s).filter((s) => {
    const r = found.reach.get(s);
    return r.p0 <= p1 && r.p1 >= p0 && r.q1 > back && s.hi - Math.max(0, back - r.q1) * sun.tan > foot;
  });
  let out = null;
  if (occluders.length) {
    const cuts = new Set([0, 1]);
    const steps = Math.ceil(len / 20), fine = Math.max(1, Math.round(len / 4)); // corners to 40 cm
    for (let i = 1; i < steps; i++) cuts.add(i / steps);
    const d = sun.x * ey - sun.y * ex;
    if (Math.abs(d) > 1e-9) {
      for (const s of occluders) {
        for (const ring of s.paths) {
          for (const v of ring) {
            const f = (sun.x * (v.y - a.y) - sun.y * (v.x - a.x)) / d; // where the corner's shadow meets the wall's line
            if (f > 0.001 && f < 0.999) { const k = Math.floor(f * fine) / fine; cuts.add(k); cuts.add(Math.min(1, k + 1 / fine)); }
          }
        }
      }
    }
    const points = [...cuts].sort((p, q) => p - q).map((f) => {
      const g = clamp(f, 2 / len, 1 - 2 / len); // not exactly on the corner
      const x = a.x + ex * g + nx * 0.6, y = a.y + ey * g + ny * 0.6;
      const p = x * sun.y - y * sun.x;
      return [f, shadeHeight(x, y, occluders.filter((s) => { const r = found.reach.get(s); return r.p0 <= p && r.p1 >= p; }), sun)];
    });
    if (points.some(([, z]) => z > world.terrain.low)) out = points;
  }
  found.walls.set(key, out);
  return out;
}

/* ---------- slices of one view ---------- */

/** Sutherland–Hodgman: a ring of [u, d] cut to the trapezoid of a slice. */
function clipToSlice(ring, s) {
  const back = (p) => p[1] - (s.backL + ((s.backR - s.backL) * (p[0] - s.uL)) / (s.uR - s.uL));
  const front = (p) => s.frontL + ((s.frontR - s.frontL) * (p[0] - s.uL)) / (s.uR - s.uL) - p[1];
  let out = ring;
  for (const side of [(p) => p[0] - s.uL, (p) => s.uR - p[0], back, front]) {
    if (!out.length) break;
    const next = [];
    for (let i = 0; i < out.length; i++) {
      const p = out[i], q = out[(i + 1) % out.length], a = side(p), b = side(q);
      if (a >= 0) next.push(p);
      if (a >= 0 !== b >= 0) { const t = a / (a - b); next.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]); }
    }
    out = next;
  }
  return out;
}

const scenes = new WeakMap(); // world: the last few views of it

/**
 * Everything of one view: slices in painting order, each with its corners' heights, the foot of its near
 * wall, and what lies on it (streets, shadows). Lengths in decimetres; u to the right, d towards the eye.
 */
export function cityScene(city, data) {
  const frame = frameOf(city, data), world = frameWorld(data, frame);
  const key = [city.yaw, city.pitch, city.shadows ? `${city.sunAz} ${city.sunAlt}` : 'none'].join(' ');
  if (!scenes.has(world)) scenes.set(world, new Map());
  const kept = scenes.get(world);
  if (kept.has(key)) return kept.get(key);
  const view = viewOf(city.yaw), terrain = world.terrain;
  const found = city.shadows ? shadowsOf(city, world) : null;
  const sun = sunOf(city);
  const turned = (path) => path.map(({ x, y }) => view.to(x - frame.x, y - frame.y));
  const ground = (u, d) => { const [x, y] = view.back(u, d); return [x + frame.x, y + frame.y]; };

  const list = [], hidden = new Map();
  const take = (piece, solid) => {
    const rings = piece.paths.map(turned);
    const top = piece.top;
    const high = (u, d) => { const [x, y] = ground(u, d); return top.c + top.sx * x + top.sy * y; };
    const shaded = solid ? found?.roofs.get(piece)?.map(turned) : null;
    for (const s of slices(rings)) {
      s.g = solid ? piece.g : null;
      s.src = solid ? piece.src : null;
      s.top = top;
      s.z0 = solid ? piece.base ?? 0 : -1;
      s.zTop = [high(s.uL, s.backL), high(s.uR, s.backR), high(s.uR, s.frontR), high(s.uL, s.frontL)];
      s.shade = shaded?.map((ring) => clipToSlice(ring, s)).filter((ring) => ring.length > 2) ?? [];
      s.high = high;
      if (solid) {
        const [ax, ay] = ground(s.wall.u0, s.wall.d0), [bx, by] = ground(s.wall.u1, s.wall.d1);
        const len = Math.hypot(bx - ax, by - ay) || 1, mid = view.back((s.uL + s.uR) / 2, (s.frontL + s.frontR) / 2 + 1);
        const on = view.back((s.uL + s.uR) / 2, (s.frontL + s.frontR) / 2);
        let nx = (by - ay) / len, ny = -(bx - ax) / len;
        if (nx * (mid[0] - on[0]) + ny * (mid[1] - on[1]) < 0) { nx = -nx; ny = -ny; }
        const a = { x: ax, y: ay }, b = { x: bx, y: by }, key = `${Math.round(ax)} ${Math.round(ay)} ${Math.round(bx)} ${Math.round(by)}`;
        if (!hidden.has(piece)) hidden.set(piece, new Map());
        const mine = hidden.get(piece);
        if (!mine.has(key)) mine.set(key, piece.base === null && covered(world, piece, a, b, nx, ny));
        if (mine.get(key)) { s.foot = null; s.wallShade = []; list.push(s); continue; }
        // The foot of the near wall follows the ground (or the underside of a raised part).
        const n = Math.max(1, Math.ceil((s.uR - s.uL) / 100));
        s.foot = Array.from({ length: n + 1 }, (_, i) => {
          const u = s.uL + ((s.uR - s.uL) * i) / n, d = s.frontL + ((s.frontR - s.frontL) * i) / n;
          const [x, y] = ground(u, d);
          const z = piece.base ?? terrain.z(x, y);
          return [u, d, Math.min(z, high(u, d))];
        });
        s.wallShade = [];
        if (found) {
          // shadow on the wall, if it faces the sun
          if (nx * sun.x + ny * sun.y > 0) {
            const a = { x: Math.round(ax), y: Math.round(ay) }, b = { x: Math.round(bx), y: Math.round(by) };
            const profile = wallShadow(found, world, a, b);
            if (profile) {
              const span = s.wall.u1 - s.wall.u0;
              const f0 = (s.uL - s.wall.u0) / span, f1 = (s.uR - s.wall.u0) / span;
              const at = (f) => {
                let i = 1;
                while (i < profile.length - 1 && profile[i][0] < f) i++;
                const [pf, pz] = profile[i - 1], [qf, qz] = profile[i];
                if (pz === -Infinity || qz === -Infinity) return f - pf < qf - f ? pz : qz;
                return pz + ((qz - pz) * (f - pf)) / (qf - pf || 1);
              };
              const fs = [f0, ...profile.map((p) => p[0]).filter((f) => f > f0 && f < f1), f1];
              s.wallShade = fs.map((f) => {
                const u = s.wall.u0 + span * f, d = s.frontL + ((s.frontR - s.frontL) * (u - s.uL)) / (s.uR - s.uL);
                const [x, y] = ground(u, d), foot = piece.base ?? terrain.z(x, y);
                return [u, d, foot, Math.max(foot, Math.min(high(u, d), at(f)))];
              });
              // only the points where the shadow's edge (or the ground) turns
              s.wallShade = s.wallShade.filter((p, i, all) => {
                if (i === 0 || i === all.length - 1) return true;
                const q = all[i - 1], r = all[i + 1], f = (p[0] - q[0]) / (r[0] - q[0] || 1);
                return Math.abs(p[2] - q[2] - (r[2] - q[2]) * f) > 1.5 || Math.abs(p[3] - q[3] - (r[3] - q[3]) * f) > 1.5;
              });
              if (!s.wallShade.some((p) => p[3] - p[2] > 1)) s.wallShade = [];
            }
          }
        }
      }
      list.push(s);
    }
  };
  for (const s of world.solids) take(s, true);
  // The ground lies under everything and is painted first. Only a slope that climbs towards the eye more
  // steeply than the line of sight can hide a house; such pieces also take part in the painting order.
  const [ex, ey] = view.back(0, 1), [ox, oy] = view.back(0, 0), steep = 0.8 * Math.tan((city.pitch * Math.PI) / 180);
  const floor = world.ground.map((piece) => {
    const top = piece.top;
    const shadow = found?.ground.get(piece);
    return {
      top, rings: piece.paths.map(turned),
      high: (u, d) => { const [x, y] = ground(u, d); return top.c + top.sx * x + top.sy * y; },
      over: piece.overlays.map(([kind, paths]) => [kind, paths.map(turned)]),
      shade: shadow?.paths.map(turned) ?? [],
      shadeOn: shadow?.on.map(([kind, paths]) => [kind, paths.map(turned)]) ?? [],
    };
  });
  for (const piece of world.ground) if (piece.top.sx * (ex - ox) + piece.top.sy * (ey - oy) > steep) take(piece, false);

  // The edge of the model: the near half of the frame's outline, down from the ground to the plinth.
  const rim = outline(frame).map(([x, y]) => {
    const [u, d] = view.to(x, y);
    return [u, d, terrain.z(x + frame.x, y + frame.y)];
  });
  const scene = { frame, world, ground: floor, slices: paintOrder(list), view, rim, sun, low: terrain.low };
  kept.set(key, scene);
  if (kept.size > 4) kept.delete(kept.keys().next().value);
  return scene;
}

/* ---------- onto the sheet ---------- */

/** How far the plinth goes below the lowest ground, decimetres. */
const plinth = (city) => (city.style === 'model' ? Math.max(30, city.radius * 0.35) : Math.max(10, city.radius * 0.08));

/** Scale and shift that hold the whole model, roofs included, inside the map window. */
export function sheetFit(city, scene, map, u) {
  const sin = Math.sin((city.pitch * Math.PI) / 180), cos = Math.cos((city.pitch * Math.PI) / 180);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const see = (pu, d, z) => {
    const y = d * sin - z * cos;
    if (pu < x0) x0 = pu; if (pu > x1) x1 = pu; if (y < y0) y0 = y; if (y > y1) y1 = y;
  };
  const bottom = scene.low - plinth(city);
  for (const [pu, d, z] of scene.rim) { see(pu, d, z); see(pu, d, bottom); }
  for (const s of scene.slices) {
    if (!s.g) continue;
    see(s.uL, s.backL, s.zTop[0]); see(s.uR, s.backR, s.zTop[1]); see(s.uR, s.frontR, s.zTop[2]); see(s.uL, s.frontL, s.zTop[3]);
  }
  const room = { x: map.x + 3 * u, y: map.y + 3 * u, w: map.w - 6 * u, h: map.h - (city.legend ? 9 : 6) * u };
  const k = Math.min(room.w / (x1 - x0), room.h / (y1 - y0));
  const ox = room.x + room.w / 2 - ((x0 + x1) / 2) * k, oy = room.y + room.h / 2 - ((y0 + y1) / 2) * k;
  return { s: k, sin, cos, at: (pu, d, z = 0) => [ox + pu * k, oy + (d * sin - z * cos) * k], ox, oy, bottom };
}

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
const mixed = new Map(); // a drawing asks for the same few tones thousands of times
export const mix = (a, b, t) => {
  const step = Math.round(clamp(t, 0, 1) * 128), key = `${a}${b}${step}`;
  let out = mixed.get(key);
  if (out) return out;
  const p = hex(a), q = hex(b);
  out = `#${p.map((v, i) => Math.round((v + (q[i] - v) * (step / 128)) / 3) * 3).map((v) => Math.min(255, v).toString(16).padStart(2, '0')).join('')}`;
  if (mixed.size < 5000) mixed.set(key, out);
  return out;
};

const poly = (pen, points) => { points.forEach(([x, y], i) => { if (i) pen.L(x, y); else pen.M(x, y); }); pen.Z(); };
const line = (pen, a, b) => { pen.M(a[0], a[1]); pen.L(b[0], b[1]); };

/** The near wall and the top of one slice as polygons on the sheet. */
export function sliceFaces(fit, s) {
  const roof = [fit.at(s.uL, s.backL, s.zTop[0]), fit.at(s.uR, s.backR, s.zTop[1]), fit.at(s.uR, s.frontR, s.zTop[2]), fit.at(s.uL, s.frontL, s.zTop[3])];
  const wall = s.foot ? [roof[3], roof[2], ...[...s.foot].reverse().map(([u, d, z]) => fit.at(u, d, z))] : null;
  return { roof, wall };
}

/** Parts of the lines u + d = k × gap (on the ground) that fall on a roof. */
function hatch(pen, fit, s, gap) {
  const corners = [[s.uL, s.backL, s.zTop[0]], [s.uR, s.backR, s.zTop[1]], [s.uR, s.frontR, s.zTop[2]], [s.uL, s.frontL, s.zTop[3]]];
  const sums = corners.map(([a, b]) => a + b);
  for (let k = Math.ceil(Math.min(...sums) / gap); k * gap < Math.max(...sums); k++) {
    const hits = [];
    for (let i = 0; i < 4; i++) {
      const a = sums[i] - k * gap, b = sums[(i + 1) % 4] - k * gap;
      if (a < 0 === b < 0) continue;
      const t = a / (a - b), p = corners[i], q = corners[(i + 1) % 4];
      hits.push(fit.at(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, p[2] + (q[2] - p[2]) * t));
    }
    if (hits.length >= 2) line(pen, hits[0], hits[1]);
  }
}

// A surveyed city takes a few times longer than plain boxes. While a control moves, and on the very first
// paint, the boxes are drawn; the surveyed model follows.
const plain = new WeakMap(), detailed = new WeakSet();
const boxes = (data) => plain.get(data) || plain.set(data, { ...data, model: undefined }).get(data);
/** Whether the full model of this data has been drawn before (or there is nothing slower than boxes). */
export const hasDetail = (data) => !data?.model || detailed.has(data);

/**
 * Draw the model into the map window. helpers: { setLine, glyph, face } for the legend and the label.
 * draft: walls and tops only, for the preview while a control is being moved.
 */
export function drawCity(pen, city, given, L, helpers, { draft = false } = {}) {
  const data = draft && given?.model ? boxes(given) : given;
  if (!draft && given) detailed.add(given);
  const style = CITY_STYLES[city.style], { map, u } = L;
  const rect = (x, y, w, h) => poly(pen, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
  rect(map.x - 1, map.y - 1, map.w + 2, map.h + 2); pen.fill(style.bg);
  if (!data) return word(pen, helpers, 'Loading buildings…', map.x + map.w / 2, map.y + map.h / 2, 3 * u, style.text, 0.5);
  // While a control is moved, shadows are kept if they are already known for this sun, and left out if not.
  const known = () => lit.get(frameWorld(data, frameOf(city, data)))?.key === sunKey(city);
  const scene = cityScene(draft && city.shadows && !known() ? { ...city, shadows: false } : city, data), fit = sheetFit(city, scene, map, u);
  const sun = scene.sun, accent = HIGHLIGHTS[city.highlight];
  const width = style.lineMm * u, seam = 0.03 * u;

  // The side of the block under the near edge.
  const rim = scene.rim;
  for (let i = 0; i < rim.length; i++) {
    const a = rim[i], b = rim[(i + 1) % rim.length];
    if (a[0] - b[0] <= 0) continue; // anticlockwise outline: the near side runs from right to left
    poly(pen, [fit.at(a[0], a[1], a[2]), fit.at(b[0], b[1], b[2]), fit.at(b[0], b[1], fit.bottom), fit.at(a[0], a[1], fit.bottom)]);
  }
  pen.fill(style.side);

  // Ground colours, lit and in shadow.
  const flatLight = sun.v[2];
  const tones = { ground: style.ground, green: style.green, water: style.water, road: style.road };
  const groundTone = (kind, top, shadowed) => {
    const base = tones[kind];
    if (kind === 'water') return shadowed ? mix(base, '#000000', 0.16) : base;
    const lean = lightOn(top, sun) - flatLight; // slopes towards the sun lighter, away darker
    const tilt = Math.sign(lean) * Math.max(0, Math.abs(lean) - 0.05); // not the noise of a level square
    const sloped = tilt > 0 ? mix(base, '#FFFFFF', tilt * 0.6) : mix(base, '#000000', -tilt * 0.6);
    if (!shadowed) return sloped;
    return kind === 'ground' ? style.shadow : mix(sloped, style.shadow, 0.65);
  };
  // The ground: everything of one colour in one path, layer over layer (land, what lies on it, shadows).
  const layer = () => {
    const by = new Map();
    return {
      add(color, rings, high) {
        if (!by.has(color)) by.set(color, []);
        for (const ring of rings) by.get(color).push(ring.map(([pu, d]) => fit.at(pu, d, high(pu, d))));
      },
      paint() {
        for (const [color, polys] of by) {
          for (const points of polys) poly(pen, points);
          pen.fill(color);
          if (draft) continue;
          for (const points of polys) poly(pen, points);
          pen.stroke(color, seam);
        }
      },
    };
  };
  const land = layer(), things = layer(), shadow = layer(), shadowOn = layer();
  for (const g of scene.ground) {
    land.add(groundTone('ground', g.top, false), g.rings, g.high);
    for (const [kind, rings] of g.over) things.add(groundTone(kind, g.top, false), rings, g.high);
    shadow.add(groundTone('ground', g.top, true), g.shade, g.high);
    for (const [kind, rings] of g.shadeOn) shadowOn.add(groundTone(kind, g.top, true), rings, g.high);
  }
  for (const l of [land, things, shadow, shadowOn]) l.paint();

  for (const s of scene.slices) {
    const onTop = (ring) => ring.map(([pu, d]) => fit.at(pu, d, s.high(pu, d)));
    if (!s.g) { // a steep slope in front of what was already drawn
      const { roof } = sliceFaces(fit, s), color = groundTone('ground', s.top, false);
      poly(pen, roof); pen.fill(color);
      continue;
    }
    const { roof, wall } = sliceFaces(fit, s);
    const chosen = s.g.id === city.selected, flat = s.src === HEIGHT_UNKNOWN;
    // The near wall faces the eye: its outward normal leans towards +d.
    const du = s.wall.u1 - s.wall.u0, dd = s.wall.d1 - s.wall.d0, len = Math.hypot(du, dd) || 1;
    const [su, sd] = scene.view.to(sun.x, sun.y);
    const facing = Math.max(0, (-dd / len) * su + (du / len) * sd) * Math.cos(sun.alt);
    const wallTone = (direct) => {
      const shade = 0.12 + 0.88 * direct;
      return chosen ? mix(mix(accent, '#000000', 0.45), accent, shade) : mix(style.dark, style.light, shade);
    };
    const roofTone = (direct) => {
      const shade = clamp(0.35 + 0.75 * direct, 0, 1);
      if (chosen) return mix(mix(accent, '#000000', 0.3), mix(accent, '#FFFFFF', 0.12), shade);
      return flat ? mix(style.dark, style.flat, 0.6 + shade * 0.5) : mix(style.dark, style.roof, shade);
    };
    const wallInk = wallTone(facing), roofInk = roofTone(lightOn(s.top, sun));
    const standing = wall && s.foot.some((p) => s.high(p[0], p[1]) - p[2] > 1);
    if (standing) {
      poly(pen, wall); pen.fill(wallInk);
      if (!draft) { poly(pen, wall); pen.stroke(wallInk, seam); }
      if (s.wallShade.length > 1 && facing > 0) {
        poly(pen, [...s.wallShade.map(([pu, d, , z]) => fit.at(pu, d, z)), ...[...s.wallShade].reverse().map(([pu, d, z]) => fit.at(pu, d, z))]);
        pen.fill(wallTone(0));
      }
    }
    poly(pen, roof); pen.fill(roofInk);
    if (draft) continue;
    poly(pen, roof); pen.stroke(roofInk, seam);
    if (s.shade.length) {
      for (const ring of s.shade) poly(pen, onTop(ring));
      pen.fill(roofTone(0));
    }
    if (city.marks && s.src === HEIGHT_FROM_LEVELS) { hatch(pen, fit, s, 40); pen.stroke(mix(roofInk, style.line, 0.45), 0.6 * width); }
    // Outline: the near and far edges of the top, the foot of the wall, and the corners.
    if (flat) { // no height data: a dashed outline
      for (const [a, b] of [[roof[0], roof[1]], [roof[3], roof[2]]]) {
        const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / u));
        for (let i = 0; i < n; i++) line(pen, [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n], [a[0] + ((b[0] - a[0]) * (i + 0.55)) / n, a[1] + ((b[1] - a[1]) * (i + 0.55)) / n]);
      }
    } else {
      line(pen, roof[0], roof[1]);
      line(pen, roof[3], roof[2]);
      if (standing) {
        s.foot.forEach(([pu, d, z], i) => { const p = fit.at(pu, d, z); if (i) pen.L(p[0], p[1]); else pen.M(p[0], p[1]); });
        if (Math.abs(s.uL - s.wall.u0) < 1e-6) line(pen, roof[3], wall[wall.length - 1]);
        if (Math.abs(s.uR - s.wall.u1) < 1e-6) line(pen, roof[2], wall[2]);
      }
    }
    pen.stroke(chosen ? mix(accent, '#000000', 0.55) : style.line, s.src === HEIGHT_SURVEYED ? width * 0.6 : width);
  }
  drawSelection(pen, city, scene, fit, L, helpers, style);
  if (city.legend) drawLegend(pen, city, given, L, helpers, style);
}

function word(pen, helpers, text, x, y, size, color, align = 0, max = Infinity) {
  const set = helpers.setLine(helpers.face, text, 0.02);
  const s = Math.min(size, set.width ? max / set.width : size), f = s / set.upm;
  for (const [dx, path] of set.run) helpers.glyph(pen, path, x - set.width * s * align + dx * f, y, f);
  if (set.run.length) pen.fill(color);
  return set.width * s;
}

/** How a building's height is known, in words. */
export function heightText(g) {
  if (g.h === null) return 'No height data';
  const m = `${Math.round(g.h * 10) / 10} m`;
  if (g.src === HEIGHT_SURVEYED) return `${m} above ground · surveyed 3D city model`;
  if (g.src === HEIGHT_MAPPED) return `${m} · height from OpenStreetMap${g.roof === 'assumed' ? ', roof rise assumed' : ''}`;
  return `≈ ${m} · estimated from floors × ${LEVEL_M} m`;
}

/** The chosen building's name and height, tied to its highest top by a leader. */
function drawSelection(pen, city, scene, fit, L, helpers, style) {
  const mine = scene.slices.filter((s) => s.g?.id === city.selected);
  if (!mine.length) return;
  const { map, u } = L, g = mine[0].g;
  const high = (s) => Math.max(...s.zTop);
  const top = mine.reduce((a, b) => (high(b) > high(a) || (high(b) === high(a) && b.uR - b.uL > a.uR - a.uL) ? b : a));
  const pu = (top.uL + top.uR) / 2, d = (top.backL + top.backR + top.frontL + top.frontR) / 4;
  const [px, py] = fit.at(pu, d, top.high(pu, d));
  const lines = [[g.name || 'Building without a name', 2.1 * u], [heightText(g), 1.4 * u]];
  const widths = lines.map(([text, size]) => helpers.setLine(helpers.face, text, 0.02).width * size);
  const max = map.w * 0.6, w = Math.min(max, Math.max(...widths)) + 2.4 * u, h = 6.2 * u;
  const x = clamp(px - w / 2, map.x + 2 * u, map.x + map.w - 2 * u - w);
  const y = py - h - 5 * u >= map.y + 2 * u ? py - h - 5 * u : py + 5 * u;
  line(pen, [px, py], [clamp(px, x, x + w), y > py ? y : y + h]);
  pen.stroke(style.bg, 0.7 * u);
  line(pen, [px, py], [clamp(px, x, x + w), y > py ? y : y + h]);
  pen.stroke(style.text, 0.24 * u);
  const box = () => poly(pen, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
  box(); pen.fill(style.bg);
  box(); pen.stroke(style.text, 0.14 * u);
  word(pen, helpers, lines[0][0], x + 1.2 * u, y + 2.7 * u, lines[0][1], style.text, 0, max);
  word(pen, helpers, lines[1][0], x + 1.2 * u, y + 5.0 * u, lines[1][1], style.text, 0, max);
}

/** What the drawing shows and what it assumes, at the foot of the map. */
function drawLegend(pen, city, data, L, helpers, style) {
  const { map, u } = L, st = cityStats(city, data);
  const keys = [
    ...(st.surveyed ? [[style.roof, false, `${st.surveyed} surveyed 3D model`]] : []),
    [style.roof, false, `${st.mapped} OSM height`],
    [style.roof, true, `${st.levels} estimated: floors × ${LEVEL_M} m`],
    [style.flat, false, `${st.unknown} no data: flat`],
  ];
  const size = 1.3 * u, box = 1.4 * u;
  const note = st.terrain ? (st.surveyed ? 'Measured ground and roofs' : 'Measured ground') : 'No terrain data: level ground';
  const widths = keys.map(([, , text]) => helpers.setLine(helpers.face, text, 0.02).width * size + box + 2.4 * u);
  const total = widths.reduce((a, b) => a + b, 0) + helpers.setLine(helpers.face, note, 0.02).width * size;
  const k = Math.min(1, (map.w - 4 * u) / total);
  let x = map.x + (map.w - total * k) / 2;
  const y = map.y + map.h - 2 * u;
  poly(pen, [[x - u, y - 2 * u], [x + total * k + u, y - 2 * u], [x + total * k + u, y + 1.1 * u], [x - u, y + 1.1 * u]]);
  pen.fill(style.bg);
  keys.forEach(([fill, striped, text], i) => {
    const sw = () => poly(pen, [[x, y - box * k], [x + box * k, y - box * k], [x + box * k, y], [x, y]]);
    sw(); pen.fill(fill);
    if (striped && city.marks) { line(pen, [x, y - box * k * 0.5], [x + box * k * 0.5, y - box * k]); line(pen, [x, y], [x + box * k, y - box * k]); line(pen, [x + box * k * 0.5, y], [x + box * k, y - box * k * 0.5]); pen.stroke(style.line, 0.08 * u); }
    sw(); pen.stroke(style.line, 0.1 * u);
    word(pen, helpers, text, x + (box + 0.6 * u) * k, y - 0.2 * u * k, size * k, style.text);
    x += widths[i] * k;
  });
  word(pen, helpers, note, x, y - 0.2 * u * k, size * k, style.text);
}

/* ---------- picking ---------- */

const inside = (points, x, y) => {
  let hit = false;
  for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
    const [ax, ay] = points[i], [bx, by] = points[j];
    if ((ay > y) !== (by > y) && x < ax + ((bx - ax) * (y - ay)) / (by - ay)) hit = !hit;
  }
  return hit;
};

/** The building seen at a spot of the sheet (mm): the one painted there last. '' when ground or nothing is. */
export function pickBuilding(city, data, L, x, y) {
  const scene = cityScene(city, data), fit = sheetFit(city, scene, L.map, L.u);
  for (let i = scene.slices.length - 1; i >= 0; i--) {
    const s = scene.slices[i], { roof, wall } = sliceFaces(fit, s);
    if (inside(roof, x, y) || (wall && inside(wall, x, y))) return s.g?.id ?? '';
  }
  return '';
}
