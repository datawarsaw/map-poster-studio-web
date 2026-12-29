// SPDX-License-Identifier: MIT
// Travel route: the lines of a GPX file, drawn over the streets. Pure module: zero imports, shared by
// preview, PNG, PDF, SVG, print and project validation.
// Only positions are kept. Times, heights, heart rate, names and the rest of a GPX file are never read.
// A route is { lines: [...] }, one text per unbroken line, in the encoded polyline format with five decimals
// (https://developers.google.com/maps/documentation/utilities/polylinealgorithm). Treat it as immutable.

export const MAX_GPX_BYTES = 15e6; // a day of one-second points with sensor data is about 10 MB
export const MAX_GPX_POINTS = 100000;
export const MAX_LINES = 500;
export const MAX_POINTS = 10000; // kept in a poster, after thinning
const MAX_LAT = 85; // where the maps end
const FINE = 1; // metres a thinned line may stray from the original
const RUN = 1000; // points thinned at a time, so that no file can stall the page
const M_PER_DEG = 111195.08;

/** Thrown with a message meant for people. */
export class RouteError extends Error { name = 'RouteError'; }
const bad = (why) => { throw new RouteError(why); };

/** The short way round between two longitudes. */
const turn = (d) => d - 360 * Math.round(d / 360);
const cos = (lat) => Math.cos((lat * Math.PI) / 180);

/* ---------- reading GPX ---------- */

const NUMBER = /^\s*[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d{1,3})?\s*$/i;

/** The lines of a GPX file as arrays of [lat, lon]: each track segment and each route is one, never joined to the next. */
export function readGPX(text) {
  // Entities can blow a small file up without limit, and GPX has no use for them.
  if (/<!(doctype|entity)/i.test(text)) bad('It has a document type declaration, which GPX files do not use.');
  const doc = new DOMParser().parseFromString(text.replace(/^\uFEFF/, ''), 'application/xml'), root = doc.documentElement;
  if (doc.getElementsByTagNameNS('*', 'parsererror').length || root?.localName !== 'gpx') bad('It is not a GPX file, or it is damaged.');
  const children = function* (el, name) {
    for (let c = el.firstElementChild; c; c = c.nextElementSibling) if (c.localName === name && c.namespaceURI === root.namespaceURI) yield c;
  };
  let count = 0;
  const read = (el, name) => {
    const line = [];
    for (const p of children(el, name)) {
      if (++count > MAX_GPX_POINTS) bad(`It has more than ${MAX_GPX_POINTS.toLocaleString('en-GB')} points. Save a shorter or simplified version of it first.`);
      const [lat, lon] = ['lat', 'lon'].map((k) => { const v = p.getAttribute(k); return NUMBER.test(v ?? '') ? Number(v) : NaN; });
      // Leaving a point out would join its neighbours with a line nobody travelled.
      if (!(Math.abs(lat) <= 90 && Math.abs(lon) <= 180)) bad(`Point ${count.toLocaleString('en-GB')} has a missing or impossible position.`);
      line.push([lat, lon]);
    }
    return line;
  };
  const lines = [];
  for (const track of children(root, 'trk')) for (const segment of children(track, 'trkseg')) lines.push(read(segment, 'trkpt'));
  for (const route of children(root, 'rte')) lines.push(read(route, 'rtept'));
  return lines;
}

/* ---------- keeping it small ---------- */

/** Douglas-Peucker: drop points that lie within `far` metres of the line without them. The ends always stay. */
function thin(line, far) {
  if (line.length < 3) return line;
  const kx = M_PER_DEG * cos(line[0][0]);
  let lon = line[0][1];
  const at = line.map((p) => { lon += turn(p[1] - lon); return [lon * kx, p[0] * M_PER_DEG]; });
  const keep = new Uint8Array(line.length), todo = [];
  for (let i = 0; i < line.length - 1; i += RUN) {
    const j = Math.min(i + RUN, line.length - 1);
    keep[i] = keep[j] = 1;
    todo.push([i, j]);
  }
  while (todo.length) {
    const [i, j] = todo.pop(), [ax, ay] = at[i], dx = at[j][0] - ax, dy = at[j][1] - ay, len = dx * dx + dy * dy;
    let worst = far * far, pick = 0;
    for (let k = i + 1; k < j; k++) {
      const px = at[k][0] - ax, py = at[k][1] - ay, t = len ? Math.max(0, Math.min(1, (px * dx + py * dy) / len)) : 0;
      const d = (px - t * dx) ** 2 + (py - t * dy) ** 2;
      if (d > worst) { worst = d; pick = k; }
    }
    if (pick) { keep[pick] = 1; todo.push([i, pick], [pick, j]); }
  }
  return line.filter((_, i) => keep[i]);
}

/** A line in whole steps of 0.00001°, about a metre, without repeated points. */
const steps = (line) => line.map((p) => p.map((v) => Math.round(v * 1e5))).filter((p, i, all) => !i || p[0] !== all[i - 1][0] || p[1] !== all[i - 1][1]);

/** A route from lines of [lat, lon]. Throws a RouteError where nothing can be drawn from them. */
export function makeRoute(raw) {
  // A line of one place, however many points it has there, draws nothing.
  const lines = raw.filter((line) => steps(line).length > 1);
  if (!lines.length) bad('It has no track or route with at least two different points.');
  if (lines.length > MAX_LINES) bad(`It has more than ${MAX_LINES} separate parts.`);
  if (lines.some((line) => line.some(([lat]) => Math.abs(lat) > MAX_LAT))) bad(`Maps reach from ${MAX_LAT}° south to ${MAX_LAT}° north.`);
  let far = FINE, out;
  do {
    out = lines.map((line) => steps(thin(line, far)));
    far *= 2;
  } while (out.reduce((n, line) => n + line.length, 0) > MAX_POINTS);
  // Thinning can leave both ends of a tiny loop on one spot.
  out = out.filter((line) => line.length > 1);
  if (!out.length) bad('Its route is too short to be drawn.');
  return validateRoute({ lines: out.map(encode) }, { strict: true });
}

