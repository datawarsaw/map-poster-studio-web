// SPDX-License-Identifier: MIT
// Everything that decides what a poster looks like. Units are millimetres on paper.
// The same draw() feeds the screen, the PNG, the PDF and the print sheet through a "pen".
import { drawStory, storyPlaqueBox } from './story.js';
import { terrainPoints, drawCallouts, footprint } from './callouts.js';
import { drawPlaces } from './places.js';
import { drawTravelOverlay, drawTravelStrip, travelStripHeight } from './travel-story.js';
import { drawTypographyOverlay, getCustomFontFace, makeCustomFaceAdapter, getTitleOffset } from './typography.js';
import { drawTopoSurface, drawTopoContours, drawTopo3D, view3D, terrainView, planView, ridgeView, drawRouteOnTerrain, drawRouteMarkers, drawLayeredPaper, drawRidgeline, drawPeakLabels, DEM_ATTRIBUTION } from './topo.js';
import { computeOutdoorMetrics, outdoorCard, drawOutdoorProfile, drawOutdoorSeriesBadge, seriesBadgeBox, ACTIVITY_TYPES } from './outdoor.js';
import { drawRoute, routeLines } from './route.js';
import { drawTransit } from './transit.js';
import { recolour, GROUPS } from './style.js';
import { railCard, drawRailCard, drawRailStations, drawRailParts, railCredits } from './rail.js';
import { drawBasemap, BASEMAP_CREDIT } from './rail-base.js';
import { drawStockCard } from './rail-poster.js';
import { drawLineCard } from './line-poster.js';
import { drawSeriesCard } from './line-series.js';
import { drawHistNetCard } from './history-network.js';
import { drawSchematicUS, SCHEMATIC_US_CREDIT } from './history-maps.js';
import { drawCity, cityData, CITY_STYLES, HIGHLIGHTS } from './city-scene.js';
import { journeyCard, drawJourneyCard, journeyBox } from './journey.js';
import { drawVintageScene, drawVintageCard, VINTAGE_PALETTES } from './vintage.js';
import { drawCoachAtlasCard, coachAtlasBounds } from './coach-atlas.js';

// w × h in portrait; the Landscape box turns the sheet. The panoramas are meant to lie, and choosing one ticks it.
export const SIZES = {
  a5: { label: 'A5 · 148 × 210 mm', w: 148, h: 210 },
  a4: { label: 'A4 · 210 × 297 mm', w: 210, h: 297 },
  a3: { label: 'A3 · 297 × 420 mm', w: 297, h: 420 },
  a2: { label: 'A2 · 420 × 594 mm', w: 420, h: 594 },
  a1: { label: 'A1 · 594 × 841 mm', w: 594, h: 841 },
  '50x70': { label: '50 × 70 cm', w: 500, h: 700 },
  '2x3': { label: '2:3 · 40 × 60 cm (3:2 when landscape)', w: 400, h: 600 },
  square: { label: 'Square · 300 × 300 mm', w: 300, h: 300 },
  '21x9': { label: 'Panorama 21:9 · 700 × 300 mm', w: 300, h: 700, lies: true },
  '3x1': { label: 'Panorama 3:1 · 900 × 300 mm', w: 300, h: 900, lies: true },
  custom: { label: 'Custom size…', w: 300, h: 400 },
};

export const CUSTOM_MM = { min: 100, max: 1500, ratio: 4 };
/** A custom sheet as whole millimetres within what the studio can set and print, or null. */
export function validCustom(c) {
  if (!c || ![c.w, c.h].every((v) => Number.isInteger(v) && v >= CUSTOM_MM.min && v <= CUSTOM_MM.max)) return null;
  return Math.max(c.w, c.h) <= CUSTOM_MM.ratio * Math.min(c.w, c.h) ? { w: c.w, h: c.h } : null;
}

/** The sheet's width and height in mm, as it is turned. */
export function paperSize(state) {
  if (state.size === 'custom') {
    const { w, h } = validCustom(state.custom) || SIZES.custom;
    return state.landscape ? [Math.max(w, h), Math.min(w, h)] : [Math.min(w, h), Math.max(w, h)];
  }
  const { w, h } = SIZES[state.size];
  return state.landscape ? [h, w] : [w, h];
}

// roads: motorway, trunk + primary, secondary, tertiary, local
// Optional: land: the ground under the map, where it is not the paper; casing: an outline around every street;
// weight: how much wider than usual the streets are
export const THEMES = {
  ivory: { name: 'Ivory', bg: '#F5EFE0', text: '#1B1A17', water: '#CFCBBB', park: '#E7E1CD', accent: '#D93A1E', roads: ['#1B1A17', '#1B1A17', '#2E2C27', '#4B4840', '#7B766A'] },
  ink: { name: 'Ink', bg: '#17181B', text: '#F3ECDC', water: '#2B2E34', park: '#1F2124', accent: '#E8472A', roads: ['#F3ECDC', '#F3ECDC', '#D6CFBF', '#A8A296', '#6D6A64'] },
  vermillion: { name: 'Vermillion', bg: '#C9321A', text: '#FFF6E6', water: '#A62510', park: '#BE2D16', accent: '#17181B', roads: ['#FFF6E6', '#FFF6E6', '#FBDCC8', '#F2B9A0', '#E38E74'] },
  arteries: { name: 'Arteries', bg: '#F5EFE0', text: '#1B1A17', water: '#D9D5C6', park: '#EBE6D5', accent: '#1B1A17', roads: ['#D93A1E', '#D93A1E', '#DD5B40', '#8F897B', '#B3AD9E'] },
  vistula: { name: 'Vistula', bg: '#EEF0EA', text: '#17344A', water: '#2C5F80', park: '#DCE3D3', accent: '#D93A1E', roads: ['#17344A', '#17344A', '#2F4A5D', '#587080', '#8B9CA6'] },
  blueprint: { name: 'Blueprint', bg: '#1C3F75', text: '#F2F5FA', water: '#163360', park: '#22487F', accent: '#FF7A5C', roads: ['#F2F5FA', '#F2F5FA', '#CBD8EA', '#9DB4D3', '#6C8ABA'] },
  atlas: { name: 'Atlas', bg: '#FBF7EC', land: '#F0E4CB', text: '#2B2A33', water: '#9CC3CF', park: '#C3D2A4', accent: '#8E1F3A', casing: '#75644F', weight: 1.35, roads: ['#EFA046', '#EFA046', '#FBE7A6', '#FFFDF5', '#FFFDF5'] },
  linocut: { name: 'Linocut', bg: '#F4EFE4', land: '#20352F', text: '#20352F', water: '#8FB0A6', park: '#3A5C50', accent: '#E4572E', weight: 1.3, roads: ['#F4EFE4', '#F4EFE4', '#F4EFE4', '#F4EFE4', '#F4EFE4'] },
};

