// SPDX-License-Identifier: MIT
// P17.1 My Line: the composition. It stands in the window where other posters have their map; no street
// tiles are used. Pure module: only the pen it is given, and the poster's own data.
// The line badge and the vehicle drawings are this studio's own; no operator's logo or diagram is copied.
import { write, disc } from './rail.js';
import { geometry, between, boundsOf, lengthOf, dateText, metres, MODES } from './line.js';

const rect = (pen, x, y, w, h) => { pen.M(x, y); pen.L(x + w, y); pen.L(x + w, y + h); pen.L(x, y + h); pen.Z(); };
function rounded(pen, x, y, w, h, r) {
  pen.M(x + r, y); pen.L(x + w - r, y); pen.Q(x + w, y, x + w, y + r); pen.L(x + w, y + h - r); pen.Q(x + w, y + h, x + w - r, y + h);
  pen.L(x + r, y + h); pen.Q(x, y + h, x, y + h - r); pen.L(x, y + r); pen.Q(x, y, x + r, y); pen.Z();
}

const channel = (hex, i) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16);
/** b laid over a at strength t, as a solid colour (print and PDF have no need of transparency). */
export const mix = (a, b, t) => `#${[0, 1, 2].map((i) => Math.round(channel(a, i) * (1 - t) + channel(b, i) * t).toString(16).padStart(2, '0')).join('')}`.toUpperCase();
const light = (hex) => { const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * lin(channel(hex, 0) / 255) + 0.7152 * lin(channel(hex, 1) / 255) + 0.0722 * lin(channel(hex, 2) / 255); };
const ratio = (a, b) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };

/** The smallest lettering of the stop list, and the least height the map keeps, both in units of the sheet. */
export const LIST_LEAST = 0.9, MAP_LEAST = 30;

export const inkOf = (line, T) => line.ink || T.accent;

const setOf = (helpers, s) => helpers.setLine(helpers.face, helpers.plain(s), 0.02);
const widthOf = (helpers, s, size) => setOf(helpers, s).width * size;

/** Words on lines no wider than max. */
export function wrap(helpers, text, size, max, most = 4) {
  const out = [];
  for (const word of String(text || '').split(/\s+/).filter(Boolean)) {
    const last = out.at(-1);
    if (last !== undefined && widthOf(helpers, `${last} ${word}`, size) <= max) out[out.length - 1] = `${last} ${word}`;
    else out.push(word);
  }
  return out.length > most ? [...out.slice(0, most - 1), out.slice(most - 1).join(' ')] : out;
}

/* ---------- vehicles, drawn for this studio ---------- */

