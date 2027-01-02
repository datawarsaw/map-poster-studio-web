// SPDX-License-Identifier: MIT
import { mountWorkspace } from './workspace.js';
import { local, hasDraft } from './navigation.js';
let workspace;
import { collections } from './collections.js';
import { initSmartUpdates, getTabId, readTabSnapshot, clearTabSnapshot } from './updates.js';
import { mountMyStudio } from './studio-ui.js';
import { TRANSIT_PRESETS } from '../gallery/transit-presets.js';
import { PRESETS } from '../gallery/presets.js';
import {
  SIZES, CUSTOM_MM, validCustom, paperSize, THEMES, LETTERING, LAYOUTS, LAYERS, MIN_HALF, REGIONAL_MAX_HALF, loadData, layout, clampView, draw, canvasPen,
  terrainScene, glyph, toLatLon, fromLatLon, missingGlyphs, scaleOf, coordinates, simplify, frameFor, WIDEST_BOX, themeOf, setLine,
} from './scene.js';
import { makePNG, makePDF, makePrintPDF, makeSVG, makeSVGFile, pixelSize, dpiFor } from './export.js';
import { setupRail } from './rail-ui.js';
import { setupLine, library } from './line-ui.js';
import { setupP19 } from './p19-ui.js';
import { P19_PRESETS } from '../gallery/p19.js';
import { validateHistNet, histNetCentre, histNetSummary } from './history-network.js';
import { study } from './pilot-ui.js';
import { LINE_PRESETS, presetLine } from '../gallery/lines.js';
import { SERIES_PRESETS } from '../gallery/metro-tram.js';
import { validateLine, lineCentre, lineSummary, autoTitle, autoSubtitle as lineSubtitle } from './line.js';
import { validateRail, railBox, RailError } from './rail.js';
import { KINDS } from './rail-poster.js';
import { ART_VARIANTS } from './rail-art.js';
import { loadBasemap, haveBasemap } from './rail-base.js';
import { PRINT_SIZES, ROOMS, FRAMES, DEFAULT_CUSTOM_ZONE, clampCustomZone, checkImageResolution, renderWallMockup, exportMockupPNG } from './mockup.js';
import { projectText, readProject, ProjectError, MAX_BYTES, FORMAT, VERSION } from './project.js';
import { loadWorld, covers, atHome, carry, explain, mountWorldPicker } from './world.js';
import { STORY_SHAPES, STORY_ICON_PATHS, validateStory, serializeStory, parseCoordinate } from './story.js';
import {
  PLACE_ICONS, PLACE_SIZES, PLACE_STYLES, PLACE_SWATCHES, MAX_PLACES, PLACE_LABEL_MAX, PLACE_DATE_MAX,
  validatePlaces, serializePlaces,
} from './places.js';
import { MEMORY_TEMPLATES } from './memory-templates.js';
import { readGPX, makeRoute, validateRoute, routeBox, routeLines, routeLength, RouteError, MAX_GPX_BYTES } from './route.js';
import {
  parseTravelFile, validateTravel, serializeTravel, formatTravelStats, TravelError, MAX_TRAVEL_BYTES,
} from './travel-story.js';
import {
  validateFontBuffer, parseCustomFont, checkFontMissingGlyphs,
  setCustomFontFace, getCustomFontFace, clearCustomFontFace,
  validateTypography, serializeTypography, hitTestTypography, OFFSET_LIMIT,
} from './typography.js';
import {
  TOPO_STYLES, DEFAULT_TOPO, validateTopo, serializeTopo, loadDemForFrame,
} from './topo.js';
import { getMountainPreset, SUMMIT_SERIES } from './mountains.js';
import {
  DEFAULT_OUTDOOR, validateOutdoor, computeOutdoorMetrics, formatOutdoorStatsLine,
} from './outdoor.js';
import { validateCity, cityData, drawCity, hasDetail } from './city-scene.js';
import { CITY_FRAMES, loadPackaged } from './city-data.js';
import { setupCity } from './city-ui.js';
import { validateJourney, journeyBox, JourneyError, loadJourneyIndex, loadJourney, statsText as journeyStatsText, headText as journeyHeadText } from './journey.js';
import { setupJourney } from './journey-ui.js';
import { JOURNEY_PRESETS } from '../gallery/journey.js';
import { validateVintage, VINTAGE_PRESETS } from './vintage.js';
import { setupVintage } from './vintage-ui.js';
import { validateCoachAtlas, coachAtlasBounds, loadCoachAtlasIndex, loadCoachAtlas, COACH_ATLAS_PRESETS, CoachAtlasError } from './coach-atlas.js';
import {
  loadGtfsZip, buildTransit, validateTransit, transitBox, transitSummary,
  ROUTE_TYPES, TRANSIT_STYLES, TransitError, MAX_ZIP_BYTES, MAX_ROUTES,
} from './transit.js';
import { HUES, GROUPS, CREDIT_CONTRAST, contrast, huesOf, parseColour, validateStyle, serializeStyle, styleText } from './style.js';

const $ = (id) => document.getElementById(id);
const BASE = new URL('../', import.meta.url);
const STORE = 'map-poster-studio-world:v1';
const STORE_PRESET = 'map-poster-studio:preset';
const PLACES = [ // name, lat, lon, half width in metres
  ['Śródmieście', 52.2330, 21.0160, 3000], ['Stare Miasto', 52.2497, 21.0125, 1100],
  ['Praga', 52.2535, 21.0400, 1900], ['Saska Kępa', 52.2325, 21.0560, 1500],
  ['Żoliborz', 52.2690, 20.9830, 1700], ['Wola', 52.2370, 20.9650, 2200],
  ['Ochota', 52.2130, 20.9780, 1700], ['Mokotów', 52.1935, 21.0230, 2600],
  ['Ursynów', 52.1490, 21.0400, 2600], ['Wilanów', 52.1650, 21.0880, 2200],
  ['Whole city', 52.2350, 21.0150, 12500, 'Miasto stołeczne'],
];
const DEFAULTS = {
  city: null,
  title: 'Warszawa', subtitle: 'Śródmieście', autoSubtitle: true, layout: 'gallery', lettering: 'didone', theme: 'ivory',
  size: 'a3', custom: { w: 300, h: 400 }, landscape: false, border: true, marker: false, dpi: 300, lat: 52.2330, lon: 21.0160, half: 3000,
  story: null, places: [], travel: null, typography: null, route: null, transit: null, palette: null, hidden: [],
  topo: null, outdoor: null, rail: null, line: null, histNet: null, journey: null, vintage: null, coachAtlas: null,
};
const PLAIN = { city: null, places: [], travel: null, typography: null, route: null, transit: null, palette: null, hidden: [], topo: null, outdoor: null, rail: null, line: null, histNet: null, journey: null, vintage: null, coachAtlas: null }; // what a project without them means
const ROUTE_NAME = 'My route'; // title and place name when a route leads somewhere new

// home: the packaged Warsaw map, always there. data: the map on screen, null while there is none.
// place: the live place being shown or fetched, null for Warsaw. Only one of the two maps is ever drawn.
let home, data = null, place = null, state, picker, exporting = false, myStudio = null, updater = null, placesUi = null, typoUi = null, topoUi = null, outdoorUi = null, cityUi = null, railUi = null, lineUi = null, p19Ui = null, journeyUi = null, vintageUi = null, coachAtlasUi = null;

/* ---------- state ---------- */

function restore() {
  let saved = {};
  // a reloaded tab gets its own poster back, not the one another tab saved last
  try { saved = JSON.parse(sessionStorage.getItem(STORE) || localStorage.getItem(STORE)) || {}; } catch { /* private mode or damaged entry */ }
  const s = { ...DEFAULTS };
  for (const k in s) if (!['story', 'places', 'travel', 'typography', 'route', 'transit', 'palette', 'hidden', 'topo', 'outdoor', 'city', 'rail', 'line', 'histNet', 'journey', 'vintage', 'coachAtlas'].includes(k) && typeof saved[k] === typeof s[k]) s[k] = saved[k];
  s.story = validateStory(saved.story, { strict: false });
  s.places = validatePlaces(saved.places, { strict: false });
  s.travel = validateTravel(saved.travel, { strict: false });
  s.typography = validateTypography(saved.typography, { strict: false });
  s.route = validateRoute(saved.route);
  s.transit = validateTransit(saved.transit);
  s.topo = serializeTopo(saved.topo);
  s.outdoor = validateOutdoor(saved.outdoor);
  s.city = validateCity(saved.city);
  s.rail = validateRail(saved.rail);
  s.line = validateLine(saved.line);
  s.histNet = validateHistNet(saved.histNet);
  s.journey = validateJourney(saved.journey);
  s.vintage = validateVintage(saved.vintage);
  s.coachAtlas = validateCoachAtlas(saved.coachAtlas);
  Object.assign(s, validateStyle(saved.style));
  if (!Object.hasOwn(SIZES, s.size)) s.size = DEFAULTS.size;
  s.custom = validCustom(saved.custom) || { ...DEFAULTS.custom };
  if (!Object.hasOwn(THEMES, s.theme)) s.theme = DEFAULTS.theme;
  if (!Object.hasOwn(LETTERING, s.lettering)) s.lettering = DEFAULTS.lettering;
  // Posters saved before there was a choice were all Classic, and stay so.
  if (!Object.hasOwn(saved, 'layout') && Object.keys(DEFAULTS).some((k) => Object.hasOwn(saved, k))) s.layout = 'classic';
  if (!Object.hasOwn(LAYOUTS, s.layout)) s.layout = DEFAULTS.layout;
  if (![150, 300].includes(s.dpi)) s.dpi = DEFAULTS.dpi;
  const p = saved.place;
  if (p && Number.isFinite(p.lat) && Number.isFinite(p.lon) && Math.abs(p.lat) <= 90 && Math.abs(p.lon) <= 180) {
    place = { lat: p.lat, lon: p.lon, label: String(p.label ?? ''), country: String(p.country ?? ''), ...(p.regional === true && (s.transit || s.city || s.rail || s.line || s.histNet || s.journey || s.vintage || s.coachAtlas) && { regional: true }) };
  }
  return s;
}

const withXY = ({ lat, lon, ...s }) => {
  const [cx, cy] = fromLatLon(home.meta.origin, lat, lon);
  return { ...s, cx, cy };
};

/** Centre of the frame. While there is no map, the centre that was asked for. */
const centre = () => (data ? toLatLon(data.meta.origin, state.cx, state.cy) : [aim.lat, aim.lon]);

function save(leaving = false) {
  const { cx, cy, story, places, travel, typography, route, transit, palette, hidden, topo, outdoor, city, rail, line, histNet, ...rest } = state, [lat, lon] = centre();
  const cleanTopo = serializeTopo(topo), cleanOutdoor = validateOutdoor(outdoor);
  const cleanStory = serializeStory(story), cleanPlaces = serializePlaces(places), cleanTravel = serializeTravel(travel), cleanTypo = serializeTypography(typography), style = serializeStyle(state);
  const text = JSON.stringify({ ...rest, lat, lon, place, ...(cleanStory && { story: cleanStory }), ...(cleanPlaces && { places: cleanPlaces }), ...(cleanTravel && { travel: cleanTravel }), ...(cleanTypo && { typography: cleanTypo }), ...(route && { route }), ...(transit && { transit }), ...(cleanTopo && { topo: cleanTopo }), ...(cleanOutdoor && { outdoor: cleanOutdoor }), ...(city && { city }), ...(rail && { rail }), ...(line && { line }), ...(histNet && { histNet }), ...(style && { style }) });
  try { localStorage.setItem(STORE, text); } catch { /* still usable unsaved */ }
  // Update identity and poster atomically. Never attach a library id to the shared fallback.
  try {
    const meta = myStudio?.getActiveMeta();
    const draft = meta ? text.slice(0, -1) + ',"studioMeta":' + JSON.stringify(meta) + '}' : text;
    sessionStorage.setItem(STORE, draft);
  } catch { /* quota or private mode */ }
  if (!leaving) myStudio?.scheduleAutosave();
}

/** Apply a change, keep the framing inside the data, refresh what depends on it. */
function set(change, { moving = false } = {}) {
  Object.assign(state, change);
  if (!data) { syncOutputs(); save(); return; } // words and colours can be set while a map is on its way
  if (moving) stuck = false;
  const v = clampView(state, data.meta);
  Object.assign(state, { half: v.half, cx: v.cx, cy: v.cy });
  if (moving) $('place').value = $('street-note').textContent = '';
  if (state.city) Object.assign(state, cityCentre(state.city)); // the sheet's coordinates are the frame's
  syncOutputs(v.max);
  const reframes = ['cx', 'cy', 'half', 'custom', 'size', 'landscape', 'layout', 'border', 'route', 'travel', 'outdoor', 'rail']; // the last four: room for the card
  if (state.topo?.enabled && reframes.some((k) => k in change)) topoUi?.ensureDem(false);
  schedule(moving);
}

/** The ground that must not leave the sheet when its shape changes: the track, the network, the places. */
function contentPoints() {
  const out = [];
  for (const line of routeLines(state.route)) for (let i = 0; i < line.length; i += Math.max(1, Math.floor(line.length / 200))) out.push(line[i]);
  for (const line of routeLines(state.route)) out.push(line.at(-1));
  if (state.transit) {
    const b = transitBox(state.transit), dy = b.h / 2 / 111195, dx = b.w / 2 / (111195 * Math.cos((b.lat * Math.PI) / 180));
    out.push([b.lat - dy, b.lon - dx], [b.lat + dy, b.lon + dx]);
  }
  for (const p of state.places || []) out.push([p.lat, p.lon]);
  if (state.story) out.push([state.story.lat, state.story.lon]);
  return out.map(([lat, lon]) => fromLatLon(data.meta.origin, lat, lon));
}

// The frame and the words' offsets as last set by hand: every change of format starts from them, so that
// trying other shapes and coming back changes nothing.
let framed = null, reshaped = null;

/** Change the paper's size or shape. The sheet keeps showing the same ground (by area), and whatever of the
 *  track, network and places was wholly on it stays wholly on it. */
function setFormat(change) {
  if (!data) return set(change);
  const same = (v) => v && ['cx', 'cy', 'half'].every((k) => Math.abs(v[k] - state[k]) < 0.5) && v.offsets === offsetsKey();
  const offsetsKey = () => `${state.typography?.titleOffsetX || 0} ${state.typography?.titleOffsetY || 0}`;
  const formatOf = (s) => `${s.size} ${s.landscape} ${s.size === 'custom' ? `${s.custom.w}x${s.custom.h}` : ''} ${s.layout}`;
  if (!same(reshaped)) {
    const L = layout(state);
    framed = { seen: new Map(), cx: state.cx, cy: state.cy, half: state.half, u: L.u, ground: state.half * L.zoom, ratio: L.map.h / L.map.w, typography: state.typography };
    framed.holds = contentPoints().filter(([x, y]) => Math.abs(x - framed.cx) <= framed.ground && Math.abs(y - framed.cy) <= framed.ground * framed.ratio);
  }
  framed.seen.set(formatOf(state), state.half);
  const next = layout({ ...state, ...change }), ratio = next.map.h / next.map.w;
  let half = framed.ground * Math.sqrt(framed.ratio / ratio);
  // with room for a marker's ring at the edge: a twelfth of the window, and never less than three marks' width
  const room = (side) => Math.max(1.08, side / Math.max(1, side - 3 * next.u));
  for (const [x, y] of framed.holds) half = Math.max(half, Math.abs(x - framed.cx) * room(next.map.w / 2), (Math.abs(y - framed.cy) / ratio) * room(next.map.h / 2));
  const t = framed.typography, k = next.u / framed.u;
  set({
    // a shape already shown since the last change by hand gets exactly the frame it had
    ...change, cx: framed.cx, cy: framed.cy, half: framed.seen.get(formatOf({ ...state, ...change })) ?? half / next.zoom,
    ...(t && { typography: { ...t, titleOffsetX: (t.titleOffsetX || 0) * k, titleOffsetY: (t.titleOffsetY || 0) * k } }),
  });
  reshaped = { cx: state.cx, cy: state.cy, half: state.half, offsets: offsetsKey() };
  syncInputs(); // choosing a panorama or a custom sheet also turns it
}

/** Change the layout without losing the place. Near the edge of the Warsaw map a layout may need the
 *  frame nudged; going on to another layout starts again from where the frame was put by hand. */
let put = null, nudged = null;
function setLayout(layout) {
  if (state.rail) return setFormat({ layout }); // the whole journey stays on the sheet
  if (state.line) return set({ layout }); // My Line frames itself
  if (state.histNet) return set({ layout }); // Historical Networks frame themselves
  const same = (v) => v && ['cx', 'cy', 'half'].every((k) => v[k] === state[k]);
  if (!same(nudged)) put = { cx: state.cx, cy: state.cy, half: state.half };
  set({ layout, ...put });
  nudged = { cx: state.cx, cy: state.cy, half: state.half };
}

/** What a screen reader hears of a poster of the Railway Art Collection. */
const stockLabel = ({ title, theme, rail: r }) => `Poster preview: “${title}”, ${THEMES[theme].name} theme. ${KINDS[r.stock.kind]}, ${r.stock.epoch}. ${ART_VARIANTS[r.art.variant]}. ${r.stock.route} ${r.show.map === false ? 'Small map hidden.' : 'With a small map of the route.'}`;

function syncOutputs(max) {
  if (workspace && !$('setting-3').hidden && !$('controls').hidden) drawMinis();
  syncExport();
  $('span').disabled = !data || Boolean(state.city) || Boolean(state.rail?.stock) || Boolean(state.line) || Boolean(state.histNet); // City art, My Line, Historical Networks and the collection have no map width to set
  const km = (state.half * layout(state).zoom * 2) / 1000, text = `${km < 10 ? km.toFixed(1) : Math.round(km)} km`;
  if (data) $('span').value = (100 * Math.log(state.half / MIN_HALF)) / Math.log(max / MIN_HALF);
  $('span').setAttribute('aria-valuetext', text);
  $('span-out').textContent = state.rail?.stock || state.line || state.histNet ? 'Set by the route' : `${text} · 1:${scaleOf(state).toLocaleString('en-GB')}`;
  const [lat, lon] = data ? toLatLon(data.meta.origin, state.cx, state.cy) : [0, 0];
  const storyText = state.story ? ` ${STORY_SHAPES[state.story.shape].name} story marker${state.story.dedication ? ` “${state.story.dedication}”` : ''}.` : '';
  $('poster').setAttribute('aria-label', !data ? 'Poster preview, no map loaded' : state.histNet ? `Poster preview: “${state.title}”, ${THEMES[state.theme].name} theme. ${histNetSummary(state.histNet)}.` : state.line ? `Poster preview: “${state.title}”, ${THEMES[state.theme].name} theme. ${lineSummary(state.line)}.` : state.rail?.stock ? stockLabel(state) : `Poster preview: “${state.title}”, ${THEMES[state.theme].name} theme${styleText(state) && ` (${styleText(state)})`}, ${state.layout === 'classic' ? '' : `${LAYOUTS[state.layout].name} layout, `}${text} of streets around ${coordinates(lat, lon, ', ')}.${state.route ? ` Travel route of ${routeLength(state.route)}.` : ''}${state.transit ? ` Transit: ${transitSummary(state.transit)}.` : ''}${storyText}`);
  const bad = missingGlyphs(home.type, state.title + state.subtitle);
  const note = bad.length ? `The poster typefaces have no ${bad.map((c) => `“${c}”`).join(', ')}, so ${bad.length > 1 ? 'they are' : 'it is'} left out. Latin letters, including Polish, all work.` : '';
  if ($('glyph-note').textContent !== note) $('glyph-note').textContent = note;
  syncStory();
  syncRoute();
  railUi?.sync();
  lineUi?.sync(THEMES[state.theme].accent, state.title, state.subtitle);
  p19Ui?.sync();
  journeyUi?.sync();
  vintageUi?.sync();
  // Coach atlas editor panel sync
  const caEditor = $('coach-atlas-editor');
  if (caEditor) {
    caEditor.hidden = !state.coachAtlas;
    if (state.coachAtlas && !state.coachAtlas._ref) {
      const info = $('coach-atlas-info');
      if (info) info.textContent = `${state.coachAtlas.stats?.totalRoutes ?? '?'} routes · ${state.coachAtlas.stats?.totalAgencies ?? '?'} operators · feed ${state.coachAtlas.source?.produced ?? 'unknown'}`;
      const sources = $('coach-atlas-sources');
      if (sources) sources.textContent = (state.coachAtlas.sources || []).map((s) => `${s.name} (${s.licence})`).join(' · ');
    }
  }
  $('stage').classList.toggle('own-sheet', Boolean(state.line || state.histNet || state.journey || state.vintage || state.coachAtlas));
  if (state.rail && !state.rail.stock) railBase();
  outdoorUi?.note();
  cityUi?.sync();
  syncTransit();
  workspace?.sync();
  syncStyle();
  $('custom-size').hidden = state.size !== 'custom';
  for (const o of $('dpi').options) {
    const [w, h] = pixelSize(state, Number(o.value)), fine = dpiFor(state, Number(o.value));
    o.textContent = `${fine} dpi · ${w} × ${h} px${fine < Number(o.value) ? ' (largest possible)' : ''}`;
  }
}

function syncInputs() {
  for (const id of ['title', 'subtitle', 'size', 'dpi']) $(id).value = state[id];
  $('custom-w').value = state.custom.w; $('custom-h').value = state.custom.h;
  for (const id of ['landscape', 'border', 'marker']) $(id).checked = state[id];
  for (const id of ['layout', 'theme', 'lettering']) document.querySelector(`input[name=${id}][value=${state[id]}]`).checked = true;
  syncStory();
}

/* ---------- preview ---------- */

const canvas = $('poster'), ctx = canvas.getContext('2d', { alpha: false });
const cache = document.createElement('canvas');
let cached = null, frame = 0, settle = 0, cost = 0;

function fit() {
  const L = layout(state), wall = $('wall').getBoundingClientRect();
  const css = Math.max(0.1, Math.min(wall.width / L.w, wall.height / L.h));
  const ratio = Math.min(window.devicePixelRatio || 1, 2);
  const w = Math.round(L.w * css * ratio), h = Math.round(L.h * css * ratio);
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  canvas.style.width = `${w / ratio}px`;
  canvas.style.height = `${h / ratio}px`;
  return { L, scale: w / L.w };
}

/** The city model as last drawn on screen. Thousands of walls take a while, and typing a title or
 *  changing the lettering does not move any of them. */
const model = document.createElement('canvas');
let modelKey = '', modelData = null;
function cityLayer(L, scale) {
  const src = cityData(state.city), key = JSON.stringify([{ ...state.city, data: null }, L.map, L.u, scale, canvas.width, canvas.height]);
  if (key !== modelKey || src !== modelData) {
    model.width = canvas.width; model.height = canvas.height;
    drawCity(canvasPen(model.getContext('2d'), scale), state.city, src, L, { setLine, glyph, face: data.type.text });
    modelKey = key; modelData = src;
  }
  ctx.save();
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.drawImage(model, 0, 0);
  ctx.restore();
}

