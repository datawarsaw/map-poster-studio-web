// SPDX-License-Identifier: MIT
// P20-A: Nordic Destination — vintage travel poster collection.
// Stylized city posters in mid-century Scandinavian screen-print style.
// No GTFS data required. City coordinates from Natural Earth / OSM (already in use).
// Design principles: limited palette (4-6 flat colors), flat color areas, strong typography,
// geometric simplification, clever negative space. Inspired by Come to Finland project
// (Erik Bruun, Rolf Christianson) — principles borrowed, no designs copied.

/** Draw a filled circle using quadratic beziers (the pen has no arc method). */
function discPath(pen, x, y, r) {
  const n = 12, R = r / Math.cos(Math.PI / n);
  pen.M(x + r, y);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / n, b = ((i + 1) * 2 * Math.PI) / n;
    pen.Q(x + R * Math.cos(a), y + R * Math.sin(a), x + r * Math.cos(b), y + r * Math.sin(b));
  }
  pen.Z();
}

/** Draw a half-circle (dome) using quadratic beziers. */
function domePath(pen, x, y, r) {
  const n = 8, R = r / Math.cos(Math.PI / (2 * n));
  pen.M(x - r, y);
  for (let i = 0; i < n; i++) {
    const a = Math.PI + ((i + 0.5) * Math.PI) / n, b = Math.PI + ((i + 1) * Math.PI) / n;
    pen.Q(x + R * Math.cos(a), y + R * Math.sin(a), x + r * Math.cos(b), y + r * Math.sin(b));
  }
  pen.Z();
}

export const VINTAGE_COLLECTIONS = {
  nordic: 'Nordic Destination',
};

// Mid-century Scandinavian palette (inspired by, not copied from, vintage Finnish posters)
export const VINTAGE_PALETTES = {
  helsinki: {
    paper: '#F3EAD3', ink: '#2B2118', accent: '#A83E36',
    sky: '#7FA8C9', water: '#4A7BA6', land: '#E8B67C', sun: '#E8B67C',
    secondary: '#5B8A72', snow: '#F5F0E6',
  },
  rovaniemi: {
    paper: '#F3EAD3', ink: '#2B2118', accent: '#A83E36',
    sky: '#1E3A5F', water: '#2A4A6B', land: '#F5F0E6', sun: '#E8B67C',
    secondary: '#5B8A72', snow: '#F5F0E6', aurora: '#5B8A72',
  },
  tampere: {
    paper: '#F3EAD3', ink: '#2B2118', accent: '#A83E36',
    sky: '#E8B67C', water: '#4A7BA6', land: '#5B8A72', sun: '#A83E36',
    secondary: '#8B6D2E', snow: '#F5F0E6',
  },
  turku: {
    paper: '#F3EAD3', ink: '#2B2118', accent: '#A83E36',
    sky: '#7FA8C9', water: '#4A7BA6', land: '#E8B67C', sun: '#E8B67C',
    secondary: '#5B8A72', snow: '#F5F0E6',
  },
  oulu: {
    paper: '#F3EAD3', ink: '#2B2118', accent: '#A83E36',
    sky: '#1E3A5F', water: '#2A4A6B', land: '#F5F0E6', sun: '#E8B67C',
    secondary: '#5B8A72', snow: '#F5F0E6',
  },
};

