// SPDX-License-Identifier: MIT
// Cartographication P13.0 + P13.1: Topographic Art
// - Real DEM elevation data from AWS Open Data Terrain Tiles (Mapzen Terrarium PNG,
//   public, free, CORS-enabled, no API key):
//     https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png
//   Elevation decoding: metres = (R * 256 + G + B / 256) - 32768
// - Pure deterministic Marching Squares contour lines (major/minor index lines),
//   Horn's hillshade (configurable azimuth & intensity), hypsometric tinting palettes,
//   6 artistic topographic presets, and RLE-merged surface rendering shared identically
//   by Canvas preview, PNG, SVG, PDF, Print PDF, and UHD Mockups.
// - Explicit missing/NoData/offline/error handling — never synthesizes fake terrain.

import { routeLines } from './route.js';

export const DEM_SOURCE_URL = 'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png';
export const DEM_INFO_URL = 'https://registry.opendata.aws/terrain-tiles/';
export const DEM_ATTRIBUTION = 'Elevation © Mapzen/AWS Open Data (Terrarium, SRTM/GMTED/ETOPO1)';

export const MAX_TOPO_TILES = 16;
export const MAX_CACHE_TILES = 48;
export const CONTOUR_INTERVALS = [10, 20, 25, 50, 100, 200];
export const MAJOR_EVERY = 5; // every 5th contour line is an index (major) line
export const NODATA_THRESHOLD = -11000; // below Mariana Trench (-10994 m) is invalid/NoData
export const SURFACE_COLS = 64; // RLE-merged shading resolution (fast & consistent in SVG/PDF/PNG/UHD)
export const CONTOUR_COLS = 96; // contour grid resolution (crisp smooth polylines)

export const TOPO_PALETTES = {
  alpine: {
    name: 'Alpine',
    stops: [
      [0.0, '#D8E3DC'],
      [0.2, '#BFD4C1'],
      [0.42, '#DCE0C5'],
      [0.65, '#D9C5A3'],
      [0.85, '#BFA995'],
      [1.0, '#F5F3EE'],
    ],
    contour: '#2F3630',
  },
  nordic: {
    name: 'Nordic Fjord',
    stops: [
      [0.0, '#DCE7EC'],
      [0.25, '#C4D7DE'],
      [0.5, '#D2DFDD'],
      [0.75, '#BAC6C9'],
      [1.0, '#F1F4F5'],
    ],
    contour: '#24343D',
  },
  atlas: {
    name: 'Classic Atlas',
    stops: [
      [0.0, '#C7DAB7'],
      [0.25, '#E4E5C0'],
      [0.5, '#EFDBAA'],
      [0.75, '#D7B084'],
      [1.0, '#C89F81'],
    ],
    contour: '#4A3928',
  },
  ember: {
    name: 'Warm Ember',
    stops: [
      [0.0, '#F2E8DA'],
      [0.3, '#E8CBB0'],
      [0.6, '#D49A74'],
      [0.85, '#B06145'],
      [1.0, '#783B2A'],
    ],
    contour: '#3D1E16',
  },
  'ink-mono': {
    name: 'Nocturne Slate',
    stops: [
      [0.0, '#1D242B'],
      [0.3, '#2D3741'],
      [0.6, '#485664'],
      [0.85, '#7A8996'],
      [1.0, '#CBD4DC'],
    ],
    contour: '#E6ECF0',
  },
  parchment: {
    name: 'Parchment',
    stops: [
      [0.0, '#F4EEE1'],
      [0.35, '#EAE0CC'],
      [0.7, '#D8CAB0'],
      [1.0, '#BCA98C'],
    ],
    contour: '#3C3226',
  },
};

export const TOPO_STYLES = {
  'swiss-relief': {
    name: 'Swiss Relief',
    desc: 'Crisp alpine tint, NW hillshade & balanced contours.',
    palette: 'alpine',
    contours: true,
    hillshade: true,
    hypsometry: true,
    interval: 50,
    intensity: 65,
    azimuth: 315,
  },
  'minimal-contours': {
    name: 'Minimal Contours',
    desc: 'Pure major & minor elevation lines on bare paper.',
    palette: 'parchment',
    contours: true,
    hillshade: false,
    hypsometry: false,
    interval: 50,
    intensity: 0,
    azimuth: 315,
  },
  'vintage-atlas': {
    name: 'Vintage Atlas',
    desc: 'Warm classic atlas hypsometry with sepia relief.',
    palette: 'atlas',
    contours: true,
    hillshade: true,
    hypsometry: true,
    interval: 100,
    intensity: 45,
    azimuth: 315,
  },
  'monochrome-engraving': {
    name: 'Engraved Relief',
    desc: 'Dramatic side-lit terrain shading & fine contours.',
    palette: 'parchment',
    contours: true,
    hillshade: true,
    hypsometry: false,
    interval: 25,
    intensity: 75,
    azimuth: 300,
  },
  'alpine-hypsometry': {
    name: 'Alpine Bands',
    desc: 'Layered elevation palette with gentle shading.',
    palette: 'nordic',
    contours: true,
    hillshade: true,
    hypsometry: true,
    interval: 100,
    intensity: 40,
    azimuth: 315,
  },
  'nocturne-ridge': {
    name: 'Nocturne Ridge',
    desc: 'Deep slate ridges with luminous contour lines.',
    palette: 'ink-mono',
    contours: true,
    hillshade: true,
    hypsometry: true,
    interval: 50,
    intensity: 80,
    azimuth: 270,
  },
};

export const GRID_SIZES = [96, 192, 384];

export const TOPO_MODES = {
  '2d': { name: '2D Topographic', desc: 'Flat map with contours, hillshade & hypsometry.' },
  '3d-relief': { name: '3D Relief', desc: 'Rotated & tilted 3D terrain model with sunlit facets.' },
  'layered-paper': { name: 'Layered Paper', desc: 'Stacked cut-paper elevation bands with drop shadows.' },
  ridgeline: { name: 'Ridgeline Art', desc: 'Stacked elevation ridge profiles with hidden-line occlusion.' },
};

export const DEFAULT_TOPO = {
  enabled: false,
  mode: '2d',
  style: 'swiss-relief',
  palette: 'alpine',
  contours: true,
  hillshade: true,
  hypsometry: true,
  interval: 50,
  intensity: 65,
  azimuth: 315,
  sunAlt: 45,
  contrast: 50,
  yaw: 0,
  pitch: 42,
  exag: 1.8,
  gridRes: 96,
  showPeaks: false,
  peaks: [],
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number(v) || 0));
const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

function validatePeaks(raw) {
  if (!Array.isArray(raw)) return [];
  const out = [];
  for (const p of raw.slice(0, 12)) {
    if (!isObj(p)) continue;
    const name = String(p.name ?? '').replace(/\p{Cc}+/gu, ' ').trim().slice(0, 48);
    const lat = Number(p.lat), lon = Number(p.lon), elev = Number(p.elev);
    if (!name || !Number.isFinite(lat) || !Number.isFinite(lon) || Math.abs(lat) > 90 || Math.abs(lon) > 180) continue;
    out.push({ name, elev: Number.isFinite(elev) ? Math.round(elev) : null, lat, lon });
  }
  return out;
}

