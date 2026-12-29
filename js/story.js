// SPDX-License-Identifier: MIT
// Personal story marker: one optional local pin (heart, home, star or pin) with
// optional date and short dedication. Pure module: zero imports, shared by preview,
// PNG, PDF, SVG, print and project validation.

export const STORY_SHAPES = {
  heart: { name: 'Heart' },
  home: { name: 'Home' },
  star: { name: 'Star' },
  pin: { name: 'Pin' },
};

export const STORY_SHAPE_KEYS = Object.keys(STORY_SHAPES);
export const DATE_MAX = 24;
export const DEDICATION_MAX = 40;
export const STORY_LIMITS = { date: DATE_MAX, dedication: DEDICATION_MAX };

const tidy = (s) => s.replace(/\p{Cc}+/gu, ' ').trim();
const isObject = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const charLen = (s) => [...s].length;

/** Validate and normalize a raw story value.
 *  Returns a clean story object, or null when absent/null.
 *  When strict=true, throws Error with a human-readable message on invalid input. */
export function validateStory(raw, { strict = false } = {}) {
  const fail = (why) => {
    if (strict) throw new Error(why);
    return null;
  };
  if (raw === undefined || raw === null) return null;
  if (!isObject(raw)) return fail('Its personal story marker is damaged.');
  if (typeof raw.shape !== 'string' || !Object.hasOwn(STORY_SHAPES, raw.shape)) {
    return fail('Its story marker shape is not one this studio has.');
  }
  if (!Number.isFinite(raw.lat) || !Number.isFinite(raw.lon)) {
    return fail('Its story marker position is damaged.');
  }
  if (Math.abs(raw.lat) > 85.001 || Math.abs(raw.lon) > 180) {
    return fail('Its story marker position is out of range.');
  }
  const dateRaw = raw.date === undefined ? '' : raw.date;
  const dedRaw = raw.dedication === undefined ? '' : raw.dedication;
  if (typeof dateRaw !== 'string' || charLen(dateRaw) > DATE_MAX) {
    return fail(`Its story date must be ${DATE_MAX} characters or fewer.`);
  }
  if (typeof dedRaw !== 'string' || charLen(dedRaw) > DEDICATION_MAX) {
    return fail(`Its story dedication must be ${DEDICATION_MAX} characters or fewer.`);
  }
  return {
    shape: raw.shape,
    lat: raw.lat,
    lon: raw.lon,
    date: tidy(dateRaw),
    dedication: tidy(dedRaw),
  };
}

/** Return a plain copy suitable for storage/export, or null. */
export function serializeStory(story) {
  const clean = validateStory(story, { strict: false });
  if (!clean) return null;
  const out = { shape: clean.shape, lat: clean.lat, lon: clean.lon };
  if (clean.date) out.date = clean.date;
  if (clean.dedication) out.dedication = clean.dedication;
  return out;
}

/** Parse a user-typed latitude or longitude string (accepts comma or dot). */
export function parseCoordinate(text, limit) {
  const s = String(text ?? '').trim().replace(',', '.');
  if (!s) return NaN;
  const v = Number(s);
  return Number.isFinite(v) && Math.abs(v) <= limit ? v : NaN;
}

/** Small SVG path data strings for UI shape pickers (viewBox "-1.3 -1.3 2.6 2.6"). */
export const STORY_ICON_PATHS = {
  heart: 'M0 0.92 Q-1.12 0.18 -1.04 -0.36 Q-0.98 -0.96 -0.45 -0.92 Q-0.12 -0.88 0 -0.52 Q0.12 -0.88 0.45 -0.92 Q0.98 -0.96 1.04 -0.36 Q1.12 0.18 0 0.92 Z',
  home: 'M0 -0.96 L1.05 -0.05 L0.74 -0.05 L0.74 0.88 L-0.74 0.88 L-0.74 -0.05 L-1.05 -0.05 Z',
  star: (() => {
    const pts = [];
    for (let i = 0; i < 10; i++) {
      const a = -Math.PI / 2 + (i * Math.PI) / 5;
      const r = i % 2 === 0 ? 1.05 : 0.45;
      pts.push(`${i === 0 ? 'M' : 'L'}${(r * Math.cos(a)).toFixed(3)} ${(r * Math.sin(a)).toFixed(3)}`);
    }
    return `${pts.join(' ')} Z`;
  })(),
  pin: 'M0 1.08 Q-0.22 0.63 -0.68 0.10 Q-0.98 -0.28 -0.70 -0.74 Q0 -1.28 0.70 -0.74 Q0.98 -0.28 0.68 0.10 Q0.22 0.63 0 1.08 Z',
};

/* ---------- shared pen geometry ---------- */