export const VINTAGE_PRESETS = [
  {
    id: 'vintage-helsinki',
    collection: 'nordic',
    country: 'Finland',
    mode: 'vintage',
    title: 'Helsinki',
    subtitle: 'Gateway to the Baltic',
    city: 'helsinki',
    lat: 60.1699,
    lon: 24.9384,
    landscape: false,
    theme: 'ivory',
    lettering: 'didone',
    palette: 'helsinki',
    scene: 'harbor',
    tagline: 'Gateway to the Baltic · by sea and by road',
    verified: '2026-12-31',
    note: 'Summer harbor scene with cathedral dome and ferry. Mid-century screen-print style.',
    sources: [
      { name: 'City coordinates: Natural Earth / OpenStreetMap', url: 'https://www.openstreetmap.org/copyright', licence: 'ODbL 1.0' },
      { name: 'Design principles: mid-century Scandinavian screen prints', url: 'https://cometofinland.fi/', licence: 'style reference only' },
    ],
  },
  {
    id: 'vintage-rovaniemi',
    collection: 'nordic',
    country: 'Finland',
    mode: 'vintage',
    title: 'Rovaniemi',
    subtitle: 'Lapland · Arctic Circle',
    city: 'rovaniemi',
    lat: 66.5039,
    lon: 25.7294,
    landscape: false,
    theme: 'atlas',
    lettering: 'didone',
    palette: 'rovaniemi',
    scene: 'arctic',
    tagline: 'The Arctic Circle by coach · winter nights',
    verified: '2026-12-31',
    note: 'Arctic winter scene with aurora borealis, mountains and post bus. 66°33′N.',
    sources: [
      { name: 'City coordinates: Natural Earth / OpenStreetMap', url: 'https://www.openstreetmap.org/copyright', licence: 'ODbL 1.0' },
      { name: 'Design principles: mid-century Scandinavian screen prints', url: 'https://cometofinland.fi/', licence: 'style reference only' },
    ],
  },
  {
    id: 'vintage-tampere',
    collection: 'nordic',
    country: 'Finland',
    mode: 'vintage',
    title: 'Tampere',
    subtitle: 'Between two lakes',
    city: 'tampere',
    lat: 61.4978,
    lon: 23.7610,
    landscape: false,
    theme: 'vistula',
    lettering: 'didone',
    palette: 'tampere',
    scene: 'lakeland',
    tagline: 'Between two lakes · industry & saunas',
    verified: '2026-12-31',
    note: 'Lakeland industrial heritage scene with factories, church spire and sailboat.',
    sources: [
      { name: 'City coordinates: Natural Earth / OpenStreetMap', url: 'https://www.openstreetmap.org/copyright', licence: 'ODbL 1.0' },
      { name: 'Design principles: mid-century Scandinavian screen prints', url: 'https://cometofinland.fi/', licence: 'style reference only' },
    ],
  },
  {
    id: 'vintage-turku',
    collection: 'nordic',
    country: 'Finland',
    mode: 'vintage',
    title: 'Turku',
    subtitle: 'Finland’s oldest city',
    city: 'turku',
    lat: 60.4518,
    lon: 22.2666,
    landscape: true,
    theme: 'ivory',
    lettering: 'didone',
    palette: 'turku',
    scene: 'river',
    tagline: 'Aura river · castle & cathedral',
    verified: '2026-12-31',
    note: 'River scene with Turku castle and cathedral. Finland’s oldest city, former capital.',
    sources: [
      { name: 'City coordinates: Natural Earth / OpenStreetMap', url: 'https://www.openstreetmap.org/copyright', licence: 'ODbL 1.0' },
      { name: 'Design principles: mid-century Scandinavian screen prints', url: 'https://cometofinland.fi/', licence: 'style reference only' },
    ],
  },
  {
    id: 'vintage-oulu',
    collection: 'nordic',
    country: 'Finland',
    mode: 'vintage',
    title: 'Oulu',
    subtitle: 'Gateway to the North',
    city: 'oulu',
    lat: 65.0121,
    lon: 25.4651,
    landscape: true,
    theme: 'atlas',
    lettering: 'grotesk',
    palette: 'oulu',
    scene: 'northern',
    tagline: 'Gateway to the North · Bothnian bay',
    verified: '2026-12-31',
    note: 'Northern coastal scene with Bothnian bay, technology and midnight sun.',
    sources: [
      { name: 'City coordinates: Natural Earth / OpenStreetMap', url: 'https://www.openstreetmap.org/copyright', licence: 'ODbL 1.0' },
      { name: 'Design principles: mid-century Scandinavian screen prints', url: 'https://cometofinland.fi/', licence: 'style reference only' },
    ],
  },
];

/* ---------- scene drawing ---------- */

