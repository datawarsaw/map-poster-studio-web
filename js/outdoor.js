// SPDX-License-Identifier: MIT
// Cartographication P14: Outdoor & Adventure Posters.
// - Pure metrics computed strictly from real GPX/track coordinates, elevation & timestamps (never invented).
// - Activity presets: Hiking, Cycling, Trail Running, Skiing.
// - Start, Finish & Highest Point markers, elevation profile chart, and collector summit checklists
//   (Seven Summits, Korona Gór Polski, or custom conquered summits).
import { SUMMIT_SERIES } from './mountains.js';
import { routeLines } from './route.js';
import { profileRuns } from './travel-story.js';

export const ACTIVITY_TYPES = {
  hiking: { name: 'Hiking', metric: 'pace', color: '#C94C2B' },
  cycling: { name: 'Cycling', metric: 'speed', color: '#1F6E8C' },
  'trail-running': { name: 'Trail Running', metric: 'pace', color: '#D97706' },
  skiing: { name: 'Skiing', metric: 'speed', color: '#2563EB' },
};

export const DEFAULT_OUTDOOR = {
  enabled: false,
  activity: 'hiking',
  showProfile: true,
  showMarkers: true,
  showStats: true,
  seriesId: '',
  conquered: [],
};

const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const tidy = (s) => String(s ?? '').replace(/\p{Cc}+/gu, ' ').trim();

export function validateOutdoor(raw, { strict = false } = {}) {
  const fail = (why) => { if (strict) throw new Error(why); return null; };
  if (raw === undefined || raw === null) return null;
  if (!isObj(raw)) return fail('Its outdoor poster settings are damaged.');
  const enabled = Boolean(raw.enabled);
  const activity = typeof raw.activity === 'string' && Object.hasOwn(ACTIVITY_TYPES, raw.activity)
    ? raw.activity : 'hiking';
  const showProfile = raw.showProfile !== undefined ? Boolean(raw.showProfile) : true;
  const showMarkers = raw.showMarkers !== undefined ? Boolean(raw.showMarkers) : true;
  const showStats = raw.showStats !== undefined ? Boolean(raw.showStats) : true;
  const seriesId = typeof raw.seriesId === 'string' && Object.hasOwn(SUMMIT_SERIES, raw.seriesId)
    ? raw.seriesId : '';
  const conquered = Array.isArray(raw.conquered)
    ? raw.conquered.map((x) => tidy(x).slice(0, 48)).filter(Boolean).slice(0, 64)
    : [];
  if (!enabled && !seriesId && !conquered.length) return null;
  return { enabled, activity, showProfile, showMarkers, showStats, seriesId, conquered };
}

export function serializeOutdoor(o) {
  return validateOutdoor(o, { strict: false });
}

function haversineM(lat1, lon1, lat2, lon2) {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a = Math.sin(dLat / 2) ** 2
    + Math.cos((lat1 * Math.PI) / 180) * Math.cos((lat2 * Math.PI) / 180) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(a)));
}

/**
 * Outdoor metrics of the imported track. The drawn line is state.route (positions only); the figures,
 * heights and times are those Travel Stories took from the file (state.travel). Nothing is invented:
 * a route without them has a length and no profile, and separate parts are never joined.
 */