/** Validate and normalize a Topographic Art config object (null when inactive). */
export function validateTopo(raw, { strict = false } = {}) {
  const fail = (why) => { if (strict) throw new Error(why); return null; };
  if (raw === undefined || raw === null) return null;
  if (!isObj(raw)) return fail('Its topographic settings are damaged.');
  const enabled = Boolean(raw.enabled);
  const mode = typeof raw.mode === 'string' && Object.hasOwn(TOPO_MODES, raw.mode) ? raw.mode : '2d';
  const style = typeof raw.style === 'string' && Object.hasOwn(TOPO_STYLES, raw.style) ? raw.style : DEFAULT_TOPO.style;
  const palette = typeof raw.palette === 'string' && Object.hasOwn(TOPO_PALETTES, raw.palette) ? raw.palette : TOPO_STYLES[style].palette;
  const contours = raw.contours !== undefined ? Boolean(raw.contours) : true;
  const hillshade = raw.hillshade !== undefined ? Boolean(raw.hillshade) : true;
  const hypsometry = raw.hypsometry !== undefined ? Boolean(raw.hypsometry) : true;
  const rawInt = Math.round(Number(raw.interval) || DEFAULT_TOPO.interval);
  const interval = CONTOUR_INTERVALS.includes(rawInt) ? rawInt : CONTOUR_INTERVALS.reduce((a, b) => (Math.abs(b - rawInt) < Math.abs(a - rawInt) ? b : a));
  const intensity = Math.round(clamp(raw.intensity ?? DEFAULT_TOPO.intensity, 0, 100));
  const azimuth = ((Math.round(Number(raw.azimuth ?? DEFAULT_TOPO.azimuth)) % 360) + 360) % 360;
  const sunAlt = Math.round(clamp(raw.sunAlt ?? DEFAULT_TOPO.sunAlt, 10, 80));
  const contrast = Math.round(clamp(raw.contrast ?? DEFAULT_TOPO.contrast, 0, 100));
  const yaw = ((Math.round(Number(raw.yaw ?? DEFAULT_TOPO.yaw)) % 360) + 360) % 360;
  const pitch = Math.round(clamp(raw.pitch ?? DEFAULT_TOPO.pitch, 10, 80));
  const exag = Math.round(clamp(raw.exag ?? DEFAULT_TOPO.exag, 0.5, 4.0) * 10) / 10;
  const rawGrid = Number(raw.gridRes) || 96;
  const gridRes = GRID_SIZES.includes(rawGrid) ? rawGrid : 96;
  const showPeaks = Boolean(raw.showPeaks);
  const peaks = validatePeaks(raw.peaks);
  if (!enabled) return null;
  const out = { enabled: true, style, palette, contours, hillshade, hypsometry, interval, intensity, azimuth };
  if (mode !== '2d') out.mode = mode;
  if (sunAlt !== 45) out.sunAlt = sunAlt;
  if (contrast !== 50) out.contrast = contrast;
  if (yaw !== 0) out.yaw = yaw;
  if (pitch !== 42) out.pitch = pitch;
  if (exag !== 1.8) out.exag = exag;
  if (gridRes !== 96) out.gridRes = gridRes;
  if (showPeaks) out.showPeaks = true;
  if (peaks.length) out.peaks = peaks;
  return out;
}

export function serializeTopo(raw) {
  return validateTopo(raw, { strict: false });
}

/* ---------- Terrarium encoding & Web Mercator ---------- */

/** Decode a single Mapzen Terrarium RGB pixel into elevation in metres. */
export function decodeTerrarium(r, g, b) {
  const h = (r * 256 + g + b / 256) - 32768;
  return h < NODATA_THRESHOLD ? NaN : h;
}

/** Convert (lat, lon) to fractional Web Mercator tile coordinates at zoom z. */
export function latLonToTileXY(lat, lon, z) {
  const n = 2 ** z;
  const x = ((lon + 180) / 360) * n;
  const latRad = (Math.max(-85.0511, Math.min(85.0511, lat)) * Math.PI) / 180;
  const y = ((1 - Math.log(Math.tan(latRad) + 1 / Math.cos(latRad)) / Math.PI) / 2) * n;
  return [x, y];
}

/** Convert fractional Web Mercator tile coordinates to (lat, lon). */
export function tileXYToLatLon(x, y, z) {
  const n = 2 ** z;
  const lon = (x / n) * 360 - 180;
  const latRad = Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n)));
  return [(latRad * 180) / Math.PI, lon];
}

/** Choose the highest safe DEM zoom z (8..13) that covers bbox in ≤ maxTiles tiles. */
export function chooseDemZoom(west, south, east, north, maxTiles = MAX_TOPO_TILES) {
  for (let z = 13; z >= 8; z--) {
    const [x0, y0] = latLonToTileXY(north, west, z);
    const [x1, y1] = latLonToTileXY(south, east, z);
    const cols = Math.floor(x1) - Math.floor(x0) + 1;
    const rows = Math.floor(y1) - Math.floor(y0) + 1;
    if (cols * rows <= maxTiles && cols > 0 && rows > 0) return z;
  }
  return 8;
}

/** List unique { z, x, y } tile keys covering a geographic bounding box. */
export function tilesForBounds(west, south, east, north, z) {
  const n = 2 ** z;
  const [fx0, fy0] = latLonToTileXY(north, west, z);
  const [fx1, fy1] = latLonToTileXY(south, east, z);
  const x0 = Math.max(0, Math.floor(fx0));
  const x1 = Math.min(n - 1, Math.floor(fx1));
  const y0 = Math.max(0, Math.floor(fy0));
  const y1 = Math.min(n - 1, Math.floor(fy1));
  const out = [];
  for (let y = y0; y <= y1; y++) {
    for (let x = x0; x <= x1; x++) out.push({ z, x, y });
  }
  return out;
}

/** Bilinear sample elevation (metres) from a tile dictionary `Map("z/x/y" -> { elev: Float32Array, size })`. */
export function sampleDemTiles(tiles, z, lat, lon) {
  const [fx, fy] = latLonToTileXY(lat, lon, z);
  const tx = Math.floor(fx), ty = Math.floor(fy);
  const key = `${z}/${tx}/${ty}`;
  const tile = tiles.get(key);
  if (!tile) return NaN;
  const s = tile.size;
  const px = (fx - tx) * s - 0.5;
  const py = (fy - ty) * s - 0.5;
  const x0 = Math.floor(px), y0 = Math.floor(py);
  const dx = px - x0, dy = py - y0;

  const get = (gx, gy) => {
    let rx = tx, ry = ty, cx = gx, cy = gy;
    if (cx < 0) { rx -= 1; cx += s; } else if (cx >= s) { rx += 1; cx -= s; }
    if (cy < 0) { ry -= 1; cy += s; } else if (cy >= s) { ry += 1; cy -= s; }
    const t = tiles.get(`${z}/${rx}/${ry}`);
    if (!t) return NaN;
    return t.elev[cy * s + cx];
  };

  const v00 = get(x0, y0), v10 = get(x0 + 1, y0);
  const v01 = get(x0, y0 + 1), v11 = get(x0 + 1, y0 + 1);
  if (!Number.isFinite(v00) || !Number.isFinite(v10) || !Number.isFinite(v01) || !Number.isFinite(v11)) {
    const valid = [v00, v10, v01, v11].filter(Number.isFinite);
    if (!valid.length) return NaN;
    return valid.reduce((a, b) => a + b, 0) / valid.length;
  }
  const top = v00 * (1 - dx) + v10 * dx;
  const bot = v01 * (1 - dx) + v11 * dx;
  return top * (1 - dy) + bot * dy;
}

/* ---------- Color & Hypsometry ---------- */

const hexToRgb = (h) => [parseInt(h.slice(1, 3), 16), parseInt(h.slice(3, 5), 16), parseInt(h.slice(5, 7), 16)];
const rgbToHex = (r, g, b) => `#${[r, g, b].map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('')}`;

export function samplePalette(paletteId, t) {
  const pal = TOPO_PALETTES[paletteId] || TOPO_PALETTES.alpine;
  const u = clamp(t, 0, 1);
  const stops = pal.stops;
  if (u <= stops[0][0]) return hexToRgb(stops[0][1]);
  for (let i = 1; i < stops.length; i++) {
    if (u <= stops[i][0]) {
      const [t0, c0] = stops[i - 1], [t1, c1] = stops[i];
      const f = (u - t0) / Math.max(1e-6, t1 - t0);
      const a = hexToRgb(c0), b = hexToRgb(c1);
      return [a[0] + (b[0] - a[0]) * f, a[1] + (b[1] - a[1]) * f, a[2] + (b[2] - a[2]) * f];
    }
  }
  return hexToRgb(stops[stops.length - 1][1]);
}

/* ---------- Horn's Hillshade ---------- */

/**
 * Compute Horn's hillshade illumination [0..1] for a grid cell (c, r).
 * azimuth: light source direction clockwise from North (0=N, 90=E, 180=S, 270=W, 315=NW).
 * altitude: sun angle above horizon in degrees (default 45°).
 * cellSizeX / cellSizeY: ground spacing in metres.
 */
