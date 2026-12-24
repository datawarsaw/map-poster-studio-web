// SPDX-License-Identifier: MIT
// Everything that decides what a poster looks like. Units are millimetres on paper.
// The same draw() feeds the screen, the PNG, the PDF and the print sheet through a "pen".

export const SIZES = {
  a4: { label: 'A4 · 210 × 297 mm', w: 210, h: 297 },
  a3: { label: 'A3 · 297 × 420 mm', w: 297, h: 420 },
  a2: { label: 'A2 · 420 × 594 mm', w: 420, h: 594 },
  '50x70': { label: '50 × 70 cm', w: 500, h: 700 },
  square: { label: 'Square · 300 × 300 mm', w: 300, h: 300 },
};

// roads: motorway, trunk + primary, secondary, tertiary, local
export const THEMES = {
  ivory: { name: 'Ivory', bg: '#F5EFE0', text: '#1B1A17', water: '#CFCBBB', park: '#E7E1CD', accent: '#D93A1E', roads: ['#1B1A17', '#1B1A17', '#2E2C27', '#4B4840', '#7B766A'] },
  ink: { name: 'Ink', bg: '#17181B', text: '#F3ECDC', water: '#2B2E34', park: '#1F2124', accent: '#E8472A', roads: ['#F3ECDC', '#F3ECDC', '#D6CFBF', '#A8A296', '#6D6A64'] },
  vermillion: { name: 'Vermillion', bg: '#C9321A', text: '#FFF6E6', water: '#A62510', park: '#BE2D16', accent: '#17181B', roads: ['#FFF6E6', '#FFF6E6', '#FBDCC8', '#F2B9A0', '#E38E74'] },
  arteries: { name: 'Arteries', bg: '#F5EFE0', text: '#1B1A17', water: '#D9D5C6', park: '#EBE6D5', accent: '#1B1A17', roads: ['#D93A1E', '#D93A1E', '#DD5B40', '#8F897B', '#B3AD9E'] },
  vistula: { name: 'Vistula', bg: '#EEF0EA', text: '#17344A', water: '#2C5F80', park: '#DCE3D3', accent: '#D93A1E', roads: ['#17344A', '#17344A', '#2F4A5D', '#587080', '#8B9CA6'] },
  blueprint: { name: 'Blueprint', bg: '#1C3F75', text: '#F2F5FA', water: '#163360', park: '#22487F', accent: '#FF7A5C', roads: ['#F2F5FA', '#F2F5FA', '#CBD8EA', '#9DB4D3', '#6C8ABA'] },
};

export const LETTERING = {
  didone: { name: 'Didone', caps: false, track: -0.012 },
  grotesk: { name: 'Grotesk', caps: true, track: 0.05 },
  condensed: { name: 'Condensed', caps: true, track: 0.012 },
};

/** Printed on every poster and written into every file. Live maps bring their own in meta.credit. */
export const HOME_CREDIT = { text: 'Map data © OpenStreetMap contributors, ODbL', url: 'www.openstreetmap.org/copyright', links: [] };
export const creditOf = (data) => data.meta.credit || HOME_CREDIT;
export const MIN_HALF = 600;
export const LIVE_MAX_HALF = 12500; // widest live map: 25 km across
const ROAD_MM = [2.05, 1.6, 1.15, 0.78, 0.46]; // at A3 width, 6 km across

/* ---------- data ---------- */

export const LAYERS = ['water', 'parks', 'road0', 'road1', 'road2', 'road3', 'road4'];

export async function loadData(base) {
  const get = async (path) => {
    const r = await fetch(new URL(path, base));
    if (!r.ok) throw new Error(`${path}: HTTP ${r.status}`);
    return r;
  };
  const [meta, bin, type] = await Promise.all([
    get('data/warsaw.json').then((r) => r.json()),
    get('data/warsaw.bin').then((r) => r.arrayBuffer()),
    get('data/type.json').then((r) => r.json()),
  ]);
  const bytes = new Uint8Array(bin);
  let at = 0;
  const layers = {};
  for (const { name, count, bytes: size } of meta.layers) {
    layers[name] = decode(bytes, at, count, meta.step);
    at += size;
  }
  if (at !== bytes.length) throw new Error('warsaw.bin does not match warsaw.json');
  return { meta, layers, type };
}

