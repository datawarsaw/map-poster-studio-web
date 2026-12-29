// SPDX-License-Identifier: MIT
// P12.0 My Places: multiple custom map-anchored places with icons, labels, dates,
// sizes, styles, colours, and deterministic label collision avoidance.
// Pure module: shared by Canvas preview, PNG, PDF, Print PDF, SVG, and UHD Mockups.

export const PLACE_ICONS = {
  pin: { name: 'Pin' },
  heart: { name: 'Heart' },
  home: { name: 'Home' },
  star: { name: 'Star' },
  ring: { name: 'Ring' },
  baby: { name: 'Heartburst' },
  compass: { name: 'Compass' },
  cap: { name: 'Cap' },
};

export const PLACE_SIZES = {
  s: { name: 'Small', scale: 0.78 },
  m: { name: 'Medium', scale: 1.0 },
  l: { name: 'Large', scale: 1.28 },
};

export const PLACE_STYLES = {
  badge: { name: 'Badge' },
  pin: { name: 'Solid' },
  minimal: { name: 'Minimal' },
};

export const PLACE_SWATCHES = ['#B23A24', '#1F4B6E', '#3A6B52', '#8B6D2E', '#2A2520', '#7B3F61'];
export const MAX_PLACES = 16;
export const PLACE_LABEL_MAX = 40;
export const PLACE_DATE_MAX = 24;

const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const tidy = (s) => String(s ?? '').replace(/\p{Cc}+/gu, ' ').trim();
const HEX_RE = /^#[0-9a-fA-F]{6}$/;

/** Small SVG paths for UI icon pickers (viewBox "-1.3 -1.3 2.6 2.6"). */
export const PLACE_ICON_PATHS = {
  pin: 'M0 1.08 Q-0.22 0.63 -0.68 0.10 Q-0.98 -0.28 -0.70 -0.74 Q0 -1.28 0.70 -0.74 Q0.98 -0.28 0.68 0.10 Q0.22 0.63 0 1.08 Z',
  heart: 'M0 0.90 Q-1.08 0.18 -1.00 -0.35 Q-0.95 -0.92 -0.44 -0.88 Q-0.12 -0.85 0 -0.50 Q0.12 -0.85 0.44 -0.88 Q0.95 -0.92 1.00 -0.35 Q1.08 0.18 0 0.90 Z',
  home: 'M0 -0.95 L1.02 -0.05 L0.72 -0.05 L0.72 0.88 L-0.72 0.88 L-0.72 -0.05 L-1.02 -0.05 Z',
  star: 'M0 -1.02 L0.26 -0.35 L0.97 -0.31 L0.42 0.14 L0.60 0.83 L0 0.45 L-0.60 0.83 L-0.42 0.14 L-0.97 -0.31 L-0.26 -0.35 Z',
  ring: 'M0 -0.98 L0.24 -0.72 L0 -0.48 L-0.24 -0.72 Z M0 -0.42 A0.66 0.66 0 1 0 0 0.90 A0.66 0.66 0 1 0 0 -0.42 Z',
  baby: 'M0 -0.98 L0.22 -0.30 L0.94 -0.30 L0.36 0.12 L0.58 0.82 L0 0.40 L-0.58 0.82 L-0.36 0.12 L-0.94 -0.30 L-0.22 -0.30 Z',
  compass: 'M0 -0.98 L0.34 0 L0 0.98 L-0.34 0 Z',
  cap: 'M0 -0.78 L1.08 -0.22 L0 0.34 L-1.08 -0.22 Z M-0.62 0.12 L-0.62 0.62 L0 0.90 L0.62 0.62 L0.62 0.12',
};

