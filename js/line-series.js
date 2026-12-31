// SPDX-License-Identifier: MIT
// P18 Metro & Tram Collections: the four compositions that stand in a collection poster's window.
// Metro: a network under its signature stripe, or one line as a ladder of its stations.
// Tram: a network drawn as the weave of its lines with an index, or one line with its stops on a ticket.
// Original drawings; no operator's diagram, logo or lettering is copied. Pure module: only the pen it is
// given and the poster's own data.
import { write, disc } from './rail.js';
import { between, boundsOf, lengthOf, geometry } from './line.js';
import { readAtlas, stationsOfLine, stationName, SERIES, NEAR_M } from './line-atlas.js';
import { wrap, frame, crosses, mix, smallPrint, inkOf } from './line-poster.js';
import { metroPortal, tramSide, TRAM_ART } from './series-art.js';

const channel = (hex, i) => parseInt(hex.slice(1 + 2 * i, 3 + 2 * i), 16) / 255;
const light = (hex) => { const lin = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4); return 0.2126 * lin(channel(hex, 0)) + 0.7152 * lin(channel(hex, 1)) + 0.0722 * lin(channel(hex, 2)); };
const ratio = (a, b) => { const x = light(a), y = light(b); return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
/** Lettering on a patch of this colour. */
export const onColour = (c) => (ratio(c, '#FFFFFF') > ratio(c, '#141414') ? '#FFFFFF' : '#141414');
const ON_DARK = ['#35B6C9', '#F2B441', '#A58BE8', '#7FC96B'], ON_LIGHT = ['#0F6E87', '#96590A', '#6146A8', '#356B36'];

/** One colour for each line of the atlas; the poster's own line wears the poster's colour. */
export function lineColours(line, T) {
  const ink = inkOf(line, T), others = (light(T.bg) < 0.3 ? ON_DARK : ON_LIGHT).filter((c) => ratio(c, ink) > 1.25 || Math.abs(channel(c, 0) - channel(ink, 0)) + Math.abs(channel(c, 2) - channel(ink, 2)) > 0.5);
  let next = 0;
  return line.atlas.lines.map((l) => (l.n === line.name ? ink : others[next++ % others.length]));
}

const rect = (pen, x, y, w, h) => { pen.M(x, y); pen.L(x + w, y); pen.L(x + w, y + h); pen.L(x, y + h); pen.Z(); };
function rounded(pen, x, y, w, h, r) {
  pen.M(x + r, y); pen.L(x + w - r, y); pen.Q(x + w, y, x + w, y + r); pen.L(x + w, y + h - r); pen.Q(x + w, y + h, x + w - r, y + h);
  pen.L(x + r, y + h); pen.Q(x, y + h, x, y + h - r); pen.L(x, y + r); pen.Q(x, y, x + r, y); pen.Z();
}
const poly = (pen, pts) => { pts.forEach(([x, y], i) => (i ? pen.L(x, y) : pen.M(x, y))); pen.Z(); };
const trace = (pen, pts) => pts.forEach(([x, y], i) => (i ? pen.L(x, y) : pen.M(x, y)));

/** The station a stop of the line belongs to: platform letters are not part of its name. */
const nameOf = (line, i) => stationName(line.city, line.stops[i][0]);
const face = (helpers, name) => (name === 'text' ? helpers : { ...helpers, face: helpers.faces[name] });
const widthOf = (helpers, s, size) => helpers.setLine(helpers.face, helpers.plain(s), 0.02).width * size;

/** Spaced capitals, no wider than max. */
function spaced(pen, helpers, text, x, y, size, colour, max = Infinity, track = 0.16) {
  const set = helpers.setLine(helpers.face, helpers.plain(text.toLocaleUpperCase('pl')), track);
  const s = Math.min(size, set.width ? max / set.width : size), f = s / set.upm;
  for (const [dx, path] of set.run) helpers.glyph(pen, path, x + dx * f, y, f);
  if (set.run.length) pen.fill(colour);
  return set.width * s;
}

/** A way from one stop to another: the typefaces have no arrow, so it is drawn. */
function fromTo(pen, helpers, a, b, x, y, size, colour, ink, max) {
  if (!b) return write(pen, helpers, a, x, y, size, colour, 0, max);
  const arrow = 1.7 * size;
  const big = Math.min(size, (max - arrow * 1) / (widthOf(helpers, a, 1) + widthOf(helpers, b, 1)));
  const gap = arrow * (big / size), end = x + write(pen, helpers, a, x, y, big, colour), mid = y - 0.34 * big;
  pen.M(end + gap * 0.18, mid); pen.L(end + gap * 0.82, mid);
  pen.M(end + gap * 0.56, mid - big * 0.22); pen.L(end + gap * 0.82, mid); pen.L(end + gap * 0.56, mid + big * 0.22);
  pen.stroke(ink, big * 0.09);
  return end + gap + write(pen, helpers, b, end + gap, y, big, colour) - x;
}

/** From this shape of window on, a composition stands side by side; a square sheet does not. */
const LYING = 1.45;

/* ---------- names at any angle, none on another ---------- */

const turned = (pen, cx, cy, a) => {
  const c = Math.cos(a), s = Math.sin(a), at = (x, y) => [cx + x * c - y * s, cy + x * s + y * c];
  return { ...pen, M: (x, y) => pen.M(...at(x, y)), L: (x, y) => pen.L(...at(x, y)), Q: (p, q, x, y) => pen.Q(...at(p, q), ...at(x, y)) };
};

const apart = (A, B) => { // separating axes of two four-cornered boxes
  for (const P of [A, B]) {
    for (let i = 0; i < 2; i++) {
      const nx = -(P[i + 1][1] - P[i][1]), ny = P[i + 1][0] - P[i][0];
      let a0 = Infinity, a1 = -Infinity, b0 = Infinity, b1 = -Infinity;
      for (const [x, y] of A) { const d = x * nx + y * ny; a0 = Math.min(a0, d); a1 = Math.max(a1, d); }
      for (const [x, y] of B) { const d = x * nx + y * ny; b0 = Math.min(b0, d); b1 = Math.max(b1, d); }
      if (a1 <= b0 + 1e-6 || b1 <= a0 + 1e-6) return true;
    }
  }
  return false;
};

/**
 * items: { id, x, y, r, w, h, must } in order of importance. Each name is set level or at 45 degrees beside
 * its place, inside `area`, clear of other names and markers, and off the drawn lines where it can be.
 * Returns { placed: [{ id, a, sx, oy, x, y, w, h, poly, crossing }], lost: [id] }.
 */
export function placeLabels(items, area, markers = [], segments = []) {
  const placed = [], lost = [];
  const boxes = segments.map(([p, q]) => [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1]), p, q]);
  for (const it of items) {
    let best = null;
    const tries = it.must ? [[1, true], [2.2, true], [4, true], [1, false], [2.2, false], [4, false], [7, false]] : [[1, true]];
    for (const [far, strict] of tries) {
      for (const [ai, a] of [0, -Math.PI / 4, Math.PI / 4].entries()) {
        const c = Math.cos(a), s = Math.sin(a);
        for (const [si, side] of [1, -1].entries()) {
          for (const [oi, off] of [0, -0.75, 0.75].entries()) {
            const gap = (it.r + 0.25 * it.h) * far, sx = side > 0 ? gap : -gap - it.w, oy = off * it.h - it.h / 2;
            const corner = (px, py) => [it.x + px * c - py * s, it.y + px * s + py * c];
            const P = [corner(sx, oy), corner(sx + it.w, oy), corner(sx + it.w, oy + it.h), corner(sx, oy + it.h)];
            if (P.some(([px, py]) => px < area.x || px > area.x + area.w || py < area.y || py > area.y + area.h)) continue;
            if (placed.some((p) => !apart(P, p.poly))) continue;
            const x0 = Math.min(...P.map((p) => p[0])), x1 = Math.max(...P.map((p) => p[0])), y0 = Math.min(...P.map((p) => p[1])), y1 = Math.max(...P.map((p) => p[1]));
            const local = ([px, py]) => [(px - it.x) * c + (py - it.y) * s, -(px - it.x) * s + (py - it.y) * c];
            if (markers.some((m) => {
              if (m.id === it.id) return false;
              const [mx, my] = local([m.x, m.y]), dx = mx - Math.max(sx, Math.min(sx + it.w, mx)), dy = my - Math.max(oy, Math.min(oy + it.h, my));
              return dx * dx + dy * dy < m.r * m.r;
            })) { if (strict) continue; }
            let crossing = 0;
            for (const [bx0, by0, bx1, by1, p, q] of boxes) {
              if (bx1 < x0 || bx0 > x1 || by1 < y0 || by0 > y1) continue;
              if (crosses(local(p), local(q), { x: sx, y: oy, w: it.w, h: it.h })) crossing++;
            }
            if (crossing && strict) continue;
            const score = crossing * 6 + ai * 0.9 + si * 0.3 + oi * 0.45 + far;
            if (!best || score < best.score) best = { id: it.id, a, sx, oy, x: it.x, y: it.y, r: it.r, w: it.w, h: it.h, poly: P, crossing, score };
          }
        }
      }
      if (best) break;
    }
    if (best) placed.push(best); else lost.push(it.id);
  }
  return { placed, lost };
}

