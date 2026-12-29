// SPDX-License-Identifier: MIT
// P12.3 Creative Typography: local custom TTF/OTF font validation (magic bytes,
// size limit, zero upload), curved/arc banner text, free overlay positioning,
// ornamental coordinates, and 4 distinct typographic compositions.
// Pure module shared by Canvas preview, PNG, PDF, Print PDF, SVG, and UHD Mockups.

export const MAX_FONT_BYTES = 5 * 1024 * 1024;
export const ARC_TEXT_MAX = 48;
export const OFFSET_LIMIT = 80; // mm
export const CURVE_LIMIT = 100; // -100..+100

export const TYPE_COMPOSITIONS = {
  classic: { name: 'Standard', desc: 'Original studio poster typography.' },
  'editorial-arc': { name: 'Editorial Arc', desc: 'Curved display arc framed above the map.' },
  cartographic: { name: 'Cartographic Crest', desc: 'Ornate compass rules & framed coordinates.' },
  monogram: { name: 'Modern Monogram', desc: 'Fine hairline split with centred crest.' },
};

export const COORD_STYLES = {
  plain: { name: 'Plain' },
  ornate: { name: 'Ornate rules' },
  boxed: { name: 'Framed pill' },
};

const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const tidy = (s) => String(s ?? '').replace(/\p{Cc}+/gu, ' ').trim();
const clamp = (n, min, max) => Math.max(min, Math.min(max, Number(n) || 0));

/** Validate a local font file buffer by magic bytes (TTF / OTF only, max 5 MB). */
export function validateFontBuffer(bytes, fileName = '') {
  const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  if (!buf.byteLength) return { ok: false, error: 'Font file is empty.' };
  if (buf.byteLength > MAX_FONT_BYTES) return { ok: false, error: 'Font exceeds the 5 MB safety limit.' };
  if (buf.byteLength < 12) return { ok: false, error: 'File is too small to be a valid TTF/OTF font.' };

  const sig = ((buf[0] << 24) | (buf[1] << 16) | (buf[2] << 8) | buf[3]) >>> 0;
  const isTtf = sig === 0x00010000 || sig === 0x74727565; // \x00\x01\x00\x00 or 'true'
  const isOtf = sig === 0x4f54544f; // 'OTTO'
  if (!isTtf && !isOtf) {
    return { ok: false, error: 'Only TrueType (.ttf) and OpenType (.otf) font files are supported.' };
  }
  const cleanName = tidy(String(fileName || 'CustomFont').replace(/\.(ttf|otf)$/i, '')).slice(0, 48) || 'CustomFont';
  return { ok: true, format: isOtf ? 'otf' : 'ttf', name: cleanName };
}

/** Validate and normalize a Creative Typography config object (null when inactive). */
export function validateTypography(raw, { strict = false } = {}) {
  const fail = (why) => { if (strict) throw new Error(why); return null; };
  if (raw === undefined || raw === null) return null;
  if (!isObj(raw)) return fail('Its creative typography settings are damaged.');
  const composition = typeof raw.composition === 'string' && Object.hasOwn(TYPE_COMPOSITIONS, raw.composition)
    ? raw.composition : 'classic';
  const coordStyle = typeof raw.coordStyle === 'string' && Object.hasOwn(COORD_STYLES, raw.coordStyle)
    ? raw.coordStyle : 'plain';
  const arcText = tidy(raw.arcText ?? '');
  if ([...arcText].length > ARC_TEXT_MAX) return fail(`Arc text must be ${ARC_TEXT_MAX} characters or fewer.`);
  const arcCurve = Math.round(clamp(raw.arcCurve, -CURVE_LIMIT, CURVE_LIMIT));
  const offsetX = Math.round(clamp(raw.offsetX, -OFFSET_LIMIT, OFFSET_LIMIT) * 10) / 10;
  const offsetY = Math.round(clamp(raw.offsetY, -OFFSET_LIMIT, OFFSET_LIMIT) * 10) / 10;
  const customFontName = raw.customFontName ? tidy(raw.customFontName).slice(0, 48) : '';

  const isDefault = composition === 'classic' && coordStyle === 'plain' && !arcText && arcCurve === 0 && offsetX === 0 && offsetY === 0 && !customFontName;
  if (isDefault) return null;
  return { composition, coordStyle, arcText, arcCurve, offsetX, offsetY, customFontName };
}

export function serializeTypography(t) {
  return validateTypography(t, { strict: false });
}

/**
 * Pure arc-layout math: compute per-glyph centre (x, y) and rotation angle (radians)
 * along a circular arc centred at (cx, cy).
 * curve: -100..+100 (0 = straight horizontal line; + = arch up; - = curve down).
 */
export function layoutArcGlyphs(widths, totalWidth, cx, cy, curve = 0) {
  const c = clamp(curve, -CURVE_LIMIT, CURVE_LIMIT);
  const out = [];
  if (Math.abs(c) < 1 || totalWidth <= 0) {
    let x = cx - totalWidth / 2;
    for (const w of widths) {
      out.push({ x: x + w / 2, y: cy, angle: 0 });
      x += w;
    }
    return out;
  }
  // Map curve% to sweep angle up to ±110°
  const maxSweep = (Math.abs(c) / 100) * (110 * Math.PI / 180);
  const r = totalWidth / maxSweep;
  const sign = c > 0 ? 1 : -1;
  let arcPos = -totalWidth / 2;
  for (const w of widths) {
    const mid = arcPos + w / 2;
    const theta = mid / r;
    const x = cx + r * Math.sin(theta);
    const y = cy + sign * r * (1 - Math.cos(theta));
    const angle = sign * theta;
    out.push({ x, y, angle });
    arcPos += w;
  }
  return out;
}

