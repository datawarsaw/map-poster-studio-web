// SPDX-License-Identifier: MIT
// P16.4: the Railway Art Collection's own composition. A large illustration of the train, its figures, the
// route it is shown on and, at the foot, a small map that can be hidden. All of it stands in the window where
// other posters have their map; the title block below is the studio's own.
// Pure module: only the pen it is given. Every fact comes from the poster's own data.
import { stockArt } from './rail-stock.js';
import { paint, rectPath, seg } from './rail-art.js';
import { write, drawRailStations, drawRailParts, headText } from './rail.js';
import { paintLand } from './rail-base.js';
import { STOCK_MAPS } from './rail-maps.js';
import { routeLines } from './route.js';

export const KINDS = { train: 'Named train', series: 'Vehicle series' };
const ROW = 4.4; // one row of figures, in the page unit
const COUPLING = 1.2; // metres between two vehicles drawn side by side
const TURN = 0.5; // how much of its width a front shows in the poster view
const PAD = { profile: 1.8, technical: 4.8, front: 0 }; // page units under each row, for the rail and the figures

/* ---------- words ---------- */

const measure = (helpers, s, size) => helpers.setLine(helpers.face, helpers.plain ? helpers.plain(s) : s, 0.02).width * size;

/** Lines no wider than max; a word that alone is wider is set smaller by write(). */
export function wrap(helpers, text, size, max, most = 4) {
  const out = [];
  for (const w of String(text || '').split(/\s+/).filter(Boolean)) {
    const last = out.at(-1);
    if (last !== undefined && measure(helpers, `${last} ${w}`, size) <= max) out[out.length - 1] = `${last} ${w}`;
    else out.push(w);
  }
  return out.length > most ? [...out.slice(0, most - 1), out.slice(most - 1).join(' ')] : out;
}

/* ---------- the illustration ---------- */

const colours = (train) => ({ ...train.livery, tyre: '#22201d', face: train.livery.metal, well: '#34302b', spoke: train.livery.metal, hub: '#d8d3c6' });

/** The vehicles in rows, in order, at the largest common scale that fits the box. */
export function arrange(units, W, H, pad, u) {
  let best = null;
  const n = units.length;
  for (let cuts = 0; cuts < 1 << (n - 1); cuts++) {
    const rows = [[units[0]]];
    for (let i = 1; i < n; i++) { if (cuts & (1 << (i - 1))) rows.push([units[i]]); else rows.at(-1).push(units[i]); }
    const wide = Math.max(...rows.map((r) => r.reduce((a, v) => a + v.length, 0) + COUPLING * (r.length - 1)));
    const high = rows.reduce((a, r) => a + Math.max(...r.map((v) => v.height)), 0);
    const k = Math.min(W / wide, (H - rows.length * pad * u) / high);
    if (!best || k > best.k + 1e-9) best = { k, rows, high };
  }
  return best;
}