/**
 * Draw a vintage-style scene into the given box.
 * scene: 'harbor' | 'arctic' | 'lakeland' | 'river' | 'northern'
 * Pure module: only the pen it is given.
 */
export function drawVintageScene(pen, preset, b, T, u, helpers) {
  const pal = VINTAGE_PALETTES[preset.palette] || VINTAGE_PALETTES.helsinki;
  const scene = preset.scene || 'harbor';
  
  // Sky
  pen.M(b.x, b.y); pen.L(b.x + b.w, b.y); pen.L(b.x + b.w, b.y + b.h); pen.L(b.x, b.y + b.h); pen.Z();
  pen.fill(pal.sky);
  
  pen.clip({ ...b, id: `vintage-${preset.id}` });
  
  if (scene === 'harbor') drawHarborScene(pen, b, pal, u);
  else if (scene === 'arctic') drawArcticScene(pen, b, pal, u);
  else if (scene === 'lakeland') drawLakelandScene(pen, b, pal, u);
  else if (scene === 'river') drawRiverScene(pen, b, pal, u);
  else if (scene === 'northern') drawNorthernScene(pen, b, pal, u);
  
  pen.unclip();
  
  // Border
  pen.M(b.x, b.y); pen.L(b.x + b.w, b.y); pen.L(b.x + b.w, b.y + b.h); pen.L(b.x, b.y + b.h); pen.Z();
  pen.stroke(pal.ink, 0.3 * u);
}

function drawHarborScene(pen, b, pal, u) {
  const horizon = b.y + b.h * 0.55;
  
  // Sun
  const sunR = b.w * 0.08;
  discPath(pen, b.x + b.w * 0.75, b.y + b.h * 0.18, sunR);
  pen.fill(pal.sun);
  
  // Water
  pen.M(b.x, horizon); pen.L(b.x + b.w, horizon); pen.L(b.x + b.w, b.y + b.h); pen.L(b.x, b.y + b.h); pen.Z();
  pen.fill(pal.water);
  
  // Water ripples
  for (let i = 0; i < 4; i++) {
    const y = horizon + (b.h - (horizon - b.y)) * (0.15 + i * 0.2);
    pen.M(b.x + b.w * 0.1, y); pen.L(b.x + b.w * 0.9, y);
    pen.stroke(pal.snow, 0.15 * u);
  }
  
  // Cathedral dome (Helsinki landmark)
  const cx = b.x + b.w * 0.5, cy = horizon;
  const domeW = b.w * 0.12, domeH = b.h * 0.08;
  // Dome
  domePath(pen, cx, cy, domeW / 2);
  pen.fill(pal.snow);
  // Cross
  pen.M(cx, cy - domeH - 2 * u); pen.L(cx, cy - domeH - 5 * u);
  pen.stroke(pal.secondary, 0.3 * u);
  pen.M(cx - 1.5 * u, cy - domeH - 3.5 * u); pen.L(cx + 1.5 * u, cy - domeH - 3.5 * u);
  pen.stroke(pal.secondary, 0.3 * u);
  // Base columns
  for (let i = -2; i <= 2; i++) {
    const x = cx + i * domeW * 0.2;
    pen.M(x - 0.5 * u, cy); pen.L(x - 0.5 * u, cy + 3 * u); pen.L(x + 0.5 * u, cy + 3 * u); pen.L(x + 0.5 * u, cy); pen.Z();
    pen.fill(pal.snow);
  }
  
  // Ferry boat
  const fx = b.x + b.w * 0.15, fy = horizon + b.h * 0.15;
  const fw = b.w * 0.15, fh = b.h * 0.04;
  // Hull
  pen.M(fx, fy); pen.L(fx + fw, fy); pen.L(fx + fw * 0.9, fy + fh); pen.L(fx + fw * 0.1, fy + fh); pen.Z();
  pen.fill(pal.accent);
  // Cabin
  pen.M(fx + fw * 0.2, fy - fh * 0.8); pen.L(fx + fw * 0.8, fy - fh * 0.8); pen.L(fx + fw * 0.8, fy); pen.L(fx + fw * 0.2, fy); pen.Z();
  pen.fill(pal.snow);
  // Mast
  pen.M(fx + fw * 0.5, fy - fh * 0.8); pen.L(fx + fw * 0.5, fy - fh * 2);
  pen.stroke(pal.ink, 0.2 * u);
}

