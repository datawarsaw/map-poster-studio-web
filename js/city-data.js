// SPDX-License-Identifier: MIT
// P15 City Art: building data from OpenStreetMap (© OpenStreetMap contributors, ODbL 1.0).
// Pure parsing and validation, plus the two ways of getting data: the packaged extracts in city/ and a
// request to a public Overpass server for any other place. Heights are never invented: each building
// says whether its height was mapped, estimated from its number of floors, or is not known.

export const LEVEL_M = 3; // metres per floor where only the number of floors is mapped
export const HEIGHT_MAPPED = 0, HEIGHT_FROM_LEVELS = 1, HEIGHT_UNKNOWN = 2;
export const MIN_RADIUS = 40, MAX_RADIUS = 700, DATA_MAX_RADIUS = 750;
export const MAX_BUILDINGS = 3500;
export const MAX_DATA_BYTES = 1.2e6; // of compact data kept inside a project
export const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter'];

export class CityError extends Error { name = 'CityError'; }
const fail = (why) => { throw new CityError(why); };
const M_DEG = 111195.08;
const tidy = (s) => String(s ?? '').replace(/\p{Cc}+/gu, ' ').trim();

export function overpassQuery(lat, lon, radius) {
  const dLat = radius / M_DEG, dLon = radius / (M_DEG * Math.cos((lat * Math.PI) / 180));
  const box = [lat - dLat, lon - dLon, lat + dLat, lon + dLon].map((v) => v.toFixed(6)).join(',');
  return `[out:json][timeout:45][maxsize:67108864];(`
    + `way["building"](${box});relation["building"](${box});way["building:part"](${box});relation["building:part"](${box});`
    + `way["highway"~"^(motorway|trunk|primary|secondary|tertiary|residential|unclassified|living_street|pedestrian|service)$"](${box});`
    + `way["natural"="water"](${box});relation["natural"="water"](${box});way["leisure"="park"](${box});way["landuse"="grass"](${box});`
    + `);out geom;`;
}

