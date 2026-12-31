// SPDX-License-Identifier: MIT
// P20-B: Intercity Journey poster composition. Draws the route map with the journey line,
// the station ladder with km markers and times, and an optional elevation profile.
// Pure module: only the pen it is given. Every fact comes from the poster's own data.
// Reuses patterns from rail.js (station ladder) and rail-base.js (basemap).
import { routeLines } from './route.js';
import { drawBasemap, paintLand, loadBasemap, haveBasemap, BASEMAP_CREDIT } from './rail-base.js';
import { layoutPlaceLabels } from './places.js';
import { statsText, heightText, headText, journeyCredits, durationText } from './journey.js';

const RAD = Math.PI / 180;
const ROW = { pad: 1.6, head: 5, line: 10.5, stats: 3.4, profile: 10, caption: 3.6, source: 1.7 };

/* ---------- map frame ---------- */

/** The map window: the whole route, with a margin. Returns projection helpers. */
export function journeyFrame(journey, b) {
  const lines = journey.route?.lines || [];
  const pts = [];
  for (const line of lines) {
    // Decode polyline (simple decoder for our encoded format)
    const decoded = decodePolyline(line);
    pts.push(...decoded);
  }
  // Also include station coordinates
  for (const s of journey.stations || []) {
    if (Number.isFinite(s.lat) && Number.isFinite(s.lon)) {
      pts.push([s.lat, s.lon]);
    }
  }
  if (!pts.length) return null;
  
  let south = 90, north = -90, west = 180, east = -180;
  for (const [lat, lon] of pts) {
    south = Math.min(south, lat); north = Math.max(north, lat);
    west = Math.min(west, lon); east = Math.max(east, lon);
  }
  
  const lat = (south + north) / 2, lon = (west + east) / 2;
  const c = Math.cos(lat * RAD);
  const margin = 0.15; // 15% margin around the route
  const spanLat = Math.max(0.01, (north - south) * (1 + margin));
  const spanLon = Math.max(0.01, (east - west) * (1 + margin));
  
  const s = Math.min((b.w * 0.9) / Math.max(0.001, spanLon * c), (b.h * 0.9) / Math.max(0.001, spanLat));
  const project = (a, o) => ({
    x: b.x + b.w / 2 + (o - lon) * c * s,
    y: b.y + b.h / 2 - (a - lat) * s,
  });
  
  const geo = {
    west: lon - (b.w / 2) / (c * s),
    east: lon + (b.w / 2) / (c * s),
    north: lat + (b.h / 2) / s,
    south: lat - (b.h / 2) / s,
  };
  
  return { project, geo, center: [lat, lon], scale: s };
}

/* ---------- polyline decoder ---------- */

/** Decode a Google-encoded polyline string into [[lat, lon], ...]. */
export function decodePolyline(str) {
  if (!str) return [];
  const pts = [];
  let index = 0, lat = 0, lon = 0;
  while (index < str.length) {
    let result = 0, shift = 0, byte;
    do {
      byte = str.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < str.length);
    lat += (result & 1) ? ~(result >> 1) : (result >> 1);
    
    result = 0; shift = 0;
    do {
      byte = str.charCodeAt(index++) - 63;
      result |= (byte & 0x1f) << shift;
      shift += 5;
    } while (byte >= 0x20 && index < str.length);
    lon += (result & 1) ? ~(result >> 1) : (result >> 1);
    
    pts.push([lat / 1e5, lon / 1e5]);
  }
  return pts;
}

/* ---------- drawing ---------- */