function drawArcticScene(pen, b, pal, u) {
  const horizon = b.y + b.h * 0.6;
  
  // Aurora borealis (flowing bands)
  for (let band = 0; band < 3; band++) {
    const yBase = b.y + b.h * (0.1 + band * 0.08);
    const amp = b.h * 0.04;
    pen.M(b.x, yBase);
    for (let i = 0; i <= 20; i++) {
      const x = b.x + (b.w * i) / 20;
      const y = yBase + Math.sin(i * 0.5 + band) * amp;
      pen.L(x, y);
    }
    pen.stroke(band === 1 ? pal.accent : pal.aurora, 0.8 * u - band * 0.2 * u);
  }
  
  // Stars
  for (let i = 0; i < 12; i++) {
    const x = b.x + b.w * ((i * 37) % 100) / 100;
    const y = b.y + b.h * ((i * 53) % 40) / 100;
    discPath(pen, x, y, 0.3 * u);
    pen.fill(pal.snow);
  }
  
  // Mountains (geometric triangles)
  const mountains = [
    { x: 0.1, w: 0.25, h: 0.18 },
    { x: 0.35, w: 0.2, h: 0.14 },
    { x: 0.6, w: 0.28, h: 0.2 },
    { x: 0.85, w: 0.2, h: 0.12 },
  ];
  for (const m of mountains) {
    const mx = b.x + b.w * m.x;
    const mw = b.w * m.w;
    const mh = b.h * m.h;
    pen.M(mx, horizon); pen.L(mx + mw / 2, horizon - mh); pen.L(mx + mw, horizon); pen.Z();
    pen.fill(pal.water);
    // Snow cap
    pen.M(mx + mw * 0.35, horizon - mh * 0.6); pen.L(mx + mw / 2, horizon - mh); pen.L(mx + mw * 0.65, horizon - mh * 0.6); pen.Z();
    pen.fill(pal.snow);
  }
  
  // Snow ground
  pen.M(b.x, horizon); pen.L(b.x + b.w, horizon); pen.L(b.x + b.w, b.y + b.h); pen.L(b.x, b.y + b.h); pen.Z();
  pen.fill(pal.snow);
  
  // Post bus (iconic yellow Finnish post bus)
  const bx = b.x + b.w * 0.4, by = horizon + b.h * 0.12;
  const bw = b.w * 0.2, bh = b.h * 0.06;
  // Body
  pen.M(bx, by); pen.L(bx + bw, by); pen.L(bx + bw, by + bh); pen.L(bx, by + bh); pen.Z();
  pen.fill(pal.accent);
  // Windows
  pen.M(bx + bw * 0.1, by + bh * 0.15); pen.L(bx + bw * 0.9, by + bh * 0.15); pen.L(bx + bw * 0.9, by + bh * 0.45); pen.L(bx + bw * 0.1, by + bh * 0.45); pen.Z();
  pen.fill(pal.sky);
  // Wheels
  for (const wx of [0.2, 0.8]) {
    discPath(pen, bx + bw * wx, by + bh, bh * 0.2);
    pen.fill(pal.ink);
  }
  // Headlight
  discPath(pen, bx + bw, by + bh * 0.6, 0.5 * u);
  pen.fill(pal.sun);
  
  // Arctic circle marker
  const acY = b.y + b.h * 0.3;
  for (let x = b.x; x < b.x + b.w; x += 4 * u) {
    pen.M(x, acY); pen.L(x + 2 * u, acY);
    pen.stroke(pal.snow, 0.1 * u);
  }
}