export function traceShape(pen, shape, x, y, s) {
  switch (shape) {
    case 'heart':
      pen.M(x, y + 0.92 * s);
      pen.Q(x - 1.12 * s, y + 0.18 * s, x - 1.04 * s, y - 0.36 * s);
      pen.Q(x - 0.98 * s, y - 0.96 * s, x - 0.45 * s, y - 0.92 * s);
      pen.Q(x - 0.12 * s, y - 0.88 * s, x, y - 0.52 * s);
      pen.Q(x + 0.12 * s, y - 0.88 * s, x + 0.45 * s, y - 0.92 * s);
      pen.Q(x + 0.98 * s, y - 0.96 * s, x + 1.04 * s, y - 0.36 * s);
      pen.Q(x + 1.12 * s, y + 0.18 * s, x, y + 0.92 * s);
      pen.Z();
      return;
    case 'home':
      pen.M(x, y - 0.96 * s);
      pen.L(x + 1.05 * s, y - 0.05 * s);
      pen.L(x + 0.74 * s, y - 0.05 * s);
      pen.L(x + 0.74 * s, y + 0.88 * s);
      pen.L(x - 0.74 * s, y + 0.88 * s);
      pen.L(x - 0.74 * s, y - 0.05 * s);
      pen.L(x - 1.05 * s, y - 0.05 * s);
      pen.Z();
      return;
    case 'star':
      for (let i = 0; i < 10; i++) {
        const a = -Math.PI / 2 + (i * Math.PI) / 5;
        const r = (i % 2 === 0 ? 1.05 : 0.45) * s;
        const px = x + r * Math.cos(a), py = y + r * Math.sin(a);
        if (i === 0) pen.M(px, py); else pen.L(px, py);
      }
      pen.Z();
      return;
    case 'pin':
    default:
      // Bottom tip rests exactly on (x, y)
      pen.M(x, y);
      pen.Q(x - 0.22 * s, y - 0.45 * s, x - 0.68 * s, y - 0.98 * s);
      pen.Q(x - 0.98 * s, y - 1.36 * s, x - 0.70 * s, y - 1.82 * s);
      pen.Q(x, y - 2.36 * s, x + 0.70 * s, y - 1.82 * s);
      pen.Q(x + 0.98 * s, y - 1.36 * s, x + 0.68 * s, y - 0.98 * s);
      pen.Q(x + 0.22 * s, y - 0.45 * s, x, y);
      pen.Z();
  }
}

function smallDisc(pen, x, y, r) {
  const n = 10, R = r / Math.cos(Math.PI / n);
  pen.M(x + r, y);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / n, b = ((i + 1) * 2 * Math.PI) / n;
    pen.Q(x + R * Math.cos(a), y + R * Math.sin(a), x + r * Math.cos(b), y + r * Math.sin(b));
  }
  pen.Z();
}

export function traceShapeDetail(pen, shape, x, y, s, bg) {
  if (shape === 'pin') {
    smallDisc(pen, x, y - 1.38 * s, 0.33 * s);
    pen.fill(bg);
  } else if (shape === 'home') {
    pen.M(x - 0.20 * s, y + 0.88 * s);
    pen.L(x - 0.20 * s, y + 0.24 * s);
    pen.L(x + 0.20 * s, y + 0.24 * s);
    pen.L(x + 0.20 * s, y + 0.88 * s);
    pen.Z();
    pen.fill(bg);
  }
}

function storyPlaque(story, data, L, { setLine }) {
  if (!story.dedication && !story.date) return null;
  const { map, u } = L;
  const F = data.type.text;
  const padX = 2.4 * u, padY = 1.7 * u, iconS = 1.35 * u, iconGap = 1.8 * u;
  const iconCol = iconS * 2.1 + iconGap;
  const maxBoxW = Math.max(20 * u, map.w - 8 * u);
  const maxTextW = maxBoxW - 2 * padX - iconCol;

  const dedSet = story.dedication ? setLine(F, story.dedication, 0.01) : null;
  const dateSet = story.date ? setLine(F, story.date, 0.06) : null;
  const dedSize = dedSet ? Math.min(2.1 * u, dedSet.width ? maxTextW / dedSet.width : 2.1 * u) : 0;
  const dateSize = dateSet
    ? Math.min((dedSet ? 1.45 : 1.95) * u, dateSet.width ? maxTextW / dateSet.width : 1.95 * u)
    : 0;
  const dedW = dedSet ? dedSet.width * dedSize : 0;
  const dateW = dateSet ? dateSet.width * dateSize : 0;
  const textW = Math.max(dedW, dateW);
  const lineGap = dedSet && dateSet ? 1.0 * u : 0;
  const textH = (dedSet ? dedSize * 0.82 : 0) + lineGap + (dateSet ? dateSize * 0.82 : 0);

  const boxW = Math.min(maxBoxW, 2 * padX + iconCol + textW);
  const boxH = Math.max(iconS * 2.2 + padY * 1.4, textH + 2 * padY);
  return { boxW, boxH, dedSet, dateSet, dedSize, dateSize, textH, lineGap, padX, iconS, iconCol };
}

