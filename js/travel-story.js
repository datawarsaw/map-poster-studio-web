// SPDX-License-Identifier: MIT
// P12.2 Travel Stories: local multi-format parser (GPX, KML, GeoJSON), exact stats
// computed BEFORE geometry simplification, numbered stops, and optional elevation
// profile rendering. Never fetches remote resources or fabricates missing data.
import { layoutPlaceLabels } from './places.js';

export const MAX_TRAVEL_BYTES = 15e6;
export const MAX_TRAVEL_POINTS = 100000;
export const MAX_STOPS = 20;
export const MAX_PROFILE_PTS = 120;
export const MAX_PROFILE_RUNS = 500; // separate stretches of heights a profile can show
export const TRAVEL_LABEL_MAX = 36;

export const TRAVEL_TYPES = {
  run: { name: 'Walk / Run', accent: '#B23A24' },
  bike: { name: 'Cycling', accent: '#1F4B6E' },
  rail: { name: 'Rail / Train', accent: '#3A6B52' },
  car: { name: 'Drive / Road trip', accent: '#8B6D2E' },
};

export class TravelError extends Error { name = 'TravelError'; }
const bad = (why) => { throw new TravelError(why); };
const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const tidy = (s) => String(s ?? '').replace(/\p{Cc}+/gu, ' ').trim();
const R_EARTH = 6371008.8; // mean Earth radius in metres