function drawLakelandScene(pen, b, pal, u) {
  const horizon = b.y + b.h * 0.5;
  
  // Large sun
  const sunR = b.w * 0.1;
  discPath(pen, b.x + b.w * 0.5, b.y + b.h * 0.2, sunR);
  pen.fill(pal.sun);
  
  // Lake
  pen.M(b.x, horizon); pen.L(b.x + b.w, horizon); pen.L(b.x + b.w, b.y + b.h); pen.L(b.x, b.y + b.h); pen.Z();
  pen.fill(pal.water);
  
  // Lake ripples
  for (let i = 0; i < 3; i++) {
    const y = horizon + (b.h - (horizon - b.y)) * (0.2 + i * 0.25);
    pen.M(b.x + b.w * 0.15, y); pen.L(b.x + b.w * 0.85, y);
    pen.stroke(pal.snow, 0.12 * u);
  }
  
  // Factory silhouettes (Tampere industrial heritage)
  const factories = [
    { x: 0.08, w: 0.1, h: 0.12 },
    { x: 0.22, w: 0.07, h: 0.08 },
  ];
  for (const f of factories) {
    const fx = b.x + b.w * f.x;
    const fw = b.w * f.w;
    const fh = b.h * f.h;
    // Building
    pen.M(fx, horizon); pen.L(fx, horizon - fh); pen.L(fx + fw, horizon - fh); pen.L(fx + fw, horizon); pen.Z();
    pen.fill(pal.ink);
    // Chimney
    pen.M(fx + fw * 0.3, horizon - fh); pen.L(fx + fw * 0.3, horizon - fh - 3 * u); pen.L(fx + fw * 0.5, horizon - fh - 3 * u); pen.L(fx + fw * 0.5, horizon - fh); pen.Z();
    pen.fill(pal.ink);
    // Smoke
    discPath(pen, fx + fw * 0.4, horizon - fh - 4 * u, 2 * u);
    pen.fill(pal.ink);
    pen.fillOpacity = 0.3;
    pen.fillOpacity = 1;
  }
  
  // Church spire
  const cx = b.x + b.w * 0.8, cy = horizon;
  const cw = b.w * 0.06, ch = b.h * 0.1;
  // Spire (triangle)
  pen.M(cx - cw / 2, cy); pen.L(cx, cy - ch); pen.L(cx + cw / 2, cy); pen.Z();
  pen.fill(pal.snow);
  // Nave
  pen.M(cx - cw, cy); pen.L(cx - cw, cy + 2 * u); pen.L(cx + cw, cy + 2 * u); pen.L(cx + cw, cy); pen.Z();
  pen.fill(pal.snow);
  
  // Sailboat
  const sx = b.x + b.w * 0.65, sy = horizon + b.h * 0.2;
  const sw = b.w * 0.1, sh = b.h * 0.03;
  // Hull
  pen.M(sx, sy); pen.L(sx + sw, sy); pen.L(sx + sw * 0.85, sy + sh); pen.L(sx + sw * 0.15, sy + sh); pen.Z();
  pen.fill(pal.snow);
  // Mast
  pen.M(sx + sw * 0.5, sy); pen.L(sx + sw * 0.5, sy - sh * 3);
  pen.stroke(pal.ink, 0.15 * u);
  // Sail
  pen.M(sx + sw * 0.5, sy - sh * 3); pen.L(sx + sw * 0.5 + sw * 0.3, sy - sh * 1.5); pen.L(sx + sw * 0.5, sy - sh * 0.5); pen.Z();
  pen.fill(pal.accent);
}

