// SPDX-License-Identifier: MIT
// P20-B: Intercity Journey. A journey by coach: its number, operator and date, the stops in order,
// distance, times and the line's heights, under the map that shows the route (state.route).
// Pure module: nothing is invented here. What a file does not say stays empty.
// Data source: Fintraffic national GTFS feed, CC BY 4.0. Route geometry © OpenStreetMap contributors, ODbL.
import { routeLines } from './route.js';
import { profileRuns } from './travel-story.js';
import { layoutPlaceLabels } from './places.js';

export const JOURNEY_TEXT = { name: 60, number: 24, operator: 48, caption: 90 };
export const MAX_STATIONS = 80;
const MAX_PROFILE = 2400, STATION_NAME = 48;
const CLOCKS = { timetable: 'timetable', measured: 'running times' };
const HEIGHTS = { measured: 'measured in the file', estimated: 'estimated from a terrain model' };

export class JourneyError extends Error { name = 'JourneyError'; }
const bad = (why) => { throw new JourneyError(why); };
const tidy = (s, max) => String(s ?? '').replace(/\p{Cc}+/gu, ' ').trim().slice(0, max);
const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v, lo, hi) => (Number.isFinite(v) && v >= lo && v <= hi ? v : null);
const clock = (s) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : '');

/* ---------- the data ---------- */

/** A clean copy, or null when there is none. strict: damaged data is an error. */
export function validateJourney(raw, { strict = false } = {}) {
  const fail = () => (strict ? bad('Its journey data is damaged.') : null);
  if (raw === undefined || raw === null) return null;
  if (!isObj(raw)) return fail();
  
  // The journey file wraps rail-compatible data
  const rail = raw.rail || raw;
  if (!isObj(rail) || !Array.isArray(rail.stations) || rail.stations.length > MAX_STATIONS) return fail();
  
  const stations = [];
  for (const s of rail.stations) {
    if (!isObj(s) || num(s.lat, -85.001, 85.001) === null || num(s.lon, -180, 180) === null) return fail();
    stations.push({
      name: tidy(s.name, STATION_NAME),
      lat: s.lat,
      lon: s.lon,
      km: num(s.km, 0, 40000),
      a: clock(s.a),
      d: clock(s.d),
      ...(s.pass === true && { pass: true }),
      ...(s.off === true && { off: true }),
    });
  }
  
  const journey = {
    name: tidy(rail.name, JOURNEY_TEXT.name),
    number: tidy(rail.number, JOURNEY_TEXT.number),
    operator: tidy(rail.operator, JOURNEY_TEXT.operator),
    date: tidy(rail.date, 10),
    caption: tidy(rail.caption, JOURNEY_TEXT.caption),
    silhouette: tidy(rail.silhouette, 20),
    variant: tidy(rail.variant, 200),
    stations,
    distanceM: num(rail.distanceM, 0, 5e7),
    durationMin: num(rail.durationMin, 0, 10080),
    clock: CLOCKS[rail.clock] ? rail.clock : '',
    profile: Array.isArray(rail.profile) && rail.profile.length <= MAX_PROFILE
      ? rail.profile.filter((p) => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && Number.isFinite(p[1]))
      : null,
    profileBreaks: Array.isArray(rail.profileBreaks) ? rail.profileBreaks.filter(Number.isInteger) : [],
    heights: HEIGHTS[rail.heights] ? rail.heights : '',
    geometry: typeof rail.geometry === 'string' ? rail.geometry : '',
    sources: Array.isArray(rail.sources) ? rail.sources.filter(isObj).map((s) => ({
      name: tidy(s.name, 200),
      url: tidy(s.url, 300),
      licence: tidy(s.licence, 60),
    })) : [],
    show: isObj(rail.show) ? {
      stations: rail.show.stations !== false,
      times: rail.show.times !== false,
      profile: rail.show.profile !== false,
    } : { stations: true, times: true, profile: true },
  };
  
  // Journey-specific metadata
  if (isObj(raw.journey)) {
    journey.journey = {
      mode: tidy(raw.journey.mode, 20) || 'bus',
      country: tidy(raw.journey.country, 40),
      theme: tidy(raw.journey.theme, 20),
      lettering: tidy(raw.journey.lettering, 20),
      landscape: raw.journey.landscape === true,
      tripCount: num(raw.journey.tripCount, 0, 10000),
      feedRouteId: tidy(raw.journey.feedRouteId, 40),
      feedRouteName: tidy(raw.journey.feedRouteName, 200),
      agencyName: tidy(raw.journey.agencyName, 100),
    };
  }
  
  // Route geometry
  if (isObj(raw.route) && Array.isArray(raw.route.lines)) {
    journey.route = { lines: raw.route.lines.filter((l) => typeof l === 'string') };
  }
  
  // Title/subtitle
  journey.title = tidy(raw.title, 80) || journey.name;
  journey.subtitle = tidy(raw.subtitle, 120);
  
  return journey;
}