function decode(b, at, count, step) {
  const varint = () => {
    let n = 0, shift = 0, c;
    do { c = b[at++]; n |= (c & 127) << shift; shift += 7; } while (c > 127);
    return n;
  };
  const delta = () => { const n = varint(); return (n >>> 1) ^ -(n & 1); };
  let x = 0, y = 0;
  const shapes = new Array(count);
  for (let i = 0; i < count; i++) {
    const rings = new Array(varint());
    const box = [Infinity, Infinity, -Infinity, -Infinity];
    for (let r = 0; r < rings.length; r++) {
      const n = varint(), pts = new Float32Array(n * 2);
      for (let p = 0; p < n; p++) {
        x += delta(); y += delta();
        const X = pts[p * 2] = x * step, Y = pts[p * 2 + 1] = y * step;
        if (X < box[0]) box[0] = X; if (Y < box[1]) box[1] = Y;
        if (X > box[2]) box[2] = X; if (Y > box[3]) box[3] = Y;
      }
      rings[r] = pts;
    }
    shapes[i] = { rings, box };
  }
  return shapes;
}

/* ---------- layout ---------- */

export function layout(state) {
  let { w, h } = SIZES[state.size];
  if (state.landscape) [w, h] = [h, w];
  const u = Math.min(w, h) / 100;
  const m = 6 * u, block = 28 * u;
  const map = state.border
    ? { x: m, y: m, w: w - 2 * m, h: h - m - block }
    : { x: 0, y: 0, w, h: h - block };
  return { w, h, u, m, map };
}

/** Keep the map window inside the packaged data. Live maps load more instead, so only size and latitude are limited. */
export function clampView(state, { live, half, origin }) {
  const { map } = layout(state), ratio = map.h / map.w;
  if (live) {
    const lat = Math.max(-85, Math.min(85, toLatLon(origin, 0, state.cy)[0]));
    return {
      half: Math.min(LIVE_MAX_HALF, Math.max(MIN_HALF, state.half)), max: LIVE_MAX_HALF,
      cx: state.cx, cy: (lat - origin.lat) * origin.mPerLat,
    };
  }
  const max = Math.min(half, half / ratio);
  const hw = Math.min(max, Math.max(MIN_HALF, state.half));
  const lim = (v, r) => Math.max(-half + r, Math.min(half - r, v));
  return { half: hw, max, cx: lim(state.cx, hw), cy: lim(state.cy, hw * ratio) };
}

/** Half side of the square a view needs, in metres from its own centre. */
export function reach(state) {
  const { map } = layout(state);
  return state.half * Math.max(1, map.h / map.w);
}

const wrap = (lon) => (lon >= -180 && lon < 180 ? lon : ((((lon + 180) % 360) + 360) % 360) - 180);
export const toLatLon = (o, x, y) => [o.lat + y / o.mPerLat, wrap(o.lon + x / o.mPerLon)];
export const fromLatLon = (o, lat, lon) => [wrap(lon - o.lon) * o.mPerLon, (lat - o.lat) * o.mPerLat];

/** 33.9249° S   18.4241° E */
export function coordinates(lat, lon, gap = '   ', digits = 4) {
  return `${Math.abs(lat).toFixed(digits)}° ${lat < 0 ? 'S' : 'N'}${gap}${Math.abs(lon).toFixed(digits)}° ${lon < 0 ? 'W' : 'E'}`;
}

export function missingGlyphs(type, text) {
  return [...new Set([...text.normalize('NFC')].filter((c) => !type.text.g[c] || !type.didone.g[c]))];
}

/** Swap accented letters the typefaces lack for their plain form (Hà Nội becomes Hà Noi). */
export function simplify(type, text) {
  return [...text.normalize('NFC')].map((c) => {
    if (type.text.g[c] && type.didone.g[c]) return c;
    const plain = c.normalize('NFD').replace(/\p{M}/gu, '');
    return type.text.g[plain] && type.didone.g[plain] ? plain : c;
  }).join('');
}

function setLine(face, str, track) {
  const run = [];
  let x = 0, prev = '';
  for (const c of str.normalize('NFC')) {
    const g = face.g[c];
    if (!g) continue;
    x += face.k[prev + c] || 0;
    run.push([x, g[1]]);
    x += g[0] + track * face.upm;
    prev = c;
  }
  return { run, width: run.length ? (x - track * face.upm) / face.upm : 0, upm: face.upm };
}

/** How far a line of lettering reaches below its baseline, in font units. */
function depth(run) {
  let low = 0;
  for (const [, t] of run) {
    for (let i = 0; i < t.length;) {
      if (t[i] === 3) { i++; continue; }
      const end = i + (t[i] === 2 ? 5 : 3);
      low = Math.min(low, t[end - 1]);
      i = end;
    }
  }
  return -low;
}

