// SPDX-License-Identifier: MIT
// P16.1: Railway Poster Studio. A journey by train: its number, operator and date, the stations in order,
// distance, times and the line's heights, under the map that shows the track (state.route).
// Pure module: nothing is invented here. What a file does not say stays empty; a straight line between
// two stations is never presented as the railway.
import { routeLines } from './route.js';
import { profileRuns } from './travel-story.js';
import { layoutPlaceLabels } from './places.js';
import { ART_HEIGHT, ART_TRAINS, ART_VARIANTS, drawTrainArt } from './rail-art.js';
import { HISTORY_ART_IDS, historyTrainArt } from './history-art.js';
import { STOCK_IDS } from './rail-stock.js';

export const SILHOUETTES = { none: 'No train', sleeper: 'Night train', highspeed: 'High-speed train', panoramic: 'Panoramic train' };
export const RAIL_TEXT = { name: 60, number: 24, operator: 48, caption: 90 };
export const MAX_STATIONS = 80;
const MAX_PROFILE = 2400, STATION_NAME = 48;
export const EXAMPLES = { 'santa-claus': 'Santa Claus Express', pendolino: 'Pendolino', glacier: 'Glacier Express' };
/** The historical editions, each researched for one year (rail/history/<id>.json). */
export const EDITIONS = { 'orient-express-1883': 'Orient Express 1883', 'flying-scotsman-1928': 'Flying Scotsman 1928', 'tee-gottardo-1961': 'TEE Gottardo 1961', 'luxtorpeda-1936': 'Luxtorpeda 1936' };
const CLOCKS = { timetable: 'timetable', measured: 'running times' };
const HEIGHTS = { measured: 'measured in the file', estimated: 'estimated from a terrain model' };
const GEOMETRY = ['track', 'none']; // 'none': only stations are known, so no line is drawn
/** What a part of a historical journey's line is, and what the key under the map calls it. */
export const LINE_KINDS = { rail: 'Rail, on today\u2019s track', approx: 'Reconstruction', link: 'Link, course not mapped', ferry: 'Ferry', sea: 'Sea passage, schematic' };
const MAX_PARTS = 40;

export class RailError extends Error { name = 'RailError'; }
const bad = (why) => { throw new RailError(why); };
const tidy = (s, max) => String(s ?? '').replace(/\p{Cc}+/gu, ' ').trim().slice(0, max);
const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const num = (v, lo, hi) => (Number.isFinite(v) && v >= lo && v <= hi ? v : null);
const clock = (s) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(s) ? s : '');
const M = 111195.08;

/* ---------- the data ---------- */

