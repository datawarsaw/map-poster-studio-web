// SPDX-License-Identifier: MIT
// Transit Art (P6): local static GTFS ZIP import, route/trip/shape deduplication,
// explicit schematic stops/stop_times fallback, validation, framing and rendering.
// Pure module: zero imports, shared by preview, PNG, PDF, SVG, print and project validation.
// A transit layer is read locally in the browser and never uploaded.

export const MAX_ZIP_BYTES = 25 * 1024 * 1024;
export const MAX_ENTRY_BYTES = 40 * 1024 * 1024;
export const MAX_TOTAL_BYTES = 80 * 1024 * 1024;
export const MAX_ZIP_ENTRIES = 200;
export const MAX_ROUTES = 60; // max selected routes kept on one poster
export const MAX_LINES_PER_ROUTE = 40;
export const MAX_TOTAL_LINES = 240;
export const MAX_POINTS = 12000; // total points across all rendered routes after thinning
export const MAX_STOPS_DRAWN = 2000; // vertex dots in schematic mode
const MAX_LAT = 85;
const FINE = 2; // metres initial Douglas-Peucker tolerance
const RUN = 1000;
const M_PER_DEG = 111195.08;

const WANTED_FILES = new Set(['agency.txt', 'routes.txt', 'trips.txt', 'shapes.txt', 'stops.txt', 'stop_times.txt']);

/** Thrown with a message meant for people. */
export class TransitError extends Error { name = 'TransitError'; }
const bad = (why) => { throw new TransitError(why); };

const turn = (d) => d - 360 * Math.round(d / 360);
const cos = (lat) => Math.cos((lat * Math.PI) / 180);
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const tidy = (s, max = 120) => String(s ?? '').replace(/\p{Cc}+/gu, ' ').trim().slice(0, max);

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

/* ---------- safe local ZIP reader (STORE & DEFLATE) ---------- */

const u16 = (v, o) => v.getUint16(o, true);
const u32 = (v, o) => v.getUint32(o, true);

/** Decompress a raw DEFLATE stream while enforcing a strict byte limit. */
async function inflateLimited(bytes, maxBytes) {
  if (typeof DecompressionStream === 'undefined') bad('This browser cannot unpack compressed ZIP files.');
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  const reader = ds.readable.getReader();
  const writePromise = writer.write(bytes).then(() => writer.close()).catch(() => {});
  const chunks = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => {});
        bad('A file inside the ZIP exceeds the safety size limit.');
      }
      chunks.push(value);
    }
  } catch (err) {
    if (err instanceof TransitError) throw err;
    bad('The ZIP file appears to be damaged.');
  }
  await writePromise;
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) { out.set(c, at); at += c.byteLength; }
  return out;
}

function safeEntryName(raw) {
  const clean = raw.replace(/\\/g, '/').replace(/^\/+/, '');
  if (!clean || clean.endsWith('/') || clean.split('/').some((seg) => seg === '..')) return null;
  const parts = clean.split('/');
  // Allow either root file or single wrapper folder (common in published GTFS zips)
  if (parts.length > 2) return null;
  return parts.at(-1).toLowerCase();
}