/** Set placed names: a patch of paper, then the lettering along it. A name that had to stand off its place
 *  is led back to it by a fine line, so that a crowded centre stays unambiguous. */
function drawLabels(pen, helpers, placed, texts, T) {
  for (const p of placed) {
    const nx = Math.max(p.sx, Math.min(p.sx + p.w, 0)), ny = Math.max(p.oy, Math.min(p.oy + p.h, 0)), far = Math.hypot(nx, ny);
    if (far <= p.r + 0.7 * p.h) continue;
    const at = turned(pen, p.x, p.y, p.a);
    at.M((nx / far) * p.r, (ny / far) * p.r); at.L(nx, ny); at.stroke(T.text, texts.get(p.id).size * 0.1);
  }
  for (const p of placed) {
    const { text, size, bold, box: frame_, colour } = texts.get(p.id), at = turned(pen, p.x, p.y, p.a);
    if (frame_) {
      rounded(at, p.sx, p.oy, p.w, p.h, p.h * 0.22); at.fill(frame_);
      rounded(at, p.sx, p.oy, p.w, p.h, p.h * 0.22); at.stroke(T.text, size * 0.09);
    } else { rect(at, p.sx, p.oy + p.h * 0.12, p.w, p.h * 0.78); at.fill(T.bg); }
    write(at, face(helpers, bold ? 'grotesk' : 'text'), text, p.sx + p.w / 2, p.oy + p.h / 2 + size * 0.34, size, colour || T.text, 0.5, p.w - size * 0.35);
  }
}
const label = (helpers, text, size, bold, pad = 0.55) => ({ w: widthOf(face(helpers, bold ? 'grotesk' : 'text'), text, size) + pad * size, h: size * 1.28 });

/* ---------- shared pieces ---------- */

function notesOf(line, helpers, u, width) {
  const own = line.atlas.lines.some((l) => l.n === line.name);
  const extra = line.atlas.left.length && line.view === 'network'
    ? [`Regular lines of the timetable data; temporary, depot and short-run lines (${line.atlas.left.join(', ')}) are left out${own ? '' : `, and ${line.name}, marked in colour, is one of them`}.`] : [];
  const lines = [...smallPrint(line), ...extra].flatMap((s) => wrap(helpers, s, 1.05 * u, width, 8));
  return { lines, h: lines.length * 1.5 * u };
}
function drawNotes(pen, helpers, notes, x, y, u, colour, width) {
  notes.lines.forEach((s, i) => write(pen, helpers, s, x, y + (i + 0.8) * 1.5 * u, 1.05 * u, colour, 0, width));
}

/** The poster's own line where it runs, for a line that is not among the regular ones of the atlas. */
const ownWay = (line, project) => (geometry(line).path || line.stops.map((s) => [s[1], s[2]])).map(project);

const inside = (p, b) => p[0] >= b.x && p[0] <= b.x + b.w && p[1] >= b.y && p[1] <= b.y + b.h;
const segmentsOf = (list) => list.flatMap((pts) => pts.slice(1).map((p, i) => [pts[i], p]));

/** The whole network fitted to a box, and where each station and stretch then stands. */
function fitted(line, area, pad) {
  const data = readAtlas(line.atlas), project = frame(boundsOf(data.paths), area, pad);
  return { data, project, paths: data.paths.map((p) => p.map(project)), stations: line.atlas.stations.map((s) => project([s[1], s[2]])) };
}

/** A scale bar of round length: the only measure a collection's map gives. */
function scaleBar(pen, helpers, project, x, y, u, maxW, colour) {
  const a = project([52, 0]), b = project([52 + 1000 / 111195.08, 0]), perKm = Math.abs(a[1] - b[1]);
  const km = [10, 5, 3, 2, 1, 0.5].find((k) => k * perKm <= maxW) || 0.5, len = km * perKm;
  rect(pen, x, y, len, 0.22 * u); rect(pen, x, y - 0.5 * u, 0.22 * u, 1.22 * u); rect(pen, x + len - 0.22 * u, y - 0.5 * u, 0.22 * u, 1.22 * u); pen.fill(colour);
  write(pen, helpers, km < 1 ? '500 m' : `${km} km`, x + len + 0.8 * u, y + 0.55 * u, 1.15 * u, colour);
}

/* ================================ METRO ================================ */

function metroHead(pen, line, helpers, T, u, x, y, w, colours) {
  const network = line.view === 'network', ink = inkOf(line, T), condensed = face(helpers, 'condensed');
  const mark = network ? String(line.atlas.lines.length) : line.name;
  const tw = Math.max(9 * u, widthOf(condensed, mark, 6.4 * u) + 3.4 * u);
  rounded(pen, x, y, tw, 8.6 * u, 4.3 * u * 0.55); pen.fill(ink);
  write(pen, condensed, mark, x + tw / 2, y + 6.6 * u, 6.4 * u, onColour(ink), 0.5, tw - 2 * u);
  const at = x + tw + 2.2 * u, room = x + w - at;
  spaced(pen, helpers, `${SERIES.metro}  ·  ${line.cityName}`, at, y + 2.3 * u, 1.45 * u, T.text, room);
  if (network) {
    const km = Math.round(line.atlas.lines.reduce((n, l) => n + l.km, 0));
    write(pen, condensed, `${line.atlas.lines.length === 1 ? 'line' : 'lines'}  ·  ${line.atlas.stations.length} stations  ·  about ${km} line-km`, at, y + 7.4 * u, 4.1 * u, T.text, 0, room);
  } else {
    const a = nameOf(line, line.from), b = nameOf(line, line.to);
    fromTo(pen, condensed, a === b ? `A loop from ${a}` : a, a === b ? '' : b, at, y + 7.4 * u, 4.4 * u, T.text, ink, room);
  }
  // the signature stripe: every line of the city in its colour
  const shown = colours.length > 6 ? colours.slice(0, 6) : colours;
  shown.forEach((c, i) => { rect(pen, x + (w * i) / shown.length, y + 9.9 * u, w / shown.length + 0.02 * u, 0.75 * u); pen.fill(c); });
  return 12.2 * u;
}

/** Parallel tracks on stretches several lines share. */
function eastward(points) { // one direction of travel for every stretch, so that its sides do not change places
  const a = points[0], b = points.at(-1), flip = Math.abs(b[0] - a[0]) >= Math.abs(b[1] - a[1]) ? b[0] < a[0] : b[1] > a[1];
  return flip ? [...points].reverse() : points;
}
function sideStep(points, shift) {
  const pts = eastward(points);
  if (!shift) return pts;
  return pts.map((p, i) => {
    const q = pts[Math.min(pts.length - 1, i + 1)], o = pts[Math.max(0, i - 1)], dx = q[0] - o[0], dy = q[1] - o[1], len = Math.hypot(dx, dy) || 1;
    return [p[0] - (dy / len) * shift, p[1] + (dx / len) * shift];
  });
}