/** A clean copy, or null when there is none. strict: damaged data is an error. */
export function validateRail(raw, { strict = false } = {}) {
  const fail = () => (strict ? bad('Its railway data is damaged.') : null);
  if (raw === undefined || raw === null) return null;
  if (!isObj(raw) || !Array.isArray(raw.stations) || raw.stations.length > MAX_STATIONS) return fail();
  const stations = [];
  for (const s of raw.stations) {
    if (!isObj(s) || num(s.lat, -85.001, 85.001) === null || num(s.lon, -180, 180) === null) return fail();
    const today = tidy(s.today, STATION_NAME), note = tidy(s.note, 60);
    stations.push({ name: tidy(s.name, STATION_NAME), lat: s.lat, lon: s.lon, km: num(s.km, 0, 40000), a: clock(s.a), d: clock(s.d),
      ...(s.pass === true && { pass: true }), ...(s.off === true && { off: true }), ...(today && { today }), ...(note && { note }) });
  }
  // A historical edition: its year and rolling stock, what each part of the line is, and its illustration.
  const extra = {};
  if (raw.history !== undefined && raw.history !== null) {
    const h = raw.history;
    if (!isObj(h) || !Number.isInteger(h.year) || h.year < 1800 || h.year > 2100) return fail();
    extra.history = {
      id: tidy(h.id, 40), year: h.year, rolling: tidy(h.rolling, 120), timing: tidy(h.timing, 120), distance: h.distance === 'published' ? 'published' : 'mapped',
      ...(h.era && { era: tidy(h.era, 20) }),
      ...(h.region && { region: tidy(h.region, 16) }),
      ...(h.verified && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(h.verified) && { verified: h.verified }),
      credit: (Array.isArray(h.credit) ? h.credit : []).slice(0, 3).map((c) => tidy(c, 160)).filter(Boolean),
    };
  }
  if (raw.kinds !== undefined && raw.kinds !== null) {
    if (!Array.isArray(raw.kinds) || raw.kinds.length > MAX_PARTS || !raw.kinds.every((k) => Object.hasOwn(LINE_KINDS, k))) return fail();
    extra.kinds = [...raw.kinds];
  }
  if (raw.spans !== undefined && raw.spans !== null) {
    if (!Array.isArray(raw.spans) || raw.spans.length > MAX_PARTS || !raw.spans.every((s) => Array.isArray(s) && s.length === 3 && num(s[0], 0, 40000) !== null && num(s[1], s[0], 40000) !== null && Object.hasOwn(LINE_KINDS, s[2]))) return fail();
    extra.spans = raw.spans.map((s) => [s[0], s[1], s[2]]);
  }
  // A vehicle of the Railway Art Collection: its own composition, with its figures and sources.
  if (raw.stock !== undefined && raw.stock !== null) {
    const t = raw.stock;
    if (!isObj(t) || !STOCK_IDS.includes(t.id) || !['train', 'series'].includes(t.kind) || raw.art?.train !== t.id
      || !Array.isArray(t.specs) || t.specs.length > 12 || !t.specs.every((s) => Array.isArray(s) && s.length === 2)) return fail();
    extra.stock = {
      id: t.id, kind: t.kind, epoch: tidy(t.epoch, 40), formation: tidy(t.formation, 220), route: tidy(t.route, 220), note: tidy(t.note, 520),
      specs: t.specs.map(([label, value]) => [tidy(label, 28), tidy(value, 48)]),
      credit: (Array.isArray(t.credit) ? t.credit : []).slice(0, 3).map((c) => tidy(c, 150)).filter(Boolean),
    };
  }
  if (raw.art !== undefined && raw.art !== null) {
    if (!isObj(raw.art) || !(ART_TRAINS.includes(raw.art.train) || HISTORY_ART_IDS.includes(raw.art.train) || raw.art.train === extra.stock?.id) || !Object.hasOwn(ART_VARIANTS, raw.art.variant)) return fail();
    extra.art = { train: raw.art.train, variant: raw.art.variant };
  }
  const profile = Array.isArray(raw.profile) && raw.profile.length >= 2 && raw.profile.length <= MAX_PROFILE
    && raw.profile.every((p) => Array.isArray(p) && p.length === 2 && Number.isFinite(p[0]) && num(p[1], -500, 9000) !== null) ? raw.profile.map((p) => [p[0], p[1]]) : null;
  const sources = Array.isArray(raw.sources) ? raw.sources.slice(0, 8).filter(isObj).map((s) => ({
    what: tidy(s.what, 12), name: tidy(s.name, 200), licence: tidy(s.licence, 80), url: /^https:\/\/[^\s"<>()]{4,240}$/.test(s.url) ? s.url : '',
    ...(s.verified && /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s.verified) && { verified: s.verified }),
  })) : [];
  const show = isObj(raw.show) ? raw.show : {};
  return {
    name: tidy(raw.name, RAIL_TEXT.name),
    number: tidy(raw.number, RAIL_TEXT.number),
    operator: tidy(raw.operator, RAIL_TEXT.operator),
    date: /^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(raw.date) ? raw.date : '',
    caption: tidy(raw.caption, RAIL_TEXT.caption),
    silhouette: Object.hasOwn(SILHOUETTES, raw.silhouette) ? raw.silhouette : 'none',
    variant: tidy(raw.variant, 600),
    stations,
    distanceM: num(raw.distanceM, 0, 4e7),
    durationMin: num(raw.durationMin, 1, 60 * 24 * 14),
    clock: Object.hasOwn(CLOCKS, raw.clock) ? raw.clock : null,
    profile,
    profileBreaks: profile && Array.isArray(raw.profileBreaks) ? raw.profileBreaks.filter((i) => Number.isInteger(i) && i > 0 && i < profile.length) : [],
    heights: profile && Object.hasOwn(HEIGHTS, raw.heights) ? raw.heights : null,
    geometry: GEOMETRY.includes(raw.geometry) ? raw.geometry : 'none',
    sources,
    show: { stations: show.stations !== false, times: show.times !== false, profile: show.profile !== false, ...(extra.stock && { map: show.map !== false }) },
    ...extra,
  };
}

/* ---------- geometry ---------- */

const step = (a, b) => Math.hypot((b[0] - a[0]) * M, ((((b[1] - a[1]) % 360) + 540) % 360 - 180) * M * Math.cos(((a[0] + b[0]) * Math.PI) / 360));

export const lengthOf = (lines) => lines.reduce((n, line) => n + line.reduce((m, p, i) => (i ? m + step(line[i - 1], p) : 0), 0), 0);