/** Read only the needed GTFS .txt files from a local ZIP ArrayBuffer/Uint8Array. */
export async function readGtfsZip(input, { maxZipBytes = MAX_ZIP_BYTES, maxEntryBytes = MAX_ENTRY_BYTES, maxTotalBytes = MAX_TOTAL_BYTES } = {}) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (!bytes.byteLength) bad('The file is empty.');
  if (bytes.byteLength > maxZipBytes) bad(`The GTFS ZIP is larger than ${Math.round(maxZipBytes / 1048576)} MB.`);
  if (bytes.byteLength < 22) bad('It is not a valid ZIP file.');

  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // Locate End of Central Directory (EOCD) record from the tail (max comment length 65535)
  const minPos = Math.max(0, bytes.byteLength - 65557);
  let eocd = -1;
  for (let i = bytes.byteLength - 22; i >= minPos; i--) {
    if (u32(view, i) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) bad('It is not a valid ZIP file (missing directory).');

  const diskNo = u16(view, eocd + 4);
  const cdDisk = u16(view, eocd + 6);
  const entryCount = u16(view, eocd + 10);
  const cdSize = u32(view, eocd + 12);
  const cdOffset = u32(view, eocd + 16);
  if (diskNo !== 0 || cdDisk !== 0) bad('Multi-part ZIP files are not supported.');
  if (entryCount > MAX_ZIP_ENTRIES) bad(`The ZIP has more than ${MAX_ZIP_ENTRIES} entries.`);
  if (cdOffset + cdSize > bytes.byteLength) bad('The ZIP directory is damaged.');

  const dec = new TextDecoder('utf-8', { fatal: false });
  const files = {};
  let pos = cdOffset;
  let totalRead = 0;

  for (let i = 0; i < entryCount; i++) {
    if (pos + 46 > bytes.byteLength || u32(view, pos) !== 0x02014b50) bad('The ZIP directory is damaged.');
    const flags = u16(view, pos + 8);
    const method = u16(view, pos + 10);
    const compSize = u32(view, pos + 20);
    const uncompSize = u32(view, pos + 24);
    const nameLen = u16(view, pos + 28);
    const extraLen = u16(view, pos + 30);
    const commentLen = u16(view, pos + 32);
    const localOff = u32(view, pos + 42);
    if (pos + 46 + nameLen + extraLen + commentLen > bytes.byteLength) bad('The ZIP directory is truncated.');
    const rawName = dec.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    pos += 46 + nameLen + extraLen + commentLen;

    const base = safeEntryName(rawName);
    if (!base || !WANTED_FILES.has(base)) continue;
    if (flags & 1) bad('Encrypted ZIP files are not supported.');
    if (uncompSize > maxEntryBytes) bad(`${base} exceeds the ${Math.round(maxEntryBytes / 1048576)} MB safety limit.`);
    if (localOff + 30 > bytes.byteLength || u32(view, localOff) !== 0x04034b50) bad(`Entry ${base} is damaged.`);
    const lNameLen = u16(view, localOff + 26);
    const lExtraLen = u16(view, localOff + 28);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    if (dataStart + compSize > bytes.byteLength) bad(`Entry ${base} is truncated.`);

    const slice = bytes.subarray(dataStart, dataStart + compSize);
    let data;
    if (method === 0) {
      if (slice.byteLength > maxEntryBytes) bad(`${base} exceeds the safety limit.`);
      data = slice;
    } else if (method === 8) {
      data = await inflateLimited(slice, maxEntryBytes);
    } else {
      bad(`${base} uses an unsupported ZIP compression method.`);
    }
    totalRead += data.byteLength;
    if (totalRead > maxTotalBytes) bad(`The unpacked GTFS files exceed ${Math.round(maxTotalBytes / 1048576)} MB.`);
    files[base] = dec.decode(data);
  }
  return files;
}

/* ---------- RFC 4180 CSV parser ---------- */

/** Parse CSV text into an array of row objects keyed by lowercased header names. */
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

/* ---------- natural sorting ---------- */

const naturalCmp = (a, b) => a.localeCompare(b, 'en', { numeric: true, sensitivity: 'base' });

/* ---------- GTFS feed indexing ---------- */