/* ---------- stats ---------- */

const thousands = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');

export function durationText(min) {
  if (!Number.isFinite(min) || min <= 0) return '';
  const h = Math.floor(min / 60), m = Math.round(min % 60);
  if (h && m) return `${h} h ${m} min`;
  if (h) return `${h} h`;
  return `${m} min`;
}

/** Distance, time and clock times, each only when known, each saying where it is from. */
export function statsText(journey) {
  const first = journey.stations[0], last = journey.stations.at(-1), parts = [];
  if (journey.distanceM) parts.push(`${(journey.distanceM / 1000).toFixed(journey.distanceM < 100000 ? 1 : 0)} km`);
  if (journey.durationMin) parts.push(durationText(journey.durationMin));
  if (journey.clock && first?.d && last?.a) {
    const nextDay = last.a <= first.d || journey.durationMin > 1440;
    parts.push(`${first.d} – ${last.a}${nextDay ? ' next day' : ''}`);
  }
  if (journey.clock && journey.durationMin) parts.push(CLOCKS[journey.clock]);
  return parts.join('  ·  ');
}

export function heightText(journey) {
  if (!journey.profile) return '';
  const h = journey.profile.map((p) => p[1]);
  return `Height ${Math.round(Math.min(...h))}–${Math.round(Math.max(...h))} m, ${HEIGHTS[journey.heights] || 'source not stated'}`;
}

/** What must be printed with the poster, beside the map's own credit. */
export const journeyCredits = (journey) => {
  if (!journey) return [];
  return journey.sources.map((s) => [s.name, s.licence].filter(Boolean).join(', '));
};

/* ---------- head text ---------- */

export function headText(journey) {
  if (!journey) return '';
  const parts = [];
  if (journey.name) parts.push(journey.name);
  if (journey.number) parts.push(journey.number);
  return parts.join(' · ');
}

/* ---------- data loading ---------- */

let indexCache = null;

/** Load the journey index (catalog of available routes). */
export async function loadJourneyIndex(url = 'journey/index.json') {
  if (indexCache) return indexCache;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    indexCache = await res.json();
    return indexCache;
  } catch {
    return null;
  }
}

/** Load a specific journey route file. */
export async function loadJourney(routeKey, index = null) {
  const idx = index || await loadJourneyIndex();
  if (!idx || !idx.routes || !idx.routes[routeKey]) return null;
  const entry = idx.routes[routeKey];
  const url = `journey/${entry.path}${entry.file}`;
  try {
    const res = await fetch(url);
    if (!res.ok) return null;
    const raw = await res.json();
    return validateJourney(raw, { strict: true });
  } catch {
    return null;
  }
}

/** Clear the index cache (for tests). */
export function clearJourneyCache() {
  indexCache = null;
}

/* ---------- bounding box ---------- */