/** Exact Haversine great-circle distance in metres between two [lat, lon] points. */
export function haversineM(lat1, lon1, lat2, lon2) {
  const toRad = Math.PI / 180;
  const dLat = (lat2 - lat1) * toRad;
  const dLon = (lon2 - lon1) * toRad;
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos(lat1 * toRad) * Math.cos(lat2 * toRad) * Math.sin(dLon / 2) ** 2;
  return 2 * R_EARTH * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * Compute exact statistics BEFORE any geometry simplification.
 * Never joins disjoint segments. Never invents missing elevation or duration.
 * segments: Array<Array<{ lat, lon, ele?: number|null, time?: number|null }>>
 */
export function computeTravelStats(segments) {
  let distanceM = 0;
  let hasEle = false, minEleM = Infinity, maxEleM = -Infinity, gainM = 0, lossM = 0;
  let hasTime = false, minTime = Infinity, maxTime = -Infinity;
  const rawProfile = [], rawBreaks = [];
  let highPoint = null;

  for (const seg of segments) {
    if (!Array.isArray(seg) || seg.length === 0) continue;
    let prev = null;
    let open = false; // a new segment, or a point without a height, ends the stretch of profile
    for (const pt of seg) {
      if (prev) {
        distanceM += haversineM(prev.lat, prev.lon, pt.lat, pt.lon);
      }
      if (Number.isFinite(pt.ele)) {
        hasEle = true;
        if (pt.ele < minEleM) minEleM = pt.ele;
        if (pt.ele > maxEleM) { maxEleM = pt.ele; highPoint = [pt.lat, pt.lon, pt.ele]; }
        if (prev && Number.isFinite(prev.ele)) {
          const d = pt.ele - prev.ele;
          if (d > 0) gainM += d;
          else if (d < 0) lossM += -d;
        }
        if (!open && rawProfile.length) rawBreaks.push(rawProfile.length);
        open = true;
        rawProfile.push([distanceM, pt.ele]);
      } else open = false;
      if (Number.isFinite(pt.time)) {
        hasTime = true;
        if (pt.time < minTime) minTime = pt.time;
        if (pt.time > maxTime) maxTime = pt.time;
      }
      prev = pt;
    }
  }

  // Sample evenly, but always keep the ends of every stretch and the highest and lowest heights.
  let profile = null, profileBreaks = [];
  if (hasEle && rawProfile.length >= 2 && rawBreaks.length < MAX_PROFILE_RUNS) {
    const last = rawProfile.length - 1, keep = new Set([0, last]);
    keep.add(rawProfile.findIndex((p) => p[1] === maxEleM));
    keep.add(rawProfile.findIndex((p) => p[1] === minEleM));
    for (const i of rawBreaks) { keep.add(i - 1); keep.add(i); }
    const even = Math.max(0, MAX_PROFILE_PTS - keep.size);
    for (let i = 0; i < even; i++) keep.add(Math.round((i * last) / Math.max(1, even - 1)));
    const picked = [...keep].sort((x, y) => x - y), starts = new Set(rawBreaks);
    profile = picked.map((idx, i) => {
      if (starts.has(idx)) profileBreaks.push(i);
      return [Math.round(rawProfile[idx][0]), Math.round(rawProfile[idx][1] * 10) / 10];
    });
  }

  const durationS = hasTime && maxTime > minTime ? Math.round((maxTime - minTime) / 1000) : null;
  return {
    distanceM: Math.round(distanceM),
    durationS,
    elevationGainM: hasEle ? Math.round(gainM) : null,
    elevationLossM: hasEle ? Math.round(lossM) : null,
    minEleM: hasEle ? Math.round(minEleM) : null,
    maxEleM: hasEle ? Math.round(maxEleM) : null,
    profile,
    profileBreaks,
    highPoint,
    segmentCount: segments.filter((s) => s.length >= 2).length,
  };
}

/** Parse ISO time string to epoch ms, or null. */
const parseTime = (str) => {
  if (!str) return null;
  const t = Date.parse(String(str).trim());
  return Number.isFinite(t) ? t : null;
};

const checkCoords = (lat, lon, idxLabel) => {
  if (!Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) {
    bad(`Point ${idxLabel} has invalid or out-of-range coordinates.`);
  }
  if (Math.abs(lat) > 85) bad(`Maps reach from 85° south to 85° north (point ${idxLabel}).`);
};

function parseXmlDoc(text, expectedRoot) {
  if (/<!(doctype|entity)/i.test(text)) bad('File contains a forbidden document type declaration.');
  if (typeof DOMParser === 'function') {
    const doc = new DOMParser().parseFromString(text.replace(/^\uFEFF/, ''), 'application/xml');
    if (doc.getElementsByTagNameNS('*', 'parsererror').length || doc.documentElement?.localName !== expectedRoot) {
      bad(`It is not a valid ${expectedRoot.toUpperCase()} file, or it is damaged.`);
    }
    return doc;
  }
  // Minimal fallback XML parser for Node deterministic unit tests (no DOMParser).
  return null;
}

/** Regex-safe helper for Node unit tests when DOMParser is absent. */
function parseGpxFallback(text) {
  if (/<!(doctype|entity)/i.test(text)) bad('File contains a forbidden document type declaration.');
  if (!/<gpx[\s>]/i.test(text)) bad('It is not a valid GPX file.');
  const segments = [], stops = [];
  let count = 0;

  const parsePts = (block, tag) => {
    const pts = [];
    const re = new RegExp(`<${tag}\\b([^>]*?)(?:\\/>|>([\\s\\S]*?)<\\/${tag}>)`, 'gi');
    let m;
    while ((m = re.exec(block))) {
      if (++count > MAX_TRAVEL_POINTS) bad(`More than ${MAX_TRAVEL_POINTS} points.`);
      const attrs = m[1], inner = m[2] || '';
      const latM = /\blat\s*=\s*["']([^"']+)["']/i.exec(attrs);
      const lonM = /\blon\s*=\s*["']([^"']+)["']/i.exec(attrs);
      const lat = latM ? Number(latM[1]) : NaN;
      const lon = lonM ? Number(lonM[1]) : NaN;
      checkCoords(lat, lon, count);
      const eleM = /<ele>([^<]+)<\/ele>/i.exec(inner);
      const timeM = /<time>([^<]+)<\/time>/i.exec(inner);
      const nameM = /<name>([^<]+)<\/name>/i.exec(inner);
      const ele = eleM && Number.isFinite(Number(eleM[1])) ? Number(eleM[1]) : null;
      const time = timeM ? parseTime(timeM[1]) : null;
      pts.push({ lat, lon, ele, time, name: nameM ? tidy(nameM[1]) : '' });
    }
    return pts;
  };

  let sm;
  const trksegRe = /<trkseg\b[^>]*>([\s\S]*?)<\/trkseg>/gi;
  while ((sm = trksegRe.exec(text))) {
    const pts = parsePts(sm[1], 'trkpt');
    if (pts.length) segments.push(pts);
  }
  const rteRe = /<rte\b[^>]*>([\s\S]*?)<\/rte>/gi;
  while ((sm = rteRe.exec(text))) {
    const pts = parsePts(sm[1], 'rtept');
    if (pts.length) segments.push(pts);
  }
  for (const w of parsePts(text, 'wpt')) {
    if (stops.length < MAX_STOPS) stops.push({ num: stops.length + 1, lat: w.lat, lon: w.lon, label: w.name.slice(0, TRAVEL_LABEL_MAX) });
  }
  return { segments, stops, format: 'gpx' };
}

function parseGpx(text) {
  const doc = parseXmlDoc(text, 'gpx');
  if (!doc) return parseGpxFallback(text);
  const root = doc.documentElement;
  const ns = root.namespaceURI;
  const kids = (el, name) => [...el.children].filter((c) => c.localName === name && c.namespaceURI === ns);
  const childText = (el, name) => {
    const f = [...el.children].find((c) => c.localName === name && c.namespaceURI === ns);
    return f ? f.textContent : '';
  };
  let count = 0;
  const readPt = (el) => {
    if (++count > MAX_TRAVEL_POINTS) bad(`More than ${MAX_TRAVEL_POINTS.toLocaleString('en-GB')} points.`);
    const lat = Number(el.getAttribute('lat')), lon = Number(el.getAttribute('lon'));
    checkCoords(lat, lon, count);
    const eleStr = childText(el, 'ele').trim();
    const ele = eleStr && Number.isFinite(Number(eleStr)) ? Number(eleStr) : null;
    const time = parseTime(childText(el, 'time'));
    const name = tidy(childText(el, 'name')).slice(0, TRAVEL_LABEL_MAX);
    return { lat, lon, ele, time, name };
  };
  const segments = [], stops = [];
  for (const trk of kids(root, 'trk')) {
    for (const seg of kids(trk, 'trkseg')) {
      const pts = kids(seg, 'trkpt').map(readPt);
      if (pts.length) segments.push(pts);
    }
  }
  for (const rte of kids(root, 'rte')) {
    const pts = kids(rte, 'rtept').map(readPt);
    if (pts.length) segments.push(pts);
  }
  for (const wpt of kids(root, 'wpt')) {
    const w = readPt(wpt);
    if (stops.length < MAX_STOPS) stops.push({ num: stops.length + 1, lat: w.lat, lon: w.lon, label: w.name });
  }
  return { segments, stops, format: 'gpx' };
}

function parseKmlCoords(raw, counter) {
  const pts = [];
  for (const tok of String(raw || '').trim().split(/\s+/)) {
    if (!tok) continue;
    const parts = tok.split(',');
    const lon = Number(parts[0]), lat = Number(parts[1]);
    const ele = parts.length >= 3 && parts[2] !== '' && Number.isFinite(Number(parts[2])) ? Number(parts[2]) : null;
    counter.n++;
    if (counter.n > MAX_TRAVEL_POINTS) bad(`More than ${MAX_TRAVEL_POINTS} points.`);
    checkCoords(lat, lon, counter.n);
    pts.push({ lat, lon, ele, time: null });
  }
  return pts;
}

function parseKml(text) {
  if (/<!(doctype|entity)/i.test(text)) bad('File contains a forbidden document type declaration.');
  const segments = [], stops = [];
  const counter = { n: 0 };
  const doc = parseXmlDoc(text, 'kml');
  if (doc) {
    // Strictly ignore <NetworkLink>, <href>, and remote styles!
    for (const ls of doc.getElementsByTagNameNS('*', 'LineString')) {
      const c = ls.getElementsByTagNameNS('*', 'coordinates')[0];
      if (!c) continue;
      const pts = parseKmlCoords(c.textContent, counter);
      if (pts.length) segments.push(pts);
    }
    for (const pm of doc.getElementsByTagNameNS('*', 'Placemark')) {
      const pt = pm.getElementsByTagNameNS('*', 'Point')[0];
      if (!pt) continue;
      const c = pt.getElementsByTagNameNS('*', 'coordinates')[0];
      if (!c) continue;
      const pts = parseKmlCoords(c.textContent, counter);
      const nameEl = [...pm.children].find((ch) => ch.localName === 'name');
      if (pts.length && stops.length < MAX_STOPS) {
        stops.push({ num: stops.length + 1, lat: pts[0].lat, lon: pts[0].lon, label: tidy(nameEl?.textContent || '').slice(0, TRAVEL_LABEL_MAX) });
      }
    }
  } else {
    if (!/<kml[\s>]/i.test(text)) bad('It is not a valid KML file.');
    let m;
    const lsRe = /<LineString\b[^>]*>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>[\s\S]*?<\/LineString>/gi;
    while ((m = lsRe.exec(text))) {
      const pts = parseKmlCoords(m[1], counter);
      if (pts.length) segments.push(pts);
    }
    const pmRe = /<Placemark\b[^>]*>([\s\S]*?)<\/Placemark>/gi;
    while ((m = pmRe.exec(text))) {
      const block = m[1];
      if (!/<Point\b/i.test(block)) continue;
      const cm = /<Point\b[^>]*>[\s\S]*?<coordinates>([\s\S]*?)<\/coordinates>/i.exec(block);
      if (!cm) continue;
      const nm = /<name>([^<]*)<\/name>/i.exec(block);
      const pts = parseKmlCoords(cm[1], counter);
      if (pts.length && stops.length < MAX_STOPS) {
        stops.push({ num: stops.length + 1, lat: pts[0].lat, lon: pts[0].lon, label: tidy(nm?.[1] || '').slice(0, TRAVEL_LABEL_MAX) });
      }
    }
  }
  return { segments, stops, format: 'kml' };
}

function parseGeoJson(text) {
  let obj;
  try { obj = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { bad('It is not valid GeoJSON.'); }
  if (!isObj(obj) || typeof obj.type !== 'string') bad('It is not valid GeoJSON.');
  const segments = [], stops = [];
  let count = 0;

  const toPt = (coord, time = null) => {
    if (!Array.isArray(coord) || coord.length < 2) bad('GeoJSON coordinate is damaged.');
    const lon = Number(coord[0]), lat = Number(coord[1]);
    const ele = coord.length >= 3 && Number.isFinite(Number(coord[2])) ? Number(coord[2]) : null;
    if (++count > MAX_TRAVEL_POINTS) bad(`More than ${MAX_TRAVEL_POINTS} points.`);
    checkCoords(lat, lon, count);
    return { lat, lon, ele, time };
  };

  const walkGeom = (g, props = {}) => {
    if (!isObj(g)) return;
    const label = tidy(props?.name || props?.title || '').slice(0, TRAVEL_LABEL_MAX);
    const times = Array.isArray(props?.times) ? props.times : null;
    if (g.type === 'LineString' && Array.isArray(g.coordinates)) {
      const pts = g.coordinates.map((c, i) => toPt(c, times ? parseTime(times[i]) : null));
      if (pts.length) segments.push(pts);
    } else if (g.type === 'MultiLineString' && Array.isArray(g.coordinates)) {
      for (const line of g.coordinates) {
        if (!Array.isArray(line)) continue;
        const pts = line.map((c) => toPt(c, null));
        if (pts.length) segments.push(pts);
      }
    } else if (g.type === 'Point' && Array.isArray(g.coordinates)) {
      const p = toPt(g.coordinates, parseTime(props?.time));
      if (stops.length < MAX_STOPS) stops.push({ num: stops.length + 1, lat: p.lat, lon: p.lon, label });
    } else if (g.type === 'MultiPoint' && Array.isArray(g.coordinates)) {
      for (const c of g.coordinates) {
        const p = toPt(c, null);
        if (stops.length < MAX_STOPS) stops.push({ num: stops.length + 1, lat: p.lat, lon: p.lon, label });
      }
    } else if (g.type === 'GeometryCollection' && Array.isArray(g.geometries)) {
      for (const sub of g.geometries) walkGeom(sub, props);
    }
  };

  if (obj.type === 'FeatureCollection' && Array.isArray(obj.features)) {
    for (const f of obj.features) if (isObj(f)) walkGeom(f.geometry, f.properties || {});
  } else if (obj.type === 'Feature') {
    walkGeom(obj.geometry, obj.properties || {});
  } else {
    walkGeom(obj, {});
  }
  return { segments, stops, format: 'geojson' };
}

/**
 * Parse a GPX, KML, or GeoJSON file locally.
 * Computes exact stats BEFORE any simplification!
 */
export function parseTravelFile(text, fileName = '') {
  if (typeof text !== 'string' || !text.trim()) bad('The selected file is empty.');
  if (text.length > MAX_TRAVEL_BYTES) bad('File exceeds the 15 MB safety limit.');
  const ext = String(fileName || '').toLowerCase().split('.').pop();
  const trimmed = text.replace(/^\uFEFF/, '').trimStart();

  let parsed;
  if (ext === 'geojson' || ext === 'json' || trimmed.startsWith('{')) parsed = parseGeoJson(text);
  else if (ext === 'kml' || /<kml[\s>]/i.test(trimmed.slice(0, 600))) parsed = parseKml(text);
  else parsed = parseGpx(text);

  const usable = parsed.segments.filter((s) => s.length >= 2);
  if (!usable.length) bad('No route or track with at least two points was found in this file.');

  const stats = computeTravelStats(usable);
  const lines = usable.map((seg) => seg.map((p) => [p.lat, p.lon]));
  return {
    format: parsed.format,
    lines,
    stats,
    stops: parsed.stops,
  };
}

/** Validate & normalize a travel story metadata object saved inside project JSON. */
export function validateTravel(raw, { strict = false } = {}) {
  const fail = (why) => { if (strict) throw new Error(why); return null; };
  if (raw === undefined || raw === null) return null;
  if (!isObj(raw)) return fail('Its travel story data is damaged.');
  const type = typeof raw.type === 'string' && Object.hasOwn(TRAVEL_TYPES, raw.type) ? raw.type : 'run';
  const distanceM = Number.isFinite(raw.distanceM) && raw.distanceM >= 0 ? Math.round(raw.distanceM) : 0;
  const durationS = Number.isFinite(raw.durationS) && raw.durationS > 0 ? Math.round(raw.durationS) : null;
  const elevationGainM = Number.isFinite(raw.elevationGainM) && raw.elevationGainM >= 0 ? Math.round(raw.elevationGainM) : null;
  const elevationLossM = Number.isFinite(raw.elevationLossM) && raw.elevationLossM >= 0 ? Math.round(raw.elevationLossM) : null;
  const minEleM = Number.isFinite(raw.minEleM) ? Math.round(raw.minEleM) : null;
  const maxEleM = Number.isFinite(raw.maxEleM) ? Math.round(raw.maxEleM) : null;

  let profile = null, profileBreaks = [];
  const room = MAX_PROFILE_PTS + 2 * MAX_PROFILE_RUNS;
  if (Array.isArray(raw.profile) && raw.profile.length >= 2 && raw.profile.length <= room) {
    const cleanP = raw.profile.filter((p) => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]));
    if (cleanP.length >= 2) profile = cleanP.map(([d, e]) => [Math.round(d), Math.round(e * 10) / 10]);
    if (profile && cleanP.length === raw.profile.length && Array.isArray(raw.profileBreaks)) {
      profileBreaks = raw.profileBreaks.filter((i) => Number.isInteger(i) && i > 0 && i < profile.length);
    }
  }
  const hp = raw.highPoint;
  const highPoint = Array.isArray(hp) && hp.length === 3 && hp.every(Number.isFinite)
    && Math.abs(hp[0]) <= 85.001 && Math.abs(hp[1]) <= 180 ? [...hp] : null;

  const stops = [];
  if (Array.isArray(raw.stops)) {
    for (const s of raw.stops.slice(0, MAX_STOPS)) {
      if (!isObj(s) || !Number.isFinite(s.lat) || !Number.isFinite(s.lon)) continue;
      if (Math.abs(s.lat) > 85.001 || Math.abs(s.lon) > 180) continue;
      stops.push({
        num: Number.isInteger(s.num) && s.num > 0 ? s.num : stops.length + 1,
        lat: s.lat, lon: s.lon,
        label: tidy(s.label || '').slice(0, TRAVEL_LABEL_MAX),
      });
    }
  }

  return {
    type,
    distanceM,
    durationS,
    elevationGainM,
    elevationLossM,
    minEleM,
    maxEleM,
    profile,
    ...(profileBreaks.length && { profileBreaks }),
    ...(highPoint && { highPoint }),
    stops,
    showProfile: raw.showProfile !== false,
    showStops: raw.showStops !== false,
    showStats: raw.showStats !== false,
  };
}

