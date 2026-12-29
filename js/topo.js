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

export const DEFAULT_TOPO = {
  enabled: false,
  style: 'swiss-relief',
  palette: 'alpine',
  contours: true,
  hillshade: true,
  hypsometry: true,
  interval: 50,
  intensity: 65,
  azimuth: 315,
};

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, Number(v) || 0));
const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);

/** Validate and normalize a Topographic Art config object (null when inactive). */
export function validateTopo(raw, { strict = false } = {}) {
  const fail = (why) => { if (strict) throw new Error(why); return null; };
  if (raw === undefined || raw === null) return null;
  if (!isObj(raw)) return fail('Its topographic settings are damaged.');
  const enabled = Boolean(raw.enabled);
  const style = typeof raw.style === 'string' && Object.hasOwn(TOPO_STYLES, raw.style) ? raw.style : DEFAULT_TOPO.style;
  const palette = typeof raw.palette === 'string' && Object.hasOwn(TOPO_PALETTES, raw.palette) ? raw.palette : TOPO_STYLES[style].palette;
  const contours = raw.contours !== undefined ? Boolean(raw.contours) : true;
  const hillshade = raw.hillshade !== undefined ? Boolean(raw.hillshade) : true;
  const hypsometry = raw.hypsometry !== undefined ? Boolean(raw.hypsometry) : true;
  const rawInt = Math.round(Number(raw.interval) || DEFAULT_TOPO.interval);
  const interval = CONTOUR_INTERVALS.includes(rawInt) ? rawInt : CONTOUR_INTERVALS.reduce((a, b) => (Math.abs(b - rawInt) < Math.abs(a - rawInt) ? b : a));
  const intensity = Math.round(clamp(raw.intensity ?? DEFAULT_TOPO.intensity, 0, 100));
  const azimuth = ((Math.round(Number(raw.azimuth ?? DEFAULT_TOPO.azimuth)) % 360) + 360) % 360;
  if (!enabled) return null;
  return { enabled: true, style, palette, contours, hillshade, hypsometry, interval, intensity, azimuth };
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
export async function loadDemForFrame(bounds, signal) {
  const { west, south, east, north, cellWidthM = 100 } = bounds;
  if (typeof navigator !== 'undefined' && navigator.onLine === false) {
    return { status: 'offline', message: 'Offline — elevation tiles cannot be fetched without a connection.' };
  }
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

  // Sample regular grid aligned to exact poster bounds
  const aspect = Math.max(0.4, Math.min(2.5, (north - south) / Math.max(1e-6, east - west) / Math.max(0.2, Math.cos((((north + south) * 0.5) * Math.PI) / 180))));
  const cols = CONTOUR_COLS;
  const rows = Math.max(32, Math.min(140, Math.round(cols * aspect)));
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
    ? `DEM partial (${fetched}/${keys.length} tiles, z${z}): ${Math.round(minE)}–${Math.round(maxE)} m (${spanM} m relief).`
    : `DEM ready (z${z}, ${keys.length} tile${keys.length === 1 ? '' : 's'}): ${Math.round(minE)}–${Math.round(maxE)} m (${spanM} m relief).`;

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
    const strength = (topo.intensity / 100) * 0.48;
    // Neutral illumination = 0.71 (45° sun on flat ground); brighten sunlit slopes, gently shade shadows
    const delta = Math.max(-0.4, Math.min(0.26, (shade - 0.71) * 1.9 * strength));
    r = r * (1 + delta);
    g = g * (1 + delta);
    b = b * (1 + delta);
  }
  // Slight quantization keeps SVG/PDF compact while remaining smooth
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
  const stepX = 1;
  const stepY = 1;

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
        ? hornHillshade(dem.grid, dem.cols, dem.rows, gc, gr, dem.cellSizeX, dem.cellSizeY, topo.azimuth, 45, 1.6)
        : 0.71;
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