/** The geographic box of a journey: its route lines and stations. Returns null when empty. */
export function journeyBox(journey, route) {
  if (!journey) return null;
  let south = 90, north = -90, west = 180, east = -180, found = false;
  const add = (lat, lon) => {
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) return;
    south = Math.min(south, lat); north = Math.max(north, lat);
    west = Math.min(west, lon); east = Math.max(east, lon);
    found = true;
  };
  for (const s of journey.stations || []) add(s.lat, s.lon);
  if (route?.lines) {
    for (const line of route.lines) {
      for (const [lat, lon] of routeLines({ lines: [line] }).flat()) add(lat, lon);
    }
  }
  if (!found) return null;
  const lat = (south + north) / 2, lon = (west + east) / 2;
  const c = Math.cos(lat * Math.PI / 180);
  return {
    lat, lon,
    w: Math.max(100, (east - west) * c * 111195.08),
    h: Math.max(100, (north - south) * 111195.08),
  };
}

/* ---------- card layout ---------- */

const ROW = { pad: 1.6, head: 5, line: 10.5, stats: 3.4, profile: 10, caption: 3.6, source: 1.7 };

const shownStations = (journey) => (journey.stations || []).filter((s) => !s.off);

/** Which rows the journey card shows, in order. */
function cardRows(journey) {
  const rows = [];
  if (headText(journey)) rows.push('head');
  if (shownStations(journey).length > 1) rows.push('line');
  if (statsText(journey)) rows.push('stats');
  if (journey.show?.profile && journey.profile) rows.push('profile');
  if (journey.caption) rows.push('caption');
  for (let i = 0; i < journeyCredits(journey).length; i++) rows.push(`source${i}`);
  return rows;
}

function rowHeight(name, journey) {
  if (name === 'head') return ROW.head;
  if (name === 'line') return shownStations(journey).length * ROW.line;
  if (name === 'stats') return ROW.stats;
  if (name === 'profile') return ROW.profile;
  if (name === 'caption') return ROW.caption;
  return ROW.source;
}

/** The journey card's natural height and scale factor, following the railCard pattern. */
export function journeyCard(journey, u, mapH, width = Infinity, beside = false) {
  const names = cardRows(journey);
  if (!names.length) return null;
  const natural = (names.reduce((n, name) => n + rowHeight(name, journey), 0) + 2 * ROW.pad) * u;
  const k = beside
    ? Math.min(1.35, (mapH * 0.94) / natural, width / (56 * u))
    : Math.min(1, (mapH * 0.46) / natural, width / (64 * u));
  return { h: natural * k, k, rows: names };
}

/* ---------- card drawing ---------- */

/** Write text with the rail.js write() pattern. Returns width. */
function writeText(pen, helpers, text, x, y, size, color, align = 0, max = Infinity) {
  if (!text) return 0;
  const set = helpers.setLine(helpers.face, helpers.plain ? helpers.plain(text) : text, 0.02);
  const s = Math.min(size, set.width ? max / set.width : size), f = s / set.upm;
  for (const [dx, path] of set.run) helpers.glyph(pen, path, x - set.width * s * align + dx * f, y, f);
  if (set.run.length) pen.fill(color);
  return set.width * s;
}

const rectPath = (pen, x, y, w, h) => { pen.M(x, y); pen.L(x + w, y); pen.L(x + w, y + h); pen.L(x, y + h); pen.Z(); };

function discPath(pen, x, y, r) {
  const n = 12, R = r / Math.cos(Math.PI / n);
  pen.M(x + r, y);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / n, b = ((i + 1) * 2 * Math.PI) / n;
    pen.Q(x + R * Math.cos(a), y + R * Math.sin(a), x + r * Math.cos(b), y + r * Math.sin(b));
  }
  pen.Z();
}