export function hornHillshade(grid, cols, rows, c, r, cellSizeX, cellSizeY, azimuth = 315, altitude = 45, zFactor = 1.6) {
  const at = (x, y) => {
    const cx = Math.max(0, Math.min(cols - 1, x));
    const cy = Math.max(0, Math.min(rows - 1, y));
    const v = grid[cy * cols + cx];
    return Number.isFinite(v) ? v : grid[r * cols + c];
  };
  const center = grid[r * cols + c];
  if (!Number.isFinite(center)) return NaN;

  const a = at(c - 1, r - 1), b = at(c, r - 1), d = at(c + 1, r - 1);
  const e = at(c - 1, r),                     f = at(c + 1, r);
  const g = at(c - 1, r + 1), h = at(c, r + 1), i = at(c + 1, r + 1);
  if (![a, b, d, e, f, g, h, i].every(Number.isFinite)) return 0.5;

  const dzdx = ((d + 2 * f + i) - (a + 2 * e + g)) / (8 * Math.max(1e-3, cellSizeX));
  const dzdy = ((g + 2 * h + i) - (a + 2 * b + d)) / (8 * Math.max(1e-3, cellSizeY));
  const slope = Math.atan(zFactor * Math.hypot(dzdx, dzdy));
  const aspect = Math.atan2(dzdy, -dzdx);

  const zenith = ((90 - altitude) * Math.PI) / 180;
  // Convert geographic azimuth (0=N, 90=E, clockwise) to math angle in grid coords (x east, y south)
  const azRad = ((azimuth - 90) * Math.PI) / 180;
  const shade = Math.cos(zenith) * Math.cos(slope) + Math.sin(zenith) * Math.sin(slope) * Math.cos(azRad - aspect);
  return Math.max(0, Math.min(1, shade));
}

/* ---------- Marching Squares Contours ---------- */

const lerp = (a, b, level) => {
  const d = b - a;
  if (Math.abs(d) < 1e-9) return 0.5;
  return Math.max(0, Math.min(1, (level - a) / d));
};

/**
 * Pure Marching Squares contour extractor.
 * Returns array of { level, major, segments: [[x0,y0,x1,y1], ...] } in normalized grid coordinates (0..cols-1, 0..rows-1).
 * Skips any cell containing NaN/NoData.
 */
export function buildContours(grid, cols, rows, interval, majorEvery = MAJOR_EVERY) {
  let minE = Infinity, maxE = -Infinity;
  for (let i = 0; i < grid.length; i++) {
    const v = grid[i];
    if (Number.isFinite(v)) {
      if (v < minE) minE = v;
      if (v > maxE) maxE = v;
    }
  }
  if (!Number.isFinite(minE) || !Number.isFinite(maxE) || maxE - minE < 0.5) return [];

  // Prevent runaway level count on huge ranges (keep max ~120 levels)
  const safeInterval = Math.max(interval, Math.ceil((maxE - minE) / 120 / interval) * interval);
  const start = Math.ceil(minE / safeInterval) * safeInterval;
  const end = Math.floor(maxE / safeInterval) * safeInterval;
  const out = [];

  for (let level = start; level <= end; level += safeInterval) {
    const major = Math.abs(Math.round(level / safeInterval)) % majorEvery === 0;
    const segments = [];
    for (let r = 0; r < rows - 1; r++) {
      const ro = r * cols;
      for (let c = 0; c < cols - 1; c++) {
        const tl = grid[ro + c], tr = grid[ro + c + 1];
        const br = grid[ro + cols + c + 1], bl = grid[ro + cols + c];
        if (!Number.isFinite(tl) || !Number.isFinite(tr) || !Number.isFinite(br) || !Number.isFinite(bl)) continue;

        const code = (tl >= level ? 8 : 0) | (tr >= level ? 4 : 0) | (br >= level ? 2 : 0) | (bl >= level ? 1 : 0);
        if (code === 0 || code === 15) continue;

        const top = () => [c + lerp(tl, tr, level), r];
        const right = () => [c + 1, r + lerp(tr, br, level)];
        const bot = () => [c + lerp(bl, br, level), r + 1];
        const left = () => [c, r + lerp(tl, bl, level)];
        const push = (a, b) => segments.push([a[0], a[1], b[0], b[1]]);

        switch (code) {
          case 1: case 14: push(left(), bot()); break;
          case 2: case 13: push(bot(), right()); break;
          case 3: case 12: push(left(), right()); break;
          case 4: case 11: push(top(), right()); break;
          case 5: {
            const avg = (tl + tr + br + bl) * 0.25;
            if (avg >= level) { push(left(), top()); push(bot(), right()); }
            else { push(left(), bot()); push(top(), right()); }
            break;
          }
          case 6: case 9: push(top(), bot()); break;
          case 7: case 8: push(left(), top()); break;
          case 10: {
            const avg = (tl + tr + br + bl) * 0.25;
            if (avg >= level) { push(top(), right()); push(left(), bot()); }
            else { push(left(), top()); push(bot(), right()); }
            break;
          }
          default: break;
        }
      }
    }
    if (segments.length) out.push({ level, major, segments });
  }
  return out;
}

/* ---------- Browser DEM Tile Loader (LRU cache + AbortController) ---------- */

const tileCache = new Map(); // "z/x/y" -> { elev: Float32Array, size: number }
const failedTiles = new Set();

function touchCache(key, value) {
  if (tileCache.has(key)) tileCache.delete(key);
  tileCache.set(key, value);
  while (tileCache.size > MAX_CACHE_TILES) {
    const oldest = tileCache.keys().next().value;
    tileCache.delete(oldest);
  }
}

async function fetchOneTile(z, x, y, signal) {
  const key = `${z}/${x}/${y}`;
  if (tileCache.has(key)) {
    const hit = tileCache.get(key);
    touchCache(key, hit);
    return { key, tile: hit, ok: true };
  }
  const url = DEM_SOURCE_URL.replace('{z}', z).replace('{x}', x).replace('{y}', y);
  const res = await fetch(url, { signal, mode: 'cors', credentials: 'omit' });
  if (!res.ok) return { key, ok: false, status: res.status };
  const blob = await res.blob();
  const bmp = await createImageBitmap(blob);
  const size = bmp.width;
  const canvas = typeof OffscreenCanvas === 'function'
    ? new OffscreenCanvas(size, size)
    : Object.assign(document.createElement('canvas'), { width: size, height: size });
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(bmp, 0, 0);
  if (bmp.close) bmp.close();
  const data = ctx.getImageData(0, 0, size, size).data;
  const elev = new Float32Array(size * size);
  for (let i = 0, p = 0; i < elev.length; i++, p += 4) {
    elev[i] = decodeTerrarium(data[p], data[p + 1], data[p + 2]);
  }
  const tile = { elev, size };
  touchCache(key, tile);
  failedTiles.delete(key);
  return { key, tile, ok: true };
}

/**
 * Load real DEM tiles covering the geographic bounds of the framed poster map.
 * Returns { status: 'ready'|'partial'|'nodata'|'offline'|'error', z, bounds, tiles, grid, cols, rows, minE, maxE, fetched, failed, message }.
 */
export async function loadDemForFrame(bounds, signal, gridRes = 96) {
  const { west, south, east, north, cellWidthM = 100 } = bounds;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { status: 'offline', message: 'Offline — elevation tiles cannot be fetched without a connection.' };
  }
  const safeRes = GRID_SIZES.includes(Number(gridRes)) ? Number(gridRes) : 96;
  const z = chooseDemZoom(west, south, east, north, MAX_TOPO_TILES);
  const keys = tilesForBounds(west, south, east, north, z);
  const tiles = new Map();
  let fetched = 0, failed = 0;

  // Fetch up to 4 tiles concurrently to stay polite & responsive
  for (let i = 0; i < keys.length; i += 4) {
    if (signal?.aborted) return { status: 'aborted' };
    const batch = keys.slice(i, i + 4);
    const results = await Promise.all(batch.map(async (k) => {
      try {
        return await fetchOneTile(k.z, k.x, k.y, signal);
      } catch (err) {
        if (err?.name === 'AbortError') return { aborted: true };
        return { key: `${k.z}/${k.x}/${k.y}`, ok: false, error: err?.message };
      }
    }));
    for (const r of results) {
      if (r.aborted) return { status: 'aborted' };
      if (r.ok && r.tile) {
        tiles.set(r.key, r.tile);
        fetched++;
      } else {
        failed++;
      }
    }
  }

  if (!fetched) {
    return { status: 'error', message: 'Elevation data could not be loaded (network error or blocked source). No fake terrain was generated.' };
  }

  // Sample regular grid aligned to exact poster bounds at requested grid resolution (96 / 192 / 384)
  const aspect = Math.max(0.4, Math.min(2.5, (north - south) / Math.max(1e-6, east - west) / Math.max(0.2, Math.cos((((north + south) * 0.5) * Math.PI) / 180))));
  const cols = safeRes;
  const rows = Math.max(32, Math.min(Math.round(safeRes * 1.45), Math.round(cols * aspect)));
  const grid = new Float32Array(cols * rows);
  let minE = Infinity, maxE = -Infinity, valid = 0;

  for (let r = 0; r < rows; r++) {
    const lat = north - (r / (rows - 1)) * (north - south);
    for (let c = 0; c < cols; c++) {
      const lon = west + (c / (cols - 1)) * (east - west);
      const h = sampleDemTiles(tiles, z, lat, lon);
      grid[r * cols + c] = h;
      if (Number.isFinite(h)) {
        valid++;
        if (h < minE) minE = h;
        if (h > maxE) maxE = h;
      }
    }
  }

  if (!valid) {
    return { status: 'nodata', message: 'This area has no valid elevation data (NoData).' };
  }

  const totalWidthM = Math.max(100, cellWidthM * cols);
  const status = failed > 0 ? 'partial' : 'ready';
  const spanM = Math.round(maxE - minE);
  const message = status === 'partial'
    ? `DEM partial (${fetched}/${keys.length} tiles, z${z}, grid ${cols}×${rows}): ${Math.round(minE)}–${Math.round(maxE)} m (${spanM} m relief).`
    : `DEM ready (z${z}, ${keys.length} tile${keys.length === 1 ? '' : 's'}, grid ${cols}×${rows}): ${Math.round(minE)}–${Math.round(maxE)} m (${spanM} m relief).`;

  return {
    status,
    z,
    bounds: { west, south, east, north },
    tileCount: keys.length,
    fetched,
    failed,
    cols,
    rows,
    grid,
    minE,
    maxE,
    cellSizeX: totalWidthM / cols,
    cellSizeY: (totalWidthM * aspect) / rows,
    message,
  };
}