export const LETTERING = {
  didone: { name: 'Didone', caps: false, track: -0.012 },
  grotesk: { name: 'Grotesk', caps: true, track: 0.05 },
  condensed: { name: 'Condensed', caps: true, track: 0.012 },
};

/** How the sheet is composed. Classic is the original poster and must never change; a state without a layout is Classic. */
export const LAYOUTS = {
  classic: { name: 'Classic', about: 'Title at the lower left, map above.' },
  gallery: { name: 'Gallery', about: 'Centred, spaced capitals below the map, with wide margins.' },
  editorial: { name: 'Editorial', about: 'Large title and a fine rule above the map.' },
};

/** The colours and manner a poster is drawn in: its theme, with its own colours if it has any. */
export const themeOf = (state) => {
  const T = recolour(THEMES[state.theme], state.palette);
  if (!state.city) return T;
  const s = CITY_STYLES[state.city.style]; // City art brings the colours of its style
  return { ...T, bg: s.bg, text: s.text, credit: s.text, accent: HIGHLIGHTS[state.city.highlight], land: null, casing: null };
};

/** Printed on every poster and written into every file. Live maps bring their own in meta.credit. */
export const HOME_CREDIT = { text: 'Map data © OpenStreetMap contributors, ODbL', url: 'www.openstreetmap.org/copyright', links: [] };
export const creditOf = (data) => data.meta.credit || HOME_CREDIT;
/** A railway across a region has no streets under it: what is owed then is for its coasts and borders. */
export const owedFor = (data, state) => (state?.rail?.history?.region === 'us' ? { text: SCHEMATIC_US_CREDIT, url: '', links: [] } : state?.rail && data.meta.regional ? { text: BASEMAP_CREDIT, url: '', links: [] } : creditOf(data));
/** City art draws OpenStreetMap buildings, whatever map is loaded behind it. */
export const CITY_CREDIT = { text: 'Buildings and streets © OpenStreetMap contributors, ODbL', url: 'www.openstreetmap.org/copyright', links: [] };
export const MIN_HALF = 600;
export const LIVE_MAX_HALF = 19500; // widest live map: 39 km across (matches maps/maps.js MAX_RADIUS = 20 km)
export const REGIONAL_MAX_HALF = 2000000; // neutral vector canvas (no street tiles): transit across a region, long railways
export const WIDEST_BOX = (2 * LIVE_MAX_HALF) / 1.03; // what fits in it without touching the edge
const ROAD_MM = [2.05, 1.6, 1.15, 0.78, 0.46]; // at A3 width, 6 km across

/* ---------- data ---------- */

export const LAYERS = ['water', 'parks', 'road0', 'road1', 'road2', 'road3', 'road4'];

export async function loadData(base) {
  const get = async (path) => {
    const r = await fetch(new URL(path, base));
    if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
    return r;
  };
  const [meta, bin, type] = await Promise.all([
    get('data/warsaw.json').then((r) => r.json()),
    get('data/warsaw.bin').then((r) => r.arrayBuffer()),
    get('data/type.json').then((r) => r.json()),
  ]);
  const bytes = new Uint8Array(bin);
  let at = 0;
  const layers = {};
  for (const { name, count, bytes: size } of meta.layers) {
    layers[name] = decode(bytes, at, count, meta.step);
    at += size;
  }
  if (at !== bytes.length) throw new Error('warsaw.bin does not match warsaw.json');
  return { meta, layers, type };
}

function decode(b, at, count, step) {
  const varint = () => {
    let n = 0, shift = 0, c;
    do { c = b[at++]; n |= (c & 127) << shift; shift += 7; } while (c > 127);
    return n;
  };
  const delta = () => { const n = varint(); return (n >>> 1) ^ -(n & 1); };
  let x = 0, y = 0;
  const shapes = new Array(count);
  for (let i = 0; i < count; i++) {
    const rings = new Array(varint());
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (let r = 0; r < rings.length; r++) {
      const n = varint(), pts = new Float32Array(n * 2);
      for (let p = 0; p < n; p++) {
        x += delta(); y += delta();
        const X = pts[p * 2] = x * step, Y = pts[p * 2 + 1] = y * step;
        if (X < box[0]) box[0] = X; if (Y < box[1]) box[1] = Y;
        if (X > box[2]) box[2] = X; if (Y > box[3]) box[3] = Y;
      }
      rings[r] = pts;
    }
    shapes[i] = { rings, box };
  }
  return shapes;
}

/* ---------- layout ---------- */

export function layout(state) {
  const [w, h] = paperSize(state);
  const u = Math.min(w, h) / 100, tall = h > 1.2 * w; // square and landscape sheets have less height to share
  // m: side margin, head: from the top edge to the map, block: from the map to the bottom edge
  let m = 6 * u, head = 0, block = 28 * u;
  if (state.layout === 'gallery') { m = (tall ? 10 : 8) * u; block = (tall ? 37 : 30) * u; }
  if (state.layout === 'editorial') { m = (tall ? 7 : 6) * u; head = (tall ? 40 : 31) * u; block = (tall ? 11 : 9) * u; }
  const map = state.border
    ? { x: m, y: head || m, w: w - 2 * m, h: h - (head || m) - block }
    : { x: 0, y: head, w, h: h - head - block };
  return { w, h, u, m, tall, head, ...roomForCard(state, map, u) };
}

/** A profile card gets its own room at the foot of the map window, so it can never hide the track. The
 *  window gets shorter and shows the same height of ground at a smaller scale (zoom ≥ 1 on state.half),
 *  so a frame saved before loses nothing, and switching the card off restores it exactly. */
