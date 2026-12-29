// SPDX-License-Identifier: MIT
// P15 City Art: OpenStreetMap buildings drawn as an axonometric model. Pure geometry, shared by the
// preview, PNG, SVG, PDF, Print PDF, UHD and by picking a building with the pointer.
//
// Hidden surfaces: overlapping volumes are first cut so that footprints do not overlap, then every
// footprint is split, as seen from the current angle, into slices that are trapezoids. Such convex
// pieces have a clear front-to-back order on the ground, and since the eye looks from above and the
// pieces stand on one ground, that order is also the order to paint them in.
import { union, difference, intersect, area, FillRule } from '../maps/vendor/clipper2.js';
import { HEIGHT_MAPPED, HEIGHT_FROM_LEVELS, HEIGHT_UNKNOWN, LEVEL_M, MIN_RADIUS, MAX_RADIUS, packagedData, validateData, CITY_FRAMES } from './city-data.js';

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
export const FLAT_M = 0.6; // a footprint without any height data is drawn as a flat slab this thick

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

/* ---------- preparing the data ---------- */

const toPath = (ring) => { const p = []; for (let i = 0; i < ring.length; i += 2) p.push({ x: ring[i], y: ring[i + 1] }); return p; };
const boundsOf = (paths) => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const path of paths) for (const { x, y } of path) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
};
const sizeOf = (paths) => Math.abs(paths.reduce((n, p) => n + area(p), 0));
const meet = (a, b) => a[0] < b[2] && b[0] < a[2] && a[1] < b[3] && b[1] < a[3];

function grid(cell = 600) {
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

const prepared = new WeakMap();

/**
 * Buildings ready to draw: pieces with footprints that do not overlap (lengths in decimetres), and one
 * group per building. Parts replace the outline they belong to; what an outline has outside its parts is
 * kept at the outline's height and noted as an approximation.
 */
export function prepare(data) {
  if (prepared.has(data)) return prepared.get(data);
  const items = data.b.map(([id, part, h, src, min, name, rings]) => {
    const paths = union(rings.map(toPath), FillRule.EvenOdd);
    return { id, part, h, src, min, name, paths, box: boundsOf(paths), size: sizeOf(paths) };
  }).filter((it) => it.size > 0);

  const outlines = grid(), groups = new Map(), pieces = [];
  for (const it of items) if (!it.part) outlines.add(it);
  const partsOf = new Map();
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
      groups.set(owner.id, { id: owner.id, name: owner.name, h: null, src: HEIGHT_UNKNOWN, parts: 0, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, box: owner.box, rest: false });
    }
    return groups.get(owner.id);
  };
  const piece = (it, paths, extra = {}) => {
    const g = group(it);
    pieces.push({ g, z0: it.min / 10, z1: it.h === null ? FLAT_M : it.h / 10, src: it.src, paths, box: boundsOf(paths), ...extra });
  };
  for (const it of items) {
    if (it.part) {
      // A part without a height says nothing the outline does not say better.
      if (it.h === null && it.owner && it.owner.h !== null) continue;
      piece(it, it.paths);
      group(it).parts++;
      continue;
    }
    const parts = (partsOf.get(it) || []).filter((p) => p.h !== null || it.h === null);
    if (!parts.length) { piece(it, it.paths); continue; }
    const rest = difference(it.paths, union(parts.flatMap((p) => p.paths), FillRule.NonZero), FillRule.NonZero);
    if (sizeOf(rest) > 0.08 * it.size) { piece(it, rest, { rest: true }); group(it).rest = true; }
    else group(it);
    const g = group(it);
    g.name ||= parts.find((p) => p.name)?.name || '';
  }
  // A building's height is that of its highest piece, with the source of that figure.
  for (const p of pieces) {
    if (p.src !== HEIGHT_UNKNOWN && (p.g.h === null || p.z1 > p.g.h)) { p.g.h = p.z1; p.g.src = p.src; }
  }

  // Cut the lower volumes where higher ones stand in them, so that footprints no longer overlap.
  const placed = grid();
  const order = pieces.map((p, i) => ({ p, i })).sort((a, b) => b.p.z1 - a.p.z1 || a.p.z0 - b.p.z0 || a.i - b.i);
  const solid = [];
  for (const { p } of order) {
    const taller = placed.near(p.box).filter((q) => q.z0 <= p.z0);
    if (taller.length) {
      p.paths = difference(p.paths, union(taller.flatMap((q) => q.paths), FillRule.NonZero), FillRule.NonZero);
      if (sizeOf(p.paths) < 100) continue; // under 1 m²
      p.box = boundsOf(p.paths);
    }
    placed.add(p);
    solid.push(p);
  }
  const out = { pieces: solid, groups };
  prepared.set(data, out);
  return out;
}

