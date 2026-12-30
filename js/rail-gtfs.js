// SPDX-License-Identifier: MIT
// P16.1: one train from a static GTFS ZIP, read in the browser and never sent anywhere.
// Three passes keep even a national feed in bounds: the lines, then the chosen line's trips with their
// calls, then the chosen trip's stations and shape.
import { indexGtfsZip, openEntryStream, streamCsvRows, routeTypeFamily, MAX_ENTRY_BYTES } from './transit.js';
import { validateRail, placeStations, orderStations, isTrack, lengthOf, RailError, MAX_STATIONS } from './rail.js';

const MAX_STREAM = 2.2e9; // a country's stop_times.txt, read line by line
const MAX_TRIPS = 4000;
const bad = (why) => { throw new RailError(why); };
const tidy = (s, n = 80) => String(s ?? '').replace(/\p{Cc}+/gu, ' ').trim().slice(0, n);
const hhmm = (t) => { const m = /^\s*(\d{1,3}):([0-5]\d)/.exec(t || ''); return m ? `${String(Number(m[1]) % 24).padStart(2, '0')}:${m[2]}` : ''; };
const minutes = (t) => { const m = /^\s*(\d{1,3}):([0-5]\d)/.exec(t || ''); return m ? Number(m[1]) * 60 + Number(m[2]) : null; };

async function rows(zip, name, cols, onRow, { required = true, max = MAX_ENTRY_BYTES } = {}) {
  const entry = zip.entries.get(name);
  if (!entry) { if (required) bad(`The feed has no ${name}.`); return false; }
  await streamCsvRows(await openEntryStream(zip, entry, max), cols, onRow);
  return true;
}

/** The feed's railway lines (and, if it has none marked as such, every line). */
export async function openRailFeed(file) {
  const zip = await indexGtfsZip(file);
  const agencies = new Map(), routes = [];
  await rows(zip, 'agency.txt', ['agency_id', 'agency_name'], (r) => agencies.set(r.agency_id || '', tidy(r.agency_name, 48)), { required: false });
  await rows(zip, 'routes.txt', ['route_id', 'agency_id', 'route_short_name', 'route_long_name', 'route_type'], (r) => {
    const agency = agencies.get(r.agency_id || '') || [...agencies.values()][0] || '';
    routes.push({ id: r.route_id, short: tidy(r.route_short_name, 20), long: tidy(r.route_long_name), agency, rail: routeTypeFamily(Number(r.route_type)) === 'rail' });
  });
  const rail = routes.filter((r) => r.rail), list = rail.length ? rail : routes;
  if (!list.length) bad('The feed has no lines.');
  return { zip, routes: list.sort((a, b) => a.short.localeCompare(b.short, undefined, { numeric: true }) || a.long.localeCompare(b.long)), onlyRail: rail.length > 0 };
}

/** The trips of one line, one of each kind (same number and calls), with their ends and times. */
export async function tripsOf(feed, routeId) {
  const trips = new Map();
  await rows(feed.zip, 'trips.txt', ['route_id', 'trip_id', 'service_id', 'shape_id', 'trip_short_name', 'trip_headsign'], (r) => {
    if (r.route_id === routeId && trips.size < MAX_TRIPS) trips.set(r.trip_id, { id: r.trip_id, service: r.service_id, shape: r.shape_id || '', number: tidy(r.trip_short_name, 24), headsign: tidy(r.trip_headsign), calls: [] });
  });
  if (!trips.size) bad('This line has no trips.');
  await rows(feed.zip, 'stop_times.txt', ['trip_id', 'stop_id', 'stop_sequence', 'arrival_time', 'departure_time'], (r) => {
    trips.get(r.trip_id)?.calls.push([Number(r.stop_sequence), r.stop_id, r.arrival_time, r.departure_time]);
  }, { max: MAX_STREAM });
  const names = new Map();
  const wanted = new Set([...trips.values()].flatMap((t) => t.calls.map((c) => c[1])));
  await rows(feed.zip, 'stops.txt', ['stop_id', 'stop_name', 'stop_lat', 'stop_lon'], (r) => {
    if (wanted.has(r.stop_id)) names.set(r.stop_id, { name: tidy(r.stop_name, 48), lat: Number(r.stop_lat), lon: Number(r.stop_lon) });
  });
  const seen = new Map();
  for (const t of trips.values()) {
    t.calls.sort((a, b) => a[0] - b[0]);
    t.stations = t.calls.filter((c) => names.has(c[1]));
    if (t.stations.length < 2) continue;
    const key = `${t.number} ${t.stations.map((c) => `${c[1]} ${c[3]}`).join()}`;
    if (!seen.has(key)) seen.set(key, t);
  }
  const list = [...seen.values()].sort((a, b) => (minutes(a.stations[0][3]) ?? 0) - (minutes(b.stations[0][3]) ?? 0));
  if (!list.length) bad('This line has no trips with stations.');
  return { list, names };
}