function roomForCard(state, full, u) {
  const foot = full.y + full.h;
  if (state.city) return { map: full, card: null, zoom: 1, foot };
  if (state.histNet) { // P19 Historical Networks draw their own schematic poster in the window
    const edge = state.border ? 0 : 3 * u;
    return { map: full, card: { histNet: true, own: true, x: full.x + edge, y: full.y + edge, w: full.w - 2 * edge, h: full.h - edge }, zoom: 1, foot };
  }
  if (state.line) { // My Line draws its own map in the window: no street tiles under it
    const edge = state.border ? 0 : 3 * u;
    return { map: full, card: { line: true, own: true, x: full.x + edge, y: full.y + edge, w: full.w - 2 * edge, h: full.h - edge }, zoom: 1, foot };
  }
  if (state.rail?.stock) { // the collection's composition fills the window; its small map is its own
    const edge = state.border ? 0 : 3 * u;
    return { map: full, card: { rail: true, stock: true, own: true, x: full.x + edge, y: full.y + edge, w: full.w - 2 * edge, h: full.h - edge }, zoom: 1, foot };
  }
  if (state.rail) { // the journey's card, sized so that the map keeps the larger part
    // On a lying sheet the card stands beside the map, under an upright one.
    const beside = full.w > 1.6 * full.h, width = beside ? Math.min(full.w * 0.4, Math.max(full.w * 0.3, 70 * u)) : full.w;
    const rail = railCard(state.rail, u, full.h, width, beside);
    if (rail && beside) {
      const gap = 2.4 * u, edge = state.border ? 0 : 3 * u;
      const map = { ...full, w: full.w - width - gap - edge };
      const card = { ...rail, rail: true, x: map.x + map.w + gap, y: full.y + (full.h - rail.h) / 2, w: width };
      return { map, card, zoom: 1, foot };
    }
    if (rail) {
      const gap = 1.6 * u, edge = state.border ? 0 : 3 * u, under = state.border ? 0 : gap;
      const map = { ...full, h: full.h - rail.h - gap - under };
      const card = { ...rail, rail: true, x: full.x + edge, y: map.y + map.h + gap, w: full.w - 2 * edge };
      return { map, card, zoom: full.h / map.h, foot };
    }
  }
  if (state.journey) { // P20-B: intercity coach journey, same card pattern as rail
    const beside = full.w > 1.6 * full.h, width = beside ? Math.min(full.w * 0.4, Math.max(full.w * 0.3, 70 * u)) : full.w;
    const jcard = journeyCard(state.journey, u, full.h, width, beside);
    if (jcard && beside) {
      const gap = 2.4 * u, edge = state.border ? 0 : 3 * u;
      const map = { ...full, w: full.w - width - gap - edge };
      const card = { ...jcard, journey: true, x: map.x + map.w + gap, y: full.y + (full.h - jcard.h) / 2, w: width };
      return { map, card, zoom: 1, foot };
    }
    if (jcard) {
      const gap = 1.6 * u, edge = state.border ? 0 : 3 * u, under = state.border ? 0 : gap;
      const map = { ...full, h: full.h - jcard.h - gap - under };
      const card = { ...jcard, journey: true, x: full.x + edge, y: map.y + map.h + gap, w: full.w - 2 * edge };
      return { map, card, zoom: full.h / map.h, foot };
    }
  }
  if (state.vintage) { // P20-A: vintage destination poster fills the window
    const edge = state.border ? 0 : 3 * u;
    return { map: full, card: { vintage: true, own: true, x: full.x + edge, y: full.y + edge, w: full.w - 2 * edge, h: full.h - edge }, zoom: 1, foot };
  }
  if (state.coachAtlas) { // P20-C: coach atlas fills the window like histNet/vintage
    const edge = state.border ? 0 : 3 * u;
    return { map: full, card: { coachAtlas: true, own: true, x: full.x + edge, y: full.y + edge, w: full.w - 2 * edge, h: full.h - edge }, zoom: 1, foot };
  }
  const outdoor = outdoorCard(state.outdoor, state.travel, state.route, u, full.h);
  const height = outdoor?.h ?? travelStripHeight(state.travel, u);
  if (!height) return { map: full, card: null, zoom: 1, foot };
  const gap = 1.6 * u, edge = state.border ? 0 : 3 * u, under = state.border ? 0 : gap;
  const map = { ...full, h: full.h - height - gap - under };
  const card = { ...outdoor, outdoor: Boolean(outdoor), x: full.x + edge, y: map.y + map.h + gap, w: full.w - 2 * edge, h: height };
  return { map, card, zoom: full.h / map.h, foot };
}

/** Keep the map window inside the packaged data. Live maps load more instead, so only size and latitude are limited. */
export function clampView(state, { live, regional, half, origin }) {
  const { map } = layout(state), ratio = map.h / map.w;
  if (live || regional) {
    const limit = regional ? REGIONAL_MAX_HALF : LIVE_MAX_HALF;
    const lat = Math.max(-85, Math.min(85, toLatLon(origin, 0, state.cy)[0]));
    return {
      half: Math.min(limit, Math.max(MIN_HALF, state.half)), max: limit,
      cx: state.cx, cy: (lat - origin.lat) * origin.mPerLat,
    };
  }
  const max = Math.min(half, half / ratio);
  const hw = Math.min(max, Math.max(MIN_HALF, state.half));
  const lim = (v, r) => Math.max(-half + r, Math.min(half - r, v));
  return { half: hw, max, cx: lim(state.cx, hw), cy: lim(state.cy, hw * ratio) };
}

/** The frame that shows a whole box ({ lat, lon, w, h }, in metres) with some room around it,
 *  or null where even the widest map is too small. */
export function frameFor(state, { lat, lon, w, h }, maxHalf = LIVE_MAX_HALF) {
  const { map, zoom } = layout(state);
  // state.half is measured on the window without a card, and there the box must still fit once it is off.
  const bare = Math.max(w, (h * map.w) / (map.h * zoom)), widest = (2 * maxHalf) / 1.03;
  const half = Math.max((Math.max(w, (h * map.w) / map.h) / zoom / 2) * 1.15, (bare / 2) * 1.03);
  return bare > widest ? null : { lat, lon, half: Math.min(maxHalf, Math.max(MIN_HALF, half)) };
}

/** Half side of the square a view needs, in metres from its own centre. */
export function reach(state) {
  const { map, zoom } = layout(state);
  return state.half * zoom * Math.max(1, map.h / map.w);
}

const wrap = (lon) => (lon >= -180 && lon < 180 ? lon : ((((lon + 180) % 360) + 360) % 360) - 180);
export const toLatLon = (o, x, y) => [o.lat + y / o.mPerLat, wrap(o.lon + x / o.mPerLon)];
export const fromLatLon = (o, lat, lon) => [wrap(lon - o.lon) * o.mPerLon, (lat - o.lat) * o.mPerLat];