/** Draw the journey card: header, station ladder, stats, profile, credits. */
export function drawJourneyCard(pen, journey, L, T, helpers) {
  const card = L.card;
  if (!card) return;
  const u = L.u, k = card.k || 1;
  const x = card.x, w = card.w;
  let y = card.y + ROW.pad * u * k;
  const pad = ROW.pad * u * k;
  const innerW = w - 2 * pad;

  for (const name of card.rows || cardRows(journey)) {
    if (name === 'head') {
      const head = headText(journey);
      writeText(pen, helpers, head, x + pad, y + ROW.head * u * k * 0.7, 2.8 * u * k, T.text, 0, innerW);
      y += ROW.head * u * k;
    } else if (name === 'line') {
      const stations = shownStations(journey);
      const lineH = ROW.line * u * k;
      const dotX = x + pad + 1.5 * u * k;
      // Vertical connector
      pen.M(dotX, y + lineH / 2);
      pen.L(dotX, y + (stations.length - 0.5) * lineH);
      pen.stroke(T.text, 0.2 * u * k);
      for (let i = 0; i < stations.length; i++) {
        const st = stations[i];
        const cy = y + i * lineH + lineH / 2;
        const isEndpoint = i === 0 || i === stations.length - 1;
        // Dot
        discPath(pen, dotX, cy, (isEndpoint ? 1.0 : 0.6) * u * k);
        pen.fill(isEndpoint ? T.accent : T.bg);
        pen.stroke(T.text, 0.15 * u * k);
        // Name
        writeText(pen, helpers, st.name, dotX + 3 * u * k, cy + 0.3 * u * k, 1.8 * u * k, T.text, 0, innerW - 16 * u * k);
        // KM
        if (Number.isFinite(st.km)) {
          writeText(pen, helpers, `${st.km.toFixed(st.km < 100 ? 1 : 0)} km`, x + w - pad - 10 * u * k, cy + 0.3 * u * k, 1.3 * u * k, T.text, 1, 10 * u * k);
        }
        // Times
        if (journey.show?.times !== false) {
          const timeStr = [st.a, st.d].filter(Boolean).join('/');
          if (timeStr) {
            writeText(pen, helpers, timeStr, x + w - pad, cy + 0.3 * u * k, 1.3 * u * k, T.accent, 1, 8 * u * k);
          }
        }
      }
      y += stations.length * lineH;
    } else if (name === 'stats') {
      writeText(pen, helpers, statsText(journey), x + pad, y + ROW.stats * u * k * 0.7, 1.5 * u * k, T.text, 0, innerW);
      y += ROW.stats * u * k;
    } else if (name === 'profile' && journey.profile) {
      drawProfileRow(pen, journey, x + pad, y, innerW, ROW.profile * u * k, T, u * k, helpers);
      y += ROW.profile * u * k;
    } else if (name === 'caption' && journey.caption) {
      writeText(pen, helpers, journey.caption, x + pad, y + ROW.caption * u * k * 0.7, 1.3 * u * k, T.text, 0, innerW);
      y += ROW.caption * u * k;
    } else if (name.startsWith('source')) {
      const idx = Number(name.slice(6));
      const credits = journeyCredits(journey);
      if (credits[idx]) {
        writeText(pen, helpers, credits[idx], x + pad, y + ROW.source * u * k * 0.7, 1.1 * u * k, T.text, 0, innerW);
      }
      y += ROW.source * u * k;
    }
  }
}

/** Draw a small elevation profile row. */
function drawProfileRow(pen, journey, x, y, w, h, T, u, helpers) {
  const profile = journey.profile;
  if (!profile || profile.length < 2) return;
  const elevations = profile.map((p) => p[1]);
  const minEle = Math.min(...elevations), maxEle = Math.max(...elevations);
  const eleRange = Math.max(1, maxEle - minEle);
  const maxDist = Math.max(...profile.map((p) => p[0]));
  if (maxDist <= 0) return;

  const padY = 0.5 * u;
  const plotH = h - 2 * padY;

  // Background
  rectPath(pen, x, y, w, h);
  pen.fill(T.bg);

  // Profile line
  for (let i = 0; i < profile.length; i++) {
    const [dist, ele] = profile[i];
    const px = x + (dist / maxDist) * w;
    const py = y + padY + plotH - ((ele - minEle) / eleRange) * plotH;
    if (i === 0) pen.M(px, py);
    else pen.L(px, py);
  }
  pen.stroke(T.accent, 0.3 * u);

  // Label
  writeText(pen, helpers, heightText(journey), x, y - 0.3 * u, 1.1 * u, T.text, 0, w);
}