function sideRows(pen, train, b, T, u, helpers, technical) {
  const pad = technical ? PAD.technical : PAD.profile;
  const inset = technical ? 1.5 * u : 0;
  const fit = arrange(train.units, b.w - 2 * inset, b.h - 2 * inset, pad, u);
  const { k, rows } = fit;
  const used = rows.reduce((a, r) => a + Math.max(...r.map((v) => v.height)) * k + pad * u, 0);
  const spare = Math.max(0, b.h - 2 * inset - used) / (rows.length + 1);
  if (technical) {
    const step = 4 * u;
    for (let x = b.x; x <= b.x + b.w + 0.01; x += b.w / Math.max(1, Math.round(b.w / step))) seg(pen, x, b.y, x, b.y + b.h);
    for (let y = b.y; y <= b.y + b.h + 0.01; y += b.h / Math.max(1, Math.round(b.h / step))) seg(pen, b.x, y, b.x + b.w, y);
    pen.stroke(T.water, 0.07 * u);
  }
  let y = b.y + inset + spare;
  const paints = colours(train), out = [];
  for (const row of rows) {
    const height = Math.max(...row.map((v) => v.height)) * k, rail = y + height;
    const width = (row.reduce((a, v) => a + v.length, 0) + COUPLING * (row.length - 1)) * k;
    let x = b.x + (b.w - width) / 2;
    // The first vehicle of a row is the front one, so it stands at the right.
    for (const v of [...row].reverse()) {
      const at = ([px, py]) => [x + px * k, rail - py * k];
      const left = x, right = x + v.length * k;
      // the rail under it
      if (technical) { seg(pen, left - 0.8 * u, rail, right + 0.8 * u, rail); pen.stroke(T.text, 0.2 * u); }
      else {
        rectPath(pen, left - 0.6 * u, rail, v.length * k + 1.2 * u, 0.2 * u); pen.fill(T.text);
        if (v.front) { for (const gx of [0.22, 0.75]) rectPath(pen, left + v.length * k * gx, rail + 0.2 * u, 0.35 * u, 0.7 * u); }
        else for (let gx = left; gx < right - u; gx += 2.2 * u) rectPath(pen, gx, rail + 0.45 * u, 1.1 * u, 0.3 * u);
        pen.fill(T.text);
      }
      if (technical) paint(pen, v, at, () => k, (role) => (['glass', 'under', 'coal'].includes(role) ? T.water : T.bg), T.text, 0.1 * u, helpers, true);
      else paint(pen, v, at, () => k, (role) => paints[role], T.text, 0.09 * u, helpers);
      if (technical) {
        const wheels = v.shapes.filter((s) => s.t === 'w');
        for (const w of wheels) {
          const [wx, wy] = at([w.x, w.y]);
          for (let d = wy - w.r * k - 0.6 * u; d < rail + 1.2 * u; d += 1.1 * u) { seg(pen, wx, d, wx, Math.min(rail + 1.2 * u, d + 0.6 * u)); seg(pen, wx, d + 0.78 * u, wx, d + 0.92 * u); }
        }
        if (wheels.length) pen.stroke(T.accent, 0.07 * u);
        if (v.dim) {
          const dy = rail + 2.9 * u;
          seg(pen, left, rail + 0.4 * u, left, dy + 0.5 * u); seg(pen, right, rail + 0.4 * u, right, dy + 0.5 * u); seg(pen, left, dy, right, dy);
          for (const [px, d] of [[left, 1], [right, -1]]) { seg(pen, px, dy, px + 0.9 * u * d, dy - 0.35 * u); seg(pen, px, dy, px + 0.9 * u * d, dy + 0.35 * u); }
          pen.stroke(T.text, 0.09 * u);
          write(pen, helpers, v.dim, (left + right) / 2, dy - 0.45 * u, 1.3 * u, T.text, 0.5, Math.max(right - left - 0.6 * u, 6 * u));
        }
      }
      out.push({ unit: v, x: left, rail, k });
      x = right + COUPLING * k;
    }
    y = rail + pad * u + spare;
  }
  if (technical) { rectPath(pen, b.x, b.y, b.w, b.h); pen.stroke(T.text, 0.12 * u); }
  return out;
}

/** The engine and what follows it, in one line with the front at length L. */
export function consist(train, most = 2) {
  const list = train.units.filter((v) => !v.front).slice(0, most);
  const L = list.reduce((a, v) => a + v.length, 0) + COUPLING * (list.length - 1);
  const shapes = [];
  let end = L;
  for (const v of list) {
    const x0 = end - v.length;
    shapes.push({ at: x0, shapes: v.shapes });
    end = x0 - COUPLING;
  }
  const moved = shapes.reverse().flatMap((p) => p.shapes.map((s) => (s.pts ? { ...s, pts: s.pts.map(([x, y]) => [x + p.at, y]) } : { ...s, x: s.x + p.at })));
  return { length: L, height: Math.max(...list.map((v) => v.height)), shapes: moved };
}

