// SPDX-License-Identifier: MIT
// Points standing on the 3D terrain (summits, My Places, travel stops, the story marker, the centre dot)
// and their labels. Every label is tied to its point by a leader line, lies wholly inside the map and
// covers no other label, point or leader. A point the terrain hides keeps its place, drawn as an outline.
// Layout is pure geometry, shared by preview, PNG, SVG, PDF, Print PDF and UHD.
import { PLACE_SIZES, traceIcon, validatePlaces } from './places.js';
import { traceShape, traceShapeDetail, validateStory } from './story.js';
import { TRAVEL_TYPES, validateTravel } from './travel-story.js';

/* ---------- geometry ---------- */

const overlaps = (a, b, pad) => a.x < b.x + b.w + pad && b.x < a.x + a.w + pad && a.y < b.y + b.h + pad && b.y < a.y + a.h + pad;
const touches = (rect, c, pad) => Math.hypot(c.x - Math.max(rect.x, Math.min(rect.x + rect.w, c.x)), c.y - Math.max(rect.y, Math.min(rect.y + rect.h, c.y))) < c.r + pad;

/** Does the segment a→b pass through the rectangle? (Liang–Barsky) */
export function crossesRect(a, b, r) {
  let t0 = 0, t1 = 1;
  const dx = b.x - a.x, dy = b.y - a.y;
  for (const [p, q] of [[-dx, a.x - r.x], [dx, r.x + r.w - a.x], [-dy, a.y - r.y], [dy, r.y + r.h - a.y]]) {
    if (p === 0) { if (q <= 0) return false; continue; }
    const t = q / p;
    if (p < 0) t0 = Math.max(t0, t); else t1 = Math.min(t1, t);
    if (t0 >= t1) return false;
  }
  return true;
}

export function crossesSegment(a, b, c, d) {
  const side = (p, q, r) => Math.sign((q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x));
  return side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0;
}

const toSegment = (c, a, b) => {
  const dx = b.x - a.x, dy = b.y - a.y, len = dx * dx + dy * dy;
  const t = len ? Math.max(0, Math.min(1, ((c.x - a.x) * dx + (c.y - a.y) * dy) / len)) : 0;
  return Math.hypot(c.x - a.x - t * dx, c.y - a.y - t * dy);
};

/** The leader of a label box: from the edge of its symbol to the nearest point of the box. */
function leaderOf(point, box) {
  const x = Math.max(box.x, Math.min(box.x + box.w, point.x)), y = Math.max(box.y, Math.min(box.y + box.h, point.y));
  const d = Math.hypot(x - point.x, y - point.y) || 1, from = Math.min(point.r, d);
  return { a: { x: point.x + ((x - point.x) / d) * from, y: point.y + ((y - point.y) / d) * from }, b: { x, y } };
}

const DIRECTIONS = [-90, 0, 180, 90, -45, -135, 45, 135, -67.5, -112.5, -22.5, -157.5, 22.5, 157.5, 67.5, 112.5]
  .map((deg) => [Math.cos((deg * Math.PI) / 180), Math.sin((deg * Math.PI) / 180)]);

/**
 * Place a label for every point that wants one. points: { x, y, r, w?, h? } (no w: a symbol only).
 * Points come in order of importance. map: the window; reserved: rectangles already taken; soft: [x, y]
 * spots better left uncovered (the track). Returns, by index, { x, y, w, h, leader } or null when a
 * point has no label or there is no free room for it.
 */
export function layoutCallouts(points, map, options = {}) {
  // Points that found no room are tried first on the next round, before the space around them fills.
  let order = points.map((_, i) => i), best = null;
  for (let round = 0; round < 12; round++) {
    // In the last rounds, rather than lose a label, a leader may pass over another point's symbol.
    const out = placeInOrder(points, order, map, { ...options, over: round >= 8 });
    const left = order.filter((i) => points[i].w && !out[i]);
    if (!best || left.length < best.left) best = { out, left: left.length };
    if (!left.length) break;
    order = [...left, ...order.filter((i) => !left.includes(i))];
  }
  return best.out;
}

