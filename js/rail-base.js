// SPDX-License-Identifier: MIT
// P16.1: coasts, lakes, rivers and borders (Natural Earth, public domain) under a railway poster too wide
// for street maps. Loaded once; drawn only where the file covers the whole window.
let base = null, pending = null;

export async function loadBasemap(url) {
  pending ||= fetch(url).then(async (r) => (r.ok ? r.json() : null)).then((d) => { base = d; return d; }).catch(() => null)
    .finally(() => { if (!base) pending = null; });
  return pending;
}
export const setBasemap = (d) => { base = d; }; // for tests
export const haveBasemap = () => Boolean(base);
export const BASEMAP_CREDIT = 'Coastlines and borders: Natural Earth (public domain)';

const rings = new WeakMap(); // flat delta list: { points: [lon, lat, …], box }
function shape(list, k) {
  let found = rings.get(list);
  if (found) return found;
  const points = new Float64Array(list.length);
  let x = 0, y = 0, x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (let i = 0; i < list.length; i += 2) {
    x += list[i]; y += list[i + 1];
    points[i] = x / k; points[i + 1] = y / k;
    x0 = Math.min(x0, points[i]); x1 = Math.max(x1, points[i]); y0 = Math.min(y0, points[i + 1]); y1 = Math.max(y1, points[i + 1]);
  }
  found = { points, box: [x0, y0, x1, y1] };
  rings.set(list, found);
  return found;
}

/** Draws the land under the window and returns true; false where the file does not reach (nothing is drawn).
 *  geo: { west, south, east, north } of the window; project(lat, lon) → [x, y] on the page. */
export function drawBasemap(pen, window, geo, project, T, u) {
  // Where most of the window lies beyond the file, its empty edge would read as sea: better nothing.
  if (!base) return false;
  const covered = Math.max(0, Math.min(geo.east, base.box.east) - Math.max(geo.west, base.box.west)) * Math.max(0, Math.min(geo.north, base.box.north) - Math.max(geo.south, base.box.south));
  if (covered < 0.999 * (geo.east - geo.west) * (geo.north - geo.south)) return false;
  paintLand(pen, base, window, geo, project, T, u);
  return true;
}

/** The same for any clip of the same form, which the caller knows to cover the window. */
export function paintLand(pen, base, window, geo, project, T, u) {
  const eps = Math.max(pen.eps || 0, 0.12);
  const trace = (list, close) => {
    const s = shape(list, base.scale), [x0, y0, x1, y1] = s.box;
    if (x1 < geo.west || x0 > geo.east || y1 < geo.south || y0 > geo.north) return false;
    let px = null, py = null;
    for (let i = 0; i < s.points.length; i += 2) {
      const [x, y] = project(s.points[i + 1], s.points[i]);
      if (px === null) pen.M(x, y);
      else if (Math.abs(x - px) + Math.abs(y - py) >= eps || i === s.points.length - 2) pen.L(x, y);
      else continue;
      px = x; py = y;
    }
    if (close) pen.Z();
    return true;
  };
  const rect = () => { pen.M(window.x, window.y); pen.L(window.x + window.w, window.y); pen.L(window.x + window.w, window.y + window.h); pen.L(window.x, window.y + window.h); pen.Z(); };
  rect(); pen.fill(T.water); // the sea
  if (base.land.map((r) => trace(r, true)).some(Boolean)) pen.fill(T.bg, true);
  if (base.lakes.map((r) => trace(r, true)).some(Boolean)) pen.fill(T.water);
  if (base.rivers.map((r) => trace(r, false)).some(Boolean)) pen.stroke(T.water, 0.22 * u);
  if (base.borders.map((r) => trace(r, false)).some(Boolean)) pen.stroke(T.roads[4], 0.16 * u);
}
