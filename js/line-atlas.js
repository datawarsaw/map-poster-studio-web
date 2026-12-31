// SPDX-License-Identifier: MIT
// P18 Metro & Tram Collections: what a collection poster knows of its whole network, taken from the
// transit library: the regular lines of one mode, their stations, the stretches between them and, for the
// metro, the trams and trains that stop close by. A saved poster keeps its own copy, like its line.
// Pure module: no document, no network.
import { decode, metres, validateLine } from './line.js';

export const SERIES = { metro: 'Metro Collection', tram: 'Tram Collection' };
/** Stops of one name this close together are one station; a walk this long is a change between kinds. */
export const SAME_STATION_M = 300, NEAR_M = 200;
const SHARE = 0.05;          // a pattern run by fewer of a line's trips than this is a diversion or a depot run
const DAYS = 0.5;            // a line on fewer of the timetable's days than this is temporary
const TRIPS = 0.1;           // and one with fewer trips than this, of a busy line (upper quartile), a depot run or a shuttle
const DOMINANT = 0.25;       // a regular line has a usual route: its two most used variants, at least this share

/** A platform letter is not part of a station's name. Only feeds that write it into the stop name. */
export const stationName = (city, name) => (city === 'tampere' ? name.replace(/ [A-Z]$/, '') : name);

const order = (a, b) => {
  const n = (s) => Number.parseInt(s.replace(/^\D+/, ''), 10);
  return (n(a) || 0) - (n(b) || 0) || (a < b ? -1 : a > b ? 1 : 0);
};
const total = (file) => file.variants.reduce((n, v) => n + v.trips, 0);
/** The most used variant of each direction. */
const mains = (file) => [...new Set(file.variants.map((v) => v.dir))].sort()
  .map((d) => file.variants.filter((v) => v.dir === d).sort((a, b) => b.trips - a.trips || (a.key < b.key ? -1 : 1))[0]);

/** Which lines are regular ones. lines: [{ route, file }] of one mode. Returns { regular, left } (names). */
export function regularLines(lines) {
  const days = (l) => Math.max(...l.file.variants.map((v) => v.days.n));
  const most = Math.max(0, ...lines.map(days));
  const often = lines.filter((l) => days(l) >= DAYS * most);
  const sorted = often.map((l) => total(l.file)).sort((a, b) => a - b);
  const busy = sorted[Math.floor(sorted.length * 0.75)] || 0; // not the median: depot lines may be half of the list
  const regular = often.filter((l) => total(l.file) >= TRIPS * busy
    // by trips and not by direction: a feed may give both directions the same direction_id
    && [...l.file.variants].sort((a, b) => b.trips - a.trips).slice(0, 2).reduce((n, v) => n + v.trips, 0) >= DOMINANT * total(l.file));
  const kept = new Set(regular);
  return {
    regular: [...regular].sort((a, b) => order(a.route.short, b.route.short)),
    left: lines.filter((l) => !kept.has(l)).map((l) => l.route.short).sort(order),
  };
}

/** The variants of a regular line that make its route: the usual ones and any run often enough. */
export function routeVariants(file) {
  const usual = new Set(mains(file)), all = total(file);
  return [...file.variants].filter((v) => usual.has(v) || v.trips >= SHARE * all).sort((a, b) => b.trips - a.trips || (a.key < b.key ? -1 : 1));
}

/** Stops of one name near each other become one station. stops: Map id -> [name, lat, lon]. */
export function groupStations(city, stops) {
  const byName = new Map();
  for (const [id, s] of [...stops].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const name = stationName(city, s[0]);
    if (!byName.has(name)) byName.set(name, []);
    byName.get(name).push({ id, lat: s[1], lon: s[2] });
  }
  const stations = [], of = new Map();
  for (const name of [...byName.keys()].sort()) {
    const groups = [];
    for (const p of byName.get(name)) { // single linkage: a platform joins every group it is near
      const near = groups.filter((g) => g.some((q) => metres([p.lat, p.lon], [q.lat, q.lon]) <= SAME_STATION_M));
      const joined = [p, ...near.flat()];
      for (const g of near) groups.splice(groups.indexOf(g), 1);
      groups.push(joined);
    }
    for (const g of groups) {
      const i = stations.length;
      const mean = (k) => Math.round((g.reduce((n, p) => n + p[k], 0) / g.length) * 1e5) / 1e5;
      stations.push({ name, lat: mean('lat'), lon: mean('lon') });
      for (const p of g) of.set(p.id, i);
    }
  }
  return { stations, of };
}