/* ---------- Unified Poster Rendering (Canvas, PNG, SVG, PDF, Print PDF, UHD) ---------- */

function blendSurfaceColor(topo, normE, shade, bgHex) {
  let r, g, b;
  if (topo.hypsometry) {
    [r, g, b] = samplePalette(topo.palette, normE);
  } else {
    [r, g, b] = hexToRgb(bgHex);
  }
  if (topo.hillshade && Number.isFinite(shade) && topo.intensity > 0) {
    const contrastBoost = 0.5 + ((topo.contrast ?? 50) / 100) * 1.1;
    const strength = (topo.intensity / 100) * 0.52 * contrastBoost;
    const alt = topo.sunAlt ?? 45;
    const neutral = Math.sin((alt * Math.PI) / 180);
    const delta = Math.max(-0.55, Math.min(0.32, (shade - neutral) * 1.9 * strength));
    r = r * (1 + delta);
    g = g * (1 + delta);
    b = b * (1 + delta);
  }
  r = Math.round(Math.max(0, Math.min(255, r)) / 3) * 3;
  g = Math.round(Math.max(0, Math.min(255, g)) / 3) * 3;
  b = Math.round(Math.max(0, Math.min(255, b)) / 3) * 3;
  return rgbToHex(r, g, b);
}

/**
 * Draw hypsometry & hillshade surface inside the clipped map box using horizontal RLE-merged rects.
 * Works identically in Canvas preview, PNG, SVG, PDF, Print PDF, and UHD Mockups.
 */
export function drawTopoSurface(pen, topoRaw, dem, data, L, T, view) {
  const topo = validateTopo(topoRaw, { strict: false });
  if (!topo || (!topo.hypsometry && !topo.hillshade)) return;
  if (!dem || !dem.grid || !dem.cols || !dem.rows) return;
  const { map } = L;
  const { west, south, east, north } = dem.bounds;
  const range = Math.max(1, dem.maxE - dem.minE);
  const stepX = Math.max(1, Math.round(dem.cols / 96));
  const stepY = Math.max(1, Math.round(dem.rows / Math.round(96 * (dem.rows / dem.cols))));

  // Convert DEM cell bounds to poster mm using the passed projection helper `dem.toPoster`
  const toPoster = dem.toPoster;
  if (!toPoster) return;
  const [px0, py0] = toPoster(north, west);
  const [px1, py1] = toPoster(south, east);
  const totalW = px1 - px0, totalH = py1 - py0;
  if (totalW <= 0 || totalH <= 0) return;

  const sCols = Math.ceil(dem.cols / stepX);
  const sRows = Math.ceil(dem.rows / stepY);
  const cw = totalW / sCols, ch = totalH / sRows;
  const eps = 0.08; // slight overlap eliminates hairline seams between rects

  for (let sr = 0; sr < sRows; sr++) {
    const ry = py0 + sr * ch;
    if (view && (ry + ch < view.y0 - 1 || ry > view.y1 + 1)) continue;
    const gr = Math.min(dem.rows - 1, sr * stepY);
    let runColor = null, runStart = 0;
    const flush = (endCol) => {
      if (!runColor) return;
      const rx = px0 + runStart * cw;
      const rw = (endCol - runStart) * cw + eps;
      if (!view || (rx + rw >= view.x0 - 1 && rx <= view.x1 + 1)) {
        pen.M(rx, ry);
        pen.L(rx + rw, ry);
        pen.L(rx + rw, ry + ch + eps);
        pen.L(rx, ry + ch + eps);
        pen.Z();
        pen.fill(runColor);
      }
      runColor = null;
    };

    for (let sc = 0; sc < sCols; sc++) {
      const gc = Math.min(dem.cols - 1, sc * stepX);
      const elev = dem.grid[gr * dem.cols + gc];
      if (!Number.isFinite(elev)) { flush(sc); continue; }
      const normE = (elev - dem.minE) / range;
      const shade = topo.hillshade
        ? hornHillshade(dem.grid, dem.cols, dem.rows, gc, gr, dem.cellSizeX, dem.cellSizeY, topo.azimuth, topo.sunAlt ?? 45, 1.6)
        : Math.sin(((topo.sunAlt ?? 45) * Math.PI) / 180);
      const col = blendSurfaceColor(topo, normE, shade, T.land || T.bg);
      if (col !== runColor) { flush(sc); runColor = col; runStart = sc; }
    }
    flush(sCols);
  }
}

/**
 * Draw vector contour lines (major index & minor lines) inside the clipped map box.
 */
export function drawTopoContours(pen, topoRaw, dem, L, T) {
  const topo = validateTopo(topoRaw, { strict: false });
  if (!topo || !topo.contours || !dem || !dem.grid || !dem.toPoster) return;
  const { west, south, east, north } = dem.bounds;
  const [px0, py0] = dem.toPoster(north, west);
  const [px1, py1] = dem.toPoster(south, east);
  const totalW = px1 - px0, totalH = py1 - py0;
  if (totalW <= 0 || totalH <= 0) return;

  const contours = dem.cachedContours && dem.cachedInterval === topo.interval
    ? dem.cachedContours
    : buildContours(dem.grid, dem.cols, dem.rows, topo.interval, MAJOR_EVERY);
  dem.cachedContours = contours;
  dem.cachedInterval = topo.interval;
  if (!contours.length) return;

  const sx = totalW / Math.max(1, dem.cols - 1);
  const sy = totalH / Math.max(1, dem.rows - 1);
  const pal = TOPO_PALETTES[topo.palette] || TOPO_PALETTES.alpine;
  const color = topo.hypsometry ? pal.contour : (T.text || pal.contour);
  const u = L.u;

  // Minor contours first, then major index contours on top
  let hasMinor = false;
  for (const lvl of contours) {
    if (lvl.major) continue;
    for (const [x0, y0, x1, y1] of lvl.segments) {
      pen.M(px0 + x0 * sx, py0 + y0 * sy);
      pen.L(px0 + x1 * sx, py0 + y1 * sy);
      hasMinor = true;
    }
  }
  if (hasMinor) pen.stroke(color, 0.13 * u);

  let hasMajor = false;
  for (const lvl of contours) {
    if (!lvl.major) continue;
    for (const [x0, y0, x1, y1] of lvl.segments) {
      pen.M(px0 + x0 * sx, py0 + y0 * sy);
      pen.L(px0 + x1 * sx, py0 + y1 * sy);
      hasMajor = true;
    }
  }
  if (hasMajor) pen.stroke(color, 0.28 * u);
}

/* ---------- P13.2 Mountain Art & 3D Relief + P14 GPX-on-3D ---------- */