function drawRiverScene(pen, b, pal, u) {
  const horizon = b.y + b.h * 0.45;
  
  // Sun
  const sunR = b.w * 0.07;
  discPath(pen, b.x + b.w * 0.2, b.y + b.h * 0.15, sunR);
  pen.fill(pal.sun);
  
  // River (horizontal band)
  const riverTop = b.y + b.h * 0.55;
  const riverBot = b.y + b.h * 0.75;
  pen.M(b.x, riverTop); pen.L(b.x + b.w, riverTop); pen.L(b.x + b.w, riverBot); pen.L(b.x, riverBot); pen.Z();
  pen.fill(pal.water);
  
  // River banks
  pen.M(b.x, horizon); pen.L(b.x + b.w, horizon); pen.L(b.x + b.w, riverTop); pen.L(b.x, riverTop); pen.Z();
  pen.fill(pal.land);
  pen.M(b.x, riverBot); pen.L(b.x + b.w, riverBot); pen.L(b.x + b.w, b.y + b.h); pen.L(b.x, b.y + b.h); pen.Z();
  pen.fill(pal.land);
  
  // Turku Castle (massive square fortress)
  const kx = b.x + b.w * 0.15, ky = riverTop;
  const kw = b.w * 0.15, kh = b.h * 0.12;
  pen.M(kx, ky); pen.L(kx, ky - kh); pen.L(kx + kw, ky - kh); pen.L(kx + kw, ky); pen.Z();
  pen.fill(pal.ink);
  // Tower
  pen.M(kx + kw * 0.7, ky - kh); pen.L(kx + kw * 0.7, ky - kh - 3 * u); pen.L(kx + kw * 0.9, ky - kh - 3 * u); pen.L(kx + kw * 0.9, ky - kh); pen.Z();
  pen.fill(pal.ink);
  
  // Turku Cathedral (spire)
  const cx = b.x + b.w * 0.7, cy = riverTop;
  const cw = b.w * 0.05, ch = b.h * 0.15;
  pen.M(cx - cw / 2, cy); pen.L(cx, cy - ch); pen.L(cx + cw / 2, cy); pen.Z();
  pen.fill(pal.snow);
  pen.M(cx - cw, cy); pen.L(cx - cw, cy + 2 * u); pen.L(cx + cw, cy + 2 * u); pen.L(cx + cw, cy); pen.Z();
  pen.fill(pal.snow);
  
  // River boat
  const bx = b.x + b.w * 0.45, by = riverTop + (riverBot - riverTop) * 0.4;
  const bw = b.w * 0.12, bh = b.h * 0.03;
  pen.M(bx, by); pen.L(bx + bw, by); pen.L(bx + bw * 0.9, by + bh); pen.L(bx + bw * 0.1, by + bh); pen.Z();
  pen.fill(pal.accent);
}

function drawNorthernScene(pen, b, pal, u) {
  const horizon = b.y + b.h * 0.55;
  
  // Midnight sun (low on horizon)
  const sunR = b.w * 0.06;
  discPath(pen, b.x + b.w * 0.7, horizon - sunR * 0.5, sunR);
  pen.fill(pal.sun);
  
  // Sea (Bothnian bay)
  pen.M(b.x, horizon); pen.L(b.x + b.w, horizon); pen.L(b.x + b.w, b.y + b.h); pen.L(b.x, b.y + b.h); pen.Z();
  pen.fill(pal.water);
  
  // Sea ripples
  for (let i = 0; i < 4; i++) {
    const y = horizon + (b.h - (horizon - b.y)) * (0.15 + i * 0.2);
    pen.M(b.x + b.w * 0.05, y); pen.L(b.x + b.w * 0.95, y);
    pen.stroke(pal.snow, 0.1 * u);
  }
  
  // Distant shoreline
  pen.M(b.x, horizon); 
  for (let i = 0; i <= 10; i++) {
    const x = b.x + (b.w * i) / 10;
    const y = horizon - Math.sin(i * 0.7) * 2 * u;
    pen.L(x, y);
  }
  pen.L(b.x + b.w, horizon); pen.Z();
  pen.fill(pal.land);
  
  // Modern building (Oulu technology)
  const bx = b.x + b.w * 0.15, by = horizon;
  const bw = b.w * 0.08, bh = b.h * 0.1;
  pen.M(bx, by); pen.L(bx, by - bh); pen.L(bx + bw, by - bh); pen.L(bx + bw, by); pen.Z();
  pen.fill(pal.ink);
  // Windows (grid)
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < 2; c++) {
      const wx = bx + bw * (0.2 + c * 0.4);
      const wy = by - bh * (0.2 + r * 0.25);
      pen.M(wx, wy); pen.L(wx + bw * 0.15, wy); pen.L(wx + bw * 0.15, wy + bh * 0.1); pen.L(wx, wy + bh * 0.1); pen.Z();
      pen.fill(pal.sun);
    }
  }
}