/** Where the lines at a station's stretches differ, lines meet or part there. */
function meeting(atlas, i) {
  const sets = new Set(atlas.segments.filter((s) => s[0] === i || s[1] === i).map((s) => s[2].join(',')));
  return sets.size > 1;
}

function metroNetwork(pen, line, helpers, T, u, x, y, w, h) {
  const atlas = line.atlas, colours = lineColours(line, T), ink = inkOf(line, T);
  const top = y + metroHead(pen, line, helpers, T, u, x, y, w, colours), wide = w > LYING * h;
  const sideW = wide ? Math.max(34 * u, w * 0.3) : w;
  const artW = line.art ? (wide ? Math.min(sideW, 24 * u) : 19 * u) : 0;
  const legendW = wide ? sideW : w - (artW ? artW + 2 * u : 0);
  const rows = atlas.lines.map((l, i) => ({ l, colour: colours[i], count: atlas.segments.length ? new Set(atlas.segments.filter((s) => s[2].includes(i)).flatMap((s) => [s[0], s[1]])).size : 0 }));
  const shared = atlas.segments.some((s) => s[2].length > 1);
  const rowH = 4.6 * u, key = atlas.lines.length < 2 ? [] : wrap(helpers, `A ring marks where lines meet or part${shared ? '; a dot on each track, a station they share' : ''}.`, 1.15 * u, legendW, 3);
  const legendH = rows.length * rowH + key.length * 1.7 * u + 1 * u;
  const notes = notesOf(line, helpers, u, legendW);
  const footH = wide ? 0 : Math.max(legendH + notes.h + 1 * u, artW);
  const map = { x, y: top, w: wide ? w - sideW - 2.4 * u : w, h: (wide ? y + h - top : y + h - top - footH - 1.2 * u) };

  // a faint ruled ground: the drawing is a diagram of places, not of streets
  pen.clip({ ...map, id: 'series-map' });
  for (let gy = map.y + 2 * u; gy < map.y + map.h; gy += 4 * u) for (let gx = map.x + 2 * u; gx < map.x + map.w; gx += 4 * u) rect(pen, gx - 0.11 * u, gy - 0.11 * u, 0.22 * u, 0.22 * u);
  pen.fill(mix(T.bg, T.text, 0.22));
  const net = fitted(line, map, 7 * u), W = 1.35 * u;
  const tracks = [];
  atlas.segments.forEach((s, k) => s[2].forEach((li, n) => tracks.push({ li, pts: sideStep(net.paths[k], (n - (s[2].length - 1) / 2) * W * 1.08) })));
  tracks.sort((a, b) => b.li - a.li);
  for (const t of tracks) { trace(pen, t.pts); }
  pen.stroke(T.bg, W + 1.1 * u);
  for (let li = atlas.lines.length - 1; li >= 0; li--) {
    for (const t of tracks) if (t.li === li) trace(pen, t.pts);
    pen.stroke(colours[li], W);
  }

  if (!atlas.lines.some((l) => l.n === line.name)) {
    const way = ownWay(line, net.project);
    trace(pen, way); pen.stroke(T.bg, 1.5 * u);
    trace(pen, way); pen.stroke(ink, 0.7 * u);
  }

  // stations
  const ends = new Set(atlas.lines.flatMap((l) => [l.a, l.b])), markers = [];
  const stretch = chosenStretch(line);
  atlas.stations.forEach((s, i) => {
    const [px, py] = net.stations[i], on = net.data.at[i], change = on.length > 1 && meeting(atlas, i);
    if (change) {
      disc(pen, px, py, 1.65 * u); pen.fill(T.bg);
      disc(pen, px, py, 1.65 * u); pen.stroke(T.text, 0.42 * u);
      disc(pen, px, py, 0.6 * u); pen.fill(T.text);
    } else if (on.length > 1) { // shared: a dot on each of the tracks, where the tracks run beside each other
      const k = atlas.segments.findIndex((g) => (g[0] === i || g[1] === i) && g[2].length > 1);
      const pts = k < 0 ? null : eastward(net.paths[k]);
      const end = pts && Math.hypot(pts[0][0] - px, pts[0][1] - py) <= Math.hypot(pts.at(-1)[0] - px, pts.at(-1)[1] - py) ? 0 : (pts?.length ?? 1) - 1;
      on.forEach((li, n) => {
        const [qx, qy] = pts ? sideStep(pts, (n - (on.length - 1) / 2) * W * 1.08)[end] : [px, py];
        disc(pen, qx, qy, 0.48 * u); pen.fill(T.bg);
      });
    } else {
      const r = (ends.has(i) ? 1.05 : 0.6) * u;
      disc(pen, px, py, r); pen.fill(T.bg);
      disc(pen, px, py, r); pen.stroke(ends.has(i) ? T.text : colours[on[0]] ?? T.text, (ends.has(i) ? 0.36 : 0.24) * u);
    }
    markers.push({ id: String(i), x: px, y: py, r: (change ? 1.65 : on.length > 1 ? (on.length * 1.35) / 2 : ends.has(i) ? 1.05 : 0.6) * u });
  });
  if (stretch) for (const i of stretch) { const [px, py] = net.stations[i]; disc(pen, px, py, 2.1 * u); pen.stroke(ink, 0.4 * u); }

  // names: line ends and changes first, then the rest, spread along the network
  const texts = new Map(), items = [];
  const rank = (i) => (ends.has(i) ? 0 : net.data.at[i].length > 1 && meeting(atlas, i) ? 1 : stretch?.includes(i) ? 1 : 2);
  const order = atlas.stations.map((_, i) => i).sort((a, b) => rank(a) - rank(b) || (a % 3) - (b % 3) || a - b);
  if (line.names) {
    for (const i of order) {
      const important = rank(i) < 2, size = (important ? 1.55 : 1.15) * u, text = atlas.stations[i][0], tag = ends.has(i) ? net.data.at[i].map((li) => atlas.lines[li].n).join(' ') : '';
      const full = tag ? `${tag}   ${text}` : text;
      texts.set(String(i), { text: full, size, bold: important });
      items.push({ id: String(i), x: net.stations[i][0], y: net.stations[i][1], r: markers[i].r, must: important, ...label(helpers, full, size, important) });
    }
  }
  const { placed, lost } = placeLabels(items, map, markers, segmentsOf(tracks.map((t) => t.pts)));
  drawLabels(pen, helpers, placed, texts, T);
  scaleBar(pen, helpers, net.project, map.x + 0.4 * u, map.y + map.h - 0.9 * u, u, 14 * u, T.text);
  pen.unclip();

  // legend, drawing and small print
  const lx = wide ? x + w - sideW : x;
  let ly = wide ? top : map.y + map.h + 1.2 * u;
  if (artW && wide) { metroPortal(pen, lx + (sideW - artW) / 2, ly, artW, { ink, T, colors: colours, label: line.name, helpers: face(helpers, 'grotesk') }); ly += artW + 1.5 * u; }
  if (artW && !wide) metroPortal(pen, x + w - artW, ly, artW, { ink, T, colors: colours, label: line.name, helpers: face(helpers, 'grotesk') });
  for (const { l, colour, count } of rows) {
    const cw = Math.max(5.4 * u, widthOf(face(helpers, 'grotesk'), l.n, 2 * u) + 1.8 * u);
    rounded(pen, lx, ly, cw, 3.6 * u, 1.2 * u); pen.fill(colour);
    write(pen, face(helpers, 'grotesk'), l.n, lx + cw / 2, ly + 2.55 * u, 2 * u, onColour(colour), 0.5, cw - 0.8 * u);
    fromTo(pen, helpers, atlas.stations[l.a][0], atlas.stations[l.b][0], lx + cw + 1.2 * u, ly + 1.7 * u, 1.65 * u, T.text, colour, legendW - cw - 1.2 * u);
    write(pen, helpers, `${count} stations  ·  about ${l.km} km`, lx + cw + 1.2 * u, ly + 3.55 * u, 1.2 * u, mix(T.bg, T.text, 0.8), 0, legendW - cw - 1.2 * u);
    ly += rowH;
  }
  key.forEach((s, i) => write(pen, helpers, s, lx, ly + 1.5 * u + i * 1.7 * u, 1.15 * u, T.text, 0, legendW));
  drawNotes(pen, helpers, notes, lx, y + h - notes.h, u, mix(T.bg, T.text, 0.82), legendW);
  helpers.audit?.({ series: { kind: 'metro-network', area: map, labels: placed, lost, wanted: items.length, must: items.filter((i) => i.must).map((i) => i.id), bottom: ly + key.length * 1.7 * u, footTop: y + h - notes.h } });
}