function render(quick, full = false) {
  if (!data) return;
  const { L, scale } = fit();
  if (quick && !state.city && cached && cached.scale === scale && cached.layout === state.layout) {
    // While the map is moving, slide the last full drawing; redraw when it rests.
    const k = cached.half / state.half, m = L.map, T = themeOf(state), mm = m.w / 2 / (state.half * L.zoom);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.drawImage(cache, 0, 0);
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.save();
    ctx.beginPath(); ctx.rect(m.x, m.y, m.w, m.h); ctx.clip();
    ctx.fillStyle = T.land || T.bg; ctx.fillRect(m.x, m.y, m.w, m.h);
    const cx = m.x + m.w / 2 + (cached.cx - state.cx) * mm, cy = m.y + m.h / 2 - (cached.cy - state.cy) * mm;
    ctx.drawImage(cache, m.x * scale, m.y * scale, m.w * scale, m.h * scale, cx - (m.w * k) / 2, cy - (m.h * k) / 2, m.w * k, m.h * k);
    ctx.restore();
    ctx.fillStyle = T.bg; ctx.fillRect(0, m.y + m.h, L.w, L.h);
    if (L.head) ctx.fillRect(0, 0, L.w, L.head); // the masthead carries the coordinates
    draw(canvasPen(ctx, scale), state, data, null, { skipMap: true });
    return;
  }
  if (quick && state.city) { // a lighter drawing while a control moves; the full one follows
    draw(canvasPen(ctx, scale), state, data, null, { draft: true });
    cached = null;
    return;
  }
  // The first paint of a surveyed city: the light drawing at once, then the full one is worked out.
  if (state.city && !full && !hasDetail(cityData(state.city))) {
    draw(canvasPen(ctx, scale), state, data, null, { draft: true });
    cached = null;
    clearTimeout(settle);
    requestAnimationFrame(() => { settle = setTimeout(() => render(false, true), 0); });
    return;
  }
  const t = performance.now();
  // The dot and story marker stay live above the cached map drawing.
  const whole = Boolean(terrain() || state.city); // there the points are laid out together, with the drawing
  const pen = canvasPen(ctx, scale);
  if (state.city && cityData(state.city)) pen.cityLayer = () => cityLayer(L, scale);
  draw(pen, whole ? state : { ...state, marker: false, story: null }, data);
  // The sheet can end inside the last row and column. Fill them last: a larger sheet fill first would
  // let the graphics card round pixels elsewhere differently from one repaint to the next.
  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = themeOf(state).bg;
  ctx.fillRect(0, canvas.height - 1, canvas.width, 1);
  if (state.border) ctx.fillRect(canvas.width - 1, 0, 1, canvas.height);
  cache.width = canvas.width; cache.height = canvas.height;
  cache.getContext('2d', { alpha: false }).drawImage(canvas, 0, 0);
  if (!whole && (state.marker || state.story)) draw(canvasPen(ctx, scale), state, data, null, { skipMap: true });
  cost = performance.now() - t;
  cached = { scale, layout: state.layout, half: state.half, cx: state.cx, cy: state.cy };
  save();
  clearTimeout(wait);
  if (covers(data, state)) { if (gap) describe(); } else if (!stuck) {
    gap = true;
    mapNote('Loading the rest of the map…');
    wait = setTimeout(extend, 350);
  }
}

function schedule(moving) {
  clearTimeout(settle);
  const quick = moving && cost > 12;
  if (quick) settle = setTimeout(() => schedule(false), 110);
  cancelAnimationFrame(frame);
  frame = requestAnimationFrame(() => render(quick));
}

/* ---------- live maps ---------- */

let loader = null, wait = 0, stuck = false, gap = false, aim = DEFAULTS;

const button = (text, act) => {
  const b = Object.assign(document.createElement('button'), { type: 'button', textContent: text });
  b.addEventListener('click', act);
  return b;
};

/** Empty the stage and say why. No map, old or partial, is left on screen or in the export. */
function blank(text, ...buttons) {
  data = cached = null;
  clearTimeout(wait); clearTimeout(settle); cancelAnimationFrame(frame);
  canvas.width = canvas.height = cache.width = cache.height = 1;
  $('stage').classList.add('blank');
  const p = Object.assign(document.createElement('p'), { textContent: text }), row = document.createElement('div');
  row.append(...buttons);
  const held = $('loading').contains(document.activeElement);
  $('loading').replaceChildren(p, row);
  if (held) buttons[0]?.focus();
  $('loading').hidden = false;
  mapNote('');
  syncOutputs();
}

function showMap(map) {
  data = map;
  cached = null; stuck = false;
  $('stage').classList.remove('blank');
  $('loading').hidden = true;
  $('home-tools').hidden = !!map.meta.live;
  $('go-home').hidden = !(map.meta.live || map.meta.regional);
  if (state.topo?.enabled) topoUi?.ensureDem(false); // a new map has no terrain yet
}

function mapNote(text, ...more) {
  const note = $('map-note');
  if (note.textContent !== text || more.length) note.replaceChildren(text, ...more);
}

function makeRegionalMap(view) {
  const mPerLat = 111195.08;
  const mPerLon = mPerLat * Math.cos((view.lat * Math.PI) / 180);
  const layers = Object.fromEntries(LAYERS.map((name) => [name, []]));
  return {
    layers,
    type: home.type,
    meta: {
      live: false,
      regional: true,
      origin: { lat: view.lat, lon: view.lon, mPerLat, mPerLon },
      half: Math.max(view.half * 2, REGIONAL_MAX_HALF),
      credit: { text: 'Regional transit diagram (no street tiles)', url: '', links: [] },
    },
  };
}

