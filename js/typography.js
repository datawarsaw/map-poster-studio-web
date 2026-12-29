// SPDX-License-Identifier: MIT
// P12.3 Creative Typography + MIC-456:
// - Local custom TTF/OTF (including CFF cubic outlines) parsed in-browser via opentype.js (MIT),
//   converted to consistent Y-up quadratic vector token arrays shared by Canvas preview, PNG,
//   SVG, PDF, Print PDF, and UHD Mockups. Zero upload, zero font file persistence.
// - Checks OS/2 fsType embedding restrictions and reports missing glyphs clearly.
// - Curved/arc banner text, title/banner free positioning with mm hit-testing for mouse/touch drag,
//   ornamental coordinates, and 4 distinct typographic compositions.
import { parse as parseOpenType } from './vendor/opentype.module.min.js';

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
const round1 = (n) => Math.round(n * 10) / 10;

// In-memory only: local user font files are never uploaded or stored in IndexedDB/ZIP.
const loadedFaces = new Map();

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

/**
 * Recursively approximate a cubic Bézier curve (p0, p1, p2, p3) with quadratic Bézier
 * segments [2, cx, cy, ex, ey] in font units (Y-up).
 */
function cubicToQuad(out, x0, y0, x1, y1, x2, y2, x3, y3, tol = 1.0, depth = 0) {
  // Single quadratic control point that matches average tangent
  const cx = (3 * x1 - x0 + 3 * x2 - x3) * 0.25;
  const cy = (3 * y1 - y0 + 3 * y2 - y3) * 0.25;
  // Error bound: max distance between cubic midpoint and quadratic midpoint + control drift
  const cmx = (x0 + 3 * x1 + 3 * x2 + x3) * 0.125;
  const cmy = (y0 + 3 * y1 + 3 * y2 + y3) * 0.125;
  const qmx = (x0 + 2 * cx + x3) * 0.25;
  const qmy = (y0 + 2 * cy + y3) * 0.25;
  const err = Math.hypot(cmx - qmx, cmy - qmy);
  if (err <= tol || depth >= 5) {
    out.push(2, Math.round(cx * 10) / 10, Math.round(cy * 10) / 10, Math.round(x3 * 10) / 10, Math.round(y3 * 10) / 10);
    return;
  }
  // de Casteljau split at t = 0.5
  const x01 = (x0 + x1) * 0.5, y01 = (y0 + y1) * 0.5;
  const x12 = (x1 + x2) * 0.5, y12 = (y1 + y2) * 0.5;
  const x23 = (x2 + x3) * 0.5, y23 = (y2 + y3) * 0.5;
  const x012 = (x01 + x12) * 0.5, y012 = (y01 + y12) * 0.5;
  const x123 = (x12 + x23) * 0.5, y123 = (y12 + y23) * 0.5;
  const x0123 = (x012 + x123) * 0.5, y0123 = (y012 + y123) * 0.5;
  cubicToQuad(out, x0, y0, x01, y01, x012, y012, x0123, y0123, tol, depth + 1);
  cubicToQuad(out, x0123, y0123, x123, y123, x23, y23, x3, y3, tol, depth + 1);
}

/** Convert an opentype.js Path (Y-down) into the studio's flat numeric token array (Y-up). */
function pathToTokens(path, upm) {
  const out = [];
  const tol = Math.max(0.5, upm / 1000);
  let cx = 0, cy = 0;
  for (const cmd of path.commands || []) {
    switch (cmd.type) {
      case 'M': {
        const x = cmd.x, y = -cmd.y;
        out.push(0, Math.round(x * 10) / 10, Math.round(y * 10) / 10);
        cx = x; cy = y;
        break;
      }
      case 'L': {
        const x = cmd.x, y = -cmd.y;
        out.push(1, Math.round(x * 10) / 10, Math.round(y * 10) / 10);
        cx = x; cy = y;
        break;
      }
      case 'Q': {
        const x1 = cmd.x1, y1 = -cmd.y1, x = cmd.x, y = -cmd.y;
        out.push(2, Math.round(x1 * 10) / 10, Math.round(y1 * 10) / 10, Math.round(x * 10) / 10, Math.round(y * 10) / 10);
        cx = x; cy = y;
        break;
      }
      case 'C': {
        const x1 = cmd.x1, y1 = -cmd.y1, x2 = cmd.x2, y2 = -cmd.y2, x = cmd.x, y = -cmd.y;
        cubicToQuad(out, cx, cy, x1, y1, x2, y2, x, y, tol);
        cx = x; cy = y;
        break;
      }
      case 'Z':
        out.push(3);
        break;
      default:
        break;
    }
  }
  return out;
}

