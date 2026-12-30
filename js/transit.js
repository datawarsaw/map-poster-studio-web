// SPDX-License-Identifier: MIT
// Transit Art (P6.1): streaming local static GTFS ZIP import (no full-file RAM buffering),
// lazy schematic stops/stop_times fallback, strict safety limits, natural sorting,
// trip/shape deduplication, dense-network rendering, validation and framing.
// Pure module: zero imports, shared by preview, PNG, PDF, SVG, print and project validation.
// A transit layer is read locally in the browser and never uploaded.

export const MAX_ZIP_BYTES = 180 * 1024 * 1024; // full metropolitan feeds (Warsaw ~90 MB, HSL ~79 MB)
export const MAX_ENTRY_BYTES = 128 * 1024 * 1024; // per-entry limit for agency/routes/trips/shapes/stops
export const MAX_STOP_TIMES_BYTES = 600 * 1024 * 1024; // streamed line-by-line only when shapes are missing
export const MAX_ZIP_ENTRIES = 200;
export const MAX_ROUTES = 60; // max selected routes kept on one poster

/** Selectable graphic styles for the transit layer (P8). 'classic' is the P6/P7 default. */
export const TRANSIT_STYLES = {
  classic: { name: 'Classic', about: 'Route colours with a tight paper halo.' },
  metro: { name: 'Metro', about: 'Bold transit-map strokes with stronger separation.' },
  monochrome: { name: 'Accent', about: 'Every line drawn in the poster accent colour.' },
  schematic: { name: 'Technical', about: 'Fine technical lines with terminal stop nodes.' },
};
export const MAX_SHAPES_PER_ROUTE = 12; // representative unique shapes kept per route in catalog
export const MAX_LINES_PER_ROUTE = 40;
export const MAX_TOTAL_LINES = 240;
export const MAX_POINTS = 14000; // total points across all rendered routes after thinning
export const MAX_STOPS_DRAWN = 2500; // vertex dots in schematic mode
const MAX_LAT = 85;
const FINE = 2; // metres initial Douglas-Peucker tolerance
const RUN = 1000;
const M_PER_DEG = 111195.08;
const YIELD_EVERY = 25000;

const WANTED_FILES = new Set(['agency.txt', 'routes.txt', 'trips.txt', 'shapes.txt', 'stops.txt', 'stop_times.txt', 'calendar.txt', 'calendar_dates.txt', 'frequencies.txt']); // calendars: railway posters; frequencies: tools/verify_transit_data.mjs

/** Thrown with a message meant for people. */
export class TransitError extends Error { name = 'TransitError'; }
const bad = (why) => { throw new TransitError(why); };

const turn = (d) => d - 360 * Math.round(d / 360);
const cos = (lat) => Math.cos((lat * Math.PI) / 180);
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const tidy = (s, max = 120) => String(s ?? '').replace(/\p{Cc}+/gu, ' ').trim().slice(0, max);
const naturalCmp = (a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });
const breathe = () => new Promise((r) => setTimeout(r, 0));

/** Human-readable GTFS route type family (supports standard 0–12 and extended 100–1700). */
export const ROUTE_TYPES = [
  { key: 'tram', label: 'Tram', codes: [0] },
  { key: 'metro', label: 'Metro', codes: [1] },
  { key: 'rail', label: 'Rail', codes: [2] },
  { key: 'bus', label: 'Bus', codes: [3, 11] },
  { key: 'ferry', label: 'Ferry', codes: [4] },
  { key: 'other', label: 'Other', codes: [5, 6, 7, 12] },
];

export function routeTypeFamily(rawType) {
  const n = Number(rawType);
  if (!Number.isFinite(n)) return 'other';
  if (n === 0 || (n >= 900 && n < 1000)) return 'tram';
  if (n === 1 || (n >= 400 && n < 500)) return 'metro';
  if (n === 2 || (n >= 100 && n < 200) || (n >= 300 && n < 400)) return 'rail';
  if (n === 3 || n === 11 || (n >= 700 && n < 900)) return 'bus';
  if (n === 4 || (n >= 1000 && n < 1100)) return 'ferry';
  return 'other';
}

export function normalizeHex(raw) {
  if (typeof raw !== 'string') return null;
  const m = /^\s*#?([0-9a-f]{6})\s*$/i.exec(raw);
  return m ? `#${m[1].toUpperCase()}` : null;
}

/* ---------- sliceable source (works for Blob/File AND Uint8Array/ArrayBuffer) ---------- */

function toSource(input) {
  if (typeof Blob !== 'undefined' && input instanceof Blob) {
    return {
      size: input.size,
      sliceBytes: async (start, end) => new Uint8Array(await input.slice(start, end).arrayBuffer()),
      sliceStream: (start, end) => input.slice(start, end).stream(),
    };
  }
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  return {
    size: bytes.byteLength,
    sliceBytes: async (start, end) => bytes.subarray(start, end),
    sliceStream: (start, end) => new ReadableStream({
      start(ctrl) {
        const CHUNK = 65536;
        for (let i = start; i < end; i += CHUNK) ctrl.enqueue(bytes.subarray(i, Math.min(end, i + CHUNK)));
        ctrl.close();
      },
    }),
  };
}

const u16 = (v, o) => v.getUint16(o, true);
const u32 = (v, o) => v.getUint32(o, true);