// In a box 100 long and 20 high, facing right. body: outlines filled in the line's colour; glass: cut out in
// paper; dark: in the lettering's colour.
const box = (x, y, w, h) => [[x, y], [x + w, y], [x + w, y + h], [x, y + h]];
const windows = (from, to, step, y, w, h) => Array.from({ length: Math.floor((to - from) / step) }, (_, i) => box(from + i * step, y, w, h));
export const VEHICLES = {
  tram: {
    body: [[[2, 16], [2, 5], [4, 4], [30, 4], [30, 16]], box(32, 4, 30, 12), [[64, 4], [90, 4], [96, 7], [99, 12], [98, 16], [64, 16]]],
    dark: [box(30, 5, 2, 10), box(62, 5, 2, 10), [[42, 4], [50, 0.5], [58, 4], [56, 4], [50, 1.6], [44, 4]], box(46, 0, 8, 0.6)],
    glass: [...windows(4, 30, 6.4, 6, 5, 5), ...windows(34, 62, 6.9, 6, 5.4, 5), ...windows(66, 86, 6.6, 6, 5.2, 5), [[87, 6], [92, 7], [95.5, 11], [87, 11]], box(12, 11.4, 4, 4.6), box(45, 11.4, 4, 4.6), box(75, 11.4, 4, 4.6)],
    wheels: [9, 23, 41, 53, 72, 89], r: 2,
  },
  bus: {
    body: [[[10, 16], [10, 4], [13, 2], [84, 2], [89, 4], [91, 10], [91, 16]]],
    dark: [box(20, 0.6, 30, 1.4)],
    glass: [...windows(14, 70, 9.4, 4.4, 8, 6), [[72, 4.4], [85, 4.4], [87.5, 10.4], [72, 10.4]], box(30, 11.6, 6, 4.4), box(62, 11.6, 6, 4.4)],
    wheels: [23, 77], r: 3,
  },
  metro: {
    body: [[[2, 16], [2, 5], [5, 2.5], [47, 2.5], [49, 4], [49, 16]], [[51, 4], [53, 2.5], [95, 2.5], [98, 6], [98, 16], [51, 16]]],
    dark: [box(49, 5, 2, 9), box(2, 13, 47, 0.8), box(51, 13, 47, 0.8)],
    glass: [...windows(6, 46, 8, 5, 5.6, 5.6), ...windows(54, 88, 8.4, 5, 6, 5.6), box(90, 5, 5.5, 6)],
    wheels: [10, 16, 35, 41, 59, 65, 84, 90], r: 1.9,
  },
  rail: {
    body: [[[2, 16], [2, 5], [5, 3], [31, 3], [31, 16]], box(33, 3, 32, 13), [[67, 3], [84, 3], [93, 7], [99, 13], [97, 16], [67, 16]]],
    dark: [box(31, 5, 2, 9), box(65, 5, 2, 9), [[44, 3], [49, 0.4], [54, 3], [52.6, 3], [49, 1.4], [45.4, 3]]],
    glass: [...windows(5, 30, 6.4, 6, 4.8, 4.4), ...windows(36, 63, 6.8, 6, 5, 4.4), ...windows(70, 82, 6.2, 6, 4.6, 4.4), [[84, 5], [88, 7], [92, 10.4], [84, 10.4]]],
    wheels: [8, 14, 24, 40, 56, 62, 74, 80, 90], r: 1.9,
  },
  ferry: {
    body: [[[6, 12], [94, 12], [86, 18], [14, 18]], box(20, 6, 56, 6), box(34, 2.5, 28, 3.5)],
    dark: [box(48, 0, 5, 2.5), box(6, 11.2, 88, 0.8)],
    glass: [...windows(23, 72, 7, 7.5, 4.4, 3), ...windows(37, 59, 6, 3.4, 3.6, 1.8)],
    wheels: [], r: 0,
  },
};

export function drawVehicle(pen, mode, x, y, w, ink, T) {
  const v = VEHICLES[mode] || VEHICLES.tram, s = w / 100;
  const shape = (pts) => { pts.forEach(([px, py], i) => (i ? pen.L(x + px * s, y + py * s) : pen.M(x + px * s, y + py * s))); pen.Z(); };
  v.body.forEach(shape); pen.fill(ink);
  v.dark.forEach(shape); pen.fill(T.text);
  v.glass.forEach(shape); pen.fill(T.bg);
  for (const at of v.wheels) disc(pen, x + at * s, y + 17 * s, v.r * s);
  if (v.wheels.length) pen.fill(T.text);
  for (const at of v.wheels) disc(pen, x + at * s, y + 17 * s, v.r * 0.4 * s);
  if (v.wheels.length) pen.fill(T.bg);
  rect(pen, x, y + 19.4 * s, w, 0.6 * s); pen.fill(T.text); // the rail, road or water under it
}

/* ---------- words of the poster ---------- */

export function headWords(line) {
  if (line.view === 'network') return { over: `${line.cityName}`.toUpperCase(), main: `The ${MODES[line.mode].toLowerCase()} network` };
  const a = line.stops[line.from][0], b = line.stops[line.to][0], over = `${MODES[line.mode]}  ·  ${line.cityName}`.toUpperCase();
  return a === b ? { over, main: `A loop from ${a}` } : { over, main: a, to: b };
}

export function factWords(line) {
  if (line.view === 'network') return `All ${MODES[line.mode].toLowerCase()} lines of ${line.cityName} in the timetable data. ${MODES[line.mode]} ${line.name} is marked in colour.`;
  const count = line.to - line.from + 1, parts = [`${count} stops, one ride without a change`];
  if (line.path) {
    const km = lengthOf(between(line)) / 1000;
    parts.push(`about ${km.toFixed(km < 10 ? 1 : 0)} km`);
  }
  return parts.join('  ·  ');
}