/** 33.9249° S   18.4241° E */
export function coordinates(lat, lon, gap = '   ', digits = 4) {
  return `${Math.abs(lat).toFixed(digits)}° ${lat < 0 ? 'S' : 'N'}${gap}${Math.abs(lon).toFixed(digits)}° ${lon < 0 ? 'W' : 'E'}`;
}

export function missingGlyphs(type, text) {
  return [...new Set([...text.normalize('NFC')].filter((c) => !type.text.g[c] || !type.didone.g[c]))];
}

/** Swap accented letters the typefaces lack for their plain form (Hà Nội becomes Hà Noi). */
export function simplify(type, text) {
  return [...text.normalize('NFC')].map((c) => {
    if (type.text.g[c] && type.didone.g[c]) return c;
    const plain = c.normalize('NFD').replace(/\p{M}/gu, '');
    return type.text.g[plain] && type.didone.g[plain] ? plain : c;
  }).join('');
}

export function setLine(face, str, track) {
  const run = [];
  let x = 0, prev = '';
  for (const c of str.normalize('NFC')) {
    const g = face.g[c];
    if (!g) continue;
    x += face.k[prev + c] || 0;
    run.push([x, g[1]]);
    x += g[0] + track * face.upm;
    prev = c;
  }
  return { run, width: run.length ? (x - track * face.upm) / face.upm : 0, upm: face.upm };
}

/** How far a line of lettering reaches below its baseline, in font units. */
function depth(run) {
  let low = 0;
  for (const [, t] of run) {
    for (let i = 0; i < t.length;) {
      if (t[i] === 3) { i++; continue; }
      const end = i + (t[i] === 2 ? 5 : 3);
      low = Math.min(low, t[end - 1]);
      i = end;
    }
  }
  return -low;
}

/** The same above the baseline. Accents on capitals count. */
const rise = (run) => depth(run.map(([x, t]) => [x, flip(t)]));
const flips = new WeakMap();
function flip(t) {
  let out = flips.get(t);
  if (!out) {
    out = t.slice();
    for (let i = 0; i < t.length;) {
      if (t[i] === 3) { i++; continue; }
      const end = i + (t[i] === 2 ? 5 : 3);
      for (let y = i + 2; y < end; y += 2) out[y] = -t[y];
      i = end;
    }
    flips.set(t, out);
  }
  return out;
}

/** Capitals, except where the typeface has none for a letter. */
const capitals = (face, str) => [...str.normalize('NFC')].map((c) => {
  const C = c.toLocaleUpperCase('pl');
  return [...C].every((g) => face.g[g]) ? C : c;
}).join('');

/** Set a title as large as cap height, width and height allow. A long one breaks into two lines
 *  where that makes it clearly larger. hang: how far tails may reach below the baseline before the
 *  title has to move up. Returns lines with their distance above the last baseline. */
function setTitle(F, str, track, cap, width, height, hang) {
  const compose = (parts) => {
    const lines = parts.map((s) => setLine(F, s, track)).filter((t) => t.run.length);
    if (!lines.length) return { lines, size: 0, lift: 0 };
    const last = lines.at(-1), lead = lines.length < 2 ? 0 : Math.max(1.42 * F.cap, depth(lines[0].run) + rise(last.run) + 0.16 * F.cap);
    lines[0].up = lead; last.up = 0;
    const wide = Math.max(...lines.map((t) => t.width));
    const size = Math.min((cap * F.upm) / F.cap, width / wide, (height * F.upm) / (lead + rise(lines[0].run)),
      ((height + hang) * F.upm) / (lead + rise(lines[0].run) + depth(last.run)));
    return { lines, size, wide, lift: Math.max(0, (depth(last.run) * size) / F.upm - hang) };
  };
  const text = str.trim();
  let best = compose([text]);
  const one = best.size;
  for (const { index, 0: gap } of text.matchAll(/\s+|(?<=\S)[-–](?=\S)/g)) {
    const two = compose([text.slice(0, index + (gap.trim() ? 1 : 0)), text.slice(index + gap.length)]);
    if (two.size < one * 1.2) continue;
    // Of breaks that come out about the same size, take the more even one.
    if (best.lines.length < 2 || two.size > best.size * 1.04 || (two.size > best.size * 0.96 && two.wide < best.wide)) best = two;
  }
  return best;
}

/* ---------- drawing ---------- */

/** pen: M L Q Z, fill(color, evenodd), stroke(color, mm), clip(rect), unclip(), link(rect, url)
 *  pen.px (optional, PNG and miniatures): mm per pixel. A sheet is rarely a whole number of pixels, so the paper's edge
 *  can cut through the last row and column. Those are painted whole, or old canvas would show through.
 *  view (optional): only this part of the page is needed; used for PNG strips. */