/** What the frame holds, for the panel and the legend: counts of buildings by the source of their height. */
export function cityStats(city, data) {
  const { groups } = prepare(data), frame = frameOf(city, data), counts = [0, 0, 0];
  let parts = 0, total = 0;
  for (const g of groups.values()) {
    if (!inFrame(frame, g)) continue;
    counts[g.src]++; parts += g.parts; total++;
  }
  return { total, parts, mapped: counts[HEIGHT_MAPPED], levels: counts[HEIGHT_FROM_LEVELS], unknown: counts[HEIGHT_UNKNOWN] };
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
/** The frame's outline around (0, 0), decimetres. */
const outline = (f) => (f.shape === 'square' ? [[-f.r, -f.r], [f.r, -f.r], [f.r, f.r], [-f.r, f.r]] : circle(f.r));

/** A line cut to the frame, as pieces. */
function clipLine(points, f) {
  const corners = outline({ ...f, r: f.r }), out = [];
  let piece = null;
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1], dx = points[i][0] - ax, dy = points[i][1] - ay;
    let t0 = 0, t1 = 1;
    for (let k = 0; k < corners.length && t0 < t1; k++) { // inside a convex outline
      const [px, py] = corners[k], [qx, qy] = corners[(k + 1) % corners.length];
      const nx = py - qy, ny = qx - px, at = nx * (ax - px) + ny * (ay - py), go = nx * dx + ny * dy;
      if (Math.abs(go) < 1e-12) { if (at < 0) t0 = 2; continue; }
      const t = -at / go;
      if (go > 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    }
    if (t0 >= t1) { piece = null; continue; }
    const a = [ax + dx * t0, ay + dy * t0], b = [ax + dx * t1, ay + dy * t1];
    if (piece && t0 === 0) piece.push(b);
    else out.push(piece = [a, b]);
    if (t1 < 1) piece = null;
  }
  return out;
}

const scenes = new WeakMap(); // prepared: the last few views of it

/**
 * Everything of one view, in view coordinates (decimetres): slices in painting order and the ground.
 * Kept for the views seen last, since preview, pointer and exports ask for the same one.
 */
export function cityScene(city, data) {
  const base = prepare(data), frame = frameOf(city, data);
  const key = [city.yaw, frame.x.toFixed(1), frame.y.toFixed(1), frame.r, frame.shape].join(' ');
  if (!scenes.has(base)) scenes.set(base, new Map());
  const kept = scenes.get(base);
  if (kept.has(key)) return kept.get(key);
  const view = viewOf(city.yaw);
  const local = (path) => path.map(({ x, y }) => [x - frame.x, y - frame.y]);
  const turned = (ring) => ring.map(([x, y]) => view.to(x, y));

  const list = [], footprints = [];
  for (const p of base.pieces) {
    if (!inFrame(frame, p.g)) continue;
    const rings = p.paths.map((path) => turned(local(path)));
    footprints.push({ rings: p.paths.map(local), z0: p.z0, z1: p.z1, flat: p.src === HEIGHT_UNKNOWN });
    for (const s of slices(rings)) list.push(Object.assign(s, { g: p.g, z0: p.z0, z1: p.z1, src: p.src }));
  }

  const clip = [outline(frame).map(([x, y]) => ({ x: Math.round(x), y: Math.round(y) }))];
  const areas = (groups) => groups.flatMap((rings) => {
    const paths = rings.map((r) => toPath(r).map(({ x, y }) => ({ x: Math.round(x - frame.x), y: Math.round(y - frame.y) })));
    return intersect(union(paths, FillRule.EvenOdd), clip, FillRule.NonZero).map((path) => turned(path.map(({ x, y }) => [x, y])));
  });
  const roads = [];
  for (const [cls, line] of data.roads) {
    const points = [];
    for (let i = 0; i < line.length; i += 2) points.push([line[i] - frame.x, line[i + 1] - frame.y]);
    for (const piece of clipLine(points, frame)) roads.push({ cls, points: turned(piece) });
  }
  const scene = {
    frame, slices: paintOrder(list), footprints, roads, green: areas(data.green), water: areas(data.water),
    plinth: turned(outline(frame)), view, base,
  };
  kept.set(key, scene);
  if (kept.size > 4) kept.delete(kept.keys().next().value);
  return scene;
}