/** What must be read with the poster, whatever else it says. */
export function smallPrint(line) {
  const day = dateText(line.source.produced);
  return [
    line.source.short,
    ...(line.path ? [] : ['SCHEMATIC: the timetable data has no route geometry for this trip, so stops are joined by straight dashed lines.']),
    `Route as in the timetable data of ${day}. A keepsake, not a travel guide${line.date ? ' and not a record of how the line ran on the date shown' : ''}.`,
  ];
}

/* ---------- where everything stands ---------- */

export function linePlan(line, card, u, helpers) {
  const pad = card.w > 0 ? 0.4 * u : 0;
  const x = card.x + pad, y = card.y + pad, w = card.w - 2 * pad, h = card.h - 2 * pad;
  // A column beside the map only for a list of stops; without one the map takes the whole width.
  const wide = w > 1.45 * h && line.view === 'segment' && line.names;
  const head = { x, y, w, h: 8.4 * u };
  const dedication = line.dedication ? wrap(helpers, line.dedication, 1.9 * u, w, 2) : [];
  const top = y + head.h + (dedication.length ? dedication.length * 2.6 * u + 1.4 * u : 0) + 0.8 * u;
  // a very long ride gets a wider column, so that its names need not be squeezed
  const side = !wide ? w : line.to - line.from >= 60 ? w * 0.55 : Math.max(w * 0.3, Math.min(w * 0.4, 74 * u));
  // as many lines as the words need: small print is never squeezed smaller to fit
  const notes = smallPrint(line).flatMap((s) => wrap(helpers, s, 1.2 * u, side, 6));
  const footH = notes.length * 1.7 * u + 0.6 * u;
  const facts = wrap(helpers, factWords(line), 1.7 * u, side, 4);
  const factsH = facts.length * 2.4 * u + 0.6 * u;
  let artW = line.art && line.view === 'segment' ? Math.min(side, 46 * u, wide ? side : w * 0.62) : 0;
  let artH = artW ? artW * 0.2 + 1.4 * u : 0;
  const room = y + h - top; // what is left for map, list and foot
  const count = line.to - line.from + 1;
  let list = null;
  if (line.view === 'segment' && line.names) {
    // the list of stops: as large as fits, in as few columns as its longest name allows
    const most = wide ? Math.max(10 * u, room - footH - factsH - artH - 1 * u) : Math.max(10 * u, room - footH - factsH - artH - 1.2 * u - MAP_LEAST * u);
    const easy = wide ? most : Math.min(most, Math.max(10 * u, room * 0.42));
    const names = line.stops.slice(line.from, line.to + 1).map((s, i) => `${i + 1}  ${s[0]}`);
    let best = null;
    for (let size = 1.7 * u; size >= LIST_LEAST * u - 1e-9; size -= 0.04 * u) {
      const step = size * 1.5;
      const longest = Math.max(...names.map((t) => widthOf(helpers, t, size))) + 1.6 * u;
      const cols = Math.max(1, Math.min(count, Math.floor(side / longest)));
      const rows = Math.ceil(count / cols);
      // under the map the list first keeps to its usual share; a long line may take more of the sheet
      best = { size, step, cols, rows, h: rows * step + 0.6 * u, fits: rows * step + 0.6 * u <= (size > 1.1 * u ? easy : most) };
      if (best.fits) break;
    }
    if (!best.fits) {
      // very many stops: the smallest readable size, as many columns as nearly all names allow, and the
      // rows they need. The map gives way; only the few longest names are set a little narrower.
      const size = LIST_LEAST * u, step = size * 1.5;
      const widths = names.map((t) => widthOf(helpers, t, size)).sort((a, b) => a - b);
      const usual = widths[Math.floor((widths.length - 1) * 0.97)] + 1.6 * u;
      const cols = Math.max(1, Math.min(count, Math.floor(side / usual))), rows = Math.ceil(count / cols);
      best = { size, step, cols, rows, h: rows * step + 0.6 * u, fits: rows * step + 0.6 * u <= most };
    }
    list = best;
  }
  // the drawing is the first to go when a very long list needs the room
  const least = Math.min(MAP_LEAST, 14) * u;
  const squeeze = list && !list.fits && (wide ? factsH + artH + list.h + footH + 1 * u > room : room - factsH - artH - list.h - footH - 1.2 * u < least);
  if (squeeze) { artW = 0; artH = 0; }
  let map, info;
  if (wide) {
    const gap = 2.4 * u;
    map = { x, y: top, w: w - side - gap, h: room };
    info = { x: x + w - side, y: top, w: side };
  } else {
    const under = factsH + artH + (list?.h || 0) + footH + 1.2 * u;
    map = { x, y: top, w, h: Math.max(12 * u, room - under) };
    info = { x, y: map.y + map.h + 1.2 * u, w };
  }
  return { u, wide, head, dedication, map, info, facts, factsH, artW, artH, list, notes, footH, foot: y + h };
}