export function computeOutdoorMetrics(travel, route, activity = 'hiking') {
  const lines = routeLines(route);
  const num = (v) => (Number.isFinite(v) ? v : null);
  let distanceM = travel?.distanceM > 0 ? travel.distanceM : 0;
  if (!distanceM) {
    for (const line of lines) for (let i = 1; i < line.length; i++) distanceM += haversineM(...line[i - 1], ...line[i]);
  }
  if (!distanceM) return null;

  const hasEle = Number.isFinite(travel?.maxEleM) && Number.isFinite(travel?.minEleM);
  const profile = hasEle && travel.profile?.length >= 2
    ? travel.profile.map(([d, e]) => ({ dKm: d / 1000, eleM: e })) : [];
  const distanceKm = distanceM / 1000;
  const hasTime = travel?.durationS > 0;
  const durationSec = hasTime ? travel.durationS : null;
  const act = ACTIVITY_TYPES[activity] || ACTIVITY_TYPES.hiking;
  const point = (p) => (p ? { lat: p[0], lon: p[1] } : null);
  const high = hasEle ? travel.highPoint : null;

  return {
    activity,
    distanceKm,
    hasEle,
    ascentM: num(travel?.elevationGainM),
    descentM: num(travel?.elevationLossM),
    minEle: hasEle ? travel.minEleM : null,
    maxEle: hasEle ? travel.maxEleM : null,
    hasTime,
    durationSec,
    paceMinPerKm: hasTime && act.metric === 'pace' ? (durationSec / 60) / distanceKm : null,
    speedKmh: hasTime && act.metric === 'speed' ? distanceKm / (durationSec / 3600) : null,
    startPt: point(lines[0]?.[0]),
    finishPt: point(lines.at(-1)?.at(-1)),
    highestPt: high ? { lat: high[0], lon: high[1], ele: high[2] } : null,
    profile,
    profileBreaks: travel?.profileBreaks ?? [],
  };
}