export function draw(pen, state, data, view, { skipMap = false, draft = false } = {}) {
  const L = layout(state), T = themeOf(state), { map, u } = L;
  if (draft) pen = { ...pen, draft: true };
  const storyHelpers = { fromLatLon, setLine, glyph };
  const terrain = terrainScene(state, data, L);
  const overlays = () => {
    if (!terrain.project && !state.city) {
      if (state.story) drawStory(pen, state, data, L, T, storyHelpers);
      if (state.places?.length) drawPlaces(pen, state, data, L, T, storyHelpers);
      if (state.travel) drawTravelOverlay(pen, state, data, L, T, storyHelpers);
    }
    if (state.typography) drawTypographyOverlay(pen, state, data, L, T, storyHelpers);
  };
  view ||= { x: 0, y: 0, w: L.w, h: L.h };
  if (!skipMap) {
    const px = pen.px || 0;
    rect(pen, 0, 0, L.w + px, L.h + px); pen.fill(T.bg);
  }
  if (!skipMap && !L.card?.own) {
    const px = pen.px || 0;
    pen.clip(map);
    if (T.land) { rect(pen, map.x - 1, map.y - 1, map.w + 2, map.h + 2); pen.fill(T.land); } // the clip gives it its edge
    drawMap(pen, state, data, map, view, T, L.w);
    overlays();
    pen.unclip();
    // A map that runs off the right edge fills the cut column too. (None runs off the bottom.)
    const cut = px && Math.floor(L.w / px + 1e-6) * px;
    if (cut && cut < L.w - 1e-6 * px && map.x + map.w >= L.w && view.x + view.w > cut + px / 2) {
      const w = 2 * px; // past the canvas, so that no edge is smoothed inside the column
      rect(pen, cut, 0, w, L.h + px); pen.fill(T.bg);
      pen.clip({ x: cut, y: map.y, w, h: map.h });
      if (T.land) { rect(pen, cut, map.y - 1, w, map.h + 2); pen.fill(T.land); }
      drawMap(pen, state, data, map, { ...view, x: cut, w }, T, L.w, cut + w);
      overlays();
      pen.unclip();
    }
  } else if (skipMap && (state.story || state.places?.length || state.travel || state.typography)) {
    pen.clip(map);
    overlays();
    pen.unclip();
  }
  // Under the map, outside its clip: the figures and the profile.
  const metrics = L.card?.outdoor ? computeOutdoorMetrics(state.travel, state.route, state.outdoor.activity) : null;
  const railHelpers = { setLine, glyph, face: data.type.text, plain: (s) => simplify(data.type, s) };
  if (L.card?.histNet) drawHistNetCard(pen, state.histNet, L, T, railHelpers);
  else if (L.card?.coachAtlas) drawCoachAtlasCard(pen, state.coachAtlas, L, T, railHelpers);
  else if (L.card?.line && state.line.series) drawSeriesCard(pen, state.line, L, T, { ...railHelpers, faces: data.type, audit: pen.audit });
  else if (L.card?.line) drawLineCard(pen, state.line, L, T, { ...railHelpers, audit: pen.audit });
  else if (L.card?.stock) drawStockCard(pen, state.rail, state.route, L, T, railHelpers);
  else if (L.card?.rail) drawRailCard(pen, state.rail, L, T, railHelpers);
  else if (L.card?.journey) drawJourneyCard(pen, state.journey, L, T, railHelpers);
  else if (L.card?.vintage) drawVintageCard(pen, state.vintage, L, T, railHelpers);
  else if (metrics) drawOutdoorProfile(pen, state.outdoor, metrics, L, T, { setLine, glyph, face: data.type.text });
  else if (state.travel && !state.city) drawTravelStrip(pen, state, data, L, T, storyHelpers);
  if (L.card?.own && state.typography) drawTypographyOverlay(pen, state, data, L, T, storyHelpers);
  if (state.marker && !terrain.project && !state.city && !L.card?.own) {
    const x = map.x + map.w / 2, y = map.y + map.h / 2;
    disc(pen, x, y, 1.9 * u); pen.fill(T.bg);
    disc(pen, x, y, 1.3 * u); pen.fill(T.accent);
  }
  // P20-A/P20-C: vintage and coach atlas cards are complete compositions with their own title block
  if (!L.card?.vintage && !L.card?.coachAtlas) (TEXT[state.layout] || classicText)(pen, state, data, L, T);
}

/** Where a point of the ground stands in a terrain drawing (3D, paper, ridgeline); project is null on a
 *  flat map, or while the elevations are still on their way. */
export function terrainScene(state, data, L) {
  const mode = !state.city && state.topo?.enabled && data.dem ? state.topo.mode : '2d';
  const { map, u } = L;
  if (mode === '3d-relief') return { mode, project: terrainView(state.topo, data.dem, map, view3D(state.topo, data.dem, map, u)) };
  if (mode === 'layered-paper') return { mode, project: planView(data.dem, map) };
  if (mode === 'ridgeline') return { mode, project: ridgeView(state.topo, data.dem, map, u) };
  return { mode: '2d', project: null };
}

/** Summits, My Places, travel stops, story marker and centre dot on a terrain drawing, with their labels. */
function drawTerrainPoints(pen, state, data, dem, L, T, project, markers, helpers) {
  const { map, u } = L;
  const dark = state.topo.palette === 'ink-mono' && state.topo.mode !== 'layered-paper';
  const bg = dark ? '#14191F' : (T.bg || '#F5EFE0'), ink = dark ? '#F3ECDC' : (T.text || '#1B1A17');
  const [clat, clon] = toLatLon(data.meta.origin, state.cx, state.cy);
  const points = terrainPoints({
    state, project, peaks: state.topo.showPeaks ? state.topo.peaks || [] : [],
    centre: state.marker ? { lat: clat, lon: clon } : null, T, bg, helpers, u, max: map.w * 0.48,
  });
  const marks = [markers?.startPt, markers?.finishPt, markers?.highestPt]
    .map((p) => p && project(p.lat, p.lon)).filter(Boolean);
  const storyHelpers = { fromLatLon, setLine, glyph };
  const under = [...points.map(footprint), ...marks.map((m) => ({ x: m.x, y: m.y, r: 1.75 * u }))];
  const reserved = [storyPlaqueBox(state, data, L, storyHelpers, under), seriesBadgeBox(state.outdoor, L, helpers)].filter(Boolean);
  const soft = routeLines(state.route).flatMap((line) => line.map((p) => project(...p)).filter((q) => q?.visible).map((q) => [q.x, q.y]));
  drawCallouts(pen, points, map, {
    markers: marks, drawMarkers: () => drawRouteMarkers(pen, markers, project, T.bg, u), reserved, soft, T, bg, ink, u,
  });
  if (state.story) drawStory(pen, state, data, L, T, storyHelpers, { plaqueOnly: true, avoid: under });
}