/** Do these lines follow a track? Lines that hop from station to station do not: their points are
 *  kilometres apart. */
export function isTrack(lines) {
  const hops = lines.flatMap((line) => line.slice(1).map((p, i) => step(line[i], p))).filter((d) => d > 0);
  if (hops.length < 4) return false;
  hops.sort((a, b) => a - b);
  return hops[Math.floor(hops.length / 2)] <= 1000 && hops[Math.floor(hops.length * 0.9)] <= 8000;
}

/** Kilometres along the lines of the spot nearest to each station; null for one more than 1.5 km off.
 *  Separate parts are counted one after another: a gap adds nothing. */
export function placeStations(lines, stations) {
  return stations.map((s) => {
    let best = null, off = 1500, run = 0;
    const kx = M * Math.cos((s.lat * Math.PI) / 180), px = s.lon * kx, py = s.lat * M;
    for (const line of lines) {
      for (let i = 1; i < line.length; i++) {
        const a = line[i - 1], b = line[i], seg = step(a, b);
        const ax = a[1] * kx, ay = a[0] * M, dx = b[1] * kx - ax, dy = b[0] * M - ay, len = dx * dx + dy * dy;
        const t = len ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / len)) : 0;
        const d = Math.hypot(ax + t * dx - px, ay + t * dy - py);
        if (d < off) { off = d; best = run + t * seg; }
        run += seg;
      }
    }
    return { ...s, km: best === null ? null : Math.round(best / 10) / 100 };
  });
}

/** Stations in the order they are passed; those off the line keep their place in the list. */
export function orderStations(stations) {
  return stations.every((s) => s.km !== null) ? [...stations].sort((a, b) => a.km - b.km) : [...stations];
}

/**
 * A journey from a GPX, KML or GeoJSON file as parsed by parseTravelFile: { lines, stats, stops }.
 * Returns { rail, lines }; lines is empty when the file holds no track, only hops between stations.
 */
export function railFromFile(parsed, fileName = '') {
  const track = isTrack(parsed.lines);
  const lines = track ? parsed.lines : [];
  // Stations are the file's points; without them none are made up.
  let stations = (parsed.stops || []).map((s) => ({ name: s.label, lat: s.lat, lon: s.lon, a: '', d: '', km: null }));
  if (track) stations = orderStations(placeStations(lines, stations));
  if (!track && stations.length < 2) stations = parsed.lines.flatMap((l) => [l[0], l.at(-1)]).map(([lat, lon]) => ({ name: '', lat, lon, a: '', d: '', km: null }));
  const s = parsed.stats;
  const profile = track && s.profile?.length >= 2 ? s.profile : null;
  const rail = validateRail({
    name: '', number: '', operator: '', date: '', caption: '', silhouette: 'none',
    stations: stations.slice(0, MAX_STATIONS),
    distanceM: track ? s.distanceM : null,
    durationMin: s.durationS ? Math.round(s.durationS / 60) : null,
    clock: s.durationS ? 'measured' : null,
    profile, profileBreaks: s.profileBreaks, heights: profile ? 'measured' : null,
    geometry: track ? 'track' : 'none',
    sources: [{ what: 'file', name: `Track, times and heights as recorded in the imported file`, licence: '', url: '' }],
  });
  return { rail, lines, fileName };
}

/* ---------- words ---------- */

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
export const dateText = (iso) => (iso ? `${Number(iso.slice(8))} ${MONTHS[Number(iso.slice(5, 7)) - 1]} ${iso.slice(0, 4)}` : '');
export const durationText = (min) => (min ? `${min >= 60 ? `${Math.floor(min / 60)} h ` : ''}${min % 60} min` : '');
export const headText = (r) => [r.number, r.operator, dateText(r.date)].filter(Boolean).join('  ·  ');

const thousands = (n) => String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
const kmOf = (spans, water) => spans.filter(([, , k]) => (k === 'ferry' || k === 'sea') === water).reduce((n, [a, b]) => n + b - a, 0);
/** A historical edition quotes a published distance, or says it measured today's map, and keeps the printed timetable's words. */
function historyStats(rail, timed = true) {
  const h = rail.history, parts = [];
  if (h.distance === 'published' && rail.distanceM) parts.push(`${thousands(Math.round(rail.distanceM / 1000))} km`);
  else if (rail.spans?.length) {
    const land = kmOf(rail.spans, false), water = kmOf(rail.spans, true);
    const hasTrack = rail.kinds?.includes('rail');
    parts.push(`about ${thousands(Math.round(land / 10) * 10)} km${h.verified && !hasTrack ? ', schematic station-to-station links' : ' of line, measured on today\u2019s map'}`);
    if (water) parts.push(`${thousands(Math.round(water / 10) * 10)} km by water`);
  }
  if (timed && h.timing) parts.push(h.timing);
  return parts.join('  \u00b7  ');
}