/** Draw the journey map: basemap, route line, station dots. */
export function drawJourneyMap(pen, journey, b, T, u, helpers) {
  const frame = journeyFrame(journey, b);
  if (!frame) return;
  const { project, geo } = frame;
  
  // Basemap (coastlines, lakes, borders)
  if (haveBasemap()) {
    drawBasemap(pen, b, geo, project, T, u);
  } else {
    // Fallback: plain background
    pen.M(b.x, b.y); pen.L(b.x + b.w, b.y); pen.L(b.x + b.w, b.y + b.h); pen.L(b.x, b.y + b.h); pen.Z();
    pen.fill(T.bg);
  }
  
  // Clip to map area
  pen.clip({ ...b, id: 'journey-map' });
  
  // Draw route line
  const lines = journey.route?.lines || [];
  for (const line of lines) {
    const pts = decodePolyline(line);
    if (pts.length < 2) continue;
    for (let i = 0; i < pts.length; i++) {
      const [lat, lon] = pts[i];
      const { x, y } = project(lat, lon);
      if (i === 0) pen.M(x, y);
      else pen.L(x, y);
    }
    pen.stroke(T.accent, 0.5 * u);
  }
  
  // Draw station dots
  const stations = (journey.stations || []).filter((s) => !s.off);
  for (const st of stations) {
    const { x, y } = project(st.lat, st.lon);
    const isEndpoint = st === stations[0] || st === stations[stations.length - 1];
    const r = isEndpoint ? 1.2 * u : 0.7 * u;
    pen.M(x + r, y);
    pen.arc(x, y, r, 0, 2 * Math.PI);
    pen.fill(isEndpoint ? T.accent : T.bg);
    pen.stroke(T.text, 0.15 * u);
  }
  
  pen.unclip();
  
  // Border
  pen.M(b.x, b.y); pen.L(b.x + b.w, b.y); pen.L(b.x + b.w, b.y + b.h); pen.L(b.x, b.y + b.h); pen.Z();
  pen.stroke(T.text, 0.2 * u);
}

/** Draw the station ladder: a vertical list of stops with km markers and times. */
export function drawStationLadder(pen, journey, b, T, u, helpers) {
  const stations = (journey.stations || []).filter((s) => !s.off && s.name);
  if (stations.length < 2) return 0;
  
  const showTimes = journey.show?.times !== false;
  const lineH = ROW.line * u;
  const totalH = stations.length * lineH;
  
  if (totalH > b.h) {
    // Too many stations: scale down
    const scale = b.h / totalH;
    return drawStationLadderScaled(pen, journey, b, T, u, helpers, scale);
  }
  
  let y = b.y + ROW.pad * u;
  const x0 = b.x + ROW.pad * u;
  const x1 = b.x + b.w - ROW.pad * u;
  
  // Vertical line connecting stations
  pen.M(x0 + 1.5 * u, y + lineH / 2);
  pen.L(x0 + 1.5 * u, y + totalH - lineH / 2);
  pen.stroke(T.text, 0.2 * u);
  
  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    const cy = y + i * lineH + lineH / 2;
    const isEndpoint = i === 0 || i === stations.length - 1;
    
    // Station dot
    const r = isEndpoint ? 1.0 * u : 0.6 * u;
    pen.M(x0 + 1.5 * u + r, cy);
    pen.arc(x0 + 1.5 * u, cy, r, 0, 2 * Math.PI);
    pen.fill(isEndpoint ? T.accent : T.bg);
    pen.stroke(T.text, 0.15 * u);
    
    // Station name
    const nameX = x0 + 4 * u;
    writeText(pen, helpers, st.name, nameX, cy + 0.3 * u, 1.8 * u, T.text, isEndpoint ? 0.7 : 0.5, x1 - nameX - 12 * u);
    
    // KM marker
    if (Number.isFinite(st.km)) {
      writeText(pen, helpers, `${st.km.toFixed(st.km < 100 ? 1 : 0)} km`, x1 - 10 * u, cy + 0.3 * u, 1.4 * u, T.text, 0.4, 10 * u);
    }
    
    // Times
    if (showTimes) {
      const timeStr = [st.a, st.d].filter(Boolean).join('/');
      if (timeStr) {
        writeText(pen, helpers, timeStr, x1 - 2 * u, cy + 0.3 * u, 1.4 * u, T.accent, 0.5, 8 * u);
      }
    }
  }
  
  return totalH + 2 * ROW.pad * u;
}