/* ---------- card drawing (scene.js integration) ---------- */

/** Validate a vintage preset into a clean state object. */
export function validateVintage(raw, { strict = false } = {}) {
  if (!raw || typeof raw !== 'object') return null;
  const preset = VINTAGE_PRESETS.find((p) => p.id === raw.id);
  if (!preset) return strict ? null : null;
  return {
    id: preset.id,
    title: preset.title,
    subtitle: preset.subtitle,
    city: preset.city,
    lat: preset.lat,
    lon: preset.lon,
    landscape: preset.landscape,
    theme: preset.theme,
    lettering: preset.lettering,
    palette: preset.palette,
    scene: preset.scene,
    tagline: preset.tagline,
    sources: preset.sources,
  };
}

/** Draw the vintage poster card: scene + title block. Called from scene.js draw(). */
export function drawVintageCard(pen, vintage, L, T, helpers) {
  const card = L.card;
  if (!card || !vintage) return;
  const u = L.u;
  const pal = VINTAGE_PALETTES[vintage.palette] || VINTAGE_PALETTES.helsinki;
  const b = { x: card.x, y: card.y, w: card.w, h: card.h };

  // Paper background
  pen.M(b.x, b.y); pen.L(b.x + b.w, b.y); pen.L(b.x + b.w, b.y + b.h); pen.L(b.x, b.y + b.h); pen.Z();
  pen.fill(pal.paper);

  // Scene area (upper portion)
  const sceneH = b.h * 0.55;
  const sceneBox = { x: b.x + 4 * u, y: b.y + 4 * u, w: b.w - 8 * u, h: sceneH };
  drawVintageScene(pen, vintage, sceneBox, T, u, helpers);

  // Title block (lower portion)
  const titleY = b.y + sceneH + 10 * u;
  const pad = 6 * u;

  // City name (large, uppercase)
  writeVintageText(pen, helpers, vintage.title.toUpperCase(), b.x + pad, titleY + 8 * u, 6.5 * u, pal.ink, 0, b.w - 2 * pad);

  // Subtitle (accent color, uppercase, letter-spaced)
  writeVintageText(pen, helpers, vintage.subtitle.toUpperCase(), b.x + pad, titleY + 15 * u, 2.2 * u, pal.accent, 0, b.w - 2 * pad);

  // Tagline (italic, muted)
  writeVintageText(pen, helpers, vintage.tagline, b.x + pad, titleY + 21 * u, 1.6 * u, pal.ink, 0, b.w - 2 * pad);

  // Series marker (top right)
  writeVintageText(pen, helpers, 'NORDIC SERIES', b.x + b.w - pad, b.y + 6 * u, 1.2 * u, pal.ink, 1, 30 * u);

  // Sources (bottom, well below tagline)
  const sources = (vintage.sources || []).map((s) => `${s.name}, ${s.licence}`).join(' · ');
  if (sources) {
    writeVintageText(pen, helpers, sources, b.x + pad, b.y + b.h - 3 * u, 0.9 * u, pal.ink, 0, b.w - 2 * pad);
  }
}

/** Write text using the helpers, following the rail.js write() pattern. */
function writeVintageText(pen, helpers, text, x, y, size, color, align = 0, max = Infinity) {
  if (!text) return 0;
  try {
    const set = helpers.setLine(helpers.face, helpers.plain ? helpers.plain(text) : text, 0.02);
    const s = Math.min(size, set.width ? max / set.width : size), f = s / set.upm;
    for (const [dx, path] of set.run) helpers.glyph(pen, path, x - set.width * s * align + dx * f, y, f);
    if (set.run.length) pen.fill(color);
    return set.width * s;
  } catch {
    return 0;
  }
}