export function serializeTravel(travel) {
  const clean = validateTravel(travel, { strict: false });
  return clean || null;
}

/** Format human-readable travel stats omitting any missing values (never fabricates!). */
export function formatTravelStats(travel) {
  if (!travel) return '';
  const parts = [];
  if (Number.isFinite(travel.distanceM) && travel.distanceM > 0) {
    parts.push(`${(travel.distanceM / 1000).toFixed(travel.distanceM < 10000 ? 2 : 1)} km`);
  }
  if (Number.isFinite(travel.durationS) && travel.durationS > 0) {
    const h = Math.floor(travel.durationS / 3600);
    const m = Math.floor((travel.durationS % 3600) / 60);
    parts.push(h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m} min`);
  }
  if (Number.isFinite(travel.elevationGainM)) {
    parts.push(`+${travel.elevationGainM} m`);
  }
  if (Number.isFinite(travel.elevationLossM)) {
    parts.push(`−${travel.elevationLossM} m`);
  }
  return parts.join(' · ');
}

/** A profile split where the track is: at segment ends and across missing heights. */
export function profileRuns(profile, breaks = []) {
  const cuts = [0, ...breaks, profile.length];
  return cuts.slice(1).map((end, i) => profile.slice(cuts[i], end)).filter((run) => run.length);
}

/** Height of the bottom strip and whether it shows at all, so that others can keep clear of it. */
export function travelStripHeight(travel, u) {
  const hasProf = travel?.showProfile && travel.profile?.length >= 2;
  const hasStats = travel?.showStats && formatTravelStats(travel);
  return hasProf || hasStats ? (hasProf ? 11.5 * u : 0) + (hasStats ? 4.2 * u : 0) + 4.8 * u : 0;
}

function smallDisc(pen, x, y, r) {
  const n = 12, R = r / Math.cos(Math.PI / n);
  pen.M(x + r, y);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / n, b = ((i + 1) * 2 * Math.PI) / n;
    pen.Q(x + R * Math.cos(a), y + R * Math.sin(a), x + r * Math.cos(b), y + r * Math.sin(b));
  }
  pen.Z();
}

/** Draw numbered stops, stats plaque, and optional elevation profile strip inside map clip. */
export function drawTravelOverlay(pen, state, data, L, T, helpers, { hideStrip = false, project = null } = {}) {
  const travel = validateTravel(state.travel, { strict: false });
  if (!travel) return;
  const { map, u } = L;
  const { fromLatLon, setLine, glyph } = helpers;
  const k = map.w / 2 / state.half;
  const F = data.type.text;
  const accent = TRAVEL_TYPES[travel.type]?.accent || T.accent;

  // 1. Pre-compute elevation/stats strip rectangle so stop labels NEVER collide with it (MIC-455)
  const hasProf = !hideStrip && travel.showProfile && Array.isArray(travel.profile) && travel.profile.length >= 2;
  const statsTxt = !hideStrip && travel.showStats ? formatTravelStats(travel) : '';
  const hasStrip = Boolean(hasProf || statsTxt);
  const pad = 2.6 * u;
  const stripW = Math.min(map.w - pad * 2, map.w * 0.92);
  const stripX = map.x + (map.w - stripW) / 2;
  const profH = hasProf ? 11.5 * u : 0;
  const headH = statsTxt ? 4.2 * u : 0;
  const boxH = profH + headH + 2.2 * u;
  const boxY = map.y + map.h - pad - boxH;
  const labelBounds = hasStrip
    ? { x: map.x, y: map.y, w: map.w, h: Math.max(20 * u, boxY - map.y - 1.2 * u) }
    : map;

  // 2. Project numbered stops & place labels using deterministic collision avoidance (MIC-455)
  if (travel.showStops && travel.stops.length) {
    const projected = [];
    const labelItems = [];
    const labelMeta = new Map();
    const r = 2.1 * u;

    for (const s of travel.stops) {
      const [wx, wy] = fromLatLon(data.meta.origin, s.lat, s.lon);
      let mx = map.x + map.w / 2 + (wx - state.cx) * k;
      let my = map.y + map.h / 2 - (wy - state.cy) * k;
      if (project) { const q = project(s.lat, s.lon); if (!q) continue; mx = q.x; my = q.y; } // 3D terrain
      const id = `stop-${s.num}`;
      projected.push({ s, id, mx, my, r });
      if (s.label) {
        const lSet = setLine(F, s.label, 0.01);
        const ls = 1.65 * u;
        const lw = lSet.width * ls + 2.4 * u, lh = ls * 1.45;
        labelItems.push({ id, mx, my, r, w: lw, h: lh });
        labelMeta.set(id, { lSet, ls });
      }
    }

    // Draw collision-free labels first so stop numbers always stay 100% legible on top
    const placed = layoutPlaceLabels(labelItems, labelBounds, 1.4 * u);
    for (const box of placed) {
      const m = labelMeta.get(box.id);
      if (!m) continue;
      const f = m.ls / m.lSet.upm;
      pen.M(box.x, box.y); pen.L(box.x + box.w, box.y); pen.L(box.x + box.w, box.y + box.h); pen.L(box.x, box.y + box.h); pen.Z();
      pen.fill(T.bg);
      pen.M(box.x, box.y); pen.L(box.x + box.w, box.y); pen.L(box.x + box.w, box.y + box.h); pen.L(box.x, box.y + box.h); pen.Z();
      pen.stroke(T.text, 0.12 * u);
      for (const [dx, path] of m.lSet.run) glyph(pen, path, box.x + 1.2 * u + dx * f, box.y + m.ls * 1.08, f);
      pen.fill(T.text);
    }

    // Draw numbered stop discs on top of label edges
    for (const { s, mx, my } of projected) {
      smallDisc(pen, mx, my, r + 0.6 * u); pen.fill(T.bg);
      smallDisc(pen, mx, my, r); pen.fill(accent);
      const nSet = setLine(F, String(s.num), 0);
      if (nSet && nSet.run.length) {
        const ns = 1.95 * u, f = ns / nSet.upm;
        const tx = mx - (nSet.width * ns) / 2, ty = my + ns * 0.36;
        for (const [dx, path] of nSet.run) glyph(pen, path, tx + dx * f, ty, f);
        pen.fill(T.bg);
      }
    }
  }

  // 3. Elevation profile strip (ONLY when real profile data exists!)
  if (!hasStrip) return;

  pen.M(stripX, boxY); pen.L(stripX + stripW, boxY); pen.L(stripX + stripW, boxY + boxH); pen.L(stripX, boxY + boxH); pen.Z();
  pen.fill(T.bg);
  pen.M(stripX, boxY); pen.L(stripX + stripW, boxY); pen.L(stripX + stripW, boxY + boxH); pen.L(stripX, boxY + boxH); pen.Z();
  pen.stroke(T.text, 0.14 * u);

  if (statsTxt) {
    const label = `${TRAVEL_TYPES[travel.type]?.name || 'Route'} · ${statsTxt}`;
    const sSet = setLine(F, label, 0.02);
    const ss = Math.min(1.8 * u, sSet.width ? (stripW - 4 * u) / sSet.width : 1.8 * u);
    const f = ss / sSet.upm;
    const tx = stripX + 2 * u, ty = boxY + 3.2 * u;
    for (const [dx, path] of sSet.run) glyph(pen, path, tx + dx * f, ty, f);
    pen.fill(T.text);
  }

  if (hasProf) {
    const px = stripX + 2 * u, pw = stripW - 4 * u;
    const py = boxY + headH + 1.1 * u, ph = profH - 1.2 * u;
    const maxD = travel.profile[travel.profile.length - 1][0] || 1;
    const minE = travel.minEleM ?? Math.min(...travel.profile.map((p) => p[1]));
    const maxE = travel.maxEleM ?? Math.max(...travel.profile.map((p) => p[1]));
    const spanE = Math.max(1, maxE - minE);

    // Subtle baseline
    pen.M(px, py + ph); pen.L(px + pw, py + ph);
    pen.stroke(T.text, 0.10 * u);

    // Area + elevation line, one stretch at a time
    const at = ([d, e]) => [px + (d / maxD) * pw, py + ph - ((e - minE) / spanE) * ph];
    const runs = profileRuns(travel.profile, travel.profileBreaks);
    for (const run of runs) {
      pen.M(at(run[0])[0], py + ph);
      for (const pt of run) pen.L(...at(pt));
      pen.L(at(run.at(-1))[0], py + ph);
      pen.Z();
    }
    pen.fill(accent);

    // Clean top contour line
    for (const run of runs) run.forEach((pt, i) => { if (i === 0) pen.M(...at(pt)); else pen.L(...at(pt)); });
    pen.stroke(T.text, 0.22 * u);
  }
}