function placeInOrder(points, order, map, { reserved = [], soft = [], u = 3, over = false }) {
  const inset = 1.2 * u, taken = [], leaders = [], out = points.map(() => null);
  const inside = (r) => r.x >= map.x + inset && r.y >= map.y + inset && r.x + r.w <= map.x + map.w - inset && r.y + r.h <= map.y + map.h - inset;
  const free = (box, i) => inside(box)
    && !reserved.some((r) => overlaps(box, r, 0.6 * u))
    && !taken.some((r) => overlaps(box, r, 0.6 * u))
    && !points.some((p) => touches(box, p, 0.4 * u))
    && !leaders.some((l) => crossesRect(l.a, l.b, box));
  // A leader must not run through a label, another point or another leader. Points that share the spot
  // of this one cannot be avoided.
  const clear = (l, i) => !taken.some((r) => crossesRect(l.a, l.b, r))
    && !reserved.some((r) => crossesRect(l.a, l.b, r))
    && !leaders.some((m) => crossesSegment(l.a, l.b, m.a, m.b))
    && (over || !points.some((p, j) => j !== i && Math.hypot(p.x - points[i].x, p.y - points[i].y) > p.r + points[i].r && toSegment(p, l.a, l.b) < p.r));
  const cost = (box, l) => Math.hypot(l.b.x - l.a.x, l.b.y - l.a.y)
    + soft.reduce((n, [x, y]) => n + (x > box.x - u && x < box.x + box.w + u && y > box.y - u && y < box.y + box.h + u ? 0.12 * u : 0), 0);

  for (const i of order) {
    const p = points[i];
    if (!p.w) continue;
    let best = null;
    const consider = (box) => {
      if (!free(box, i)) return;
      const l = leaderOf(p, box);
      if (!clear(l, i)) return;
      const c = cost(box, l);
      if (!best || c < best.c) best = { box, l, c };
    };
    for (const gap of [1.6, 3.5, 6, 9, 13, 18, 24]) {
      if (best && best.c < (gap - 2) * u) break; // nothing farther out can beat it
      for (const [dx, dy] of DIRECTIONS) {
        // the box's near side or corner sits `gap` from the symbol in this direction
        const cx = p.x + dx * (p.r + gap * u), cy = p.y + dy * (p.r + gap * u);
        consider({ x: cx - p.w * (1 - dx) / 2, y: cy - p.h * (1 - dy) / 2, w: p.w, h: p.h });
      }
    }
    if (!best) { // anywhere on the map that is free, nearest first
      for (let y = map.y + inset; y <= map.y + map.h - inset - p.h; y += 2 * u) {
        for (let x = map.x + inset; x <= map.x + map.w - inset - p.w; x += 2 * u) consider({ x, y, w: p.w, h: p.h });
      }
    }
    if (!best) continue;
    taken.push(best.box);
    leaders.push(best.l);
    out[i] = { ...best.box, leader: [best.l.a.x, best.l.a.y, best.l.b.x, best.l.b.y] };
  }
  return out;
}

/* ---------- symbols ---------- */

function disc(pen, x, y, r) {
  const n = 12, R = r / Math.cos(Math.PI / n);
  pen.M(x + r, y);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / n, b = ((i + 1) * 2 * Math.PI) / n;
    pen.Q(x + R * Math.cos(a), y + R * Math.sin(a), x + r * Math.cos(b), y + r * Math.sin(b));
  }
  pen.Z();
}

/** The P14.1 convention for a hidden point: the shape's outline, on a paper halo. */
function outline(pen, trace, color, bg, u) {
  trace(); pen.stroke(bg, 0.85 * u);
  trace(); pen.stroke(color, 0.34 * u);
}

function word(pen, helpers, set, size, x, baseline, color) {
  const f = size / set.upm;
  for (const [dx, path] of set.run) helpers.glyph(pen, path, x + dx * f, baseline, f);
  if (set.run.length) pen.fill(color);
}

/** Lines of lettering as a label: { w, h, draw(x, y) }. Too wide a line is set smaller, never cut. */
function label(helpers, lines, u, max) {
  const set = lines.filter(([text]) => text).map(([text, size, track]) => {
    const s = helpers.setLine(helpers.face, text, track);
    return { s, size: Math.min(size * u, s.width ? (max - 2.4 * u) / s.width : size * u) };
  }).filter((l) => l.s.run.length);
  if (!set.length) return null;
  return {
    w: Math.max(...set.map((l) => l.s.width * l.size)) + 2.4 * u,
    h: set.reduce((n, l) => n + l.size * 1.3, 0) + 1.1 * u,
    draw(pen, x, y, color) {
      let top = y + 0.55 * u;
      for (const l of set) {
        word(pen, helpers, l.s, l.size, x + 1.2 * u, top + l.size * 0.98, color);
        top += l.size * 1.3;
      }
    },
  };
}