/** A length tag in metres: "12", "12.5 m", "40 ft", "40'". NaN when it is not one. */
export function parseLength(text) {
  const m = /^\s*(\d+(?:[.,]\d+)?)\s*(m|metres?|meters?|ft|feet|')?\s*$/i.exec(String(text ?? ''));
  if (!m) return NaN;
  const v = Number(m[1].replace(',', '.'));
  return /^(ft|feet|')$/i.test(m[2] || '') ? v * 0.3048 : v;
}

/** { h, min, src }: height and base in metres and where the height comes from. h is null when unknown. */
export function heightOf(tags) {
  const levels = Number(String(tags['building:levels'] ?? '').replace(',', '.'));
  const minLevel = Number(tags['building:min_level']);
  let h = parseLength(tags.height), src = HEIGHT_MAPPED;
  if (!(h > 0 && h < 900)) {
    h = levels > 0 && levels < 250 ? levels * LEVEL_M : null;
    src = h ? HEIGHT_FROM_LEVELS : HEIGHT_UNKNOWN;
  }
  let min = parseLength(tags.min_height);
  if (!(min > 0)) min = minLevel > 0 ? minLevel * LEVEL_M : 0;
  if (h === null || min >= h) min = 0;
  return { h, min, src };
}

export const ROOF_SHAPES = ['flat', 'gabled', 'hipped', 'pyramidal', 'skillion', 'half-hipped', 'gambrel', 'mansard', 'dome', 'onion', 'round', 'cone'];
const COMPASS = { N: 0, NNE: 22, NE: 45, ENE: 67, E: 90, ESE: 112, SE: 135, SSE: 157, S: 180, SSW: 202, SW: 225, WSW: 247, W: 270, WNW: 292, NW: 315, NNW: 337 };

/** The mapped roof: [shape, height in dm or 0, slope direction in degrees or -1, ridge across (0/1)], or
 *  null for a flat or unmapped one. In OpenStreetMap "height" includes the roof; floors do not. */
export function roofOf(tags) {
  const shape = String(tags['roof:shape'] ?? '').trim().toLowerCase();
  const at = ROOF_SHAPES.indexOf(shape);
  if (at <= 0) return null;
  let h = parseLength(tags['roof:height']);
  if (!(h > 0 && h < 100)) {
    const levels = Number(tags['roof:levels']);
    h = levels > 0 && levels < 10 ? levels * LEVEL_M : 0;
  }
  const d = tags['roof:direction'], deg = Object.hasOwn(COMPASS, String(d).toUpperCase()) ? COMPASS[String(d).toUpperCase()] : Number(d);
  return [at, Math.round(h * 10), d !== undefined && Number.isFinite(deg) ? ((Math.round(deg) % 360) + 360) % 360 : -1, tags['roof:orientation'] === 'across' ? 1 : 0];
}

/** Join the member ways of a relation into closed rings of [lat, lon]; open leftovers are dropped. */
export function joinRings(ways) {
  const key = (p) => `${p[0].toFixed(7)},${p[1].toFixed(7)}`;
  const left = ways.filter((w) => w.length > 1).map((w) => [...w]), rings = [];
  while (left.length) {
    const ring = left.pop();
    while (key(ring[0]) !== key(ring[ring.length - 1])) {
      const end = key(ring[ring.length - 1]);
      const i = left.findIndex((w) => key(w[0]) === end || key(w[w.length - 1]) === end);
      if (i < 0) break;
      const [next] = left.splice(i, 1);
      if (key(next[0]) !== end) next.reverse();
      ring.push(...next.slice(1));
    }
    if (ring.length > 3 && key(ring[0]) === key(ring[ring.length - 1])) rings.push(ring.slice(0, -1));
  }
  return rings;
}

const ROADS = { motorway: 0, trunk: 0, primary: 0, secondary: 1, tertiary: 1, residential: 2, unclassified: 2, living_street: 2, pedestrian: 2, service: 3 };

/** Overpass "out geom" JSON to the compact form kept in projects and in city/*.json. Coordinates are whole
 *  decimetres east and north of (lat, lon). */
export function parseOverpass(json, lat, lon, radius) {
  if (!json || !Array.isArray(json.elements)) fail('The map server sent something that is not building data.');
  if (json.remark && /runtime error|timed out|out of memory/i.test(json.remark)) fail('The map server gave up on this area. Try a smaller one.');
  const kx = M_DEG * Math.cos((lat * Math.PI) / 180) * 10, ky = M_DEG * 10;
  const local = (p) => [Math.round((p[1] - lon) * kx), Math.round((p[0] - lat) * ky)];
  const flat = (ring) => {
    const out = [];
    let was = '';
    for (const p of ring) {
      const [x, y] = local(p), k = `${x},${y}`;
      if (k !== was) out.push(x, y);
      was = k;
    }
    return out;
  };
  const geom = (g) => (Array.isArray(g) ? g.filter(Boolean).map((p) => [p.lat, p.lon]) : []);
  const ringsOf = (el) => {
    if (el.type === 'way') {
      const g = geom(el.geometry);
      const closed = g.length > 3 && g[0][0] === g[g.length - 1][0] && g[0][1] === g[g.length - 1][1];
      return closed ? [g.slice(0, -1)] : [];
    }
    const members = (el.members || []).filter((m) => m.type === 'way');
    return [...joinRings(members.filter((m) => m.role !== 'inner').map((m) => geom(m.geometry))),
      ...joinRings(members.filter((m) => m.role === 'inner').map((m) => geom(m.geometry)))];
  };
  const b = [], roads = [], water = [], green = [], seen = new Set();
  for (const el of json.elements) {
    const tags = el.tags || {}, id = `${el.type[0]}${el.id}`;
    if (seen.has(id)) continue;
    seen.add(id);
    const isPart = tags['building:part'] && tags['building:part'] !== 'no';
    const isBuilding = tags.building && tags.building !== 'no';
    if (isPart || isBuilding) {
      if (tags.location === 'underground' || Number(tags.layer) < 0) continue;
      const rings = ringsOf(el).map(flat).filter((r) => r.length >= 6);
      if (!rings.length) continue;
      let { h, min, src } = heightOf(tags);
      const roof = roofOf(tags);
      if (roof && src === HEIGHT_FROM_LEVELS) h += roof[1] / 10; // floors stop at the eaves
      const name = tidy(tags.name || [tags['addr:street'], tags['addr:housenumber']].filter(Boolean).join(' ')).slice(0, 60);
      b.push([id, isBuilding ? 0 : 1, h === null ? null : Math.round(h * 10), src, Math.round(min * 10), name, rings, ...(roof ? [roof] : [])]);
    } else if (tags.highway && Object.hasOwn(ROADS, tags.highway) && el.type === 'way') {
      if (tags.tunnel && tags.tunnel !== 'no') continue;
      const line = flat(geom(el.geometry));
      if (line.length >= 4) roads.push([ROADS[tags.highway], line]);
    } else if (tags.natural === 'water' || tags.leisure === 'park' || tags.landuse === 'grass') {
      const rings = ringsOf(el).map(flat).filter((r) => r.length >= 6);
      if (rings.length) (tags.natural === 'water' ? water : green).push(rings);
    }
  }
  if (b.length > MAX_BUILDINGS) fail(`This area has ${b.length} buildings, more than the ${MAX_BUILDINGS} a poster draws. Choose a smaller one.`);
  return {
    v: 1, o: [Number(lat.toFixed(6)), Number(lon.toFixed(6))], r: Math.round(radius),
    asOf: String(json.osm3s?.timestamp_osm_base || '').slice(0, 10), b, roads, water, green,
  };
}

const ints = (a, min) => Array.isArray(a) && a.length >= min && a.length % 2 === 0 && a.length <= 20000
  && a.every((v) => Number.isInteger(v) && Math.abs(v) < 1e6);

/** A clean copy of compact data, or a CityError. Nothing from a file is trusted. */
export function validateData(raw) {
  const bad = () => fail('Its building data is damaged.');
  if (!raw || typeof raw !== 'object' || raw.v !== 1 || !Array.isArray(raw.o) || !raw.o.every(Number.isFinite)) bad();
  if (Math.abs(raw.o[0]) > 85 || Math.abs(raw.o[1]) > 180) bad();
  if (!Array.isArray(raw.b) || raw.b.length > MAX_BUILDINGS * 2) bad();
  const rings = (list) => (Array.isArray(list) && list.length && list.length <= 500 && list.every((r) => ints(r, 6)) ? list.map((r) => [...r]) : bad());
  const height = (v) => (v === null || (Number.isInteger(v) && v > 0 && v < 9000) ? v : bad());
  return {
    v: 1, o: [raw.o[0], raw.o[1]], r: Number.isFinite(raw.r) ? Math.min(2000, Math.max(MIN_RADIUS, raw.r)) : DATA_MAX_RADIUS,
    asOf: /^\d{4}-\d\d-\d\d$/.test(raw.asOf) ? raw.asOf : '',
    b: raw.b.map((e) => {
      if (!Array.isArray(e) || !/^[wr]\d{1,15}$/.test(e[0]) || ![0, 1].includes(e[1]) || ![0, 1, 2].includes(e[3])) bad();
      const r = e[7];
      if (r !== undefined && !(Array.isArray(r) && r.length === 4 && r.every(Number.isInteger) && r[0] > 0 && r[0] < ROOF_SHAPES.length && r[1] >= 0 && r[1] < 1000)) bad();
      return [e[0], e[1], height(e[2]), e[3], Number.isInteger(e[4]) && e[4] > 0 ? e[4] : 0, tidy(e[5]).slice(0, 60), rings(e[6]), ...(r ? [[...r]] : [])];
    }),
    roads: (Array.isArray(raw.roads) ? raw.roads : []).slice(0, 20000).map((e) => (Array.isArray(e) && [0, 1, 2, 3].includes(e[0]) && ints(e[1], 4) ? [e[0], [...e[1]]] : bad())),
    water: (Array.isArray(raw.water) ? raw.water : []).slice(0, 2000).map(rings),
    green: (Array.isArray(raw.green) ? raw.green : []).slice(0, 4000).map(rings),
    ...(raw.terrain && { terrain: validTerrain(raw.terrain, bad) }),
    ...(raw.model && { model: validModel(raw.model, rings, bad) }),
    ...(Array.isArray(raw.credits) && { credits: raw.credits.slice(0, 6).map((c) => tidy(c).slice(0, 160)) }),
    ...(typeof raw.modelSource === 'string' && { modelSource: tidy(raw.modelSource).slice(0, 160) }),
  };
}

export const MAX_TERRAIN_POINTS = 45000, MAX_FACETS = 40000;

/** A grid of ground heights: z[row * nx + col] in dm above base (m); rows run south to north from (x0, y0). */
function validTerrain(t, bad) {
  const ok = t && [t.x0, t.y0, t.step, t.nx, t.ny].every(Number.isInteger) && t.step >= 10 && t.nx >= 2 && t.ny >= 2
    && t.nx * t.ny <= MAX_TERRAIN_POINTS && Number.isFinite(t.base) && Array.isArray(t.z) && t.z.length === t.nx * t.ny
    && t.z.every((v) => Number.isInteger(v) && v > -20000 && v < 100000);
  if (!ok) bad();
  return { x0: t.x0, y0: t.y0, step: t.step, nx: t.nx, ny: t.ny, base: t.base, z: [...t.z], source: tidy(t.source).slice(0, 160), datum: tidy(t.datum).slice(0, 40) };
}

/** Surveyed roofs: [building id, [[c, sx, sy, rings]]]; the top at (x, y) dm is c + (sx·x + sy·y) / 10000. */
function validModel(model, rings, bad) {
  let facets = 0;
  if (!Array.isArray(model) || model.length > MAX_BUILDINGS) bad();
  return model.map((e) => {
    if (!Array.isArray(e) || !/^[wr]\d{1,15}$/.test(e[0]) || !Array.isArray(e[1])) bad();
    facets += e[1].length;
    if (facets > MAX_FACETS) bad();
    return [e[0], e[1].map((f) => {
      if (!Array.isArray(f) || ![f[0], f[1], f[2]].every((v) => Number.isInteger(v) && Math.abs(v) < 2e8)) bad();
      return [f[0], f[1], f[2], rings(f[3])];
    })];
  });
}

/** Keep only what lies within reach metres of the data's centre (for a project file of reasonable size). */
export function cropData(data, reach) {
  const far = reach * 10;
  const near = (ring) => {
    for (let i = 0; i < ring.length; i += 2) if (Math.abs(ring[i]) <= far && Math.abs(ring[i + 1]) <= far) return true;
    return false;
  };
  return {
    ...data, r: Math.round(reach),
    b: data.b.filter((e) => e[6].some(near)),
    roads: data.roads.filter((e) => near(e[1])),
    water: data.water.filter((r) => r.some(near)),
    green: data.green.filter((r) => r.some(near)),
  };
}

/** Ask a public Overpass server for a place; a second server is tried when the first fails. */
export async function fetchCity(lat, lon, radius, { signal, fetcher = fetch, servers = OVERPASS } = {}) {
  const body = `data=${encodeURIComponent(overpassQuery(lat, lon, radius))}`;
  let why = 'The building data server could not be reached. Check your connection.';
  for (const url of servers) {
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 60000);
    const abort = () => stop.abort();
    signal?.addEventListener('abort', abort);
    try {
      const res = await fetcher(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body, signal: stop.signal, credentials: 'omit' });
      if (res.status === 429 || res.status === 504) { why = 'The building data server is busy. Try again in a minute.'; continue; }
      if (!res.ok) { why = `The building data server answered with an error (${res.status}).`; continue; }
      return parseOverpass(await res.json(), lat, lon, radius);
    } catch (err) {
      if (signal?.aborted) throw err;
      if (err instanceof CityError) why = err.message;
      else if (stop.signal.aborted) why = 'The building data server took too long. Try a smaller area.';
    } finally {
      clearTimeout(timer);
      signal?.removeEventListener('abort', abort);
    }
  }
  return fail(why);
}