function drawStationLadderScaled(pen, journey, b, T, u, helpers, scale) {
  const stations = (journey.stations || []).filter((s) => !s.off && s.name);
  const lineH = ROW.line * u * scale;
  const totalH = stations.length * lineH;
  
  let y = b.y + ROW.pad * u * scale;
  const x0 = b.x + ROW.pad * u;
  const x1 = b.x + b.w - ROW.pad * u;
  
  pen.M(x0 + 1.5 * u, y + lineH / 2);
  pen.L(x0 + 1.5 * u, y + totalH - lineH / 2);
  pen.stroke(T.text, 0.2 * u);
  
  const fontSize = Math.max(1.0, 1.8 * u * scale);
  
  for (let i = 0; i < stations.length; i++) {
    const st = stations[i];
    const cy = y + i * lineH + lineH / 2;
    const isEndpoint = i === 0 || i === stations.length - 1;
    
    const r = (isEndpoint ? 1.0 : 0.6) * u * scale;
    pen.M(x0 + 1.5 * u + r, cy);
    pen.arc(x0 + 1.5 * u, cy, r, 0, 2 * Math.PI);
    pen.fill(isEndpoint ? T.accent : T.bg);
    pen.stroke(T.text, 0.15 * u);
    
    const nameX = x0 + 4 * u;
    writeText(pen, helpers, st.name, nameX, cy + 0.3 * u * scale, fontSize, T.text, isEndpoint ? 0.7 : 0.5, x1 - nameX - 12 * u);
    
    if (Number.isFinite(st.km)) {
      writeText(pen, helpers, `${st.km.toFixed(0)} km`, x1 - 10 * u, cy + 0.3 * u * scale, fontSize * 0.8, T.text, 0.4, 10 * u);
    }
  }
  
  return totalH + 2 * ROW.pad * u * scale;
}

/** Draw the elevation profile. */
export function drawElevationProfile(pen, journey, b, T, u, helpers) {
  const profile = journey.profile;
  if (!profile || profile.length < 2) return 0;
  
  const h = ROW.profile * u;
  const y0 = b.y + b.h - h;
  
  // Find min/max elevation
  const elevations = profile.map((p) => p[1]);
  const minEle = Math.min(...elevations);
  const maxEle = Math.max(...elevations);
  const eleRange = Math.max(1, maxEle - minEle);
  
  // Find max distance
  const maxDist = Math.max(...profile.map((p) => p[0]));
  if (maxDist <= 0) return 0;
  
  // Draw profile area background
  pen.M(b.x, y0); pen.L(b.x + b.w, y0); pen.L(b.x + b.w, y0 + h); pen.L(b.x, y0 + h); pen.Z();
  pen.fill(T.bg);
  
  // Draw profile line
  const padX = 2 * u, padY = 1 * u;
  const plotW = b.w - 2 * padX;
  const plotH = h - 2 * padY;
  
  for (let i = 0; i < profile.length; i++) {
    const [dist, ele] = profile[i];
    const x = b.x + padX + (dist / maxDist) * plotW;
    const y = y0 + padY + plotH - ((ele - minEle) / eleRange) * plotH;
    if (i === 0) pen.M(x, y);
    else pen.L(x, y);
  }
  pen.stroke(T.accent, 0.3 * u);
  
  // Fill under profile
  pen.L(b.x + padX + plotW, y0 + h - padY);
  pen.L(b.x + padX, y0 + h - padY);
  pen.Z();
  pen.fill(T.accent);
  pen.fillOpacity = 0.15;
  
  // Label
  writeText(pen, helpers, heightText(journey), b.x + padX, y0 - 0.5 * u, 1.3 * u, T.text, 0.4, b.w - 2 * padX);
  
  return h + 2 * u;
}