/** Validate and normalize a single custom place entry. */
export function validatePlace(raw, { strict = false } = {}) {
  const fail = (why) => { if (strict) throw new Error(why); return null; };
  if (!isObj(raw)) return fail('A custom place entry is damaged.');
  if (!Number.isFinite(raw.lat) || !Number.isFinite(raw.lon)) return fail('A custom place has invalid coordinates.');
  if (Math.abs(raw.lat) > 85.001 || Math.abs(raw.lon) > 180) return fail('A custom place is out of geographic range.');
  const label = tidy(raw.label ?? '');
  if ([...label].length > PLACE_LABEL_MAX) return fail(`Place label must be ${PLACE_LABEL_MAX} characters or fewer.`);
  const date = tidy(raw.date ?? '');
  if ([...date].length > PLACE_DATE_MAX) return fail(`Place date must be ${PLACE_DATE_MAX} characters or fewer.`);
  const icon = typeof raw.icon === 'string' && Object.hasOwn(PLACE_ICONS, raw.icon) ? raw.icon : 'pin';
  const size = typeof raw.size === 'string' && Object.hasOwn(PLACE_SIZES, raw.size) ? raw.size : 'm';
  const style = typeof raw.style === 'string' && Object.hasOwn(PLACE_STYLES, raw.style) ? raw.style : 'badge';
  const color = typeof raw.color === 'string' && HEX_RE.test(raw.color) ? raw.color.toUpperCase() : '';
  const id = typeof raw.id === 'string' && raw.id.trim() ? raw.id.trim().slice(0, 48) : `pl-${Math.round(raw.lat * 1e5)}-${Math.round(raw.lon * 1e5)}`;
  return { id, lat: raw.lat, lon: raw.lon, label, date, icon, size, style, color };
}

/** Validate an array of places. Returns [] if absent/null. */
export function validatePlaces(raw, { strict = false } = {}) {
  const fail = (why) => { if (strict) throw new Error(why); return []; };
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw)) return fail('Its places list is damaged.');
  if (raw.length > MAX_PLACES) return fail(`A poster can hold at most ${MAX_PLACES} custom places.`);
  const out = [];
  for (const item of raw) {
    const clean = validatePlace(item, { strict });
    if (clean) out.push(clean);
  }
  return out;
}

/** Serialize places cleanly for project JSON (omits empty optional fields). */
export function serializePlaces(list) {
  const clean = validatePlaces(list, { strict: false });
  if (!clean.length) return null;
  return clean.map((p) => ({
    id: p.id,
    lat: Number(p.lat.toFixed(6)),
    lon: Number(p.lon.toFixed(6)),
    ...(p.label && { label: p.label }),
    ...(p.date && { date: p.date }),
    icon: p.icon,
    size: p.size,
    style: p.style,
    ...(p.color && { color: p.color }),
  }));
}

const overlapArea = (a, b) => {
  const ox = Math.max(0, Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x));
  const oy = Math.max(0, Math.min(a.y + a.h, b.y + b.h) - Math.max(a.y, b.y));
  return ox * oy;
};

/**
 * Deterministic automatic label collision avoidance inside mapBox.
 * Each item: { id, mx, my, r, w, h }.
 * Returns Array<{ id, x, y, w, h, collided }>.
 */
export function layoutPlaceLabels(items, mapBox, pad = 1.2) {
  const placed = [];
  const markerBoxes = items.map((it) => ({
    id: it.id, x: it.mx - it.r, y: it.my - it.r, w: it.r * 2, h: it.r * 2,
  }));
  const clampRect = (x, y, w, h) => ({
    x: Math.max(mapBox.x + pad, Math.min(mapBox.x + mapBox.w - pad - w, x)),
    y: Math.max(mapBox.y + pad, Math.min(mapBox.y + mapBox.h - pad - h, y)),
    w, h,
  });

  for (const it of items) {
    const gap = it.r + 1.15;
    const candidates = [
      [it.mx + gap, it.my - it.h / 2],              // right
      [it.mx - gap - it.w, it.my - it.h / 2],       // left
      [it.mx - it.w / 2, it.my + gap],              // below
      [it.mx - it.w / 2, it.my - gap - it.h],       // above
      [it.mx + gap * 0.85, it.my - gap * 0.85 - it.h], // top-right
      [it.mx + gap * 0.85, it.my + gap * 0.55],     // bottom-right
      [it.mx - gap * 0.85 - it.w, it.my - gap * 0.85 - it.h], // top-left
      [it.mx - gap * 0.85 - it.w, it.my + gap * 0.55], // bottom-left
    ];

    let best = null;
    let bestScore = Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const rect = clampRect(candidates[i][0], candidates[i][1], it.w, it.h);
      let score = i * 0.05; // prefer natural reading order
      // Penalize moving away from original un-clamped candidate
      score += (Math.abs(rect.x - candidates[i][0]) + Math.abs(rect.y - candidates[i][1])) * 0.2;
      for (const p of placed) score += overlapArea(rect, p) * 12;
      for (const m of markerBoxes) score += overlapArea(rect, m) * (m.id === it.id ? 25 : 8);
      if (score < bestScore) { bestScore = score; best = rect; }
    }
    const collided = placed.some((p) => overlapArea(best, p) > 0.01);
    placed.push({ id: it.id, ...best, collided });
  }
  return placed;
}