/**
 * Parse a local TTF or OTF (including CFF) buffer into a studio-compatible vector face.
 * Enforces OS/2 fsType embedding restrictions (Restricted License & Bitmap-only).
 */
export function parseCustomFont(bytes, fileName = '') {
  const check = validateFontBuffer(bytes, fileName);
  if (!check.ok) return check;
  const buf = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let font;
  try {
    const ab = buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength);
    font = parseOpenType(ab);
  } catch (err) {
    return { ok: false, error: `Could not parse font outlines: ${err?.message || 'unsupported font structure'}.` };
  }
  if (!font || !font.unitsPerEm || !font.glyphs || !font.glyphs.length) {
    return { ok: false, error: 'Font contains no usable vector glyph outlines.' };
  }

  const os2 = font.tables?.os2;
  const fsType = typeof os2?.fsType === 'number' ? os2.fsType : 0;
  // Bit 1 (0x0002): Restricted License embedding
  if ((fsType & 0x0002) !== 0) {
    return { ok: false, error: `Font “${check.name}” forbids embedding (OS/2 fsType Restricted License). Choose a font with embedding rights.` };
  }
  // Bit 9 (0x0200): Bitmap embedding only (no outlines may be embedded)
  if ((fsType & 0x0200) !== 0) {
    return { ok: false, error: `Font “${check.name}” allows bitmap-only embedding (no vector outlines).` };
  }

  const upm = font.unitsPerEm;
  const hGlyph = font.charToGlyphIndex('H') ? font.charToGlyph('H') : null;
  const hBbox = hGlyph ? hGlyph.getBoundingBox() : null;
  const cap = os2?.sCapHeight > 0 ? os2.sCapHeight : (hBbox && hBbox.y2 > 0 ? hBbox.y2 : Math.round(upm * 0.7));
  const glyphCache = new Map();
  const kernCache = new Map();

  const face = {
    name: check.name,
    format: check.format,
    family: font.names?.fontFamily?.en || check.name,
    upm,
    cap,
    fsType,
    has(ch) {
      if (ch === ' ' || ch === '\u00a0') return true;
      return font.charToGlyphIndex(ch) > 0;
    },
    getGlyph(ch) {
      const key = String(ch);
      if (glyphCache.has(key)) return glyphCache.get(key);
      if (key === ' ' || key === '\u00a0') {
        const sp = font.charToGlyph(' ');
        const adv = sp && sp.advanceWidth ? sp.advanceWidth : Math.round(upm * 0.25);
        const val = [adv, []];
        glyphCache.set(key, val);
        return val;
      }
      const idx = font.charToGlyphIndex(key);
      if (!idx) {
        glyphCache.set(key, null);
        return null;
      }
      const g = font.glyphs.get(idx);
      const adv = typeof g.advanceWidth === 'number' ? g.advanceWidth : Math.round(upm * 0.5);
      const tokens = pathToTokens(g.getPath(0, 0, upm), upm);
      const val = [adv, tokens];
      glyphCache.set(key, val);
      return val;
    },
    getKerning(a, b) {
      if (!a || !b) return 0;
      const key = `${a}${b}`;
      if (kernCache.has(key)) return kernCache.get(key);
      const ia = font.charToGlyphIndex(a);
      const ib = font.charToGlyphIndex(b);
      let kv = 0;
      if (ia > 0 && ib > 0) {
        try { kv = font.getKerningValue(font.glyphs.get(ia), font.glyphs.get(ib)) || 0; } catch { kv = 0; }
      }
      kernCache.set(key, kv);
      return kv;
    },
    missingGlyphs(text) {
      const out = [];
      const seen = new Set();
      for (const ch of String(text || '').normalize('NFC')) {
        if (/\s/.test(ch) || seen.has(ch)) continue;
        seen.add(ch);
        if (!this.has(ch)) out.push(ch);
      }
      return out;
    },
  };

  return { ok: true, format: check.format, name: check.name, family: face.family, upm, cap, fsType, face };
}

/** Check which unique non-whitespace characters of `text` are absent from a loaded custom face. */
export function checkFontMissingGlyphs(face, text) {
  if (!face || typeof face.missingGlyphs !== 'function') return [];
  return face.missingGlyphs(text);
}

export function setCustomFontFace(name, face) {
  if (!name || !face) return;
  loadedFaces.set(String(name), face);
}

export function getCustomFontFace(name) {
  if (!name) return null;
  return loadedFaces.get(String(name)) || null;
}