/** The two stations of a stretch chosen on a network poster, when it is not the whole line. */
function chosenStretch(line) {
  if (line.from === 0 && line.to === line.stops.length - 1) return null;
  const of = stationsOfLine(line);
  return [of[line.from], of[line.to]].filter((i) => i >= 0);
}

/**
 * A ladder of stations. tall[n]: the station has a second line under its name, and so a taller row. As many
 * columns as keep the lettering readable; where even those are too low for second lines, every row is equal
 * and the words stand beside the name.
 */
function ladderShape(tall, height, u, most) {
  const count = tall.length, TALL = 1.5;
  const fit = (cols, weights) => {
    const rows = Math.ceil(count / cols);
    let heaviest = 1;
    for (let c = 0; c < cols; c++) heaviest = Math.max(heaviest, weights.slice(c * rows, (c + 1) * rows).reduce((n, v) => n + v, 0));
    return { cols, rows, unit: Math.min(4.6 * u, height / heaviest) };
  };
  const stacked = tall.map((t) => (t ? TALL : 1));
  let shape = null;
  for (let cols = 1; cols <= most && !shape; cols++) {
    const f = fit(cols, stacked);
    if (f.unit >= 2.6 * u) shape = { ...f, weights: stacked, two: true };
  }
  for (let cols = 1; !shape; cols++) {
    const f = fit(cols, tall.map(() => 1));
    if (f.unit >= 2.5 * u || cols === most) shape = { ...f, weights: tall.map(() => 1), two: false };
  }
  // where each row's middle is, from the head of its column
  const at = [];
  let y = 0;
  shape.weights.forEach((w, n) => {
    if (n % shape.rows === 0) y = 0;
    at.push(y + (w * shape.unit) / 2);
    y += w * shape.unit;
  });
  return { ...shape, at, bottom: Math.max(...at.map((v, n) => v + (shape.weights[n] * shape.unit) / 2)), size: Math.max(0.9 * u, Math.min(1.75 * u, shape.unit * 0.55)) };
}

/** As many of the numbers as fit, and how many more there are. */
function fitList(helpers, head, list, size, max) {
  if (!list.length) return '';
  for (let n = list.length; n > 0; n--) {
    const s = `${head}${list.slice(0, n).join(' ')}${n < list.length ? ` +${list.length - n}` : ''}`;
    if (widthOf(helpers, s, size) <= max) return s;
  }
  return `${head}+${list.length}`;
}