/** Distance, time and clock times, each only when known, each saying where it is from. */
export function statsText(rail) {
  if (rail.stock) return rail.stock.route;
  if (rail.history) return historyStats(rail);
  const first = rail.stations[0], last = rail.stations.at(-1), parts = [];
  if (rail.distanceM) parts.push(`${(rail.distanceM / 1000).toFixed(rail.distanceM < 100000 ? 1 : 0)} km of track`);
  if (rail.durationMin) parts.push(durationText(rail.durationMin));
  if (rail.clock && first?.d && last?.a) parts.push(`${first.d} – ${last.a}${last.a <= first.d || rail.durationMin > 1440 ? ' next day' : ''}`);
  if (rail.clock && rail.durationMin) parts.push(CLOCKS[rail.clock]);
  return parts.join('  ·  ');
}
export function heightText(rail) {
  if (rail.stock) return rail.stock.formation;
  if (!rail.profile) return '';
  const h = rail.profile.map((p) => p[1]);
  return `Height ${Math.round(Math.min(...h))}–${Math.round(Math.max(...h))} m, ${HEIGHTS[rail.heights] || 'source not stated'}`;
}
/** What must be printed with the poster, beside the map's own credit. */
export const railCredits = (rail) => {
  if (!rail) return [];
  const base = rail.sources.map((s) => [s.name, s.licence, s.verified && `verified ${s.verified}`].filter(Boolean).join(', '));
  if (rail.history?.verified) {
    return [`${rail.name} (${rail.history.year})`, ...rail.history.credit, ...base];
  }
  return base;
};

/* ---------- the card under the map ---------- */

// Heights of the card's rows, in the page unit, before any fitting. A historical edition sets larger small print.
const ROW = { pad: 1.6, head: 5, line: 10.5, stats: 3.4, timing: 3, profile: 10, caption: 3.6, source: 1.7, key: 3, rolling: 2.8, credit: 2.1 };
const shown = (rail) => rail.stations.filter((s) => !s.off);
const artOn = (rail) => Boolean(rail.art && rail.art.variant !== 'none');
/** The lines of small print at the foot of the card. */
const credits = (rail) => (rail.history?.credit.length ? rail.history.credit : railCredits(rail));
const rows = (rail) => [
  ['head', headText(rail) || rail.silhouette !== 'none'],
  ['art', artOn(rail)],
  ['line', rail.show.stations && shown(rail).length > 1 && shown(rail).some((s) => s.name)], // a diagram of unnamed points says nothing
  ['stats', rail.history ? historyStats(rail, false) : statsText(rail)],
  ['timing', rail.history?.timing],
  ['key', rail.kinds?.some((k) => k !== 'rail')],
  ['rolling', rail.history?.rolling],
  ['profile', rail.show.profile && rail.profile],
  ['caption', rail.caption],
  ...credits(rail).map((_, i) => [`source${i}`, true]),
].filter(([, on]) => on).map(([name]) => name);
const heightOf = (name, rail) => (name === 'art' ? ART_HEIGHT[rail.art.variant] + 1 : name === 'key' ? Math.ceil(new Set(rail.kinds).size / 2) * ROW.key
  : ROW[name] ?? (rail.history ? ROW.credit : ROW.source));

/** The card's height and how much its rows are squeezed to leave the map its room. */
export function railCard(rail, u, mapH, width = Infinity, beside = false) {
  const names = rows(rail);
  if (!names.length) return null;
  const natural = (names.reduce((n, name) => n + heightOf(name, rail), 0) + 2 * ROW.pad) * u;
  // Under the map the card takes under half the window; beside it, it may grow to fill its column. Its rows
  // are laid out for about 56 units of width.
  // An illustrated card may take a little more, so that its small print stays readable.
  const k = beside ? Math.min(1.35, (mapH * 0.94) / natural, width / (56 * u)) : Math.min(1, (mapH * (artOn(rail) ? 0.56 : 0.46)) / natural, width / (64 * u));
  return { h: natural * k, k, rows: names };
}

