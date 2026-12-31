// SPDX-License-Identifier: MIT
// P17.1 My Line: the data of one line poster. A variant is one exact order of stops, as trips in the
// timetable data run it, so a chosen "from" and "to" are always on one trip without a change.
// Pure module: no document, no network. Everything a poster needs is inside it, so a saved poster
// stays as it was when the library is refreshed.

import { SERIES, validateAtlas, stationName } from './line-atlas.js';

export const VIEWS = { network: 'Full network', line: 'Line on the network', segment: 'Your stretch only' };
export const MODES = { tram: 'Tram', metro: 'Metro', rail: 'Train', bus: 'Bus', ferry: 'Ferry' };
export const DEDICATION_MAX = 90;
export const MAX_STOPS = 200;
const MAX_PATH = 200000, MAX_NET = 900000, MAX_PIECES = 30000;

export class LineError extends Error { name = 'LineError'; }
const bad = (why) => { throw new LineError(why); };
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const tidy = (s, max) => [...String(s ?? '').replace(/\p{Cc}+/gu, ' ').trim()].slice(0, max).join('');
const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : null);
const link = (s) => (/^https:\/\/[^\s"<>()]{4,200}$/.test(s) ? s : '');

/** The usual polyline text (five decimals) as [[lat, lon], ...], or null when damaged. */
export function decode(text) {
  const out = [];
  let lat = 0, lon = 0, axis = 0;
  for (let i = 0; i < text.length;) {
    let n = 0, shift = 0, c;
    do {
      c = text.charCodeAt(i++) - 63;
      if (!(c >= 0 && c < 64) || shift > 25) return null;
      n |= (c & 31) << shift; shift += 5;
    } while (c > 31);
    const d = (n >>> 1) ^ -(n & 1);
    if (axis === 0) { lat += d; axis = 1; }
    else {
      lon += d; axis = 0;
      if (Math.abs(lat) > 85e5 || Math.abs(lon) > 180e5) return null;
      out.push([lat / 1e5, lon / 1e5]);
    }
  }
  return axis === 0 ? out : null;
}

const decoded = new WeakMap(); // line -> { path, net }
export function geometry(line) {
  let g = decoded.get(line);
  if (!g) {
    g = { path: line.path ? decode(line.path) : null, net: (line.net || []).map(decode).filter((p) => p && p.length > 1) };
    decoded.set(line, g);
  }
  return g;
}

/** [shortest, longest] minutes between trips of a line run by frequency, or null. */
const everyOf = (v) => (Array.isArray(v) && v.length === 2 && int(v[0], 1, 1440) !== null && int(v[1], v[0], 1440) !== null ? [v[0], v[1]] : null);

/** A clean copy, or null when there is none. strict: damaged data is an error. */
export function validateLine(raw, { strict = false } = {}) {
  const fail = () => (strict ? bad('Its transit line is damaged.') : null);
  if (raw === undefined || raw === null) return null;
  if (!isObject(raw) || !Array.isArray(raw.stops) || raw.stops.length < 2 || raw.stops.length > MAX_STOPS) return fail();
  const stops = [];
  for (const s of raw.stops) {
    if (!Array.isArray(s) || typeof s[0] !== 'string' || !(Math.abs(s[1]) <= 85) || !(Math.abs(s[2]) <= 180)) return fail();
    stops.push([tidy(s[0], 60), s[1], s[2], tidy(s[3], 12)]);
  }
  const from = int(raw.from, 0, stops.length - 1), to = int(raw.to, 0, stops.length - 1);
  if (from === null || to === null || from >= to) return fail();
  let path = null, at = null;
  if (raw.path !== null && raw.path !== undefined) {
    if (typeof raw.path !== 'string' || raw.path.length > MAX_PATH) return fail();
    const points = decode(raw.path);
    if (!points || points.length < 2 || !Array.isArray(raw.at) || raw.at.length !== stops.length
      || !raw.at.every((v, i) => int(v, i ? raw.at[i - 1] : 0, points.length - 1) !== null)) return fail();
    path = raw.path; at = [...raw.at];
  }
  const net = Array.isArray(raw.net) ? raw.net : [];
  if (net.length > MAX_PIECES || !net.every((p) => typeof p === 'string') || net.reduce((n, p) => n + p.length, 0) > MAX_NET) return fail();
  if (typeof raw.name !== 'string' || !raw.name || typeof raw.cityName !== 'string' || !raw.cityName || !Object.hasOwn(MODES, raw.mode) || !isObject(raw.source)) return fail();
  const src = raw.source, days = isObject(raw.days) ? raw.days : {};
  const day = (s) => (/^\d{4}-\d{2}-\d{2}$/.test(s) ? s : '');
  const time = (s) => (/^\d{1,2}:[0-5]\d:[0-5]\d$/.test(s) ? s : '');
  const clean = {
    city: tidy(raw.city, 20), cityName: tidy(raw.cityName, 40), version: tidy(raw.version, 30),
    mode: raw.mode, route: tidy(raw.route, 40), name: tidy(raw.name, 16), long: tidy(raw.long, 100),
    color: /^#[0-9A-F]{6}$/i.test(raw.color) ? raw.color.toUpperCase() : null,
    dir: tidy(raw.dir, 4), variant: tidy(raw.variant, 20), headsign: tidy(raw.headsign, 60),
    stops, path, at, from, to,
    view: Object.hasOwn(VIEWS, raw.view) ? raw.view : 'line',
    art: raw.art === true, names: raw.names !== false,
    date: day(raw.date), dedication: tidy(raw.dedication, DEDICATION_MAX),
    ink: /^#[0-9A-F]{6}$/i.test(raw.ink) ? raw.ink.toUpperCase() : null,
    days: { from: day(days.from), to: day(days.to), n: int(days.n, 0, 2000) ?? 0, dow: /^[01]{7}$/.test(days.dow) ? days.dow : '' },
    trips: int(raw.trips, 0, 1e7) ?? 0, every: everyOf(raw.every), first: time(raw.first), last: time(raw.last), night: int(raw.night, 0, 1e7) ?? 0,
    net: [...net],
    source: {
      operator: tidy(src.operator, 80), short: tidy(src.short, 260), footer: tidy(src.footer, 120), modified: tidy(src.modified, 400), url: link(src.url),
      produced: day(src.produced), retrieved: day(src.retrieved), validFrom: day(src.validFrom), validTo: day(src.validTo),
      credits: (Array.isArray(src.credits) ? src.credits : []).slice(0, 6).filter(isObject).map((c) => ({ text: tidy(c.text, 120), url: link(c.url) })),
      licences: (Array.isArray(src.licences) ? src.licences : []).slice(0, 6).filter(isObject).map((c) => ({ name: tidy(c.name, 80), url: link(c.url), covers: tidy(c.covers, 160) })),
    },
  };
  // a collection poster (P18) also carries its mode's network; a line without one is written as before
  if (raw.series !== undefined && raw.series !== null) {
    const atlas = raw.series === clean.mode && Object.hasOwn(SERIES, raw.series) ? validateAtlas(raw.atlas) : null;
    if (atlas) Object.assign(clean, { series: raw.series, atlas });
    else if (strict) bad('Its collection drawing is damaged.');
  }
  return clean;
}

/* ---------- from the library to a poster ---------- */

/** One variant of a line file as a poster's line. keep: the words and looks of the poster it replaces. */
export function buildLine({ key, city, route, file, variant, from, to, net, keep = null }) {
  const stops = variant.stops.map((id) => file.stops[id]);
  return validateLine({
    city: key, cityName: city.name, version: city.version, mode: route.mode, route: route.id, name: route.short || route.long, long: route.long, color: route.color,
    dir: variant.dir, variant: variant.key, headsign: variant.headsign, stops, path: variant.path, at: variant.at, from, to,
    view: keep?.view ?? 'line', art: keep?.art ?? true, names: keep?.names ?? true, date: keep?.date ?? '', dedication: keep?.dedication ?? '', ink: keep?.ink ?? null,
    days: variant.days, trips: variant.trips, every: variant.every, first: variant.first, last: variant.last, night: variant.night,
    net, source: city.source,
  }, { strict: true });
}

/* ---------- words ---------- */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const dateText = (iso) => (iso ? `${Number(iso.slice(8))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}` : '');
const DOW = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** "Mon–Fri", "Sat, Sun", "daily" from a mask of weekdays, Monday first. */
export function weekdays(mask) {
  if (mask === '1111111') return 'every day';
  const runs = [];
  for (let i = 0; i < 7; i++) {
    if (mask[i] !== '1') continue;
    if (runs.at(-1)?.[1] === i - 1) runs.at(-1)[1] = i;
    else runs.push([i, i]);
  }
  return runs.map(([a, b]) => (a === b ? DOW[a] : b === a + 1 ? `${DOW[a]}, ${DOW[b]}` : `${DOW[a]}–${DOW[b]}`)).join(', ');
}

/** A GTFS time: hours past 24 are the night after the service day. */
export function clockText(t) {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return `${String(h % 24).padStart(2, '0')}:${String(m).padStart(2, '0')}${h >= 24 ? ' (+1 day)' : ''}`;
}

export const frequencyText = ([a, b]) => `every ${a === b ? a : `${a}–${b}`} min`;

export function calendarText(v) {
  if (!v.days?.from) return '';
  const span = v.days.from === v.days.to ? dateText(v.days.from) : `${dateText(v.days.from)} – ${dateText(v.days.to)}`;
  const days = `${v.days.n} ${v.days.n === 1 ? 'day' : 'days'} (${weekdays(v.days.dow)}), ${span}`;
  const from = `Departures from the first stop ${clockText(v.first)} to ${clockText(v.last)}.`;
  // a line run by frequency has no fixed number of trips to count
  if (v.every) return `Runs ${frequencyText(v.every)} on ${days}. ${from}${v.night ? ' Some trips end after midnight.' : ''}`;
  return `${v.trips} ${v.trips === 1 ? 'trip' : 'trips'} on ${days}. ${from}`
    + (v.night ? ` ${v.night} ${v.night === 1 ? 'trip ends' : 'trips end'} after midnight.` : '');
}

/** Stop names along a variant, numbered where the same name comes more than once (loops, both platforms). */
export function stopLabels(stops) {
  const count = new Map();
  for (const s of stops) count.set(s[0], (count.get(s[0]) || 0) + 1);
  return stops.map((s, i) => `${i + 1}. ${s[0]}${count.get(s[0]) > 1 && s[3] ? ` (${s[3]})` : ''}`);
}

/** The variants of a line with words that tell them apart; the most used of each direction first. */
export function variantLabels(variants, stops) {
  const plain = variants.map((v) => `${stops[v.stops[0]][0]} → ${stops[v.stops.at(-1)][0]} · ${v.stops.length} stops`);
  return plain.map((label, i) => {
    const twins = plain.map((_, j) => j).filter((j) => j !== i && plain[j] === label);
    let more = '';
    if (twins.length) {
      const names = (v) => new Set(v.stops.map((id) => stops[id][0]));
      const own = [...names(variants[i])].filter((n) => twins.some((j) => !names(variants[j]).has(n)));
      more = own.length ? ` · via ${own.slice(0, 2).join(', ')}` : ` · option ${twins.filter((j) => j < i).length + 1}`;
    }
    return `${label}${more} · ${variants[i].every ? frequencyText(variants[i].every) : `${variants[i].trips} trips`}`;
  });
}

const networkSheet = (line) => Boolean(line.series) && line.view === 'network'; // a collection's poster of a whole network
export const autoTitle = (line) => (networkSheet(line) ? line.cityName : `${MODES[line.mode]} ${line.name}`).slice(0, 40);
export const autoSubtitle = (line) => {
  if (networkSheet(line)) return `The ${MODES[line.mode].toLowerCase()} network`;
  const [a, b] = [line.from, line.to].map((i) => (line.series ? stationName(line.city, line.stops[i][0]) : line.stops[i][0]));
  const text = a === b ? `A loop from ${a}` : `${a} – ${b}`;
  // two long names are not cut in the middle of one: the poster's head has them in full
  return [...text].length <= 60 ? text : `${line.cityName} · ${line.to - line.from + 1} stops`;
};

/* ---------- geometry of the chosen part ---------- */

/** The points of the line between two stops (their numbers in the variant), in travel order. */
export function between(line, from = line.from, to = line.to) {
  const g = geometry(line);
  if (g.path) return g.path.slice(line.at[from], line.at[to] + 1);
  return line.stops.slice(from, to + 1).map((s) => [s[1], s[2]]);
}

const M = 111195.08;
export const metres = (a, b) => Math.hypot((b[0] - a[0]) * M, (b[1] - a[1]) * M * Math.cos(((a[0] + b[0]) * Math.PI) / 360));
export const lengthOf = (points) => points.reduce((n, p, i) => (i ? n + metres(points[i - 1], p) : 0), 0);

/** The box of some points: { south, west, north, east }. */
export function boundsOf(lists) {
  let south = 90, west = 180, north = -90, east = -180;
  for (const list of lists) {
    for (const [lat, lon] of list) {
      if (lat < south) south = lat; if (lat > north) north = lat;
      if (lon < west) west = lon; if (lon > east) east = lon;
    }
  }
  return { south, west, north, east };
}

/** What the studio needs to know of where the poster is: the centre of the chosen stretch. */
export function lineCentre(line) {
  const b = boundsOf([between(line)]);
  return { lat: (b.south + b.north) / 2, lon: (b.west + b.east) / 2 };
}

export function lineSummary(line) {
  if (networkSheet(line)) return `${SERIES[line.series]}: the ${MODES[line.mode].toLowerCase()} network of ${line.cityName}, ${line.atlas.lines.length} lines and ${line.atlas.stations.length} stations`;
  return (line.series ? `${SERIES[line.series]}. ` : '') + `${MODES[line.mode]} ${line.name}, ${line.cityName}: ${line.stops[line.from][0]} to ${line.stops[line.to][0]}, ${line.to - line.from + 1} stops, ${VIEWS[line.view].toLowerCase()}${line.path ? '' : ', schematic'}`;
}