/**
 * Parse a GTFS file map ({ 'routes.txt': ..., 'trips.txt': ..., ... }) into a structured catalog.
 * Deduplicates trips per route:
 *  - Uses sorted unique shape_ids when shapes.txt provides valid shapes.
 *  - Falls back to explicit schematic mode (stops + stop_times) when shapes are absent for a route or the whole feed.
 */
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

  // Index shapes if present
  const shapesById = new Map();
  if (files['shapes.txt']) {
    const shapeRows = parseCsvRows(files['shapes.txt'], ['shape_id', 'shape_pt_lat', 'shape_pt_lon', 'shape_pt_sequence']);
    for (const r of shapeRows) {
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

  // Group trips per route cleanly
  const tripsByRoute = new Map();
  for (const r of tripRows) {
    const rid = r.route_id?.trim(), tid = r.trip_id?.trim();
    if (!rid || !tid) continue;
    if (!tripsByRoute.has(rid)) tripsByRoute.set(rid, []);
    tripsByRoute.get(rid).push({
      tripId: tid,
      shapeId: r.shape_id?.trim() || '',
      directionId: r.direction_id?.trim() || '0',
    });
  }

  // Check if any route actually resolves to shapes.txt geometry
  let routesWithShapes = 0;
  for (const [, trips] of tripsByRoute) {
    if (trips.some((t) => t.shapeId && shapesById.has(t.shapeId))) routesWithShapes++;
  }
  const hasShapes = routesWithShapes > 0;

  // Prepare stops + stop_times lazily only if some routes need schematic fallback
  let stopsById = null;
  let stopTimesByTrip = null;
  const loadSchematicTables = () => {
    if (stopsById) return;
    stopsById = new Map();
    stopTimesByTrip = new Map();
    if (!files['stops.txt'] || !files['stop_times.txt']) return;
    for (const r of parseCsvRows(files['stops.txt'], ['stop_id', 'stop_lat', 'stop_lon'])) {
      const id = r.stop_id?.trim();
      const lat = Number(r.stop_lat), lon = Number(r.stop_lon);
      if (id && Number.isFinite(lat) && Number.isFinite(lon) && Math.abs(lat) <= MAX_LAT && Math.abs(lon) <= 180) {
        stopsById.set(id, [lat, lon]);
      }
    }
    for (const r of parseCsvRows(files['stop_times.txt'], ['trip_id', 'stop_id', 'stop_sequence'])) {
      const tid = r.trip_id?.trim(), sid = r.stop_id?.trim();
      const seq = Number(r.stop_sequence);
      if (!tid || !sid || !stopsById.has(sid)) continue;
      if (!stopTimesByTrip.has(tid)) stopTimesByTrip.set(tid, []);
      stopTimesByTrip.get(tid).push([Number.isFinite(seq) ? seq : stopTimesByTrip.get(tid).length, sid]);
    }
  };

  const routes = [];
  for (const r of routeRows) {
    const id = tidy(r.route_id, 60);
    if (!id) continue;
    const trips = tripsByRoute.get(id);
    if (!trips?.length) continue;

    const shortName = tidy(r.route_short_name, 20);
    const longName = tidy(r.route_long_name, 80);
    const type = Number.isFinite(Number(r.route_type)) ? Number(r.route_type) : 3;
    const family = routeTypeFamily(type);
    const color = normalizeHex(r.route_color);

    // 1. Unique sorted shapes for this route
    const shapeIds = [...new Set(trips.map((t) => t.shapeId).filter((sid) => sid && shapesById.has(sid)))].sort(naturalCmp);
    if (shapeIds.length) {
      routes.push({
        id,
        name: shortName || longName || id,
        longName,
        type,
        family,
        color,
        source: 'shapes',
        rawLines: shapeIds.slice(0, MAX_LINES_PER_ROUTE).map((sid) => shapesById.get(sid)),
      });
      continue;
    }

    // 2. Explicit schematic fallback from stops + stop_times
    loadSchematicTables();
    if (!stopsById.size || !stopTimesByTrip.size) continue;
    // Pick the longest trip per directionId (tie-broken by tripId), deduplicating identical stop sequences
    const bestByDir = new Map();
    for (const t of trips) {
      const seqs = stopTimesByTrip.get(t.tripId);
      if (!seqs || seqs.length < 2) continue;
      const cur = bestByDir.get(t.directionId);
      if (!cur || seqs.length > cur.seqs.length || (seqs.length === cur.seqs.length && naturalCmp(t.tripId, cur.tripId) < 0)) {
        bestByDir.set(t.directionId, { tripId: t.tripId, seqs });
      }
    }
    const seenSeq = new Set();
    const rawLines = [];
    for (const dir of [...bestByDir.keys()].sort(naturalCmp)) {
      const { seqs } = bestByDir.get(dir);
      const sorted = [...seqs].sort((a, b) => a[0] - b[0]);
      const sig = sorted.map((p) => p[1]).join('\0');
      if (seenSeq.has(sig)) continue;
      seenSeq.add(sig);
      const line = sorted.map((p) => stopsById.get(p[1])).filter(Boolean);
      if (steps(line).length >= 2) rawLines.push(line);
    }
    if (!rawLines.length) continue;
    routes.push({
      id,
      name: shortName || longName || id,
      longName,
      type,
      family,
      color,
      source: 'schematic',
      rawLines: rawLines.slice(0, MAX_LINES_PER_ROUTE),
    });
  }

  if (!routes.length) {
    bad(hasShapes
      ? 'No routes with valid shapes or stop coordinates were found.'
      : 'This feed has no shapes.txt and no usable stops.txt/stop_times.txt sequences.');
  }

  // Deterministic sort: type family order -> route name (natural) -> route_id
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

export async function loadGtfsZip(input) {
  const files = await readGtfsZip(input);
  return parseGtfsFiles(files);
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

  const totalLines = chosen.reduce((n, r) => n + r.rawLines.length, 0);
  if (totalLines > MAX_TOTAL_LINES) bad(`The selected routes contain more than ${MAX_TOTAL_LINES} shapes. Pick fewer routes.`);

  let far = FINE;
  let encoded;
  for (;;) {
    let totalPts = 0;
    encoded = chosen.map((r) => {
      const lines = r.rawLines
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
    let ok = true;
    let totalLines = 0, totalPts = 0;
    let south = Infinity, west = Infinity, north = -Infinity, east = -Infinity;
    let refLon = null;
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
      decodedRoutes.push({ color: r.color ? r.color.toUpperCase() : null, lines: decodedLines });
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
    const clean = {
      mode: raw.mode,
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

/* ---------- drawing ---------- */

/** Draw transit lines over the streets, inside the map's clip. */
export function drawTransit(pen, transit, { origin, X, Y, k, v, u, T }) {
  const shape = geometry(transit);
  if (!shape) return;
  const { routes, mid, mode } = shape, eps = pen.eps || 0;
  const halo = 1.25 * u, width = 0.68 * u, pad = halo;
  const kx = origin.mPerLon * k, ky = origin.mPerLat * k;
  const left = X + (turn(mid - origin.lon) - mid) * kx, base = Y + origin.lat * ky;

  // 1. Subtle paper halo under all transit lines so crossings read cleanly
  for (const r of routes) {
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
  }
  pen.stroke(T.bg, halo);

  // 2. Coloured route lines
  for (const r of routes) {
    const color = r.color || T.accent;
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
    pen.stroke(color, width);
  }

  // 3. Explicit stop markers in schematic mode (capped to stay fast)
  if (mode === 'schematic' || mode === 'mixed') {
    const dotR = 0.52 * u;
    const seen = new Set();
    let count = 0;
    for (const r of routes) {
      const color = r.color || T.accent;
      for (const p of r.lines) {
        for (let i = 0; i < p.length && count < MAX_STOPS_DRAWN; i += 2) {
          const x = left + p[i + 1] * kx, y = base - p[i] * ky;
          if (x < v.x0 - dotR || x > v.x1 + dotR || y < v.y0 - dotR || y > v.y1 + dotR) continue;
          const key = `${Math.round(p[i] * 1e4)},${Math.round(p[i + 1] * 1e4)}`;
          if (seen.has(key)) continue;
          seen.add(key);
          count++;
          pen.M(x + dotR, y);
          pen.Q(x + dotR, y + dotR, x, y + dotR);
          pen.Q(x - dotR, y + dotR, x - dotR, y);
          pen.Q(x - dotR, y - dotR, x, y - dotR);
          pen.Q(x + dotR, y - dotR, x + dotR, y);
          pen.Z();
          pen.fill(T.bg);
          const ri = dotR * 0.62;
          pen.M(x + ri, y);
          pen.Q(x + ri, y + ri, x, y + ri);
          pen.Q(x - ri, y + ri, x - ri, y);
          pen.Q(x - ri, y - ri, x, y - ri);
          pen.Q(x + ri, y - ri, x + ri, y);
          pen.Z();
          pen.fill(color);
        }
      }
    }
  }
}