function metroLine(pen, line, helpers, T, u, x, y, w, h) {
  const atlas = line.atlas, colours = lineColours(line, T), ink = inkOf(line, T), data = readAtlas(atlas);
  const top = y + metroHead(pen, line, helpers, T, u, x, y, w, colours), wide = w > LYING * h;
  const own = atlas.lines.findIndex((l) => l.n === line.name), of = stationsOfLine(line);
  const first = line.view === 'segment' ? line.from : 0, last = line.view === 'segment' ? line.to : line.stops.length - 1;
  const count = last - first + 1;
  const sideW = Math.min(w * (wide ? 0.31 : 0.37), 46 * u), gap = 2.4 * u, ladderW = w - sideW - gap;
  const notes = notesOf(line, helpers, u, w);
  const keyH = 2.6 * u, bottom = y + h - notes.h - 1 * u;
  const area = { x, y: top, w: ladderW, h: bottom - top - keyH };
  const nearby = Array.from({ length: count }, (_, n) => Boolean(of[first + n] >= 0 && data.near.get(of[first + n])));
  const L = ladderShape(nearby, area.h, u, wide ? 3 : 2), colW = area.w / L.cols;
  const cy = (n) => area.y + L.at[n], cx = (n) => area.x + Math.floor(n / L.rows) * colW + 1.6 * u;

  // the rail of each column, faint beyond the chosen stretch
  for (let c = 0; c < L.cols; c++) {
    for (let n = c * L.rows; n < Math.min(count, (c + 1) * L.rows) - 1; n++) {
      const i = first + n, onRide = i >= line.from && i < line.to;
      pen.M(cx(n), cy(n)); pen.L(cx(n + 1), cy(n + 1)); pen.stroke(onRide ? ink : mix(T.bg, ink, 0.35), 1.3 * u);
    }
    const end = Math.min(count, (c + 1) * L.rows) - 1;
    if (end >= c * L.rows && end < count - 1) { // carried on at the head of the next column
      for (let k = 1; k <= 3; k++) rect(pen, cx(end) - 0.3 * u, cy(end) + (0.6 + k * 0.55) * u, 0.6 * u, 0.28 * u);
      pen.fill(ink);
    }
  }
  let smallest = Infinity;
  const rows = [];
  for (let n = 0; n < count; n++) {
    const i = first + n, k = of[i], on = k >= 0 ? data.at[k].filter((li) => li !== own) : [], near = k >= 0 ? data.near.get(k) : null;
    const ride = i === line.from || i === line.to, faded = i < line.from || i > line.to;
    const px = cx(n), py = cy(n), r = (ride ? 1.25 : on.length ? 1.05 : 0.72) * u;
    disc(pen, px, py, r); pen.fill(T.bg);
    disc(pen, px, py, r); pen.stroke(ride ? T.text : faded ? mix(T.bg, T.text, 0.5) : T.text, (ride ? 0.45 : on.length ? 0.34 : 0.2) * u);
    if (ride) { disc(pen, px, py, 0.5 * u); pen.fill(ink); }
    const tx = px + 2.3 * u, room = colW - 4.6 * u, two = L.two && Boolean(near);
    const size = ride ? Math.min(L.size * 1.12, 1.9 * u) : L.size;
    const nameFace = face(helpers, ride ? 'grotesk' : 'text'), colour = faded ? mix(T.bg, T.text, 0.66) : T.text;
    const small = Math.max(0.9 * u, size * 0.72);
    const by = two ? py - small * 0.5 + size * 0.14 : py + size * 0.34; // the pair of lines is centred on the station
    const chips = on.map((li) => ({ li, w: widthOf(face(helpers, 'grotesk'), atlas.lines[li].n, size * 0.8) + 0.9 * size }));
    const chipsW = chips.reduce((s, c) => s + c.w + 0.4 * u, 0);
    const name = nameOf(line, i), nameW = write(pen, nameFace, name, tx, by, size, colour, 0, (two || !near ? room : room * 0.62) - chipsW);
    smallest = Math.min(smallest, size, widthOf(nameFace, name, 1) ? nameW / widthOf(nameFace, name, 1) : size);
    let at = tx + nameW + 0.7 * u;
    for (const c of chips) {
      rounded(pen, at, by - size * 0.92, c.w, size * 1.16, size * 0.3); pen.fill(colours[c.li]);
      write(pen, face(helpers, 'grotesk'), atlas.lines[c.li].n, at + c.w / 2, by - size * 0.04, size * 0.8, onColour(colours[c.li]), 0.5);
      at += c.w + 0.4 * u;
    }
    if (near) {
      const quiet = mix(T.bg, T.text, 0.74);
      const where = two ? tx : at + 0.3 * u, wide_ = two ? room : tx + room - where;
      const parts = [near.tram.length ? { head: 'tram ', list: near.tram } : null, near.rail.length ? { head: 'train ', list: near.rail } : null].filter(Boolean);
      const texts = parts.map((p) => fitList(helpers, p.head, p.list, small, wide_ / parts.length - 0.6 * u));
      if (wide_ > 6 * u) write(pen, helpers, texts.join('  ·  '), where, two ? by + small * 1.25 : by, small, quiet, 0, wide_);
    }
    const second = near && two && room > 6 * u;
    rows.push({ stop: name, station: k, lines: on.map((li) => atlas.lines[li].n), tram: near?.tram || [], rail: near?.rail || [], col: Math.floor(n / L.rows), top: by - size * (chips.length ? 0.92 : 0.76), bottom: second ? by + small * 1.5 : by + size * 0.24 });
  }
  write(pen, helpers, `Coloured tags: other metro lines. Tram and train: lines stopping within ${NEAR_M} m.`, area.x, bottom - 0.4 * u, 1.1 * u, mix(T.bg, T.text, 0.8), 0, area.w);

  // the side: where the line runs, the train, the figures
  const sx = x + w - sideW;
  const facts = line.path ? lengthOf(between(line)) / 1000 : 0;
  const figures = [[String(line.to - line.from + 1), 'stations on this ride'], facts ? [facts.toFixed(facts < 10 ? 1 : 0), 'km, about'] : null].filter(Boolean);
  const figH = 8 * u;
  const artW = line.art ? Math.min(sideW * (wide ? 0.46 : 0.78), bottom - top - figH - 16 * u) : 0;
  const map = { x: sx, y: top, w: sideW, h: Math.max(14 * u, bottom - top - artW - figH - 2 * u) };
  rounded(pen, map.x, map.y, map.w, map.h, 1.6 * u); pen.fill(mix(T.bg, T.text, 0.05));
  pen.clip({ ...map, id: 'series-map' });
  const net = fitted(line, map, 4 * u);
  for (const p of net.paths) trace(pen, p);
  pen.stroke(mix(T.bg, T.text, 0.32), 0.5 * u);
  const g = geometry(line);
  const ride = between(line).map(net.project), whole = (g.path || line.stops.map((s) => [s[1], s[2]])).map(net.project);
  trace(pen, whole); pen.stroke(T.bg, 1.7 * u);
  trace(pen, whole); pen.stroke(mix(T.bg, ink, 0.45), 0.8 * u);
  trace(pen, ride); pen.stroke(ink, 1.1 * u);
  const ends = [line.from, line.to].map((i) => net.project([line.stops[i][1], line.stops[i][2]]));
  for (const [px, py] of ends) { disc(pen, px, py, 0.95 * u); pen.fill(T.bg); disc(pen, px, py, 0.95 * u); pen.stroke(T.text, 0.35 * u); }
  const texts = new Map(), items = [];
  if (line.names) {
    [line.from, line.to].forEach((i, n) => {
      const text = nameOf(line, i), size = 1.35 * u;
      texts.set(`e${n}`, { text, size, bold: true });
      items.push({ id: `e${n}`, x: ends[n][0], y: ends[n][1], r: 0.95 * u, must: true, ...label(helpers, text, size, true) });
    });
  }
  const { placed, lost } = placeLabels(items, map, ends.map(([px, py], n) => ({ id: `e${n}`, x: px, y: py, r: 0.95 * u })), segmentsOf([whole]));
  drawLabels(pen, helpers, placed, texts, T);
  scaleBar(pen, helpers, net.project, map.x + 1.2 * u, map.y + map.h - 1.4 * u, u, 9 * u, T.text);
  pen.unclip();
  let sy = map.y + map.h + 1 * u;
  figures.forEach(([big, small], i) => {
    const fx = sx + (i * sideW) / 2, condensed = face(helpers, 'condensed');
    write(pen, condensed, big, fx, sy + 4.6 * u, 5.4 * u, ink === T.bg ? T.text : T.text, 0, sideW / 2 - u);
    write(pen, helpers, small, fx, sy + 6.4 * u, 1.15 * u, mix(T.bg, T.text, 0.8), 0, sideW / 2 - u);
  });
  sy += figH;
  if (artW > 10 * u) metroPortal(pen, sx + (sideW - artW) / 2, bottom - artW, artW, { ink, T, colors: colours, label: line.name, helpers: face(helpers, 'grotesk') });
  drawNotes(pen, helpers, notes, x, y + h - notes.h, u, mix(T.bg, T.text, 0.82), w);
  helpers.audit?.({ series: { kind: 'metro-line', area: map, labels: placed, lost, wanted: items.length, must: items.map((i) => i.id), rows, smallest, ladder: { cols: L.cols, rows: L.rows, two: L.two, unit: L.unit }, bottom: area.y + L.bottom, footTop: bottom - keyH + 0.2 * u } });
}

/* ================================ TRAM ================================ */

/** An enamel street plate. */
function plate(pen, x, y, w, h, ink, T, u) {
  rounded(pen, x, y, w, h, 2 * u); pen.fill(ink);
  rounded(pen, x + 0.8 * u, y + 0.8 * u, w - 1.6 * u, h - 1.6 * u, 1.4 * u); pen.stroke(onColour(ink), 0.22 * u);
  for (const px of [x + 2 * u, x + w - 2 * u]) for (const py of [y + 2 * u, y + h - 2 * u]) { disc(pen, px, py, 0.42 * u); pen.fill(onColour(ink)); }
}

function tramHead(pen, line, helpers, T, u, x, y, w) {
  const ink = inkOf(line, T), paper = onColour(ink), H = 11.6 * u, didone = face(helpers, 'didone');
  plate(pen, x, y, w, H, ink, T, u);
  if (line.view === 'network') {
    spaced(pen, helpers, SERIES.tram, x + 4.2 * u, y + 3.6 * u, 1.35 * u, paper, w * 0.4);
    write(pen, didone, line.cityName, x + 4 * u, y + 9.3 * u, 6 * u, paper, 0, w * 0.52);
    const km = Math.round(line.atlas.lines.reduce((n, l) => n + l.km, 0));
    [[String(line.atlas.lines.length), line.atlas.lines.length === 1 ? 'line' : 'lines'], [String(line.atlas.stations.length), 'stops'], [String(km), 'line-km']].forEach(([big, small], i) => {
      const at = x + w - 4.4 * u - (2 - i) * 11 * u;
      write(pen, didone, big, at, y + 6.6 * u, 4.6 * u, paper, 1, 10 * u);
      write(pen, helpers, small, at, y + 9.1 * u, 1.35 * u, paper, 1, 10 * u);
    });
  } else {
    const r = 4.3 * u, cx = x + 3.4 * u + r, cy = y + H / 2;
    disc(pen, cx, cy, r); pen.fill(paper);
    disc(pen, cx, cy, r - 0.65 * u); pen.stroke(ink, 0.3 * u);
    write(pen, face(helpers, 'condensed'), line.name, cx, cy + 1.9 * u, 5.4 * u, onColour(paper), 0.5, 2 * r - 1.8 * u);
    const at = cx + r + 2.4 * u, room = x + w - at - 3.6 * u;
    spaced(pen, helpers, `${SERIES.tram}  ·  ${line.cityName}`, at, y + 4 * u, 1.35 * u, paper, room);
    const a = nameOf(line, line.from), b = nameOf(line, line.to);
    fromTo(pen, didone, a === b ? `A loop from ${a}` : a, a === b ? '' : b, at, y + 8.8 * u, 4 * u, paper, paper, room);
  }
  return H + 1.2 * u;
}

