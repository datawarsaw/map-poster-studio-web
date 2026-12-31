// SPDX-License-Identifier: MIT
// Project files: a poster's settings as versioned JSON, to reopen or move to another device.
// A file holds only what is listed in projectText(): no map data, searches or device details.
// A personal story (marker position, date, dedication) and a travel route (its line) are in it only if the poster has them,
// and so are its own colours and hidden map layers (style).
import { SIZES, validCustom, THEMES, LETTERING, LAYOUTS, MIN_HALF, LIVE_MAX_HALF, REGIONAL_MAX_HALF, clampView, fromLatLon } from './scene.js';
import { validateStory, serializeStory } from './story.js';
import { validatePlaces, serializePlaces } from './places.js';
import { validateRoute } from './route.js';
import { validateTravel, serializeTravel } from './travel-story.js';
import { validateTypography, serializeTypography } from './typography.js';
import { validateTopo, serializeTopo } from './topo.js';
import { validateOutdoor, serializeOutdoor } from './outdoor.js';
import { validateTransit } from './transit.js';
import { validateStyle, serializeStyle } from './style.js';
import { validateCity } from './city-scene.js';
import { validateRail } from './rail.js';
import { validateLine } from './line.js';
import { validateHistNet } from './history-network.js';
import { validateJourney } from './journey.js';
import { validateVintage } from './vintage.js';
import { validateCoachAtlas, serializeCoachAtlas } from './coach-atlas.js';

export const FORMAT = 'map-poster-studio-project';
export const VERSION = 1; // raise only when older studios would misread a file; optional additions keep it
export const MAX_BYTES = 2097152; // room for the buildings of a city frame (kept compact, on one line)
const TEXT = { title: 40, subtitle: 60 }, FLAGS = ['landscape', 'border', 'marker'];
const CHOICES = { layout: LAYOUTS, lettering: LETTERING, theme: THEMES, size: SIZES };

/** Thrown with a message meant for people. */
export class ProjectError extends Error { name = 'ProjectError'; }
const bad = (why) => { throw new ProjectError(why); };
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const tidy = (s) => s.replace(/\p{Cc}+/gu, ' ');

/** state: the studio's settings; lat, lon: the centre of the frame; place: the live place, null for Warsaw.
 *  Where the place itself was found is left out on purpose: the frame may have been moved away from a home address. */
export function projectText(state, lat, lon, place) {
  const pick = (keys) => Object.fromEntries(keys.map((k) => [k, state[k]]));
  const story = serializeStory(state.story), places = serializePlaces(state.places), travel = serializeTravel(state.travel), typography = serializeTypography(state.typography), topo = serializeTopo(state.topo), outdoor = serializeOutdoor(state.outdoor), route = validateRoute(state.route), transit = validateTransit(state.transit), style = serializeStyle(state);
  const rail = validateRail(state.rail);
  const line = validateLine(state.line);
  const histNet = validateHistNet(state.histNet);
  const journey = validateJourney(state.journey);
  const vintage = validateVintage(state.vintage);
  const coachAtlas = serializeCoachAtlas(state.coachAtlas);
  const city = validateCity(state.city), own = city?.data.own; // building data goes in on one line, not indented
  const text = JSON.stringify({
    format: FORMAT,
    version: VERSION,
    poster: { ...pick(['title', 'subtitle']), autoSubtitle: state.autoSubtitle, ...pick([...Object.keys(CHOICES), ...FLAGS, 'dpi']), ...(state.size === 'custom' && { custom: validCustom(state.custom) }) },
    view: { lat, lon, half: state.half },
    place: place && {
      label: place.label.slice(0, 300),
      country: place.country.slice(0, 300),
      ...(place.regional && { regional: true }),
    },
    ...(story && { story }),
    ...(places && { places }),
    ...(travel && { travel }),
    ...(typography && { typography }),
    ...(topo && { topo }),
    ...(outdoor && { outdoor }),
    ...(route && { route }),
    ...(transit && { transit }),
    ...(style && { style }),
    ...(rail && { rail }),
    ...(line && { line }),
    ...(histNet && { histNet }),
    ...(journey && { journey }),
    ...(vintage && { vintage }),
    ...(coachAtlas && { coachAtlas }),
    ...(city && { city: own ? { ...city, data: { own: '__city_data__' } } : city }),
  }, null, 2);
  return `${own ? text.replace('"__city_data__"', () => JSON.stringify(own)) : text}\n`;
}

/** Check a whole file before anything is changed. home: the packaged map's meta.
 *  Returns { poster, view, place }, or throws a ProjectError. poster.route is there only if the file has a route,
 *  poster.palette and poster.hidden only if it has a style. */