/** Draw the stats bar below the map. */
export function drawStatsBar(pen, journey, b, T, u, helpers) {
  const text = statsText(journey);
  if (!text) return 0;
  
  const h = ROW.stats * u;
  writeText(pen, helpers, text, b.x + ROW.pad * u, b.y + h / 2 + 0.3 * u, 1.6 * u, T.text, 0.5, b.w - 2 * ROW.pad * u);
  return h;
}

/** Draw the credits/source line at the bottom. */
export function drawCredits(pen, journey, b, T, u, helpers) {
  const credits = journeyCredits(journey);
  if (!credits.length) return 0;
  
  const h = ROW.source * u * credits.length;
  let y = b.y;
  for (const credit of credits) {
    writeText(pen, helpers, credit, b.x + ROW.pad * u, y + ROW.source * u * 0.7, 1.1 * u, T.text, 0.35, b.w - 2 * ROW.pad * u);
    y += ROW.source * u;
  }
  return h;
}

/* ---------- text helper ---------- */

/** Write text with the given helpers, truncating if too wide. */
function writeText(pen, helpers, text, x, y, size, color, weight = 0.5, maxWidth = Infinity) {
  if (!text) return;
  try {
    const line = helpers.setLine(helpers.face, helpers.plain ? helpers.plain(text) : text, weight);
    let s = size;
    if (line.width * s > maxWidth && line.width > 0) {
      s = maxWidth / line.width;
    }
    const f = s / line.upm;
    for (const [dx, path] of line.run) {
      helpers.glyph(pen, path, x + dx * f, y, f);
    }
    pen.fill(color);
  } catch {
    // Fallback: ignore text rendering errors
  }
}

/* ---------- main composition ---------- */

/**
 * Draw a complete journey poster into the given box.
 * Returns the total height used.
 */
export function drawJourneyPoster(pen, journey, b, T, u, helpers) {
  let y = b.y;
  const pad = ROW.pad * u;
  
  // Header: journey name and number
  const head = headText(journey);
  if (head) {
    writeText(pen, helpers, head, b.x + pad, y + ROW.head * u * 0.7, 2.8 * u, T.text, 0.7, b.w - 2 * pad);
    y += ROW.head * u;
  }
  
  // Operator and date
  const sub = [journey.operator, journey.date].filter(Boolean).join(' · ');
  if (sub) {
    writeText(pen, helpers, sub, b.x + pad, y + 1.5 * u, 1.4 * u, T.text, 0.4, b.w - 2 * pad);
    y += 2.5 * u;
  }
  
  y += pad;
  
  // Map area (flexible height)
  const mapH = Math.min(b.h * 0.45, 80 * u);
  const mapBox = { x: b.x + pad, y, w: b.w - 2 * pad, h: mapH };
  drawJourneyMap(pen, journey, mapBox, T, u, helpers);
  y += mapH + pad;
  
  // Stats bar
  const statsH = drawStatsBar(pen, journey, { x: b.x + pad, y, w: b.w - 2 * pad, h: ROW.stats * u }, T, u, helpers);
  y += statsH + pad;
  
  // Station ladder
  const ladderBox = { x: b.x + pad, y, w: b.w - 2 * pad, h: b.y + b.h - y - 20 * u };
  const ladderH = drawStationLadder(pen, journey, ladderBox, T, u, helpers);
  y += ladderH + pad;
  
  // Elevation profile (if present and enabled)
  if (journey.show?.profile && journey.profile) {
    const profileBox = { x: b.x + pad, y, w: b.w - 2 * pad, h: ROW.profile * u };
    const profileH = drawElevationProfile(pen, journey, profileBox, T, u, helpers);
    y += profileH + pad;
  }
  
  // Credits
  const creditsBox = { x: b.x + pad, y, w: b.w - 2 * pad, h: b.y + b.h - y };
  drawCredits(pen, journey, creditsBox, T, u, helpers);
  
  return y - b.y;
}