/* ---------- onto the sheet ---------- */

/** Scale and shift that hold the whole model, roofs included, inside the map window. */
export function sheetFit(city, scene, map, u) {
  const sin = Math.sin((city.pitch * Math.PI) / 180), cos = Math.cos((city.pitch * Math.PI) / 180);
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  const see = (pu, d, z) => {
    const y = d * sin - z * 10 * cos;
    if (pu < x0) x0 = pu; if (pu > x1) x1 = pu; if (y < y0) y0 = y; if (y > y1) y1 = y;
  };
  for (const [pu, d] of scene.plinth) { see(pu, d, 0); see(pu, d, -plinthM(city)); }
  for (const s of scene.slices) { see(s.uL, s.backL, s.z1); see(s.uR, s.backR, s.z1); see(s.uL, s.frontL, 0); see(s.uR, s.frontR, 0); see(s.uL, s.frontL, s.z1); see(s.uR, s.frontR, s.z1); }
  const room = { x: map.x + 3 * u, y: map.y + 3 * u, w: map.w - 6 * u, h: map.h - (city.legend ? 9 : 6) * u };
  const s = Math.min(room.w / (x1 - x0), room.h / (y1 - y0));
  const ox = room.x + room.w / 2 - ((x0 + x1) / 2) * s, oy = room.y + room.h / 2 - ((y0 + y1) / 2) * s;
  return { s, sin, cos, at: (pu, d, z = 0) => [ox + pu * s, oy + (d * sin - z * 10 * cos) * s], ox, oy };
}
const plinthM = (city) => (city.style === 'model' ? Math.max(3, city.radius * 0.035) : 0);

const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16));
export const mix = (a, b, t) => {
  const p = hex(a), q = hex(b);
  return `#${p.map((v, i) => Math.round((v + (q[i] - v) * clamp(t, 0, 1)) / 3) * 3).map((v) => Math.min(255, v).toString(16).padStart(2, '0')).join('')}`;
};

const poly = (pen, points) => { points.forEach(([x, y], i) => { if (i) pen.L(x, y); else pen.M(x, y); }); pen.Z(); };
const line = (pen, a, b) => { pen.M(a[0], a[1]); pen.L(b[0], b[1]); };

/** The wall and roof of one slice as polygons on the sheet. */
export function sliceFaces(fit, s) {
  const roof = [fit.at(s.uL, s.backL, s.z1), fit.at(s.uR, s.backR, s.z1), fit.at(s.uR, s.frontR, s.z1), fit.at(s.uL, s.frontL, s.z1)];
  const wall = [roof[3], roof[2], fit.at(s.uR, s.frontR, s.z0), fit.at(s.uL, s.frontL, s.z0)];
  return { roof, wall };
}

/** Parts of the lines u + d = k × gap (on the ground) that fall on a roof. */
function hatch(pen, fit, s, gap) {
  const corners = [[s.uL, s.backL], [s.uR, s.backR], [s.uR, s.frontR], [s.uL, s.frontL]];
  const sums = corners.map(([a, b]) => a + b);
  for (let k = Math.ceil(Math.min(...sums) / gap); k * gap < Math.max(...sums); k++) {
    const hits = [];
    for (let i = 0; i < 4; i++) {
      const a = sums[i] - k * gap, b = sums[(i + 1) % 4] - k * gap;
      if (a < 0 === b < 0) continue;
      const t = a / (a - b), [p, q] = [corners[i], corners[(i + 1) % 4]];
      hits.push(fit.at(p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t, s.z1));
    }
    if (hits.length >= 2) line(pen, hits[0], hits[1]);
  }
}

const shadows = new WeakMap(); // frame and sun: the shadows last made, in ground coordinates

/** Where the buildings shade the ground: each wall swept away from the sun, joined, cut to the frame.
 *  Turning the view does not move them, so they are joined once and only turned afterwards. */