/* ---------- the map ---------- */

/* ---------- label collisions ---------- */

/** Whether the straight piece a–b passes through the box grown by pad on every side. */
export function crosses([ax, ay], [bx, by], box_, pad = 0) {
  const x0 = box_.x - pad, y0 = box_.y - pad, x1 = box_.x + box_.w + pad, y1 = box_.y + box_.h + pad;
  if ((ax < x0 && bx < x0) || (ax > x1 && bx > x1) || (ay < y0 && by < y0) || (ay > y1 && by > y1)) return false;
  let lo = 0, hi = 1;
  for (const [p, q] of [[ax - bx, ax - x0], [bx - ax, x1 - ax], [ay - by, ay - y0], [by - ay, y1 - ay]]) {
    if (p === 0) { if (q < 0) return false; continue; }
    const t = q / p;
    if (p < 0) lo = Math.max(lo, t); else hi = Math.min(hi, t);
    if (lo > hi) return false;
  }
  return true;
}

/** A projection that shows the box [south..north, west..east] whole inside the rectangle. */
export function frame(bounds, b, pad) {
  const lat = (bounds.south + bounds.north) / 2, lon = (bounds.west + bounds.east) / 2, c = Math.cos((lat * Math.PI) / 180);
  const w = Math.max(0.006, (bounds.east - bounds.west) * c), h = Math.max(0.006, bounds.north - bounds.south);
  const s = Math.min((b.w - 2 * pad) / w, (b.h - 2 * pad) / h);
  return (p) => [b.x + b.w / 2 + (p[1] - lon) * c * s, b.y + b.h / 2 - (p[0] - lat) * s];
}

function trace(pen, points, project, view, eps) {
  let [px, py] = project(points[0]), down = false;
  for (let i = 1; i < points.length; i++) {
    const [x, y] = project(points[i]);
    if (i < points.length - 1 && Math.abs(x - px) + Math.abs(y - py) < eps) continue;
    if ((x < view.x0 && px < view.x0) || (x > view.x1 && px > view.x1) || (y < view.y0 && py < view.y0) || (y > view.y1 && py > view.y1)) down = false;
    else { if (!down) pen.M(px, py); pen.L(x, y); down = true; }
    px = x; py = y;
  }
}

/** Dashes along the straight hops of a line without geometry. */
function dashed(pen, points, project, u) {
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = project(points[i - 1]), [bx, by] = project(points[i]), len = Math.hypot(bx - ax, by - ay);
    for (let d = 0; d < len; d += 2 * u) {
      const e = Math.min(len, d + 1.2 * u);
      pen.M(ax + ((bx - ax) * d) / len, ay + ((by - ay) * d) / len);
      pen.L(ax + ((bx - ax) * e) / len, ay + ((by - ay) * e) / len);
    }
  }
}