function safeEntryName(raw) {
  const clean = raw.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!clean || clean.endsWith('/') || clean.split('/').some((seg) => seg === '..')) return null;
  const parts = clean.split('/');
  if (parts.length > 2) return null; // allow root or single top-level folder
  return parts.at(-1).toLowerCase();
}

/** Read only the ZIP End-of-Central-Directory & Central Directory using tail slicing (zero full-file copy). */
export async function indexGtfsZip(input, { maxZipBytes = MAX_ZIP_BYTES } = {}) {
  const src = toSource(input);
  if (!src.size) bad('The file is empty.');
  if (src.size > maxZipBytes) bad(`The GTFS ZIP is larger than ${Math.round(maxZipBytes / 1048576)} MB.`);
  if (src.size < 22) bad('It is not a valid ZIP file.');

  const tailStart = Math.max(0, src.size - 65557);
  const tail = await src.sliceBytes(tailStart, src.size);
  const tv = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
  let eocd = -1;
  for (let i = tail.byteLength - 22; i >= 0; i--) {
    if (u32(tv, i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) bad('It is not a valid ZIP file (missing directory).');

  const diskNo = u16(tv, eocd + 4);
  const cdDisk = u16(tv, eocd + 6);
  const entryCount = u16(tv, eocd + 10);
  const cdSize = u32(tv, eocd + 12);
  const cdOffset = u32(tv, eocd + 16);
  if (diskNo !== 0 || cdDisk !== 0) bad('Multi-part ZIP files are not supported.');
  if (entryCount === 0xffff || cdSize === 0xffffffff || cdOffset === 0xffffffff) {
    bad('ZIP64 archives are not supported.');
  }
  if (entryCount > MAX_ZIP_ENTRIES) bad(`The ZIP has more than ${MAX_ZIP_ENTRIES} entries.`);
  if (cdOffset + cdSize > src.size) bad('The ZIP directory is damaged.');

  const cd = await src.sliceBytes(cdOffset, cdOffset + cdSize);
  const cv = new DataView(cd.buffer, cd.byteOffset, cd.byteLength);
  const dec = new TextDecoder('utf-8', { fatal: false });
  const entries = new Map();
  let pos = 0;

  for (let i = 0; i < entryCount; i++) {
    if (pos + 46 > cd.byteLength || u32(cv, pos) !== 0x02014b50) bad('The ZIP directory is damaged.');
    const flags = u16(cv, pos + 8);
    const method = u16(cv, pos + 10);
    const compSize = u32(cv, pos + 20);
    const uncompSize = u32(cv, pos + 24);
    const nameLen = u16(cv, pos + 28);
    const extraLen = u16(cv, pos + 30);
    const commentLen = u16(cv, pos + 32);
    const localOff = u32(cv, pos + 42);
    if (pos + 46 + nameLen + extraLen + commentLen > cd.byteLength) bad('The ZIP directory is truncated.');
    const rawName = dec.decode(cd.subarray(pos + 46, pos + 46 + nameLen));
    pos += 46 + nameLen + extraLen + commentLen;

    const base = safeEntryName(rawName);
    if (!base || !WANTED_FILES.has(base)) continue;
    if (flags & 1) bad('Encrypted ZIP files are not supported.');
    if (method !== 0 && method !== 8) bad(`${base} uses an unsupported ZIP compression method.`);
    entries.set(base, { base, method, compSize, uncompSize, localOff });
  }
  return { src, entries };
}

/** Stream a single ZIP entry as decompressed byte chunks while strictly enforcing `maxBytes`. */
export async function openEntryStream(zip, entry, maxBytes) {
  if (entry.uncompSize > maxBytes) bad(`${entry.base} exceeds the ${Math.round(maxBytes / 1048576)} MB safety limit.`);
  const { src } = zip;
  if (entry.localOff + 30 > src.size) bad(`Entry ${entry.base} is truncated.`);
  const head = await src.sliceBytes(entry.localOff, entry.localOff + 30);
  const hv = new DataView(head.buffer, head.byteOffset, head.byteLength);
  if (u32(hv, 0) !== 0x04034b50) bad(`Entry ${entry.base} is damaged.`);
  const lNameLen = u16(hv, 26);
  const lExtraLen = u16(hv, 28);
  const dataStart = entry.localOff + 30 + lNameLen + lExtraLen;
  if (dataStart + entry.compSize > src.size) bad(`Entry ${entry.base} is truncated.`);

  let stream = src.sliceStream(dataStart, dataStart + entry.compSize);
  if (entry.method === 8) {
    if (typeof DecompressionStream === 'undefined') bad('This browser cannot unpack compressed ZIP files.');
    stream = stream.pipeThrough(new DecompressionStream('deflate-raw'));
  }

  let seen = 0;
  return stream.pipeThrough(new TransformStream({
    transform(chunk, ctrl) {
      seen += chunk.byteLength;
      if (seen > maxBytes) {
        ctrl.error(new TransitError(`${entry.base} exceeds the ${Math.round(maxBytes / 1048576)} MB safety limit.`));
        return;
      }
      ctrl.enqueue(chunk);
    },
  }));
}

/** Compatibility helper: read wanted GTFS files into strings (used by small tests/fixtures). */
export async function readGtfsZip(input, { maxZipBytes = MAX_ZIP_BYTES, maxEntryBytes = MAX_ENTRY_BYTES, maxTotalBytes = MAX_ENTRY_BYTES * 2 } = {}) {
  const zip = await indexGtfsZip(input, { maxZipBytes });
  const files = {};
  const dec = new TextDecoder('utf-8', { fatal: false });
  let total = 0;
  for (const [name, entry] of zip.entries) {
    if (entry.uncompSize > maxEntryBytes) bad(`${name} exceeds the ${Math.round(maxEntryBytes / 1048576)} MB safety limit.`);
    const stream = await openEntryStream(zip, entry, maxEntryBytes);
    const reader = stream.getReader();
    const chunks = [];
    let size = 0;
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        total += value.byteLength;
        if (total > maxTotalBytes) bad(`The unpacked GTFS files exceed ${Math.round(maxTotalBytes / 1048576)} MB.`);
        chunks.push(value);
      }
    } catch (err) {
      if (err instanceof TransitError) throw err;
      bad('The ZIP file appears to be damaged.');
    }
    const merged = new Uint8Array(size);
    let at = 0;
    for (const c of chunks) { merged.set(c, at); at += c.byteLength; }
    files[name] = dec.decode(merged);
  }
  return files;
}