/** A poster view: the side of the train runs away from the front, which is turned towards the reader. */
export function view(train, set, b) {
  const L = set.length, shape = b.h / b.w;
  const depth = Math.max(1.2, Math.min(5, 1.2 + 4 * (shape - 0.35))); // a taller sheet looks along the train more steeply
  const c = depth / L, eye = 1.35;
  const face = train.face ? train.units.find((v) => v.front) : null;
  const turned = face ? face.length * TURN : 0; // metres the front takes, seen obliquely
  const f = Math.min((b.h * 0.56) / set.height, (b.w * 0.9) / (L / (1 + c * L) + turned));
  const nose = b.x + b.w * 0.95 - turned * f;
  const ground = b.y + b.h * 0.88, horizon = ground - eye * f;
  const scale = (x) => f / (1 + c * Math.max(0, L - x));
  const at = ([x, y]) => { const d = Math.max(-0.02 / c, L - x), w = 1 + c * d; return [nose - (f * d) / w, horizon + ((eye - y) * f) / w]; };
  return { at, scale, f, nose, ground, horizon, vanish: [nose - f / c, horizon], face };
}

function retro(pen, train, b, T, u, helpers, title) {
  const set = consist(train), P = view(train, set, b), C = train.poster;
  rectPath(pen, b.x, b.y, b.w, b.h); pen.fill(C.sky);
  pen.clip({ ...b, id: 'train-art' });
  const [vx, vy] = P.vanish, far = 3 * (b.w + b.h), sun = P.nose - b.w * 0.2;
  for (let i = 0; i < 13; i += 2) {
    const a0 = (-Math.PI * i) / 13, a1 = (-Math.PI * (i + 1)) / 13;
    pen.M(sun, vy); pen.L(sun + far * Math.cos(a0), vy + far * Math.sin(a0)); pen.L(sun + far * Math.cos(a1), vy + far * Math.sin(a1)); pen.Z();
  }
  pen.fill(C.ray);
  pen.M(vx, vy); pen.L(b.x + b.w + u, P.ground - 0.2 * u); pen.L(b.x + b.w + u, b.y + b.h + u); pen.L(b.x - u, b.y + b.h + u); pen.L(b.x - u, vy); pen.Z(); pen.fill(C.ground);
  for (const dy of [0, 2.2 * u]) seg(pen, vx, vy, b.x + b.w + u, P.ground + dy);
  pen.stroke(C.ink, 0.3 * u);
  const paints = { ...train.livery, tyre: '#141210', face: train.livery.metal, well: '#34302b', spoke: train.livery.metal, hub: C.ink };
  paint(pen, set, P.at, P.scale, (role) => paints[role], null, 0.12 * u, helpers);
  if (P.face) { // the front, seen obliquely, closes the side: without its wheels, lapped over the buffers
    const body = { ...P.face, shapes: P.face.shapes.filter((s) => !(s.t === 'p' && s.pts.every(([, y]) => y <= 1.25))) };
    const near = P.scale(set.length - 0.6); // as far off as the cab it closes
    const at = ([x, y]) => [P.nose + (x * TURN - 0.45) * near, P.horizon + (1.35 - y) * near];
    paint(pen, body, at, () => near * TURN, (role) => paints[role], null, 0.12 * u, helpers);
  }
  const name = helpers.setLine(helpers.face, title.name, 0.1), size = Math.min(6.5 * u, name.width ? (b.w * 0.92) / name.width : 6.5 * u), f = size / name.upm;
  const top = b.y + 2 * u + size * 0.8;
  for (const [dx, path] of name.run) helpers.glyph(pen, path, b.x + b.w * 0.04 + dx * f, top, f);
  if (name.run.length) pen.fill(C.ink);
  write(pen, helpers, title.year, b.x + b.w * 0.04, top + 4 * u, 2.6 * u, C.ink);
  pen.unclip();
  rectPath(pen, b.x, b.y, b.w, b.h); pen.stroke(T.text, 0.3 * u);
}

/** The illustration in a box. art: { train, variant }. */
export function drawStockArt(pen, art, b, T, u, helpers) {
  if (!art || art.variant === 'none') return [];
  const train = stockArt(art.train);
  if (art.variant === 'poster') { retro(pen, train, b, T, u, helpers, { name: train.name.toUpperCase(), year: train.year }); return []; }
  return sideRows(pen, train, b, T, u, helpers, art.variant === 'technical');
}