/** Everything that stands on the terrain, most personal first. project: (lat, lon) → { x, y, visible }. */
export function terrainPoints({ state, project, peaks = [], centre = null, T, bg, helpers, u, max }) {
  const points = [];
  const add = (at, spec) => {
    const q = at && project(at.lat, at.lon);
    if (q) points.push({ ...spec, lat: at.lat, lon: at.lon, x: q.x, y: q.y, visible: q.visible });
  };

  const story = validateStory(state.story, { strict: false });
  if (story) {
    const s = 2.6 * u, pin = story.shape === 'pin';
    add(story, {
      kind: 'story', r: 1.3 * s,
      // The pin's tip is its point; the other shapes are centred on it.
      centre: pin ? [0, -1.1 * s] : [0, 0],
      symbol(pen, p) {
        if (!p.visible) return outline(pen, () => traceShape(pen, story.shape, p.x, p.y, s), T.accent, bg, u);
        traceShape(pen, story.shape, p.x, p.y, s); pen.stroke(bg, 1.15 * u);
        traceShape(pen, story.shape, p.x, p.y, s); pen.fill(T.accent);
        traceShapeDetail(pen, story.shape, p.x, p.y, s, bg);
      },
    });
  }

  for (const pl of validatePlaces(state.places, { strict: false })) {
    const sz = (PLACE_SIZES[pl.size]?.scale || 1) * u, color = pl.color || T.accent;
    const r = pl.style === 'minimal' ? 1.5 * sz : 2.9 * sz;
    const tear = pl.style === 'pin' && pl.icon === 'pin', s = 2.35 * sz, lift = tear ? 0.92 * s : 0;
    add(pl, {
      kind: 'place', id: pl.id, r: pl.style === 'pin' ? 1.1 * s : r + 0.7 * u, centre: [0, -lift],
      symbol(pen, p) {
        const trace = pl.style === 'pin' ? () => traceIcon(pen, pl.icon, p.x, p.y - lift, s) : () => disc(pen, p.x, p.y, r);
        if (!p.visible) return outline(pen, trace, color, bg, u);
        if (pl.style === 'pin') {
          trace(); pen.stroke(bg, 1.05 * u); trace(); pen.fill(color);
          if (pl.icon === 'pin') { disc(pen, p.x, p.y - lift - 0.65 * sz, 0.58 * sz); pen.fill(bg); }
          if (pl.icon === 'ring') { disc(pen, p.x, p.y + 0.28 * sz, 0.72 * sz); pen.fill(bg); }
          return;
        }
        disc(pen, p.x, p.y, r + 0.7 * u); pen.fill(bg);
        trace(); pen.fill(color);
        if (pl.style === 'badge') {
          traceIcon(pen, pl.icon, p.x, p.y, r * 0.52); pen.fill(bg);
          if (pl.icon === 'ring') { disc(pen, p.x, p.y + 0.06 * r, r * 0.2); pen.fill(color); }
        }
      },
      label: label(helpers, [[pl.label, 1.95 * Math.max(0.88, sz / u), 0.01], [pl.date, 1.32 * Math.max(0.88, sz / u), 0.04]], u, max),
    });
  }

  const travel = validateTravel(state.travel, { strict: false });
  if (travel?.showStops) {
    const color = TRAVEL_TYPES[travel.type]?.accent || T.accent, r = 2.1 * u;
    for (const stop of travel.stops) {
      add(stop, {
        kind: 'stop', r: r + 0.6 * u,
        symbol(pen, p) {
          if (p.visible) { disc(pen, p.x, p.y, r + 0.6 * u); pen.fill(bg); disc(pen, p.x, p.y, r); pen.fill(color); }
          else outline(pen, () => disc(pen, p.x, p.y, r), color, bg, u);
          const n = helpers.setLine(helpers.face, String(stop.num), 0), size = 1.95 * u;
          word(pen, helpers, n, size, p.x - (n.width * size) / 2, p.y + size * 0.36, p.visible ? bg : color);
        },
        label: label(helpers, [[stop.label, 1.65, 0.01]], u, max),
      });
    }
  }

  for (const pk of peaks) {
    const coords = `${Math.abs(pk.lat).toFixed(2)}°${pk.lat >= 0 ? 'N' : 'S'} ${Math.abs(pk.lon).toFixed(2)}°${pk.lon >= 0 ? 'E' : 'W'}`;
    const s = 1.15 * u;
    add(pk, {
      kind: 'peak', r: 1.4 * s,
      symbol(pen, p) {
        const tri = (top, side, foot) => { pen.M(p.x, p.y - top); pen.L(p.x + side, p.y + foot); pen.L(p.x - side, p.y + foot); pen.Z(); };
        if (!p.visible) return outline(pen, () => tri(s, 0.85 * s, 0.55 * s), '#D93A1E', bg, u);
        tri(1.4 * s, 1.2 * s, 0.8 * s); pen.fill(bg);
        tri(s, 0.85 * s, 0.55 * s); pen.fill('#D93A1E');
      },
      label: label(helpers, [[pk.elev ? `${pk.name} · ${pk.elev} m` : pk.name, 2.0, 0.03], [coords, 1.3, 0.02]], u, max),
    });
  }

  if (centre) {
    add(centre, {
      kind: 'centre', r: 1.9 * u,
      symbol(pen, p) {
        if (!p.visible) return outline(pen, () => disc(pen, p.x, p.y, 1.3 * u), T.accent, bg, u);
        disc(pen, p.x, p.y, 1.9 * u); pen.fill(bg);
        disc(pen, p.x, p.y, 1.3 * u); pen.fill(T.accent);
      },
    });
  }
  return points;
}