function drawMap(pen, state, data, map, view, T, pageW, right = map.x + map.w) {
  const Lnow = layout(state), half = state.half * Lnow.zoom; // the ground half-width the window shows
  const k = map.w / 2 / half; // mm per metre
  const X = map.x + map.w / 2 - state.cx * k, Y = map.y + map.h / 2 + state.cy * k;
  const v = {
    x0: Math.max(view.x, map.x), y0: Math.max(view.y, map.y),
    x1: Math.min(view.x + view.w, right), y1: Math.min(view.y + view.h, map.y + map.h),
  };
  if (v.x0 >= v.x1 || v.y0 >= v.y1) return;
  if (state.city) {
    if (pen.cityLayer) return pen.cityLayer(); // the screen keeps the model while only words change
    return drawCity(pen, state.city, cityData(state.city), layout(state), { setLine, glyph, face: data.type.text }, { draft: pen.draft });
  }
  const eps = pen.eps || 0, off = new Set((state.hidden || []).flatMap((name) => GROUPS[name].layers));
  const visible = (s, pad) => s.box[2] * k + X >= v.x0 - pad && s.box[0] * k + X <= v.x1 + pad
    && Y - s.box[1] * k >= v.y0 - pad && Y - s.box[3] * k <= v.y1 + pad;

  const dem = state.topo?.enabled && data.dem ? {
    ...data.dem,
    toPoster: (lat, lon) => {
      const [wx, wy] = fromLatLon(data.meta.origin, lat, lon);
      return [wx * k + X, Y - wy * k];
    },
  } : null;
  const labelHelpers = { setLine, glyph, face: data.type.text };
  const terrain = terrainScene(state, { dem }, Lnow);
  const markers = state.outdoor?.enabled && state.outdoor.showMarkers !== false
    ? computeOutdoorMetrics(state.travel, state.route, state.outdoor.activity) : null;
  const trackColor = (ACTIVITY_TYPES[state.outdoor?.activity] || ACTIVITY_TYPES.hiking).color;
  // Where labels should not go: heavily the markers, lightly the track.
  const busy = (project) => [
    ...routeLines(state.route).flatMap((line) => line.map((p) => project(...p)).filter(Boolean).map((q) => [q.x, q.y, 1])),
    ...[markers?.startPt, markers?.finishPt, markers?.highestPt].filter(Boolean)
      .map((p) => project(p.lat, p.lon)).filter(Boolean).map((q) => [q.x, q.y, 1000]),
  ];

  if (terrain.project) {
    const { project, mode } = terrain;
    if (mode === '3d-relief') drawTopo3D(pen, state.topo, dem, Lnow, T);
    else if (mode === 'layered-paper') drawLayeredPaper(pen, state.topo, dem, Lnow, T);
    else drawRidgeline(pen, state.topo, dem, Lnow, T);
    if (state.route) drawRouteOnTerrain(pen, state.route, project, dem, { color: trackColor, halo: T.bg, u: Lnow.u });
    const travel = state.travel?.showStops && state.travel.stops?.length;
    if (mode !== '3d-relief' && !state.story && !state.places?.length && !travel && !state.marker) {
      drawPeakLabels(pen, state.topo, dem, Lnow, T, labelHelpers, { project, avoid: busy(project) });
      drawRouteMarkers(pen, markers, project, T.bg, Lnow.u);
    } else drawTerrainPoints(pen, state, data, dem, Lnow, T, project, markers, labelHelpers);
    if (state.outdoor?.seriesId) drawOutdoorSeriesBadge(pen, state.outdoor, Lnow, T, labelHelpers);
    return;
  }

  if (dem) drawTopoSurface(pen, state.topo, dem, data, Lnow, T, v);

  for (const [name, color] of [['parks', T.park], ['water', T.water]]) {
    if (off.has(name)) continue;
    let n = 0;
    for (const s of data.layers[name]) {
      if (!visible(s, 0)) continue;
      if (Math.max(s.box[2] - s.box[0], s.box[3] - s.box[1]) * k < eps) continue;
      for (const p of s.rings) {
        let px = p[0] * k + X, py = Y - p[1] * k;
        pen.M(px, py);
        for (let i = 2; i < p.length; i += 2) {
          const x = p[i] * k + X, y = Y - p[i + 1] * k;
          if (Math.abs(x - px) + Math.abs(y - py) < eps) continue;
          pen.L(px = x, py = y);
        }
        pen.Z();
      }
      if (++n % 200 === 0) pen.fill(color, true);
    }
    pen.fill(color, true);
  }

  if (dem) drawTopoContours(pen, state.topo, dem, layout(state), T);

  if (state.rail && data.meta.regional) {
    const [north, west] = toLatLon(data.meta.origin, (map.x - X) / k, (Y - map.y) / k);
    const [south, east] = toLatLon(data.meta.origin, (map.x + map.w - X) / k, (Y - map.y - map.h) / k);
    const proj = (lat, lon) => {
      const [wx, wy] = fromLatLon(data.meta.origin, lat, lon);
      return [wx * k + X, Y - wy * k];
    };
    if (state.rail.history?.region === 'us') drawSchematicUS(pen, map, { west, south, east, north }, proj, T, Lnow.u);
    else drawBasemap(pen, map, { west, south, east, north }, proj, T, Lnow.u);
  }

  const zoom = (pageW / 297) * (3000 / half) ** 0.72;
  const streets = (c, color, width) => {
    if (off.has(`road${c}`)) return;
    const pad = width;
    let n = 0;
    for (const s of data.layers[`road${c}`]) {
      if (!visible(s, pad)) continue;
      const p = s.rings[0], last = p.length - 2;
      let px = p[0] * k + X, py = Y - p[1] * k, down = false;
      for (let i = 2; i <= last; i += 2) {
        const x = p[i] * k + X, y = Y - p[i + 1] * k;
        if (i < last && Math.abs(x - px) + Math.abs(y - py) < eps) continue;
        // skip segments wholly off one side of the visible area
        if ((x < v.x0 - pad && px < v.x0 - pad) || (x > v.x1 + pad && px > v.x1 + pad)
          || (y < v.y0 - pad && py < v.y0 - pad) || (y > v.y1 + pad && py > v.y1 + pad)) down = false;
        else {
          if (!down) pen.M(px, py);
          pen.L(x, y); down = true;
        }
        px = x; py = y;
      }
      if (++n % 200 === 0) pen.stroke(color, width);
    }
    pen.stroke(color, width);
  };
  const wide = zoom * (T.weight || 1);
  // All outlines go first, so that streets run into each other where they meet.
  if (T.casing) for (let c = 4; c >= 0; c--) streets(c, T.casing, ROAD_MM[c] * wide + 0.3 * zoom);
  for (let c = 4; c >= 0; c--) streets(c, T.roads[c], ROAD_MM[c] * wide);
  // Regional mode: clean neutral cartographic grid (zero street tiles fetched)
  if (data.meta.regional && !state.rail) {
    const rawStep = (half * 2) / 6;
    const step = [5000, 10000, 20000, 50000, 100000].find((s) => s >= rawStep) || 100000;
    const xMin = Math.floor((v.x0 - X) / k / step) * step;
    const xMax = Math.ceil((v.x1 - X) / k / step) * step;
    const yMin = Math.floor((Y - v.y1) / k / step) * step;
    const yMax = Math.ceil((Y - v.y0) / k / step) * step;
    for (let gx = xMin; gx <= xMax; gx += step) {
      const px = gx * k + X;
      pen.M(px, v.y0); pen.L(px, v.y1);
    }
    for (let gy = yMin; gy <= yMax; gy += step) {
      const py = Y - gy * k;
      pen.M(v.x0, py); pen.L(v.x1, py);
    }
    pen.stroke(T.water, 0.22 * layout(state).u);
  }
  if (state.transit) drawTransit(pen, state.transit, { origin: data.meta.origin, X, Y, k, v, u: layout(state).u, T });
  // A historical edition draws its line part by part: track, reconstruction, ferry and sea differ.
  const parts = state.route && state.rail?.kinds ? routeLines(state.route) : null;
  if (parts && parts.length === state.rail.kinds.length) {
    drawRailParts(pen, state.rail, parts, Lnow.u, T, (lat, lon) => {
      const [wx, wy] = fromLatLon(data.meta.origin, lat, lon);
      return { x: wx * k + X, y: Y - wy * k };
    });
  } else if (state.route) drawRoute(pen, state.route, { origin: data.meta.origin, X, Y, k, v, u: layout(state).u, T });
  if (state.rail) {
    drawRailStations(pen, state.rail, map, Lnow.u, T, (lat, lon) => {
      const [wx, wy] = fromLatLon(data.meta.origin, lat, lon);
      return { x: wx * k + X, y: Y - wy * k };
    }, labelHelpers);
  }
  const flat = (lat, lon) => {
    const [wx, wy] = fromLatLon(data.meta.origin, lat, lon);
    return { x: wx * k + X, y: Y - wy * k };
  };
  if (dem) drawPeakLabels(pen, state.topo, dem, Lnow, T, labelHelpers, { avoid: state.route ? busy(flat) : [] });
  drawRouteMarkers(pen, markers, flat, T.bg, Lnow.u);
  if (state.outdoor?.seriesId) drawOutdoorSeriesBadge(pen, state.outdoor, Lnow, T, labelHelpers);
}