export function tripLabel(trip, names) {
  const a = trip.stations[0], b = trip.stations.at(-1);
  return `${hhmm(a[3])} ${names.get(a[1]).name} → ${hhmm(b[2])} ${names.get(b[1]).name}${trip.number ? ` · ${trip.number}` : ''}`;
}

/** Labels for a list of trips; those that would read the same say which station sets them apart. */
export function tripLabels(list, names) {
  const plain = list.map((t) => tripLabel(t, names)), calls = list.map((t) => new Set(t.stations.map((c) => names.get(c[1]).name)));
  return plain.map((label, i) => {
    const twins = list.map((_, j) => j).filter((j) => j !== i && plain[j] === label);
    if (!twins.length) return label;
    const own = [...calls[i]].filter((name) => twins.some((j) => !calls[j].has(name)));
    return `${label} · ${own.length ? `via ${own.sort((a, b) => b.length - a.length).slice(0, 2).join(', ')}` : `${calls[i].size} stations, other times or days`}`;
  });
}

/** The first day on or after `from` (yyyy-mm-dd) that the service runs, else its first day, else ''. */
async function firstDay(zip, service, from) {
  const added = new Set(), removed = new Set();
  let week = null;
  await rows(zip, 'calendar.txt', ['service_id', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday', 'sunday', 'start_date', 'end_date'],
    (r) => { if (r.service_id === service) week = r; }, { required: false });
  await rows(zip, 'calendar_dates.txt', ['service_id', 'date', 'exception_type'],
    (r) => { if (r.service_id === service) (r.exception_type === '1' ? added : removed).add(r.date); }, { required: false, max: MAX_STREAM });
  const days = new Set(added);
  if (week) {
    const iso = (s) => Date.UTC(Number(s.slice(0, 4)), Number(s.slice(4, 6)) - 1, Number(s.slice(6)));
    const names = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday'];
    for (let t = iso(week.start_date), end = Math.min(iso(week.end_date), t + 800 * 864e5); t <= end; t += 864e5) {
      const key = new Date(t).toISOString().slice(0, 10).replaceAll('-', '');
      if (week[names[new Date(t).getUTCDay()]] === '1' && !removed.has(key)) days.add(key);
    }
  }
  const sorted = [...days].sort(), want = from.replaceAll('-', '');
  const day = sorted.find((d) => d >= want) || sorted[0];
  return day ? `${day.slice(0, 4)}-${day.slice(4, 6)}-${day.slice(6)}` : '';
}

/** The journey of one trip: { rail, lines }. Its line is drawn only if the feed's shape follows a track. */
export async function journeyOf(feed, route, trip, names, today) {
  const calls = trip.stations.slice(0, MAX_STATIONS);
  let stations = calls.map((c, i) => ({ ...names.get(c[1]), a: i ? hhmm(c[2]) : '', d: i < calls.length - 1 ? hhmm(c[3]) : '', km: null }));
  const shape = [];
  if (trip.shape) {
    await rows(feed.zip, 'shapes.txt', ['shape_id', 'shape_pt_lat', 'shape_pt_lon', 'shape_pt_sequence'], (r) => {
      if (r.shape_id !== trip.shape) return;
      const lat = Number(r.shape_pt_lat), lon = Number(r.shape_pt_lon);
      if (Math.abs(lat) <= 85 && Math.abs(lon) <= 180) shape.push([Number(r.shape_pt_sequence), lat, lon]);
    }, { required: false, max: MAX_STREAM });
  }
  let line = shape.sort((a, b) => a[0] - b[0]).map((p) => [p[1], p[2]]);
  // A shape that is only the stations joined up is not the railway.
  const track = line.length > stations.length * 3 && isTrack([line]);
  if (track) {
    // only the part between the first and last station of this trip
    const nearest = (s) => line.reduce((best, p, i) => { const d = Math.hypot(p[0] - s.lat, (p[1] - s.lon) * Math.cos((s.lat * Math.PI) / 180)); return d < best[0] ? [d, i] : best; }, [Infinity, 0])[1];
    const i = nearest(stations[0]), j = nearest(stations.at(-1));
    if (j - i > 1) line = line.slice(i, j + 1);
    stations = orderStations(placeStations([line], stations));
  }
  const lines = track ? [line] : [];
  const start = minutes(calls[0][3]), end = minutes(calls.at(-1)[2]);
  const rail = validateRail({
    name: route.long || route.short, number: trip.number || route.short, operator: route.agency,
    date: await firstDay(feed.zip, trip.service, today), caption: '', silhouette: 'none',
    stations,
    distanceM: track ? Math.round(lengthOf(lines)) : null,
    durationMin: start !== null && end !== null && end > start ? end - start : null,
    clock: 'timetable', profile: null, heights: null,
    geometry: track ? 'track' : 'none',
    sources: [{ what: 'times', name: `Timetable${track ? ' and track' : ''}: ${route.agency || 'the feed’s operator'}, imported GTFS feed`, licence: '', url: '' }],
  });
  return { rail, lines };
}