/** Where the symbol of a point sits, for labels, leaders and the pointer. */
export const footprint = (p) => ({ x: p.x + (p.centre?.[0] || 0), y: p.y + (p.centre?.[1] || 0), r: p.r });

/**
 * Lay out and draw the points: leaders, then symbols, then labels on top of everything.
 * markers: the GPX start, finish and highest point, which labels keep off; drawMarkers() sets them over
 * the other symbols, so that a summit triangle cannot cover the highest point of the track.
 */
export function drawCallouts(pen, points, map, { markers = [], drawMarkers, reserved = [], soft = [], T, bg, ink, u }) {
  const items = [
    ...points.map((p) => ({ ...footprint(p), w: p.label?.w, h: p.label?.h })),
    ...markers.map((m) => ({ x: m.x, y: m.y, r: 1.75 * u })),
  ];
  const boxes = layoutCallouts(items, map, { reserved, soft, u });
  points.forEach((p, i) => {
    const b = boxes[i];
    if (!b) return;
    const [x0, y0, x1, y1] = b.leader, len = Math.hypot(x1 - x0, y1 - y0);
    // A leader to a hidden point is dashed.
    const dash = () => {
      const n = p.visible ? 1 : Math.max(2, Math.round(len / (1.3 * u)));
      for (let k = 0; k < n; k++) {
        const a = k / n, c = (k + (p.visible ? 1 : 0.55)) / n;
        pen.M(x0 + (x1 - x0) * a, y0 + (y1 - y0) * a); pen.L(x0 + (x1 - x0) * c, y0 + (y1 - y0) * c);
      }
    };
    dash(); pen.stroke(bg, 0.7 * u);
    dash(); pen.stroke(ink, 0.24 * u);
  });
  for (let i = points.length - 1; i >= 0; i--) points[i].symbol(pen, points[i]);
  drawMarkers?.();
  points.forEach((p, i) => {
    const b = boxes[i];
    if (!b) return;
    const rect = () => { pen.M(b.x, b.y); pen.L(b.x + b.w, b.y); pen.L(b.x + b.w, b.y + b.h); pen.L(b.x, b.y + b.h); pen.Z(); };
    rect(); pen.fill(bg);
    rect(); pen.stroke(ink, 0.12 * u);
    p.label.draw(pen, b.x, b.y, ink);
  });
  return boxes;
}