/* ---------- the small map ---------- */

const RAD = Math.PI / 180;
/** The window of the map strip: the whole route, with no more ground than the clip holds. */
export function insetFrame(id, route, b) {
  const data = STOCK_MAPS[id], pts = routeLines(route).flat();
  if (!data || !pts.length) return null;
  let south = 90, north = -90, west = 180, east = -180;
  for (const [lat, lon] of pts) { south = Math.min(south, lat); north = Math.max(north, lat); west = Math.min(west, lon); east = Math.max(east, lon); }
  const lat = (south + north) / 2, lon = (west + east) / 2, c = Math.cos(lat * RAD);
  const s = Math.min((b.w * 0.82) / Math.max(0.05, (east - west) * c), (b.h * 0.74) / Math.max(0.05, north - south)); // mm per degree of latitude
  const project = (a, o) => ({ x: b.x + b.w / 2 + (o - lon) * c * s, y: b.y + b.h / 2 - (a - lat) * s });
  const x0 = Math.max(b.x, project(lat, data.box.west).x), x1 = Math.min(b.x + b.w, project(lat, data.box.east).x);
  const y0 = Math.max(b.y, project(data.box.north, lon).y), y1 = Math.min(b.y + b.h, project(data.box.south, lon).y);
  const window = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 };
  const geo = { west: lon + (x0 - b.x - b.w / 2) / (c * s), east: lon + (x1 - b.x - b.w / 2) / (c * s), north: lat - (y0 - b.y - b.h / 2) / s, south: lat - (y1 - b.y - b.h / 2) / s };
  return { data, window, geo, project };
}

export function drawInset(pen, rail, route, b, T, u, helpers) {
  const frame = route && insetFrame(rail.stock.id, route, b);
  if (!frame) return;
  const { data, window, geo, project } = frame;
  pen.clip({ ...window, id: 'rail-inset' });
  paintLand(pen, data, window, geo, (a, o) => { const p = project(a, o); return [p.x, p.y]; }, T, u * 0.8);
  drawRailParts(pen, rail, routeLines(route), u * 0.8, T, project);
  drawRailStations(pen, rail, window, u * 0.82, T, project, helpers);
  pen.unclip();
  rectPath(pen, window.x, window.y, window.w, window.h); pen.stroke(T.text, 0.14 * u);
}

/* ---------- the composition ---------- */

/** Where everything stands. A lying sheet has the figures and the map beside the illustration. The small print
 *  is set at the size of the sheet; only where it would crowd out the illustration is it set a little smaller. */
export function stockPlan(rail, card, u, helpers) {
  for (let k = 1; ; k -= 0.04) {
    const plan = place(rail, card, u * k, helpers);
    if (plan.fits || k <= 0.6) return plan;
  }
}

