// SPDX-License-Identifier: MIT
// Cartographication P14: Outdoor & Adventure Posters.
// - Pure metrics computed strictly from real GPX/track coordinates, elevation & timestamps (never invented).
// - Activity presets: Hiking, Cycling, Trail Running, Skiing.
// - Start, Finish & Highest Point markers, elevation profile chart, and collector summit checklists
//   (Seven Summits, Korona Gór Polski, or custom conquered summits).
import { SUMMIT_SERIES } from './mountains.js';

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
 * Compute real outdoor metrics from a P12.2 travel track or P4 route.
 * Never fabricates missing elevation or timestamps; never joins disjoint segments.
 */
export function computeOutdoorMetrics(travel, route, activity = 'hiking') {
  const segments = [];
  if (travel?.segments?.length) {
    for (const seg of travel.segments) {
      if (Array.isArray(seg) && seg.length >= 2) segments.push(seg);
      else if (Array.isArray(seg?.pts) && seg.pts.length >= 2) segments.push(seg.pts);
    }
  } else if (route?.lines?.length) {
    for (const seg of route.lines) {
      if (Array.isArray(seg) && seg.length >= 2) segments.push(seg);
    }
  } else if (route?.pts?.length >= 2) {
    segments.push(route.pts);
  }
  if (!segments.length) return null;

  let distM = 0;
  let ascentM = 0;
  let descentM = 0;
  let hasEle = false;
  let minEle = Infinity;
  let maxEle = -Infinity;
  let minTime = Infinity;
  let maxTime = -Infinity;
  let startPt = null;
  let finishPt = null;
  let highestPt = null;
  const profile = [];

  for (const seg of segments) {
    for (let i = 0; i < seg.length; i++) {
      const p = seg[i];
      const lat = Array.isArray(p) ? p[0] : p.lat;
      const lon = Array.isArray(p) ? p[1] : p.lon;
      const ele = Array.isArray(p) ? (p.length >= 3 && Number.isFinite(p[2]) ? p[2] : NaN)
        : (Number.isFinite(p.ele) ? p.ele : NaN);
      const tRaw = Array.isArray(p) ? (p.length >= 4 ? p[3] : null) : p.time;
      const tMs = tRaw != null ? (typeof tRaw === 'number' ? tRaw : Date.parse(tRaw)) : NaN;

      if (!Number.isFinite(lat) || !Number.isFinite(lon)) continue;
      if (!startPt) startPt = { lat, lon, ele: Number.isFinite(ele) ? ele : null };
      finishPt = { lat, lon, ele: Number.isFinite(ele) ? ele : null };

      if (i > 0) {
        const prev = seg[i - 1];
        const plat = Array.isArray(prev) ? prev[0] : prev.lat;
        const plon = Array.isArray(prev) ? prev[1] : prev.lon;
        const pele = Array.isArray(prev) ? (prev.length >= 3 && Number.isFinite(prev[2]) ? prev[2] : NaN)
          : (Number.isFinite(prev.ele) ? prev.ele : NaN);
        if (Number.isFinite(plat) && Number.isFinite(plon)) {
          distM += haversineM(plat, plon, lat, lon);
        }
        if (Number.isFinite(ele) && Number.isFinite(pele)) {
          const de = ele - pele;
          if (de > 0) ascentM += de;
          else descentM += -de;
        }
      }
      if (Number.isFinite(ele)) {
        hasEle = true;
        if (ele < minEle) minEle = ele;
        if (ele > maxEle) { maxEle = ele; highestPt = { lat, lon, ele }; }
        profile.push({ dKm: distM / 1000, eleM: ele });
      }
      if (Number.isFinite(tMs)) {
        if (tMs < minTime) minTime = tMs;
        if (tMs > maxTime) maxTime = tMs;
      }
    }
  }

  if (!startPt) return null;
  let distanceKm = distM / 1000;
  let hasTime = Number.isFinite(minTime) && Number.isFinite(maxTime) && maxTime > minTime;
  let durationSec = hasTime ? (maxTime - minTime) / 1000 : null;
  // Pull honest precomputed stats/profile from P12.2 Travel Stories when present on state.travel
  if (travel && !hasEle && Array.isArray(travel.profile) && travel.profile.length >= 2) {
    hasEle = true;
    minEle = Number.isFinite(travel.minEleM) ? travel.minEleM : Math.min(...travel.profile.map((p) => p[1]));
    maxEle = Number.isFinite(travel.maxEleM) ? travel.maxEleM : Math.max(...travel.profile.map((p) => p[1]));
    if (Number.isFinite(travel.elevationGainM)) ascentM = travel.elevationGainM;
    if (Number.isFinite(travel.elevationLossM)) descentM = travel.elevationLossM;
    if (Number.isFinite(travel.distanceM) && travel.distanceM > 0) distanceKm = travel.distanceM / 1000;
    for (const [dm, em] of travel.profile) profile.push({ dKm: dm / 1000, eleM: em });
  }
  if (travel && !hasTime && Number.isFinite(travel.durationS) && travel.durationS > 0) {
    hasTime = true;
    durationSec = travel.durationS;
  }
  const act = ACTIVITY_TYPES[activity] || ACTIVITY_TYPES.hiking;
  const paceMinPerKm = hasTime && distanceKm > 0 && act.metric === 'pace' ? (durationSec / 60) / distanceKm : null;
  const speedKmh = hasTime && distanceKm > 0 && act.metric === 'speed' ? distanceKm / (durationSec / 3600) : null;

  // Downsample profile cleanly to ≤ 120 points for compact vector exports
  let compactProfile = profile;
  if (profile.length > 120) {
    const step = (profile.length - 1) / 119;
    compactProfile = Array.from({ length: 120 }, (_, i) => profile[Math.round(i * step)]);
  }

  return {
    activity,
    distanceKm,
    hasEle,
    ascentM: hasEle ? Math.round(ascentM) : null,
    descentM: hasEle ? Math.round(descentM) : null,
    minEle: hasEle ? Math.round(minEle) : null,
    maxEle: hasEle ? Math.round(maxEle) : null,
    hasTime,
    durationSec,
    paceMinPerKm,
    speedKmh,
    startPt,
    finishPt,
    highestPt,
    profile: compactProfile,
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
  const parts = [act.name, `${metrics.distanceKm.toFixed(1)} km`];
  if (metrics.hasEle && metrics.ascentM !== null) parts.push(`+${metrics.ascentM} m`);
  if (metrics.hasEle && metrics.maxEle !== null) parts.push(`max ${metrics.maxEle} m`);
  if (metrics.hasTime && metrics.durationSec) parts.push(formatDuration(metrics.durationSec));
  if (metrics.paceMinPerKm) parts.push(formatPace(metrics.paceMinPerKm));
  if (metrics.speedKmh) parts.push(`${metrics.speedKmh.toFixed(1)} km/h`);
  return parts.join(' · ');
}

/**
 * Draw compact Outdoor elevation profile strip at the bottom of the map box (works across SVG/PDF/PNG/UHD).
 */
export function drawOutdoorProfile(pen, outdoor, metrics, L, T) {
  if (!outdoor?.enabled || !outdoor.showProfile || !metrics?.hasEle || !metrics.profile?.length) return;
  const { map, u } = L;
  const h = Math.min(18 * u, map.h * 0.17);
  const w = map.w - 6 * u;
  const x = map.x + 3 * u;
  const y = map.y + map.h - h - 2.5 * u;
  const padX = 2 * u, padY = 2 * u;

  // Paper card backdrop
  pen.M(x, y); pen.L(x + w, y); pen.L(x + w, y + h); pen.L(x, y + h); pen.Z();
  pen.fill(T.bg);
  pen.M(x, y); pen.L(x + w, y); pen.L(x + w, y + h); pen.L(x, y + h); pen.Z();
  pen.stroke(T.text, 0.16 * u);

  const prof = metrics.profile;
  const dMax = Math.max(0.01, prof[prof.length - 1].dKm);
  const eMin = metrics.minEle ?? 0;
  const eSpan = Math.max(10, (metrics.maxEle ?? 10) - eMin);
  const innerW = w - padX * 2;
  const innerH = h - padY * 2;
  const actColor = (ACTIVITY_TYPES[outdoor.activity] || ACTIVITY_TYPES.hiking).color;

  // Area polygon
  pen.M(x + padX, y + h - padY);
  for (const pt of prof) {
    const px = x + padX + (pt.dKm / dMax) * innerW;
    const py = y + h - padY - ((pt.eleM - eMin) / eSpan) * innerH;
    pen.L(px, py);
  }
  pen.L(x + padX + innerW, y + h - padY);
  pen.Z();
  pen.fill(T.water || '#D8E0E4');

  // Crisp ridge line on top
  prof.forEach((pt, idx) => {
    const px = x + padX + (pt.dKm / dMax) * innerW;
    const py = y + h - padY - ((pt.eleM - eMin) / eSpan) * innerH;
    if (idx === 0) pen.M(px, py);
    else pen.L(px, py);
  });
  pen.stroke(actColor, 0.36 * u);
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
