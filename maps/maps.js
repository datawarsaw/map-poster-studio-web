// SPDX-License-Identifier: MIT
// Worldwide map geometry for the poster renderer (js/scene.js).
// Reads vector tiles in the OpenMapTiles schema and returns the same { meta, layers }
// the packaged Warsaw data gives. Interface and integration notes: CONTRACT.md.
import { Clipper64, ClipType, FillRule, PolyTree64 } from './vendor/clipper2.js';
import { readTile } from './mvt.js';

export const MIN_RADIUS = 100, MAX_RADIUS = 20000, MAX_LAT = 85; // metres, metres, degrees

/** Credit line required on every poster made from this data (screen, PNG, PDF, print). */
export const ATTRIBUTION = '© OpenMapTiles · Map data © OpenStreetMap contributors, ODbL · www.openstreetmap.org/copyright';

const DEFAULTS = {
  // OpenFreeMap's public instance: production use, commercial use and printed media are allowed,
  // no key. For your own server, point this at the TileJSON of any OpenMapTiles-schema tile set.
  tileJson: 'https://tiles.openfreemap.org/planet',
  name: 'OpenFreeMap',
  // OpenFreeMap allows downloads of up to 3,000 tiles and 50 MB with 4 parallel requests.
  parallel: 4,
  maxTiles: 256,             // for one map, at any zoom
  maxDetailTiles: 81,        // at zoom 14; wider maps use zoom 13, which still has every street
  maxBytes: 50e6,            // for one map, counted after decompression, so stricter than the terms
  cacheBytes: 48e6,          // tiles kept in memory; the browser's HTTP cache holds them as well
  cacheScenes: 4,
  timeout: 20000,            // ms for one request
  retries: 2,
  deadline: 60000,           // ms for the whole loadMap call, however many tiles it needs
  tileJsonAge: 10 * 60e3,    // ms; tile addresses change with each weekly data release
  fetch: (...a) => globalThis.fetch(...a),
};

const KY = (Math.PI / 180) * 6371008.8; // metres per degree, same sphere as the packaged data
const ROAD = { motorway: 0, trunk: 1, primary: 1, secondary: 2, tertiary: 3, minor: 4 };
const GREEN = new Set(['park', 'grass', 'garden', 'recreation_ground', 'village_green']);
const MIN_AREA = { water: 300, parks: 1500 }; // m²
const WANTED = new Set(['water', 'landcover', 'transportation']);
const LAYERS = ['water', 'parks', 'road0', 'road1', 'road2', 'road3', 'road4'];
const UNIT = 4096;
const EDGE = 256; // tiles repeat about 64 units of their neighbours; areas this close to an edge may be shared

/** code: bad-input | network | timeout | http | bad-data | budget */
export class MapLoadError extends Error {
  constructor(code, message, options) { super(message, options); this.name = 'MapLoadError'; this.code = code; }
}

const pause = () => new Promise((r) => setTimeout(r));

