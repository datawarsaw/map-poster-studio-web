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