/** Lettering no wider than max. align: 0 from x, 0.5 centred, 1 ending at x. Returns its width. */
export function write(pen, helpers, text, x, y, size, color, align = 0, max = Infinity) {
  if (!text) return 0;
  const set = helpers.setLine(helpers.face, helpers.plain ? helpers.plain(text) : text, 0.02); // letters the typeface lacks lose their accent
  const s = Math.min(size, set.width ? max / set.width : size), f = s / set.upm;
  for (const [dx, path] of set.run) helpers.glyph(pen, path, x - set.width * s * align + dx * f, y, f);
  if (set.run.length) pen.fill(color);
  return set.width * s;
}
const rect = (pen, x, y, w, h) => { pen.M(x, y); pen.L(x + w, y); pen.L(x + w, y + h); pen.L(x, y + h); pen.Z(); };
export function disc(pen, x, y, r) {
  const n = 12, R = r / Math.cos(Math.PI / n);
  pen.M(x + r, y);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / n, b = ((i + 1) * 2 * Math.PI) / n;
    pen.Q(x + R * Math.cos(a), y + R * Math.sin(a), x + r * Math.cos(b), y + r * Math.sin(b));
  }
  pen.Z();
}

/* Original train silhouettes, drawn for this studio, in a box 100 wide and 16 high, facing right. */
function silhouette(pen, kind, x, y, w, color, paper) {
  const s = w / 100;
  const shape = (points) => { points.forEach(([px, py], i) => (i ? pen.L(x + px * s, y + py * s) : pen.M(x + px * s, y + py * s))); pen.Z(); };
  const box = (px, py, pw, ph) => shape([[px, py], [px + pw, py], [px + pw, py + ph], [px, py + ph]]);
  const wheels = (xs) => { for (const px of xs) disc(pen, x + px * s, y + 14.4 * s, 1.35 * s); };
  if (kind === 'sleeper') { // two double-deck cars behind an electric locomotive
    for (const at of [0, 33]) box(at, 2, 31.5, 11);
    shape([[66, 13], [66, 3.5], [92, 3.5], [97, 7], [99, 13]]);
    shape([[74, 3.5], [78, 0.4], [82, 3.5], [81, 3.5], [78, 1.4], [75, 3.5]]); // pantograph
    wheels([4, 8, 23, 27, 37, 41, 56, 60, 70, 74, 90, 94]);
    pen.fill(color);
    for (const at of [0, 33]) for (let i = 0; i < 9; i++) { box(at + 2 + i * 3.2, 4, 2, 2.6); box(at + 2 + i * 3.2, 8.4, 2, 2.6); }
    shape([[89, 5], [92, 5], [95.5, 7.6], [89, 7.6]]);
    pen.fill(paper);
  } else if (kind === 'highspeed') {
    box(0, 5, 30, 8); box(31, 5, 30, 8);
    shape([[62, 13], [62, 5], [76, 5], [88, 7.2], [96, 10], [100, 12.4], [98, 13]]);
    shape([[10, 5], [14, 2.6], [18, 5], [17, 5], [14, 3.4], [11, 5]]);
    wheels([5, 9, 22, 26, 36, 40, 53, 57, 67, 71, 86, 90]);
    pen.fill(color);
    for (const at of [2, 33]) box(at, 7, 26.5, 2.2);
    box(64, 7, 11, 2.2); shape([[78, 6.2], [84, 7.4], [87, 8.8], [78, 8.8]]);
    pen.fill(paper);
  } else if (kind === 'panoramic') { // tall curved windows behind a narrow-gauge locomotive
    for (const at of [0, 27, 54]) shape([[at, 13], [at, 4], [at + 2.5, 2], [at + 23.5, 2], [at + 26, 4], [at + 26, 13]]);
    shape([[82, 13], [82, 4], [95, 4], [99, 8], [99, 13]]);
    shape([[86, 4], [89.5, 1], [93, 4], [92, 4], [89.5, 2], [87, 4]]);
    wheels([4, 8, 18, 22, 31, 35, 45, 49, 58, 62, 72, 76, 85, 89, 95]);
    pen.fill(color);
    for (const at of [0, 27, 54]) for (let i = 0; i < 5; i++) shape([[at + 2 + i * 4.6, 9], [at + 2 + i * 4.6, 4.6], [at + 3 + i * 4.6, 3.4], [at + 5.6 + i * 4.6, 3.4], [at + 5.6 + i * 4.6, 9]]);
    box(90, 5.5, 4.5, 3.2);
    pen.fill(paper);
  }
}