/** Names beside their stops, each only where it covers no other name or marker. The first ones win. */
export function placeNames(items, b, taken = []) {
  const placed = [], over = (a, c) => a.x < c.x + c.w && a.x + a.w > c.x && a.y < c.y + c.h && a.y + a.h > c.y;
  for (const it of items) {
    let pick = null, score = Infinity;
    // a name that must stand (an end of the ride) is tried farther out, and at last over the small stop dots
    const tries = it.must ? [[1, true], [2.5, true], [4.5, true], [1, false], [2.5, false], [7, false]] : [[1, true]];
    for (const [far, keepOff] of tries) {
      const g = (it.r + (it.gap ?? 0.5)) * far;
      const spots = [[it.mx + g, it.my - it.h / 2], [it.mx - g - it.w, it.my - it.h / 2], [it.mx - it.w / 2, it.my + g], [it.mx - it.w / 2, it.my - g - it.h],
        [it.mx + g * 0.7, it.my - g * 0.7 - it.h], [it.mx + g * 0.7, it.my + g * 0.7], [it.mx - g * 0.7 - it.w, it.my - g * 0.7 - it.h], [it.mx - g * 0.7 - it.w, it.my + g * 0.7]];
      spots.forEach(([sx, sy], i) => {
        const box_ = { x: Math.max(b.x, Math.min(b.x + b.w - it.w, sx)), y: Math.max(b.y, Math.min(b.y + b.h - it.h, sy)), w: it.w, h: it.h };
        if (placed.some((p) => over(box_, p)) || (keepOff && taken.some((p) => p.id !== it.id && over(box_, p)))) return;
        const n = i * 0.2 + Math.abs(box_.x - sx) + Math.abs(box_.y - sy) + (it.avoid?.(box_) || 0);
        if (n < score) { score = n; pick = box_; }
      });
      if (pick) break;
    }
    if (pick) placed.push({ ...pick, id: it.id });
  }
  return placed;
}