function encode(line) {
  let out = '', was = [0, 0];
  for (const p of line) {
    for (const i of [0, 1]) {
      const d = p[i] - was[i];
      let n = d < 0 ? ~(d << 1) : d << 1;
      for (; n >= 32; n >>>= 5) out += String.fromCharCode((32 | (n & 31)) + 63);
      out += String.fromCharCode(n + 63);
    }
    was = p;
  }
  return out;
}

/** Points as [lat, lon, lat, lon…], or null when the text is damaged. */
function decode(text) {
  const out = [], at = [0, 0];
  for (let i = 0; i < text.length;) {
    let n = 0, shift = 0, c;
    do {
      c = text.charCodeAt(i++) - 63; // NaN past the end
      if (!(c >= 0 && c < 64) || shift > 25) return null;
      n |= (c & 31) << shift; shift += 5;
    } while (c > 31);
    const axis = out.length % 2;
    at[axis] += (n >>> 1) ^ -(n & 1);
    if (Math.abs(at[axis]) > (axis ? 180e5 : 85.001e5)) return null;
    out.push(at[axis] / 1e5);
  }
  return out.length >= 4 && out.length % 2 === 0 ? out : null;
}

/* ---------- validation ---------- */

const known = new WeakMap(); // route: its geometry

/** Points, box and length of a route, or null when it is damaged. Longitudes run on past 180° so that no line jumps. */
function geometry(route) {
  if (known.has(route)) return known.get(route);
  let shape = null;
  const { lines: texts } = route;
  if (Array.isArray(texts) && texts.length && texts.length <= MAX_LINES && texts.every((t) => typeof t === 'string')
    && texts.reduce((n, t) => n + t.length, 0) <= MAX_POINTS * 12) {
    const lines = texts.map(decode);
    if (lines.every(Boolean) && lines.reduce((n, p) => n + p.length / 2, 0) <= MAX_POINTS) {
      let [south, west] = lines[0], [north, east] = lines[0], lon = west, metres = 0;
      for (const p of lines) {
        for (let i = 0; i < p.length; i += 2) {
          const step = turn(p[i + 1] - lon);
          p[i + 1] = lon += step;
          if (i) metres += Math.hypot(p[i] - p[i - 2], step * cos((p[i] + p[i - 2]) / 2)) * M_PER_DEG;
          south = Math.min(south, p[i]); north = Math.max(north, p[i]);
          west = Math.min(west, lon); east = Math.max(east, lon);
        }
      }
      const lat = (south + north) / 2, mid = (west + east) / 2;
      shape = { lines, metres, mid, box: { lat, lon: turn(mid), w: (east - west) * M_PER_DEG * cos(lat), h: (north - south) * M_PER_DEG } };
    }
  }
  known.set(route, shape);
  return shape;
}

/** A clean copy with nothing but the lines, or null when there is no route.
 *  When strict=true, throws a RouteError on invalid input. */
export function validateRoute(raw, { strict = false } = {}) {
  if (raw === undefined || raw === null) return null;
  if (typeof raw === 'object' && geometry(raw)) {
    const clean = { lines: [...raw.lines] };
    known.set(clean, known.get(raw));
    return clean;
  }
  return strict ? bad('Its travel route is damaged.') : null;
}

/** Where a route lies: its centre, and its width and height in metres. */
export const routeBox = (route) => geometry(route).box;

/** The unbroken lines of a route as arrays of [lat, lon]; separate parts stay separate. */
export const routeLines = (route) => (route ? geometry(route)?.lines ?? [] : []).map((p) => {
  const out = [];
  for (let i = 0; i < p.length; i += 2) out.push([p[i], turn(p[i + 1])]);
  return out;
});

/** "42 km", "7.3 km" */
export function routeLength(route) {
  const km = geometry(route).metres / 1000;
  return `${km < 9.95 ? km.toFixed(1) : Math.round(km)} km`;
}

/* ---------- drawing ---------- */

/** Over the streets, under the dot and the story, inside the map's clip. (X, Y) is the page position of the map's origin,
 *  k mm per metre, v the visible part of the page, u the page unit. Every line stands alone. */
export function drawRoute(pen, route, { origin, X, Y, k, v, u, T }) {
  const shape = geometry(route);
  if (!shape) return;
  const { lines, mid } = shape, eps = pen.eps || 0, halo = 1.35 * u, pad = halo;
  const kx = origin.mPerLon * k, ky = origin.mPerLat * k, left = X + (turn(mid - origin.lon) - mid) * kx, base = Y + origin.lat * ky;
  for (const [color, width] of [[T.bg, halo], [T.accent, 0.72 * u]]) {
    for (const p of lines) {
      const last = p.length - 2;
      let px = left + p[1] * kx, py = base - p[0] * ky, down = false;
      for (let i = 2; i <= last; i += 2) {
        const x = left + p[i + 1] * kx, y = base - p[i] * ky;
        if (i < last && Math.abs(x - px) + Math.abs(y - py) < eps) continue;
        // skip segments wholly off one side of the visible area, as the streets do
        if ((x < v.x0 - pad && px < v.x0 - pad) || (x > v.x1 + pad && px > v.x1 + pad)
          || (y < v.y0 - pad && py < v.y0 - pad) || (y > v.y1 + pad && py > v.y1 + pad)) down = false;
        else {
          if (!down) pen.M(px, py);
          pen.L(x, y); down = true;
        }
        px = x; py = y;
      }
    }
    pen.stroke(color, width);
  }
}