function drawDisc(pen, x, y, r) {
  const n = 12, R = r / Math.cos(Math.PI / n);
  pen.M(x + r, y);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / n, b = ((i + 1) * 2 * Math.PI) / n;
    pen.Q(x + R * Math.cos(a), y + R * Math.sin(a), x + r * Math.cos(b), y + r * Math.sin(b));
  }
  pen.Z();
}

export function traceIcon(pen, icon, x, y, s) {
  switch (icon) {
    case 'heart':
      pen.M(x, y + 0.88 * s);
      pen.Q(x - 1.05 * s, y + 0.16 * s, x - 0.98 * s, y - 0.34 * s);
      pen.Q(x - 0.92 * s, y - 0.90 * s, x - 0.42 * s, y - 0.86 * s);
      pen.Q(x - 0.12 * s, y - 0.82 * s, x, y - 0.48 * s);
      pen.Q(x + 0.12 * s, y - 0.82 * s, x + 0.42 * s, y - 0.86 * s);
      pen.Q(x + 0.92 * s, y - 0.90 * s, x + 0.98 * s, y - 0.34 * s);
      pen.Q(x + 1.05 * s, y + 0.16 * s, x, y + 0.88 * s);
      pen.Z();
      return;
    case 'home':
      pen.M(x, y - 0.92 * s);
      pen.L(x + 0.98 * s, y - 0.04 * s);
      pen.L(x + 0.68 * s, y - 0.04 * s);
      pen.L(x + 0.68 * s, y + 0.84 * s);
      pen.L(x - 0.68 * s, y + 0.84 * s);
      pen.L(x - 0.68 * s, y - 0.04 * s);
      pen.L(x - 0.98 * s, y - 0.04 * s);
      pen.Z();
      return;
    case 'star':
    case 'baby':
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = (i % 2 === 0 ? 0.98 : 0.42) * s;
        const px = x + r * Math.cos(a), py = y + r * Math.sin(a);
        if (i === 0) pen.M(px, py); else pen.L(px, py);
      }
      pen.Z();
      return;
    case 'ring':
      drawDisc(pen, x, y + 0.12 * s, 0.68 * s);
      return;
    case 'compass':
      pen.M(x, y - 0.96 * s); pen.L(x + 0.36 * s, y); pen.L(x, y + 0.96 * s); pen.L(x - 0.36 * s, y); pen.Z();
      return;
    case 'cap':
      pen.M(x, y - 0.72 * s); pen.L(x + 1.02 * s, y - 0.16 * s); pen.L(x, y + 0.38 * s); pen.L(x - 1.02 * s, y - 0.16 * s); pen.Z();
      return;
    case 'pin':
    default:
      pen.M(x, y + 0.92 * s);
      pen.Q(x - 0.24 * s, y + 0.50 * s, x - 0.66 * s, y - 0.04 * s);
      pen.Q(x - 0.92 * s, y - 0.42 * s, x - 0.66 * s, y - 0.80 * s);
      pen.Q(x, y - 1.24 * s, x + 0.66 * s, y - 0.80 * s);
      pen.Q(x + 0.92 * s, y - 0.42 * s, x + 0.66 * s, y - 0.04 * s);
      pen.Q(x + 0.24 * s, y + 0.50 * s, x, y + 0.92 * s);
      pen.Z();
  }
}