/* ---------- drawing ---------- */

/** pen: M L Q Z, fill(color, evenodd), stroke(color, mm), clip(rect), unclip(), link(rect, url)
 *  view (optional): only this part of the page is needed; used for PNG strips. */
export function draw(pen, state, data, view, { skipMap = false } = {}) {
  const L = layout(state), T = THEMES[state.theme], { map, u } = L;
  view ||= { x: 0, y: 0, w: L.w, h: L.h };
  if (!skipMap) {
    rect(pen, 0, 0, L.w, L.h); pen.fill(T.bg);
    pen.clip(map);
    drawMap(pen, state, data, map, view, T, L.w);
    pen.unclip();
  }
  if (state.marker) {
    const x = map.x + map.w / 2, y = map.y + map.h / 2;
    disc(pen, x, y, 1.9 * u); pen.fill(T.bg);
    disc(pen, x, y, 1.3 * u); pen.fill(T.accent);
  }
  drawText(pen, state, data, L, T);
}

function drawMap(pen, state, data, map, view, T, pageW) {
  const k = map.w / 2 / state.half; // mm per metre
  const X = map.x + map.w / 2 - state.cx * k, Y = map.y + map.h / 2 + state.cy * k;
  const v = {
    x0: Math.max(view.x, map.x), y0: Math.max(view.y, map.y),
    x1: Math.min(view.x + view.w, map.x + map.w), y1: Math.min(view.y + view.h, map.y + map.h),
  };
  if (v.x0 >= v.x1 || v.y0 >= v.y1) return;
  const eps = pen.eps || 0;
  const visible = (s, pad) => s.box[2] * k + X >= v.x0 - pad && s.box[0] * k + X <= v.x1 + pad
    && Y - s.box[1] * k >= v.y0 - pad && Y - s.box[3] * k <= v.y1 + pad;

  for (const [name, color] of [['parks', T.park], ['water', T.water]]) {
    let n = 0;
    for (const s of data.layers[name]) {
      if (!visible(s, 0)) continue;
      if (Math.max(s.box[2] - s.box[0], s.box[3] - s.box[1]) * k < eps) continue;
      for (const p of s.rings) {
        let px = p[0] * k + X, py = Y - p[1] * k;
        pen.M(px, py);
        for (let i = 2; i < p.length; i += 2) {
          const x = p[i] * k + X, y = Y - p[i + 1] * k;
          if (Math.abs(x - px) + Math.abs(y - py) < eps) continue;
          pen.L(px = x, py = y);
        }
        pen.Z();
      }
      if (++n % 200 === 0) pen.fill(color, true);
    }
    pen.fill(color, true);
  }

  const zoom = (pageW / 297) * (3000 / state.half) ** 0.72;
  for (let c = 4; c >= 0; c--) {
    const width = ROAD_MM[c] * zoom, pad = width;
    let n = 0;
    for (const s of data.layers[`road${c}`]) {
      if (!visible(s, pad)) continue;
      const p = s.rings[0], last = p.length - 2;
      let px = p[0] * k + X, py = Y - p[1] * k, down = false;
      for (let i = 2; i <= last; i += 2) {
        const x = p[i] * k + X, y = Y - p[i + 1] * k;
        if (i < last && Math.abs(x - px) + Math.abs(y - py) < eps) continue;
        // skip segments wholly off one side of the visible area
        if ((x < v.x0 - pad && px < v.x0 - pad) || (x > v.x1 + pad && px > v.x1 + pad)
          || (y < v.y0 - pad && py < v.y0 - pad) || (y > v.y1 + pad && py > v.y1 + pad)) down = false;
        else {
          if (!down) pen.M(px, py);
          pen.L(x, y); down = true;
        }
        px = x; py = y;
      }
      if (++n % 200 === 0) pen.stroke(T.roads[c], width);
    }
    pen.stroke(T.roads[c], width);
  }
}