/** Bilinearly sample elevation (m) at (lat, lon) directly from the loaded DEM grid. */
export function sampleGridElev(dem, lat, lon) {
  if (!dem?.grid || !dem.bounds) return NaN;
  const { west, south, east, north } = dem.bounds;
  if (lat < south || lat > north || lon < west || lon > east) return NaN;
  const fx = ((lon - west) / Math.max(1e-9, east - west)) * (dem.cols - 1);
  const fy = ((north - lat) / Math.max(1e-9, north - south)) * (dem.rows - 1);
  const x0 = Math.max(0, Math.min(dem.cols - 1, Math.floor(fx)));
  const y0 = Math.max(0, Math.min(dem.rows - 1, Math.floor(fy)));
  const x1 = Math.min(dem.cols - 1, x0 + 1);
  const y1 = Math.min(dem.rows - 1, y0 + 1);
  const dx = fx - x0, dy = fy - y0;
  const v00 = dem.grid[y0 * dem.cols + x0];
  const v10 = dem.grid[y0 * dem.cols + x1];
  const v01 = dem.grid[y1 * dem.cols + x0];
  const v11 = dem.grid[y1 * dem.cols + x1];
  if (![v00, v10, v01, v11].every(Number.isFinite)) {
    const valid = [v00, v10, v01, v11].filter(Number.isFinite);
    return valid.length ? valid.reduce((a, b) => a + b, 0) / valid.length : NaN;
  }
  return (v00 * (1 - dx) + v10 * dx) * (1 - dy) + (v01 * (1 - dx) + v11 * dx) * dy;
}

const camera = (topo) => ({
  yawRad: ((topo.yaw ?? 0) * Math.PI) / 180,
  pitchRad: (clamp(topo.pitch ?? 42, 10, 80) * Math.PI) / 180,
  lift: 0.22 * clamp(topo.exag ?? 1.8, 0.5, 4.0),
});

/** Width and depth of the DEM area on the ground, as shares of the longer side. A degree of longitude
 *  shortens with latitude, so degrees alone would squash the land. */
export function groundShape(dem) {
  const { west, south, east, north } = dem.bounds;
  const w = (east - west) * Math.cos((((north + south) / 2) * Math.PI) / 180), h = north - south;
  const big = Math.max(1e-9, w, h);
  return { wide: w / big, deep: h / big };
}

/** The grid lines the 3D mesh is built on: at most about 60 each way, whatever was sampled. */
function meshLines(n) {
  const step = Math.max(1, Math.ceil((n - 1) / 58)), out = [];
  for (let i = 0; i < n; i += step) out.push(i);
  if (out[out.length - 1] !== n - 1) out.push(n - 1);
  return out;
}

/** Height of the surface as drawn in 3D (between the mesh corners), so that what lies on it, and what
 *  hides it, is the same ground the eye sees. fx, fy: 0..1 from the west and north edges. */
function meshHeight(dem) {
  const cols = meshLines(dem.cols), rows = meshLines(dem.rows), n = cols.length;
  const v = new Float64Array(n * rows.length);
  rows.forEach((r, j) => cols.forEach((c, i) => {
    const h = dem.grid[r * dem.cols + c];
    v[j * n + i] = Number.isFinite(h) ? h : dem.minE;
  }));
  const sx = cols[1] - cols[0], sy = rows[1] - rows[0];
  return (fx, fy) => {
    const x = clamp(fx, 0, 1) * (dem.cols - 1), y = clamp(fy, 0, 1) * (dem.rows - 1);
    const i = Math.min(n - 2, Math.floor(x / sx)), j = Math.min(rows.length - 2, Math.floor(y / sy));
    const dx = (x - cols[i]) / (cols[i + 1] - cols[i]), dy = (y - rows[j]) / (rows[j + 1] - rows[j]), a = j * n + i;
    return (v[a] * (1 - dx) + v[a + 1] * dx) * (1 - dy) + (v[a + n] * (1 - dx) + v[a + n + 1] * dx) * dy;
  };
}

/**
 * Pure shared 3D projection: maps geographic (lat, lon, elev) into poster (x, y) mm and depth.
 * Used identically by the 3D quad mesh, peak labels, GPX-on-3D track, and Start/Finish/Highest pins.
 */
export function projectPoint3D(lat, lon, elev, dem, topo, map, fit = null) {
  const { west, south, east, north } = dem.bounds;
  const u = (lon - west) / Math.max(1e-9, east - west) - 0.5; // -0.5..+0.5
  const v = 0.5 - (lat - south) / Math.max(1e-9, north - south); // -0.5 (N)..+0.5 (S)
  const range = Math.max(10, dem.maxE - dem.minE);
  const hNorm = Number.isFinite(elev) ? Math.max(0, (elev - dem.minE) / range) : 0;

  const { yawRad, pitchRad, lift } = camera(topo);
  const { wide, deep } = groundShape(dem);

  // Rotate around Z (vertical axis) by yaw, on the ground in its true proportions
  const cs = Math.cos(yawRad), sn = Math.sin(yawRad);
  const rx = u * wide * cs - v * deep * sn;
  const ry = u * wide * sn + v * deep * cs;

  // Scale to fit comfortably inside the poster map frame
  const span = Math.min(map.w, map.h) * 0.78;
  const zHeight = hNorm * span * lift;
  const sx = map.x + map.w / 2 + rx * span;
  const sy = map.y + map.h * 0.56 + ry * span * Math.sin(pitchRad) - zHeight * Math.cos(pitchRad * 0.7);
  if (!fit) return { x: sx, y: sy, depth: ry, z: zHeight };
  return { x: fit.x + (sx - fit.cx) * fit.s, y: fit.y + (sy - fit.cy) * fit.s, depth: ry, z: zHeight };
}

/**
 * Scale and shift that hold the whole turned and tilted terrain inside the map, with room over the
 * summit for its label.
 */
export function view3D(topoRaw, dem, map, u) {
  const topo = validateTopo(topoRaw, { strict: false });
  if (!topo || !dem?.grid || !dem.bounds) return null;
  const { west, south, east, north } = dem.bounds;
  let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
  for (const r of meshLines(dem.rows)) {
    for (const c of meshLines(dem.cols)) {
      const elev = dem.grid[r * dem.cols + c];
      if (!Number.isFinite(elev)) continue;
      const p = projectPoint3D(north - (r / (dem.rows - 1)) * (north - south), west + (c / (dem.cols - 1)) * (east - west), elev, dem, topo, map);
      x0 = Math.min(x0, p.x); x1 = Math.max(x1, p.x); y0 = Math.min(y0, p.y); y1 = Math.max(y1, p.y);
    }
  }
  if (!(x1 > x0 && y1 > y0)) return null;
  const w = map.w - 6 * u, top = map.y + 8 * u, h = map.y + map.h - 3 * u - top;
  const s = Math.min(w / (x1 - x0), h / (y1 - y0));
  return { s, cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, x: map.x + map.w / 2, y: top + h / 2 };
}

/**
 * The 3D terrain as a place to put things on: (lat, lon) → { x, y, visible } or null off it. A point is
 * not visible when nearer ground stands in the line of sight to it. unproject(x, y) goes the other way:
 * the ground seen at a spot of the sheet, or null where the sheet shows none.
 */