const titleFaceOf = (state, data) => {
  const base = data.type[state.lettering];
  const customName = state?.typography?.customFontName;
  const custom = customName ? getCustomFontFace(customName) : null;
  return custom ? makeCustomFaceAdapter(custom, base) : base;
};

/** One line of lettering, no wider than max. align: 0 starts at x, 0.5 is centred on it, 1 ends there. */
const liner = (pen, data, T) => (font, str, track, size, max, x, y, align = 0) => {
  const face = typeof font === 'string' ? data.type[font] : font;
  const t = setLine(face, str, track);
  const s = Math.min(size, t.width ? max / t.width : size), f = s / t.upm;
  const x0 = x - t.width * s * align;
  for (const [dx, path] of t.run) glyph(pen, path, x0 + dx * f, y, f);
  if (t.run.length) pen.fill(T.text);
  return { x: x0, y: y - s, w: t.width * s, h: s * 1.3 };
};

/** A composition with its own map: no coordinates and no scale under it. */
const ownSheet = (state) => Boolean(state.line || state.rail?.stock);
const scaleText = (state) => (ownSheet(state) ? '' : state.city ? 'Axonometric' : `1:${scaleOf(state).toLocaleString('en-GB').replaceAll(',', ' ')}`);

/** In the lettering's colour, unless that would be hard to read on the paper. */
function creditLineText(data, state) {
  if (state?.city) {
    const data = cityData(state.city), owed = CITY_CREDIT;
    return { owed, printed: [owed.text, owed.url, ...(data?.asOf ? [`data of ${data.asOf}`] : []), ...(data?.credits || [])].join(' · ') };
  }
  if (state?.line) return { owed: { text: state.line.source.footer, url: '', links: [] }, printed: state.line.source.footer };
  const owed = owedFor(data, state);
  const transit = state?.transit?.attribution ? ` · Transit: ${state.transit.attribution}` : '';
  const topo = state?.topo?.enabled ? ` · ${DEM_ATTRIBUTION}` : '';
  const url = owed.url ? ` · ${owed.url}` : '';
  return { owed, printed: `${owed.text}${url}${transit}${topo}` }; // a railway's own sources are on its card
}

function drawCredit(pen, data, T, size, max, x, y, state) {
  const line = liner(pen, data, T.credit ? { ...T, text: T.credit } : T);
  const { owed, printed } = creditLineText(data, state);
  const credit = line('text', printed, 0.01, size, max, x, y);
  if (owed.url) pen.link?.(credit, `https://${owed.url}`);
  for (const [words, url] of pen.link ? owed.links : []) { // later links lie on top
    const at = printed.indexOf(words), widthOf = (s) => (setLine(data.type.text, s, 0.01).width * credit.w) / setLine(data.type.text, printed, 0.01).width;
    if (at >= 0) pen.link({ ...credit, x: credit.x + widthOf(printed.slice(0, at)), w: widthOf(words) }, url);
  }
}

function drawTitle(pen, set, F, T, x, y, align) {
  const f = set.size / F.upm;
  for (const t of set.lines) for (const [dx, path] of t.run) glyph(pen, path, x - t.width * set.size * align + dx * f, y - t.up * f, f);
  if (set.lines.length) pen.fill(T.text);
}

/** Everything on one axis: spaced capitals, the line beneath, coordinates, and the small print at the foot. */
function galleryText(pen, state, data, L, T) {
  const { u, m, w, h, map, tall } = L, line = liner(pen, data, T), mid = w / 2, inner = w - 2 * m;
  const [tox, toy] = getTitleOffset(state);
  const F = titleFaceOf(state, data), track = { didone: 0.13, grotesk: 0.17, condensed: 0.2 }[state.lettering];
  const foot = L.foot, at = (portrait, other) => foot + (tall ? portrait : other) * u;
  const set = setTitle(F, capitals(F, state.title), track, (tall ? 6.4 : 5.4) * u, inner, (tall ? 9.8 : 8) * u, 1.4 * u);
  drawTitle(pen, set, F, T, mid + tox, at(15.6, 12.4) - set.lift + toy, 0.5);

  const sub = capitals(data.type.text, state.subtitle.trim()), [lat, lon] = toLatLon(data.meta.origin, state.cx, state.cy);
  if (sub) line('text', sub, 0.2, 2.2 * u, inner * 0.9, mid, at(20.8, 17), 0.5);
  if (!ownSheet(state)) line('text', coordinates(lat, lon), 0.1, 1.75 * u, inner, mid, sub ? at(24.6, 20.4) : at(20.6, 16.8), 0.5);

  // Credit and scale share one centred line.
  const { printed } = creditLineText(data, state), scale = scaleText(state), size = 1.25 * u, gap = 2.4 * u, y = h - (tall ? 5.6 : 4.2) * u;
  const wide = (s, t) => setLine(data.type.text, s, t).width * size;
  const a = wide(printed, 0.01), b = wide(scale, 0.03), k = Math.min(1, inner / (a + gap + b));
  const x = mid - ((a + gap + b) * k) / 2;
  drawCredit(pen, data, T, size * k, a * k, x, y, state);
  line('text', scale, 0.03, size * k, b * k, x + (a + gap) * k, y);
}