function describe() {
  gap = false;
  const { live, regional, snapshot, hasStreets } = data.meta;
  if (state.city) return mapNote('');
  if (state.histNet) return mapNote(`Historical network (${state.histNet.year}): schematic reconstruction, independent from live GTFS.`);
  if (state.rail?.stock) return mapNote('');
  if (state.line) return mapNote(`Drawn from ${state.line.cityName} timetable data. No street tiles are loaded.`);
  if (regional) return mapNote(state.rail ? 'Wide railway map: coasts, waters and borders, no street tiles.' : 'Regional view: wide transit network drawn on a neutral vector canvas (no street tiles fetched).');
  if (!live) return mapNote('');
  if (hasStreets === false) return mapNote('No streets are mapped here, so the poster shows only land and water.');
  const day = snapshot && new Date(`${snapshot}T00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  mapNote(day ? `Streets as mapped on ${day}.` : '');
}

function stopLoading() { loader?.abort(); loader = null; clearTimeout(wait); }

/** Show a live place from scratch. Resolves when it is on screen, replaced or has failed. */
async function goLive(next, lat = next.lat, lon = next.lon) {
  stopLoading();
  const job = loader = new AbortController();
  place = next; aim = { lat, lon };
  $('home-tools').hidden = true; $('go-home').hidden = false;
  const name = next.label || 'this place';
  blank(`Loading the streets of ${name}…`, button('Back to Warsaw', leave));
  save();
  try {
    const map = await loadWorld({ lat, lon, view: state, signal: job.signal });
    if (loader !== job) return;
    loader = null;
    showMap({ ...map, type: home.type });
    set({ cx: 0, cy: 0 });
    describe();
  } catch (err) {
    if (loader !== job) return;
    loader = null;
    console.warn('Map not loaded:', err);
    blank(`The map of ${name} could not be loaded. ${explain(err)}`, button('Try again', () => goLive(next, lat, lon)), button('Back to Warsaw', leave));
  }
}

/** The frame moved past the loaded part of a live map: fetch around the new centre, then swap. */
async function extend() {
  if (loader || stuck || !data || covers(data, state)) return;
  const job = loader = new AbortController(), [lat, lon] = toLatLon(data.meta.origin, state.cx, state.cy);
  try {
    const map = await loadWorld({ lat, lon, view: state, signal: job.signal });
    if (loader !== job) return;
    loader = null;
    const at = carry(state, data.meta.origin, map.meta.origin); // it may have moved on meanwhile
    showMap({ ...map, type: home.type });
    set(at);
    if (covers(data, state)) describe();
  } catch (err) {
    if (loader !== job) return;
    loader = null; stuck = true;
    console.warn('Map not extended:', err);
    mapNote(`Part of the frame has no map yet. ${explain(err)} `, button('Try again', () => { stuck = false; extend(); }));
    syncExport();
  }
}

function showHome(lat, lon) {
  stopLoading();
  place = null;
  showMap(home);
  const [cx, cy] = fromLatLon(home.meta.origin, lat, lon);
  set({ cx, cy });
  describe();
}

function goHome() {
  partStory(DEFAULTS.lat, DEFAULTS.lon);
  const { title, subtitle, autoSubtitle, half, lat, lon } = DEFAULTS;
  Object.assign(state, { title, subtitle, autoSubtitle, half, city: null, line: null });
  syncInputs();
  picker.clear(); picker.show(null);
  $('place').value = '0'; $('street').value = $('street-note').textContent = '';
  showHome(lat, lon);
}

const leave = () => { goHome(); $('frame').focus({ preventScroll: true }); }; // the button just used is gone

/** A new place starts afresh: its own name and the starting width. Colours, lettering and paper stay. */
function choosePlace(next) {
  workspace?.closeSearch();
  partStory(next.lat, next.lon);
  const neat = (s, max) => [...simplify(home.type, s)].slice(0, max).join('').trim();
  Object.assign(state, { title: neat(next.label, 40), subtitle: neat(next.country, 60), autoSubtitle: true, half: DEFAULTS.half, city: null, line: null });
  syncInputs();
  $('place').value = $('street').value = $('street-note').textContent = '';
  say('');
  if (atHome(home, next.lat, next.lon, state)) showHome(next.lat, next.lon);
  else goLive(next);
}

/** Does a frame reach a box ({ lat, lon, w, h }; a story has no size)? whole: does it hold all of it? */
function reaches({ lat, lon, half: frame }, { lat: at, lon: on, w = 0, h = 0 }, whole = false) {
  const { map, zoom } = layout(state), half = frame * zoom, here = { lat, lon, mPerLat: 111320, mPerLon: 111320 * Math.cos((lat * Math.PI) / 180) };
  const [x, y] = fromLatLon(here, at, on), side = whole ? 0.5 : -0.5;
  return Math.abs(x) + side * w <= half && Math.abs(y) + side * h <= (half * map.h) / map.w;
}

/** A personal story and a route belong to one poster. Where a new place would leave them off the sheet, the date
 *  and dedication must not be printed over another town: the new poster starts without them, and Undo is offered. */
function partStory(lat, lon) {
  const { story, route, transit } = state, view = { lat, lon, half: DEFAULTS.half };
  const lost = {
    ...(story && !reaches(view, story) && { story: null }),
    ...(route && !reaches(view, routeBox(route)) && { route: null, travel: null }), // its figures go with it
    ...(transit && !reaches(view, transitBox(transit)) && { transit: null }),
  };
  const what = ['story' in lost && 'personal story', 'route' in lost && 'route', 'transit' in lost && 'transit layer'].filter(Boolean).join(' and ');
  if (!what) return;
  backUp();
  Object.assign(state, lost);
  showBackup(`New place, new poster. Your ${what} stayed with the previous one.`);
}

/* ---------- framing by hand ---------- */

/** The terrain drawing on screen (3D, paper, ridgeline) as a projection, or null on a flat map. Kept
 *  until the terrain, the view or the sheet changes: the pointer asks for it on every move. */
let ground = { dem: null, key: '', project: null };
function terrain() {
  if (!data?.dem) return null;
  const L = layout(state), key = JSON.stringify([state.topo, L.map, L.u]);
  if (ground.dem !== data.dem || ground.key !== key) ground = { dem: data.dem, key, project: terrainScene(state, data, L).project };
  return ground.project;
}

/** Where a geographic point stands on the sheet, in mm; null when the drawing does not reach it. */
function onSheet(lat, lon) {
  const project = terrain();
  if (project) return project(lat, lon);
  const { map } = layout(state), k = map.w / 2 / shown(), [wx, wy] = fromLatLon(data.meta.origin, lat, lon);
  return { x: map.x + map.w / 2 + (wx - state.cx) * k, y: map.y + map.h / 2 - (wy - state.cy) * k };
}

/** The place seen at a spot of the sheet, in mm; null where a terrain drawing shows no ground. */
function fromSheet(x, y) {
  const project = terrain();
  if (project) return project.unproject(x, y);
  const { map } = layout(state), k = map.w / 2 / shown();
  const [lat, lon] = toLatLon(data.meta.origin, state.cx + (x - (map.x + map.w / 2)) / k, state.cy - (y - (map.y + map.h / 2)) / k);
  return { lat, lon };
}

/** Is (x, y), in sheet mm, on the symbol of a My Places marker? A pin's symbol stands above its point. */
function onPlace(x, y, place) {
  const q = onSheet(place.lat, place.lon), { u } = layout(state);
  if (!q) return false;
  const lift = terrain() && place.style === 'pin' && place.icon === 'pin' ? 2.2 * (PLACE_SIZES[place.size]?.scale || 1) * u : 0;
  return Math.hypot(x - q.x, y - q.y + lift) <= 5.5 * u;
}

/** Ground half-width the map window shows: state.half, or more where a profile card takes room from it. */
const shown = () => state.half * layout(state).zoom;

function pan(dx, dy) {
  if (!data) return;
  if (state.city) return cityUi.pan(dx, dy);
  set({ cx: state.cx + dx * shown(), cy: state.cy + dy * shown() }, { moving: true });
}

/** Zoom by a factor, keeping the point (fx, fy), in map half-widths from the centre, where it is. */
function zoom(factor, fx = 0, fy = 0) {
  if (!data) return;
  if (state.city) return cityUi.zoom(factor);
  const old = state.half, { max } = clampView(state, data.meta);
  const half = Math.min(max, Math.max(MIN_HALF, old * factor));
  const f = layout(state).zoom;
  set({ half, cx: state.cx + fx * (old - half) * f, cy: state.cy + fy * (old - half) * f }, { moving: true });
}

let pickingStory = false;
function setPickingStory(on) {
  pickingStory = Boolean(on && state.story && data);
  $('frame').classList.toggle('picking', pickingStory);
  $('story-pick').setAttribute('aria-pressed', String(pickingStory));
  $('story-pick').textContent = pickingStory ? 'Click map… (Esc)' : 'Pick on map';
  if (pickingStory) say('Click or tap on the map to place the story marker. Press Escape to cancel.');
}

function setupFraming() {
  const el = $('frame'), pointers = new Map();
  const at = (e) => { // position in map half-widths from the map centre
    const r = canvas.getBoundingClientRect(), L = layout(state), k = L.w / r.width;
    return [((e.clientX - r.left) * k - L.map.x - L.map.w / 2) / (L.map.w / 2),
      -((e.clientY - r.top) * k - L.map.y - L.map.h / 2) / (L.map.w / 2)];
  };
  el.addEventListener('pointerdown', (e) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    if (pickingStory && state.story && data) {
      e.preventDefault();
      const [fx, fy] = at(e), { map } = layout(state);
      const spot = fromSheet(map.x + map.w / 2 + fx * (map.w / 2), map.y + map.h / 2 - fy * (map.w / 2));
      if (!spot) return say('Point at the terrain to place the marker.');
      const { lat, lon } = spot;
      const clampedLat = Math.max(-85, Math.min(85, lat));
      setPickingStory(false);
      updateStory({ lat: clampedLat, lon });
      say(`Story marker placed at ${coordinates(clampedLat, lon, ', ')}.`);
      return;
    }
    el.setPointerCapture(e.pointerId);
    pointers.set(e.pointerId, at(e));
    press = state.city && pointers.size === 1 ? { id: e.pointerId, x: e.clientX, y: e.clientY } : null;
  });
  let press = null;
  el.addEventListener('pointerup', (e) => {
    if (!press || press.id !== e.pointerId) return;
    const { x, y } = press;
    press = null;
    if (!state.city || Math.hypot(e.clientX - x, e.clientY - y) > 6) return;
    const r = canvas.getBoundingClientRect(), L = layout(state);
    cityUi.tap(((e.clientX - r.left) / r.width) * L.w, ((e.clientY - r.top) / r.height) * L.h, L);
  });
  el.addEventListener('pointermove', (e) => {
    const was = pointers.get(e.pointerId);
    if (!was) return;
    const now = at(e), other = [...pointers].find(([id]) => id !== e.pointerId)?.[1];
    if (press && Math.hypot(e.clientX - press.x, e.clientY - press.y) <= 6) return; // still a tap
    press = null;
    pointers.set(e.pointerId, now);
    if (!other) return pan(was[0] - now[0], was[1] - now[1]);
    const mid = (p) => [(p[0] + other[0]) / 2, (p[1] + other[1]) / 2], a = mid(was), b = mid(now);
    const dist = (p) => Math.hypot(p[0] - other[0], p[1] - other[1]);
    pan(a[0] - b[0], a[1] - b[1]);
    zoom(dist(was) / Math.max(dist(now), 0.02), b[0], b[1]);
  });
  for (const type of ['pointerup', 'pointercancel']) el.addEventListener(type, (e) => pointers.delete(e.pointerId));
  el.addEventListener('wheel', (e) => {
    e.preventDefault();
    const px = e.deltaY * (e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 400 : 1);
    zoom(Math.exp(Math.max(-120, Math.min(120, px)) * (e.ctrlKey ? 0.01 : 0.0018)), ...at(e));
  }, { passive: false });
  el.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && pickingStory) { e.preventDefault(); setPickingStory(false); say('Marker placement cancelled.'); return; }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    const step = e.shiftKey ? 0.4 : 0.1;
    const act = {
      ArrowLeft: () => pan(-step, 0), ArrowRight: () => pan(step, 0),
      ArrowUp: () => pan(0, step), ArrowDown: () => pan(0, -step),
      '+': () => zoom(0.87), '=': () => zoom(0.87), '-': () => zoom(1.15), _: () => zoom(1.15),
    }[e.key];
    if (act) { e.preventDefault(); act(); }
  });
  for (const b of document.querySelectorAll('[data-pan]')) {
    const [x, y] = b.dataset.pan.split(',').map(Number);
    b.addEventListener('click', () => pan(x * 0.25, y * 0.25));
  }
  for (const b of document.querySelectorAll('[data-zoom]')) b.addEventListener('click', () => zoom(Number(b.dataset.zoom)));
}

/* ---------- places ---------- */

const fold = (s) => s.normalize('NFD').replace(/\p{M}/gu, '').replace(/[łŁ]/g, 'l').toLowerCase().trim();

function goTo(name, x, y, half) {
  state.city = null;
  $('street-note').textContent = '';
  const change = { cx: x, cy: y, half };
  if (state.autoSubtitle) $('subtitle').value = change.subtitle = name;
  set(change);
}

function setupStreets() {
  const raw = home.meta.streets, seen = new Map();
  for (const [name] of raw) seen.set(name, (seen.get(name) || 0) + 1);
  const [ox, oy] = fromLatLon(home.meta.origin, DEFAULTS.lat, DEFAULTS.lon);
  const wind = ['E', 'NE', 'N', 'NW', 'W', 'SW', 'S', 'SE'];
  const streets = raw.map(([name, x, y]) => {
    const dx = x - ox, dy = y - oy, d = Math.hypot(dx, dy);
    const where = `${(d / 1000).toFixed(1)} km ${wind[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8]}`;
    const label = seen.get(name) > 1 ? `${name} · ${where}` : name;
    return { name, x, y, d, label, key: fold(name), full: fold(label) };
  });
  const find = (q) => {
    const rank = (s) => (s.full === q ? 0 : s.key === q ? 1 : s.key.startsWith(q) ? 2 : s.key.includes(` ${q}`) ? 3 : s.full.includes(q) ? 4 : 9);
    return streets.map((s) => [rank(s), s]).filter(([r]) => r < 9)
      .sort((a, b) => a[0] - b[0] || a[1].d - b[1].d).slice(0, 12).map(([, s]) => s);
  };
  const input = $('street'), note = $('street-note');
  const go = (s) => {
    goTo(s.name, s.x, s.y, 1000);
    $('place').value = '';
    note.textContent = `Centred on ${s.label}.`;
  };
  input.addEventListener('input', (e) => {
    const q = fold(input.value);
    note.textContent = '';
    if (q.length < 2) return $('street-list').replaceChildren();
    const hits = find(q);
    // Picking a suggestion replaces the whole text at once; typing never does.
    const picked = !/^(insertText|insertComp|delete)/.test(e.inputType || '') && hits.find((s) => s.label === input.value);
    if (picked) return go(picked);
    $('street-list').replaceChildren(...hits.map((s) => new Option('', s.label)));
  });
  const submit = () => {
    const q = fold(input.value), hit = q && find(q)[0];
    if (hit) go(hit);
    else note.textContent = q ? `No street called “${input.value.trim()}” within 20 km of the centre. Check the spelling, or pick a district.` : 'Type a street name first.';
  };
  input.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); submit(); } });
  $('street-go').addEventListener('click', submit);
}

/* ---------- layout miniatures ---------- */

// Drawn by the poster's own code from a few made-up streets, so they show the real composition
// in the current words, colours, lettering and paper.
const MINI = (() => {
  const shape = (...rings) => {
    const xs = rings.flatMap((r) => r.filter((_, i) => !(i % 2))), ys = rings.flatMap((r) => r.filter((_, i) => i % 2));
    return { rings, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
  };
  const E = 4000, lanes = [];
  for (let i = -9; i <= 9; i++) lanes.push(shape([i * 420, -E, i * 420 + 260, E]), shape([-E, i * 420 - 300, E, i * 420 + 300]));
  return {
    water: [shape([700, E, 1250, E, 820, 900, 1300, -500, 1000, -E, 480, -E, 780, -500, 300, 900])],
    parks: [shape([-1500, 300, -620, 420, -560, 1200, -1440, 1080])],
    road0: [shape([-E, -2100, E, 1700])], road1: [shape([-420, -E, -160, E])],
    road2: [shape([-E, 900, E, 500]), shape([-E, -1300, E, -700])], road3: [], road4: lanes,
  };
})();
let miniKey = '';
function drawMinis() {
  const { title, subtitle, lettering, theme, size, landscape, border, palette, hidden } = state;
  const key = JSON.stringify([title, subtitle, lettering, theme, size, landscape, border, palette, hidden]);
  if (key === miniKey) return;
  miniKey = key;
  for (const c of document.querySelectorAll('#layouts canvas')) {
    const s = { ...state, layout: c.dataset.layout, marker: false, route: null, city: null, topo: null, half: 1700, cx: 0, cy: 0 }, L = layout(s);
    c.width = 264; c.height = Math.round((264 * L.h) / L.w);
    draw({ ...canvasPen(c.getContext('2d', { alpha: false }), 264 / L.w), px: L.w / 264 }, s, { type: home.type, layers: MINI, meta: { origin: home.meta.origin } });
  }
}

/* ---------- controls ---------- */

function buildControls() {
  for (const [id, s] of Object.entries(SIZES)) $('size').add(new Option(s.label, id));
  for (const d of [300, 150]) $('dpi').add(new Option(`${d} dpi`, d));
  PLACES.forEach(([name], i) => $('place').add(new Option(name, i)));
  const radio = (box, group, id, name, art) => {
    const label = document.createElement('label'), input = document.createElement('input'), span = document.createElement('span');
    Object.assign(input, { type: 'radio', name: group, value: id });
    span.textContent = name;
    label.append(input, ...(art ? [art] : []), span);
    box.append(label);
    return span;
  };
  for (const [id, l] of Object.entries(LETTERING)) radio($('lettering'), 'lettering', id, l.name).className = `f-${id}`;
  for (const [id, l] of Object.entries(LAYOUTS)) {
    const mini = document.createElement('canvas');
    mini.dataset.layout = id;
    mini.setAttribute('aria-hidden', 'true');
    radio($('layouts'), 'layout', id, l.name, mini);
    const about = Object.assign(document.createElement('span'), { id: `about-${id}`, className: 'vh', textContent: l.about });
    $('layouts').append(about);
    document.querySelector(`input[name=layout][value=${id}]`).setAttribute('aria-describedby', about.id);
  }
  const NS = 'http://www.w3.org/2000/svg';
  for (const [id, t] of Object.entries(THEMES)) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '0 0 60 44');
    svg.setAttribute('aria-hidden', 'true');
    const add = (d, stroke, width, fill = 'none') => {
      const p = document.createElementNS(NS, 'path');
      for (const [k, v] of Object.entries({ d, stroke, 'stroke-width': width, fill })) p.setAttribute(k, v);
      svg.append(p);
    };
    add('M0 0h60v44H0z', 'none', 0, t.land || t.bg);
    add('M44-4c-6 12 4 20 0 30s4 14 2 22', t.water, 9);
    const wide = t.weight || 1, streets = [['M0 9h36M0 18h34M0 36h38M8 0v44M26 0v44M53 0v44M53 14h7M53 34h7', t.roads[4], 0.9], ['M17 0v44M0 27h60', t.roads[2], 1.7], ['M0 42 60 6', t.roads[0], 2.8]];
    if (t.casing) for (const [d, , width] of streets) add(d, t.casing, width * wide + 0.9);
    for (const [d, color, width] of streets) add(d, color, width * wide);
    if (t.land) add('M1.5 1.5h57v41h-57z', t.bg, 3); // the paper shows around it
    radio($('themes'), 'theme', id, t.name, svg);
  }
  for (const [id, l] of Object.entries(STORY_SHAPES)) {
    const svg = document.createElementNS(NS, 'svg');
    svg.setAttribute('viewBox', '-1.3 -1.3 2.6 2.6');
    svg.setAttribute('aria-hidden', 'true');
    const p = document.createElementNS(NS, 'path');
    p.setAttribute('d', STORY_ICON_PATHS[id]);
    svg.append(p);
    radio($('story-shapes'), 'story-shape', id, l.name, svg);
  }
}

/* ---------- personal stories (P3) ---------- */

function syncStory() {
  const has = Boolean(state.story);
  $('story-empty').hidden = has;
  $('story-editor').hidden = !has;
  if (!has) {
    if (pickingStory) setPickingStory(false);
    $('story-note').textContent = '';
    return;
  }
  const st = state.story;
  const radioEl = document.querySelector(`input[name=story-shape][value=${st.shape}]`);
  if (radioEl && !radioEl.checked) radioEl.checked = true;
  if (document.activeElement !== $('story-date')) $('story-date').value = st.date;
  if (document.activeElement !== $('story-dedication')) $('story-dedication').value = st.dedication;
  $('story-coords').textContent = coordinates(st.lat, st.lon, ', ');
  if (document.activeElement !== $('story-lat')) $('story-lat').value = st.lat.toFixed(5);
  if (document.activeElement !== $('story-lon')) $('story-lon').value = st.lon.toFixed(5);
  const bad = missingGlyphs(home.type, st.date + st.dedication);
  const note = bad.length ? `The poster typeface has no ${bad.map((c) => `“${c}”`).join(', ')}, so ${bad.length > 1 ? 'they are' : 'it is'} left out. Latin letters, including Polish, all work.` : '';
  if ($('story-note').dataset.error !== '1' && $('story-note').textContent !== note) $('story-note').textContent = note;
}

function updateStory(patch) {
  if (!state.story) return;
  $('story-note').dataset.error = '';
  const next = validateStory({ ...state.story, ...patch }, { strict: false });
  if (!next) return;
  set({ story: next });
}

function setupStories() {
  $('story-add').addEventListener('click', () => {
    const [lat, lon] = centre();
    set({ story: { shape: 'heart', lat: Math.max(-85, Math.min(85, lat)), lon, date: '', dedication: '' } });
    say('Story marker added at the map centre.');
    $('story-dedication').focus();
  });
  $('story-remove').addEventListener('click', () => {
    setPickingStory(false);
    set({ story: null });
    say('Story marker removed.');
    $('story-add').focus();
  });
  $('story-shapes').addEventListener('change', (e) => {
    if (e.target.name === 'story-shape') updateStory({ shape: e.target.value });
  });
  $('story-pick').addEventListener('click', () => setPickingStory(!pickingStory));
  $('story-centre').addEventListener('click', () => {
    setPickingStory(false);
    const [lat, lon] = centre();
    updateStory({ lat: Math.max(-85, Math.min(85, lat)), lon });
    say('Story marker moved to the map centre.');
  });
  $('story-date').addEventListener('input', (e) => updateStory({ date: e.target.value }));
  $('story-dedication').addEventListener('input', (e) => updateStory({ dedication: e.target.value }));
  $('story-coords-apply').addEventListener('click', () => {
    const lat = parseCoordinate($('story-lat').value, 85);
    const lon = parseCoordinate($('story-lon').value, 180);
    if (!Number.isFinite(lat) || !Number.isFinite(lon)) {
      $('story-note').dataset.error = '1';
      $('story-note').textContent = 'Enter a latitude between −85 and 85, and a longitude between −180 and 180.';
      return;
    }
    $('story-note').dataset.error = '';
    setPickingStory(false);
    updateStory({ lat, lon });
    say(`Story marker moved to ${coordinates(lat, lon, ', ')}.`);
  });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && pickingStory) {
      e.preventDefault();
      setPickingStory(false);
      say('Marker placement cancelled.');
    }
  });
}

/* ---------- travel route (P4) ---------- */

function syncRoute() {
  const { travel, half } = state, route = state.rail ? null : state.route; // a railway's track has its own panel
  $('route-empty').hidden = !!route;
  $('route-editor').hidden = !route;
  if (!route) return;
  const n = route.lines.length;
  const tSummary = travel ? formatTravelStats(travel) : '';
  const info = tSummary
    ? `${tSummary}${n > 1 ? ` · ${n} parts` : ''}${travel?.stops?.length ? ` · ${travel.stops.length} stops` : ''}`
    : `${routeLength(route)}${n > 1 ? ` in ${n} separate parts` : ''}`;
  if ($('route-info').textContent !== info) $('route-info').textContent = info;
  if ($('travel-type') && travel) $('travel-type').value = travel.type;
  if ($('travel-show-stops')) $('travel-show-stops').checked = travel ? travel.showStops !== false : false;
  if ($('travel-show-stats')) $('travel-show-stats').checked = travel ? travel.showStats !== false : false;
  if ($('travel-show-profile')) {
    const hasProf = Boolean(travel?.profile?.length >= 2);
    $('travel-show-profile').disabled = !hasProf;
    $('travel-show-profile').checked = hasProf && travel.showProfile !== false;
  }
  let note = '';
  if (data) {
    const [lat, lon] = centre(), box = routeBox(route);
    if (!frameFor(state, box)) note = 'The route is too long for this layout and paper, so part of it is cut off.';
    else if (!reaches({ lat, lon, half }, box, true)) note = 'Part of the route is outside the frame.';
  }
  if ($('route-note').textContent !== note) $('route-note').textContent = note;
}

/** Can the packaged map show this frame exactly as it is? */
function homeHolds({ lat, lon, half }, poster = state) {
  const [cx, cy] = fromLatLon(home.meta.origin, lat, lon), fit = clampView({ ...poster, cx, cy, half }, home.meta);
  const wide = half * layout(poster).zoom; // the window beside a card shows more east and west
  return Math.hypot(fit.cx - cx, fit.cy - cy) < 1 && Math.abs(fit.half - half) < 1
    && (wide === half || Math.abs(cx) + wide <= home.meta.half);
}

/** The box a route poster shows: the track, the poster's labelled summits next to it (a track can stop short
 *  of the top it is named for). Where that is too much for the sheet, the track alone. */
function frameBox(route, poster = state) {
  const box = routeBox(route), topo = validateTopo(state.topo);
  const M = 111195, mx = M * Math.cos((box.lat * Math.PI) / 180), reach = Math.max(3000, Math.max(box.w, box.h) / 2);
  let x0 = -box.w / 2, x1 = box.w / 2, y0 = -box.h / 2, y1 = box.h / 2;
  for (const pk of topo?.showPeaks ? topo.peaks || [] : []) {
    const dLon = pk.lon - box.lon, x = (dLon - 360 * Math.round(dLon / 360)) * mx, y = (pk.lat - box.lat) * M;
    if (Math.hypot(Math.max(0, Math.abs(x) - box.w / 2), Math.max(0, Math.abs(y) - box.h / 2)) > reach) continue;
    x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  const wide = { lat: box.lat + (y0 + y1) / 2 / M, lon: box.lon + (x0 + x1) / 2 / mx, w: x1 - x0, h: y1 - y0 };
  return frameFor(poster, wide) ? wide : box;
}

/** Where a route would put the poster, and which map that takes: the packaged one, the one on screen, or a new one. */
function planRoute(route, travel = state.travel) {
  const poster = { ...state, route, travel }; // the card they bring takes room from the map
  const box = routeBox(route), view = frameFor(poster, frameBox(route, poster));
  if (!view) {
    const { map } = layout(state), km = (m) => (m / 1000).toFixed(m < 1e5 ? 1 : 0);
    throw new RouteError(`It spans ${km(box.w)} × ${km(box.h)} km. With this layout and paper a poster holds up to ${Math.floor(WIDEST_BOX / 1000)} × ${Math.floor((WIDEST_BOX * map.h) / map.w / 1000)} km.`);
  }
  if (homeHolds(view, poster)) return { route, travel, view, from: 'home' };
  if (data?.meta.live && !loader) {
    const [cx, cy] = fromLatLon(data.meta.origin, view.lat, view.lon);
    if (covers(data, { ...poster, cx, cy, half: view.half })) return { route, travel, view, from: 'screen' };
  }
  return { route, travel, view, from: 'net' };
}

/** Put a route on the poster and frame it. map: the live map loaded for it, if it needed one. */
function adoptRoute({ route, travel, view, from }, map) {
  const { story } = state, [lat, lon] = centre();
  // Around the same place the poster keeps its name. Somewhere else it is a new poster, as after a search.
  const same = from === 'screen' || (from === 'home' && !place) || reaches({ lat, lon, half: state.half }, routeBox(route));
  const fresh = state.autoSubtitle && (!place || place.label === ROUTE_NAME); // else the line beneath names a country, or was typed
  const lost = !same && story && !reaches(view, story);
  backUp();
  stopLoading();
  put = nudged = null;
  Object.assign(state, { route, travel, half: view.half, city: null, rail: null, line: null }, lost && { story: null },
    (!same || fresh) && { subtitle: routeLength(route), autoSubtitle: true }, !same && { title: ROUTE_NAME });
  aim = { lat: view.lat, lon: view.lon };
  if (from === 'home') showHome(view.lat, view.lon);
  else if (from === 'net') {
    if (!same) place = { ...aim, label: ROUTE_NAME, country: '' };
    else place ||= { ...aim, label: 'Warszawa', country: 'Poland' }; // it reaches past the packaged map
    showMap({ ...map, type: home.type });
    set({ cx: 0, cy: 0 });
    describe();
  } else {
    const [cx, cy] = fromLatLon(data.meta.origin, view.lat, view.lon);
    set({ cx, cy });
  }
  syncInputs();
  picker.clear(); picker.show(place);
  $('place').value = $('street').value = $('street-note').textContent = '';
  showBackup(`Route added.${lost ? ' Your personal story stayed with the previous poster.' : ''} Your previous poster is backed up.`);
  say(`Route added, ${routeLength(route)}.`);
  $('route-fit').focus({ preventScroll: true }); // the button that began this may be gone
}

function setupRoute() {
  const dialog = $('router'), yes = $('router-yes'), note = $('router-note'), input = $('route-file');
  let next = null, nextTravel = null, job = null, turn = 0;
  const busy = (on) => { yes.setAttribute('aria-disabled', on); dialog.setAttribute('aria-busy', on); };
  const ask = (route, travel = null) => {
    const { from } = planRoute(route, travel || state.travel), { w, h } = routeBox(route), n = route.lines.length, km = (m) => (m / 1000).toFixed(1);
    next = route; nextTravel = travel;
    const stats = travel ? formatTravelStats(travel) : routeLength(route);
    const stopPart = travel?.stops?.length ? `, ${travel.stops.length} numbered stops` : '';
    $('router-about').textContent = `${stats}, ${km(w)} km wide and ${km(h)} km high${n > 1 ? `, in ${n} parts that stay separate` : ''}${stopPart}.`;
    $('router-net').hidden = from !== 'net';
    note.textContent = '';
    yes.textContent = 'Add route';
    busy(false);
    say('');
    if (!dialog.open) dialog.showModal();
  };

  for (const id of ['route-add', 'route-change']) $(id).addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const [file] = input.files;
    if (!file) return;
    const mine = ++turn;
    say(`Reading ${file.name}…`);
    try {
      if (file.size > MAX_GPX_BYTES) throw new RouteError(`It is larger than ${MAX_GPX_BYTES / 1e6} MB.`);
      const text = await file.text();
      await new Promise((r) => { setTimeout(r, 30); }); // let the message paint
      if (mine === turn) {
        const parsed = parseTravelFile(text, file.name);
        const route = makeRoute(parsed.lines);
        const travel = validateTravel({
          type: 'run',
          ...parsed.stats,
          stops: parsed.stops,
          showProfile: Boolean(parsed.stats.profile),
          showStops: Boolean(parsed.stops.length),
          showStats: true,
        });
        ask(route, travel);
      }
    } catch (err) {
      if (!(err instanceof RouteError) && !(err instanceof TravelError)) console.warn('Route not added:', err);
      const why = (err instanceof RouteError || err instanceof TravelError) ? err.message : 'The file could not be read.';
      if (mine === turn) say(`${file.name} was not added. ${why} Your poster is unchanged.`);
    } finally {
      if (mine === turn) input.value = ''; // so that the same file can be chosen again
    }
  });

  // As with a project: the new map is fetched while the old poster is still in place, so a failure costs nothing.
  yes.addEventListener('click', async () => {
    if (job || !next) return;
    const mine = job = new AbortController(), plan = planRoute(next, nextTravel || state.travel);
    let map = null;
    try {
      if (plan.from === 'net') {
        busy(true);
        note.textContent = 'Loading its streets…';
        map = await loadWorld({ ...plan.view, view: { ...state, route: plan.route, travel: plan.travel, half: plan.view.half }, signal: mine.signal });
      }
      if (job !== mine) return;
      dialog.close();
      adoptRoute(plan, map);
    } catch (err) {
      if (job !== mine) return;
      job = null;
      console.warn('Route not added:', err);
      busy(false);
      note.textContent = `The route was not added. ${explain(err)} Your poster is unchanged.`;
      yes.textContent = 'Try again';
    }
  });
  $('router-no').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { job?.abort(); job = next = null; }); // Esc and the Back gesture end here too

  $('route-fit').addEventListener('click', () => {
    const { route } = state, view = frameFor(state, frameBox(route));
    if (!view) return say('The route is too long for this layout and paper. Try another layout, or turn the sheet.');
    if (!data) return say('There is no map yet.');
    if (!place && !homeHolds(view)) return ask(route); // it takes a map from the network, so ask first
    const [cx, cy] = fromLatLon(data.meta.origin, view.lat, view.lon);
    set({ cx, cy, half: view.half }, { moving: true });
    say('The whole route is in the frame.');
  });
  $('route-remove').addEventListener('click', () => {
    set({ route: null, travel: null });
    say('Route removed.');
    $('route-add').focus();
  });
  $('travel-type')?.addEventListener('change', (e) => {
    if (!state.travel) return;
    set({ travel: { ...state.travel, type: e.target.value } });
  });
  for (const [id, key] of [['travel-show-stops', 'showStops'], ['travel-show-stats', 'showStats'], ['travel-show-profile', 'showProfile']]) {
    $(id)?.addEventListener('change', (e) => {
      if (!state.travel) return;
      set({ travel: { ...state.travel, [key]: Boolean(e.target.checked) } });
    });
  }
}

/* ---------- transit art (P6) ---------- */

let transitCatalog = null; // kept in memory only, never saved to localStorage

function syncTransit() {
  const t = state.transit, has = Boolean(t);
  $('transit-empty').hidden = has;
  $('transit-editor').hidden = !has;
  if (!has) { $('transit-note').textContent = ''; return; }
  $('transit-info').textContent = transitSummary(t);
  $('transit-attr').hidden = !t.attribution;
  $('transit-attr').textContent = t.attribution ? `Source: ${t.attribution}` : '';
  $('transit-select').hidden = !transitCatalog;
  const activeStyle = t.style || 'classic';
  const styleRadio = document.querySelector(`input[name=transit-style][value=${activeStyle}]`);
  if (styleRadio && !styleRadio.checked) styleRadio.checked = true;
  let note = '';
  if (data) {
    const box = transitBox(t), [lat, lon] = toLatLon(data.meta.origin, state.cx, state.cy);
    if (data.meta.regional) note = 'Regional view (no street tiles).';
    else if (!frameFor(state, box)) note = 'Wide network: click Fit in frame to switch to Regional view.';
    else if (!reaches({ lat, lon, half: state.half }, box, true)) note = 'Part of the transit network is outside the frame.';
  }
  if ($('transit-note').textContent !== note) $('transit-note').textContent = note;
}

function planTransit(transit) {
  const box = transitBox(transit), view = frameFor(state, box);
  // Wide metropolitan/suburban networks (>35 km span or exceeding street-tile radius) use Regional view (zero street tiles).
  const needsRegional = !view || Math.max(box.w, box.h) > 35000;
  if (needsRegional) {
    const regView = frameFor(state, box, REGIONAL_MAX_HALF);
    if (regView) return { transit, view: regView, from: 'regional' };
    const km = (m) => (m / 1000).toFixed(m < 1e5 ? 1 : 0);
    throw new TransitError(`It spans ${km(box.w)} × ${km(box.h)} km, which exceeds even the regional transit canvas.`);
  }
  if (homeHolds(view)) return { transit, view, from: 'home' };
  if (data?.meta.live && !loader) {
    const [cx, cy] = fromLatLon(data.meta.origin, view.lat, view.lon);
    if (covers(data, { ...state, cx, cy, half: view.half })) return { transit, view, from: 'screen' };
  }
  return { transit, view, from: 'net' };
}

function adoptTransit({ transit, view, from }, map) {
  const { story } = state, [lat, lon] = centre();
  const same = from === 'screen' || (from === 'home' && !place) || reaches({ lat, lon, half: state.half }, transitBox(transit));
  const titleName = transit.attribution || 'Transit network';
  const fresh = state.autoSubtitle && (!place || place.label === titleName);
  const lost = !same && story && !reaches(view, story);
  backUp();
  stopLoading();
  put = nudged = null;
  const sub = from === 'regional' ? `${transitSummary(transit)} · Regional` : transitSummary(transit);
  Object.assign(state, { transit, half: view.half, city: null, rail: null, line: null }, lost && { story: null },
    (!same || fresh || from === 'regional') && { subtitle: sub, autoSubtitle: true }, !same && { title: titleName.slice(0, 40) });
  aim = { lat: view.lat, lon: view.lon };
  if (from === 'regional') {
    place = { ...aim, label: titleName.slice(0, 300), country: '', regional: true };
    showMap(makeRegionalMap(view));
    set({ cx: 0, cy: 0 });
    describe();
  } else if (from === 'home') showHome(view.lat, view.lon);
  else if (from === 'net') {
    if (!same) place = { ...aim, label: titleName.slice(0, 300), country: '' };
    else place ||= { ...aim, label: 'Warszawa', country: 'Poland' };
    showMap({ ...map, type: home.type });
    set({ cx: 0, cy: 0 });
    describe();
  } else {
    const [cx, cy] = fromLatLon(data.meta.origin, view.lat, view.lon);
    set({ cx, cy });
  }
  syncInputs();
  picker.clear(); picker.show(place);
  $('place').value = $('street').value = $('street-note').textContent = '';
  const modeMsg = from === 'regional' ? ' (regional view, no street tiles)' : '';
  showBackup(`Transit added: ${transitSummary(transit)}${modeMsg}.${lost ? ' Your personal story stayed with the previous poster.' : ''} Your previous poster is backed up.`);
  say(`Transit added: ${transitSummary(transit)}${modeMsg}.`);
  $('transit-fit').focus({ preventScroll: true });
}

function setupTransit() {
  const dialog = $('transiter'), yes = $('transiter-yes'), note = $('transiter-note'), input = $('transit-file');
  const filtersEl = $('transiter-filters'), listEl = $('transiter-list'), countEl = $('transiter-count');
  let selected = new Set(), filter = 'all', job = null, turn = 0;

  const busy = (on) => { yes.setAttribute('aria-disabled', on); dialog.setAttribute('aria-busy', on); };
  const visibleRoutes = () => (transitCatalog ? transitCatalog.routes.filter((r) => filter === 'all' || r.family === filter) : []);

  const renderCount = () => {
    countEl.textContent = `${selected.size} selected (max ${MAX_ROUTES}).`;
    yes.disabled = selected.size === 0 || selected.size > MAX_ROUTES;
  };

  const renderList = () => {
    listEl.replaceChildren();
    for (const r of visibleRoutes()) {
      const label = document.createElement('label');
      label.className = 'transit-item';
      const cb = Object.assign(document.createElement('input'), { type: 'checkbox', checked: selected.has(r.id) });
      cb.addEventListener('change', () => {
        if (cb.checked) selected.add(r.id); else selected.delete(r.id);
        renderCount();
      });
      const swatch = document.createElement('span');
      swatch.className = 'transit-swatch';
      swatch.style.backgroundColor = r.color || themeOf(state).accent;
      const name = Object.assign(document.createElement('span'), { className: 'transit-name', textContent: r.name });
      const long = Object.assign(document.createElement('span'), { className: 'transit-long', textContent: r.longName || '' });
      const badge = Object.assign(document.createElement('span'), {
        className: `transit-src${r.source === 'schematic' ? ' schematic' : ''}`,
        textContent: r.source === 'schematic' ? 'stops' : 'shape',
      });
      label.append(cb, swatch, name, long, badge);
      listEl.append(label);
    }
    renderCount();
  };

  const renderFilters = () => {
    filtersEl.replaceChildren();
    if (!transitCatalog) return;
    const opts = [['all', 'All'], ...transitCatalog.families.map((k) => [k, ROUTE_TYPES.find((f) => f.key === k)?.label || k])];
    for (const [key, label] of opts) {
      const btn = Object.assign(document.createElement('button'), { type: 'button', textContent: label });
      btn.setAttribute('aria-pressed', String(filter === key));
      btn.addEventListener('click', () => { filter = key; renderFilters(); renderList(); });
      filtersEl.append(btn);
    }
  };

  const openPicker = () => {
    if (!transitCatalog) return;
    const total = transitCatalog.routes.length;
    $('transiter-about').textContent = `${total} ${total === 1 ? 'route' : 'routes'} found${transitCatalog.attribution ? ` (${transitCatalog.attribution})` : ''}. Choose lines to draw on the poster.`;
    const modeEl = $('transiter-mode');
    if (transitCatalog.mode === 'schematic') {
      modeEl.hidden = false;
      modeEl.textContent = 'Schematic mode: this feed has no shapes.txt, so lines connect ordered stops from stops.txt and stop_times.txt.';
    } else if (transitCatalog.mode === 'mixed') {
      modeEl.hidden = false;
      modeEl.textContent = 'Some routes have shapes.txt geometry and others use schematic stop-to-stop lines.';
    } else {
      modeEl.hidden = true;
    }
    $('transiter-net').hidden = false;
    note.textContent = '';
    yes.textContent = 'Apply to poster';
    busy(false);
    renderFilters();
    renderList();
    if (!dialog.open) dialog.showModal();
  };

  for (const id of ['transit-add', 'transit-change']) $(id).addEventListener('click', () => input.click());
  $('transit-select').addEventListener('click', () => { if (transitCatalog) openPicker(); else input.click(); });

  input.addEventListener('change', async () => {
    const [file] = input.files;
    if (!file) return;
    const mine = ++turn;
    say(`Reading ${file.name}…`);
    try {
      if (file.size > MAX_ZIP_BYTES) throw new TransitError(`It is larger than ${Math.round(MAX_ZIP_BYTES / 1048576)} MB.`);
      const catalog = await loadGtfsZip(file, { onProgress: (msg) => { if (mine === turn) say(msg); } });
      if (mine !== turn) return;
      transitCatalog = catalog;
      filter = 'all';
      selected = new Set(catalog.routes.slice(0, Math.min(catalog.routes.length, MAX_ROUTES)).map((r) => r.id));
      say('');
      openPicker();
    } catch (err) {
      if (!(err instanceof TransitError)) console.warn('GTFS not loaded:', err);
      if (mine === turn) say(`${file.name} was not opened. ${err instanceof TransitError ? err.message : 'The ZIP file could not be read.'} Your poster is unchanged.`);
    } finally {
      if (mine === turn) input.value = '';
    }
  });

  $('transiter-all').addEventListener('click', () => {
    for (const r of visibleRoutes()) {
      if (selected.size >= MAX_ROUTES) break;
      selected.add(r.id);
    }
    renderList();
  });
  $('transiter-none').addEventListener('click', () => { selected.clear(); renderList(); });

  yes.addEventListener('click', async () => {
    if (job || !transitCatalog) return;
    let plan;
    try {
      const transit = buildTransit(transitCatalog, selected);
      plan = planTransit(transit);
    } catch (err) {
      note.textContent = err instanceof TransitError ? err.message : 'Could not build the transit layer.';
      return;
    }
    const mine = job = new AbortController();
    let map = null;
    try {
      if (plan.from === 'net') {
        busy(true);
        note.textContent = 'Loading its streets…';
        map = await loadWorld({ ...plan.view, view: { ...state, half: plan.view.half }, signal: mine.signal });
      }
      if (job !== mine) return;
      dialog.close();
      adoptTransit(plan, map);
    } catch (err) {
      if (job !== mine) return;
      job = null;
      console.warn('Transit not added:', err);
      busy(false);
      note.textContent = `The transit layer was not added. ${explain(err)} Your poster is unchanged.`;
      yes.textContent = 'Try again';
    }
  });
  $('transiter-no').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { job?.abort(); job = null; });

  $('transit-fit').addEventListener('click', () => {
    const { transit } = state;
    if (!transit) return;
    const plan = planTransit(transit);
    if (plan.from === 'regional') {
      place = { lat: plan.view.lat, lon: plan.view.lon, label: (transit.attribution || 'Transit network').slice(0, 300), country: '', regional: true };
      showMap(makeRegionalMap(plan.view));
      set({ cx: 0, cy: 0, half: plan.view.half });
      describe();
      return say('Switched to Regional view to fit the entire transit network.');
    }
    if (!data) return say('There is no map yet.');
    const [cx, cy] = fromLatLon(data.meta.origin, plan.view.lat, plan.view.lon);
    set({ cx, cy, half: plan.view.half }, { moving: true });
    say('The transit network is in the frame.');
  });
  $('transit-remove').addEventListener('click', () => {
    set({ transit: null });
    say('Transit layer removed.');
    $('transit-add').focus();
  });
  const stylesBox = $('transit-styles');
  if (stylesBox) {
    for (const [id, info] of Object.entries(TRANSIT_STYLES)) {
      const label = document.createElement('label');
      const input = Object.assign(document.createElement('input'), { type: 'radio', name: 'transit-style', value: id });
      const span = Object.assign(document.createElement('span'), { textContent: info.name });
      label.title = info.about;
      label.append(input, span);
      stylesBox.append(label);
    }
    stylesBox.addEventListener('change', (e) => {
      if (e.target.name !== 'transit-style' || !state.transit) return;
      const val = e.target.value;
      const next = validateTransit({ ...state.transit, style: val }, { strict: true });
      next.routes = state.transit.routes; // style changes retain the same source selection
      set({ transit: next });
      say(`Transit style: ${TRANSIT_STYLES[val].name}.`);
    });
  }
}

/* ---------- map style (P5) ---------- */

/** What the current colours make hard to see, or ''. */
function styleWarning() {
  const T = themeOf(state), warn = [];
  if (contrast(T.text, T.bg) < CREDIT_CONTRAST) warn.push(`The lettering is hard to read on this paper. The map credit stays readable, in ${T.credit === '#000000' ? 'black' : 'white'}.`);
  if (contrast(T.roads[0], T.land || T.bg) < 1.3) warn.push('The main streets hardly show on the land.');
  return warn.join(' ');
}

function syncStyle() {
  const hues = huesOf(themeOf(state)), own = state.palette, n = own ? Object.keys(own).length : 0;
  for (const [key, value] of Object.entries(hues)) {
    const pick = $(`hue-${key}`), hex = $(`hex-${key}`);
    if (pick.value !== value.toLowerCase()) pick.value = value;
    if (document.activeElement !== hex && !hex.hasAttribute('aria-invalid')) hex.value = value;
  }
  $('hues-count').textContent = n ? `${n} of ${Object.keys(hues).length} changed` : '';
  $('hues-reset').hidden = !own;
  $('hues-reset').textContent = `Back to ${THEMES[state.theme].name} colours`;
  const wrong = document.querySelector('#hues [aria-invalid]'), note = wrong ? 'That is not a colour, so the last one stays. Write it like #C9321A.' : own ? styleWarning() : '';
  if ($('hues-note').textContent !== note) $('hues-note').textContent = note;
  for (const key of Object.keys(GROUPS)) $(`layer-${key}`).checked = !state.hidden.includes(key);
  const all = state.hidden.length === Object.keys(GROUPS).length ? 'Every layer is hidden, so the map is empty.' : '';
  if ($('layers-note').textContent !== all) $('layers-note').textContent = all;
}

/** Replace one colour. Going back to what the theme has takes it off the list of changes. */
function setHue(key, value) {
  const { [key]: _, ...rest } = state.palette || {};
  if (huesOf(themeOf({ ...state, palette: rest }))[key] !== value) rest[key] = value;
  set({ palette: Object.keys(rest).length ? rest : null });
}

/** Themes replace own colours, so those are kept for Undo. */
function dropPalette(change, words) {
  if (state.palette) {
    backUp();
    showBackup(`${words} Your own colours are backed up.`);
  }
  for (const el of document.querySelectorAll('#hues [aria-invalid]')) el.removeAttribute('aria-invalid');
  set({ ...change, palette: null });
}

function setupStyle() {
  for (const [key, name] of Object.entries(HUES)) {
    const box = document.createElement('div'), label = Object.assign(document.createElement('label'), { htmlFor: `hex-${key}`, textContent: name });
    const pick = Object.assign(document.createElement('input'), { type: 'color', id: `hue-${key}` });
    const hex = Object.assign(document.createElement('input'), { type: 'text', id: `hex-${key}`, maxLength: 9, spellcheck: false });
    pick.setAttribute('aria-label', `${name}, colour picker`);
    hex.setAttribute('aria-describedby', 'hues-note');
    box.className = 'hue';
    box.append(pick, label, hex);
    $('hues').append(box);
    pick.addEventListener('input', () => { hex.removeAttribute('aria-invalid'); setHue(key, pick.value.toUpperCase()); });
    hex.addEventListener('input', () => { // three digits may be half of six, so they wait until the field is left
      const value = parseColour(hex.value);
      if (!value) return;
      hex.removeAttribute('aria-invalid');
      if (hex.value.trim().length > 5) setHue(key, value);
    });
    hex.addEventListener('change', () => {
      const value = parseColour(hex.value);
      if (value) { hex.removeAttribute('aria-invalid'); hex.value = value; setHue(key, value); } else { hex.setAttribute('aria-invalid', 'true'); syncStyle(); }
    });
    hex.addEventListener('blur', () => { // a wrong entry gives way to the colour in use once it has been left; the note says why
      if (!hex.hasAttribute('aria-invalid')) return syncStyle();
      hex.value = huesOf(themeOf(state))[key];
    });
    hex.addEventListener('focus', () => { if (hex.hasAttribute('aria-invalid')) { hex.removeAttribute('aria-invalid'); syncStyle(); } });
  }
  $('hues-reset').addEventListener('click', () => {
    dropPalette({}, 'Theme colours are back.');
    say(`${THEMES[state.theme].name} colours are back.`);
    $('hues-box').querySelector('summary').focus();
  });
  for (const [key, { name }] of Object.entries(GROUPS)) {
    const label = document.createElement('label'), box = Object.assign(document.createElement('input'), { type: 'checkbox', id: `layer-${key}` });
    label.className = 'check';
    label.append(box, Object.assign(document.createElement('span'), { textContent: name }));
    $('layers').append(label);
    box.addEventListener('change', () => set({ hidden: Object.keys(GROUPS).filter((k) => (k === key ? !box.checked : state.hidden.includes(k))) }));
  }
}

function setupControls() {
  $('controls').addEventListener('submit', (e) => e.preventDefault());
  $('title').addEventListener('input', (e) => set({ title: e.target.value }));
  $('subtitle').addEventListener('input', (e) => set({ subtitle: e.target.value, autoSubtitle: false }));
  $('size').addEventListener('change', (e) => {
    const size = e.target.value;
    // A panorama is meant to lie; leaving one for another shape stands the sheet up again.
    const turn = SIZES[size].lies ? { landscape: true } : SIZES[state.size].lies ? { landscape: false } : {};
    const own = size === 'custom' ? { landscape: state.custom.w > state.custom.h } : {};
    setFormat({ size, ...turn, ...own });
  });
  for (const id of ['custom-w', 'custom-h']) {
    $(id).addEventListener('change', () => {
      const custom = { w: Math.round(Number($('custom-w').value)), h: Math.round(Number($('custom-h').value)) };
      const ok = validCustom(custom);
      $('custom-note').textContent = ok ? '' : `Use ${CUSTOM_MM.min}–${CUSTOM_MM.max} mm, the longer side at most ${CUSTOM_MM.ratio} times the shorter.`;
      for (const k of ['custom-w', 'custom-h']) $(k).setAttribute('aria-invalid', String(!ok));
      if (ok) setFormat({ custom: ok, landscape: ok.w > ok.h });
    });
  }
  $('dpi').addEventListener('change', (e) => set({ dpi: Number(e.target.value) }));
  for (const id of ['landscape', 'border', 'marker']) $(id).addEventListener('change', (e) => (id === 'landscape' ? setFormat : set)({ [id]: e.target.checked }));
  $('lettering').addEventListener('change', (e) => set({ lettering: e.target.value }));
  $('themes').addEventListener('change', (e) => dropPalette({ theme: e.target.value }, 'Theme changed.'));
  $('layouts').addEventListener('change', (e) => setLayout(e.target.value));
  $('span').addEventListener('input', (e) => {
    if (!data) return;
    const { max } = clampView(state, data.meta);
    set({ half: MIN_HALF * (max / MIN_HALF) ** (e.target.value / 100) }, { moving: true });
  });
  $('place').addEventListener('change', (e) => {
    if (e.target.value === '') return;
    const [name, lat, lon, half, line] = PLACES[e.target.value];
    goTo(line || name, ...fromLatLon(home.meta.origin, lat, lon), half);
  });
  $('go-home').addEventListener('click', leave);
  $('reset').addEventListener('click', () => {
    if (!confirm('Start over? Save your project first if you want to keep it.')) return;
    myStudio?.setActiveMeta(null);
    state = withXY(DEFAULTS);
    goHome();
    say('Back to the starting poster.');
  });
}

/* ---------- projects ---------- */

/** Step the district list to the one on screen, if any. */
function markDistrict() {
  const here = place ? -1 : PLACES.findIndex(([, lat, lon, half]) => {
    const [x, y] = fromLatLon(home.meta.origin, lat, lon);
    return Math.hypot(x - state.cx, y - state.cy) < 5 && Math.abs(half - state.half) < 1;
  });
  $('place').value = here < 0 ? '' : here;
}

function saveProject() {
  try {
    const text = projectText(state, ...centre(), place);
    readProject(text, home.meta); // never hand out a file that could not be opened again
    const name = `${slug()}-project.json`;
    download(new Blob([text], { type: 'application/json' }), name);
    say(`${name} is ready. Use Open project to come back to this poster.${state.route ? ' It holds your travel route, so mind who gets it.' : ''}`);
  } catch (err) {
    console.error(err);
    say('The project could not be saved. The poster is unchanged.');
  }
}

/** Swap the poster on screen for a checked project. map: its live map, already loaded, or null for Warsaw. */
function adopt({ poster, view, place: next }, map) {
  stopLoading();
  myStudio?.setActiveMeta(null);
  transitCatalog = null;
  dropUndo(); // Undo belongs to the preset, not to the project that replaces it
  place = next;
  aim = { lat: view.lat, lon: view.lon };
  put = nudged = null;
  Object.assign(state, PLAIN, poster, { half: view.half });
  syncInputs();
  placesUi?.refresh();
  typoUi?.sync();
  topoUi?.sync();
  outdoorUi?.sync();
  picker.clear(); picker.show(place);
  $('street').value = $('street-note').textContent = '';
  if (map) {
    showMap({ ...map, type: home.type });
    set({ cx: 0, cy: 0 });
    describe();
  } else showHome(view.lat, view.lon);
  markDistrict();
}

function setupProjects() {
  const dialog = $('opener'), yes = $('opener-yes'), note = $('opener-note'), input = $('project-file');
  let project = null, job = null;
  const busy = (on) => { yes.setAttribute('aria-disabled', on); dialog.setAttribute('aria-busy', on); };
  const failed = (name, err) => {
    if (!(err instanceof ProjectError)) console.warn('Project not opened:', err);
    say(`${name} was not opened. ${err instanceof ProjectError ? err.message : 'The file could not be read.'} Your poster is unchanged.`);
  };

  $('project-save').addEventListener('click', saveProject);
  $('project-open').addEventListener('click', () => input.click());
  input.addEventListener('change', async () => {
    const [file] = input.files;
    if (!file) return;
    try {
      if (file.size > MAX_BYTES) throw new ProjectError('It is too large to be a project.');
      project = readProject(await file.text(), home.meta);
    } catch (err) {
      return failed(file.name, err);
    } finally {
      input.value = ''; // so that the same file can be chosen again
    }
    const { poster, place: to } = project;
    $('opener-name').textContent = poster.title.trim() || 'Untitled poster';
    const storyInfo = poster.story ? ` Includes a ${STORY_SHAPES[poster.story.shape].name.toLowerCase()} story marker${poster.story.dedication ? ' with a dedication' : poster.story.date ? ' with a date' : ''}.` : '';
    $('opener-about').textContent = `${to ? [to.label, to.country].filter(Boolean).join(', ') || 'A place without a name' : 'Warsaw'}. ${LAYOUTS[poster.layout].name} layout, ${THEMES[poster.theme].name} ${poster.palette ? 'theme with its own colours' : 'colours'}, ${SIZES[poster.size].label}${poster.landscape && poster.size !== 'square' ? ', landscape' : ''}.${storyInfo}${poster.route ? ` Includes a travel route of ${routeLength(poster.route)}.` : ''}${poster.transit ? ` Includes transit: ${transitSummary(poster.transit)}.` : ''}${poster.line ? ` ${lineSummary(poster.line)}.` : ''}${poster.hidden?.length ? ` Map layers ${styleText({ hidden: poster.hidden })}.` : ''}`;
    $('opener-net').hidden = !to || to.regional === true;
    note.textContent = '';
    yes.textContent = 'Open project';
    busy(false);
    say('');
    if (!dialog.open) dialog.showModal();
  });

  // The new map is fetched while the old poster is still in place, so a failure costs nothing.
  yes.addEventListener('click', async () => {
    if (job || !project) return;
    const mine = job = new AbortController(), next = project;
    let map = null;
    try {
      if (next.place?.regional) {
        map = makeRegionalMap(next.view);
      } else if (next.place) {
        busy(true);
        note.textContent = 'Loading its streets…';
        map = await loadWorld({ ...next.view, view: { ...next.poster, half: next.view.half }, signal: mine.signal });
      }
      if (job !== mine) return;
      dialog.close();
      adopt(next, map);
      say('Project opened.');
    } catch (err) {
      if (job !== mine) return;
      job = null;
      console.warn('Project not opened:', err);
      busy(false);
      note.textContent = `The project was not opened. ${explain(err)} Your poster is unchanged.`;
      yes.textContent = 'Try again';
    }
  });
  $('opener-no').addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { job?.abort(); job = project = null; }); // Esc and the Back gesture end here too
}

/* ---------- export ---------- */

const say = (text) => { if ($('status').textContent !== text) $('status').textContent = text; };

const slug = () => fold(state.title).replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'map-poster';

function fileName(ext, extra = '') {
  return `${slug()}-${state.size === 'custom' ? paperSize(state).join('x') : state.size}${state.landscape ? '-landscape' : ''}${state.layout === 'classic' ? '' : `-${state.layout}`}${extra}.${ext}`;
}

function download(blob, name) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

/** Why the poster cannot be saved right now, or ''. */
function notReady() {
  if (!data) return 'There is no map to save yet.';
  if (state.city && !cityData(state.city)) return 'The buildings are still loading. Try again in a moment.';
  if (!covers(data, state)) return stuck ? 'Part of the frame has no map yet. Try loading it again, or move back.' : 'The rest of the map is still loading. Try again in a moment.';
  return '';
}

function syncExport() {
  const busy = exporting || !!notReady();
  for (const id of ['png', 'pdf', 'svg', 'print', 'print-studio']) {
    const el = $(id);
    if (el) el.setAttribute('aria-disabled', busy);
  }
}

async function exportFile(kind, name, make) {
  if (exporting) return;
  if (notReady()) return say(notReady());
  const map = data, view = structuredClone(state); // both fixed now, whatever happens on screen
  const mark = (busy) => { exporting = busy; syncExport(); };
  mark(true);
  say(`Preparing the ${kind}…`);
  try {
    await new Promise((r) => setTimeout(r, 30)); // let the message paint
    if (view.rail && map.meta.regional) await railBase();
    const blob = await make(view, map);
    download(blob, name);
    say(`${name} is ready, ${(blob.size / 1e6).toFixed(1)} MB.`);
    if (view.line) study.saved();
  } catch (err) {
    console.error(err);
    say(`The ${kind} could not be made. Try a smaller paper size${kind === 'PNG' ? ' or 150 dpi' : ''}, or close other tabs to free memory.`);
  } finally {
    mark(false);
  }
}

let pageRule;
function fillSheet() {
  if (notReady()) return;
  const { w, h } = layout(state), { sheet } = document.querySelector('link[rel=stylesheet]');
  $('sheet').innerHTML = makeSVG(state, data);
  document.body.classList.add('has-sheet');
  if (pageRule !== undefined) sheet.deleteRule(pageRule);
  pageRule = sheet.insertRule(`@page { size: ${w}mm ${h}mm; margin: 0 }`, sheet.cssRules.length);
}

function setupExport() {
  if (!('CompressionStream' in window)) {
    $('png').disabled = $('pdf').disabled = true;
    say('This browser is too old to make files. Update it, or use SVG or Print.');
  }
  $('png').addEventListener('click', () => {
    const { dpi } = state;
    exportFile('PNG', fileName('png', `-${dpi}dpi`), (s, map) => makePNG(s, map, dpi, (p) => say(`Drawing the PNG, ${Math.floor(p * 5) * 20}%`)));
  });
  $('pdf').addEventListener('click', () => exportFile('PDF', fileName('pdf'), makePDF));
  $('svg').addEventListener('click', () => exportFile('SVG', fileName('svg'), makeSVGFile));
  $('print').addEventListener('click', () => { if (notReady()) say(notReady()); else if (!exporting) window.print(); });
  window.addEventListener('beforeprint', fillSheet); // also covers Ctrl+P
  window.addEventListener('afterprint', () => { $('sheet').replaceChildren(); document.body.classList.remove('has-sheet'); });
}

function setupPrintStudio() {
  const modal = $('studio-modal'), opener = $('print-studio'), close = $('studio-modal-close');
  const mc = $('mockup-canvas'), roomsEl = $('mockup-rooms'), framesEl = $('mockup-frames');
  const countEl = $('mockup-count'), slotsEl = $('mockup-slots'), localFileIn = $('mockup-local-file');
  const sizeSel = $('mockup-size'), compareCb = $('mockup-compare');
  const bleedIn = $('print-bleed'), marginIn = $('print-margin'), cropsCb = $('print-crops');
  const infoEl = $('print-pdf-info'), qualityEl = $('mockup-quality-note');
  const roomUploadBtn = $('mockup-room-upload'), roomClearBtn = $('mockup-room-clear'), roomFileIn = $('mockup-room-file');
  const czWrap = $('custom-zone-controls'), czX = $('cz-x'), czY = $('cz-y'), czW = $('cz-w'), czH = $('cz-h'), czReset = $('cz-reset');
  const compNameIn = $('mockup-comp-name'), compSaveBtn = $('mockup-comp-save'), compListEl = $('mockup-comp-list');
  if (!modal || !opener) return;

  let roomId = 'photo_plaster', frameId = 'black';
  let customRoom = null; // { dataUrl, name, width, height, img }
  let customZone = { ...DEFAULT_CUSTOM_ZONE };
  // Slots: { kind: 'current'|'studio'|'transit'|'city'|'local', value, refId?, label, ratio, snapshotJson?, localDataUrl?, localWidth?, localHeight?, img?, previewCanvas?, resolved? }
  let slots = [{ kind: 'current', value: 'current', label: 'Current poster' }];
  let pendingLocalSlot = -1;
  let studioProjects = [];
  const roomImages = new Map();
  const thumbImages = new Map();
  const sourceCache = new Map(); // key -> { state, map, projectJson, ratio, label, isFallback }

  const paperRatio = (json) => {
    try { const [w, h] = paperSize(JSON.parse(json).poster); return w / h; } catch { return 297 / 420; }
  };
  const staticChoices = () => [
    { value: 'current', label: 'Current poster (live UHD)' },
    ...studioProjects.map((p) => ({
      value: `studio:${p.id}`,
      refId: p.id,
      label: `My Studio: ${p.name}`,
      projectJson: p.projectJson,
      ratio: paperRatio(p.projectJson),
    })),
    ...TRANSIT_PRESETS.map((p) => ({
      value: `transit:${p.id}`,
      refId: p.id,
      label: `Transit: ${p.city} — ${p.subtitle}`,
      file: p.file,
      url: new URL(p.thumb, BASE).href,
      ratio: p.landscape ? 420 / 297 : 297 / 420,
    })),
    ...PRESETS.slice(0, 6).map((p) => ({
      value: `city:${p.id}`,
      refId: p.id,
      label: `City map: ${p.city}`,
      preset: p,
      url: new URL(`gallery/thumbs/${p.id}.webp`, BASE).href,
      ratio: p.landscape ? 420 / 297 : 297 / 420,
    })),
    { value: 'local', label: 'Local image file (PNG/JPG/WebP)…' },
  ];

  const loadImage = (cache, key, url) => {
    if (cache && cache.has(key)) return Promise.resolve(cache.get(key));
    return new Promise((resolve) => {
      const img = new Image();
      img.onload = () => { if (cache) cache.set(key, img); resolve(img); };
      img.onerror = () => resolve(null);
      img.src = url;
    });
  };

  const makeSlotPreview = (slotState, slotMap, maxPx = 900) => {
    const { w, h } = layout(slotState);
    const sc = Math.min(maxPx / w, maxPx / h);
    const off = document.createElement('canvas');
    off.width = Math.max(1, Math.round(w * sc));
    off.height = Math.max(1, Math.round(h * sc));
    draw(canvasPen(off.getContext('2d', { alpha: false }), sc), slotState, slotMap);
    return off;
  };

  const presetToProjectJson = (p) => {
    const st = {
      ...DEFAULTS,
      title: p.title, subtitle: p.subtitle, layout: p.layout, theme: p.theme,
      lettering: p.lettering, size: p.size, landscape: Boolean(p.landscape),
      border: Boolean(p.border), marker: Boolean(p.marker), dpi: p.dpi || 300, half: p.half,
    };
    const pl = p.id === 'warsaw' ? null : { lat: p.lat, lon: p.lon, label: p.city, country: p.country || '' };
    return projectText(st, p.lat, p.lon, pl);
  };

  /** Resolve full vector map + state for a slot (NO thumbnail upscaling when source data is available!). */
  const resolveSlotSource = async (slot) => {
    if (slot.kind === 'current' || slot.kind === 'local') return slot;
    const cacheKey = slot.snapshotJson ? `snap:${slot.value}:${slot.snapshotJson.length}:${slot.snapshotJson.slice(0, 48)}` : slot.value;
    if (sourceCache.has(cacheKey)) {
      const hit = sourceCache.get(cacheKey);
      slot.resolved = hit;
      slot.snapshotJson = hit.projectJson;
      slot.ratio = hit.ratio;
      slot.previewCanvas = hit.previewCanvas;
      return slot;
    }

    let projJson = slot.snapshotJson || null;
    try {
      if (!projJson) {
        if (slot.kind === 'studio') {
          const rec = await myStudio?.store.getProject(slot.refId);
          projJson = rec?.projectJson || null;
        } else if (slot.kind === 'transit') {
          const tp = TRANSIT_PRESETS.find((p) => p.id === slot.refId);
          if (tp) {
            const resp = await fetch(new URL(tp.file, BASE));
            if (resp.ok) projJson = await resp.text();
          }
        } else if (slot.kind === 'city') {
          const cp = PRESETS.find((p) => p.id === slot.refId);
          if (cp) projJson = presetToProjectJson(cp);
        }
      }
      if (!projJson) throw new Error('Source data missing');
      const loaded = readProject(projJson, home.meta);
      let slotMap = home;
      let isFallback = false;
      if (loaded.place?.regional) {
        slotMap = makeRegionalMap(loaded.view);
      } else if (loaded.place) {
        try {
          slotMap = await loadWorld({ ...loaded.view, view: { ...loaded.poster, half: loaded.view.half } });
          slotMap = { ...slotMap, type: home.type };
        } catch {
          slotMap = makeRegionalMap(loaded.view);
          isFallback = true;
        }
      }
      const [cx, cy] = fromLatLon(slotMap.meta.origin, loaded.view.lat, loaded.view.lon);
      const rawState = {
        ...DEFAULTS, ...loaded.poster,
        cx, cy, half: loaded.view.half,
      };
      const v = clampView(rawState, slotMap.meta);
      const slotState = { ...rawState, cx: v.cx, cy: v.cy, half: v.half };
      const srcL = layout(slotState);
      const entry = {
        state: slotState,
        map: slotMap,
        projectJson: projJson,
        ratio: srcL.w / srcL.h,
        label: slot.label,
        isFallback,
        previewCanvas: makeSlotPreview(slotState, slotMap),
      };
      sourceCache.set(cacheKey, entry);
      slot.resolved = entry;
      slot.snapshotJson = projJson;
      slot.ratio = entry.ratio;
      slot.previewCanvas = entry.previewCanvas;
      return slot;
    } catch (err) {
      console.warn('Slot vector resolve fallback:', slot.value, err);
      // Graceful fallback to thumbnail only if source cannot be loaded
      const ch = staticChoices().find((c) => c.value === slot.value);
      if (ch?.url && !slot.img) slot.img = await loadImage(thumbImages, ch.value, ch.url);
      slot.resolved = null;
      return slot;
    }
  };

  for (const [id, r] of Object.entries(ROOMS)) {
    const label = document.createElement('label');
    const inp = Object.assign(document.createElement('input'), { type: 'radio', name: 'mockup-room', value: id, checked: id === roomId });
    label.append(inp, Object.assign(document.createElement('span'), { textContent: r.isPhoto ? `${r.name} (Photo)` : r.name }));
    roomsEl.append(label);
  }
  const customRoomLabel = document.createElement('label');
  customRoomLabel.id = 'mockup-room-custom-label';
  customRoomLabel.hidden = true;
  const customRoomInp = Object.assign(document.createElement('input'), { type: 'radio', name: 'mockup-room', value: 'custom' });
  customRoomLabel.append(customRoomInp, Object.assign(document.createElement('span'), { textContent: 'Custom Wall (Photo)' }));
  roomsEl.append(customRoomLabel);

  for (const [id, f] of Object.entries(FRAMES)) {
    const label = document.createElement('label');
    const inp = Object.assign(document.createElement('input'), { type: 'radio', name: 'mockup-frame', value: id, checked: id === frameId });
    label.append(inp, Object.assign(document.createElement('span'), { textContent: f.name }));
    framesEl.append(label);
  }
  for (const [id, sz] of Object.entries(PRINT_SIZES)) sizeSel.add(new Option(sz.label, id));

  const syncCustomZoneUi = () => {
    const show = roomId === 'custom' && Boolean(customRoom?.img);
    if (czWrap) czWrap.hidden = !show;
    if (roomClearBtn) roomClearBtn.hidden = !customRoom;
    customRoomLabel.hidden = !customRoom;
    if (customRoom && roomId === 'custom') customRoomInp.checked = true;
    const cz = clampCustomZone(customZone);
    if (czX) czX.value = Math.round(cz.x * 100);
    if (czY) czY.value = Math.round(cz.y * 100);
    if (czW) czW.value = Math.round(cz.w * 100);
    if (czH) czH.value = Math.round(cz.h * 100);
  };

  const currentOpts = (roomImage = null) => ({
    roomId,
    roomImage,
    customZone: roomId === 'custom' ? clampCustomZone(customZone) : null,
    frameId,
    sizeId: sizeSel.value || 'a3',
    paper: paperSize(state),
    landscape: Boolean(state.landscape && state.size !== 'square'),
    compare: compareCb.checked,
  });

  const refreshInfo = () => {
    const opts = currentOpts(), dim = PRINT_SIZES[opts.sizeId];
    const [w, h] = opts.sizeId === 'poster' ? paperSize(state) : opts.landscape ? [dim.h, dim.w] : [dim.w, dim.h];
    const b = Math.max(0, Math.min(15, Number(bleedIn.value) || 0));
    const m = Math.max(0, Math.min(30, Number(marginIn.value) || 0));
    infoEl.textContent = `Trim ${w} × ${h} mm · Media/Bleed ${(w + 2 * b).toFixed(1)} × ${(h + 2 * b).toFixed(1)} mm · Margin ${m} mm.`;
  };

  const refreshQualityNote = () => {
    if (!qualityEl) return;
    const warnings = [];
    let fullCount = 0;
    for (const s of slots) {
      if (s.kind === 'current' || s.resolved) {
        fullCount++;
        if (s.resolved?.isFallback) warnings.push(`${s.label}: offline base map (full vector route kept).`);
      } else if (s.kind === 'local' && s.img) {
        const chk = checkImageResolution(s.img.naturalWidth, s.img.naturalHeight, 1200, 1600, s.label);
        if (chk.lowRes) warnings.push(chk.warning);
      } else {
        warnings.push(`${s.label}: preview thumbnail fallback.`);
      }
    }
    if (roomId === 'custom' && customRoom) {
      const rChk = checkImageResolution(customRoom.width, customRoom.height, 3840, 2160, 'Custom wall photo');
      if (rChk.lowRes) warnings.push(rChk.warning);
    }
    qualityEl.textContent = warnings.length
      ? warnings.join(' ')
      : `Full source vector rendering active for ${fullCount}/${slots.length} slot(s) at export resolution.`;
    qualityEl.classList.toggle('warn', warnings.length > 0);
  };

  const refreshStudioProjects = async () => {
    try { studioProjects = await myStudio?.store.listProjects() || []; } catch { studioProjects = []; }
  };

  const renderSlotControls = () => {
    slotsEl.replaceChildren();
    const radio = countEl.querySelector(`input[value="${slots.length}"]`);
    if (radio) radio.checked = true;
    const choices = staticChoices();
    slots.forEach((slot, idx) => {
      const row = document.createElement('div');
      row.className = 'mockup-slot-row';
      const sel = document.createElement('select');
      sel.setAttribute('aria-label', `Poster slot ${idx + 1}`);
      let matched = false;
      for (const ch of choices) {
        const opt = new Option(ch.label, ch.value);
        if (ch.value === slot.value) { opt.selected = true; matched = true; }
        sel.add(opt);
      }
      if (!matched && slot.kind === 'local') {
        sel.add(new Option(`Local: ${slot.label}`, 'local_loaded', true, true));
      } else if (!matched && slot.snapshotJson) {
        sel.add(new Option(`Saved: ${slot.label}`, slot.value, true, true));
      }
      sel.addEventListener('change', async () => {
        const val = sel.value;
        if (val === 'current') slots[idx] = { kind: 'current', value: 'current', label: 'Current poster' };
        else if (val === 'local') { pendingLocalSlot = idx; localFileIn.click(); return; }
        else {
          const ch = choices.find((c) => c.value === val);
          if (ch) {
            const kind = val.split(':')[0];
            slots[idx] = { kind, value: ch.value, refId: ch.refId, label: ch.label, ratio: ch.ratio, snapshotJson: ch.projectJson || null };
            if (qualityEl) qualityEl.textContent = `Loading full source data for ${ch.label}…`;
            await resolveSlotSource(slots[idx]);
          }
        }
        renderSlotControls();
        paint();
      });
      row.append(sel);
      if (slots.length > 1) {
        const rm = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Remove', className: 'quiet' });
        rm.setAttribute('aria-label', `Remove poster slot ${idx + 1}`);
        rm.addEventListener('click', () => {
          slots.splice(idx, 1);
          renderSlotControls();
          paint();
        });
        row.append(rm);
      }
      slotsEl.append(row);
    });
  };

  localFileIn.addEventListener('change', async () => {
    const [file] = localFileIn.files;
    localFileIn.value = '';
    if (!file || pendingLocalSlot < 0) return;
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
      infoEl.textContent = 'Choose a PNG, JPEG or WebP image file.';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const img = new Image();
      img.onload = () => {
        slots[pendingLocalSlot] = {
          kind: 'local', value: 'local_loaded', img, localDataUrl: dataUrl,
          localWidth: img.naturalWidth, localHeight: img.naturalHeight,
          label: file.name.slice(0, 32), ratio: img.naturalWidth / img.naturalHeight,
        };
        pendingLocalSlot = -1;
        renderSlotControls();
        paint();
      };
      img.onerror = () => { infoEl.textContent = 'Could not read that image.'; };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });

  roomUploadBtn?.addEventListener('click', () => roomFileIn?.click());
  roomFileIn?.addEventListener('change', () => {
    const [file] = roomFileIn.files;
    roomFileIn.value = '';
    if (!file) return;
    if (!/^image\/(png|jpeg|webp)$/i.test(file.type)) {
      qualityEl.textContent = 'Choose a PNG, JPEG or WebP wall photo.';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const dataUrl = String(reader.result);
      const img = new Image();
      img.onload = () => {
        customRoom = { dataUrl, name: file.name.slice(0, 48), width: img.naturalWidth, height: img.naturalHeight, img };
        roomId = 'custom';
        syncCustomZoneUi();
        paint();
      };
      img.onerror = () => { qualityEl.textContent = 'Could not load that wall photo.'; };
      img.src = dataUrl;
    };
    reader.readAsDataURL(file);
  });
  roomClearBtn?.addEventListener('click', () => {
    customRoom = null;
    if (roomId === 'custom') {
      roomId = 'photo_plaster';
      const defRadio = roomsEl.querySelector('input[value="photo_plaster"]');
      if (defRadio) defRadio.checked = true;
    }
    syncCustomZoneUi();
    paint();
  });

  for (const [el, key] of [[czX, 'x'], [czY, 'y'], [czW, 'w'], [czH, 'h']]) {
    el?.addEventListener('input', () => {
      customZone = clampCustomZone({ ...customZone, [key]: Number(el.value) / 100 });
      paint();
    });
  }
  czReset?.addEventListener('click', () => {
    customZone = { ...DEFAULT_CUSTOM_ZONE };
    syncCustomZoneUi();
    paint();
  });

  // Render ANY vector poster DIRECTLY at exact target pixel dimensions (sharp at 4K UHD — zero upscaling!)
  const renderVectorPosterInto = (ctx, x, y, w, h, pState, pData) => {
    const srcL = layout(pState);
    const targetW = Math.max(1, Math.round(w));
    const targetH = Math.max(1, Math.round(h));
    const off = document.createElement('canvas');
    off.width = targetW;
    off.height = targetH;
    const scale = Math.min(targetW / srcL.w, targetH / srcL.h);
    draw(canvasPen(off.getContext('2d', { alpha: false }), scale), pState, pData);
    ctx.drawImage(off, x, y, w, h);
  };

  const buildArtworks = (snapState, snapData) => {
    const srcL = layout(snapState);
    const curRatio = srcL.w / srcL.h;
    return slots.map((slot) => {
      if (slot.kind === 'current') {
        return {
          ratio: curRatio,
          draw: (ctx, x, y, w, h) => renderVectorPosterInto(ctx, x, y, w, h, snapState, snapData),
        };
      }
      if (slot.resolved?.state && slot.resolved?.map) {
        const rs = slot.resolved.state, rm = slot.resolved.map;
        return {
          ratio: slot.resolved.ratio,
          draw: (ctx, x, y, w, h) => renderVectorPosterInto(ctx, x, y, w, h, rs, rm),
        };
      }
      const img = slot.img;
      return {
        ratio: img ? img.naturalWidth / img.naturalHeight : (slot.ratio || 297 / 420),
        draw: (ctx, x, y, w, h) => { if (img) ctx.drawImage(img, x, y, w, h); },
      };
    });
  };

  let cachedPreview = null;
  let paintToken = 0;
  const ensureRoomImage = async () => {
    if (roomId === 'custom' && customRoom?.img) return customRoom.img;
    const r = ROOMS[roomId];
    if (!r?.isPhoto) return null;
    return loadImage(roomImages, roomId, new URL(r.photo, BASE).href);
  };

  const paint = async () => {
    if (!data) return;
    const myToken = ++paintToken;
    const roomImage = await ensureRoomImage();
    if (myToken !== paintToken) return; // discard stale async paint so custom wall never flickers back
    const srcL = layout(state);
    const curRatio = srcL.w / srcL.h;
    const arts = slots.map((slot) => {
      if (slot.kind === 'current') {
        return { ratio: curRatio, draw: (ctx, x, y, w, h) => { if (cachedPreview) ctx.drawImage(cachedPreview, x, y, w, h); } };
      }
      if (slot.previewCanvas) {
        return { ratio: slot.ratio, draw: (ctx, x, y, w, h) => { ctx.drawImage(slot.previewCanvas, x, y, w, h); } };
      }
      const img = slot.img;
      return { ratio: img ? img.width / img.height : (slot.ratio || 297 / 420), draw: (ctx, x, y, w, h) => { if (img) ctx.drawImage(img, x, y, w, h); } };
    });
    renderWallMockup(mc, arts, currentOpts(roomImage));
    syncCustomZoneUi();
    refreshInfo();
    refreshQualityNote();
  };

  const refreshPreviewCache = () => {
    if (!data) return;
    cachedPreview = makeSlotPreview(state, data, 900);
  };

  const renderSavedCompositions = async () => {
    if (!compListEl) return;
    compListEl.replaceChildren();
    let list = [];
    try { list = await myStudio?.store.listCompositions() || []; } catch { list = []; }
    if (!list.length) {
      const em = document.createElement('p');
      em.className = 'note'; em.textContent = 'No saved compositions yet.';
      compListEl.append(em);
      return;
    }
    for (const c of list) {
      const row = document.createElement('div');
      row.className = 'comp-row';
      const title = document.createElement('strong');
      title.textContent = `${c.name} (${c.slots.length}p)`;
      const openB = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Open' });
      openB.addEventListener('click', async () => {
        roomId = c.roomId || 'photo_plaster';
        frameId = c.frameId || 'black';
        sizeSel.value = c.sizeId || 'a3';
        compareCb.checked = Boolean(c.compare);
        customZone = c.customZone ? clampCustomZone(c.customZone) : { ...DEFAULT_CUSTOM_ZONE };
        if (c.customRoom?.dataUrl) {
          const img = await loadImage(null, 'custom', c.customRoom.dataUrl);
          customRoom = img ? { ...c.customRoom, img } : null;
        } else {
          customRoom = null;
        }
        const rRadio = roomsEl.querySelector(`input[value="${roomId}"]`);
        if (rRadio) rRadio.checked = true;
        const fRadio = framesEl.querySelector(`input[value="${frameId}"]`);
        if (fRadio) fRadio.checked = true;

        slots = [];
        for (const s of c.slots) {
          const ns = {
            kind: s.kind === 'current' && s.snapshotJson ? 'studio' : s.kind,
            value: s.value,
            refId: s.refId,
            label: s.label,
            ratio: s.ratio,
            snapshotJson: s.snapshotJson || null,
            localDataUrl: s.localDataUrl || null,
          };
          if (ns.kind === 'local' && ns.localDataUrl) {
            ns.img = await loadImage(null, 'local', ns.localDataUrl);
          } else {
            await resolveSlotSource(ns);
          }
          slots.push(ns);
        }
        await refreshStudioProjects();
        renderSlotControls();
        syncCustomZoneUi();
        paint();
        if (qualityEl) qualityEl.textContent = `Opened composition “${c.name}” from embedded snapshots.`;
      });
      const delB = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Delete', className: 'quiet' });
      delB.addEventListener('click', async () => {
        await myStudio?.store.deleteComposition(c.id);
        renderSavedCompositions();
      });
      row.append(title, openB, delB);
      compListEl.append(row);
    }
  };

  compSaveBtn?.addEventListener('click', async () => {
    if (!data || !myStudio) return;
    const name = (compNameIn?.value || '').trim() || `Wall ${slots.length}p (${ROOMS[roomId]?.name || 'Custom'})`;
    const snapCurrentJson = projectText(state, ...centre(), place);
    const serializedSlots = slots.map((s) => ({
      kind: s.kind,
      value: s.value,
      refId: s.refId || null,
      label: s.label || 'Poster',
      ratio: s.ratio || (297 / 420),
      snapshotJson: s.kind === 'current' ? snapCurrentJson : (s.snapshotJson || null),
      localDataUrl: s.kind === 'local' ? (s.localDataUrl || null) : null,
      localWidth: s.localWidth || 0,
      localHeight: s.localHeight || 0,
    }));
    try {
      const thumb = mc.toDataURL('image/webp', 0.72);
      await myStudio.store.saveComposition({
        name,
        roomId,
        frameId,
        sizeId: sizeSel.value || 'a3',
        landscape: Boolean(state.landscape && state.size !== 'square'),
        compare: compareCb.checked,
        customZone: roomId === 'custom' ? clampCustomZone(customZone) : null,
        customRoom: customRoom ? { dataUrl: customRoom.dataUrl, name: customRoom.name, width: customRoom.width, height: customRoom.height } : null,
        thumbnail: thumb,
        slots: serializedSlots,
      });
      if (compNameIn) compNameIn.value = '';
      if (qualityEl) qualityEl.textContent = `Saved composition “${name}” to My Studio.`;
      await renderSavedCompositions();
    } catch (err) {
      if (qualityEl) { qualityEl.textContent = err?.message || 'Could not save composition.'; qualityEl.classList.add('warn'); }
    }
  });

  countEl.addEventListener('change', async (e) => {
    if (e.target.name !== 'mockup-count') return;
    const n = Number(e.target.value);
    const defaults = [
      { kind: 'transit', value: 'transit:helsinki-trams', refId: 'helsinki-trams', label: 'Transit: Helsinki — Tram Network', ratio: 297 / 420 },
      { kind: 'transit', value: 'transit:berlin-ubahn', refId: 'berlin-ubahn', label: 'Transit: Berlin — U-Bahn', ratio: 420 / 297 },
    ];
    while (slots.length < n) {
      const pick = { ...defaults[(slots.length - 1) % defaults.length] };
      await resolveSlotSource(pick);
      slots.push(pick);
    }
    if (slots.length > n) slots = slots.slice(0, n);
    renderSlotControls();
    paint();
  });

  opener.addEventListener('click', async () => {
    if (notReady()) return say(notReady());
    sizeSel.value = Object.hasOwn(PRINT_SIZES, state.size) ? state.size : 'poster';
    refreshPreviewCache();
    await refreshStudioProjects();
    renderSlotControls();
    await renderSavedCompositions();
    syncCustomZoneUi();
    paint();
    if (!modal.open) modal.showModal();
  });
  close.addEventListener('click', () => modal.close());
  modal.addEventListener('close', () => { cachedPreview = null; });

  roomsEl.addEventListener('change', (e) => { if (e.target.name === 'mockup-room') { roomId = e.target.value; syncCustomZoneUi(); paint(); } });
  framesEl.addEventListener('change', (e) => { if (e.target.name === 'mockup-frame') { frameId = e.target.value; paint(); } });
  sizeSel.addEventListener('change', paint);
  compareCb.addEventListener('change', paint);
  bleedIn.addEventListener('input', refreshInfo);
  marginIn.addEventListener('input', refreshInfo);

  const doMockupExport = async (width, height, suffix) => {
    if (!data) return;
    const roomImage = await ensureRoomImage();
    const opts = currentOpts(roomImage);
    const snapState = structuredClone(state), snapData = data;
    infoEl.textContent = `Rendering ${width} × ${height} PNG from full source data…`;
    await new Promise((r) => setTimeout(r, 30));
    try {
      for (const s of slots) if (s.kind !== 'current' && s.kind !== 'local' && !s.resolved) await resolveSlotSource(s);
      const arts = buildArtworks(snapState, snapData);
      const blob = await exportMockupPNG(arts, opts, { width, height });
      const name = `${slug()}-mockup-${opts.roomId}-${opts.frameId}-${slots.length}p-${suffix}.png`;
      download(blob, name);
      infoEl.textContent = `${name} ready (${width} × ${height}, ${(blob.size / 1e6).toFixed(2)} MB).`;
    } catch (err) {
      console.error(err);
      infoEl.textContent = 'Could not export the mockup PNG.';
    }
  };

  $('mockup-png').addEventListener('click', () => doMockupExport(1600, 900, '1600x900'));
  $('mockup-uhd').addEventListener('click', () => doMockupExport(3840, 2160, 'uhd'));

  $('print-pdf-export').addEventListener('click', async () => {
    if (!data || exporting) return;
    const opts = currentOpts();
    const bleedMm = Math.max(0, Math.min(15, Number(bleedIn.value) || 0));
    const marginMm = Math.max(0, Math.min(30, Number(marginIn.value) || 0));
    const cropMarks = cropsCb.checked;
    const name = `${slug()}-print-${opts.sizeId}${opts.landscape ? '-landscape' : ''}-b${bleedMm}-m${marginMm}.pdf`;
    await exportFile('Print PDF', name, (s, map) => makePrintPDF(s, map, { size: opts.sizeId, bleedMm, marginMm, cropMarks }));
    infoEl.textContent = `${name} ready.`;
  });
}

async function setupOffline() {
  const banner = $('update-banner'), bannerText = $('update-banner-text');
  const updateBtn = $('update-now'), laterBtn = $('update-later');
  const versionEl = $('app-version'), checkBtn = $('check-updates');

  updater = initSmartUpdates({
    base: BASE,
    getSnapshot: () => ({
      projectJson: projectText(state, ...centre(), place),
      meta: myStudio?.getActiveMeta() || {},
    }),
    saveSnapshotIdb: (tId, json, meta) => myStudio?.saveTabSnapshotIdb(tId, json, meta),
    onVersion: (v) => { if (versionEl) versionEl.textContent = `Version: ${v}`; },
    onStatus: (msg) => { if ($('offline')) $('offline').textContent = msg; },
    onBanner: ({ show, version, busy, message }) => {
      if (!banner) return;
      banner.hidden = !show;
      if (bannerText) bannerText.textContent = message || `New version available${version ? ` (${version})` : ''}. Save your tabs & update safely.`;
      if (updateBtn) updateBtn.disabled = Boolean(busy);
      if (laterBtn) laterBtn.disabled = Boolean(busy);
    },
  });

  updateBtn?.addEventListener('click', () => updater.updateNow());
  laterBtn?.addEventListener('click', () => updater.dismiss());
  checkBtn?.addEventListener('click', () => updater.checkForUpdates({ manual: true }));
  await updater.register();
}

/* ---------- start ---------- */


/* ---------- gallery preset handoff (P1) ---------- */
// The gallery stores a preset in sessionStorage and links here. We show a confirmation
// banner; the visitor's saved poster is never touched until they explicitly accept.

/** The waiting preset, checked as strictly as a project file, or null. A damaged one is dropped. */
function readPreset() {
  try {
    const p = JSON.parse(sessionStorage.getItem(STORE_PRESET));
    if (!p) return null;
    const file = { format: FORMAT, version: VERSION, poster: p, view: p, place: { label: p.city, country: p.country } };
    return readProject(JSON.stringify(file), home.meta);
  } catch (err) {
    console.warn('Gallery preset ignored:', err);
    clearPreset();
    return null;
  }
}

function clearPreset() {
  try { sessionStorage.removeItem(STORE_PRESET); } catch { /* ignore */ }
}

function showPresetBanner(preset) {
  const banner = $('preset-banner');
  banner.hidden = false;
  banner.replaceChildren();
  const text = document.createElement('span');
  text.innerHTML = `Open gallery preset: <strong></strong>? Your saved poster will not change until you confirm.`;
  text.querySelector('strong').textContent = preset.place.label || preset.poster.title;
  const actions = document.createElement('div');
  actions.className = 'preset-actions';
  const accept = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Open preset' });
  const decline = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Not now', className: 'preset-secondary' });
  accept.addEventListener('click', () => applyPreset(preset));
  decline.addEventListener('click', () => { clearPreset(); banner.hidden = true; });
  actions.append(accept, decline);
  banner.append(text, actions);
  accept.focus();
}

let before = null; // the poster a preset or a new place replaced, with its map, so Undo needs no connection
const backUp = () => { before = { state: { ...state }, place, data, aim, transitCatalog, meta: myStudio?.getActiveMeta(), savedJson: myStudio?.getSavedJson() }; };

function applyPreset(preset) {
  backUp();
  myStudio?.setActiveMeta(null);
  transitCatalog = null;
  clearPreset();
  const { poster, view, place: next } = preset;
  put = nudged = null;
  // Not choosePlace: it would replace the preset's words and width with the place's own.
  Object.assign(state, PLAIN, poster, { half: view.half });
  // Resolve coach atlas reference: load full data from server if we only have a version pointer
  if (state.coachAtlas?._ref) {
    const ref = state.coachAtlas;
    state.coachAtlas = null; // prevent rendering with incomplete data
    loadCoachAtlas(ref.version).then((full) => {
      if (full && !full._ref) {
        set({ coachAtlas: full });
        say(`Coach atlas loaded: ${full.stats?.totalRoutes ?? '?'} routes.`);
      } else {
        say('Coach atlas data could not be loaded.');
      }
    }).catch((err) => {
      console.warn('Coach atlas reference resolution failed:', err);
      say('Coach atlas data could not be loaded. Your poster is unchanged.');
    });
  }
  syncInputs();
  placesUi?.refresh();
  typoUi?.sync();
  topoUi?.sync();
  outdoorUi?.sync();
  picker.clear();
  $('street').value = $('street-note').textContent = '';
  say('');
  if (next?.regional) { // a neutral canvas: transit across a region, or City art; no street tiles
    stopLoading();
    place = next;
    aim = { lat: view.lat, lon: view.lon };
    showMap(makeRegionalMap(view));
    set({ cx: 0, cy: 0 });
    describe();
  } else if (atHome(home, view.lat, view.lon, state)) showHome(view.lat, view.lon);
  else goLive(next);
  picker.show(place);
  markDistrict();
  showPresetApplied(preset);
}

function showPresetApplied(preset) {
  const name = document.createElement('strong');
  name.textContent = preset.place?.label || preset.poster.title;
  showBackup('Preset ', name, ' loaded. Your previous poster is backed up.');
}

/** Say what replaced the poster and offer the old one back. */
function showBackup(...words) {
  const banner = $('preset-banner');
  banner.hidden = false;
  banner.replaceChildren();
  const text = document.createElement('span');
  text.append(...words);
  const actions = document.createElement('div');
  actions.className = 'preset-actions';
  const undo = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Undo' });
  const dismiss = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Keep editing', className: 'preset-secondary' });
  undo.addEventListener('click', undoPreset);
  dismiss.addEventListener('click', dropUndo);
  actions.append(undo, dismiss);
  banner.append(text, actions);
}

function dropUndo() {
  if (before) $('preset-banner').hidden = true;
  before = null;
}

function undoPreset() {
  const old = before;
  if (!old) return;
  dropUndo();
  stopLoading();
  myStudio?.setActiveMeta(old.meta, old.savedJson);
  ({ place, aim, transitCatalog } = old);
  put = nudged = null;
  Object.assign(state, old.state);
  syncInputs();
  picker.clear(); picker.show(place);
  $('street').value = $('street-note').textContent = '';
  if (old.data) {
    showMap(old.data);
    set({});
    describe();
  } else if (place?.regional) { showMap(makeRegionalMap({ lat: aim.lat, lon: aim.lon, half: state.half })); set({ cx: 0, cy: 0 }); describe(); }
  else if (!place) showHome(aim.lat, aim.lon);
  else goLive(place, aim.lat, aim.lon);
  markDistrict();
}

function setupPlaces() {
  const listEl = $('places-list'), noteEl = $('places-note');
  const inputEl = $('place-add-input'), searchBtn = $('place-add-search');
  const clickBtn = $('place-add-click'), centreBtn = $('place-add-centre');
  const frameEl = $('frame');
  if (!listEl || !clickBtn) return;

  let pickMode = false;
  let draggingId = null;

  const setNote = (msg) => { if (noteEl) noteEl.textContent = msg || ''; };

  const clientToLatLon = (clientX, clientY) => {
    if (!data) return null;
    const rect = frameEl.getBoundingClientRect();
    if (!rect.width || !rect.height) return null;
    const L = layout(state);
    const px = ((clientX - rect.left) / rect.width) * L.w;
    const py = ((clientY - rect.top) / rect.height) * L.h;
    const spot = fromSheet(px, py);
    // As precise as a saved project keeps it (about 0.1 m), so a reopened poster is the same poster.
    return spot && { lat: Number(Math.max(-85, Math.min(85, spot.lat)).toFixed(6)), lon: Number(spot.lon.toFixed(6)) };
  };

  const addPlace = ({ lat, lon, label = 'My place', date = '', icon = 'pin', color = '' }) => {
    const cur = validatePlaces(state.places, { strict: false });
    if (cur.length >= MAX_PLACES) { setNote(`Limit reached (${MAX_PLACES} places per poster).`); return; }
    const next = [...cur, {
      id: `pl-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`,
      lat, lon, label: String(label).slice(0, PLACE_LABEL_MAX), date: String(date).slice(0, PLACE_DATE_MAX),
      icon, size: 'm', style: 'badge', color,
    }];
    set({ places: next });
    renderList();
    setNote(`Added “${label}” (${next.length}/${MAX_PLACES}). Drag any marker on the map to adjust.`);
  };

  const renderList = () => {
    listEl.replaceChildren();
    const cur = validatePlaces(state.places, { strict: false });
    cur.forEach((p, idx) => {
      const card = document.createElement('div');
      card.className = 'place-card';
      const head = document.createElement('div');
      head.className = 'place-card-head';
      const title = document.createElement('strong');
      title.textContent = `${idx + 1}. ${p.label || 'Untitled place'}`;
      const del = Object.assign(document.createElement('button'), { type: 'button', textContent: 'Delete', className: 'quiet' });
      del.addEventListener('click', () => {
        const next = validatePlaces(state.places).filter((x) => x.id !== p.id);
        set({ places: next });
        renderList();
      });
      head.append(title, del);

      const update = (patch) => {
        const next = validatePlaces(state.places).map((x) => (x.id === p.id ? { ...x, ...patch } : x));
        set({ places: next });
        title.textContent = `${idx + 1}. ${(patch.label !== undefined ? patch.label : p.label) || 'Untitled place'}`;
      };

      const lblIn = Object.assign(document.createElement('input'), { type: 'text', value: p.label, maxLength: PLACE_LABEL_MAX, placeholder: 'Label (e.g. First Coffee)' });
      lblIn.setAttribute('aria-label', `Place ${idx + 1} label`);
      lblIn.addEventListener('input', () => update({ label: lblIn.value }));

      const dateIn = Object.assign(document.createElement('input'), { type: 'text', value: p.date, maxLength: PLACE_DATE_MAX, placeholder: 'Optional date' });
      dateIn.setAttribute('aria-label', `Place ${idx + 1} date`);
      dateIn.addEventListener('input', () => update({ date: dateIn.value }));

      const r1 = document.createElement('div');
      r1.className = 'place-card-row';
      r1.append(lblIn, dateIn);

      const iconSel = document.createElement('select');
      iconSel.setAttribute('aria-label', `Place ${idx + 1} icon`);
      for (const [k, v] of Object.entries(PLACE_ICONS)) iconSel.add(new Option(v.name, k, false, k === p.icon));
      iconSel.addEventListener('change', () => update({ icon: iconSel.value }));

      const sizeSel = document.createElement('select');
      sizeSel.setAttribute('aria-label', `Place ${idx + 1} size`);
      for (const [k, v] of Object.entries(PLACE_SIZES)) sizeSel.add(new Option(v.name, k, false, k === p.size));
      sizeSel.addEventListener('change', () => update({ size: sizeSel.value }));

      const r2 = document.createElement('div');
      r2.className = 'place-card-row';
      r2.append(iconSel, sizeSel);

      const styleSel = document.createElement('select');
      styleSel.setAttribute('aria-label', `Place ${idx + 1} style`);
      for (const [k, v] of Object.entries(PLACE_STYLES)) styleSel.add(new Option(v.name, k, false, k === p.style));
      styleSel.addEventListener('change', () => update({ style: styleSel.value }));

      const swWrap = document.createElement('div');
      swWrap.className = 'place-swatches';
      for (const hex of PLACE_SWATCHES) {
        const b = document.createElement('button');
        b.type = 'button'; b.className = 'place-swatch';
        b.style.background = hex;
        b.setAttribute('aria-label', `Colour ${hex}`);
        b.setAttribute('aria-pressed', (p.color || '').toUpperCase() === hex ? 'true' : 'false');
        b.addEventListener('click', () => {
          update({ color: hex });
          swWrap.querySelectorAll('.place-swatch').forEach((el) => el.setAttribute('aria-pressed', el === b ? 'true' : 'false'));
        });
        swWrap.append(b);
      }

      const r3 = document.createElement('div');
      r3.className = 'place-card-row';
      r3.append(styleSel, swWrap);

      card.append(head, r1, r2, r3);
      listEl.append(card);
    });
  };

  clickBtn.addEventListener('click', () => {
    pickMode = !pickMode;
    clickBtn.setAttribute('aria-pressed', pickMode ? 'true' : 'false');
    setNote(pickMode ? 'Click anywhere on the map to place a marker.' : '');
  });

  centreBtn?.addEventListener('click', () => {
    const [lat, lon] = centre();
    addPlace({ lat: Math.max(-85, Math.min(85, lat)), lon, label: `Spot ${validatePlaces(state.places).length + 1}` });
  });

  searchBtn?.addEventListener('click', () => {
    const q = (inputEl?.value || '').trim();
    if (!q) return setNote('Type a Warsaw street name or coordinates like 52.2330, 21.0160.');
    const m = /^(-?\d+[.,]?\d*)\s*[,;\s]\s*(-?\d+[.,]?\d*)$/.exec(q);
    if (m) {
      const lat = parseCoordinate(m[1], 85), lon = parseCoordinate(m[2], 180);
      if (Number.isFinite(lat) && Number.isFinite(lon)) {
        inputEl.value = '';
        return addPlace({ lat, lon, label: `${lat.toFixed(4)}, ${lon.toFixed(4)}` });
      }
    }
    const low = q.toLowerCase();
    const streets = (home?.meta?.streets || []).map(([name, x, y]) => ({ name: String(name || ''), x, y }));
    const hit = streets.find((s) => s.name.toLowerCase() === low) || streets.find((s) => s.name.toLowerCase().includes(low));
    if (hit) {
      const [lat, lon] = toLatLon(home.meta.origin, hit.x, hit.y);
      inputEl.value = '';
      return addPlace({ lat, lon, label: hit.name.slice(0, PLACE_LABEL_MAX) });
    }
    setNote('No local match found. Enter coordinates (lat, lon) or choose a Warsaw street.');
  });

  // Map click-to-add & pointer drag for existing markers (mouse + touch)
  frameEl.addEventListener('pointerdown', (e) => {
    if (!data) return;
    if (pickMode) {
      const pos = clientToLatLon(e.clientX, e.clientY);
      if (pos) {
        pickMode = false;
        clickBtn.setAttribute('aria-pressed', 'false');
        addPlace({ ...pos, label: `Spot ${validatePlaces(state.places).length + 1}` });
        e.stopPropagation();
        e.preventDefault();
      }
      return;
    }
    const cur = validatePlaces(state.places, { strict: false });
    if (!cur.length) return;
    const rect = frameEl.getBoundingClientRect();
    const L = layout(state);
    const px = ((e.clientX - rect.left) / rect.width) * L.w;
    const py = ((e.clientY - rect.top) / rect.height) * L.h;
    const hit = cur.find((p) => onPlace(px, py, p));
    if (hit) {
      draggingId = hit.id;
      try { frameEl.setPointerCapture(e.pointerId); } catch { /* ignore */ }
      e.stopPropagation();
      e.preventDefault();
    }
  }, true);

  frameEl.addEventListener('pointermove', (e) => {
    if (!draggingId) return;
    const pos = clientToLatLon(e.clientX, e.clientY);
    if (!pos) return;
    const next = validatePlaces(state.places).map((x) => (x.id === draggingId ? { ...x, lat: pos.lat, lon: pos.lon } : x));
    set({ places: next });
    e.stopPropagation();
  }, true);

  const stopDrag = () => { draggingId = null; };
  frameEl.addEventListener('pointerup', stopDrag, true);
  frameEl.addEventListener('pointercancel', stopDrag, true);

  renderList();
  return { refresh: renderList };
}

function setupMemoryTemplates(placesUi) {
  const modal = $('memory-modal'), opener = $('memory-templates-open'), close = $('memory-modal-close'), grid = $('memory-grid');
  if (!modal || !opener || !grid) return;

  for (const tpl of MEMORY_TEMPLATES) {
    const card = document.createElement('article');
    card.className = 'memory-card';
    const sw = document.createElement('div');
    sw.className = 'memory-swatch';
    sw.style.background = tpl.accent;
    const h = document.createElement('h3');
    h.textContent = tpl.name;
    const p = document.createElement('p');
    p.textContent = tpl.tagline;
    const m = document.createElement('div');
    m.className = 'memory-meta';
    m.textContent = `${tpl.theme} · ${tpl.layout}${tpl.landscape ? ' · landscape' : ''} · ${tpl.places.length} places`;
    const btn = Object.assign(document.createElement('button'), { type: 'button', className: 'primary', textContent: 'Use template' });
    btn.addEventListener('click', () => {
      if (!confirm(`Open template “${tpl.name}”? This replaces the current poster on screen.`)) return;
      place = null;
      showMap(home);
      const [cx, cy] = fromLatLon(home.meta.origin, tpl.lat, tpl.lon);
      Object.assign(state, {
        ...DEFAULTS,
        title: tpl.title,
        subtitle: tpl.subtitle,
        layout: tpl.layout,
        theme: tpl.theme,
        lettering: tpl.lettering,
        size: tpl.size,
        landscape: tpl.landscape,
        border: tpl.border,
        cx, cy, half: tpl.half,
        places: tpl.places.map((x) => ({ ...x })),
      });
      syncInputs();
      placesUi?.refresh();
      set({});
      modal.close();
      say(`Opened Memory Map template: ${tpl.name}.`);
    });
    card.append(sw, h, p, m, btn);
    grid.append(card);
  }

  opener.addEventListener('click', () => { if (!modal.open) modal.showModal(); });
  close?.addEventListener('click', () => modal.close());
}

function setupTypography() {
  const compSel = $('typo-composition'), coordSel = $('typo-coord-style');
  const arcIn = $('typo-arc-text'), curveIn = $('typo-arc-curve');
  const offXIn = $('typo-off-x'), offYIn = $('typo-off-y');
  const titleOffXIn = $('typo-title-off-x'), titleOffYIn = $('typo-title-off-y');
  const fontBtn = $('typo-font-btn'), fontFile = $('typo-font-file'), resetBtn = $('typo-reset');
  const frameEl = $('frame');
  const noteEl = $('typo-note');
  if (!compSel) return null;

  let loadedFontName = '';
  const defaultTypo = () => ({
    composition: 'classic', coordStyle: 'plain', arcText: '', arcCurve: 0,
    offsetX: 0, offsetY: 0, titleOffsetX: 0, titleOffsetY: 0, customFontName: '',
  });
  const setNote = (msg, warn = false) => {
    if (!noteEl) return;
    noteEl.textContent = msg || '';
    noteEl.classList.toggle('warn', warn);
  };

  const describeFontStatus = (t) => {
    if (!t.customFontName) return ['', false];
    const face = getCustomFontFace(t.customFontName);
    if (!face) {
      return [`Custom font “${t.customFontName}” is referenced by this project — re-select the local TTF/OTF file on this device to apply it.`, true];
    }
    const label = t.arcText || (t.composition === 'editorial-arc' ? (state.title || '') : '');
    const sample = `${state.title || ''} ${label}`.trim();
    const missing = checkFontMissingGlyphs(face, sample);
    if (missing.length) {
      return [`Local font “${face.name}” (${face.format.toUpperCase()}) active — missing glyphs: ${missing.join(' ')} (using studio fallback for those characters).`, true];
    }
    return [`Local font “${face.name}” (${face.format.toUpperCase()}) active in preview, SVG, PNG, PDF, Print PDF & UHD (never uploaded).`, false];
  };

  const sync = () => {
    const t = validateTypography(state.typography) || defaultTypo();
    if (t.customFontName && getCustomFontFace(t.customFontName)) loadedFontName = t.customFontName;
    compSel.value = t.composition;
    coordSel.value = t.coordStyle;
    arcIn.value = t.arcText;
    curveIn.value = t.arcCurve;
    offXIn.value = t.offsetX;
    offYIn.value = t.offsetY;
    if (titleOffXIn) titleOffXIn.value = t.titleOffsetX || 0;
    if (titleOffYIn) titleOffYIn.value = t.titleOffsetY || 0;
    const [msg, warn] = describeFontStatus(t);
    setNote(msg, warn);
  };

  const apply = (patch, opts) => {
    const cur = validateTypography(state.typography) || defaultTypo();
    set({ typography: validateTypography({ ...cur, ...patch }) }, opts);
  };

  compSel.addEventListener('change', () => apply({ composition: compSel.value }));
  coordSel.addEventListener('change', () => apply({ coordStyle: coordSel.value }));
  arcIn.addEventListener('input', () => { apply({ arcText: arcIn.value }); sync(); });
  curveIn.addEventListener('input', () => apply({ arcCurve: Number(curveIn.value) || 0 }));
  offXIn.addEventListener('input', () => apply({ offsetX: Number(offXIn.value) || 0 }));
  offYIn.addEventListener('input', () => apply({ offsetY: Number(offYIn.value) || 0 }));
  titleOffXIn?.addEventListener('input', () => apply({ titleOffsetX: Number(titleOffXIn.value) || 0 }));
  titleOffYIn?.addEventListener('input', () => apply({ titleOffsetY: Number(titleOffYIn.value) || 0 }));

  resetBtn?.addEventListener('click', () => {
    if (loadedFontName) clearCustomFontFace(loadedFontName);
    loadedFontName = '';
    set({ typography: null });
    sync();
  });

  fontBtn?.addEventListener('click', () => fontFile?.click());
  fontFile?.addEventListener('change', async () => {
    const [file] = fontFile.files;
    fontFile.value = '';
    if (!file) return;
    try {
      const buf = new Uint8Array(await file.arrayBuffer());
      const parsed = parseCustomFont(buf, file.name);
      if (!parsed.ok) return setNote(parsed.error, true);
      setCustomFontFace(parsed.name, parsed.face);
      loadedFontName = parsed.name;
      apply({ customFontName: parsed.name });
      sync();
    } catch (err) {
      setNote(`Could not load font: ${err?.message || 'invalid file'}.`, true);
    }
  });

  // Direct mouse & touch drag for curved/straight banner text and poster title on #frame.
  // Independent from map pan/zoom and My Places pins (pins & pick modes keep priority).
  if (frameEl) {
    let drag = null;
    const clientToPosterMm = (cx, cy) => {
      const r = frameEl.getBoundingClientRect();
      const L = layout(state);
      if (!r.width || !r.height) return null;
      return [((cx - r.left) / r.width) * L.w, ((cy - r.top) / r.height) * L.h, L, r];
    };
    const hitsPlacePin = (px, py, L) => {
      const cur = validatePlaces(state.places, { strict: false });
      if (!cur.length || !data) return false;
      return cur.some((p) => onPlace(px, py, p));
    };

    const isPicking = () => frameEl.classList.contains('picking') || $('place-add-click')?.getAttribute('aria-pressed') === 'true';

    frameEl.addEventListener('pointerdown', (e) => {
      if (!data) return;
      if (e.pointerType === 'mouse' && e.button !== 0) return;
      if (isPicking()) return;
      const pt = clientToPosterMm(e.clientX, e.clientY);
      if (!pt) return;
      const [px, py, L] = pt;
      if (hitsPlacePin(px, py, L)) return;
      const target = hitTestTypography(px, py, state, data, L, setLine);
      if (!target) return;
      const cur = validateTypography(state.typography) || defaultTypo();
      drag = {
        pointerId: e.pointerId,
        target,
        startX: e.clientX,
        startY: e.clientY,
        startOffX: target === 'arc' ? cur.offsetX : (cur.titleOffsetX || 0),
        startOffY: target === 'arc' ? cur.offsetY : (cur.titleOffsetY || 0),
      };
      e.stopPropagation();
      e.preventDefault();
      try { frameEl.setPointerCapture(e.pointerId); } catch {}
      frameEl.style.cursor = 'grabbing';
    }, true);

    frameEl.addEventListener('pointermove', (e) => {
      if (drag && e.pointerId === drag.pointerId) {
        const r = frameEl.getBoundingClientRect();
        const L = layout(state);
        if (!r.width || !r.height) return;
        const dxMm = ((e.clientX - drag.startX) / r.width) * L.w;
        const dyMm = ((e.clientY - drag.startY) / r.height) * L.h;
        const clampOff = (v) => Math.round(Math.max(-OFFSET_LIMIT, Math.min(OFFSET_LIMIT, v)) * 10) / 10;
        if (drag.target === 'arc') {
          const nextX = clampOff(drag.startOffX + dxMm / L.u);
          const nextY = clampOff(drag.startOffY + dyMm / L.u);
          offXIn.value = nextX;
          offYIn.value = nextY;
          apply({ offsetX: nextX, offsetY: nextY }, { moving: true });
        } else {
          const nextX = clampOff(drag.startOffX + dxMm);
          const nextY = clampOff(drag.startOffY + dyMm);
          if (titleOffXIn) titleOffXIn.value = nextX;
          if (titleOffYIn) titleOffYIn.value = nextY;
          apply({ titleOffsetX: nextX, titleOffsetY: nextY }, { moving: true });
        }
        e.stopPropagation();
        e.preventDefault();
        return;
      }
      if (e.pointerType === 'mouse' && data && !drag && !isPicking()) {
        const pt = clientToPosterMm(e.clientX, e.clientY);
        if (!pt) return;
        const [px, py, L] = pt;
        const over = !hitsPlacePin(px, py, L) && Boolean(hitTestTypography(px, py, state, data, L, setLine));
        frameEl.style.cursor = over ? 'grab' : '';
      }
    }, true);

    const endDrag = (e) => {
      if (!drag || e.pointerId !== drag.pointerId) return;
      const d = drag;
      drag = null;
      frameEl.style.cursor = '';
      try { frameEl.releasePointerCapture(e.pointerId); } catch {}
      const cur = validateTypography(state.typography) || defaultTypo();
      if (d.target === 'arc') apply({ offsetX: cur.offsetX, offsetY: cur.offsetY });
      else apply({ titleOffsetX: cur.titleOffsetX || 0, titleOffsetY: cur.titleOffsetY || 0 });
      sync();
      e.stopPropagation();
    };
    frameEl.addEventListener('pointerup', endDrag, true);
    frameEl.addEventListener('pointercancel', endDrag, true);
  }

  sync();
  return { sync };
}

function setupTopo() {
  const enIn = $('topo-enabled');
  const styleSel = $('topo-style'), palSel = $('topo-palette');
  const cIn = $('topo-contours'), hIn = $('topo-hillshade'), hypIn = $('topo-hypsometry');
  const intSel = $('topo-interval');
  const intenIn = $('topo-intensity'), intenOut = $('topo-intensity-out');
  const azIn = $('topo-azimuth'), azOut = $('topo-azimuth-out');
  const presetSel = $('topo-preset'), modeSel = $('topo-mode'), gridSel = $('topo-grid'), peaksIn = $('topo-peaks');
  const sunAltIn = $('topo-sun-alt'), sunAltOut = $('topo-sun-alt-out');
  const contrastIn = $('topo-contrast'), contrastOut = $('topo-contrast-out');
  const yawIn = $('topo-yaw'), pitchIn = $('topo-pitch');
  const exagIn = $('topo-exag'), exagOut = $('topo-exag-out');
  const noteEl = $('topo-note');
  if (!enIn) return null;

  let activeCtrl = null;
  let timer = 0;
  let lastKey = '';

  const setNote = (msg, warn = false) => {
    if (!noteEl) return;
    noteEl.textContent = msg || '';
    noteEl.classList.toggle('warn', warn);
  };

  const currentBounds = () => {
    if (!data?.meta?.origin) return null;
    const L = layout(state);
    const { map } = L;
    const halfW = shown();
    const k = map.w / 2 / halfW; // mm per metre
    const halfH = map.h / 2 / k;
    const [north, west] = toLatLon(data.meta.origin, state.cx - halfW, state.cy + halfH);
    const [south, east] = toLatLon(data.meta.origin, state.cx + halfW, state.cy - halfH);
    const padLon = (east - west) * 0.04;
    const padLat = (north - south) * 0.04;
    const gRes = Number(validateTopo(state.topo)?.gridRes) || 96;
    return {
      west: west - padLon,
      east: east + padLon,
      south: Math.max(-85, south - padLat),
      north: Math.min(85, north + padLat),
      cellWidthM: (halfW * 2) / gRes,
      gridRes: gRes,
      key: `${Number(data.meta.origin.lat).toFixed(4)},${Number(data.meta.origin.lon).toFixed(4)}:${Math.round(state.cx)},${Math.round(state.cy)},${Math.round(halfW)}:${Math.round(map.h)}:${state.size}:${state.landscape ? 1 : 0}:g${gRes}`,
    };
  };

  const ensureDem = (force = false) => {
    const t = validateTopo(state.topo);
    if (!t) {
      clearTimeout(timer);
      if (activeCtrl) { activeCtrl.abort(); activeCtrl = null; }
      lastKey = '';
      if (data && data.dem) { data.dem = null; schedule(false); }
      return;
    }
    const b = currentBounds();
    if (!b) return;
    if (!force && b.key === lastKey && data.dem) return;
    clearTimeout(timer);
    if (activeCtrl) { activeCtrl.abort(); activeCtrl = null; }
    setNote('Loading real elevation data (DEM)…');
    timer = setTimeout(async () => {
      const ctrl = new AbortController();
      activeCtrl = ctrl;
      try {
        const res = await loadDemForFrame(b, ctrl.signal, b.gridRes || 96);
        if (ctrl.signal.aborted || res.status === 'aborted') return;
        if (res.status === 'ready' || res.status === 'partial') {
          lastKey = b.key;
          if (data) data.dem = res;
          setNote(res.message, res.status === 'partial');
          schedule(false);
        } else {
          lastKey = b.key;
          if (data) data.dem = null;
          setNote(res.message || 'Elevation data unavailable.', true);
          schedule(false);
        }
      } catch (err) {
        if (ctrl.signal.aborted) return;
        if (data) data.dem = null;
        setNote(`DEM load error: ${err?.message || 'network failure'}. No fake terrain generated.`, true);
        schedule(false);
      } finally {
        if (activeCtrl === ctrl) activeCtrl = null;
      }
    }, force ? 10 : 280);
  };

  const sync = () => {
    const t = validateTopo(state.topo) || DEFAULT_TOPO;
    enIn.checked = Boolean(t.enabled);
    styleSel.value = t.style;
    palSel.value = t.palette;
    cIn.checked = t.contours;
    hIn.checked = t.hillshade;
    hypIn.checked = t.hypsometry;
    intSel.value = String(t.interval);
    intenIn.value = String(t.intensity);
    if (intenOut) intenOut.textContent = String(t.intensity);
    azIn.value = String(t.azimuth);
    if (azOut) azOut.textContent = String(t.azimuth);
    if (modeSel) modeSel.value = t.mode || '2d';
    if (gridSel) gridSel.value = String(t.gridRes || 96);
    if (peaksIn) peaksIn.checked = Boolean(t.showPeaks);
    if (sunAltIn) sunAltIn.value = String(t.sunAlt ?? 45);
    if (sunAltOut) sunAltOut.textContent = String(t.sunAlt ?? 45);
    if (contrastIn) contrastIn.value = String(t.contrast ?? 50);
    if (contrastOut) contrastOut.textContent = String(t.contrast ?? 50);
    if (yawIn) yawIn.value = String(t.yaw ?? 0);
    if (pitchIn) pitchIn.value = String(t.pitch ?? 42);
    if (exagIn) exagIn.value = String(t.exag ?? 1.8);
    if (exagOut) exagOut.textContent = String(t.exag ?? 1.8);
    if (t.enabled) ensureDem(false);
    else {
      if (data && data.dem) data.dem = null;
      setNote('');
    }
  };

  const apply = (patch, opts) => {
    const cur = validateTopo(state.topo) || { ...DEFAULT_TOPO, enabled: true };
    const next = validateTopo({ ...cur, ...patch });
    set({ topo: next }, opts);
    if (next?.enabled) ensureDem(false);
    else {
      clearTimeout(timer);
      if (activeCtrl) { activeCtrl.abort(); activeCtrl = null; }
      lastKey = '';
      if (data) data.dem = null;
      setNote('');
    }
  };

  enIn.addEventListener('change', () => apply({ enabled: enIn.checked }));
  styleSel.addEventListener('change', () => {
    const s = TOPO_STYLES[styleSel.value] || TOPO_STYLES['swiss-relief'];
    apply({
      enabled: true,
      style: styleSel.value,
      palette: s.palette,
      contours: s.contours,
      hillshade: s.hillshade,
      hypsometry: s.hypsometry,
      interval: s.interval,
      intensity: s.intensity,
      azimuth: s.azimuth,
    });
    sync();
  });
  palSel.addEventListener('change', () => apply({ enabled: true, palette: palSel.value }));
  cIn.addEventListener('change', () => apply({ enabled: true, contours: cIn.checked }));
  hIn.addEventListener('change', () => apply({ enabled: true, hillshade: hIn.checked }));
  hypIn.addEventListener('change', () => apply({ enabled: true, hypsometry: hypIn.checked }));
  intSel.addEventListener('change', () => apply({ enabled: true, interval: Number(intSel.value) || 50 }));
  intenIn.addEventListener('input', () => {
    if (intenOut) intenOut.textContent = intenIn.value;
    apply({ enabled: true, intensity: Number(intenIn.value) || 0 }, { moving: true });
  });
  intenIn.addEventListener('change', () => apply({ enabled: true, intensity: Number(intenIn.value) || 0 }));
  azIn.addEventListener('input', () => {
    if (azOut) azOut.textContent = azIn.value;
    apply({ enabled: true, azimuth: Number(azIn.value) || 0 }, { moving: true });
  });
  azIn.addEventListener('change', () => apply({ enabled: true, azimuth: Number(azIn.value) || 0 }));
  modeSel?.addEventListener('change', () => apply({ enabled: true, mode: modeSel.value }));
  gridSel?.addEventListener('change', () => { apply({ enabled: true, gridRes: Number(gridSel.value) || 96 }); ensureDem(true); });
  peaksIn?.addEventListener('change', () => apply({ enabled: true, showPeaks: peaksIn.checked }));
  sunAltIn?.addEventListener('input', () => {
    if (sunAltOut) sunAltOut.textContent = sunAltIn.value;
    apply({ enabled: true, sunAlt: Number(sunAltIn.value) || 45 }, { moving: true });
  });
  sunAltIn?.addEventListener('change', () => apply({ enabled: true, sunAlt: Number(sunAltIn.value) || 45 }));
  contrastIn?.addEventListener('input', () => {
    if (contrastOut) contrastOut.textContent = contrastIn.value;
    apply({ enabled: true, contrast: Number(contrastIn.value) || 50 }, { moving: true });
  });
  contrastIn?.addEventListener('change', () => apply({ enabled: true, contrast: Number(contrastIn.value) || 50 }));
  yawIn?.addEventListener('input', () => apply({ enabled: true, yaw: Number(yawIn.value) || 0 }, { moving: true }));
  yawIn?.addEventListener('change', () => apply({ enabled: true, yaw: Number(yawIn.value) || 0 }));
  pitchIn?.addEventListener('input', () => apply({ enabled: true, pitch: Number(pitchIn.value) || 42 }, { moving: true }));
  pitchIn?.addEventListener('change', () => apply({ enabled: true, pitch: Number(pitchIn.value) || 42 }));
  exagIn?.addEventListener('input', () => {
    if (exagOut) exagOut.textContent = exagIn.value;
    apply({ enabled: true, exag: Number(exagIn.value) || 1.8 }, { moving: true });
  });
  exagIn?.addEventListener('change', () => apply({ enabled: true, exag: Number(exagIn.value) || 1.8 }));

  presetSel?.addEventListener('change', () => {
    const preset = getMountainPreset(presetSel.value);
    presetSel.value = '';
    if (!preset) return;
    const loaded = readProject(JSON.stringify({
      format: FORMAT,
      version: VERSION,
      poster: {
        title: preset.title,
        subtitle: preset.subtitle,
        autoSubtitle: false,
        size: state.size || 'a3',
        theme: preset.theme || 'ivory',
        lettering: state.lettering || 'didone',
        layout: state.layout || 'classic',
        landscape: state.landscape || false,
        border: true,
        marker: false,
        dpi: state.dpi || 300,
      },
      view: { lat: preset.lat, lon: preset.lon, half: preset.half },
      place: { label: preset.title, country: preset.subtitle, regional: true },
      topo: { ...preset.topo, peaks: preset.peaks },
    }), home.meta);
    applyPreset(loaded);
    sync();
    ensureDem(true);
    say(`Mountain poster loaded: ${preset.title} (${preset.subtitle}).`);
  });

  sync();
  return { sync, ensureDem };
}

function setupOutdoor() {
  const enIn = $('outdoor-enabled'), actSel = $('outdoor-activity');
  const profIn = $('outdoor-profile'), markIn = $('outdoor-markers');
  const seriesSel = $('outdoor-series'), listEl = $('outdoor-checklist'), noteEl = $('outdoor-stats-note');
  if (!enIn) return null;

  const renderChecklist = (o) => {
    if (!listEl) return;
    listEl.replaceChildren();
    const series = o.seriesId ? SUMMIT_SERIES[o.seriesId] : null;
    if (!series) return;
    const done = new Set(o.conquered || []);
    for (const pk of series.peaks) {
      const label = document.createElement('label');
      label.className = 'check';
      const cb = document.createElement('input');
      cb.type = 'checkbox';
      cb.checked = done.has(pk.id) || done.has(pk.name);
      cb.addEventListener('change', () => {
        const cur = validateOutdoor(state.outdoor) || { ...DEFAULT_OUTDOOR, enabled: true };
        const setIds = new Set(cur.conquered || []);
        if (cb.checked) setIds.add(pk.id);
        else { setIds.delete(pk.id); setIds.delete(pk.name); }
        apply({ conquered: [...setIds] });
      });
      const span = document.createElement('span');
      span.textContent = `${pk.name} (${pk.elev} m)`;
      label.append(cb, span);
      listEl.append(label);
    }
  };

  const updateNote = (o) => {
    if (!noteEl) return;
    const metrics = computeOutdoorMetrics(state.travel, state.route, o.activity);
    if (metrics) {
      noteEl.textContent = formatOutdoorStatsLine(metrics);
    } else if (o.seriesId && SUMMIT_SERIES[o.seriesId]) {
      const s = SUMMIT_SERIES[o.seriesId];
      const count = s.peaks.filter((pk) => (o.conquered || []).includes(pk.id) || (o.conquered || []).includes(pk.name)).length;
      noteEl.textContent = `${s.name}: ${count} / ${s.peaks.length} conquered.`;
    } else if (o.enabled) {
      noteEl.textContent = 'Import a GPX/KML/GeoJSON track under Travel Stories to display outdoor metrics & profile.';
    } else {
      noteEl.textContent = '';
    }
  };

  const sync = () => {
    const o = validateOutdoor(state.outdoor) || DEFAULT_OUTDOOR;
    enIn.checked = Boolean(o.enabled);
    actSel.value = o.activity;
    profIn.checked = o.showProfile;
    markIn.checked = o.showMarkers;
    seriesSel.value = o.seriesId || '';
    renderChecklist(o);
    updateNote(o);
  };

  const apply = (patch) => {
    const cur = validateOutdoor(state.outdoor) || { ...DEFAULT_OUTDOOR, enabled: true };
    const next = validateOutdoor({ ...cur, ...patch });
    set({ outdoor: next });
    updateNote(next || DEFAULT_OUTDOOR);
  };

  enIn.addEventListener('change', () => apply({ enabled: enIn.checked }));
  actSel.addEventListener('change', () => apply({ activity: actSel.value }));
  profIn.addEventListener('change', () => apply({ showProfile: profIn.checked }));
  markIn.addEventListener('change', () => apply({ showMarkers: markIn.checked }));
  seriesSel.addEventListener('change', () => {
    apply({ seriesId: seriesSel.value });
    sync();
  });

  sync();
  return { sync, note: () => updateNote(validateOutdoor(state.outdoor) || DEFAULT_OUTDOOR) };
}

/* ---------- city art (P15) ---------- */

/** The frame's centre as the studio measures it, from the map on screen. */
function cityCentre(city) {
  const [cx, cy] = fromLatLon(data.meta.origin, city.lat, city.lon);
  return { cx, cy };
}

/** Put a city frame on the poster, as a preset would: the paper and lettering stay, the rest is backed up. */
function enterCity(city, { title, subtitle, country }) {
  backUp();
  clearPreset();
  stopLoading();
  put = nudged = null;
  Object.assign(state, PLAIN, { city, title, subtitle, autoSubtitle: false, half: Math.max(MIN_HALF, city.radius) });
  aim = { lat: city.lat, lon: city.lon };
  place = { ...aim, label: title, country, regional: true };
  showMap(makeRegionalMap({ lat: city.lat, lon: city.lon, half: state.half })); // no street tiles are fetched
  set({ cx: 0, cy: 0 });
  describe();
  syncInputs();
  placesUi?.refresh(); typoUi?.sync(); topoUi?.sync(); outdoorUi?.sync();
  picker.clear(); picker.show(place);
  $('place').value = $('street').value = $('street-note').textContent = '';
  showBackup('City art opened. Your previous poster is backed up.');
  say(`City art: ${title} ${subtitle}.`.trim());
}

/* ---------- railway posters (P16.1) ---------- */

let baseAsked = false;
/** The coasts under a wide railway; drawn as soon as they arrive. */
function railBase() {
  if (haveBasemap()) return Promise.resolve();
  const first = !baseAsked;
  baseAsked = true;
  return loadBasemap(new URL('maps/basemap.json', BASE)).then(() => {
    if (first && haveBasemap()) { cached = null; schedule(false); }
    baseAsked = haveBasemap();
  });
}

/** Put a journey on the poster and frame it. Short lines get streets; a long one a plain map with coasts. */
async function adoptRail({ rail, route, title, subtitle, landscape, theme, lettering }) {
  const poster = { ...state, ...PLAIN, rail, route, palette: state.palette, hidden: state.hidden, typography: state.typography, landscape: landscape ?? state.landscape, marker: false,
    ...(theme && { theme }), ...(lettering && { lettering }),
    ...(rail.stock && { layout: 'classic' }) }; // the shortest title block: the illustration gets the room
  const box = railBox(rail, route);
  if (!box) throw new RailError('The journey has no places to show.');
  // A poster of the collection carries its own small map: the sheet's canvas stays plain and no tiles are fetched.
  const near = !rail.stock && Math.max(box.w, box.h) <= 30000 ? frameFor(poster, box) : null;
  const view = rail.stock ? { lat: box.lat, lon: box.lon, half: MIN_HALF } : near || frameFor(poster, box, REGIONAL_MAX_HALF);
  if (!view) throw new RailError('The journey is longer than a map can show.');
  let map = null;
  if (near && !homeHolds(view, poster)) map = await loadWorld({ ...view, view: poster });
  else if (!near && !rail.stock) await railBase();
  backUp();
  clearPreset();
  stopLoading();
  put = nudged = null;
  Object.assign(state, poster, { story: null, title, subtitle, autoSubtitle: false, half: view.half });
  aim = { lat: view.lat, lon: view.lon };
  if (!near) {
    place = { ...aim, label: title.slice(0, 300), country: '', regional: true };
    showMap(makeRegionalMap(view));
    set({ cx: 0, cy: 0 });
  } else if (!map) showHome(view.lat, view.lon);
  else {
    place = { ...aim, label: title.slice(0, 300), country: '' };
    showMap({ ...map, type: home.type });
    set({ cx: 0, cy: 0 });
  }
  describe();
  syncInputs();
  placesUi?.refresh(); typoUi?.sync(); topoUi?.sync(); outdoorUi?.sync();
  picker.clear(); picker.show(place);
  $('place').value = $('street').value = $('street-note').textContent = '';
  showBackup('Railway poster ready. Your previous poster is backed up.');
  say(`Railway journey on the poster: ${title}.`);
}

const railApp = {
  rail: () => state.rail,
  adopt: adoptRail,
  update(rail) { const next = validateRail(rail); if (next) set({ rail: next }); },
  fit() {
    const box = state.rail && !state.rail.stock && railBox(state.rail, state.route);
    if (!box || !data) return;
    const view = frameFor(state, box, data.meta.regional ? REGIONAL_MAX_HALF : undefined);
    if (!view) return say('The journey is too long for this map. Open it again to get the wide map.');
    const [cx, cy] = fromLatLon(data.meta.origin, view.lat, view.lon);
    set({ cx, cy, half: view.half }, { moving: true });
    say('The whole journey is in the frame.');
  },
  remove() { set({ rail: null, route: null }); say('Railway journey removed.'); $('rail-open-santa-claus').focus(); },
  say,
};

/* ---------- P20-B: Intercity Journey ---------- */

async function adoptJourney({ journey, route, title, subtitle, landscape, theme, lettering }) {
  const poster = { ...state, ...PLAIN, journey, route, palette: state.palette, hidden: state.hidden, typography: state.typography, landscape: landscape ?? state.landscape, marker: false,
    ...(theme && { theme }), ...(lettering && { lettering }) };
  const box = journeyBox(journey, route);
  if (!box) throw new JourneyError('The journey has no places to show.');
  const near = Math.max(box.w, box.h) <= 30000 ? frameFor(poster, box) : null;
  const view = near || frameFor(poster, box, REGIONAL_MAX_HALF);
  if (!view) throw new JourneyError('The journey is longer than a map can show.');
  let map = null;
  if (near && !homeHolds(view, poster)) map = await loadWorld({ ...view, view: poster });
  else if (!near) await railBase();
  backUp();
  clearPreset();
  stopLoading();
  put = nudged = null;
  Object.assign(state, poster, { story: null, title, subtitle, autoSubtitle: false, half: view.half });
  aim = { lat: view.lat, lon: view.lon };
  if (!near) {
    place = { ...aim, label: title.slice(0, 300), country: '', regional: true };
    showMap(makeRegionalMap(view));
    set({ cx: 0, cy: 0 });
  } else if (!map) showHome(view.lat, view.lon);
  else {
    place = { ...aim, label: title.slice(0, 300), country: '' };
    showMap({ ...map, type: home.type });
    set({ cx: 0, cy: 0 });
  }
  describe();
  syncInputs();
  placesUi?.refresh(); typoUi?.sync(); topoUi?.sync(); outdoorUi?.sync(); journeyUi?.sync(); vintageUi?.sync();
  picker.clear(); picker.show(place);
  $('place').value = $('street').value = $('street-note').textContent = '';
  showBackup('Intercity journey ready. Your previous poster is backed up.');
  say(`Intercity journey on the poster: ${title}.`);
}

const journeyApp = {
  journey: () => state.journey,
  adopt: adoptJourney,
  update(journey) { const next = validateJourney(journey); if (next) set({ journey: next }); },
  fit() {
    const box = state.journey && journeyBox(state.journey, state.route);
    if (!box || !data) return;
    const view = frameFor(state, box, data.meta.regional ? REGIONAL_MAX_HALF : undefined);
    if (!view) return say('The journey is too long for this map. Open it again to get the wide map.');
    const [cx, cy] = fromLatLon(data.meta.origin, view.lat, view.lon);
    set({ cx, cy, half: view.half }, { moving: true });
    say('The whole journey is in the frame.');
  },
  remove() { set({ journey: null, route: null }); say('Intercity journey removed.'); },
  say,
};

/* ---------- P20-A: Vintage Destination ---------- */

function adoptVintage({ vintage, title, subtitle, landscape, theme, lettering }) {
  const poster = { ...state, ...PLAIN, vintage, palette: state.palette, hidden: state.hidden, typography: state.typography, landscape: landscape ?? state.landscape, marker: false,
    ...(theme && { theme }), ...(lettering && { lettering }) };
  backUp();
  clearPreset();
  stopLoading();
  put = nudged = null;
  Object.assign(state, poster, { story: null, title, subtitle, autoSubtitle: false });
  // Vintage posters draw their own scene; no map tiles needed
  place = { lat: vintage.lat, lon: vintage.lon, label: title.slice(0, 300), country: vintage.country || '', regional: true };
  aim = { lat: vintage.lat, lon: vintage.lon };
  showMap(makeRegionalMap({ lat: vintage.lat, lon: vintage.lon, half: MIN_HALF }));
  set({ cx: 0, cy: 0 });
  describe();
  syncInputs();
  placesUi?.refresh(); typoUi?.sync(); journeyUi?.sync(); vintageUi?.sync();
  picker.clear(); picker.show(place);
  showBackup('Vintage poster ready. Your previous poster is backed up.');
  say(`Vintage poster on the sheet: ${title}.`);
}

const vintageApp = {
  vintage: () => state.vintage,
  adopt: adoptVintage,
  update(vintage) { const next = validateVintage(vintage); if (next) set({ vintage: next }); },
  remove() { set({ vintage: null }); say('Vintage poster removed.'); },
  say,
};

function adoptCoachAtlas({ coachAtlas, title, subtitle, landscape, theme, lettering }) {
  const poster = { ...state, ...PLAIN, coachAtlas, palette: state.palette, hidden: state.hidden, typography: state.typography, landscape: landscape ?? state.landscape, marker: false,
    ...(theme && { theme }), ...(lettering && { lettering }) };
  backUp();
  clearPreset();
  stopLoading();
  put = nudged = null;
  Object.assign(state, poster, { story: null, title, subtitle, autoSubtitle: false });
  // Coach atlas draws its own full-network map; no street tiles needed.
  // Centre on Finland and use regional (wide) framing.
  const bounds = coachAtlasBounds(coachAtlas);
  const centre = bounds ? { lat: bounds.lat, lon: bounds.lon } : { lat: 64.0, lon: 26.0 };
  place = { lat: centre.lat, lon: centre.lon, label: title.slice(0, 300), country: 'Finland', regional: true };
  aim = { lat: centre.lat, lon: centre.lon };
  showMap(makeRegionalMap({ lat: centre.lat, lon: centre.lon, half: REGIONAL_MAX_HALF }));
  set({ cx: 0, cy: 0 });
  describe();
  syncInputs();
  placesUi?.refresh(); typoUi?.sync(); journeyUi?.sync(); vintageUi?.sync();
  picker.clear(); picker.show(place);
  showBackup('Coach atlas ready. Your previous poster is backed up.');
  say(`Coach atlas on the sheet: ${title}.`);
}

async function openCoachAtlasPreset(preset, { landscape, wall, save }) {
  try {
    say(`Loading ${preset.title}…`);
    const index = await loadCoachAtlasIndex();
    const version = index.latest;
    if (!version) throw new CoachAtlasError('No coach atlas version available.');
    const coachAtlas = await loadCoachAtlas(version);
    if (!coachAtlas) throw new CoachAtlasError('Coach atlas data is damaged.');
    const orient = landscape === 'landscape' ? true : landscape === 'portrait' ? false : Boolean(preset.landscape);
    adoptCoachAtlas({
      coachAtlas,
      title: preset.title,
      subtitle: preset.subtitle,
      theme: preset.theme,
      lettering: preset.lettering,
      landscape: orient,
    });
    syncInputs(); typoUi?.sync();
    if (save) { myStudio.saveNew().then(() => $('my-studio-open').click()); }
    else if (wall) $('print-studio').click();
  } catch (err) {
    console.warn('Coach atlas preset failed:', err);
    say('That coach atlas could not be loaded. Your poster is unchanged.');
  }
}

const coachAtlasApp = {
  coachAtlas: () => state.coachAtlas,
  adopt: adoptCoachAtlas,
  update(coachAtlas) { const next = validateCoachAtlas(coachAtlas); if (next) set({ coachAtlas: next }); },
  remove() { set({ coachAtlas: null }); say('Coach atlas removed.'); },
  say,
};

const cityApp = {
  city: () => state.city,
  update(patch, options) {
    if (!state.city) return;
    const next = validateCity({ ...state.city, ...patch });
    if (next) set({ city: next }, options);
  },
  enter: enterCity,
  leave() {
    const { lat, lon } = state.city;
    state.city = null;
    place = { lat, lon, label: state.title, country: '' };
    goLive(place, lat, lon);
    syncInputs();
    say('Back to the street map of this place.');
  },
  centre: () => centre(),
  say,
  redraw() { syncOutputs(); schedule(false); },
};

/* ---------- Transit Poster Studio: My Line (P17) ---------- */

/** Put a line on the poster. It draws its own map from its own data, so no tiles are asked for. */
function adoptLine(line, { landscape }) {
  const was = state.line, at = lineCentre(line), view = { ...at, half: MIN_HALF };
  const neat = (s, max) => [...simplify(home.type, s)].slice(0, max).join('').trim();
  // Words typed by hand stay when only the stops or the direction change; another line gets its own.
  const same = was && was.city === line.city && was.route === line.route;
  const title = same && state.title !== neat(autoTitle(was), 40) ? state.title : neat(autoTitle(line), 40);
  const subtitle = same && state.subtitle !== neat(lineSubtitle(was), 60) ? state.subtitle : neat(lineSubtitle(line), 60);
  backUp();
  clearPreset();
  stopLoading();
  put = nudged = null;
  Object.assign(state, PLAIN, {
    line, palette: state.palette, hidden: state.hidden, typography: state.typography, story: null, marker: false,
    landscape, layout: was ? state.layout : 'classic', title, subtitle, autoSubtitle: false, half: view.half,
  });
  aim = at;
  place = { ...at, label: title.slice(0, 300), country: '', regional: true };
  showMap(makeRegionalMap(view));
  set({ cx: 0, cy: 0 });
  describe();
  syncInputs();
  placesUi?.refresh(); typoUi?.sync(); topoUi?.sync(); outdoorUi?.sync();
  picker.clear(); picker.show(place);
  $('place').value = $('street').value = $('street-note').textContent = '';
  showBackup('My Line poster ready. Your previous poster is backed up.');
  say(`${lineSummary(line)}.`);
}

const lineApp = {
  line: () => state.line,
  began: () => study.started('studio'),
  adopt: adoptLine,
  update(line) {
    if (!line || !state.line) return;
    // words that were not typed over follow the poster: a collection's network poster is headed by its city
    const neat = (s, max) => [...simplify(home.type, s)].slice(0, max).join('').trim();
    const words = {};
    if (state.title === neat(autoTitle(state.line), 40)) words.title = neat(autoTitle(line), 40);
    if (state.subtitle === neat(lineSubtitle(state.line), 60)) words.subtitle = neat(lineSubtitle(line), 60);
    set({ line, ...words });
    if (words.title !== undefined) $('title').value = state.title;
    if (words.subtitle !== undefined) $('subtitle').value = state.subtitle;
  },
  words(patch) { set(patch.subtitle === undefined ? patch : { ...patch, autoSubtitle: false }); $('title').value = state.title; $('subtitle').value = state.subtitle; },
  remove() {
    backUp();
    clearPreset();
    goHome();
    showBackup('My Line removed. Your previous poster is backed up.');
    say('My Line removed. This is the Warsaw street poster again.');
  },
  landscape: () => Boolean(state.landscape),
  setLandscape(value) { setFormat({ landscape: value }); },
  preview() { $('print-studio').click(); },
  myStudio() { $('my-studio-open').click(); },
  say,
};

async function adoptHistNet({ histNet, title, subtitle, theme, lettering, landscape }) {
  const at = histNetCentre(histNet), view = { ...at, half: MIN_HALF };
  const neat = (s, max) => [...simplify(home.type, s)].slice(0, max).join('').trim();
  backUp();
  clearPreset();
  stopLoading();
  put = nudged = null;
  Object.assign(state, PLAIN, {
    histNet, palette: null, hidden: [], typography: null, story: null, marker: false,
    theme: theme && Object.hasOwn(THEMES, theme) ? theme : state.theme,
    lettering: lettering && Object.hasOwn(LETTERING, lettering) ? lettering : state.lettering,
    layout: 'classic', size: 'a3', border: true,
    landscape: Boolean(landscape),
    title: neat(title || histNet.city, 40),
    subtitle: neat(subtitle || String(histNet.year), 60),
    autoSubtitle: false,
    half: view.half,
  });
  aim = at;
  place = { ...at, label: state.title.slice(0, 300), country: histNet.country || '', regional: true };
  showMap(makeRegionalMap(view));
  set({ cx: 0, cy: 0 });
  describe();
  syncInputs();
  placesUi?.refresh(); typoUi?.sync(); topoUi?.sync(); outdoorUi?.sync();
  picker.clear(); picker.show(place);
  $('place').value = $('street').value = $('street-note').textContent = '';
  showBackup('Historical network poster ready. Your previous poster is backed up.');
  say(`${histNetSummary(histNet)}.`);
}

const p19App = {
  histNet: () => state.histNet,
  updateNet(histNet) { const next = validateHistNet(histNet); if (next) set({ histNet: next }); },
  adoptNet: adoptHistNet,
  adoptRail,
  removeNet() {
    backUp();
    clearPreset();
    goHome();
    showBackup('Historical network removed. Your previous poster is backed up.');
    say('Historical network removed.');
  },
  landscape: () => Boolean(state.landscape),
  setLandscape(value) { setFormat({ landscape: value }); },
  preview() { $('print-studio').click(); },
  myStudio() { $('my-studio-open').click(); },
  say,
};

/** Open a P19 preset from the gallery or URL (?p19=<id>). */
async function openP19Preset(preset, { landscape, wall, save }) {
  try {
    say(`Opening ${preset.title}…`);
    const r = await fetch(new URL(preset.file, BASE));
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const d = await r.json();
    const orient = landscape === 'landscape' ? true : landscape === 'portrait' ? false : Boolean(d.landscape);
    if (d.histNet) {
      await adoptHistNet({ histNet: validateHistNet(d.histNet, { strict: true }), title: d.title, subtitle: d.subtitle, theme: preset.theme, lettering: preset.lettering, landscape: orient });
    } else {
      await adoptRail({ rail: validateRail(d.rail, { strict: true }), route: validateRoute(d.route, { strict: true }), title: d.title, subtitle: d.subtitle, theme: preset.theme, lettering: preset.lettering, landscape: orient });
    }
    syncInputs(); typoUi?.sync();
    if (save) { await myStudio.saveNew(); $('my-studio-open').click(); }
    else if (wall) $('print-studio').click();
  } catch (err) {
    console.warn('P19 preset failed:', err);
    say('That historical poster could not be loaded. Your poster is unchanged.');
  }
}

/** P20-B: open an intercity journey preset from the gallery. */
async function openJourneyPreset(preset, { landscape, wall, save }) {
  try {
    say(`Opening ${preset.title}…`);
    const r = await fetch(new URL(preset.file, BASE));
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    const d = await r.json();
    const orient = landscape === 'landscape' ? true : landscape === 'portrait' ? false : Boolean(preset.landscape);
    const journey = validateJourney(d, { strict: true });
    if (!journey) throw new JourneyError('Damaged journey data.');
    const route = d.route ? validateRoute(d.route, { strict: true }) : null;
    await adoptJourney({
      journey,
      route,
      title: d.title || preset.title,
      subtitle: d.subtitle || preset.subtitle,
      theme: preset.theme,
      lettering: preset.lettering,
      landscape: orient,
    });
    syncInputs(); typoUi?.sync(); journeyUi?.sync();
    if (save) { await myStudio.saveNew(); $('my-studio-open').click(); }
    else if (wall) $('print-studio').click();
  } catch (err) {
    console.warn('Journey preset failed:', err);
    say('That journey could not be loaded. Your poster is unchanged.');
  }
}

/** P20-A: open a vintage destination preset from the gallery. */
function openVintagePreset(preset, { landscape, wall, save }) {
  try {
    say(`Opening ${preset.title}…`);
    const vintage = validateVintage(preset, { strict: true });
    if (!vintage) throw new Error('Unknown vintage preset.');
    const orient = landscape === 'landscape' ? true : landscape === 'portrait' ? false : Boolean(preset.landscape);
    adoptVintage({
      vintage,
      title: preset.title,
      subtitle: preset.subtitle,
      theme: preset.theme,
      lettering: preset.lettering,
      landscape: orient,
    });
    syncInputs(); typoUi?.sync(); vintageUi?.sync();
    if (save) { myStudio.saveNew().then(() => $('my-studio-open').click()); }
    else if (wall) $('print-studio').click();
  } catch (err) {
    console.warn('Vintage preset failed:', err);
    say('That vintage poster could not be loaded. Your poster is unchanged.');
  }
}

/** A ready-made line poster of the gallery: made from the current library, over a backed-up poster. */
async function openLinePreset(preset, { landscape, wall, save }) {
  try {
    say('Reading the transit library…');
    const { line } = await presetLine(preset, library);
    adoptLine(line, { landscape });
    study.started('gallery');
    const neat = (s, max) => [...simplify(home.type, s)].slice(0, max).join('').trim();
    Object.assign(state, { theme: preset.theme, lettering: preset.lettering, layout: 'classic', size: 'a3', border: true, palette: null, hidden: [], typography: null, title: neat(autoTitle(line), 40), subtitle: neat(lineSubtitle(line), 60) });
    set({});
    syncInputs(); typoUi?.sync();
    showBackup('My Line poster from the gallery. Your previous poster is backed up.');
    say(`${lineSummary(line)}.`);
    if (save) { await myStudio.saveNew(); $('my-studio-open').click(); }
    else if (wall) $('print-studio').click();
  } catch (err) {
    console.warn('Line preset failed:', err);
    say('That line poster could not be made. Check your connection and try again. Your poster is unchanged.');
  }
}

async function start() {
  const offerRetry = (text) => {
    $('loading').replaceChildren(`${text} `, button('Try again', () => location.reload()));
  };
  const slow = setTimeout(offerRetry, 15000, 'Still loading. The connection may be slow.');
  try {
    home = await loadData(BASE);
  } catch (err) {
    console.error(err);
    offerRetry('The studio could not be loaded.');
    return;
  } finally {
    clearTimeout(slow);
  }
  buildControls(); setupStyle();
  const tabId = getTabId();
  const pendingTabSnap = readTabSnapshot(tabId);
  let restoredTabProject = null;
  if (pendingTabSnap) {
    try { restoredTabProject = readProject(pendingTabSnap.projectJson, home.meta); } catch { restoredTabProject = null; }
  }
  const hadDraft = hasDraft();
  const saved = restore();
  aim = { lat: saved.lat, lon: saved.lon };
  state = restoredTabProject
    ? withXY({ ...DEFAULTS, ...restoredTabProject.poster, lat: restoredTabProject.view.lat, lon: restoredTabProject.view.lon, half: restoredTabProject.view.half })
    : withXY(saved);
  if (restoredTabProject) place = restoredTabProject.place;
  // Resolve coach atlas reference from restored session/project
  if (state.coachAtlas?._ref) {
    const ref = state.coachAtlas;
    state.coachAtlas = null;
    loadCoachAtlas(ref.version).then((full) => {
      if (full && !full._ref) { set({ coachAtlas: full }); say(`Coach atlas restored: ${full.stats?.totalRoutes ?? '?'} routes.`); }
    }).catch((err) => console.warn('Coach atlas restore failed:', err));
  }
  const transitId = new URLSearchParams(location.search).get('transit');
  const transitEntry = !restoredTabProject && transitId && TRANSIT_PRESETS.find((p) => p.id === transitId);
  const query = new URLSearchParams(location.search);
  const lineEntry = !restoredTabProject && !transitEntry && [...LINE_PRESETS, ...SERIES_PRESETS].find((p) => p.id === query.get('line'));
  const p19Entry = !restoredTabProject && !transitEntry && !lineEntry && P19_PRESETS.find((p) => p.id === query.get('p19'));
  const journeyEntry = !restoredTabProject && !transitEntry && !lineEntry && !p19Entry && JOURNEY_PRESETS.find((p) => p.id === query.get('journey'));
  const vintageEntry = !restoredTabProject && !transitEntry && !lineEntry && !p19Entry && !journeyEntry && VINTAGE_PRESETS.find((p) => p.id === query.get('vintage'));
  const coachAtlasEntry = !restoredTabProject && !transitEntry && !lineEntry && !p19Entry && !journeyEntry && !vintageEntry && COACH_ATLAS_PRESETS.find((p) => p.id === query.get('coach-atlas'));
  const cityEntry = !restoredTabProject && !transitEntry && !lineEntry && !p19Entry && !journeyEntry && !vintageEntry && !coachAtlasEntry && PRESETS.find(p=>p.id === query.get('city'));
  const preset = !cityEntry && !restoredTabProject && !transitEntry && !lineEntry && !p19Entry && !journeyEntry && !vintageEntry && !coachAtlasEntry && readPreset();
  if (preset) showPresetBanner(preset);
  syncInputs();
  markDistrict();
  setupControls(); setupStories(); placesUi = setupPlaces(); setupMemoryTemplates(placesUi); typoUi = setupTypography(); topoUi = setupTopo(); outdoorUi = setupOutdoor(); cityUi = setupCity(cityApp); railUi = setupRail(railApp); lineUi = setupLine(lineApp); p19Ui = setupP19(p19App); journeyUi = setupJourney(journeyApp); vintageUi = setupVintage(vintageApp); setupRoute(); setupTransit(); setupFraming(); setupStreets(); setupProjects(); setupExport(); setupPrintStudio();
  // Coach atlas: single preset, wire button directly
  $('coach-atlas-open-finland')?.addEventListener('click', () => {
    const preset = COACH_ATLAS_PRESETS.find((p) => p.id === 'coach-atlas-finland');
    if (preset) openCoachAtlasPreset(preset, {});
  });
  $('coach-atlas-remove')?.addEventListener('click', () => {
    set({ coachAtlas: null });
    const note = $('coach-atlas-note');
    if (note) note.textContent = 'Coach atlas removed.';
    say('Coach atlas removed.');
  });
  myStudio = mountMyStudio({
    getCurrentProject: () => ({
      projectJson: projectText(state, ...centre(), place),
      name: `${state.title || 'Poster'}${state.subtitle ? ` — ${state.subtitle}` : ''}`,
      place: place?.label || 'Warsaw',
    }),
    getThumbnail: () => {
      if (!data) return null;
      const { w, h } = layout(state);
      const maxPx = 320, sc = Math.min(maxPx / w, maxPx / h);
      const c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * sc));
      c.height = Math.max(1, Math.round(h * sc));
      // A city model is slow to draw again; the screen already shows it.
      if (state.city && canvas.width) c.getContext('2d', { alpha: false }).drawImage(canvas, 0, 0, c.width, c.height);
      else draw(canvasPen(c.getContext('2d', { alpha: false }), sc), state, data);
      return c.toDataURL('image/webp', 0.78);
    },
    applyProject: (json) => {
      const loaded = readProject(json, home.meta);
      applyPreset(loaded);
    },
    validateProject: (text) => readProject(text, home.meta),
    download,
    onStatus: (msg) => say(msg),
  });
  // Resume identity belongs only to the same tab and a matching draft.
  if (!restoredTabProject && !lineEntry && !p19Entry && !journeyEntry && !vintageEntry && !coachAtlasEntry) {
    try {
      const resume = JSON.parse(sessionStorage.getItem(STORE))?.studioMeta;
      if (typeof resume?.id === 'string' && Number.isInteger(resume.rev)) await myStudio.resumeProject(resume);
    } catch { /* Private mode and legacy drafts can still be edited. */ }
  }
  if (pendingTabSnap && restoredTabProject) {
    await myStudio.resumeProject(pendingTabSnap.meta);
    clearTabSnapshot(tabId);
    say(`Updated smoothly. Restored “${state.title}”.`);
  }
  collections(home, download, () => ({ text: projectText(state, ...centre(), place), map: data }));
  picker = mountWorldPicker($('picker'), choosePlace);
  const cleanURL = () => history.replaceState(null, '', local('./?edit=1'));
  if (cityEntry || transitEntry) {
    // Capture the previous tab's actual map origin for Undo before replacing a draft.
    if (!place) data = home;
    if (hadDraft) {
      try {
        sessionStorage.setItem(STORE + ':previous', projectText(state, saved.lat, saved.lon, place));
      } catch { /* Undo still works in memory when storage is unavailable. */ }
    }
    if (cityEntry) {
      const p = cityEntry;
      const loaded = readProject(JSON.stringify({ format: FORMAT, version: VERSION, poster: p, view: p,
        place: { label: p.city, country: p.country } }), home.meta);
      applyPreset(loaded);
      cleanURL();
    } else try {
      const resp = await fetch(new URL(transitEntry.file, BASE));
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const loaded = readProject(await resp.text(), home.meta);
      cleanURL();
      applyPreset(loaded);
      say('');
    } catch (err) {
      console.warn('Transit preset failed:', err);
      if (place?.regional) {
        showMap(makeRegionalMap(saved));
        set({ cx: 0, cy: 0 });
        describe();
      } else if (place) { picker.show(place); goLive(place, saved.lat, saved.lon); }
      else { showMap(home); set({}); }
      say('That transit poster could not be loaded. Your poster is unchanged.');
    }
  } else if (place?.regional) { showMap(makeRegionalMap({ lat: restoredTabProject ? restoredTabProject.view.lat : saved.lat, lon: restoredTabProject ? restoredTabProject.view.lon : saved.lon, half: restoredTabProject ? restoredTabProject.view.half : saved.half })); set({ cx: 0, cy: 0 }); describe(); } // the frame's centre is the new map's origin
  else if (place) { picker.show(place); goLive(place, restoredTabProject ? restoredTabProject.view.lat : saved.lat, restoredTabProject ? restoredTabProject.view.lon : saved.lon); } else { showMap(home); set({}); }
  if (lineEntry) {
    cleanURL(); // a reload keeps the poster as edited, not the preset anew
    await openLinePreset(lineEntry, { landscape: query.get('o') === 'landscape', wall: query.has('wall'), save: query.has('save') });
  }
  if (p19Entry) {
    cleanURL();
    await openP19Preset(p19Entry, { landscape: query.get('o'), wall: query.has('wall'), save: query.has('save') });
  }
  if (journeyEntry) {
    cleanURL();
    await openJourneyPreset(journeyEntry, { landscape: query.get('o'), wall: query.has('wall'), save: query.has('save') });
  }
  if (vintageEntry) {
    cleanURL();
    openVintagePreset(vintageEntry, { landscape: query.get('o'), wall: query.has('wall'), save: query.has('save') });
  }
  if (coachAtlasEntry) {
    cleanURL();
    await openCoachAtlasPreset(coachAtlasEntry, { landscape: query.get('o'), wall: query.has('wall'), save: query.has('save') });
  }
  if (!cityEntry && !restoredTabProject && !transitEntry && !lineEntry && !p19Entry && !journeyEntry && !vintageEntry && !coachAtlasEntry && !preset) {
    let hasLocal = false;
    try { hasLocal = Boolean(localStorage.getItem(STORE)); } catch { hasLocal = false; }
    if (!hasLocal) {
      const last = await myStudio.restoreLastSession();
      if (last?.projectJson) {
        try {
          const loaded = readProject(last.projectJson, home.meta);
          applyPreset(loaded);
          await myStudio.resumeProject({ id: last.projectId, name: last.name, rev: last.rev });
          say(`Restored last session: “${last.name || state.title}”.`);
        } catch { /* ignore damaged session */ }
      }
    }
  }
  if (!hadDraft && (cityEntry || transitEntry)) dropUndo();
  if (query.has('collection') || query.has('studio') || query.has('search')) cleanURL();
  workspace = mountWorkspace({
    query, current: () => state, save: () => myStudio.saveCurrent(), drawMinis,
    previous: () => {
      try { return sessionStorage.getItem(STORE + ':previous'); } catch { return null; }
    },
    recover: text => {
      try { applyPreset(readProject(text, home.meta)); }
      catch { say('This draft could not be opened. Try a saved project in My Studio.'); }
    },
    imported: () => Boolean(transitCatalog),
    routes: routes => {
      const transit = validateTransit({ ...state.transit, routes }, { strict: true });
      set({ transit });
      return transit.routes;
    },
  });
  new ResizeObserver(() => { if (data) schedule(false); }).observe($('wall'));
  // The packaged city frames are in the offline cache anyway; with them in memory, saved city posters
  // draw at once wherever they are shown (My Studio, mockups, collections).
  setTimeout(() => { if (!navigator.onLine) return; for (const id of Object.keys(CITY_FRAMES)) loadPackaged(id).catch(() => {}); }, 1500);
  $('panel').inert = false;
  $('studio').removeAttribute('aria-busy');
  window.addEventListener('pagehide', () => save(true));
  setupOffline();
}
start();