function drawMap(pen, line, P, T, helpers) {
  const { u, map } = P, g = geometry(line), ink = inkOf(line, T);
  const chosen = between(line), whole = between(line, 0, line.stops.length - 1);
  const points = line.view === 'network' && g.net.length ? g.net : line.view === 'segment' ? [chosen] : [whole];
  // room round a stretch for the names of its ends
  const project = frame(boundsOf(points), map, line.view === 'network' ? 0.8 * u : 4 * u);
  const view = { x0: map.x - u, y0: map.y - u, x1: map.x + map.w + u, y1: map.y + map.h + u }, eps = Math.max(pen.eps || 0, 0.03 * u);
  pen.clip({ ...map, id: 'line-map' });
  if (line.view !== 'segment') {
    for (const piece of g.net) trace(pen, piece, project, view, eps);
    pen.stroke(mix(T.bg, T.text, line.view === 'network' ? 0.62 : 0.3), (line.view === 'network' ? (line.mode === 'bus' ? 0.14 : 0.4) : 0.2) * u);
  }
  if (line.view === 'network') { // the poster's own line, marked among the others
    const own = () => (g.path ? trace(pen, whole, project, view, eps) : dashed(pen, whole, project, u));
    own(); pen.stroke(T.bg, 1.5 * u);
    own(); pen.stroke(ink, 0.75 * u);
    for (const i of [0, line.stops.length - 1]) {
      const [px, py] = project(g.path ? g.path[line.at[i]] : [line.stops[i][1], line.stops[i][2]]);
      disc(pen, px, py, 0.9 * u); pen.fill(T.bg);
      disc(pen, px, py, 0.9 * u); pen.stroke(T.text, 0.3 * u);
    }
  }
  if (line.view !== 'network') {
    if (line.view === 'line') { // the rest of the variant, outside the chosen stretch
      if (g.path) trace(pen, whole, project, view, eps); else dashed(pen, whole, project, u);
      pen.stroke(T.bg, 1.3 * u);
      if (g.path) trace(pen, whole, project, view, eps); else dashed(pen, whole, project, u);
      pen.stroke(mix(T.bg, ink, 0.55), 0.5 * u);
    }
    const width = (line.view === 'segment' ? 1.15 : 1) * u;
    const lay = () => (g.path ? trace(pen, chosen, project, view, eps) : dashed(pen, chosen, project, u));
    lay(); pen.stroke(T.bg, width + 0.9 * u);
    lay(); pen.stroke(ink, width);

    // stops
    const last = line.stops.length - 1;
    const shown = line.view === 'segment' ? line.stops.map((_, i) => i).slice(line.from, line.to + 1) : line.stops.map((_, i) => i);
    const where = (i) => project(g.path ? g.path[line.at[i]] : [line.stops[i][1], line.stops[i][2]]);
    const end = (i) => i === line.from || i === line.to;
    for (const i of shown) {
      if (end(i)) continue;
      const [px, py] = where(i), inside = i > line.from && i < line.to;
      disc(pen, px, py, (inside ? 0.55 : 0.34) * u); pen.fill(T.bg);
      disc(pen, px, py, (inside ? 0.55 : 0.34) * u); pen.stroke(inside ? T.text : mix(T.bg, T.text, 0.55), (inside ? 0.18 : 0.12) * u);
    }
    for (const i of [line.from, line.to]) {
      const [px, py] = where(i);
      disc(pen, px, py, 1.25 * u); pen.fill(T.bg);
      disc(pen, px, py, 1.25 * u); pen.stroke(T.text, 0.4 * u);
      disc(pen, px, py, 0.45 * u); pen.fill(ink);
    }

    if (line.names) {
      // in order of importance: the two ends of the ride, the ends of the line, then what still fits
      const rest = shown.filter((i) => !end(i) && i !== 0 && i !== last);
      const spread = [...rest].sort((a, b) => spreadRank(a) - spreadRank(b));
      const order = [...new Set([line.from, line.to, ...shown.filter((i) => i === 0 || i === last), ...spread])];
      const markers = shown.map((i) => { const [px, py] = where(i), r = (end(i) ? 1.25 : 0.55) * u; return { id: String(i), x: px - r, y: py - r, w: 2 * r, h: 2 * r }; });
      // the line as drawn: a name may not lie on it (the two ends of the ride only where nothing else is free)
      const ridden = (g.path ? chosen : shown.map((i) => [line.stops[i][1], line.stops[i][2]])).map(project);
      const rest_ = line.view === 'line' ? (g.path ? whole : []).map(project) : [];
      const hits = (b) => {
        let n = 0;
        for (let k = 1; k < ridden.length; k++) if (crosses(ridden[k - 1], ridden[k], b, 0.4 * u)) n++;
        for (let k = 1; k < rest_.length; k++) if (crosses(rest_[k - 1], rest_[k], b, 0.2 * u)) n++;
        return n;
      };
      const items = [], sets = new Map(), named = new Set();
      let numbered = 0;
      for (const i of order) {
        const [px, py] = where(i), ends = end(i);
        if (px < map.x || px > map.x + map.w || py < map.y || py > map.y + map.h) continue;
        const listed = line.view === 'segment';
        if (!ends && numbered >= (listed ? shown.length : 40)) continue;
        const text = listed ? (ends ? `${i - line.from + 1}  ${line.stops[i][0]}` : `${i - line.from + 1}`) : line.stops[i][0];
        if (!listed && named.has(line.stops[i][0])) continue;
        named.add(line.stops[i][0]);
        numbered++;
        const size = (ends ? 1.9 : listed ? 1.15 : 1.35) * u, set = setOf(helpers, text);
        items.push({ id: String(i), mx: px, my: py, r: (ends ? 1.25 : 0.55) * u, w: set.width * size + 0.8 * u, h: size * 1.45, gap: 0.45 * u, must: ends, avoid: ends ? (b) => hits(b) * 4 : (b) => (hits(b) ? Infinity : 0) });
        sets.set(String(i), { set, size, ends });
      }
      const placed = placeNames(items, map, markers);
      helpers.audit?.({ labels: placed.map((b) => ({ ...b, end: sets.get(b.id).ends, crossing: hits(b) })), wanted: items.length, map, markers });
      for (const b of placed) {
        const { set, size, ends } = sets.get(b.id), f = size / set.upm;
        rect(pen, b.x, b.y, b.w, b.h); pen.fill(T.bg);
        if (ends) { rect(pen, b.x, b.y, b.w, b.h); pen.stroke(T.text, 0.14 * u); }
        for (const [dx, path] of set.run) helpers.glyph(pen, path, b.x + 0.4 * u + dx * f, b.y + size * 1.08, f);
        pen.fill(T.text);
      }
    }
  }
  pen.unclip();
  if (!line.path && line.view !== 'network') {
    const text = 'SCHEMATIC', size = 1.5 * u, wd = widthOf(helpers, text, size) + 1.6 * u;
    rect(pen, map.x, map.y, wd, 2.8 * u); pen.fill(T.text);
    write(pen, helpers, text, map.x + 0.8 * u, map.y + 2 * u, size, T.bg);
  }
}

/** Halves first, then quarters: whatever part of the names fits is spread along the line. */
function spreadRank(i) {
  let rank = 32;
  for (let step = 32; step; step >>= 1) if (i % step === 0) { rank = 32 - step; break; }
  return rank;
}

/* ---------- the composition ---------- */