export function terrainView(topoRaw, dem, map, fit) {
  const topo = validateTopo(topoRaw, { strict: false });
  const { west, south, east, north } = dem.bounds;
  const height = meshHeight(dem), range = Math.max(10, dem.maxE - dem.minE);
  const { yawRad, pitchRad, lift } = camera(topo), { wide, deep } = groundShape(dem);
  const cs = Math.cos(yawRad), sn = Math.sin(yawRad);
  // Towards the eye, the line of sight climbs this much (in lifted height) per unit of ground.
  const climb = Math.sin(pitchRad) / Math.cos(pitchRad * 0.7);
  const step = 0.25 * Math.min(wide / 58, deep / 58), slack = 0.0001;
  const zOf = (elev) => Math.max(0, (elev - dem.minE) / range) * lift;
  const project = (lat, lon) => {
    if (lat < south || lat > north || lon < west || lon > east) return null;
    const fx = (lon - west) / (east - west), fy = (north - lat) / (north - south);
    const elev = height(fx, fy), z = zOf(elev);
    const X = (fx - 0.5) * wide, Y = (fy - 0.5) * deep;
    // How far towards the eye the sight line stays over the terrain; at its edge the side of the block
    // still stands in the way.
    const room = (from, per) => (per > 0 ? ((1 - from) / per) : per < 0 ? -from / per : Infinity);
    const reach = Math.min(room(fx, sn / wide), room(fy, cs / deep));
    let visible = true;
    for (let t = Math.min(step, reach); visible && t > 1e-9; t = t < reach ? Math.min(t + step, reach) : 0) {
      // t units nearer to the eye on the turned ground, turned back onto the map
      const gx = (X + t * sn) / wide + 0.5, gy = (Y + t * cs) / deep + 0.5, sight = z + t * climb;
      if (sight > lift) break;
      if (zOf(height(gx, gy)) > sight + slack) visible = false;
    }
    const p = projectPoint3D(lat, lon, elev, dem, topo, map, fit);
    return { x: p.x, y: p.y, visible };
  };
  project.unproject = (x, y) => {
    const span = Math.min(map.w, map.h) * 0.78;
    const sx = fit ? fit.cx + (x - fit.x) / fit.s : x, sy = fit ? fit.cy + (y - fit.y) / fit.s : y;
    const rx = (sx - map.x - map.w / 2) / span;
    // Along this line of sight, from the eye backwards: the first ground that reaches up to it.
    const ground = (ry) => {
      const fx = (rx * cs + ry * sn) / wide + 0.5, fy = (ry * cs - rx * sn) / deep + 0.5;
      if (fx < 0 || fx > 1 || fy < 0 || fy > 1) return null;
      const need = (map.y + map.h * 0.56 + ry * span * Math.sin(pitchRad) - sy) / (span * Math.cos(pitchRad * 0.7));
      return { fx, fy, above: zOf(height(fx, fy)) - need };
    };
    const far = 1.5, pace = step;
    for (let ry = far; ry >= -far; ry -= pace) {
      if (!(ground(ry)?.above >= -slack)) continue; // ground met edge-on counts, as it does for sight
      let lo = ry, hi = ry + pace; // at lo the ground reaches the line, at hi it does not yet
      for (let i = 0; i < 20; i++) {
        const mid = (lo + hi) / 2;
        if (ground(mid)?.above >= -slack) lo = mid; else hi = mid;
      }
      const g = ground(lo);
      return { lat: north - g.fy * (north - south), lon: west + g.fx * (east - west) };
    }
    return null;
  };
  return project;
}

/** The lines drawn over the 3D terrain (every third row of the mesh), only where the eye can see them:
 *  an array of polylines of [x, y]. */
export function contourPieces(dem, project) {
  const { west, south, east, north } = dem.bounds;
  const cols = meshLines(dem.cols), rows = meshLines(dem.rows), pieces = [];
  for (let ri = 0; ri < rows.length; ri += 3) {
    const lat = north - (rows[ri] / (dem.rows - 1)) * (north - south);
    const at = (c) => project(lat, Math.min(east, west + (c / (dem.cols - 1)) * (east - west)));
    let piece = null, last = null;
    // Where the line goes out of sight or comes back, between a seen and an unseen column.
    const edge = (seen, unseen) => {
      for (let i = 0; i < 8; i++) {
        const mid = (seen + unseen) / 2;
        if (at(mid).visible) seen = mid; else unseen = mid;
      }
      const q = at(seen);
      return [q.x, q.y];
    };
    for (let ci = 0; ci < cols.length; ci++) {
      const parts = ci ? 4 : 1;
      for (let k = 1; k <= parts; k++) {
        const c = ci ? cols[ci - 1] + ((cols[ci] - cols[ci - 1]) * k) / parts : cols[0];
        const q = at(c);
        if (q.visible) {
          if (!piece) pieces.push(piece = last === null ? [[q.x, q.y]] : [edge(c, last), [q.x, q.y]]);
          else if (k === parts) piece.push([q.x, q.y]);
          piece.end = [q.x, q.y];
        } else if (piece) {
          const [x, y] = edge(last, c), tail = piece[piece.length - 1];
          if (piece.end !== tail && (piece.end[0] !== tail[0] || piece.end[1] !== tail[1])) piece.push(piece.end);
          piece.push([x, y]);
          piece = null;
        }
        last = c;
      }
    }
  }
  return pieces.filter((p) => p.length > 1);
}

/** A plan of the terrain (layered paper): the DEM area laid on the map window, which has its proportions. */
export function planView(dem, map) {
  const { west, south, east, north } = dem.bounds;
  const project = (lat, lon) => (lat < south || lat > north || lon < west || lon > east ? null : {
    x: map.x + ((lon - west) / (east - west)) * map.w, y: map.y + ((north - lat) / (north - south)) * map.h, visible: true,
  });
  project.unproject = (x, y) => (x < map.x || x > map.x + map.w || y < map.y || y > map.y + map.h ? null : {
    lat: north - ((y - map.y) / map.h) * (north - south), lon: west + ((x - map.x) / map.w) * (east - west),
  });
  return project;
}

/** How the ridgelines lie: one scale for east and north, centred, with room above for the lifted heights. */
function ridgeFrame(topo, dem, map, u) {
  const lines = 44;
  const maxLift = (map.h / lines) * 2.8 * (0.6 + clamp(topo.exag ?? 1.8, 0.5, 4.0) * 0.35);
  const { wide, deep } = groundShape(dem);
  const room = { w: map.w * 0.9, h: map.h - maxLift - 8 * u };
  const s = Math.min(room.w / wide, room.h / deep), w = wide * s, h = deep * s;
  return { lines, maxLift, x: map.x + (map.w - w) / 2, y: map.y + maxLift + 4 * u + (room.h - h) / 2, w, h };
}

export function ridgeView(topoRaw, dem, map, u) {
  const topo = validateTopo(topoRaw, { strict: false });
  const { west, south, east, north } = dem.bounds, f = ridgeFrame(topo, dem, map, u), range = Math.max(1, dem.maxE - dem.minE);
  const project = (lat, lon) => {
    if (lat < south || lat > north || lon < west || lon > east) return null;
    const elev = sampleGridElev(dem, lat, lon), norm = Number.isFinite(elev) ? (elev - dem.minE) / range : 0;
    return { x: f.x + ((lon - west) / (east - west)) * f.w, y: f.y + ((north - lat) / (north - south)) * f.h - norm * f.maxLift, visible: true };
  };
  project.unproject = (x, y) => {
    const lon = west + ((x - f.x) / f.w) * (east - west);
    if (lon < west || lon > east) return null;
    // From the front (south) backwards, the first ground drawn at or above the spot.
    const drop = (lat) => project(lat, lon).y - y;
    const pace = (north - south) / 400;
    for (let lat = south; lat <= north; lat += pace) {
      if (drop(lat) > 0) continue;
      let lo = Math.max(south, lat - pace), hi = lat;
      for (let i = 0; i < 20; i++) {
        const mid = (lo + hi) / 2;
        if (drop(mid) > 0) lo = mid; else hi = mid;
      }
      return Math.abs(drop(hi)) < u ? { lat: hi, lon } : null;
    }
    return null;
  };
  return project;
}

/**
 * The track on a terrain drawing. Each part is its own line, followed cell by cell between its points;
 * what the terrain hides is left out and comes back where the track shows again.
 */
export function drawRouteOnTerrain(pen, route, project, dem, { color, halo, u }) {
  const { west, south, east, north } = dem.bounds;
  const cell = Math.min((east - west) / (dem.cols - 1), (north - south) / (dem.rows - 1)) / 2;
  const pieces = [];
  for (const line of routeLines(route)) {
    let piece = null;
    for (let i = 0; i < line.length; i++) {
      const [lat, lon] = line[i], [plat, plon] = line[i - 1] || line[i];
      const n = Math.max(1, Math.ceil(Math.hypot(lat - plat, lon - plon) / cell));
      for (let j = i ? 1 : n; j <= n; j++) {
        const q = project(plat + ((lat - plat) * j) / n, plon + ((lon - plon) * j) / n);
        if (!q?.visible) piece = null;
        else if (!piece) pieces.push(piece = [q]);
        else piece.push(q);
      }
    }
  }
  for (const [ink, width] of [[halo, 1.05 * u], [color, 0.55 * u]]) {
    let any = false;
    for (const piece of pieces) {
      if (piece.length < 2) continue;
      piece.forEach((q, i) => { if (i) pen.L(q.x, q.y); else pen.M(q.x, q.y); });
      any = true;
    }
    if (any) pen.stroke(ink, width);
  }
}