function drawText(pen, state, data, L, T) {
  const { u, m, w, h } = L, face = LETTERING[state.lettering];
  const top = h - 28 * u, inner = w - 2 * m;
  const line = (font, str, track, size, max, x, y, right) => {
    const t = setLine(data.type[font], str, track);
    const s = Math.min(size, t.width ? max / t.width : size), f = s / t.upm;
    const x0 = right ? x - t.width * s : x;
    for (const [dx, path] of t.run) glyph(pen, path, x0 + dx * f, y, f);
    if (t.run.length) pen.fill(T.text);
    return { x: x0, y: y - s, w: t.width * s, h: s * 1.3 };
  };
  const title = face.caps ? state.title.toLocaleUpperCase('pl') : state.title;
  const F = data.type[state.lettering], full = (9.2 * u * F.upm) / F.cap;
  const set = setLine(F, title, face.track), size = Math.min(full, set.width ? inner / set.width : full);
  // Tails longer than the gap (Kyoto, Nagoya) lift the title off the line beneath.
  const lift = state.subtitle ? Math.min(2.6 * u, Math.max(0, (depth(set.run) * size) / F.upm - 2.2 * u)) : 0;
  line(state.lettering, title, face.track, full, inner, m, top + 13.6 * u - lift);

  const [lat, lon] = toLatLon(data.meta.origin, state.cx, state.cy);
  line('text', state.subtitle, 0.01, 3 * u, inner * 0.6, m, top + 18.6 * u);
  line('text', coordinates(lat, lon), 0.03, 2 * u, inner * 0.36, w - m, top + 18.6 * u, true);

  const owed = creditOf(data), printed = `${owed.text} · ${owed.url}`;
  const credit = line('text', printed, 0.01, 1.3 * u, inner * 0.8, m, top + 23 * u);
  pen.link?.(credit, `https://${owed.url}`);
  for (const [words, url] of pen.link ? owed.links : []) { // later links lie on top
    const at = printed.indexOf(words), widthOf = (s) => (setLine(data.type.text, s, 0.01).width * credit.w) / setLine(data.type.text, printed, 0.01).width;
    if (at >= 0) pen.link({ ...credit, x: credit.x + widthOf(printed.slice(0, at)), w: widthOf(words) }, url);
  }
  line('text', `1:${scaleOf(state).toLocaleString('en-GB').replaceAll(',', ' ')}`, 0.03, 1.3 * u, inner * 0.18, w - m, top + 23 * u, true);
}

/** Scale of the printed sheet, rounded to three significant figures. */
export function scaleOf(state) {
  return Number(((state.half * 2000) / layout(state).map.w).toPrecision(3));
}

function rect(pen, x, y, w, h) { pen.M(x, y); pen.L(x + w, y); pen.L(x + w, y + h); pen.L(x, y + h); pen.Z(); }

function disc(pen, x, y, r) {
  const n = 12, R = r / Math.cos(Math.PI / n);
  pen.M(x + r, y);
  for (let i = 0; i < n; i++) {
    const a = ((i + 0.5) * 2 * Math.PI) / n, b = ((i + 1) * 2 * Math.PI) / n;
    pen.Q(x + R * Math.cos(a), y + R * Math.sin(a), x + r * Math.cos(b), y + r * Math.sin(b));
  }
  pen.Z();
}

function glyph(pen, t, x, y, f) {
  for (let i = 0; i < t.length;) {
    switch (t[i]) {
      case 0: pen.M(x + t[i + 1] * f, y - t[i + 2] * f); i += 3; break;
      case 1: pen.L(x + t[i + 1] * f, y - t[i + 2] * f); i += 3; break;
      case 2: pen.Q(x + t[i + 1] * f, y - t[i + 2] * f, x + t[i + 3] * f, y - t[i + 4] * f); i += 5; break;
      default: pen.Z(); i++;
    }
  }
}

/* ---------- pens ---------- */

/** Canvas 2D. scale = pixels per mm; (left, top) = page offset in whole pixels. */
export function canvasPen(ctx, scale, left = 0, top = 0) {
  ctx.setTransform(scale, 0, 0, scale, -left, -top);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.beginPath();
  return {
    eps: 0.35 / scale,
    M: (x, y) => ctx.moveTo(x, y),
    L: (x, y) => ctx.lineTo(x, y),
    Q: (a, b, x, y) => ctx.quadraticCurveTo(a, b, x, y),
    Z: () => ctx.closePath(),
    fill(c, evenodd) { ctx.fillStyle = c; ctx.fill(evenodd ? 'evenodd' : 'nonzero'); ctx.beginPath(); },
    stroke(c, w) { ctx.strokeStyle = c; ctx.lineWidth = w; ctx.stroke(); ctx.beginPath(); },
    clip(r) { ctx.save(); ctx.beginPath(); ctx.rect(r.x, r.y, r.w, r.h); ctx.clip(); ctx.beginPath(); },
    unclip() { ctx.restore(); ctx.beginPath(); },
  };
}