export function clearCustomFontFace(name) {
  if (name) loadedFaces.delete(String(name));
  else loadedFaces.clear();
}

function scaleTokens(t, s) {
  if (s === 1 || !t.length) return t;
  const out = new Array(t.length);
  for (let i = 0; i < t.length;) {
    const op = t[i];
    out[i] = op;
    if (op === 0 || op === 1) {
      out[i + 1] = t[i + 1] * s;
      out[i + 2] = t[i + 2] * s;
      i += 3;
    } else if (op === 2) {
      out[i + 1] = t[i + 1] * s;
      out[i + 2] = t[i + 2] * s;
      out[i + 3] = t[i + 3] * s;
      out[i + 4] = t[i + 4] * s;
      i += 5;
    } else {
      i += 1;
    }
  }
  return out;
}

/**
 * Wrap a parsed custom font face as a studio-compatible `{ upm, cap, g, k }` face object.
 * Any character missing from the custom font falls back to `fallbackFace` scaled to `customFace.upm`.
 */
export function makeCustomFaceAdapter(customFace, fallbackFace) {
  if (!customFace) return fallbackFace;
  const ratio = fallbackFace?.upm ? customFace.upm / fallbackFace.upm : 1;
  const fallbackCache = new Map();
  const g = new Proxy({}, {
    get(_t, prop) {
      if (typeof prop !== 'string') return undefined;
      const custom = customFace.getGlyph(prop);
      if (custom) return custom;
      if (fallbackFace?.g?.[prop]) {
        if (!fallbackCache.has(prop)) {
          const [adv, tokens] = fallbackFace.g[prop];
          fallbackCache.set(prop, [adv * ratio, scaleTokens(tokens, ratio)]);
        }
        return fallbackCache.get(prop);
      }
      return undefined;
    },
    has(_t, prop) {
      if (typeof prop !== 'string') return false;
      return customFace.has(prop) || Boolean(fallbackFace?.g?.[prop]);
    },
  });
  const k = new Proxy({}, {
    get(_t, prop) {
      if (typeof prop !== 'string' || prop.length < 2) return 0;
      const chars = [...prop];
      if (chars.length !== 2) return 0;
      return customFace.getKerning(chars[0], chars[1]);
    },
  });
  return { upm: customFace.upm, cap: customFace.cap, g, k, isCustom: true, customName: customFace.name };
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
  const offsetX = round1(clamp(raw.offsetX, -OFFSET_LIMIT, OFFSET_LIMIT));
  const offsetY = round1(clamp(raw.offsetY, -OFFSET_LIMIT, OFFSET_LIMIT));
  const titleOffsetX = round1(clamp(raw.titleOffsetX, -OFFSET_LIMIT, OFFSET_LIMIT));
  const titleOffsetY = round1(clamp(raw.titleOffsetY, -OFFSET_LIMIT, OFFSET_LIMIT));
  const customFontName = raw.customFontName ? tidy(raw.customFontName).slice(0, 48) : '';

  const isDefault = composition === 'classic' && coordStyle === 'plain' && !arcText
    && arcCurve === 0 && offsetX === 0 && offsetY === 0
    && titleOffsetX === 0 && titleOffsetY === 0 && !customFontName;
  if (isDefault) return null;
  const out = { composition, coordStyle, arcText, arcCurve, offsetX, offsetY, customFontName };
  if (titleOffsetX !== 0) out.titleOffsetX = titleOffsetX;
  if (titleOffsetY !== 0) out.titleOffsetY = titleOffsetY;
  return out;
}

export function serializeTypography(t) {
  return validateTypography(t, { strict: false });
}