/** Start, finish and highest point. A start and finish on one spot are drawn one inside the other. */
export function drawRouteMarkers(pen, metrics, project, bg, u) {
  if (!metrics) return;
  const at = (p) => (p ? project(p.lat, p.lon) : null);
  const start = at(metrics.startPt), finish = at(metrics.finishPt), high = at(metrics.highestPt);
  const trace = (p, r) => { pen.M(p.x + r, p.y); pen.L(p.x, p.y - r); pen.L(p.x - r, p.y); pen.L(p.x, p.y + r); pen.Z(); };
  // A point behind the terrain keeps its place, drawn as an outline only.
  const mark = (p, outer, inner, color) => {
    if (p.visible === false) {
      trace(p, inner); pen.stroke(bg, 0.75 * u);
      trace(p, inner); pen.stroke(color, 0.34 * u);
    } else {
      trace(p, outer); pen.fill(bg);
      trace(p, inner); pen.fill(color);
    }
  };
  const near = start && finish && Math.hypot(start.x - finish.x, start.y - finish.y) < 2.2 * u;
  if (start) mark(start, (near ? 2.5 : 1.55) * u, (near ? 2.1 : 1.15) * u, '#2D7D46');
  if (finish) mark(finish, (near ? 1.3 : 1.55) * u, (near ? 0.95 : 1.15) * u, '#D93A1E');
  if (high) mark(high, 1.75 * u, 1.3 * u, '#1B1A17');
}

/**
 * Draw 3D Relief rotated & tilted terrain mesh (back-to-front painter's algorithm)
 * with optional draped P14 GPX route, Start/Finish/Highest markers, and peak labels.
 */
export function drawTopo3D(pen, topoRaw, dem, L, T) {
  const topo = validateTopo(topoRaw, { strict: false });
  if (!topo || !dem?.grid || !dem.bounds) return;
  const { map, u } = L;
  const { west, south, east, north } = dem.bounds;
  const range = Math.max(1, dem.maxE - dem.minE);
  const bg = topo.palette === 'ink-mono' ? '#14191F' : (T.bg || '#F5EFE0');

  // Backdrop fill
  pen.M(map.x - 1, map.y - 1); pen.L(map.x + map.w + 1, map.y - 1);
  pen.L(map.x + map.w + 1, map.y + map.h + 1); pen.L(map.x - 1, map.y + map.h + 1); pen.Z();
  pen.fill(bg);

  // Cap rendered 3D mesh to ≤ 62 cols for silky-smooth SVG/PDF/UHD performance even when sampling 384
  const mCols = meshLines(dem.cols), mRows = meshLines(dem.rows), fit = view3D(topo, dem, map, u);

  const proj = (c, r) => {
    const lat = north - (r / (dem.rows - 1)) * (north - south);
    const lon = west + (c / (dem.cols - 1)) * (east - west);
    const elev = dem.grid[r * dem.cols + c];
    return projectPoint3D(lat, lon, elev, dem, topo, map, fit);
  };

  // Build quad list sorted back-to-front by projected depth
  const quads = [];
  for (let ri = 0; ri < mRows.length - 1; ri++) {
    const r0 = mRows[ri], r1 = mRows[ri + 1];
    for (let ci = 0; ci < mCols.length - 1; ci++) {
      const c0 = mCols[ci], c1 = mCols[ci + 1];
      const e00 = dem.grid[r0 * dem.cols + c0];
      if (!Number.isFinite(e00)) continue;
      const p00 = proj(c0, r0), p10 = proj(c1, r0), p11 = proj(c1, r1), p01 = proj(c0, r1);
      const depth = (p00.depth + p10.depth + p11.depth + p01.depth) * 0.25;
      const normE = (e00 - dem.minE) / range;
      const shade = topo.hillshade
        ? hornHillshade(dem.grid, dem.cols, dem.rows, c0, r0, dem.cellSizeX, dem.cellSizeY, topo.azimuth, topo.sunAlt ?? 45, 1.8)
        : Math.sin(((topo.sunAlt ?? 45) * Math.PI) / 180);
      const col = blendSurfaceColor(topo, normE, shade, topo.palette === 'ink-mono' ? '#36414C' : '#E7E0D0');
      quads.push({ p00, p10, p11, p01, depth, col });
    }
  }
  quads.sort((a, b) => a.depth - b.depth);

  // Subtle plinth drop shadow underneath the front edge
  const pal = TOPO_PALETTES[topo.palette] || TOPO_PALETTES.alpine;
  for (const q of quads) {
    pen.M(q.p00.x, q.p00.y); pen.L(q.p10.x, q.p10.y);
    pen.L(q.p11.x, q.p11.y); pen.L(q.p01.x, q.p01.y); pen.Z();
    pen.fill(q.col);
    if (topo.contours) pen.stroke(q.col, 0.08 * u);
  }

  // Soft wireframe contour highlight on elevated ridges, left out where nearer ground hides it
  if (topo.contours) {
    const pieces = contourPieces(dem, terrainView(topo, dem, map, fit));
    for (const piece of pieces) piece.forEach(([x, y], i) => { if (i) pen.L(x, y); else pen.M(x, y); });
    if (pieces.length) pen.stroke(pal.contour, 0.1 * u);
  }
}

/**
 * Draw Layered Paper cut-paper elevation bands with soft drop shadows.
 */
export function drawLayeredPaper(pen, topoRaw, dem, L, T) {
  const topo = validateTopo(topoRaw, { strict: false });
  if (!topo || !dem?.grid || !dem.bounds) return;
  const { map, u } = L;
  const { west, south, east, north } = dem.bounds;
  const range = Math.max(1, dem.maxE - dem.minE);
  const bands = 10;
  const pal = TOPO_PALETTES[topo.palette] || TOPO_PALETTES.alpine;
  const baseCol = topo.palette === 'ink-mono' ? '#1A2027' : (T.bg || '#F5EFE0');
  const shadowCol = topo.palette === 'ink-mono' ? '#0B0F13' : '#C9C1B2';

  pen.M(map.x - 1, map.y - 1); pen.L(map.x + map.w + 1, map.y - 1);
  pen.L(map.x + map.w + 1, map.y + map.h + 1); pen.L(map.x - 1, map.y + map.h + 1); pen.Z();
  pen.fill(baseCol);

  const stepX = Math.max(1, Math.round(dem.cols / 76));
  const stepY = Math.max(1, Math.round(dem.rows / Math.round(76 * (dem.rows / dem.cols))));
  const sCols = Math.ceil(dem.cols / stepX);
  const sRows = Math.ceil(dem.rows / stepY);
  const cw = map.w / sCols, ch = map.h / sRows;
  const shOff = 0.45 * u;

  for (let b = 0; b < bands; b++) {
    const threshold = dem.minE + (b / bands) * range;
    const [r, g, bl] = samplePalette(topo.palette, b / Math.max(1, bands - 1));
    const fillHex = rgbToHex(r, g, bl);

    // Offset shadow pass
    for (let sr = 0; sr < sRows; sr++) {
      const gr = Math.min(dem.rows - 1, sr * stepY);
      const ry = map.y + sr * ch + shOff;
      let runStart = -1;
      for (let sc = 0; sc <= sCols; sc++) {
        const inside = sc < sCols && Number.isFinite(dem.grid[gr * dem.cols + Math.min(dem.cols - 1, sc * stepX)]) && dem.grid[gr * dem.cols + Math.min(dem.cols - 1, sc * stepX)] >= threshold;
        if (inside && runStart < 0) runStart = sc;
        if (!inside && runStart >= 0) {
          const rx = map.x + runStart * cw + shOff;
          const rw = (sc - runStart) * cw + 0.12;
          pen.M(rx, ry); pen.L(rx + rw, ry); pen.L(rx + rw, ry + ch + 0.12); pen.L(rx, ry + ch + 0.12); pen.Z();
          runStart = -1;
        }
      }
    }
    pen.fill(shadowCol);

    // Paper sheet fill pass
    for (let sr = 0; sr < sRows; sr++) {
      const gr = Math.min(dem.rows - 1, sr * stepY);
      const ry = map.y + sr * ch;
      let runStart = -1;
      for (let sc = 0; sc <= sCols; sc++) {
        const inside = sc < sCols && Number.isFinite(dem.grid[gr * dem.cols + Math.min(dem.cols - 1, sc * stepX)]) && dem.grid[gr * dem.cols + Math.min(dem.cols - 1, sc * stepX)] >= threshold;
        if (inside && runStart < 0) runStart = sc;
        if (!inside && runStart >= 0) {
          const rx = map.x + runStart * cw;
          const rw = (sc - runStart) * cw + 0.12;
          pen.M(rx, ry); pen.L(rx + rw, ry); pen.L(rx + rw, ry + ch + 0.12); pen.L(rx, ry + ch + 0.12); pen.Z();
          runStart = -1;
        }
      }
    }
    pen.fill(fillHex);

    // Crisp cut-paper edge contour
    const contours = buildContours(dem.grid, dem.cols, dem.rows, Math.max(10, Math.round(range / bands)), 999);
    let hasEdge = false;
    const lvl = contours.find((c) => Math.abs(c.level - threshold) < range / bands);
    if (lvl) {
      const sx = map.w / Math.max(1, dem.cols - 1);
      const sy = map.h / Math.max(1, dem.rows - 1);
      for (const [x0, y0, x1, y1] of lvl.segments) {
        pen.M(map.x + x0 * sx, map.y + y0 * sy);
        pen.L(map.x + x1 * sx, map.y + y1 * sy);
        hasEdge = true;
      }
      if (hasEdge) pen.stroke(pal.contour, 0.12 * u);
    }
  }
}