/** Terminals of every line, as the back page of a timetable lists them: as large as the room allows. */
function indexShape(atlas, width, u, most = Infinity) {
  const n = atlas.lines.length;
  let shape;
  for (const least of [17, 14.5, 12.5, 10.5, 9]) {
    const cols = Math.min(n, Math.max(1, Math.floor(width / (n <= 4 ? 34 * u : least * u)))), rows = Math.ceil(n / cols);
    const step = Math.max(2.6 * u, Math.min(3.5 * u, (most - 0.6 * u) / rows));
    shape = { cols, rows, step, h: rows * step + 0.6 * u };
    if (shape.h <= most) break;
  }
  return shape;
}

function drawIndex(pen, line, helpers, T, u, x, y, w, shape_) {
  const atlas = line.atlas, ink = inkOf(line, T), colW = w / shape_.cols, narrow = face(helpers, 'condensed');
  const k = shape_.step / (3.5 * u), size = Math.max(0.9 * u, 1.08 * u * k);
  atlas.lines.forEach((l, i) => {
    const cx = x + Math.floor(i / shape_.rows) * colW, cy = y + (i % shape_.rows) * shape_.step, own = l.n === line.name;
    rounded(pen, cx, cy + 0.2 * u, 3.9 * u, shape_.step - 0.6 * u, 0.6 * u); pen.fill(own ? ink : mix(T.bg, T.text, 0.1));
    write(pen, narrow, l.n, cx + 1.95 * u, cy + shape_.step / 2 + 0.65 * u, 2.05 * u * Math.max(0.85, k), own ? onColour(ink) : T.text, 0.5, 3.4 * u);
    write(pen, helpers, atlas.stations[l.a][0], cx + 4.6 * u, cy + shape_.step / 2 - 0.3 * u, size, T.text, 0, colW - 5.4 * u);
    write(pen, helpers, atlas.stations[l.b][0], cx + 4.6 * u, cy + shape_.step / 2 + size * 1.1, size, T.text, 0, colW - 5.4 * u);
  });
}

/** The busiest junctions, far enough apart on the sheet to carry a letter each. */
function keyJunctions(atlas, data, junctions, stations, degree, u, most = 12) {
  const out = [];
  for (const i of [...junctions].sort((a, b) => data.at[b].length - data.at[a].length || degree[b].size - degree[a].size || a - b)) {
    if (out.length === most) break;
    const [px, py] = stations[i];
    if (out.some((k) => atlas.stations[k][0] === atlas.stations[i][0] || Math.hypot(stations[k][0] - px, stations[k][1] - py) < 3.3 * u)) continue;
    out.push(i);
  }
  return out;
}