/** Return [titleOffsetX, titleOffsetY] in poster mm. */
export function getTitleOffset(state) {
  const typo = validateTypography(state?.typography, { strict: false });
  if (!typo) return [0, 0];
  return [typo.titleOffsetX || 0, typo.titleOffsetY || 0];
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

/** Resolve the effective face for Creative Typography banner text. */
export function resolveBannerFace(state, data) {
  const fallback = data.type.title || data.type.text || data.type[state.lettering];
  const typo = validateTypography(state?.typography, { strict: false });
  const custom = typo?.customFontName ? getCustomFontFace(typo.customFontName) : null;
  return custom ? makeCustomFaceAdapter(custom, fallback) : fallback;
}

/** Resolve the label and effective curvature for the banner text. */
function bannerParams(state) {
  const typo = validateTypography(state?.typography, { strict: false });
  if (!typo) return null;
  const label = typo.arcText || (typo.composition === 'editorial-arc' ? (state.title || '') : '');
  if (!label) return null;
  const curve = typo.arcCurve || (typo.composition === 'editorial-arc' ? 28 : 0);
  return { typo, label, curve };
}

/** Compute the poster-mm bounding box of the banner text (for hit-testing & drag). */
export function bannerBounds(state, data, L, setLineFn) {
  const p = bannerParams(state);
  if (!p) return null;
  const { map, u } = L;
  const F = resolveBannerFace(state, data);
  const tSet = setLineFn(F, p.label, 0.08);
  if (!tSet || !tSet.run.length) return null;
  const maxW = map.w * 0.78;
  const size = Math.min(4.6 * u, tSet.width ? maxW / tSet.width : 4.6 * u);
  const f = size / tSet.upm;
  const totalW = tSet.width * size;
  const cx = map.x + map.w / 2 + p.typo.offsetX * u;
  const baseTopY = map.y + 8.5 * u + p.typo.offsetY * u;
  const widths = tSet.run.map(([dx], i) => {
    const nextDx = i + 1 < tSet.run.length ? tSet.run[i + 1][0] : tSet.width * tSet.upm;
    return Math.max(0, (nextDx - dx) * f);
  });
  const pts = layoutArcGlyphs(widths, totalW, cx, baseTopY, p.curve);
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < pts.length; i++) {
    const hw = widths[i] / 2;
    minX = Math.min(minX, pts[i].x - hw);
    maxX = Math.max(maxX, pts[i].x + hw);
    minY = Math.min(minY, pts[i].y - size * 0.9);
    maxY = Math.max(maxY, pts[i].y + size * 0.6);
  }
  const pad = 2.5 * u;
  return { x: minX - pad, y: minY - pad, w: (maxX - minX) + pad * 2, h: (maxY - minY) + pad * 2 };
}

/** Compute the poster-mm bounding box of the main poster title (for hit-testing & drag). */
export function titleBounds(state, data, L) {
  if (!state?.title?.trim()) return null;
  const { u, m, w, h, map, tall, head } = L;
  const [ox, oy] = getTitleOffset(state);
  const inner = w - 2 * m;
  const pad = 2.0 * u;
  if (state.layout === 'gallery') {
    const foot = L.foot ?? map.y + map.h;
    const base = foot + (tall ? 15.6 : 12.4) * u;
    const bh = (tall ? 11.0 : 9.0) * u;
    return { x: m + ox - pad, y: base - bh + oy - pad, w: inner + pad * 2, h: bh + 2.5 * u + pad * 2 };
  }
  if (state.layout === 'editorial') {
    const base = head - (tall ? 4.6 : 3.8) * u;
    const bh = (tall ? 14.0 : 11.0) * u;
    return { x: m + ox - pad, y: base - bh + oy - pad, w: inner + pad * 2, h: bh + 2.5 * u + pad * 2 };
  }
  // classic
  const top = h - 28 * u;
  const base = top + 13.6 * u;
  const bh = 11.0 * u;
  return { x: m + ox - pad, y: base - bh + oy - pad, w: inner + pad * 2, h: bh + 2.5 * u + pad * 2 };
}

/** Hit-test poster coordinates (mm) against draggable typography items ('arc', 'title', or null). */
export function hitTestTypography(pxMm, pyMm, state, data, L, setLineFn) {
  const b = bannerBounds(state, data, L, setLineFn);
  if (b && pxMm >= b.x && pxMm <= b.x + b.w && pyMm >= b.y && pyMm <= b.y + b.h) return 'arc';
  const t = titleBounds(state, data, L);
  if (t && pxMm >= t.x && pxMm <= t.x + t.w && pyMm >= t.y && pyMm <= t.y + t.h) return 'title';
  return null;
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
  const F = resolveBannerFace(state, data);
  const cx = map.x + map.w / 2 + typo.offsetX * u;
  const baseTopY = map.y + 8.5 * u + typo.offsetY * u;

  // 1. Optional curved / positioned banner text (pure vector glyph outlines — identical in Canvas, SVG, PDF, UHD!)
  const label = typo.arcText || (typo.composition === 'editorial-arc' ? (state.title || '') : '');
  const curve = typo.arcCurve || (typo.composition === 'editorial-arc' ? 28 : 0);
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
      const pts = layoutArcGlyphs(widths, totalW, cx, baseTopY, curve);

      // Subtle paper halo behind straight banner text for crisp legibility over streets
      const haloBoxW = Math.min(map.w - 4 * u, totalW + 6 * u);
      if (Math.abs(curve) < 1) {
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
