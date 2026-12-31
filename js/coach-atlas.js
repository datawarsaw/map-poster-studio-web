// SPDX-License-Identifier: MIT
// P20-C: Coach Atlas — the full Finnish bus network from the Fintraffic national GTFS feed.
// Every bus route with geometry, classified by geographic scope (intercity / regional / urban)
// and colour-coded by operator group. A minimalist collectible network visualization.
// Data source: Fintraffic, CC BY 4.0. Route geometry © OpenStreetMap contributors, ODbL 1.0.
// Pure module: no document, no network.
import { write, disc } from './rail.js';

export const COACH_ATLAS_TEXT = { title: 80, subtitle: 120 };
export const MAX_ATLAS_ROUTES = 5000;
export const MAX_GEOMETRY_CHARS = 50000;

export class CoachAtlasError extends Error { name = 'CoachAtlasError'; }
const bad = (why) => { throw new CoachAtlasError(why); };
const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const tidy = (s, max) => String(s ?? '').replace(/\p{Cc}+/gu, ' ').trim().slice(0, max);
const num = (v, lo, hi) => (Number.isFinite(v) && v >= lo && v <= hi ? v : null);

/* ---------- polyline decoding (same format as route.js, standalone for batch use) ---------- */

/** Decode an encoded polyline string into a flat [lat, lon, lat, lon…] array. */
function decodePolyline(text) {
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

/** Decode into array of [lat, lon] pairs. */
function decodePoints(text) {
  const flat = decodePolyline(text);
  if (!flat) return null;
  const pts = [];
  for (let i = 0; i < flat.length; i += 2) pts.push([flat[i], flat[i + 1]]);
  return pts;
}

/* ---------- operator group colours ---------- */

// Distinct, print-friendly colours for each operator group.
// Chosen for contrast against paper backgrounds and mutual distinguishability.
export const GROUP_COLORS = {
  'OnniBus': '#E63946',           // red — the intercity express brand
  'Koiviston Auto': '#1D3557',    // dark blue — largest regional group
  'Savonlinja': '#2A9D8F',        // teal
  'Ventoniemi': '#E9C46A',        // sand yellow
  'Länsilinjat': '#F4A261',       // orange
  'Nysse (Tampere)': '#E76F51',   // coral
  'FÖLI (Turku)': '#264653',      // dark slate
  'HSL (Helsinki)': '#457B9D',    // steel blue
  'OSL (Oulu)': '#6A4C93',        // purple
  'Waltti': '#8AB17D',            // sage green
  'Matkahuolto': '#B56576',       // rose
  'Pohjolan Liikenne': '#3A506B',  // navy
  'Vekka': '#C9ADA7',             // mauve
  'LS-Liikennelinjat': '#52796F', // forest
  'Other operators': '#9A8C98',   // warm grey
};

export const SCOPE_WEIGHTS = {
  intercity: 1.0,   // full weight
  regional: 0.65,   // medium
  urban: 0.35,      // thin
};

export const SCOPE_LABELS = {
  intercity: 'Intercity (50+ km)',
  regional: 'Regional (10–50 km)',
  urban: 'Urban (< 10 km)',
};

/* ---------- validation ---------- */

/** Validate a coach atlas data file. strict: damaged data throws CoachAtlasError. */
export function validateCoachAtlas(raw, { strict = false } = {}) {
  const fail = (why = 'Its coach atlas data is damaged.') => (strict ? bad(why) : null);
  if (raw === undefined || raw === null) return null;
  if (!isObj(raw)) return fail();

  // Reference format: just a version pointer, full data loaded from server
  if (raw.format === 'cartographication-coach-atlas-ref') {
    const version = tidy(raw.version, 40);
    if (!version) return fail('Missing atlas version.');
    return { format: raw.format, version, _ref: true };
  }

  if (raw.format !== 'cartographication-coach-atlas') return fail('Wrong format.');
  if (!isObj(raw.source)) return fail('Missing source.');
  if (!Array.isArray(raw.routes) || raw.routes.length === 0 || raw.routes.length > MAX_ATLAS_ROUTES) {
    return fail(`Atlas needs between 1 and ${MAX_ATLAS_ROUTES} routes.`);
  }

  const routes = [];
  for (const r of raw.routes) {
    if (!isObj(r)) return fail('Invalid route entry.');
    const id = tidy(r.id, 32);
    const geometry = typeof r.geometry === 'string' ? r.geometry : '';
    if (!id || !geometry || geometry.length > MAX_GEOMETRY_CHARS) return fail(`Invalid route: ${id}`);
    const scope = ['intercity', 'regional', 'urban'].includes(r.scope) ? r.scope : 'urban';
    routes.push({
      id,
      short: tidy(r.short, 20),
      long: tidy(r.long, 120),
      agency: tidy(r.agency, 80),
      group: tidy(r.group, 40) || 'Other operators',
      scope,
      trips: num(r.trips, 0, 100000) ?? 0,
      distanceM: num(r.distanceM, 0, 5e7) ?? 0,
      geometry,
    });
  }

  return {
    format: raw.format,
    schema: num(raw.schema, 1, 10) ?? 1,
    version: tidy(raw.version, 40) || '',
    source: {
      publisher: tidy(raw.source.publisher, 80),
      url: tidy(raw.source.url, 300),
      produced: tidy(raw.source.produced, 10),
      licence: tidy(raw.source.licence, 40),
    },
    stats: isObj(raw.stats) ? {
      totalRoutes: num(raw.stats.totalRoutes, 0, MAX_ATLAS_ROUTES) ?? routes.length,
      totalAgencies: num(raw.stats.totalAgencies, 0, 1000) ?? 0,
      scopeCounts: isObj(raw.stats.scopeCounts) ? raw.stats.scopeCounts : {},
      groupCounts: isObj(raw.stats.groupCounts) ? raw.stats.groupCounts : {},
    } : {},
    sources: Array.isArray(raw.sources) ? raw.sources.filter(isObj).map((s) => ({
      name: tidy(s.name, 200),
      url: tidy(s.url, 300),
      licence: tidy(s.licence, 60),
    })) : [],
    routes,
  };
}

/** Serialize a coach atlas for project storage: just a version reference, not the full 1.4 MB data.
 *  The full data is reloaded from the server when the project is opened. */
export function serializeCoachAtlas(atlas) {
  if (!atlas) return null;
  const validated = validateCoachAtlas(atlas);
  if (!validated) return null;
  // If it's already a reference, pass it through
  if (validated._ref) return { format: 'cartographication-coach-atlas-ref', version: validated.version };
  // Full atlas: extract version from source or use a content hash
  const version = validated.version || validated.source?.produced || '';
  return { format: 'cartographication-coach-atlas-ref', version };
}

/* ---------- bounding box ---------- */

/** Compute the geographic bounding box of all routes in the atlas. */
export function coachAtlasBounds(atlas) {
  let south = 90, north = -90, west = 180, east = -180;
  for (const r of atlas.routes) {
    const pts = decodePoints(r.geometry);
    if (!pts) continue;
    for (const [lat, lon] of pts) {
      if (lat < south) south = lat;
      if (lat > north) north = lat;
      if (lon < west) west = lon;
      if (lon > east) east = lon;
    }
  }
  if (south > north) return null;
  return {
    south, north, west, east,
    lat: (south + north) / 2,
    lon: (west + east) / 2,
  };
}

/* ---------- data loading ---------- */

/** Load the atlas index to find the latest version. */
export async function loadCoachAtlasIndex(base = 'coach-atlas/') {
  const resp = await fetch(`${base}index.json`);
  if (!resp.ok) throw new CoachAtlasError('Coach atlas index not found.');
  return resp.json();
}

/** Load a specific version of the atlas data. */
export async function loadCoachAtlas(version, base = 'coach-atlas/') {
  const resp = await fetch(`${base}${version}/atlas.json`);
  if (!resp.ok) throw new CoachAtlasError(`Coach atlas ${version} not found.`);
  const raw = await resp.json();
  return validateCoachAtlas(raw, { strict: true });
}

/* ---------- colour helpers ---------- */

function mixHex(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return '#' + [0, 1, 2].map((i) => Math.round(pa[i] + (pb[i] - pa[i]) * t).toString(16).padStart(2, '0')).join('');
}

/* ---------- the renderer ---------- */

/**
 * Draw the coach atlas as a full-poster composition.
 * pen: the drawing pen; atlas: validated atlas data; L: layout { card, u, map };
 * T: theme colours; helpers: { setLine, glyph, face, plain } for text.
 */
export function drawCoachAtlasCard(pen, atlas, L, T, helpers) {
  const card = L.card, u = L.u;
  const rect = (x, y, w, h) => { pen.M(x, y); pen.L(x + w, y); pen.L(x + w, y + h); pen.L(x, y + h); pen.Z(); };

  // Layout regions within the card
  const pad = 4 * u;
  const headH = 14 * u;
  const legendH = 30 * u;
  const footH = 8 * u;
  const head = { x: card.x + pad, y: card.y + pad, w: card.w - 2 * pad, h: headH };
  const map = { x: card.x + pad, y: head.y + head.h + 2 * u, w: card.w - 2 * pad, h: card.h - headH - legendH - footH - 6 * u };
  const legend = { x: card.x + pad, y: map.y + map.h + 2 * u, w: card.w - 2 * pad, h: legendH };
  const foot = { x: card.x + pad, y: legend.y + legend.h + 1 * u, w: card.w - 2 * pad, h: footH };

  const faded = mixHex(T.bg, T.text, 0.22);
  const muted = mixHex(T.bg, T.text, 0.55);

  /* --- Header: title, stats --- */
  write(pen, helpers, 'FINLAND BY COACH', head.x, head.y + 5 * u, 4.2 * u, T.text, 0, head.w * 0.6);
  write(pen, helpers, 'The national bus network · every route in the Fintraffic open data feed', head.x, head.y + 9.5 * u, 1.5 * u, muted, 0, head.w * 0.8);

  const stats = atlas.stats;
  const statLine = [
    `${stats.totalRoutes ?? atlas.routes.length} routes`,
    `${stats.totalAgencies ?? 0} operators`,
    `${stats.scopeCounts?.intercity ?? 0} intercity`,
    `${stats.scopeCounts?.regional ?? 0} regional`,
    `${stats.scopeCounts?.urban ?? 0} urban`,
  ].join('  ·  ');
  write(pen, helpers, statLine, head.x + head.w, head.y + 5 * u, 1.5 * u, T.accent, 1, head.w * 0.35);
  write(pen, helpers, `Feed date: ${atlas.source.produced || 'unknown'}`, head.x + head.w, head.y + 9.5 * u, 1.3 * u, muted, 1, head.w * 0.3);

  // Header rule
  rect(pen, head.x, head.y + head.h - 0.1 * u, head.w, 0.15 * u); pen.fill(T.text);

  /* --- Map: all routes projected onto the card --- */
  const bounds = coachAtlasBounds(atlas);
  if (!bounds) return;

  const RAD = Math.PI / 180;
  const cosLat = Math.cos(bounds.lat * RAD);
  const padFracX = 0.02, padFracY = 0.03;
  const spanLon = Math.max(0.01, (bounds.east - bounds.west) * cosLat);
  const spanLat = Math.max(0.01, bounds.north - bounds.south);
  const sc = Math.min((map.w * (1 - 2 * padFracX)) / spanLon, (map.h * (1 - 2 * padFracY)) / spanLat);
  const project = (lat, lon) => [
    map.x + map.w / 2 + (lon - bounds.lon) * cosLat * sc,
    map.y + map.h / 2 - (lat - bounds.lat) * sc,
  ];

  // Map background
  rect(pen, map.x, map.y, map.w, map.h); pen.fill(mixHex(T.bg, T.water, 0.06));
  pen.clip({ ...map, id: 'coach-atlas-map' });

  // Graticule
  const stepDeg = spanLat < 2 ? 0.5 : spanLat < 5 ? 1 : 2;
  const latMin = Math.floor((bounds.south - 0.5) / stepDeg) * stepDeg;
  const latMax = Math.ceil((bounds.north + 0.5) / stepDeg) * stepDeg;
  const lonMin = Math.floor((bounds.west - 0.5) / stepDeg) * stepDeg;
  const lonMax = Math.ceil((bounds.east + 0.5) / stepDeg) * stepDeg;
  for (let lat = latMin; lat <= latMax; lat += stepDeg) {
    const [, py] = project(lat, bounds.lon);
    if (py > map.y && py < map.y + map.h) { pen.M(map.x, py); pen.L(map.x + map.w, py); }
  }
  for (let lon = lonMin; lon <= lonMax; lon += stepDeg) {
    const [px] = project(bounds.lat, lon);
    if (px > map.x && px < map.x + map.w) { pen.M(px, map.y); pen.L(px, map.y + map.h); }
  }
  pen.stroke(mixHex(T.bg, T.text, 0.07), 0.06 * u);

  // Draw routes: urban first (thin, background), then regional, then intercity (thick, foreground)
  const scopeOrder = { urban: 0, regional: 1, intercity: 2 };
  const sorted = [...atlas.routes].sort((a, b) => scopeOrder[a.scope] - scopeOrder[b.scope]);

  const baseWidth = Math.max(0.3, Math.min(0.8, Math.min(map.w, map.h) / (200 * u))) * u;

  for (const r of sorted) {
    const pts = decodePoints(r.geometry);
    if (!pts || pts.length < 2) continue;

    const color = GROUP_COLORS[r.group] || GROUP_COLORS['Other operators'];
    const weight = SCOPE_WEIGHTS[r.scope] ?? 0.35;
    const lw = baseWidth * weight;

    // Draw the polyline
    for (let i = 0; i < pts.length; i++) {
      const [px, py] = project(pts[i][0], pts[i][1]);
      if (i === 0) pen.M(px, py);
      else pen.L(px, py);
    }
    pen.stroke(color, lw);
  }

  pen.unclip();

  // Map frame
  rect(pen, map.x, map.y, map.w, map.h); pen.stroke(T.text, 0.12 * u);

  /* --- Legend: operator groups with colours + scope weights --- */
  const legendY = legend.y;
  write(pen, helpers, 'OPERATORS', legend.x, legendY + 2.5 * u, 1.8 * u, T.text, 0, legend.w * 0.2);

  // Three-column legend for operator groups
  const groups = Object.entries(GROUP_COLORS)
    .filter(([name]) => stats.groupCounts?.[name] > 0 || name === 'Other operators')
    .sort((a, b) => (stats.groupCounts?.[b[0]] ?? 0) - (stats.groupCounts?.[a[0]] ?? 0));

  const colW = legend.w / 3;
  const rowH = 2.8 * u;
  const maxRows = Math.floor((legend.h - 8 * u) / rowH);

  groups.forEach(([name, color], i) => {
    const col = Math.floor(i / maxRows);
    const row = i % maxRows;
    if (col >= 3) return;
    const gx = legend.x + col * colW;
    const gy = legendY + 5 * u + row * rowH;
    const count = stats.groupCounts?.[name] ?? 0;

    // Colour swatch
    rect(pen, gx, gy, 2.5 * u, 1.8 * u); pen.fill(color);
    // Label
    write(pen, helpers, `${name} (${count})`, gx + 3.5 * u, gy + 1.5 * u, 1.3 * u, T.text, 0, colW - 5 * u);
  });

  // Scope legend at the bottom of the legend area
  const scopeY = legendY + legend.h - 3 * u;
  write(pen, helpers, 'SCOPE:', legend.x, scopeY, 1.3 * u, muted, 0, 10 * u);
  let sx = legend.x + 10 * u;
  for (const [scope, label] of Object.entries(SCOPE_LABELS)) {
    const lw = baseWidth * (SCOPE_WEIGHTS[scope] ?? 0.35) * 3;
    pen.M(sx, scopeY - 0.5 * u); pen.L(sx + 4 * u, scopeY - 0.5 * u);
    pen.stroke(T.text, lw);
    const w = write(pen, helpers, label, sx + 5 * u, scopeY, 1.2 * u, muted, 0, 30 * u);
    sx += 5 * u + w + 4 * u;
  }

  /* --- Footer: sources and attribution --- */
  const sourceText = atlas.sources.map((s) => `${s.name} (${s.licence})`).join(' · ');
  write(pen, helpers, sourceText, foot.x, foot.y + 2 * u, 1.1 * u, muted, 0, foot.w);
  write(pen, helpers, 'Route geometry simplified for national-scale display. Not for navigation.', foot.x, foot.y + 5 * u, 1.0 * u, faded, 0, foot.w);
}

/* ---------- preset definition ---------- */

export const COACH_ATLAS_PRESETS = [
  {
    id: 'coach-atlas-finland',
    collection: 'coach-atlas',
    country: 'Finland',
    mode: 'coach-atlas',
    title: 'Finland by Coach',
    subtitle: 'The national bus network',
    landscape: false,
    theme: 'ivory',
    lettering: 'grotesk',
  },
];