/** A masthead: fine rule, small facts on an uneven two-column grid, white space, then the title at full size. */
function editorialText(pen, state, data, L, T) {
  const { u, m, w, h, map, tall, head } = L, line = liner(pen, data, T), inner = w - 2 * m;
  const [tox, toy] = getTitleOffset(state);
  const F = titleFaceOf(state, data), { caps } = LETTERING[state.lettering];
  const track = { didone: -0.015, grotesk: 0, condensed: 0.005 }[state.lettering];
  rect(pen, m, m, inner, 0.14 * u); pen.fill(T.text);

  const sub = state.subtitle.trim(), first = m + 3.9 * u, col = w > 1.2 * h ? 0.76 : 0.68;
  line('text', sub, 0.01, 2.5 * u, inner * (col - 0.06), m, first);
  const [lat, lon] = toLatLon(data.meta.origin, state.cx, state.cy), x = sub ? m + inner * col : m;
  (ownSheet(state) ? '' : coordinates(lat, lon, '|')).split('|').forEach((s, i) => line('text', s, 0.03, 1.9 * u, inner * (1 - col), x, first + i * 2.7 * u));

  const base = head - (tall ? 4.6 : 3.8) * u, room = base - (first + (tall ? 6.4 : 5) * u);
  const set = setTitle(F, caps ? capitals(F, state.title) : state.title, track, (tall ? 11 : 8.4) * u, inner, room, (tall ? 2.4 : 1.8) * u);
  drawTitle(pen, set, F, T, m + tox, base - set.lift + toy, 0); // letters like the y of Kyoto keep clear of the map

  const y = L.foot + (tall ? 4.2 : 3.6) * u;
  drawCredit(pen, data, T, 1.25 * u, inner * 0.8, m, y, state);
  line('text', scaleText(state), 0.03, 1.25 * u, inner * 0.18, w - m, y, 1);
}

const TEXT = { gallery: galleryText, editorial: editorialText };

function classicText(pen, state, data, L, T) {
  const { u, m, w, h } = L, face = LETTERING[state.lettering];
  const [tox, toy] = getTitleOffset(state);
  const top = h - 28 * u, inner = w - 2 * m, line = liner(pen, data, T);
  const title = face.caps ? state.title.toLocaleUpperCase('pl') : state.title;
  const F = titleFaceOf(state, data), full = (9.2 * u * F.upm) / F.cap;
  const set = setLine(F, title, face.track), size = Math.min(full, set.width ? inner / set.width : full);
  // Tails longer than the gap (Kyoto, Nagoya) lift the title off the line beneath.
  const lift = state.subtitle ? Math.min(2.6 * u, Math.max(0, (depth(set.run) * size) / F.upm - 2.2 * u)) : 0;
  line(F, title, face.track, full, inner, m + tox, top + 13.6 * u - lift + toy);

  const [lat, lon] = toLatLon(data.meta.origin, state.cx, state.cy);
  line('text', state.subtitle, 0.01, 3 * u, inner * 0.6, m, top + 18.6 * u);
  if (!ownSheet(state)) line('text', coordinates(lat, lon), 0.03, 2 * u, inner * 0.36, w - m, top + 18.6 * u, 1);

  drawCredit(pen, data, T, 1.3 * u, inner * 0.8, m, top + 23 * u, state);
  line('text', scaleText(state), 0.03, 1.3 * u, inner * 0.18, w - m, top + 23 * u, 1);
}

/** Scale of the printed sheet, rounded to three significant figures. */
export function scaleOf(state) {
  const { map, zoom } = layout(state);
  return Number(((state.half * zoom * 2000) / map.w).toPrecision(3));
}

function rect(pen, x, y, w, h) { pen.M(x, y); pen.L(x + w, y); pen.L(x + w, y + h); pen.L(x, y + h); pen.Z(); }

function disc(pen, x, y, r) {
  const n = 12, R = r / Math.cos(Math.PI / n);
  pen.M(x + r, y);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / n, b = ((i + 1) * 2 * Math.PI) / n;
    pen.Q(x + R * Math.cos(a), y + R * Math.sin(a), x + r * Math.cos(b), y + r * Math.sin(b));
  }
  pen.Z();
}

export function glyph(pen, t, x, y, f) {
  for (let i = 0; i < t.length;) {
    switch (t[i]) {
      case 0: pen.M(x + t[i + 1] * f, y - t[i + 2] * f); i += 3; break;
      case 1: pen.L(x + t[i + 1] * f, y - t[i + 2] * f); i += 3; break;
      case 2: pen.Q(x + t[i + 1] * f, y - t[i + 2] * f, x + t[i + 3] * f, y - t[i + 4] * f); i += 5; break;
      default: pen.Z(); i++;
    }
  }
}

/* ---------- pens ---------- */

/** Canvas 2D. scale = pixels per mm; (left, top) = page offset in whole pixels. */
export function canvasPen(ctx, scale, left = 0, top = 0) {
  ctx.setTransform(scale, 0, 0, scale, -left, -top);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath();
  return {
    eps: 0.35 / scale,
    M: (x, y) => ctx.moveTo(x, y),
    L: (x, y) => ctx.lineTo(x, y),
    Q: (a, b, x, y) => ctx.quadraticCurveTo(a, b, x, y),
    Z: () => ctx.closePath(),
    fill(c, evenodd) { ctx.fillStyle = c; ctx.fill(evenodd ? 'evenodd' : 'nonzero'); ctx.beginPath(); },
    stroke(c, w) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(); ctx.beginPath(); },
    clip(r) { ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip(); ctx.beginPath(); },
    unclip() { ctx.restore(); ctx.beginPath(); },
  };
}