function encode(points) {
  let out = '', a = 0, b = 0;
  const one = (d) => {
    let n = d < 0 ? ~(d << 1) : d << 1;
    while (n >= 32) { out += String.fromCharCode((32 | (n & 31)) + 63); n >>>= 5; }
    out += String.fromCharCode(n + 63);
  };
  for (const [lat, lon] of points) {
    const y = Math.round(lat * 1e5), x = Math.round(lon * 1e5);
    one(y - a); one(x - b); a = y; b = x;
  }
  return out;
}

/** Fewer points, never further than tol metres from the line. */
export function thin(points, tol) {
  if (points.length < 3) return points;
  const k = 111195.08 * Math.cos((points[0][0] * Math.PI) / 180), xy = points.map(([lat, lon]) => [lon * k, lat * 111195.08]);
  const keep = new Uint8Array(points.length);
  keep[0] = keep[points.length - 1] = 1;
  const todo = [[0, points.length - 1]];
  while (todo.length) {
    const [i, j] = todo.pop(), [ax, ay] = xy[i], [bx, by] = xy[j], dx = bx - ax, dy = by - ay, len = dx * dx + dy * dy;
    let worst = tol * tol, pick = 0;
    for (let n = i + 1; n < j; n++) {
      const t = len ? Math.max(0, Math.min(1, ((xy[n][0] - ax) * dx + (xy[n][1] - ay) * dy) / len)) : 0;
      const d = (xy[n][0] - ax - t * dx) ** 2 + (xy[n][1] - ay - t * dy) ** 2;
      if (d > worst) { worst = d; pick = n; }
    }
    if (pick) { keep[pick] = 1; todo.push([i, pick], [pick, j]); }
  }
  return points.filter((_, i) => keep[i]);
}

/**
 * city: the key; mode: 'metro' or 'tram'; lines: [{ route, file }] of that mode; others: the same for the
 * kinds a metro station may be changed to (tram, rail).
 */
export function buildAtlas({ city, mode, lines, others = [] }) {
  const { regular, left } = regularLines(lines);
  const stops = new Map();
  for (const l of regular) for (const v of routeVariants(l.file)) for (const id of v.stops) stops.set(id, l.file.stops[id]);
  const { stations, of } = groupStations(city, stops);
  const segments = new Map(), out = [];
  regular.forEach((l, li) => {
    for (const v of routeVariants(l.file)) {
      const path = v.path ? decode(v.path) : null;
      for (let i = 1; i < v.stops.length; i++) {
        const a = of.get(v.stops[i - 1]), b = of.get(v.stops[i]);
        if (a === b) continue;
        const key = a < b ? `${a}-${b}` : `${b}-${a}`;
        let s = segments.get(key);
        if (!s) {
          const leg = path ? path.slice(v.at[i - 1], v.at[i] + 1) : [v.stops[i - 1], v.stops[i]].map((id) => [l.file.stops[id][1], l.file.stops[id][2]]);
          if (a > b) leg.reverse();
          s = { a: Math.min(a, b), b: Math.max(a, b), lines: new Set(), path: encode(thin(leg.length > 1 ? leg : [leg[0], leg[0]], 6)) };
          segments.set(key, s);
        }
        s.lines.add(li);
      }
    }
    // the line's ends and length, as its most used variant of the first direction runs it
    const main = mains(l.file)[0], points = main.path ? decode(main.path) : main.stops.map((id) => [l.file.stops[id][1], l.file.stops[id][2]]);
    out.push({
      n: l.route.short, a: of.get(main.stops[0]), b: of.get(main.stops.at(-1)),
      km: Math.round(points.reduce((n, p, i) => (i ? n + metres(points[i - 1], p) : 0), 0) / 100) / 10,
    });
  });

  const near = [];
  if (mode === 'metro' && others.length) {
    const kinds = ['tram', 'rail'].map((kind) => regularLines(others.filter((l) => l.route.mode === kind)).regular);
    stations.forEach((st, i) => {
      // near any of the station's own platforms, not only its middle
      const own = [...stops].filter(([id]) => of.get(id) === i).map(([, s]) => [s[1], s[2]]);
      const [tram, rail] = kinds.map((list) => list.filter((l) => routeVariants(l.file).some((v) => v.stops.some((id) => {
        const s = l.file.stops[id];
        return own.some((p) => metres(p, [s[1], s[2]]) <= NEAR_M);
      }))).map((l) => l.route.short));
      if (tram.length || rail.length) near.push([i, tram, rail]);
    });
  }
  return {
    lines: out,
    stations: stations.map((s) => [s.name, s.lat, s.lon]),
    segments: [...segments.values()].sort((x, y) => x.a - y.a || x.b - y.b).map((s) => [s.a, s.b, [...s.lines].sort((x, y) => x - y), s.path]),
    near,
    left,
  };
}