const plaqueBox = ({ boxW, boxH }, { map, u }, atTop) => ({
  x: map.x + (map.w - boxW) / 2, y: atTop ? map.y + 3.2 * u : map.y + map.h - 3.2 * u - boxH, w: boxW, h: boxH,
});

/** The edge of the map with fewer points { x, y, r } under the plaque; the foot when equal. */
function plaqueAtTop(plaque, L, points) {
  const under = (b) => points.filter((p) => p.x + p.r > b.x && p.x - p.r < b.x + b.w && p.y + p.r > b.y && p.y - p.r < b.y + b.h).length;
  return under(plaqueBox(plaque, L, true)) < under(plaqueBox(plaque, L, false));
}

/** Where the plaque of a terrain drawing will stand, so that labels keep off it; null without one. */
export function storyPlaqueBox(state, data, L, helpers, points) {
  const story = validateStory(state.story, { strict: false });
  const plaque = story && storyPlaque(story, data, L, helpers);
  return plaque ? plaqueBox(plaque, L, plaqueAtTop(plaque, L, points)) : null;
}

/** Draw the personal story marker (and optional dedication/date plaque) inside the map clip. */
export function drawStory(pen, state, data, L, T, helpers, { plaqueOnly = false, avoid = null } = {}) {
  const story = validateStory(state.story, { strict: false });
  if (!story) return;
  const { map, u } = L;
  const { fromLatLon, setLine, glyph } = helpers;

  const [wx, wy] = fromLatLon(data.meta.origin, story.lat, story.lon);
  const k = map.w / 2 / (state.half * (L.zoom || 1)); // mm per metre
  const mx = map.x + map.w / 2 + (wx - state.cx) * k;
  const my = map.y + map.h / 2 - (wy - state.cy) * k;

  // Draw the marker with a uniform paper halo (works identically on Canvas, PDF, SVG, Print).
  const s = 2.6 * u;
  const halo = 1.15 * u;
  if (!plaqueOnly) { // on a terrain drawing the marker stands with the other points
    traceShape(pen, story.shape, mx, my, s);
    pen.stroke(T.bg, halo);
    traceShape(pen, story.shape, mx, my, s);
    pen.fill(T.accent);
    traceShapeDetail(pen, story.shape, mx, my, s, T.bg);
  }

  // Optional caption plaque for dedication and/or date.
  const plaque = storyPlaque(story, data, L, helpers);
  if (!plaque) return;
  const { boxW, boxH, dedSet, dateSet, dedSize, dateSize, textH, lineGap, padX, iconS, iconCol } = plaque;
  const bx = map.x + (map.w - boxW) / 2;
  // Flip plaque to the top edge if the marker is sitting in the lower 30% of the map; on a terrain
  // drawing, to whichever edge hides no point.
  const box = plaqueBox(plaque, L, avoid ? plaqueAtTop(plaque, L, avoid) : my > map.y + map.h * 0.7);
  const by = box.y;

  // Background plaque + crisp border
  pen.M(bx, by); pen.L(bx + boxW, by); pen.L(bx + boxW, by + boxH); pen.L(bx, by + boxH); pen.Z();
  pen.fill(T.bg);
  pen.M(bx, by); pen.L(bx + boxW, by); pen.L(bx + boxW, by + boxH); pen.L(bx, by + boxH); pen.Z();
  pen.stroke(T.text, 0.16 * u);

  // Small matching shape icon on the left side of the plaque
  const ix = bx + padX + iconS;
  const iy = story.shape === 'pin' ? by + boxH / 2 + iconS * 1.05 : by + boxH / 2;
  traceShape(pen, story.shape, ix, iy, iconS);
  pen.fill(T.accent);
  traceShapeDetail(pen, story.shape, ix, iy, iconS, T.bg);

  // Dedication & date lines
  const tx = bx + padX + iconCol;
  const topY = by + (boxH - textH) / 2;
  if (dedSet && dedSet.run.length) {
    const f = dedSize / dedSet.upm;
    const baseY = topY + dedSize * 0.78;
    for (const [dx, path] of dedSet.run) glyph(pen, path, tx + dx * f, baseY, f);
    pen.fill(T.text);
  }
  if (dateSet && dateSet.run.length) {
    const f = dateSize / dateSet.upm;
    const baseY = dedSet ? topY + dedSize * 0.82 + lineGap + dateSize * 0.78 : topY + dateSize * 0.78;
    for (const [dx, path] of dateSet.run) glyph(pen, path, tx + dx * f, baseY, f);
    pen.fill(T.text);
  }
}