export function shadowPaths(city, scene) {
  const key = `${city.sunAz} ${city.sunAlt} ${scene.frame.x.toFixed(1)} ${scene.frame.y.toFixed(1)} ${scene.frame.r} ${scene.frame.shape}`;
  let had = shadows.get(scene.base);
  if (had?.key !== key) shadows.set(scene.base, (had = { key, ground: joinShadows(city, scene) }));
  return had.ground.map((path) => path.map(({ x, y }) => scene.view.to(x, y)));
}

function joinShadows(city, scene) {
  const a = (city.sunAz * Math.PI) / 180, long = 1 / Math.tan((city.sunAlt * Math.PI) / 180);
  const ox = -Math.sin(a) * long * 10, oy = -Math.cos(a) * long * 10; // per metre of height, decimetres
  const quads = [];
  for (const f of scene.footprints) {
    if (f.flat) continue;
    const h = Math.min(f.z1, 250);
    for (const ring of f.rings) {
      for (let i = 0; i < ring.length; i++) {
        const [px, py] = ring[i], [qx, qy] = ring[(i + 1) % ring.length];
        const q = [{ x: px, y: py }, { x: qx, y: qy }, { x: qx + ox * h, y: qy + oy * h }, { x: px + ox * h, y: py + oy * h }]
          .map(({ x, y }) => ({ x: Math.round(x), y: Math.round(y) }));
        const turn = area(q);
        if (Math.abs(turn) > 10) quads.push(turn > 0 ? q : q.reverse());
      }
    }
  }
  const clip = [outline(scene.frame).map(([x, y]) => ({ x: Math.round(x), y: Math.round(y) }))];
  return quads.length ? intersect(union(quads, FillRule.NonZero), clip, FillRule.NonZero) : [];
}

const ROAD_M = [14, 10, 7, 3.5];

/** Draw the model into the map window. helpers: { setLine, glyph, face } for the legend and the label.
 *  draft: walls and roofs only, for the preview while a control is being moved. */