/* ---------- streaming RFC 4180 CSV parser ---------- */

/** Stream CSV rows from a ReadableStream<Uint8Array> without buffering the whole file in memory. */
export async function streamCsvRows(stream, neededCols, onRow, { yieldEvery = YIELD_EVERY } = {}) {
  const reader = stream.getReader();
  const dec = new TextDecoder('utf-8', { fatal: false });
  let header = null;
  let colMap = null; // array of [colName, index]
  let row = [];
  let field = '';
  let inQuote = false;
  let sawCR = false;
  let firstChunk = true;
  let rowCount = 0;

  const emitRow = () => {
    if (row.length === 1 && row[0] === '') { row = []; return; }
    if (!header) {
      header = row.map((h) => h.trim().toLowerCase());
      colMap = neededCols
        ? neededCols.map((c) => [c, header.indexOf(c)]).filter(([, idx]) => idx >= 0)
        : header.map((c, idx) => [c, idx]);
    } else {
      const obj = {};
      for (const [h, idx] of colMap) obj[h] = row[idx] ?? '';
      onRow(obj);
      rowCount++;
    }
    row = [];
  };

  try {
    for (;;) {
      const { done, value } = await reader.read();
      const text = done ? dec.decode() : dec.decode(value, { stream: true });
      let s = text;
      if (firstChunk && s.length) {
        if (s.charCodeAt(0) === 0xfeff) s = s.slice(1);
        firstChunk = false;
      }
      for (let i = 0; i < s.length; i++) {
        const ch = s[i];
        if (sawCR) {
          sawCR = false;
          if (ch === '\n') continue;
        }
        if (inQuote) {
          if (ch === '"') {
            if (i + 1 < s.length && s[i + 1] === '"') { field += '"'; i++; }
            else inQuote = false;
          } else field += ch;
        } else if (ch === '"') {
          inQuote = true;
        } else if (ch === ',') {
          row.push(field); field = '';
        } else if (ch === '\r') {
          row.push(field); field = '';
          emitRow();
          sawCR = true;
        } else if (ch === '\n') {
          row.push(field); field = '';
          emitRow();
        } else {
          field += ch;
        }
      }
      if (done) break;
      if (yieldEvery && rowCount > 0 && rowCount % yieldEvery < 100) await breathe();
    }
  } catch (err) {
    if (err instanceof TransitError) throw err;
    bad('The ZIP file appears to be damaged.');
  }
  if (field !== '' || row.length) {
    row.push(field);
    emitRow();
  }
  return rowCount;
}