function tramNetwork(pen, line, helpers, T, u, x, y, w, h) {
  const atlas = line.atlas, ink = inkOf(line, T), top = y + tramHead(pen, line, helpers, T, u, x, y, w), wide = w > LYING * h;
  // a square sheet has little height: no drawing and no junction list there, so that the network keeps its room
  const few = atlas.lines.length <= 4, short = !wide && h < 90 * u, lettered = atlas.lines.length > 8 && !short;
  const sideW = wide ? (few ? Math.max(40 * u, w * 0.34) : Math.max(62 * u, w * 0.48)) : w;
  const notes = notesOf(line, helpers, u, sideW);
  // the junction list and the thickness key, then the vehicle beside or above them
  const listCols = wide ? 3 : 2, junctionRows = lettered ? Math.ceil(12 / listCols) : 0;
  const keyH = (junctionRows ? junctionRows * 1.9 * u + 2.6 * u : 0) + (lettered || short ? 2.4 * u : 5.4 * u);
  let artW = line.art && !short ? (wide ? Math.min(sideW * 0.62, 26 * u) : 32 * u) : 0;
  let index, artH, bandH, map;
  if (wide) {
    index = indexShape(atlas, sideW, u, y + h - top - keyH - (artW ? artW * TRAM_ART + 1 * u : 0) - notes.h - 1.5 * u);
    // the drawing is the first to give way to a long list
    if (artW && index.h > y + h - top - keyH - artW * TRAM_ART - 1 * u - notes.h - 1 * u) { artW = 0; index = indexShape(atlas, sideW, u, y + h - top - keyH - notes.h - 1.5 * u); }
    artH = artW * TRAM_ART; bandH = keyH;
    map = { x, y: top, w: w - sideW - 2.4 * u, h: y + h - top };
  } else {
    index = indexShape(atlas, sideW, u, short ? y + h - top - keyH - notes.h - 34 * u : Infinity);
    artH = artW * TRAM_ART; bandH = Math.max(artH, keyH);
    const footH = bandH + 1 * u + index.h + notes.h;
    map = { x, y: top, w, h: Math.max(20 * u, y + h - top - footH - 1.2 * u) };
  }

  pen.clip({ ...map, id: 'series-map' });
  const net = fitted(line, map, (short ? 2.5 : 5) * u);
  const weight = (n) => Math.min(1.5, 0.24 + 0.17 * (n - 1)) * u;
  const counts = [...new Set(atlas.segments.map((s) => s[2].length))].sort((a, b) => a - b);
  for (const n of counts) {
    atlas.segments.forEach((s, k) => { if (s[2].length === n) trace(pen, net.paths[k]); });
    pen.stroke(mix(T.bg, T.text, Math.min(0.92, 0.55 + 0.08 * n)), weight(n));
  }
  const own = atlas.lines.findIndex((l) => l.n === line.name);
  const mine = own < 0 ? [ownWay(line, net.project)] : atlas.segments.map((s, k) => (s[2].includes(own) ? net.paths[k] : null)).filter(Boolean);
  for (const p of mine) trace(pen, p);
  pen.stroke(T.bg, 1.9 * u);
  for (const p of mine) trace(pen, p);
  pen.stroke(ink, 0.95 * u);

  const degree = atlas.stations.map(() => new Set());
  for (const [a, b] of atlas.segments) { degree[a].add(b); degree[b].add(a); }
  const ends = new Map();
  atlas.lines.forEach((l) => { for (const i of new Set([l.a, l.b])) ends.set(i, [...(ends.get(i) || []), l.n]); });
  const junctions = atlas.stations.map((_, i) => i).filter((i) => !ends.has(i) && degree[i].size >= 3 && net.data.at[i].length >= (atlas.lines.length > 3 ? 3 : 2));
  const keyed = lettered ? keyJunctions(atlas, net.data, atlas.stations.map((_, i) => i).filter((i) => junctions.includes(i) || net.data.at[i].length >= 4), net.stations, degree, u) : [];
  const markers = [];
  atlas.stations.forEach((s, i) => {
    if (ends.has(i) || junctions.includes(i) || keyed.includes(i)) return;
    disc(pen, net.stations[i][0], net.stations[i][1], 0.24 * u); pen.fill(net.data.at[i].includes(own) ? ink : T.text);
  });
  for (const i of junctions) {
    if (keyed.includes(i)) continue;
    const [px, py] = net.stations[i], r = (lettered ? 0.58 : 0.82) * u;
    disc(pen, px, py, r); pen.fill(T.bg);
    disc(pen, px, py, r); pen.stroke(T.text, 0.24 * u);
    markers.push({ id: `j${i}`, x: px, y: py, r });
  }
  for (const i of ends.keys()) {
    const [px, py] = net.stations[i];
    rect(pen, px - 0.6 * u, py - 0.6 * u, 1.2 * u, 1.2 * u); pen.fill(T.text);
    markers.push({ id: `t${i}`, x: px, y: py, r: 0.75 * u });
  }
  const letters = 'ABCDEFGHIJKL';
  keyed.forEach((i, n) => {
    const [px, py] = net.stations[i];
    disc(pen, px, py, 1.35 * u); pen.fill(T.text);
    write(pen, face(helpers, 'grotesk'), letters[n], px, py + 0.55 * u, 1.55 * u, T.bg, 0.5);
    markers.push({ id: `k${i}`, x: px, y: py, r: 1.4 * u });
  });
  const stretch = chosenStretch(line);
  if (stretch) for (const i of stretch) { disc(pen, net.stations[i][0], net.stations[i][1], 1.8 * u); pen.stroke(ink, 0.4 * u); }

  // line numbers at the ends, then names where there is room
  const texts = new Map(), items = [];
  const busy = [...ends.keys()].sort((a, b) => ends.get(b).includes(line.name) - ends.get(a).includes(line.name) || ends.get(b).length - ends.get(a).length || a - b);
  for (const i of busy) {
    const text = ends.get(i).join('  '), size = 1.25 * u;
    texts.set(`t${i}`, { text, size, bold: true, box: T.bg, colour: T.text });
    items.push({ id: `t${i}`, x: net.stations[i][0], y: net.stations[i][1], r: 0.75 * u, must: !short, ...label(helpers, text, size, true, 0.9) });
  }
  if (line.names) {
    if (!lettered) {
      for (const i of [...junctions].sort((a, b) => net.data.at[b].length - net.data.at[a].length || degree[b].size - degree[a].size || a - b)) {
        const text = `${atlas.stations[i][0]} · ${net.data.at[i].length}`, size = 1.2 * u;
        texts.set(`j${i}`, { text, size, bold: false });
        items.push({ id: `j${i}`, x: net.stations[i][0], y: net.stations[i][1], r: 0.82 * u, must: atlas.lines.length <= 3, ...label(helpers, text, size, false) });
      }
    }
    for (const i of busy) {
      const text = atlas.stations[i][0], size = 1.15 * u, id = `n${i}`;
      texts.set(id, { text, size, bold: true });
      items.push({ id, x: net.stations[i][0], y: net.stations[i][1], r: 1.6 * u, must: atlas.lines.length <= 3, ...label(helpers, text, size, true) });
    }
  }
  const { placed, lost } = placeLabels(items, map, markers, segmentsOf(net.paths));
  drawLabels(pen, helpers, placed, texts, T);
  scaleBar(pen, helpers, net.project, map.x + 0.4 * u, map.y + map.h - 0.9 * u, u, 12 * u, T.text);
  pen.unclip();

  const fx = wide ? x + w - sideW : x;
  let fy = wide ? top : map.y + map.h + 1.2 * u;
  if (wide && artW) { tramSide(pen, fx + (sideW - artW) / 2, fy, artW, { ink, T, label: line.name, kind: 'heritage', helpers: face(helpers, 'grotesk') }); fy += artH + 1 * u; }
  if (!wide && artW) tramSide(pen, x + w - artW, fy + bandH - artH, artW, { ink, T, label: line.name, kind: 'heritage', helpers: face(helpers, 'grotesk') });
  const keyW = wide ? sideW : w - (artW ? artW + 2 * u : 0);
  let ky = fy;
  if (keyed.length) {
    spaced(pen, helpers, 'Busiest junctions, and the lines that call there', fx, ky + 1.4 * u, 1.15 * u, T.text, keyW, 0.08);
    const colW = keyW / listCols, rows_ = Math.ceil(keyed.length / listCols);
    keyed.forEach((i, n) => {
      const cx = fx + Math.floor(n / rows_) * colW, cy = ky + 3.4 * u + (n % rows_) * 1.9 * u;
      disc(pen, cx + 0.85 * u, cy - 0.45 * u, 0.82 * u); pen.fill(T.text);
      write(pen, face(helpers, 'grotesk'), letters[n], cx + 0.85 * u, cy - 0.1 * u, 1 * u, T.bg, 0.5);
      write(pen, helpers, `${atlas.stations[i][0]}  ·  ${net.data.at[i].length}`, cx + 2.3 * u, cy, 1.2 * u, T.text, 0, colW - 3 * u);
    });
    ky += rows_ * 1.9 * u + 3 * u;
  }
  // the key: how thick a stretch is drawn
  const most = counts.length ? counts.at(-1) : 1, words = atlas.lines.length > 2 ? 'Thicker track, more lines:' : 'Thicker track, both lines:';
  const plain = !lettered && !short;
  if (plain) { write(pen, helpers, atlas.lines.length > 2 ? 'The thicker the track, the more lines share it.' : 'A thicker track is shared by both lines.', fx, ky + 1.6 * u, 1.3 * u, T.text, 0, keyW); ky += 2 * u; }
  let at = fx + (!plain ? write(pen, helpers, words, fx, ky + 1.4 * u, 1.15 * u, T.text, 0, keyW * 0.5) + 1.2 * u : 0);
  for (const n of [...new Set([1, Math.max(1, Math.round(most / 2)), most])]) {
    const cap = weight(n) / 2, end = at + cap + 2.8 * u; // the round ends reach half the width further
    pen.M(at + cap, ky + 1 * u); pen.L(end, ky + 1 * u); pen.stroke(mix(T.bg, T.text, Math.min(0.92, 0.55 + 0.08 * n)), weight(n));
    at = end + cap + 0.6 * u;
    at += write(pen, helpers, n === 1 ? '1 line' : `${n} lines`, at, ky + 1.4 * u, 1.1 * u, T.text) + 1.4 * u;
  }
  if (plain) write(pen, helpers, 'Ring: junction, with the number of lines', fx, ky + 3.3 * u, 1.1 * u, mix(T.bg, T.text, 0.8), 0, keyW);
  fy = wide ? fy + keyH + 0.5 * u : fy + bandH + 1 * u;
  drawIndex(pen, line, helpers, T, u, fx, fy, sideW, index);
  drawNotes(pen, helpers, notes, fx, y + h - notes.h, u, mix(T.bg, T.text, 0.82), sideW);
  helpers.audit?.({ series: { kind: 'tram-network', area: map, labels: placed, lost, wanted: items.length, must: items.filter((i) => i.must).map((i) => i.id), bottom: fy + index.h, footTop: y + h - notes.h, index, keyed: keyed.map((i, n) => ({ letter: letters[n], station: i, lines: net.data.at[i].length })) } });
}