export function createMapLoader(options = {}) {
  const cfg = { ...DEFAULTS, ...options };
  const tiles = new Map(), scenes = new Map(), inflight = new Map(), queue = [];
  let held = 0, busy = 0, address = null;

  /* ---------- network ---------- */

  async function slot(signal, job) {
    signal.throwIfAborted();
    if (busy >= cfg.parallel) {
      await new Promise((go, stop) => {
        const quit = () => { queue.splice(queue.indexOf(enter), 1); stop(signal.reason); };
        const enter = () => { signal.removeEventListener('abort', quit); go(); };
        signal.addEventListener('abort', quit, { once: true });
        queue.push(enter);
      });
    } else busy++;
    // A finished job hands its slot straight to the next in line, so `busy` never overshoots.
    try { return await job(); } finally { if (queue.length) queue.shift()(); else busy--; }
  }

  async function attempt(url, init, signal) {
    const timer = new AbortController();
    const clock = setTimeout(() => timer.abort(), cfg.timeout);
    try {
      const r = await cfg.fetch(url, {
        credentials: 'omit',
        // The provider identifies web apps by Referer. Origin only: never the page address.
        referrerPolicy: 'strict-origin',
        ...init, signal: AbortSignal.any([signal, timer.signal]),
      });
      if (r.status === 204 || r.status === 404) return { status: r.status, body: new Uint8Array(0) };
      if (!r.ok) {
        const e = new MapLoadError('http', `The map server answered HTTP ${r.status}.`);
        e.retry = r.status === 429 || r.status >= 500;
        e.wait = Number(r.headers.get('retry-after')) * 1000 || 0;
        throw e;
      }
      return { status: r.status, body: await inflate(new Uint8Array(await r.arrayBuffer())) };
    } catch (cause) {
      signal.throwIfAborted();
      if (cause instanceof MapLoadError) throw cause;
      const e = timer.signal.aborted
        ? new MapLoadError('timeout', 'The map server took too long to answer.', { cause })
        : new MapLoadError('network', 'The map server could not be reached.', { cause });
      e.retry = true;
      throw e;
    } finally { clearTimeout(clock); }
  }

  async function get(url, init, signal) {
    for (let n = 0; ; n++) {
      try { return await slot(signal, () => attempt(url, init, signal)); } catch (e) {
        // A server asking for a long wait is asking us to stop: report it instead of hammering.
        if (!e?.retry || n >= cfg.retries || e.wait > 10000) throw e;
        await sleep(Math.max(e.wait, 400 * 2 ** n), signal);
      }
    }
  }

  /** One request per key however many callers want it; it stops when the last of them gives up. */
  function shared(key, signal, start) {
    let job = inflight.get(key);
    if (!job) {
      const stop = new AbortController();
      job = { waiting: 0, stop };
      job.result = start(stop.signal).finally(() => { if (inflight.get(key) === job) inflight.delete(key); });
      job.result.catch(() => {});
      inflight.set(key, job);
    }
    job.waiting++;
    return new Promise((done, fail) => {
      const leave = () => {
        signal?.removeEventListener('abort', quit);
        if (--job.waiting === 0) { if (inflight.get(key) === job) inflight.delete(key); job.stop.abort(); }
      };
      const quit = () => { leave(); fail(signal.reason); };
      signal?.addEventListener('abort', quit, { once: true });
      job.result.then((v) => { if (!signal?.aborted) { leave(); done(v); } }, (e) => { if (!signal?.aborted) { leave(); fail(e); } });
    });
  }

  async function findTiles(signal, fresh) {
    if (!fresh && address && Date.now() - address.at < cfg.tileJsonAge) return address;
    return shared('tilejson', signal, async (stop) => {
      const { status, body } = await get(cfg.tileJson, { cache: fresh ? 'reload' : 'no-cache' }, stop);
      if (status !== 200) throw new MapLoadError('http', `The map server has no tile index (HTTP ${status}).`);
      let doc, template;
      try {
        doc = JSON.parse(new TextDecoder().decode(body));
        // Resolve relative addresses but leave the {z}/{x}/{y} placeholders readable.
        template = new URL(doc.tiles[0], cfg.tileJson).href.replaceAll('%7B', '{').replaceAll('%7D', '}');
      } catch (cause) { throw new MapLoadError('bad-data', 'The map server sent an unreadable tile index.', { cause }); }
      if (!/^https?:/.test(template) || !['{z}', '{x}', '{y}'].every((p) => template.includes(p))) {
        throw new MapLoadError('bad-data', 'The map server sent an unusable tile address.');
      }
      const maxzoom = Number.isInteger(doc.maxzoom) ? Math.min(14, doc.maxzoom) : 14;
      return address = { template, maxzoom, at: Date.now() };
    });
  }

  async function tile(template, z, x, y, signal) {
    const url = template.replace('{z}', z).replace('{x}', x).replace('{y}', y);
    let bytes = tiles.get(url);
    const cached = bytes !== undefined;
    if (cached) tiles.delete(url); // re-added below as the most recent
    else bytes = (await shared(url, signal, (stop) => get(url, {}, stop))).body;
    if (!tiles.has(url)) { tiles.set(url, bytes); if (!cached) held += bytes.length; }
    for (const [old, b] of tiles) {
      if (held <= cfg.cacheBytes) break;
      tiles.delete(old); held -= b.length;
    }
    return { x, y, url, bytes, cached };
  }

  /* ---------- one map ---------- */

  async function download(template, plan, signal) {
    const stop = new AbortController(), all = signal ? AbortSignal.any([signal, stop.signal]) : stop.signal;
    let bytes = 0, cached = 0;
    const urls = [];
    try {
      const got = await Promise.all(plan.tiles.map(async ({ x, y, wx }) => {
        const t = await tile(template, plan.z, wx, y, all);
        bytes += t.bytes.length; cached += t.cached;
        urls.push(t.url);
        if (bytes > cfg.maxBytes) throw new MapLoadError('budget', 'This area has too much map data. Choose a smaller one.');
        return { ...t, x };
      }));
      return { got, bytes, cached, urls };
    } finally { stop.abort(); } // one failure ends the rest
  }

  return async function loadMap({ lat, lon, radiusM, signal } = {}) {
    signal?.throwIfAborted();
    if (![lat, lon, radiusM].every(Number.isFinite)) throw new MapLoadError('bad-input', 'lat, lon and radiusM must be numbers.');
    if (Math.abs(lat) > MAX_LAT) throw new MapLoadError('bad-input', `Maps reach from ${MAX_LAT}° south to ${MAX_LAT}° north.`);
    if (radiusM < MIN_RADIUS || radiusM > MAX_RADIUS) throw new MapLoadError('bad-input', `radiusM must be between ${MIN_RADIUS} and ${MAX_RADIUS}.`);
    lon = wrapLon(lon);

    // An overall deadline for the whole call: per-request timeouts alone can add up to minutes
    // when many tiles queue behind a server that never answers.
    const clock = new AbortController();
    const timer = setTimeout(() => clock.abort(new MapLoadError('timeout', 'The map server took too long to answer.')), cfg.deadline);
    const all = signal ? AbortSignal.any([signal, clock.signal]) : clock.signal;
    const evict = (urls) => { for (const u of urls) { const b = tiles.get(u); if (b !== undefined) { tiles.delete(u); held -= b.length; } } };

    try {
      let from = await findTiles(all);
      const keyOf = () => [from.template, lat, lon, radiusM].join('|');
      const hit = scenes.get(keyOf());
      if (hit) { all.throwIfAborted(); scenes.delete(keyOf()); scenes.set(keyOf(), hit); return hit; }

      let plan = planTiles(lat, lon, radiusM, from.maxzoom, cfg);
      let data = await download(from.template, plan, all);
      if (data.bytes === 0) {
        // Bare ice, or tile addresses from a release the server has dropped: it answers both with
        // empty tiles. A fresh index tells them apart.
        const now = await findTiles(all, true);
        if (now.template !== from.template) {
          from = now;
          plan = planTiles(lat, lon, radiusM, from.maxzoom, cfg);
          data = await download(from.template, plan, all);
        }
      }
      let layers;
      try { layers = await assemble(data.got, plan, all); } catch (cause) {
        all.throwIfAborted();
        // The bytes that failed to parse stay cached; drop them so Try again refetches.
        evict(data.urls);
        throw new MapLoadError('bad-data', 'The map data for this place could not be read.', { cause });
      }
      const count = Object.fromEntries(LAYERS.map((n) => [n, layers[n].length]));
      const result = {
        scene: {
          meta: {
            licence: 'ODbL-1.0', attribution: ATTRIBUTION,
            licence_url: 'https://opendatacommons.org/licenses/odbl/1-0/',
            source_url: 'https://www.openstreetmap.org/copyright',
            origin: { lat, lon, mPerLat: KY, mPerLon: plan.kx }, half: radiusM,
            layers: LAYERS.map((name) => ({ name, count: count[name] })), streets: [],
            empty: LAYERS.every((n) => !count[n]),
            hasStreets: LAYERS.some((n) => n.startsWith('road') && count[n] > 0),
          },
          layers,
        },
        attribution: ATTRIBUTION,
        source: {
          name: cfg.name, schema: 'OpenMapTiles', tiles: from.template, zoom: plan.z,
          tileCount: plan.tiles.length, fromMemory: data.cached, bytes: data.bytes,
          links: [
            { label: '© OpenMapTiles', url: 'https://www.openmaptiles.org/' },
            { label: '© OpenStreetMap contributors', url: 'https://www.openstreetmap.org/copyright' },
            ...(cfg.name === 'OpenFreeMap' ? [{ label: 'OpenFreeMap', url: 'https://openfreemap.org' }] : []),
          ],
        },
      };
      all.throwIfAborted();
      scenes.set(keyOf(), result);
      if (scenes.size > cfg.cacheScenes) scenes.delete(scenes.keys().next().value);
      return result;
    } finally {
      clearTimeout(timer);
    }
  };
}