/* ---------- reading and checking ---------- */

const tidy = (s, max) => [...String(s ?? '').replace(/\p{Cc}+/gu, ' ').trim()].slice(0, max).join('');
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;
const names = (list) => (Array.isArray(list) ? list.slice(0, 80).map((s) => tidy(s, 16)) : []);

/** A clean copy of a saved atlas, or null when it is damaged. */
export function validateAtlas(raw) {
  if (!raw || typeof raw !== 'object' || ![raw.lines, raw.stations, raw.segments, raw.near, raw.left].every(Array.isArray)) return null;
  const { lines, stations, segments, near } = raw;
  if (!lines.length || lines.length > 80 || stations.length < 2 || stations.length > 1500 || segments.length > 3000 || near.length > stations.length) return null;
  const last = stations.length - 1;
  if (!stations.every((s) => Array.isArray(s) && typeof s[0] === 'string' && Math.abs(s[1]) <= 85 && Math.abs(s[2]) <= 180)) return null;
  if (!lines.every((l) => l && typeof l.n === 'string' && int(l.a, 0, last) && int(l.b, 0, last) && l.km >= 0 && l.km <= 1000)) return null;
  let length = 0;
  for (const s of segments) {
    if (!Array.isArray(s) || !int(s[0], 0, last) || !int(s[1], 0, last) || !Array.isArray(s[2]) || !s[2].length || !s[2].every((i) => int(i, 0, lines.length - 1)) || typeof s[3] !== 'string') return null;
    length += s[3].length;
    if (length > 400000 || !decode(s[3])?.length) return null;
  }
  if (!near.every((n) => Array.isArray(n) && int(n[0], 0, last))) return null;
  return {
    lines: lines.map((l) => ({ n: tidy(l.n, 16), a: l.a, b: l.b, km: l.km })),
    stations: stations.map((s) => [tidy(s[0], 60), s[1], s[2]]),
    segments: segments.map((s) => [s[0], s[1], [...s[2]], s[3]]),
    near: near.map((n) => [n[0], names(n[1]), names(n[2])]),
    left: names(raw.left),
  };
}

/** What a drawing asks of an atlas over and over. */
export function readAtlas(atlas) {
  const at = atlas.stations.map(() => new Set());
  for (const [a, b, lines] of atlas.segments) for (const i of lines) { at[a].add(i); at[b].add(i); }
  const near = new Map(atlas.near.map(([i, tram, rail]) => [i, { tram, rail }]));
  return {
    at: at.map((s) => [...s].sort((a, b) => a - b)),
    near,
    paths: atlas.segments.map((s) => decode(s[3])),
  };
}

/** The station of the atlas each stop of a poster's line belongs to, or -1. */
export function stationsOfLine(line) {
  const atlas = line.atlas;
  return line.stops.map((s) => {
    const name = stationName(line.city, s[0]);
    let best = -1, d = 2 * SAME_STATION_M;
    atlas.stations.forEach((st, k) => {
      if (st[0] !== name) return;
      const m = metres([s[1], s[2]], [st[1], st[2]]);
      if (m < d) { d = m; best = k; }
    });
    return best;
  });
}

/* ---------- from the library ---------- */

/** The atlas for a city and mode from a library like js/line-ui.js (or files read by a test). */
export async function loadAtlas(library, key, entry, city, mode) {
  const read = (kind) => Promise.all(city.lines.filter((l) => l.mode === kind).map(async (route) => ({ route, file: await library.line(entry, route) })));
  const [lines, trams, rails] = await Promise.all([read(mode), mode === 'metro' ? read('tram') : [], mode === 'metro' ? read('rail') : []]);
  return buildAtlas({ city: key, mode, lines, others: [...trams, ...rails] });
}

/** A poster's line as one of its collection, with the network of the data it was made from where the
 *  library still has that. The same line without a collection when series is ''. */
export async function asSeries(library, line, series) {
  const rest = { ...line };
  delete rest.series; delete rest.atlas;
  if (!series) return validateLine(rest);
  if (series !== line.mode || !SERIES[series]) return null;
  const index = await library.index(), now = index.cities[line.city];
  if (!now) return null;
  const kept = [now.version, ...(now.older || [])].includes(line.version);
  const entry = kept ? { ...now, version: line.version, path: `${line.city}/${line.version}/` } : now;
  const city = await library.city(entry);
  const atlas = await loadAtlas(library, line.city, entry, city, line.mode);
  return validateLine({ ...rest, series, atlas }, { strict: true });
}