function tramLine(pen, line, helpers, T, u, x, y, w, h) {
  const atlas = line.atlas, ink = inkOf(line, T), data = readAtlas(atlas);
  const top = y + tramHead(pen, line, helpers, T, u, x, y, w), wide = w > LYING * h;
  const of = stationsOfLine(line), first = line.view === 'segment' ? line.from : 0, last = line.view === 'segment' ? line.to : line.stops.length - 1;
  const count = last - first + 1;
  const listW = wide ? Math.max(w * (count > 30 ? 0.64 : 0.54), 66 * u) : w;
  const notes = notesOf(line, helpers, u, listW);
  let artW = line.art ? Math.min(listW * 0.66, wide ? 40 * u : 52 * u) : 0;
  const bottom = y + h - notes.h - 0.8 * u, pad = 2 * u;
  // on a sheet with little height the drawing gives way to the map
  if (!wide && artW && bottom - top - artW * TRAM_ART - Math.ceil(count / 3) * 1.9 * u - 8 * u < 24 * u) artW = 0;
  if (wide && artW && Math.ceil(count / 2) * 1.75 * u + artW * TRAM_ART + 7.4 * u > bottom - top && Math.ceil(count / 3) * 1.75 * u + artW * TRAM_ART + 7.4 * u > bottom - top) artW = 0;
  const artH = artW * TRAM_ART;
  // the ticket: as tall as its stops need, the map takes what is left
  const cols = !wide && h < 90 * u && count > 24 ? 4 : (() => { let c = wide ? 2 : 3; while (c < 3 && Math.ceil(count / c) * 2.3 * u > bottom - top - artH - 8 * u) c++; return c; })();
  const rows = Math.ceil(count / cols);
  const space = wide ? bottom - top - artH - 8 * u : (bottom - top) * 0.52 - artH - 7 * u;
  const step = Math.max(1.75 * u, Math.min(3.2 * u, space / rows)), size = Math.max(0.9 * u, Math.min(1.45 * u, step * 0.56));
  const listH = rows * step, ticketH = listH + 6.6 * u + (artH ? artH + 0.6 * u : 0);
  const ticket = { x: wide ? x + w - listW : x, y: wide ? top : bottom - ticketH, w: listW, h: wide ? bottom - top : ticketH };
  const map = { x, y: top, w: wide ? w - listW - 2 * u : w, h: wide ? y + h - top : ticket.y - top - 1.4 * u };

  pen.clip({ ...map, id: 'series-map' });
  const g = geometry(line), coords = g.path || line.stops.map((s) => [s[1], s[2]]);
  const project = frame(boundsOf([line.view === 'segment' ? between(line) : coords]), map, 5.5 * u);
  const others = data.paths.map((p) => p.map(project));
  for (const p of others) trace(pen, p);
  pen.stroke(mix(T.bg, T.text, 0.26), 0.34 * u);
  const ride = between(line).map(project), whole = coords.map(project);
  if (line.view !== 'segment') { trace(pen, whole); pen.stroke(T.bg, 1.8 * u); trace(pen, whole); pen.stroke(mix(T.bg, ink, 0.45), 0.7 * u); }
  trace(pen, ride); pen.stroke(T.bg, 2.2 * u);
  trace(pen, ride); pen.stroke(ink, 1.2 * u);
  const where = (i) => project(g.path ? g.path[line.at[i]] : [line.stops[i][1], line.stops[i][2]]);
  const markers = [], texts = new Map(), items = [];
  for (let i = first; i <= last; i++) {
    const [px, py] = where(i), end = i === line.from || i === line.to, r = (end ? 1.3 : 0.55) * u;
    disc(pen, px, py, r); pen.fill(T.bg);
    disc(pen, px, py, r); pen.stroke(T.text, (end ? 0.42 : 0.18) * u);
    if (end) { disc(pen, px, py, 0.5 * u); pen.fill(ink); }
    if (inside([px, py], map)) markers.push({ id: String(i), x: px, y: py, r });
  }
  // the ends of the ride by name; the others by their number on the ticket, junctions by name where there is room
  const degree = (k) => atlas.segments.filter((s) => s[0] === k || s[1] === k).length;
  const order = [line.from, line.to, ...Array.from({ length: count }, (_, n) => first + n).filter((i) => i !== line.from && i !== line.to)
    .sort((a, b) => (degree(of[b]) >= 3) - (degree(of[a]) >= 3) || (a % 2) - (b % 2) || a - b)];
  if (line.names) {
    for (const i of order) {
      const [px, py] = where(i);
      if (!inside([px, py], map)) continue;
      const end = i === line.from || i === line.to, number = i - first + 1, named = end || (of[i] >= 0 && degree(of[i]) >= 3);
      const text = named ? `${number}  ${nameOf(line, i)}` : String(number), s = (end ? 1.7 : 1.15) * u;
      texts.set(String(i), { text, size: s, bold: end });
      items.push({ id: String(i), x: px, y: py, r: (end ? 1.3 : 0.55) * u, must: end, ...label(helpers, text, s, end) });
    }
  }
  const { placed, lost } = placeLabels(items, map, markers, segmentsOf([whole]));
  drawLabels(pen, helpers, placed, texts, T);
  scaleBar(pen, helpers, project, map.x + 0.4 * u, map.y + map.h - 0.9 * u, u, 12 * u, T.text);
  pen.unclip();

  // the ticket
  rounded(pen, ticket.x, ticket.y, ticket.w, ticket.h, 1.2 * u); pen.fill(mix(T.bg, T.text, 0.055));
  for (let px = ticket.x + 2 * u; px < ticket.x + ticket.w - 1.6 * u; px += 2.1 * u) { disc(pen, px, ticket.y, 0.55 * u); }
  pen.fill(T.bg);
  const km = line.path ? lengthOf(between(line)) / 1000 : 0;
  spaced(pen, helpers, `${line.to - line.from + 1} stops${km ? `  ·  about ${km.toFixed(km < 10 ? 1 : 0)} km` : ''}  ·  one ride without a change`, ticket.x + pad, ticket.y + 3 * u, 1.2 * u, T.text, ticket.w - 2 * pad, 0.1);
  write(pen, helpers, 'Small numbers: other lines of the timetable data at that stop.', ticket.x + pad, ticket.y + 4.9 * u, 1.05 * u, mix(T.bg, T.text, 0.8), 0, ticket.w - 2 * pad);
  const colW = (ticket.w - 2 * pad) / cols, listY = ticket.y + 6 * u, list = [];
  let smallest = Infinity;
  for (let n = 0; n < count; n++) {
    const i = first + n, cx = ticket.x + pad + Math.floor(n / rows) * colW, cy = listY + (n % rows) * step + size * 1.05;
    const end = i === line.from || i === line.to, faded = i < line.from || i > line.to, k = of[i];
    const transfers = k >= 0 ? data.at[k].map((li) => atlas.lines[li].n).filter((s) => s !== line.name) : [];
    const colour = faded ? mix(T.bg, T.text, 0.66) : T.text, nameFace = face(helpers, end ? 'grotesk' : 'text');
    write(pen, face(helpers, 'condensed'), String(n + 1), cx + 1.9 * size, cy, size, end ? (ratio(ink, T.bg) > 3 ? ink : T.text) : mix(T.bg, T.text, 0.72), 1, 1.8 * size);
    const nx = cx + 2.4 * size, room = colW - 2.4 * size - 1.2 * u;
    const name = nameOf(line, i), small = Math.max(0.82 * u, size * 0.7), need = transfers.length ? widthOf(helpers, transfers.join(' '), small) + 0.6 * u : 0;
    // beside the name where both fit; else under it, where the rows are tall enough
    const full = widthOf(nameFace, name, size), two = step >= 2.9 * u && need && full + need > room;
    // the name first: the numbers take what it leaves, but never less than room to say how many there are
    const keep = two || !need ? 0 : Math.max(widthOf(helpers, '+99', small) + 0.6 * u, Math.min(need, room - full));
    const used = write(pen, nameFace, name, nx, cy, size, colour, 0, room - keep);
    smallest = Math.min(smallest, used / widthOf(nameFace, name, 1));
    if (transfers.length) {
      const tx = two ? nx : nx + used + 0.6 * u, tw = two ? room : room - used - 0.6 * u;
      write(pen, helpers, fitList(helpers, '', transfers, small, tw), tx, two ? cy + small * 1.15 : cy, small, mix(T.bg, T.text, 0.68), 0, tw);
    }
    list.push({ stop: name, station: k, lines: transfers, col: Math.floor(n / rows), top: cy - size * 0.76, bottom: transfers.length && two ? cy + small * 1.37 : cy + size * 0.24 });
  }
  if (artW) tramSide(pen, ticket.x + (ticket.w - artW) / 2, ticket.y + ticket.h - artH - 0.4 * u, artW, { ink, T, label: line.name, kind: 'modern', helpers: face(helpers, 'grotesk') });
  drawNotes(pen, helpers, notes, wide ? ticket.x : x, y + h - notes.h, u, mix(T.bg, T.text, 0.82), listW);
  helpers.audit?.({ series: { kind: 'tram-line', area: map, labels: placed, lost, wanted: items.length, must: items.filter((i) => i.must).map((i) => i.id), rows: list, smallest, bottom: listY + listH, footTop: ticket.y + ticket.h - (artH ? artH + 0.4 * u : 0) + 0.3 * u } });
}

/* ================================ */

export function drawSeriesCard(pen, line, L, T, helpers) {
  const u = L.u, pad = 0.4 * u, x = L.card.x + pad, y = L.card.y + pad, w = L.card.w - 2 * pad, h = L.card.h - 2 * pad;
  const draw = line.series === 'metro' ? (line.view === 'network' ? metroNetwork : metroLine) : (line.view === 'network' ? tramNetwork : tramLine);
  draw(pen, line, helpers, T, u, x, y, w, h);
}