/** loadMap({ lat, lon, radiusM, signal }) -> Promise<{ scene, attribution, source }> */
export const loadMap = createMapLoader();

function sleep(ms, signal) {
  return new Promise((done, fail) => {
    const quit = () => { clearTimeout(t); fail(signal.reason); };
    const t = setTimeout(() => { signal.removeEventListener('abort', quit); done(); }, ms);
    signal.addEventListener('abort', quit, { once: true });
  });
}

/** Static hosts often serve .pbf files still gzipped, without saying so. */
async function inflate(bytes) {
  if (bytes[0] !== 0x1f || bytes[1] !== 0x8b) return bytes;
  const stream = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/* ---------- tile arithmetic ---------- */

export const wrapLon = (lon) => ((((lon + 180) % 360) + 360) % 360) - 180;
const tileX = (lon, n) => ((lon + 180) / 360) * n;
const tileY = (lat, n) => {
  const s = Math.sin((Math.max(-85.0511287, Math.min(85.0511287, lat)) * Math.PI) / 180);
  return (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n;
};

/**
 * Tiles covering the square. `x` keeps counting past the antimeridian so the map stays in one
 * piece; `wx` is the real column to ask the server for.
 */
export function planTiles(lat, lon, radiusM, maxzoom, { maxTiles, maxDetailTiles }) {
  const kx = KY * Math.cos((lat * Math.PI) / 180);
  const reach = radiusM * 1.01 + 30; // a little extra, so cut line ends stay out of sight
  const dx = reach / kx, dy = reach / KY;
  for (let z = maxzoom; z >= 0; z--) {
    const n = 2 ** z;
    const x0 = tileX(lon - dx, n), x1 = tileX(lon + dx, n);
    const y0 = tileY(lat + dy, n), y1 = tileY(lat - dy, n);
    const c0 = Math.floor(x0), c1 = Math.floor(x1), r0 = Math.max(0, Math.floor(y0)), r1 = Math.min(n - 1, Math.floor(y1));
    if ((c1 - c0 + 1) * (r1 - r0 + 1) > (z >= 14 ? Math.min(maxTiles, maxDetailTiles) : maxTiles)) continue;
    const tiles = [];
    for (let y = r0; y <= r1; y++) for (let x = c0; x <= c1; x++) tiles.push({ x, y, wx: ((x % n) + n) % n });
    // Geometry is worked on as whole numbers, 4096 to a tile, counted from tile (c0, r0).
    const box = [(x0 - c0) * UNIT, (y0 - r0) * UNIT, (x1 - c0) * UNIT, (y1 - r0) * UNIT].map(Math.round);
    const toMetres = (gx, gy) => [
      (((gx / UNIT + c0) / n) * 360 - 180 - lon) * kx,
      ((Math.atan(Math.sinh(Math.PI * (1 - (2 * (gy / UNIT + r0)) / n))) * 180) / Math.PI - lat) * KY,
    ];
    return { z, tiles, c0, r0, box, kx, toMetres };
  }
  throw new MapLoadError('budget', 'This area needs too many map tiles. Choose a smaller one.');
}

/* ---------- geometry ---------- */

async function assemble(got, plan, signal) {
  const areas = { water: [], parks: [] };
  const layers = Object.fromEntries(LAYERS.map((n) => [n, []]));
  const edge = { water: [], parks: [] };
  let since = performance.now();
  const rest = async () => {
    if (performance.now() - since < 25) return;
    await pause(); signal?.throwIfAborted(); since = performance.now();
  };
  for (const { x, y, bytes } of got) {
    const ox = (x - plan.c0) * UNIT, oy = (y - plan.r0) * UNIT;
    // Streets are cut exactly at the tile edge (round caps hide the join); neighbouring tiles
    // repeat a strip of each other, and that would otherwise be drawn twice.
    const cut = [Math.max(ox, plan.box[0]), Math.max(oy, plan.box[1]), Math.min(ox + UNIT, plan.box[2]), Math.min(oy + UNIT, plan.box[3])];
    readTile(bytes, WANTED, (layer, type, tags, rings, extent) => {
      const f = UNIT / extent;
      const place = (p) => { for (let i = 0; i < p.length; i += 2) { p[i] = ox + p[i] * f; p[i + 1] = oy + p[i + 1] * f; } return p; };
      if (layer === 'transportation') {
        if (type !== 2) return;
        const c = tags.class === 'path' && tags.subclass === 'pedestrian' ? 4 : Object.hasOwn(ROAD, tags.class) ? ROAD[tags.class] : -1;
        if (c < 0) return;
        for (const line of rings) for (const part of cutLine(place(line), cut)) layers[`road${c}`].push(toShape([part], plan));
      } else if (type === 3) {
        const into = layer === 'water'
          ? tags.class !== 'swimming_pool' && tags.brunnel !== 'tunnel' && areas.water
          : GREEN.has(tags.subclass) && areas.parks;
        if (into) for (const ring of rings) into.push(toPath(place(ring)));
      }
    });
    await rest();
    // Areas well inside a tile are finished here. Only those near its edge can meet a neighbour's.
    const inner = [Math.max(ox + EDGE, plan.box[0]), Math.max(oy + EDGE, plan.box[1]), Math.min(ox + UNIT - EDGE, plan.box[2]), Math.min(oy + UNIT - EDGE, plan.box[3])];
    for (const name of ['water', 'parks']) {
      for (const outline of dissolve(areas[name])) {
        if (within(outline.poly, inner)) collect(outline, plan, MIN_AREA[name], layers[name]);
        else paths(outline, edge[name]);
      }
      areas[name] = [];
      await rest();
    }
  }
  for (const name of ['water', 'parks']) {
    await pause(); signal?.throwIfAborted();
    for (const outline of dissolve(edge[name], plan.box)) collect(outline, plan, MIN_AREA[name], layers[name]);
  }
  return layers;
}

const toPath = (p) => { const out = []; for (let i = 0; i < p.length; i += 2) out.push({ x: Math.round(p[i]), y: Math.round(p[i + 1]) }); return out; };

/**
 * Merges areas, optionally cut to a rectangle, into outlines with nested holes and islands.
 * The renderer fills with the even-odd rule, so any overlap left in would show up as a hole.
 */
function dissolve(list, box) {
  if (!list.length) return [];
  const tree = new PolyTree64(), c = new Clipper64();
  c.preserveCollinear = false;
  c.addSubject(list);
  if (box) {
    const [x0, y0, x1, y1] = box;
    c.addClip([[{ x: x0, y: y0 }, { x: x1, y: y0 }, { x: x1, y: y1 }, { x: x0, y: y1 }]]);
  }
  if (!c.execute(box ? ClipType.Intersection : ClipType.Union, FillRule.NonZero, tree)) throw new Error('areas could not be joined');
  return children(tree);
}

const children = (node) => Array.from({ length: node.count }, (_, i) => node.child(i));
const within = (path, [x0, y0, x1, y1]) => path.every((p) => p.x > x0 && p.x < x1 && p.y > y0 && p.y < y1);
const paths = (node, out) => { out.push(node.poly); for (const c of children(node)) paths(c, out); };

/** node is an outline; its children are holes, and theirs are islands. */
function collect(node, plan, minArea, out) {
  const rings = [flat(node.poly)];
  if (area(rings[0], plan) < minArea) return; // too small to see, and so is all inside it
  for (const hole of children(node)) {
    const r = flat(hole.poly);
    if (area(r, plan) < minArea) continue;
    rings.push(r);
    for (const island of children(hole)) collect(island, plan, minArea, out);
  }
  out.push(toShape(rings, plan));
}

const flat = (path) => { const out = []; for (const p of path) out.push(p.x, p.y); return out; };

function area(r, plan) {
  let sum = 0;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) sum += r[j] * r[i + 1] - r[i] * r[j + 1];
  const [ax, ay] = plan.toMetres(r[0], r[1]), [bx, by] = plan.toMetres(r[0] + 64, r[1] + 64);
  return Math.abs((sum / 2) * ((bx - ax) / 64) * ((by - ay) / 64));
}

/** Parts of a line inside a rectangle. */
function cutLine(p, [x0, y0, x1, y1]) {
  const out = [];
  let part = null;
  for (let i = 2; i < p.length; i += 2) {
    const ax = p[i - 2], ay = p[i - 1], dx = p[i] - ax, dy = p[i + 1] - ay;
    let t0 = 0, t1 = 1;
    for (const [d, q] of [[-dx, ax - x0], [dx, x1 - ax], [-dy, ay - y0], [dy, y1 - ay]]) {
      if (d === 0) { if (q < 0) t0 = 2; } else if (d < 0) t0 = Math.max(t0, q / d); else t1 = Math.min(t1, q / d);
    }
    if (t0 >= t1) { part = null; continue; }
    if (!part || t0 > 0) out.push(part = [ax + t0 * dx, ay + t0 * dy]);
    part.push(ax + t1 * dx, ay + t1 * dy);
    if (t1 < 1) part = null;
  }
  return out;
}

function toShape(rings, plan) {
  const box = [Infinity, Infinity, -Infinity, -Infinity];
  return {
    rings: rings.map((r) => {
      const pts = new Float32Array(r.length);
      for (let i = 0; i < r.length; i += 2) {
        const [x, y] = plan.toMetres(r[i], r[i + 1]);
        pts[i] = x; pts[i + 1] = y;
        box[0] = Math.min(box[0], pts[i]); box[1] = Math.min(box[1], pts[i + 1]);
        box[2] = Math.max(box[2], pts[i]); box[3] = Math.max(box[3], pts[i + 1]);
      }
      return pts;
    }),
    box,
  };
}