export function formatDuration(sec) {
  if (!Number.isFinite(sec) || sec <= 0) return '';
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m`;
}

export function formatPace(minPerKm) {
  if (!Number.isFinite(minPerKm) || minPerKm <= 0) return '';
  const m = Math.floor(minPerKm);
  const s = Math.round((minPerKm - m) * 60);
  return `${m}:${String(s % 60).padStart(2, '0')} /km`;
}

export function formatOutdoorStatsLine(metrics) {
  if (!metrics) return '';
  const act = ACTIVITY_TYPES[metrics.activity] || ACTIVITY_TYPES.hiking;
  const km = metrics.distanceKm;
  const parts = [act.name, `${km.toFixed(km < 10 ? 2 : 1)} km`];
  if (metrics.hasEle && metrics.ascentM !== null) parts.push(`+${metrics.ascentM} m`);
  if (metrics.hasEle && metrics.descentM !== null) parts.push(`−${metrics.descentM} m`);
  if (metrics.hasEle) parts.push(`${metrics.minEle}–${metrics.maxEle} m`);
  if (metrics.hasTime && metrics.durationSec) parts.push(formatDuration(metrics.durationSec));
  if (metrics.paceMinPerKm) parts.push(formatPace(metrics.paceMinPerKm));
  if (metrics.speedKmh) parts.push(`${metrics.speedKmh.toFixed(1)} km/h`);
  return parts.join(' · ');
}

/** What the card under the map holds, or null when there is nothing to show. It must not depend on the
 *  layout: the layout asks it how much room to leave. mapH: height of the map window before the card. */
export function outdoorCard(outdoor, travel, route, u, mapH) {
  if (!outdoor?.enabled || !(travel?.distanceM > 0 || route)) return null;
  const stats = outdoor.showStats !== false;
  const chart = outdoor.showProfile !== false && Number.isFinite(travel?.maxEleM) && Number.isFinite(travel?.minEleM)
    && travel.profile?.length >= 2;
  if (!stats && !chart) return null;
  const headH = stats ? 4.4 * u : 0;
  const chartH = chart ? Math.min(14 * u, mapH * 0.14) : 0;
  return { h: headH + chartH + 1.6 * u, headH, chartH, stats, chart };
}

/**
 * Draw the Outdoor card: figures and elevation profile (works across SVG/PDF/PNG/UHD).
 */
export function drawOutdoorProfile(pen, outdoor, metrics, L, T, helpers) {
  const card = L.card?.outdoor && metrics ? L.card : null;
  if (!card) return;
  const { u } = L;
  const { x, y, w, h, headH, chartH } = card;
  const box = () => { pen.M(x, y); pen.L(x + w, y); pen.L(x + w, y + h); pen.L(x, y + h); pen.Z(); };
  const padX = 2 * u;
  const actColor = (ACTIVITY_TYPES[outdoor.activity] || ACTIVITY_TYPES.hiking).color;

  // Paper card backdrop
  box(); pen.fill(T.bg);
  box(); pen.stroke(T.text, 0.16 * u);

  if (card.stats && helpers?.setLine) {
    const set = helpers.setLine(helpers.face, formatOutdoorStatsLine(metrics), 0.02);
    const size = Math.min(1.9 * u, set.width ? (w - padX * 2) / set.width : 1.9 * u);
    const f = size / set.upm;
    for (const [dx, path] of set.run) helpers.glyph(pen, path, x + padX + dx * f, y + 3.3 * u, f);
    pen.fill(T.text);
  }
  if (!card.chart) return;

  const prof = metrics.profile;
  const dMax = Math.max(0.001, prof[prof.length - 1].dKm);
  const eSpan = Math.max(1, metrics.maxEle - metrics.minEle);
  const base = y + h - 1.2 * u, innerW = w - padX * 2, innerH = chartH - 0.8 * u;
  const at = (pt) => [x + padX + (pt.dKm / dMax) * innerW, base - ((pt.eleM - metrics.minEle) / eSpan) * innerH];
  const runs = profileRuns(prof, metrics.profileBreaks);

  // Area under every unbroken stretch, then the ridge line on top
  for (const run of runs) {
    pen.M(at(run[0])[0], base);
    for (const pt of run) pen.L(...at(pt));
    pen.L(at(run.at(-1))[0], base);
    pen.Z();
  }
  pen.fill(T.water || '#D8E0E4');
  for (const run of runs) run.forEach((pt, i) => { if (i === 0) pen.M(...at(pt)); else pen.L(...at(pt)); });
  pen.stroke(actColor, 0.36 * u);
  pen.M(x + padX, headH ? y + headH : y + 0.6 * u); pen.L(x + padX, base); pen.L(x + w - padX, base);
  pen.stroke(T.text, 0.08 * u);
}

/** The room the collector badge takes at the top of the map, or null without one. */
export function seriesBadgeBox(outdoor, L, helpers) {
  const series = outdoor?.seriesId ? SUMMIT_SERIES[outdoor.seriesId] : null;
  if (!series) return null;
  const { map, u } = L;
  const done = series.peaks.filter((pk) => outdoor.conquered?.includes(pk.id) || outdoor.conquered?.includes(pk.name)).length;
  const set = helpers.setLine(helpers.face, `${series.name.toUpperCase()}  ·  ${done} / ${series.peaks.length}`, 0.08);
  return { x: map.x + 3 * u, y: map.y + 3 * u, w: Math.min(map.w - 6 * u, set.width * 1.9 * u + 5 * u), h: 4.4 * u };
}

/**
 * Draw subtle collector badge for Seven Summits / Korona Gór Polski checklists.
 */
export function drawOutdoorSeriesBadge(pen, outdoor, L, T, helpers) {
  if (!outdoor?.seriesId) return;
  const series = SUMMIT_SERIES[outdoor.seriesId];
  if (!series || !helpers?.setLine || !helpers?.glyph) return;
  const { map, u } = L;
  const doneCount = series.peaks.filter((pk) => outdoor.conquered?.includes(pk.id) || outdoor.conquered?.includes(pk.name)).length;
  const label = `${series.name.toUpperCase()}  ·  ${doneCount} / ${series.peaks.length}`;
  const tSet = helpers.setLine(helpers.face, label, 0.08);
  if (!tSet || !tSet.run.length) return;
  const size = 1.9 * u;
  const bw = Math.min(map.w - 6 * u, tSet.width * size + 5 * u);
  const bh = 4.4 * u;
  const bx = map.x + 3 * u;
  const by = map.y + 3 * u;
  pen.M(bx, by); pen.L(bx + bw, by); pen.L(bx + bw, by + bh); pen.L(bx, by + bh); pen.Z();
  pen.fill(T.bg);
  pen.M(bx, by); pen.L(bx + bw, by); pen.L(bx + bw, by + bh); pen.L(bx, by + bh); pen.Z();
  pen.stroke(T.text, 0.16 * u);
  const f = size / tSet.upm;
  const tx = bx + 2.5 * u;
  const ty = by + bh * 0.66;
  for (const [dx, path] of tSet.run) helpers.glyph(pen, path, tx + dx * f, ty, f);
  pen.fill(T.text);
}