/* ---------- packaged extracts ---------- */

export const CITY_FRAMES = {
  warsaw: { title: 'Warszawa', subtitle: 'Śródmieście', country: 'Poland', lat: 52.2318, lon: 21.006, radius: 330, file: 'city/warsaw.json', view: { yaw: 30, pitch: 40 } },
  helsinki: { title: 'Helsinki', subtitle: 'Kruununhaka · Senaatintori', country: 'Finland', lat: 60.1697, lon: 24.9526, radius: 300, file: 'city/helsinki.json', view: { yaw: 20, pitch: 42 } },
};

const packaged = new Map(); // id: data, or a promise of it

/** The data of a packaged frame if it is already here, else null. */
export const packagedData = (id) => {
  const d = packaged.get(id);
  return d && !d.then ? d : null;
};

export function loadPackaged(id, fetcher = fetch) {
  if (!Object.hasOwn(CITY_FRAMES, id)) return Promise.reject(new CityError('This studio does not have that city frame.'));
  const had = packaged.get(id);
  if (had) return Promise.resolve(had);
  const job = fetcher(CITY_FRAMES[id].file)
    .then((res) => (res.ok ? res.json() : fail('The city data could not be loaded.')))
    .then((raw) => {
      const data = validateData(raw);
      packaged.set(id, data);
      return data;
    })
    .catch((err) => { packaged.delete(id); throw err; });
  packaged.set(id, job);
  return job;
}

/** For tests and tools: hand over packaged data read from disk. */
export const setPackaged = (id, data) => packaged.set(id, data);