export function drawCity(pen, city, data, L, helpers, { draft = false } = {}) {
  const style = CITY_STYLES[city.style], { map, u } = L;
  const rect = (x, y, w, h) => poly(pen, [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]);
  rect(map.x - 1, map.y - 1, map.w + 2, map.h + 2); pen.fill(style.bg);
  if (!data) return word(pen, helpers, 'Loading buildings…', map.x + map.w / 2, map.y + map.h / 2, 3 * u, style.text, 0.5);
  const scene = cityScene(city, data), fit = sheetFit(city, scene, map, u);
  const on = (ring, z = 0) => ring.map(([pu, d]) => fit.at(pu, d, z));

  // Ground: the plinth of the model, then green, water, streets and shadows.
  const depth = plinthM(city);
  if (depth) { poly(pen, on(scene.plinth, -depth)); pen.fill(mix(style.side, '#000000', 0.18)); }
  if (depth) {
    scene.plinth.forEach((p, i) => {
      const q = scene.plinth[(i + 1) % scene.plinth.length];
      poly(pen, [fit.at(p[0], p[1], 0), fit.at(q[0], q[1], 0), fit.at(q[0], q[1], -depth), fit.at(p[0], p[1], -depth)]);
    });
    pen.fill(style.side);
  }
  poly(pen, on(scene.plinth)); pen.fill(style.ground);
  for (const [rings, color] of [[scene.green, style.green], [scene.water, style.water]]) {
    for (const ring of rings) poly(pen, on(ring));
    if (rings.length) pen.fill(color, true);
  }
  for (let cls = 3; cls >= 0; cls--) {
    let any = false;
    for (const road of scene.roads) {
      if (road.cls !== cls) continue;
      on(road.points).forEach(([x, y], i) => { if (i) pen.L(x, y); else pen.M(x, y); });
      any = true;
    }
    if (any) pen.stroke(style.road, Math.max(0.15, ROAD_M[cls] * 10 * fit.s * 0.8));
  }
  if (city.shadows && !draft) {
    const paths = shadowPaths(city, scene);
    for (const path of paths) poly(pen, on(path));
    if (paths.length) pen.fill(style.shadow);
  }

  // Buildings, far to near. The sun is given from north, clockwise.
  const sunA = (city.sunAz * Math.PI) / 180, alt = (city.sunAlt * Math.PI) / 180;
  const [su, sd] = scene.view.to(Math.sin(sunA), Math.cos(sunA));
  const accent = HIGHLIGHTS[city.highlight];
  const roofLight = clamp(0.35 + 0.75 * Math.sin(alt), 0, 1);
  const width = style.lineMm * u, seam = 0.03 * u;
  for (const s of scene.slices) {
    const { roof, wall } = sliceFaces(fit, s);
    const chosen = s.g.id === city.selected, flat = s.src === HEIGHT_UNKNOWN;
    // The near wall faces the eye: its outward normal leans towards +d.
    const du = s.wall.u1 - s.wall.u0, dd = s.wall.d1 - s.wall.d0, len = Math.hypot(du, dd) || 1;
    const facing = Math.max(0, (-dd / len) * su + (du / len) * sd) * Math.cos(alt);
    const shade = 0.12 + 0.88 * facing;
    const wallInk = chosen ? mix(mix(accent, '#000000', 0.45), accent, shade) : mix(style.dark, style.light, shade);
    const roofInk = chosen ? mix(accent, '#FFFFFF', 0.12) : flat ? style.flat : mix(style.dark, style.roof, roofLight);
    poly(pen, wall); pen.fill(wallInk);
    if (!draft) { poly(pen, wall); pen.stroke(wallInk, seam); }
    poly(pen, roof); pen.fill(roofInk);
    if (draft) continue;
    poly(pen, roof); pen.stroke(roofInk, seam);
    if (city.marks && s.src === HEIGHT_FROM_LEVELS) { hatch(pen, fit, s, 40); pen.stroke(mix(roofInk, style.line, 0.45), 0.6 * width); }
    // Outline: the near and far edges of the roof, the foot of the wall, and the corners.
    if (flat) { // no height data: a dashed outline
      for (const [a, b] of [[roof[0], roof[1]], [roof[3], roof[2]]]) {
        const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / u));
        for (let i = 0; i < n; i++) line(pen, [a[0] + ((b[0] - a[0]) * i) / n, a[1] + ((b[1] - a[1]) * i) / n], [a[0] + ((b[0] - a[0]) * (i + 0.55)) / n, a[1] + ((b[1] - a[1]) * (i + 0.55)) / n]);
      }
    } else {
      line(pen, roof[0], roof[1]);
      line(pen, roof[3], roof[2]);
      line(pen, wall[3], wall[2]);
      if (Math.abs(s.uL - s.wall.u0) < 1e-6) line(pen, roof[3], wall[3]);
      if (Math.abs(s.uR - s.wall.u1) < 1e-6) line(pen, roof[2], wall[2]);
    }
    pen.stroke(chosen ? mix(accent, '#000000', 0.55) : style.line, width);
  }
  drawSelection(pen, city, scene, fit, L, helpers, style);
  if (city.legend) drawLegend(pen, city, data, L, helpers, style);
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
  return g.src === HEIGHT_MAPPED ? `${m} · height from OpenStreetMap` : `≈ ${m} · estimated from ${Math.round(g.h / LEVEL_M)} floors × ${LEVEL_M} m`;
}

/** The chosen building's name and height, tied to its highest roof by a leader. */
function drawSelection(pen, city, scene, fit, L, helpers, style) {
  const mine = scene.slices.filter((s) => s.g.id === city.selected);
  if (!mine.length) return;
  const { map, u } = L, g = mine[0].g;
  const top = mine.reduce((a, b) => (b.z1 > a.z1 || (b.z1 === a.z1 && b.uR - b.uL > a.uR - a.uL) ? b : a));
  const [px, py] = fit.at((top.uL + top.uR) / 2, (top.backL + top.backR + top.frontL + top.frontR) / 4, top.z1);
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
    [style.roof, false, `${st.mapped} height from data`],
    [style.roof, true, `${st.levels} estimated: floors × ${LEVEL_M} m`],
    [style.flat, false, `${st.unknown} no data: drawn flat`],
  ];
  const size = 1.35 * u, box = 1.5 * u, note = 'Flat roofs · terrain not modelled';
  const widths = keys.map(([, , text]) => helpers.setLine(helpers.face, text, 0.02).width * size + box + 2.6 * u);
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

/** The building seen at a spot of the sheet (mm): the one painted there last. '' when none is. */
export function pickBuilding(city, data, L, x, y) {
  const scene = cityScene(city, data), fit = sheetFit(city, scene, L.map, L.u);
  for (let i = scene.slices.length - 1; i >= 0; i--) {
    const s = scene.slices[i], { roof, wall } = sliceFaces(fit, s);
    if (inside(roof, x, y) || inside(wall, x, y)) return s.g.id;
  }
  return '';
}