/** Draw all custom My Places markers and collision-free labels inside the map clip. */
export function drawPlaces(pen, state, data, L, T, helpers) {
  const places = validatePlaces(state.places, { strict: false });
  if (!places.length) return;
  const { map, u } = L;
  const { fromLatLon, setLine, glyph } = helpers;
  const k = map.w / 2 / (state.half * (L.zoom || 1));
  const F = data.type.text;

  // 1. Project markers and draw them
  const projected = [];
  for (const p of places) {
    const [wx, wy] = fromLatLon(data.meta.origin, p.lat, p.lon);
    const mx = map.x + map.w / 2 + (wx - state.cx) * k;
    const my = map.y + map.h / 2 - (wy - state.cy) * k;
    const sz = (PLACE_SIZES[p.size]?.scale || 1.0) * u;
    const col = p.color || T.accent;
    const r = p.style === 'minimal' ? 1.5 * sz : 2.9 * sz;

    if (p.style === 'badge') {
      drawDisc(pen, mx, my, r + 0.7 * u); pen.fill(T.bg);
      drawDisc(pen, mx, my, r); pen.fill(col);
      traceIcon(pen, p.icon, mx, my, r * 0.52); pen.fill(T.bg);
      if (p.icon === 'ring') {
        drawDisc(pen, mx, my + 0.06 * r, r * 0.2); pen.fill(col);
      }
    } else if (p.style === 'minimal') {
      drawDisc(pen, mx, my, r + 0.65 * u); pen.fill(T.bg);
      drawDisc(pen, mx, my, r); pen.fill(col);
    } else {
      traceIcon(pen, p.icon, mx, my, 2.35 * sz); pen.stroke(T.bg, 1.05 * u);
      traceIcon(pen, p.icon, mx, my, 2.35 * sz); pen.fill(col);
      if (p.icon === 'pin') { drawDisc(pen, mx, my - 0.65 * sz, 0.58 * sz); pen.fill(T.bg); }
      if (p.icon === 'ring') { drawDisc(pen, mx, my + 0.28 * sz, 0.72 * sz); pen.fill(T.bg); }
    }
    projected.push({ place: p, mx, my, r, col, sz });
  }

  // 2. Measure labels for automatic collision avoidance
  const labelItems = [];
  const labelMeta = new Map();
  for (const item of projected) {
    const { place: p, mx, my, r, sz } = item;
    if (!p.label && !p.date) continue;
    const lblSize = 1.95 * Math.max(0.88, sz / u) * u;
    const dtSize = 1.32 * Math.max(0.88, sz / u) * u;
    const lSet = p.label ? setLine(F, p.label, 0.01) : null;
    const dSet = p.date ? setLine(F, p.date, 0.04) : null;
    const padX = 1.7 * u, padY = 1.15 * u;
    const lw = lSet ? lSet.width * lblSize : 0;
    const dw = dSet ? dSet.width * dtSize : 0;
    const lineGap = lSet && dSet ? 0.65 * u : 0;
    const textH = (lSet ? lblSize * 0.82 : 0) + lineGap + (dSet ? dtSize * 0.82 : 0);
    const w = Math.min(map.w * 0.48, Math.max(lw, dw) + padX * 2);
    const h = textH + padY * 2;
    labelItems.push({ id: p.id, mx, my, r, w, h });
    labelMeta.set(p.id, { lSet, dSet, lblSize, dtSize, padX, padY, lineGap });
  }

  const placed = layoutPlaceLabels(labelItems, map, 1.8 * u);
  for (const box of placed) {
    const m = labelMeta.get(box.id);
    if (!m) continue;
    // Background pill + thin rule
    pen.M(box.x, box.y); pen.L(box.x + box.w, box.y); pen.L(box.x + box.w, box.y + box.h); pen.L(box.x, box.y + box.h); pen.Z();
    pen.fill(T.bg);
    pen.M(box.x, box.y); pen.L(box.x + box.w, box.y); pen.L(box.x + box.w, box.y + box.h); pen.L(box.x, box.y + box.h); pen.Z();
    pen.stroke(T.text, 0.14 * u);

    const tx = box.x + m.padX;
    let curY = box.y + m.padY;
    if (m.lSet && m.lSet.run.length) {
      const f = m.lblSize / m.lSet.upm;
      const baseY = curY + m.lblSize * 0.78;
      for (const [dx, path] of m.lSet.run) glyph(pen, path, tx + dx * f, baseY, f);
      pen.fill(T.text);
      curY += m.lblSize * 0.82 + m.lineGap;
    }
    if (m.dSet && m.dSet.run.length) {
      const f = m.dtSize / m.dSet.upm;
      const baseY = curY + m.dtSize * 0.78;
      for (const [dx, path] of m.dSet.run) glyph(pen, path, tx + dx * f, baseY, f);
      pen.fill(T.text);
    }
  }
}