/** Synchronous RFC 4180 CSV parser (kept for compatibility and unit tests). */
export function parseCsvRows(text, neededCols = null) {
  const s = text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
  const rows = [];
  let row = [];
  let field = '';
  let inQuote = false;
  for (let i = 0; i < s.length; i++) {
    const ch = s[i];
    if (inQuote) {
      if (ch === '"') {
        if (s[i + 1] === '"') { field += '"'; i++; }
        else inQuote = false;
      } else field += ch;
    } else if (ch === '"') {
      inQuote = true;
    } else if (ch === ',') {
      row.push(field); field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && s[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else field += ch;
  }
  if (field !== '' || row.length) {
    row.push(field);
    if (row.length > 1 || row[0] !== '') rows.push(row);
  }
  if (!rows.length) return [];
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const keep = neededCols
    ? header.map((h, i) => (neededCols.includes(h) ? [h, i] : null)).filter(Boolean)
    : header.map((h, i) => [h, i]);
  const out = [];
  for (let r = 1; r < rows.length; r++) {
    const vals = rows[r];
    const obj = {};
    for (const [h, i] of keep) obj[h] = vals[i] ?? '';
    out.push(obj);
  }
  return out;
}

/* ---------- streaming full-feed GTFS loader ---------- */

function sortCatalog(routes, attribution, hasShapes) {
  const familyOrder = Object.fromEntries(ROUTE_TYPES.map((f, i) => [f.key, i]));
  routes.sort((a, b) =>
    (familyOrder[a.family] - familyOrder[b.family])
    || naturalCmp(a.name, b.name)
    || naturalCmp(a.id, b.id));
  const mode = routes.some((r) => r.source === 'shapes')
    ? (routes.every((r) => r.source === 'shapes') ? 'shapes' : 'mixed')
    : 'schematic';
  return {
    attribution,
    mode,
    hasShapes,
    routes,
    families: ROUTE_TYPES.filter((f) => routes.some((r) => r.family === f.key)).map((f) => f.key),
  };
}

/**
 * Load and index a GTFS ZIP directly from a File, Blob, Uint8Array, or ArrayBuffer using streaming decompression.
 * Never loads the entire ZIP or stop_times.txt into RAM. Skips stop_times.txt completely when shapes cover all routes.
 */
export async function loadGtfsZip(input, { onProgress = () => {} } = {}) {
  onProgress('Inspecting GTFS archive…');
  const zip = await indexGtfsZip(input);
  const { entries } = zip;
  if (!entries.has('routes.txt') || !entries.has('trips.txt')) {
    bad('A GTFS feed must contain at least routes.txt and trips.txt.');
  }

  // 1. agency.txt (optional)
  let attribution = '';
  if (entries.has('agency.txt')) {
    const names = [];
    await streamCsvRows(await openEntryStream(zip, entries.get('agency.txt'), MAX_ENTRY_BYTES), ['agency_name'], (r) => {
      const n = tidy(r.agency_name, 80);
      if (n && names.length < 2 && !names.includes(n)) names.push(n);
    });
    attribution = names.join(', ');
  }

  // 2. routes.txt
  onProgress('Reading routes…');
  const routeMeta = new Map();
  await streamCsvRows(
    await openEntryStream(zip, entries.get('routes.txt'), MAX_ENTRY_BYTES),
    ['route_id', 'route_short_name', 'route_long_name', 'route_type', 'route_color'],
    (r) => {
      const id = tidy(r.route_id, 60);
      if (!id || routeMeta.has(id)) return;
      const shortName = tidy(r.route_short_name, 20);
      const longName = tidy(r.route_long_name, 80);
      const type = Number.isFinite(Number(r.route_type)) ? Number(r.route_type) : 3;
      routeMeta.set(id, {
        id,
        name: shortName || longName || id,
        longName,
        type,
        family: routeTypeFamily(type),
        color: normalizeHex(r.route_color),
      });
    },
  );
  if (!routeMeta.size) bad('routes.txt contains no routes.');

  // 3. trips.txt — compactly collect unique shape_ids per route & representative trips per direction
  onProgress('Indexing trips and unique shapes…');
  const shapeIdsByRoute = new Map();
  const sampleTripsByRoute = new Map(); // route_id -> Map(direction_id -> trip_id[]) (capped for schematic fallback)
  let totalTrips = 0;

  await streamCsvRows(
    await openEntryStream(zip, entries.get('trips.txt'), MAX_ENTRY_BYTES),
    ['route_id', 'trip_id', 'shape_id', 'direction_id'],
    (r) => {
      const rid = r.route_id?.trim(), tid = r.trip_id?.trim();
      if (!rid || !tid || !routeMeta.has(rid)) return;
      totalTrips++;
      const sid = r.shape_id?.trim();
      if (sid) {
        let set = shapeIdsByRoute.get(rid);
        if (!set) { set = new Set(); shapeIdsByRoute.set(rid, set); }
        set.add(sid);
      }
      // Keep a tiny sample of trips per direction in case this route lacks shapes
      const dir = r.direction_id?.trim() || '0';
      let dm = sampleTripsByRoute.get(rid);
      if (!dm) { dm = new Map(); sampleTripsByRoute.set(rid, dm); }
      let arr = dm.get(dir);
      if (!arr) { arr = []; dm.set(dir, arr); }
      if (arr.length < 4) arr.push(tid);
    },
  );
  if (!totalTrips) bad('trips.txt contains no trips.');

  // Decide which unique shape_ids we actually need to parse from shapes.txt
  const wantedShapeIds = new Set();
  const selectedShapeIdsByRoute = new Map();
  for (const [rid, set] of shapeIdsByRoute) {
    const sorted = [...set].sort(naturalCmp).slice(0, MAX_SHAPES_PER_ROUTE);
    selectedShapeIdsByRoute.set(rid, sorted);
    for (const sid of sorted) wantedShapeIds.add(sid);
  }

  // 4. shapes.txt (only needed shape_ids are retained in memory!)
  const shapesById = new Map();
  if (entries.has('shapes.txt') && wantedShapeIds.size) {
    onProgress(`Reading ${wantedShapeIds.size.toLocaleString('en-GB')} route shapes…`);
    await streamCsvRows(
      await openEntryStream(zip, entries.get('shapes.txt'), MAX_ENTRY_BYTES),
      ['shape_id', 'shape_pt_lat', 'shape_pt_lon', 'shape_pt_sequence'],
      (r) => {
        const sid = r.shape_id?.trim();
        if (!sid || !wantedShapeIds.has(sid)) return;
        const lat = Number(r.shape_pt_lat), lon = Number(r.shape_pt_lon);
        if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > MAX_LAT || Math.abs(lon) > 180) return;
        const seq = Number(r.shape_pt_sequence);
        let pts = shapesById.get(sid);
        if (!pts) { pts = []; shapesById.set(sid, pts); }
        pts.push(Number.isFinite(seq) ? seq : pts.length / 3, lat, lon);
      },
    );
    for (const [sid, flat] of shapesById) {
      const n = flat.length / 3;
      const idx = Array.from({ length: n }, (_, i) => i).sort((a, b) => flat[a * 3] - flat[b * 3]);
      const line = idx.map((i) => [flat[i * 3 + 1], flat[i * 3 + 2]]);
      if (steps(line).length >= 2) shapesById.set(sid, line);
      else shapesById.delete(sid);
    }
  }

  // Identify routes resolved via shapes vs routes needing schematic fallback
  const routes = [];
  const schematicRoutes = [];
  for (const meta of routeMeta.values()) {
    const sids = selectedShapeIdsByRoute.get(meta.id) || [];
    const validLines = sids.map((sid) => shapesById.get(sid)).filter(Boolean);
    if (validLines.length) {
      routes.push({ ...meta, source: 'shapes', rawLines: validLines });
    } else if (sampleTripsByRoute.has(meta.id)) {
      schematicRoutes.push(meta);
    }
  }
  const hasShapes = routes.length > 0;

  // 5. Lazy schematic fallback: ONLY stream stops.txt & stop_times.txt if at least one route lacks shapes!
  if (schematicRoutes.length && entries.has('stops.txt') && entries.has('stop_times.txt')) {
    const wantedTrips = new Set();
    for (const meta of schematicRoutes) {
      const dm = sampleTripsByRoute.get(meta.id);
      if (dm) for (const arr of dm.values()) for (const tid of arr) wantedTrips.add(tid);
    }
    onProgress(`No shapes for ${schematicRoutes.length} routes — loading stops…`);
    const stopsById = new Map();
    await streamCsvRows(
      await openEntryStream(zip, entries.get('stops.txt'), MAX_ENTRY_BYTES),
      ['stop_id', 'stop_lat', 'stop_lon'],
      (r) => {
        const id = r.stop_id?.trim();
        const lat = Number(r.stop_lat), lon = Number(r.stop_lon);
        if (id && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= MAX_LAT && Math.abs(lon) <= 180) {
          stopsById.set(id, [lat, lon]);
        }
      },
    );
    const stopTimesByTrip = new Map();
    onProgress('Building schematic stop sequences…');
    await streamCsvRows(
      await openEntryStream(zip, entries.get('stop_times.txt'), MAX_STOP_TIMES_BYTES),
      ['trip_id', 'stop_id', 'stop_sequence'],
      (r) => {
        const tid = r.trip_id?.trim();
        if (!tid || !wantedTrips.has(tid)) return;
        const sid = r.stop_id?.trim();
        if (!sid || !stopsById.has(sid)) return;
        const seq = Number(r.stop_sequence);
        let arr = stopTimesByTrip.get(tid);
        if (!arr) { arr = []; stopTimesByTrip.set(tid, arr); }
        arr.push([Number.isFinite(seq) ? seq : arr.length, sid]);
      },
    );
    for (const meta of schematicRoutes) {
      const dm = sampleTripsByRoute.get(meta.id);
      const seenSeq = new Set();
      const rawLines = [];
      for (const dir of [...dm.keys()].sort(naturalCmp)) {
        let best = null;
        for (const tid of dm.get(dir)) {
          const seqs = stopTimesByTrip.get(tid);
          if (seqs && seqs.length >= 2 && (!best || seqs.length > best.length)) best = seqs;
        }
        if (!best) continue;
        const sorted = [...best].sort((a, b) => a[0] - b[0]);
        const sig = sorted.map((p) => p[1]).join('\0');
        if (seenSeq.has(sig)) continue;
        seenSeq.add(sig);
        const line = sorted.map((p) => stopsById.get(p[1])).filter(Boolean);
        if (steps(line).length >= 2) rawLines.push(line);
      }
      if (rawLines.length) routes.push({ ...meta, source: 'schematic', rawLines: rawLines.slice(0, MAX_LINES_PER_ROUTE) });
    }
  }

  if (!routes.length) {
    bad(hasShapes
      ? 'No routes with valid shapes or stop coordinates were found.'
      : 'This feed has no shapes.txt and no usable stops.txt/stop_times.txt sequences.');
  }

  return sortCatalog(routes, attribution, hasShapes);
}

/** Synchronous parser for an already-read file map (kept for compatibility and unit tests). */
export function parseGtfsFiles(files) {
  if (!files['routes.txt'] || !files['trips.txt']) {
    bad('A GTFS feed must contain at least routes.txt and trips.txt.');
  }
  const agencyRows = files['agency.txt'] ? parseCsvRows(files['agency.txt'], ['agency_name']) : [];
  const attribution = agencyRows.map((r) => tidy(r.agency_name, 80)).filter(Boolean).slice(0, 2).join(', ');
  const routeRows = parseCsvRows(files['routes.txt'], ['route_id', 'route_short_name', 'route_long_name', 'route_type', 'route_color']);
  if (!routeRows.length) bad('routes.txt contains no routes.');
  const tripRows = parseCsvRows(files['trips.txt'], ['route_id', 'trip_id', 'shape_id', 'direction_id']);
  if (!tripRows.length) bad('trips.txt contains no trips.');

  const shapesById = new Map();
  if (files['shapes.txt']) {
    for (const r of parseCsvRows(files['shapes.txt'], ['shape_id', 'shape_pt_lat', 'shape_pt_lon', 'shape_pt_sequence'])) {
      const id = r.shape_id?.trim();
      const lat = Number(r.shape_pt_lat), lon = Number(r.shape_pt_lon);
      const seq = Number(r.shape_pt_sequence);
      if (!id || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > MAX_LAT || Math.abs(lon) > 180) continue;
      if (!shapesById.has(id)) shapesById.set(id, []);
      shapesById.get(id).push([Number.isFinite(seq) ? seq : shapesById.get(id).length, lat, lon]);
    }
    for (const [id, pts] of shapesById) {
      pts.sort((a, b) => a[0] - b[0]);
      const line = pts.map((p) => [p[1], p[2]]);
      if (steps(line).length >= 2) shapesById.set(id, line);
      else shapesById.delete(id);
    }
  }

  const tripsByRoute = new Map();
  for (const r of tripRows) {
    const rid = r.route_id?.trim(), tid = r.trip_id?.trim();
    if (!rid || !tid) continue;
    if (!tripsByRoute.has(rid)) tripsByRoute.set(rid, []);
    tripsByRoute.get(rid).push({ tripId: tid, shapeId: r.shape_id?.trim() || '', directionId: r.direction_id?.trim() || '0' });
  }

  let stopsById = null, stopTimesByTrip = null;
  const loadSchematic = () => {
    if (stopsById) return;
    stopsById = new Map(); stopTimesByTrip = new Map();
    if (!files['stops.txt'] || !files['stop_times.txt']) return;
    for (const r of parseCsvRows(files['stops.txt'], ['stop_id', 'stop_lat', 'stop_lon'])) {
      const id = r.stop_id?.trim(), lat = Number(r.stop_lat), lon = Number(r.stop_lon);
      if (id && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= MAX_LAT && Math.abs(lon) <= 180) stopsById.set(id, [lat, lon]);
    }
    for (const r of parseCsvRows(files['stop_times.txt'], ['trip_id', 'stop_id', 'stop_sequence'])) {
      const tid = r.trip_id?.trim(), sid = r.stop_id?.trim(), seq = Number(r.stop_sequence);
      if (!tid || !sid || !stopsById.has(sid)) continue;
      if (!stopTimesByTrip.has(tid)) stopTimesByTrip.set(tid, []);
      stopTimesByTrip.get(tid).push([Number.isFinite(seq) ? seq : stopTimesByTrip.get(tid).length, sid]);
    }
  };

  const routes = [];
  for (const r of routeRows) {
    const id = tidy(r.route_id, 60);
    const trips = tripsByRoute.get(id);
    if (!id || !trips?.length) continue;
    const shortName = tidy(r.route_short_name, 20), longName = tidy(r.route_long_name, 80);
    const type = Number.isFinite(Number(r.route_type)) ? Number(r.route_type) : 3;
    const family = routeTypeFamily(type), color = normalizeHex(r.route_color);
    const shapeIds = [...new Set(trips.map((t) => t.shapeId).filter((sid) => sid && shapesById.has(sid)))].sort(naturalCmp);
    if (shapeIds.length) {
      routes.push({ id, name: shortName || longName || id, longName, type, family, color, source: 'shapes', rawLines: shapeIds.slice(0, MAX_SHAPES_PER_ROUTE).map((sid) => shapesById.get(sid)) });
      continue;
    }
    loadSchematic();
    if (!stopsById.size || !stopTimesByTrip.size) continue;
    const bestByDir = new Map();
    for (const t of trips) {
      const seqs = stopTimesByTrip.get(t.tripId);
      if (!seqs || seqs.length < 2) continue;
      const cur = bestByDir.get(t.directionId);
      if (!cur || seqs.length > cur.seqs.length || (seqs.length === cur.seqs.length && naturalCmp(t.tripId, cur.tripId) < 0)) bestByDir.set(t.directionId, { tripId: t.tripId, seqs });
    }
    const seenSeq = new Set(), rawLines = [];
    for (const dir of [...bestByDir.keys()].sort(naturalCmp)) {
      const sorted = [...bestByDir.get(dir).seqs].sort((a, b) => a[0] - b[0]);
      const sig = sorted.map((p) => p[1]).join('\0');
      if (seenSeq.has(sig)) continue;
      seenSeq.add(sig);
      const line = sorted.map((p) => stopsById.get(p[1])).filter(Boolean);
      if (steps(line).length >= 2) rawLines.push(line);
    }
    if (rawLines.length) routes.push({ id, name: shortName || longName || id, longName, type, family, color, source: 'schematic', rawLines: rawLines.slice(0, MAX_LINES_PER_ROUTE) });
  }
  if (!routes.length) bad('No routes with valid shapes or stop coordinates were found.');
  return sortCatalog(routes, attribution, routes.some((r) => r.source === 'shapes'));
}

/* ---------- thinning & polyline encoding ---------- */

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

const steps = (line) => line.map((p) => p.map((v) => Math.round(v * 1e5))).filter((p, i, all) => !i || p[0] !== all[i - 1][0] || p[1] !== all[i - 1][1]);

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

function decode(text) {
  const out = [], at = [0, 0];
  for (let i = 0; i < text.length;) {
    let n = 0, shift = 0, c;
    do {
      c = text.charCodeAt(i++) - 63;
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

/** Build a compact, validated poster transit object from selected catalog routes. */
export function buildTransit(catalog, selectedIds) {
  const idSet = new Set(selectedIds);
  const chosen = catalog.routes.filter((r) => idSet.has(r.id));
  if (!chosen.length) bad('Select at least one route to add to the poster.');
  if (chosen.length > MAX_ROUTES) bad(`Select at most ${MAX_ROUTES} routes per poster.`);

  // Cap shapes per route automatically if selecting many routes together exceeds MAX_TOTAL_LINES
  const perRoute = Math.max(1, Math.min(MAX_LINES_PER_ROUTE, Math.floor(MAX_TOTAL_LINES / chosen.length)));
  let far = FINE;
  let encoded;
  for (;;) {
    let totalPts = 0;
    encoded = chosen.map((r) => {
      const lines = r.rawLines
        .slice(0, perRoute)
        .map((line) => steps(r.source === 'schematic' ? line : thin(line, far)))
        .filter((line) => line.length >= 2)
        .map((line) => { totalPts += line.length; return encode(line); });
      return {
        id: r.id,
        name: r.name,
        ...(r.longName && { longName: r.longName }),
        type: r.type,
        ...(r.color && { color: r.color }),
        lines,
      };
    }).filter((r) => r.lines.length);
    if (totalPts <= MAX_POINTS || far > 2000) break;
    far *= 2;
  }

  if (!encoded.length) bad('No drawable lines remained for the selected routes.');
  const mode = chosen.some((r) => r.source === 'shapes')
    ? (chosen.every((r) => r.source === 'shapes') ? 'shapes' : 'mixed')
    : 'schematic';
  const raw = {
    mode,
    ...(catalog.attribution && { attribution: tidy(catalog.attribution, 120) }),
    routes: encoded,
  };
  return validateTransit(raw, { strict: true });
}

/* ---------- validation & geometry cache ---------- */

const known = new WeakMap();

function geometry(transit) {
  if (known.has(transit)) return known.get(transit);
  let shape = null;
  const { mode, routes } = transit;
  if (['shapes', 'schematic', 'mixed'].includes(mode) && Array.isArray(routes) && routes.length && routes.length <= MAX_ROUTES) {
    let ok = true, totalLines = 0, totalPts = 0;
    let south = Infinity, west = Infinity, north = -Infinity, east = -Infinity, refLon = null;
    const decodedRoutes = [];
    for (const r of routes) {
      if (!isObject(r) || typeof r.id !== 'string' || !r.id || r.id.length > 60
        || typeof r.name !== 'string' || !r.name || r.name.length > 40
        || !Array.isArray(r.lines) || !r.lines.length || r.lines.length > MAX_LINES_PER_ROUTE) { ok = false; break; }
      if (r.color !== undefined && r.color !== null && !/^#[0-9a-f]{6}$/i.test(r.color)) { ok = false; break; }
      if (r.type !== undefined && (!Number.isInteger(r.type) || r.type < 0 || r.type > 2000)) { ok = false; break; }
      const decodedLines = [];
      for (const t of r.lines) {
        if (typeof t !== 'string' || t.length > MAX_POINTS * 12) { ok = false; break; }
        const pts = decode(t);
        if (!pts) { ok = false; break; }
        totalLines++; totalPts += pts.length / 2;
        if (totalLines > MAX_TOTAL_LINES || totalPts > MAX_POINTS) { ok = false; break; }
        if (refLon === null) refLon = pts[1];
        let lon = refLon;
        for (let i = 0; i < pts.length; i += 2) {
          const step = turn(pts[i + 1] - lon);
          pts[i + 1] = lon += step;
          south = Math.min(south, pts[i]); north = Math.max(north, pts[i]);
          west = Math.min(west, lon); east = Math.max(east, lon);
        }
        decodedLines.push(pts);
      }
      if (!ok) break;
      decodedRoutes.push({
        family: routeTypeFamily(r.type ?? 3),
        color: r.color ? r.color.toUpperCase() : null,
        lines: decodedLines,
      });
    }
    if (ok && Number.isFinite(south)) {
      const lat = (south + north) / 2, mid = (west + east) / 2;
      shape = {
        mode,
        routes: decodedRoutes,
        totalLines,
        totalPts,
        mid,
        box: { lat, lon: turn(mid), w: (east - west) * M_PER_DEG * cos(lat), h: (north - south) * M_PER_DEG },
      };
    }
  }
  known.set(transit, shape);
  return shape;
}

export function validateTransit(raw, { strict = false } = {}) {
  if (raw === undefined || raw === null) return null;
  if (isObject(raw) && geometry(raw)) {
    if (raw.style !== undefined && raw.style !== null && (typeof raw.style !== 'string' || !Object.hasOwn(TRANSIT_STYLES, raw.style))) {
      return strict ? bad('Its transit style is not one this studio has.') : null;
    }
    const clean = {
      mode: raw.mode,
      ...(raw.style && raw.style !== 'classic' && { style: raw.style }),
      ...(typeof raw.attribution === 'string' && raw.attribution.trim() && { attribution: tidy(raw.attribution, 120) }),
      routes: raw.routes.map((r) => ({
        id: r.id,
        name: r.name,
        ...(typeof r.longName === 'string' && r.longName.trim() && { longName: tidy(r.longName, 80) }),
        ...(Number.isInteger(r.type) && { type: r.type }),
        ...(r.color && { color: r.color.toUpperCase() }),
        lines: [...r.lines],
      })),
    };
    known.set(clean, known.get(raw));
    return clean;
  }
  return strict ? bad('Its transit layer is damaged.') : null;
}

export const transitBox = (transit) => geometry(transit).box;

export function transitSummary(transit) {
  const n = transit.routes.length;
  const modeLabel = transit.mode === 'schematic' ? 'schematic stops' : transit.mode === 'mixed' ? 'shapes + stops' : 'shapes';
  return `${n} ${n === 1 ? 'route' : 'routes'} (${modeLabel})`;
}

/* ---------- dense-network drawing (P6.1) ---------- */

const Z_ORDER = { other: 0, ferry: 1, bus: 2, tram: 3, rail: 4, metro: 5 };

/** Line width (mm) tuned by route density so crowded downtown corridors stay crisp and readable. */
export function transitStrokeWidth(routeCount, u) {
  if (routeCount >= 24) return 0.36 * u;
  if (routeCount >= 12) return 0.44 * u;
  if (routeCount >= 6) return 0.54 * u;
  return 0.68 * u;
}

/** Draw transit lines over the streets, inside the map's clip.
 *  P6.1: tighter paper halo, density-scaled stroke width, hierarchy z-order (metro/rail above tram above bus),
 *  and continuous lines with smaller crisp stop dots drawn ON TOP in schematic mode. */
export function drawTransit(pen, transit, { origin, X, Y, k, v, u, T }) {
  const shape = geometry(transit);
  if (!shape) return;
  const style = Object.hasOwn(TRANSIT_STYLES, transit.style) ? transit.style : 'classic';
  const { routes, mid, mode } = shape, eps = pen.eps || 0;
  const ordered = [...routes].sort((a, b) => (Z_ORDER[a.family] ?? 0) - (Z_ORDER[b.family] ?? 0));
  const baseW = transitStrokeWidth(ordered.length, u);
  const width = style === 'metro' ? baseW * 1.48 : style === 'schematic' ? baseW * 0.78 : style === 'monochrome' ? baseW * 0.92 : baseW;
  const halo = style === 'metro' ? width + 0.46 * u : style === 'schematic' ? width + 0.24 * u : width + 0.30 * u;
  const pad = halo;
  const kx = origin.mPerLon * k, ky = origin.mPerLat * k;
  const left = X + (turn(mid - origin.lon) - mid) * kx, base = Y + origin.lat * ky;

  const traceRoute = (r) => {
    for (const p of r.lines) {
      const last = p.length - 2;
      let px = left + p[1] * kx, py = base - p[0] * ky, down = false;
      for (let i = 2; i <= last; i += 2) {
        const x = left + p[i + 1] * kx, y = base - p[i] * ky;
        if (i < last && Math.abs(x - px) + Math.abs(y - py) < eps) continue;
        if ((x < v.x0 - pad && px < v.x0 - pad) || (x > v.x1 + pad && px > v.x1 + pad)
          || (y < v.y0 - pad && py < v.y0 - pad) || (y > v.y1 + pad && py > v.y1 + pad)) down = false;
        else { if (!down) pen.M(px, py); pen.L(x, y); down = true; }
        px = x; py = y;
      }
    }
  };

  const colourOf = (r) => (style === 'monochrome' ? T.accent : (r.color || T.accent));

  // 1. Single unified paper halo beneath all transit lines
  for (const r of ordered) traceRoute(r);
  pen.stroke(T.bg, halo);

  // 2. Continuous route strokes ordered by transit hierarchy (bus -> tram -> rail -> metro)
  for (const r of ordered) {
    traceRoute(r);
    pen.stroke(colourOf(r), width);
  }

  const circle = (x, y, rad) => {
    pen.M(x + rad, y);
    pen.Q(x + rad, y + rad, x, y + rad);
    pen.Q(x - rad, y + rad, x - rad, y);
    pen.Q(x - rad, y - rad, x, y - rad);
    pen.Q(x + rad, y - rad, x + rad, y);
    pen.Z();
  };

  // 3. Technical style: crisp terminal stop nodes at line ends
  if (style === 'schematic' && mode === 'shapes') {
    const outerR = Math.max(0.42 * u, width * 1.15), innerR = outerR * 0.56;
    const seen = new Set();
    let count = 0;
    for (const r of ordered) {
      const color = colourOf(r);
      for (const p of r.lines) {
        for (const idx of [0, p.length - 2]) {
          if (count >= MAX_STOPS_DRAWN) break;
          const x = left + p[idx + 1] * kx, y = base - p[idx] * ky;
          if (x < v.x0 - outerR || x > v.x1 + outerR || y < v.y0 - outerR || y > v.y1 + outerR) continue;
          const key = `${Math.round(p[idx] * 1e4)},${Math.round(p[idx + 1] * 1e4)}`;
          if (seen.has(key)) continue;
          seen.add(key); count++;
          circle(x, y, outerR); pen.fill(color);
          circle(x, y, innerR); pen.fill(T.bg);
        }
      }
    }
  }

  // 4. Crisp small stop dots ON TOP of continuous lines in schematic (stops/stop_times) mode
  if (mode === 'schematic' || mode === 'mixed') {
    const outerR = Math.max(0.28 * u, width * 0.62);
    const innerR = outerR * 0.56;
    const seen = new Set();
    let count = 0;
    for (const r of ordered) {
      const color = colourOf(r);
      for (const p of r.lines) {
        for (let i = 0; i < p.length && count < MAX_STOPS_DRAWN; i += 2) {
          const x = left + p[i + 1] * kx, y = base - p[i] * ky;
          if (x < v.x0 - outerR || x > v.x1 + outerR || y < v.y0 - outerR || y > v.y1 + outerR) continue;
          const key = `${Math.round(p[i] * 1e4)},${Math.round(p[i + 1] * 1e4)}`;
          if (seen.has(key)) continue;
          seen.add(key);
          count++;
          circle(x, y, outerR);
          pen.fill(T.bg);
          circle(x, y, innerR);
          pen.fill(color);
        }
      }
    }
  }
}