function place(rail, card, u, helpers) {
  const st = rail.stock, gap = 1.6 * u, pad = 1.2 * u;
  const x = card.x, y = card.y + pad, w = card.w, h = card.h - pad - 0.6 * u;
  const beside = w > 1.55 * h;
  const side = beside ? Math.max(w * 0.34, Math.min(62 * u, w * 0.46)) : w;
  const cols = side >= 108 * u ? 6 : side >= 84 * u ? 5 : side >= 70 * u ? 4 : side >= 56 * u ? 3 : 2;
  const rows = Math.ceil(st.specs.length / cols);
  const head = 4.4 * u;
  const formation = wrap(helpers, st.formation, 1.6 * u, side, 3);
  const route = wrap(helpers, st.route, 1.7 * u, side, 3);
  const caption = rail.caption ? wrap(helpers, rail.caption, 1.9 * u, side, 2) : [];
  const note = wrap(helpers, st.note, 1.35 * u, side, 5);
  const credit = st.credit.flatMap((c) => wrap(helpers, c, 1.3 * u, side, 3));
  const text = { formation, route, caption, note, credit, cols };
  const infoH = (formation.length * 2.4 + 0.8 + rows * ROW + 0.4 + route.length * 2.5 + caption.length * 2.8 + note.length * 2 + 0.4 + credit.length * 1.9) * u;
  const hasMap = rail.show.map !== false;
  if (beside) {
    const art = { x, y: y + head, w: w - side - 2 * gap, h: h - head };
    const at = x + art.w + 2 * gap;
    const room = h - head - infoH - gap;
    const map = hasMap && room > 8 * u ? { x: at, y: y + h - room, w: side, h: room } : null;
    return { u, beside, art, head: { x, y, w, h: head }, info: { x: at, y: y + head, w: side, h: infoH }, map, text, fits: infoH <= h - head && (!hasMap || room > 14 * u) };
  }
  let mapH = hasMap ? Math.max(12 * u, Math.min(30 * u, h * 0.17)) : 0;
  const gaps = mapH ? 2 * gap : gap;
  let artH = h - head - infoH - mapH - gaps;
  // A very tall sheet: what the train cannot use goes to the map.
  const train = rail.art && rail.art.variant !== 'none' && rail.art.variant !== 'poster' ? stockArt(rail.art.train) : null;
  if (mapH && train) {
    const fit = arrange(train.units, w, artH, PAD[rail.art.variant] ?? PAD.profile, u);
    const need = fit.high * fit.k + fit.rows.length * 9 * u;
    const extra = Math.max(0, Math.min(artH - need, h * 0.4 - mapH));
    mapH += extra; artH -= extra;
  }
  const least = 22 * u;
  if (mapH && artH < least) { const less = Math.min(least - artH, mapH - 10 * u); if (less > 0) { mapH -= less; artH += less; } }
  const art = { x, y: y + head, w, h: Math.max(8 * u, artH) };
  const map = hasMap ? { x, y: card.y + card.h - mapH - 0.6 * u, w, h: mapH } : null;
  return { u, beside, art, head: { x, y, w, h: head }, info: { x, y: art.y + art.h + gap, w: side, h: infoH }, map, text, fits: artH >= least };
}

export function drawStockCard(pen, rail, route, L, T, helpers) {
  const st = rail.stock;
  const P = stockPlan(rail, L.card, L.u, helpers), u = P.u;
  const { head, info, text } = P;
  const kicker = `${KINDS[st.kind]}  ·  ${st.epoch}`;
  const used = write(pen, helpers, kicker, head.x, head.y + 2.4 * u, 2.3 * u, T.accent, 0, head.w * 0.5);
  write(pen, helpers, headText(rail), head.x + head.w, head.y + 2.4 * u, 1.8 * u, T.text, 1, head.w - used - 3 * u);
  rectPath(pen, head.x, head.y + 3.4 * u, head.w, 0.18 * u); pen.fill(T.text);
  drawStockArt(pen, rail.art, P.art, T, u, helpers);
  let y = info.y;
  const lines = (list, size, step, color = T.text) => { for (const s of list) { y += step; write(pen, helpers, s, info.x, y - step * 0.28, size, color, 0, info.w); } };
  lines(text.formation, 1.6 * u, 2.4 * u);
  y += 0.8 * u;
  const colW = info.w / text.cols;
  st.specs.forEach(([label, value], i) => {
    const cx = info.x + (i % text.cols) * colW, cy = y + Math.floor(i / text.cols) * ROW * u;
    rectPath(pen, cx, cy, colW - 1.2 * u, 0.1 * u); pen.fill(T.text);
    write(pen, helpers, label.toUpperCase(), cx, cy + 1.6 * u, 1.3 * u, T.text, 0, colW - 1.2 * u);
    write(pen, helpers, value, cx, cy + 3.7 * u, 2 * u, T.text, 0, colW - 1.2 * u);
  });
  y += Math.ceil(st.specs.length / text.cols) * ROW * u + 0.4 * u;
  lines(text.route, 1.7 * u, 2.5 * u);
  lines(text.caption, 1.9 * u, 2.8 * u, T.accent);
  lines(text.note, 1.35 * u, 2 * u);
  y += 0.4 * u;
  lines(text.credit, 1.3 * u, 1.9 * u);
  if (P.map) drawInset(pen, rail, route, P.map, T, L.u, helpers);
}