/** Draw a flat numeric glyph token array (0=M, 1=L, 2=Q, else=Z) rotated around (ox, oy). */
function drawRotatedGlyph(pen, t, tx, ty, f, ox, oy, angle) {
  const cs = Math.cos(angle), sn = Math.sin(angle);
  const rot = (x, y) => {
    const dx = x - ox, dy = y - oy;
    return [ox + dx * cs - dy * sn, oy + dx * sn + dy * cs];
  };
  for (let i = 0; i < t.length;) {
    switch (t[i]) {
      case 0: {
        const [rx, ry] = rot(tx + t[i + 1] * f, ty - t[i + 2] * f);
        pen.M(rx, ry); i += 3; break;
      }
      case 1: {
        const [rx, ry] = rot(tx + t[i + 1] * f, ty - t[i + 2] * f);
        pen.L(rx, ry); i += 3; break;
      }
      case 2: {
        const [x1, y1] = rot(tx + t[i + 1] * f, ty - t[i + 2] * f);
        const [x2, y2] = rot(tx + t[i + 3] * f, ty - t[i + 4] * f);
        pen.Q(x1, y1, x2, y2); i += 5; break;
      }
      default:
        pen.Z(); i++;
    }
  }
}

/** Draw Creative Typography ornaments & optional draggable arc banner inside poster coordinates. */
export function drawTypographyOverlay(pen, state, data, L, T, helpers) {
  const typo = validateTypography(state.typography, { strict: false });
  if (!typo) return;
  const { map, u } = L;
  const { setLine } = helpers;
  const F = data.type.title || data.type.text;
  const cx = map.x + map.w / 2 + typo.offsetX * u;
  const baseTopY = map.y + 8.5 * u + typo.offsetY * u;

  // 1. Optional curved / positioned banner text (pure vector glyph outlines — identical in Canvas, SVG, PDF, UHD!)
  const label = typo.arcText || (typo.composition === 'editorial-arc' ? (state.title || '') : '');
  if (label) {
    const tSet = setLine(F, label, 0.08);
    if (tSet && tSet.run.length) {
      const maxW = map.w * 0.78;
      const size = Math.min(4.6 * u, tSet.width ? maxW / tSet.width : 4.6 * u);
      const f = size / tSet.upm;
      const totalW = tSet.width * size;

      // Compute per-glyph widths from advance positions
      const widths = tSet.run.map(([dx], i) => {
        const nextDx = i + 1 < tSet.run.length ? tSet.run[i + 1][0] : tSet.width * tSet.upm;
        return Math.max(0, (nextDx - dx) * f);
      });
      const pts = layoutArcGlyphs(widths, totalW, cx, baseTopY, typo.arcCurve || (typo.composition === 'editorial-arc' ? 28 : 0));

      // Subtle paper halo behind banner text for crisp legibility over streets
      const haloBoxW = Math.min(map.w - 4 * u, totalW + 6 * u);
      if (Math.abs(typo.arcCurve || (typo.composition === 'editorial-arc' ? 28 : 0)) < 1) {
        const bx = cx - haloBoxW / 2, by = baseTopY - size * 0.95, bh = size * 1.3;
        pen.M(bx, by); pen.L(bx + haloBoxW, by); pen.L(bx + haloBoxW, by + bh); pen.L(bx, by + bh); pen.Z();
        pen.fill(T.bg);
      }

      // Draw each glyph rotated along the arc tangent
      for (let i = 0; i < tSet.run.length; i++) {
        const [, path] = tSet.run[i];
        const w = widths[i];
        const p = pts[i];
        drawRotatedGlyph(pen, path, p.x - w / 2, p.y + size * 0.32, f, p.x, p.y, p.angle);
      }
      pen.stroke(T.bg, 0.9 * u);
      for (let i = 0; i < tSet.run.length; i++) {
        const [, path] = tSet.run[i];
        const w = widths[i];
        const p = pts[i];
        drawRotatedGlyph(pen, path, p.x - w / 2, p.y + size * 0.32, f, p.x, p.y, p.angle);
      }
      pen.fill(T.text);
    }
  }

  // 2. Ornamental composition rules / coordinate framing
  const showRules = typo.coordStyle === 'ornate' || typo.composition === 'cartographic' || typo.composition === 'monogram';
  const showBox = typo.coordStyle === 'boxed';
  if (showRules || showBox) {
    const ry = map.y + map.h - 4.2 * u;
    const rx = map.x + map.w / 2;
    const span = typo.composition === 'monogram' ? map.w * 0.28 : map.w * 0.36;
    if (showBox) {
      const bw = Math.min(map.w * 0.62, span * 2.1), bh = 4.6 * u;
      const bx = rx - bw / 2, by = ry - bh / 2;
      pen.M(bx, by); pen.L(bx + bw, by); pen.L(bx + bw, by + bh); pen.L(bx, by + bh); pen.Z();
      pen.fill(T.bg);
      pen.M(bx, by); pen.L(bx + bw, by); pen.L(bx + bw, by + bh); pen.L(bx, by + bh); pen.Z();
      pen.stroke(T.text, 0.16 * u);
    }
    // Delicate flanking rules + centre diamond crest
    const d = 1.0 * u;
    pen.M(rx - span, ry); pen.L(rx - d * 2.2, ry);
    pen.M(rx + d * 2.2, ry); pen.L(rx + span, ry);
    pen.stroke(T.text, 0.22 * u);
    pen.M(rx, ry - d); pen.L(rx + d, ry); pen.L(rx, ry + d); pen.L(rx - d, ry); pen.Z();
    pen.fill(T.accent);
  }
}