/** The stations on a straight diagram, spaced as along the track when their places are known. */
function stationLine(pen, rail, x, y, w, u, T, helpers) {
  const list = shown(rail), placed = list.every((s) => s.km !== null) && list.at(-1).km > list[0].km;
  const at = list.map((s, i) => x + w * (placed ? (s.km - list[0].km) / (list.at(-1).km - list[0].km) : i / (list.length - 1)));
  const big = rail.history ? 1.18 : 1, mid = y + 5 * u, size = 1.35 * big * u, small = 1.05 * big * u, ends = [0, list.length - 1];
  if (placed && rail.spans?.length) {
    // Each part of the line in its own manner, clipped to the stations that are shown.
    const span = list.at(-1).km - list[0].km, px = (km) => x + w * Math.max(0, Math.min(1, (km - list[0].km) / span));
    for (const [from, to, kind] of rail.spans) if (px(to) > px(from)) strokeKind(pen, [[px(from), mid], [px(to), mid]], kind, T, u * 0.8);
  } else { pen.M(x, mid); pen.L(x + w, mid); pen.stroke(T.accent, 0.5 * u); }
  const when = (s, i) => (rail.show.times && rail.clock ? (i === 0 ? s.d : i === list.length - 1 ? s.a : s.d || s.a) : '');
  // Names go alternately above and below; the two ends first, then whoever still has room.
  const taken = [[], []];
  const order = [...ends, ...list.map((_, i) => i).slice(1, -1).sort((a, b) => Number(Boolean(list[a].pass)) - Number(Boolean(list[b].pass)) || Number(Boolean(list[b].a || list[b].d)) - Number(Boolean(list[a].a || list[a].d)) || dwell(list[b]) - dwell(list[a]) || a - b)];
  for (const i of order) {
    const s = list[i];
    if (!s.name) continue;
    const wide = Math.max(helpers.setLine(helpers.face, s.name, 0.02).width * size, helpers.setLine(helpers.face, when(s, i), 0.02).width * small);
    const align = i === 0 ? 0 : i === list.length - 1 ? 1 : 0.5;
    const left = Math.max(x, Math.min(x + w - wide, at[i] - wide * align)), right = left + wide;
    for (const side of i === 0 || i === list.length - 1 ? [0] : [1, 0]) {
      if (taken[side].some(([a, b]) => left < b + 1.2 * u && right > a - 1.2 * u)) continue;
      taken[side].push([left, right]);
      const top = side === 0;
      write(pen, helpers, s.name, left, mid + (top ? -2.2 : 2.9) * u, size, T.text);
      write(pen, helpers, when(s, i), left, mid + (top ? -3.9 : 4.6) * u, small, T.text);
      pen.M(at[i], mid + (top ? -0.7 : 0.7) * u); pen.L(at[i], mid + (top ? -1.5 : 1.5) * u);
      pen.stroke(T.text, 0.12 * u);
      break;
    }
  }
  list.forEach((s, i) => {
    const r = (ends.includes(i) ? 0.95 : s.pass ? 0.4 : 0.55) * u;
    disc(pen, at[i], mid, r); pen.fill(T.bg);
    disc(pen, at[i], mid, r); pen.stroke(T.text, 0.2 * u);
  });
}
/** Minutes a train waits at a station: the longer the stop, the more the name matters. */
function dwell(s) {
  if (!s.a || !s.d) return 0;
  const m = (t) => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  return (m(s.d) - m(s.a) + 1440) % 1440;
}