export function drawLineCard(pen, line, L, T, helpers) {
  const P = linePlan(line, L.card, L.u, helpers), { u, head, info } = P, ink = inkOf(line, T);
  helpers.audit?.({ plan: P, card: L.card });
  const paperOn = ratio(ink, '#FFFFFF') > ratio(ink, '#141414') ? '#FFFFFF' : '#141414';
  // the badge: the line's number, or in the network view its mode
  const label = line.view === 'network' ? MODES[line.mode] : line.name;
  const size = 4.4 * u, badgeW = Math.min(head.w * 0.3, Math.max(8.6 * u, widthOf(helpers, label, size) + 3 * u));
  rounded(pen, head.x, head.y, badgeW, 7.4 * u, 1.4 * u); pen.fill(ink);
  write(pen, helpers, label, head.x + badgeW / 2, head.y + 5.25 * u, size, paperOn, 0.5, badgeW - 1.6 * u);
  const words = headWords(line), at = head.x + badgeW + 2 * u, date = dateText(line.date);
  const dateW = date ? Math.min(head.w * 0.3, widthOf(helpers, date, 2 * u)) : 0;
  const room = head.x + head.w - at - (dateW ? dateW + 2 * u : 0);
  write(pen, helpers, words.over, at, head.y + 2.5 * u, 1.6 * u, T.text, 0, room);
  const span = head.x + head.w - at, main = head.y + 6.1 * u;
  if (words.to) { // from, an arrow drawn here (the typeface has none), to
    const arrow = 3.6 * u, big = Math.min(2.9 * u, (span - arrow) / (widthOf(helpers, words.main, 1) + widthOf(helpers, words.to, 1)));
    const end = at + write(pen, helpers, words.main, at, main, big, T.text), mid = main - 0.34 * big;
    pen.M(end + 0.8 * u, mid); pen.L(end + 2.8 * u, mid); pen.M(end + 2 * u, mid - 0.7 * u); pen.L(end + 2.8 * u, mid); pen.L(end + 2 * u, mid + 0.7 * u);
    pen.stroke(ink, 0.3 * u);
    write(pen, helpers, words.to, end + arrow, main, big, T.text);
  } else write(pen, helpers, words.main, at, main, 2.9 * u, T.text, 0, span);
  if (date) write(pen, helpers, date, head.x + head.w, head.y + 2.5 * u, 2 * u, T.text, 1, dateW);
  rect(pen, head.x, head.y + 8.2 * u, head.w, 0.16 * u); pen.fill(T.text);
  P.dedication.forEach((s, i) => write(pen, helpers, s, head.x + head.w / 2, head.y + head.h + (2.5 + i * 2.6) * u, 1.9 * u, T.text, 0.5, head.w));

  drawMap(pen, line, P, T, helpers);

  let y = info.y;
  for (const s of P.facts) { y += 2.4 * u; write(pen, helpers, s, info.x, y - 0.6 * u, 1.7 * u, T.text, 0, info.w); }
  y += 0.6 * u;
  if (P.artW) {
    drawVehicle(pen, line.mode, info.x, y, P.artW, ink, T);
    y += P.artH;
  }
  if (P.list) {
    const { size: s, step, cols, rows } = P.list, colW = info.w / cols;
    for (let n = 0; n <= line.to - line.from; n++) {
      const cx = info.x + Math.floor(n / rows) * colW, cy = y + (n % rows) * step + s * 1.1;
      const terminal = n === 0 || n === line.to - line.from;
      const used = write(pen, helpers, String(n + 1), cx, cy, s, terminal ? ink : mix(T.bg, T.text, 0.75), 0, 3 * s);
      write(pen, helpers, line.stops[line.from + n][0], cx + Math.max(used + 0.45 * s, 1.55 * s), cy, s, T.text, 0, colW - Math.max(used + 0.45 * s, 1.55 * s) - 0.8 * u);
    }
  }
  helpers.audit?.({ bottom: y + (P.list ? P.list.rows * P.list.step : 0), footTop: P.foot - P.footH });
  let fy = P.foot - P.footH + 0.6 * u;
  for (const s of P.notes) { fy += 1.7 * u; write(pen, helpers, s, info.x, fy - 0.5 * u, 1.2 * u, T.text, 0, info.w); }
}