export function readProject(text, home) {
  let file;
  try { file = JSON.parse(text.replace(/^\uFEFF/, '')); } catch { bad('It is not a project file, or it is damaged.'); }
  if (!isObject(file) || file.format !== FORMAT) bad('It is not a Cartographication project.');
  if (!Number.isInteger(file.version) || file.version < 1) bad('Its version number is missing or damaged.');
  if (file.version > VERSION) bad('It was made by a newer version of the studio. Reload this page to update, then try again.');
  const { poster: p, view: v, place: where = null } = file;
  if (!isObject(p) || !isObject(v)) bad('Part of the project is missing.');

  const poster = {};
  for (const [k, max] of Object.entries(TEXT)) {
    if (typeof p[k] !== 'string' || [...p[k]].length > max) bad(`Its ${k} is missing or longer than ${max} characters.`);
    poster[k] = tidy(p[k]);
  }
  for (const [k, options] of Object.entries(CHOICES)) {
    // Posters from before there was a choice of layout were all Classic.
    const value = k === 'layout' && !Object.hasOwn(p, k) ? 'classic' : p[k];
    if (typeof value !== 'string' || !Object.hasOwn(options, value)) bad(`Its ${k} is not one this studio has.`);
    poster[k] = value;
  }
  if (poster.size === 'custom') {
    poster.custom = validCustom(p.custom);
    if (!poster.custom) bad('Its custom paper size is not one this studio can make.');
  }
  for (const k of FLAGS) {
    if (typeof p[k] !== 'boolean') bad(`Its ${k} setting is damaged.`);
    poster[k] = p[k];
  }
  if (![150, 300].includes(p.dpi)) bad('Its PNG resolution is not one this studio has.');
  poster.dpi = p.dpi;
  poster.autoSubtitle = p.autoSubtitle === true;

  let story = null;
  if (Object.hasOwn(file, 'story') && file.story !== null) {
    try { story = validateStory(file.story, { strict: true }); } catch (err) { bad(err.message); }
  }
  poster.story = story;
  if (Object.hasOwn(file, 'places') && file.places !== null) {
    try { poster.places = validatePlaces(file.places, { strict: true }); } catch (err) { bad(err.message); }
  }
  if (Object.hasOwn(file, 'route') && file.route !== null) {
    try { poster.route = validateRoute(file.route, { strict: true }); } catch (err) { bad(err.message); }
  }
  if (Object.hasOwn(file, 'travel') && file.travel !== null) {
    try { poster.travel = validateTravel(file.travel, { strict: true }); } catch (err) { bad(err.message); }
  }
  if (Object.hasOwn(file, 'typography') && file.typography !== null) {
    try { poster.typography = validateTypography(file.typography, { strict: true }); } catch (err) { bad(err.message); }
  }
  if (Object.hasOwn(file, 'topo') && file.topo !== null) {
    try { poster.topo = validateTopo(file.topo, { strict: true }); } catch (err) { bad(err.message); }
  }
  if (Object.hasOwn(file, 'outdoor') && file.outdoor !== null) {
    try { poster.outdoor = validateOutdoor(file.outdoor, { strict: true }); } catch (err) { bad(err.message); }
  }
  if (Object.hasOwn(file, 'transit') && file.transit !== null) {
    try { poster.transit = validateTransit(file.transit, { strict: true }); } catch (err) { bad(err.message); }
  }
  if (Object.hasOwn(file, 'style') && file.style !== null) {
    try { Object.assign(poster, validateStyle(file.style, { strict: true })); } catch (err) { bad(err.message); }
  }

  if (Object.hasOwn(file, 'rail') && file.rail !== null) {
    try { poster.rail = validateRail(file.rail, { strict: true }); } catch (err) { bad(err.message); }
  }

  if (Object.hasOwn(file, 'line') && file.line !== null) {
    try { poster.line = validateLine(file.line, { strict: true }); } catch (err) { bad(err.message); }
  }

  if (Object.hasOwn(file, 'histNet') && file.histNet !== null) {
    try { poster.histNet = validateHistNet(file.histNet, { strict: true }); } catch (err) { bad(err.message); }
  }

  if (Object.hasOwn(file, 'journey') && file.journey !== null) {
    try { poster.journey = validateJourney(file.journey, { strict: true }); } catch (err) { bad(err.message); }
  }

  if (Object.hasOwn(file, 'vintage') && file.vintage !== null) {
    try { poster.vintage = validateVintage(file.vintage, { strict: true }); } catch (err) { bad(err.message); }
  }

  if (Object.hasOwn(file, 'coachAtlas') && file.coachAtlas !== null) {
    try { poster.coachAtlas = validateCoachAtlas(file.coachAtlas, { strict: true }); } catch (err) { bad(err.message); }
  }
  if (Object.hasOwn(file, 'city') && file.city !== null) {
    try { poster.city = validateCity(file.city, { strict: true }); } catch (err) { bad(err.message); }
  }

  if (![v.lat, v.lon, v.half].every(Number.isFinite) || Math.abs(v.lat) > 90 || Math.abs(v.lon) > 180) bad('Its map position is damaged.');
  const view = { lat: v.lat, lon: v.lon, half: v.half };
  if (where === null) {
    // The packaged map must hold the whole frame, or another part of Warsaw would be shown in its place.
    const [cx, cy] = fromLatLon(home.origin, v.lat, v.lon), fit = clampView({ ...poster, cx, cy, half: v.half }, home);
    if (Math.hypot(fit.cx - cx, fit.cy - cy) > 1 || Math.abs(fit.half - v.half) > 1) bad('Its frame lies outside the map of Warsaw.');
    return { poster, view, place: null };
  }
  if (!isObject(where) || ![where.label, where.country].every((s) => typeof s === 'string' && s.length <= 300)) bad('Its place is damaged.');
  const isRegional = where.regional === true && Boolean(poster.transit || poster.city || poster.rail || poster.line || poster.histNet || poster.journey || poster.vintage || poster.coachAtlas);
  const maxHalf = isRegional ? REGIONAL_MAX_HALF : LIVE_MAX_HALF;
  if (Math.abs(v.lat) > 85.001 || v.half < MIN_HALF || v.half > maxHalf) bad('Its map position is out of range.');
  return {
    poster,
    view,
    place: { lat: v.lat, lon: v.lon, label: tidy(where.label), country: tidy(where.country), ...(isRegional && { regional: true }) },
  };
}