export function drawRailCard(pen, rail, L, T, helpers) {
  const card = L.card?.rail ? L.card : null;
  if (!card) return;
  const { x, w } = card, u = L.u * card.k, left = x + 1.5 * L.u, inner = w - 3 * L.u;
  let y = card.y + ROW.pad * u;
  rect(pen, x, card.y, w, 0.16 * L.u); pen.fill(T.text);
  for (const row of card.rows) {
    if (row === 'art') {
      drawTrainArt(pen, rail.art, { x: left, y: y + 0.3 * u, w: inner, h: ART_HEIGHT[rail.art.variant] * u }, T, u, helpers, rail.history?.year || rail.date.slice(0, 4), historyTrainArt(rail.art.train));
    } else if (row === 'key') drawKey(pen, rail, left, y, inner, u, T, helpers);
    else if (row === 'rolling') write(pen, helpers, rail.history.rolling, left, y + 2 * u, 1.45 * u, T.text, 0, inner);
    else if (row === 'head') {
      const art = rail.silhouette === 'none' ? 0 : Math.min(30 * u, inner * 0.34);
      write(pen, helpers, headText(rail), left, y + 3.4 * u, 2.2 * u, T.text, 0, inner - art - 2 * u);
      if (art) silhouette(pen, rail.silhouette, left + inner - art, y + 4.2 * u - 0.16 * art, art, T.text, T.bg);
    } else if (row === 'line') stationLine(pen, rail, left, y, inner, u, T, helpers);
    else if (row === 'stats') write(pen, helpers, rail.history ? historyStats(rail, false) : statsText(rail), left, y + 2.5 * u, 1.75 * u, T.text, 0, inner);
    else if (row === 'timing') write(pen, helpers, rail.history.timing, left, y + 2 * u, 1.55 * u, T.text, 0, inner);
    else if (row === 'profile') {
      const total = rail.profile.at(-1)[0] || 1;
      const hs = rail.profile.map((p) => p[1]), lo = Math.min(...hs), span = Math.max(50, Math.max(...hs) - lo);
      const base = y + 9.4 * u, high = 6.6 * u;
      const at = ([d, h]) => [left + (d / total) * inner, base - 0.3 * u - ((h - lo) / span) * high];
      write(pen, helpers, heightText(rail), left, y + 1.7 * u, 1.2 * u, T.text, 0, inner);
      const runs = profileRuns(rail.profile, rail.profileBreaks);
      for (const run of runs) {
        pen.M(at(run[0])[0], base);
        for (const p of run) pen.L(...at(p));
        pen.L(at(run.at(-1))[0], base); pen.Z();
      }
      pen.fill(T.water);
      for (const run of runs) run.forEach((p, i) => (i ? pen.L(...at(p)) : pen.M(...at(p))));
      pen.stroke(T.accent, 0.28 * u);
      pen.M(left, base); pen.L(left + inner, base); pen.stroke(T.text, 0.1 * u);
      for (const s of rail.stations) {
        if (s.km === null || s.km * 1000 > total * 1.001) continue;
        const px = left + Math.min(1, (s.km * 1000) / total) * inner;
        pen.M(px, base); pen.L(px, base + 0.7 * u); pen.stroke(T.text, 0.14 * u);
      }
    } else if (row === 'caption') write(pen, helpers, rail.caption, x + w / 2, y + 2.7 * u, 1.9 * u, T.text, 0.5, inner);
    else write(pen, helpers, credits(rail)[Number(row.slice(6))], left, y + (rail.history ? 1.6 : 1.3) * u, (rail.history ? 1.35 : 1.05) * u, T.text, 0, inner);
    y += heightOf(row, rail) * u;
  }
}

/* ---------- the parts of a historical line ---------- */

/** Dashes of [on, off] along a polyline of page points; the pattern runs on round the corners. */
export function dashes(points, on, off) {
  const out = [];
  let phase = 0, piece = null;
  for (let i = 1; i < points.length; i++) {
    const [ax, ay] = points[i - 1], [bx, by] = points[i], len = Math.hypot(bx - ax, by - ay);
    const at = (d) => [ax + ((bx - ax) * d) / len, ay + ((by - ay) * d) / len];
    for (let d = 0; d < len;) {
      const inked = phase < on, take = Math.min((inked ? on : on + off) - phase, len - d);
      if (inked) {
        if (!piece) out.push(piece = [at(d)]);
        piece.push(at(d + take));
      }
      d += take; phase += take;
      if (phase >= on - 1e-9) piece = null;
      if (phase >= on + off - 1e-9) phase = 0;
    }
  }
  return out;
}

/** One part of the line: solid for track, dashed for what is reconstructed, dotted over water. */
function strokeKind(pen, points, kind, T, u) {
  const run = (lines) => { for (const l of lines) l.forEach(([x, y], i) => (i ? pen.L(x, y) : pen.M(x, y))); };
  if (kind === 'rail') { run([points]); pen.stroke(T.accent, 0.72 * u); } else if (kind === 'approx') { run(dashes(points, 1.8 * u, 0.9 * u)); pen.stroke(T.accent, 0.72 * u); }
  else if (kind === 'link') { run(dashes(points, 0.7 * u, 0.9 * u)); pen.stroke(T.accent, 0.5 * u); }
  else if (kind === 'sea') { run(dashes(points, 2.6 * u, 1.2 * u)); pen.stroke(T.text, 0.34 * u); } else {
    for (const l of dashes(points, 0.01 * u, 1.1 * u)) disc(pen, l[0][0], l[0][1], 0.34 * u);
    pen.fill(T.text);
  }
}