/**
 * Draw Ridgeline Art: stacked elevation profiles with hidden-line occlusion fill.
 */
export function drawRidgeline(pen, topoRaw, dem, L, T) {
  const topo = validateTopo(topoRaw, { strict: false });
  if (!topo || !dem?.grid || !dem.bounds) return;
  const { map, u } = L;
  const isDark = topo.palette === 'ink-mono' || T.bg?.toLowerCase().startsWith('#1');
  const bg = isDark ? '#14171C' : (T.bg || '#F5EFE0');
  const strokeCol = isDark ? '#F0ECE2' : ((TOPO_PALETTES[topo.palette] || TOPO_PALETTES.alpine).contour || '#1B1A17');
  const range = Math.max(1, dem.maxE - dem.minE);
  const frame = ridgeFrame(topo, dem, map, u), { lines, maxLift } = frame;

  pen.M(map.x - 1, map.y - 1); pen.L(map.x + map.w + 1, map.y - 1);
  pen.L(map.x + map.w + 1, map.y + map.h + 1); pen.L(map.x - 1, map.y + map.h + 1); pen.Z();
  pen.fill(bg);


  for (let i = 0; i < lines; i++) {
    const gr = Math.min(dem.rows - 1, Math.round((i / (lines - 1)) * (dem.rows - 1)));
    const baseY = frame.y + (i / (lines - 1)) * frame.h;
    const stepX = Math.max(1, Math.ceil(dem.cols / 84));
    const pts = [];
    for (let c = 0; c < dem.cols; c += stepX) {
      const h = dem.grid[gr * dem.cols + c];
      const norm = Number.isFinite(h) ? (h - dem.minE) / range : 0;
      const px = frame.x + (c / Math.max(1, dem.cols - 1)) * frame.w;
      const py = baseY - norm * maxLift;
      pts.push([px, py]);
    }
    if (pts.length < 2) continue;

    // Occlusion mask below ridge line
    pen.M(pts[0][0], baseY + 1.5 * u);
    for (const [px, py] of pts) pen.L(px, py);
    pen.L(pts[pts.length - 1][0], baseY + 1.5 * u);
    pen.Z();
    pen.fill(bg);

    // Crisp ridge stroke
    pts.forEach(([px, py], idx) => {
      if (idx === 0) pen.M(px, py);
      else pen.L(px, py);
    });
    pen.stroke(strokeCol, (isDark ? 0.32 : 0.28) * u);
  }
}

/**
 * Draw summit peak labels (name, elevation m, coordinates) for 2D, 3D Relief, Layered Paper & Ridgeline.
 */
export function drawPeakLabels(pen, topoRaw, dem, L, T, helpers, { project = null, avoid = [] } = {}) {
  const topo = validateTopo(topoRaw, { strict: false });
  if (!topo?.showPeaks || !topo.peaks?.length || !dem?.bounds || !helpers?.setLine || !helpers?.glyph) return;
  const { map, u } = L;
  const { west, south, east, north } = dem.bounds;
  const is3D = (topo.mode || '2d') === '3d-relief';
  const isDark = topo.palette === 'ink-mono' && (is3D || topo.mode === 'ridgeline');
  const bg = isDark ? '#14191F' : (T.bg || '#F5EFE0');
  const fg = isDark ? '#F3ECDC' : (T.text || '#1B1A17');
  const placed = [];
  const pins = [];
  const labels = [];
  const seen = [];
  const bottom = map.y + map.h;

  for (const pk of topo.peaks) {
    if (pk.lat < south || pk.lat > north || pk.lon < west || pk.lon > east) continue;
    let px, py;
    if (project) {
      const q = project(pk.lat, pk.lon);
      if (!q) continue;
      px = q.x; py = q.y;
    } else if (dem.toPoster) {
      [px, py] = dem.toPoster(pk.lat, pk.lon);
    } else continue;
    if (px < map.x + 2 * u || px > map.x + map.w - 2 * u || py < map.y + 2 * u || py > bottom - 2 * u) continue;
    pins.push({ px, py });
    seen.push({ pk, px, py });
  }

  // Every pin is known before the first label is placed, so that no label covers another summit.
  for (const { pk, px, py } of seen) {

    const titleTxt = pk.elev ? `${pk.name} · ${pk.elev} m` : pk.name;
    const coordTxt = `${Math.abs(pk.lat).toFixed(2)}°${pk.lat >= 0 ? 'N' : 'S'} ${Math.abs(pk.lon).toFixed(2)}°${pk.lon >= 0 ? 'E' : 'W'}`;
    const tSet = helpers.setLine(helpers.face, titleTxt, 0.03);
    const cSet = helpers.setLine(helpers.face, coordTxt, 0.02);
    if (!tSet || !tSet.run.length) continue;

    const tSize = 2.0 * u, cSize = 1.3 * u;
    const boxW = Math.max(tSet.width * tSize, (cSet?.width || 0) * cSize) + 2.4 * u;
    const boxH = 5.4 * u;
    // Above the pin; below or beside it where that would hide a marker or another label.
    const clampX = (x) => Math.max(map.x + 2 * u, Math.min(map.x + map.w - boxW - 2 * u, x));
    const spots = [
      [px - boxW / 2, py - boxH - 1.8 * u], [px - boxW / 2, py + 2.0 * u],
      [px + 3 * u, py - boxH / 2], [px - boxW - 3 * u, py - boxH / 2], [px - boxW / 2, py - boxH - 6 * u],
    ].map(([x, y]) => [clampX(x), y]).filter(([x, y]) => y >= map.y + 2 * u && y + boxH <= bottom - u
      && !placed.some((b) => !(x + boxW < b.x || x > b.x + b.w || y + boxH < b.y || y > b.y + b.h)));
    const others = pins.filter((q) => q.px !== px || q.py !== py).map((q) => [q.px, q.py, 1000]);
    const hidden = ([x, y]) => [...avoid, ...others].filter(([ax, ay]) => ax > x - u && ax < x + boxW + u && ay > y - u && ay < y + boxH + u)
      .reduce((n, a) => n + (a[2] || 1), 0);
    if (!spots.length) continue;
    const [lx, ly] = spots.reduce((best, s) => (hidden(s) < hidden(best) ? s : best));
    placed.push({ x: lx, y: ly, w: boxW, h: boxH });
    labels.push({ lx, ly, boxW, boxH, tSet, cSet, tSize, cSize });
  }

  // Pass 1: all summit triangles
  const s = 1.15 * u;
  for (const { px, py } of pins) {
    pen.M(px, py - s * 1.4); pen.L(px + s * 1.2, py + s * 0.8); pen.L(px - s * 1.2, py + s * 0.8); pen.Z();
    pen.fill(bg);
    pen.M(px, py - s); pen.L(px + s * 0.85, py + s * 0.55); pen.L(px - s * 0.85, py + s * 0.55); pen.Z();
    pen.fill('#D93A1E');
  }
  // Pass 2: all label boxes on top (zero overlap from neighboring triangles)
  for (const { lx, ly, boxW, boxH, tSet, cSet, tSize, cSize } of labels) {
    pen.M(lx, ly); pen.L(lx + boxW, ly); pen.L(lx + boxW, ly + boxH); pen.L(lx, ly + boxH); pen.Z();
    pen.fill(bg);
    const tf = tSize / tSet.upm;
    for (const [dx, path] of tSet.run) helpers.glyph(pen, path, lx + 1.2 * u + dx * tf, ly + 2.6 * u, tf);
    pen.fill(fg);
    if (cSet?.run.length) {
      const cf = cSize / cSet.upm;
      for (const [dx, path] of cSet.run) helpers.glyph(pen, path, lx + 1.2 * u + dx * cf, ly + 4.4 * u, cf);
      pen.fill(fg);
    }
  }
}