/** The line of a historical journey, part by part, in place of the plain route. parts: arrays of [lat, lon]. */
export function drawRailParts(pen, rail, parts, u, T, project) {
  const eps = Math.max(pen.eps || 0, 0.02 * u);
  const paths = parts.map((line) => {
    const out = [];
    line.forEach(([lat, lon], i) => {
      const p = project(lat, lon), last = out.at(-1);
      if (!last || i === line.length - 1 || Math.abs(p.x - last[0]) + Math.abs(p.y - last[1]) >= eps) out.push([p.x, p.y]);
    });
    return out;
  });
  for (const path of paths) { path.forEach(([x, y], i) => (i ? pen.L(x, y) : pen.M(x, y))); }
  pen.stroke(T.bg, 1.35 * u);
  paths.forEach((path, i) => strokeKind(pen, path, rail.kinds[i] || 'link', T, u));
}

/** The key: only the manners of line this journey has. */
function drawKey(pen, rail, x, y, w, u, T, helpers) {
  const kinds = Object.keys(LINE_KINDS).filter((k) => rail.kinds.includes(k));
  const size = 1.35 * u, sample = 4.5 * u;
  kinds.forEach((k, i) => { // two columns, so that the card knows its height before any lettering is measured
    const at = x + (i % 2) * (w / 2), mid = y + 1.5 * u + Math.floor(i / 2) * ROW.key * u;
    strokeKind(pen, [[at, mid], [at + sample, mid]], k, T, u);
    write(pen, helpers, LINE_KINDS[k], at + sample + 0.8 * u, mid + 0.5 * u, size, T.text, 0, w / 2 - sample - 2 * u);
  });
}

/** The stations on the map: a ring on every one, names for the two ends and whatever else fits. */
export function drawRailStations(pen, rail, map, u, T, project, helpers) {
  if (!rail?.stations.length || !rail.show.stations) return;
  const list = shown(rail);
  const inside = (p) => p.x > map.x && p.x < map.x + map.w && p.y > map.y && p.y < map.y + map.h;
  const points = list.map((s, i) => ({ s, i, ...project(s.lat, s.lon), end: i === 0 || i === list.length - 1 })).filter(inside);
  const items = [], sets = new Map();
  for (const p of [...points].sort((a, b) => Number(b.end) - Number(a.end) || Number(Boolean(a.s.pass)) - Number(Boolean(b.s.pass)) || dwell(b.s) - dwell(a.s) || a.i - b.i)) {
    if (!p.s.name || (!p.end && items.length >= 12)) continue;
    const size = (p.end ? 2 : 1.45) * u, set = helpers.setLine(helpers.face, p.s.name, 0.02);
    items.push({ id: String(p.i), mx: p.x, my: p.y, r: 1.2 * u, w: set.width * size + 1.8 * u, h: size * 1.6 });
    sets.set(String(p.i), { set, size });
  }
  const drawn = [];
  for (const box of layoutPlaceLabels(items, map, 1.2 * u)) {
    if (rail.history?.verified && drawn.some((d) => box.x < d.x + d.w + 0.5 * u && box.x + box.w + 0.5 * u > d.x && box.y < d.y + d.h + 0.4 * u && box.y + box.h + 0.4 * u > d.y)) continue;
    drawn.push(box);
    const { set, size } = sets.get(box.id), f = size / set.upm;
    rect(pen, box.x, box.y, box.w, box.h); pen.fill(T.bg);
    rect(pen, box.x, box.y, box.w, box.h); pen.stroke(T.text, 0.1 * u);
    for (const [dx, path] of set.run) helpers.glyph(pen, path, box.x + 0.9 * u + dx * f, box.y + size * 1.15, f);
    pen.fill(T.text);
  }
  for (const p of points) {
    const r = (p.end ? 1.1 : p.s.pass ? 0.45 : 0.6) * u;
    disc(pen, p.x, p.y, r); pen.fill(T.bg);
    disc(pen, p.x, p.y, r); pen.stroke(T.accent, (p.end ? 0.42 : 0.3) * u);
  }
}

/** Where a rail journey lies: its track, or without one its stations. */
export function railBox(rail, route) {
  const points = route ? routeLines(route).flat() : [];
  for (const s of rail.stations) points.push([s.lat, s.lon]);
  if (!points.length) return null;
  let south = 90, north = -90, west = 180, east = -180;
  for (const [lat, lon] of points) { south = Math.min(south, lat); north = Math.max(north, lat); west = Math.min(west, lon); east = Math.max(east, lon); }
  const lat = (south + north) / 2;
  return { lat, lon: (west + east) / 2, w: Math.max(1000, (east - west) * M * Math.cos((lat * Math.PI) / 180)), h: Math.max(1000, (north - south) * M) };
}
