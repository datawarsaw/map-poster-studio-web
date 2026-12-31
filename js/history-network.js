// SPDX-License-Identifier: MIT
// P19: Historical Networks — pure validation and vector poster renderer for historical snapshots of
// rail, metro and tram networks. Independent of live GTFS (transit/). Every diagram clearly marks its
// year, sources, verification date, schematic connectors, reconstructions and uncertain segments.
import { write, disc, dashes } from './rail.js';
import { layoutPlaceLabels } from './places.js';
import { drawNetworkIcon } from './history-art.js';
import { wrap } from './rail-poster.js';

export const HIST_COLLECTIONS = { legendary: 'Legendary Railways', 'historical-network': 'Historical Networks' };
export const HIST_ERAS = { '1840-1899': '1840–1899', '1900-1919': '1900–1919', '1920-1945': '1920–1945', '1946-1979': '1946–1979' };
export const NET_KINDS = {
  verified: 'Confirmed corridor',
  approx: 'Reconstruction / approximate',
  schematic: 'Schematic connector',
  uncertain: 'Uncertain / independent',
};
export const NET_MODES = { tram: 'Tram network', metro: 'Metro / underground', rail: 'Railway network' };
export const MAX_NET_STATIONS = 120;
export const MAX_NET_LINES = 24;

export class HistNetError extends Error { name = 'HistNetError'; }
const bad = (why) => { throw new HistNetError(why); };
const isObj = (v) => typeof v === 'object' && v !== null && !Array.isArray(v);
const tidy = (s, max) => String(s ?? '').replace(/\p{Cc}+/gu, ' ').trim().slice(0, max);
const num = (v, lo, hi) => (Number.isFinite(v) && v >= lo && v <= hi ? v : null);
const hexCol = (s) => (/^#[0-9a-fA-F]{6}$/.test(s) ? s.toLowerCase() : null);
const isoDate = (s) => (/^\d{4}-(0[1-9]|1[0-2])-(0[1-9]|[12]\d|3[01])$/.test(s) ? s : '');

/* ---------- validation ---------- */

/** Validate a historical network snapshot. strict: damaged data throws HistNetError. */
export function validateHistNet(raw, { strict = false } = {}) {
  const fail = (why = 'Its historical network data is damaged.') => (strict ? bad(why) : null);
  if (raw === undefined || raw === null) return null;
  if (!isObj(raw)) return fail();
  const id = tidy(raw.id, 48);
  const year = Number.isInteger(raw.year) && raw.year >= 1800 && raw.year <= 2100 ? raw.year : null;
  const era = Object.hasOwn(HIST_ERAS, raw.era) ? raw.era : null;
  const mode = Object.hasOwn(NET_MODES, raw.mode) ? raw.mode : null;
  if (!id || !year || !era || !mode) return fail('Missing historical network id, year, era or mode.');

  if (!Array.isArray(raw.stations) || raw.stations.length < 2 || raw.stations.length > MAX_NET_STATIONS) {
    return fail('Historical network needs between 2 and 120 stations.');
  }
  const stations = [];
  const stationIds = new Set();
  for (const s of raw.stations) {
    if (!isObj(s)) return fail('Invalid station entry.');
    const sid = tidy(s.id, 32);
    const lat = num(s.lat, -85, 85);
    const lon = num(s.lon, -180, 180);
    if (!sid || stationIds.has(sid) || lat === null || lon === null) return fail(`Invalid or duplicate station: ${sid}`);
    stationIds.add(sid);
    stations.push({
      id: sid,
      name: tidy(s.name, 48),
      lat,
      lon,
      ...(s.hub === true && { hub: true }),
      ...(s.end === true && { end: true }),
      ...(s.today && { today: tidy(s.today, 48) }),
      ...(s.note && { note: tidy(s.note, 80) }),
    });
  }

  if (!Array.isArray(raw.lines) || raw.lines.length < 1 || raw.lines.length > MAX_NET_LINES) {
    return fail('Historical network needs between 1 and 24 lines.');
  }
  const lines = [];
  const lineIds = new Set();
  for (const l of raw.lines) {
    if (!isObj(l)) return fail('Invalid line entry.');
    const lid = tidy(l.id, 32);
    const color = hexCol(l.color);
    const kind = Object.hasOwn(NET_KINDS, l.kind) ? l.kind : 'schematic';
    if (!lid || lineIds.has(lid) || !color || !Array.isArray(l.stations) || l.stations.length < 2) {
      return fail(`Invalid line entry: ${lid}`);
    }
    const seq = [];
    for (const sid of l.stations) {
      if (typeof sid !== 'string' || !stationIds.has(sid)) return fail(`Line ${lid} references unknown station ${sid}`);
      if (seq.at(-1) === sid) return fail(`Line ${lid} has consecutive duplicate station ${sid}`);
      seq.push(sid);
    }
    const segKinds = isObj(l.segKinds)
      ? Object.fromEntries(Object.entries(l.segKinds).filter(([, k]) => Object.hasOwn(NET_KINDS, k)))
      : {};
    lineIds.add(lid);
    lines.push({
      id: lid,
      badge: tidy(l.badge, 10),
      name: tidy(l.name, 64),
      color,
      kind,
      ...(Object.keys(segKinds).length && { segKinds }),
      ...(l.opened && { opened: tidy(l.opened, 32) }),
      ...(l.termini && { termini: tidy(l.termini, 68) }),
      ...(l.note && { note: tidy(l.note, 100) }),
      stations: seq,
    });
  }

  const water = Array.isArray(raw.water)
    ? raw.water
        .slice(0, 12)
        .filter((w) => isObj(w) && Array.isArray(w.pts) && w.pts.length >= 2)
        .map((w) => ({
          label: tidy(w.label, 32),
          type: w.type === 'sea' ? 'sea' : 'river',
          pts: w.pts
            .filter((p) => Array.isArray(p) && p.length === 2 && num(p[0], -85, 85) !== null && num(p[1], -180, 180) !== null)
            .map(([a, o]) => [a, o]),
        }))
        .filter((w) => w.pts.length >= 2)
    : [];

  const sources = Array.isArray(raw.sources)
    ? raw.sources
        .slice(0, 10)
        .filter(isObj)
        .map((s) => ({
          what: tidy(s.what, 16),
          name: tidy(s.name, 200),
          licence: tidy(s.licence, 80),
          url: /^https:\/\/[^\s"<>()]{4,240}$/.test(s.url) ? s.url : '',
          verified: isoDate(s.verified),
        }))
    : [];

  const show = isObj(raw.show) ? raw.show : {};
  const highlight = typeof show.highlight === 'string' && lineIds.has(show.highlight) ? show.highlight : '';
  return {
    id,
    city: tidy(raw.city, 40),
    country: tidy(raw.country, 40),
    year,
    era,
    mode,
    gauge: tidy(raw.gauge, 40),
    schematic: raw.schematic !== false,
    snapshotNote: tidy(raw.snapshotNote, 360),
    schematicNote: tidy(raw.schematicNote, 360),
    caption: tidy(raw.caption, 90),
    verified: isoDate(raw.verified),
    stations,
    lines,
    water,
    notes: (Array.isArray(raw.notes) ? raw.notes : []).slice(0, 4).map((x) => tidy(x, 160)).filter(Boolean),
    credit: (Array.isArray(raw.credit) ? raw.credit : []).slice(0, 3).map((x) => tidy(x, 180)).filter(Boolean),
    sources,
    show: {
      labels: show.labels !== false,
      legend: show.legend !== false,
      notice: show.notice !== false,
      water: show.water !== false,
      highlight,
    },
  };
}

/* ---------- metrics & credits ---------- */

const RAD = Math.PI / 180;
const M = 111195.08;

export function histNetBounds(net) {
  let south = 90, north = -90, west = 180, east = -180;
  for (const s of net.stations) {
    south = Math.min(south, s.lat); north = Math.max(north, s.lat);
    west = Math.min(west, s.lon); east = Math.max(east, s.lon);
  }
  const lat = (south + north) / 2, lon = (west + east) / 2;
  const c = Math.cos(lat * RAD);
  return {
    south, north, west, east, lat, lon,
    w: Math.max(1000, (east - west) * M * c),
    h: Math.max(1000, (north - south) * M),
  };
}

export const histNetCentre = (net) => {
  const b = histNetBounds(net);
  return { lat: b.lat, lon: b.lon };
};

/** Lines as a rider counts them: a branch drawn apart carries the badge of its line. */
export const histNetLineCount = (net) => new Set(net.lines.map((l) => l.badge || l.id)).size;

export const histNetSummary = (net) => {
  const hubs = net.stations.filter((s) => s.hub).length;
  return `${net.city} · ${net.year} · ${histNetLineCount(net)} lines · ${net.stations.length} stations (${hubs} hubs)${net.gauge ? ` · ${net.gauge}` : ''}`;
};

export function histNetCredits(net) {
  if (!net) return [];
  const out = [`${net.city} (${net.year}) — ${NET_MODES[net.mode]}${net.schematic ? ', schematic reconstruction' : ''}`];
  if (net.verified) out.push(`Verified ${net.verified}`);
  if (net.credit?.length) out.push(...net.credit);
  else out.push(...net.sources.map((s) => [s.name, s.licence].filter(Boolean).join(', ')));
  if (net.schematicNote) out.push(net.schematicNote);
  return out;
}

/** Collect every segment kind actually present on the network for the legend key. */
export function usedNetKinds(net) {
  const set = new Set();
  for (const l of net.lines) {
    set.add(l.kind);
    if (l.segKinds) for (const k of Object.values(l.segKinds)) set.add(k);
  }
  return Object.keys(NET_KINDS).filter((k) => set.has(k));
}

/* ---------- rendering helpers ---------- */

const rect = (pen, x, y, w, h) => { pen.M(x, y); pen.L(x + w, y); pen.L(x + w, y + h); pen.L(x, y + h); pen.Z(); };

function mixHex(a, b, t) {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  return '#' + [0, 1, 2].map((i) => Math.round(pa[i] + (pb[i] - pa[i]) * t).toString(16).padStart(2, '0')).join('');
}

function strokeNetKind(pen, pts, kind, color, width, u) {
  const run = (lines) => { for (const l of lines) l.forEach(([x, y], i) => (i ? pen.L(x, y) : pen.M(x, y))); };
  if (kind === 'verified' || kind === 'schematic') {
    run([pts]);
    pen.stroke(color, kind === 'verified' ? width : width * 0.88);
  } else if (kind === 'approx') {
    run(dashes(pts, 2.0 * u, 1.0 * u));
    pen.stroke(color, width * 0.92);
  } else {
    run(dashes(pts, 0.65 * u, 1.05 * u));
    pen.stroke(color, width * 0.78);
  }
}

function placeNonOverlapping(items, box, pad, u) {
  const placed = [];
  const hits = (a, b) => a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.h + pad && a.y + a.h + pad > b.y;
  const inside = (r) => r.x >= box.x + pad && r.y >= box.y + pad && r.x + r.w <= box.x + box.w - pad && r.y + r.h <= box.y + box.h - pad;
  const markerHits = (r, id) => items.some((m) => m.id !== id && r.x < m.mx + m.r && r.x + r.w > m.mx - m.r && r.y < m.my + m.r && r.y + r.h > m.my - m.r);
  for (const it of items) {
    const gap = it.r + 0.55 * u;
    const far = it.r + 2.2 * u;
    const candidates = [
      [it.mx + gap, it.my - it.h / 2],
      [it.mx - gap - it.w, it.my - it.h / 2],
      [it.mx - it.w / 2, it.my - gap - it.h],
      [it.mx - it.w / 2, it.my + gap],
      [it.mx + gap * 0.78, it.my - gap * 0.78 - it.h],
      [it.mx - gap * 0.78 - it.w, it.my - gap * 0.78 - it.h],
      [it.mx + gap * 0.78, it.my + gap * 0.78],
      [it.mx - gap * 0.78 - it.w, it.my + gap * 0.78],
      [it.mx + far, it.my - far - it.h],
      [it.mx - far - it.w, it.my - far - it.h],
      [it.mx + far, it.my + far],
      [it.mx - far - it.w, it.my + far],
    ];
    let best = null, bestPenalty = Infinity;
    for (let i = 0; i < candidates.length; i++) {
      const r = { x: candidates[i][0], y: candidates[i][1], w: it.w, h: it.h, id: it.id, mx: it.mx, my: it.my, leader: i >= 8 };
      if (!inside(r)) continue;
      if (placed.some((p) => hits(r, p))) continue;
      const pen = i * 0.5 + (markerHits(r, it.id) ? 20 : 0);
      if (pen < bestPenalty) { bestPenalty = pen; best = r; }
    }
    if (best) placed.push(best);
  }
  // Those left out get a second try further off, on a leader line. No label already set moves.
  for (const it of items.filter((x) => !placed.some((p) => p.id === x.id))) {
    const spots = [3.6, 5.4].flatMap((d) => [[1, 0], [-1, 0], [0, 1], [0, -1], [0.75, 0.75], [-0.75, 0.75], [0.75, -0.75], [-0.75, -0.75]].map(([dx, dy]) => {
      const reach = it.r + d * u;
      return { x: it.mx + dx * reach - (it.w * (1 - Math.sign(dx))) / 2, y: it.my + dy * reach - (it.h * (1 - Math.sign(dy))) / 2, w: it.w, h: it.h, id: it.id, mx: it.mx, my: it.my, leader: true };
    }));
    const free = spots.find((r) => inside(r) && !markerHits(r, it.id) && !placed.some((p) => hits(r, p)));
    if (free) placed.push(free);
  }
  return placed;
}

/** Draw a subtle schematic water body (river ribbon or sea polygon). */
function drawWater(pen, net, project, T, u, helpers, map) {
  if (!net.show.water || !net.water.length) return;
  for (const body of net.water) {
    const pts = body.pts.map(([lat, lon]) => project(lat, lon));
    if (body.type === 'sea') {
      pts.forEach(([x, y], i) => (i ? pen.L(x, y) : pen.M(x, y)));
      pen.Z();
      pen.fill(T.water);
    } else {
      pts.forEach(([x, y], i) => (i ? pen.L(x, y) : pen.M(x, y)));
      pen.stroke(T.water, 4.2 * u);
    }
    if (body.label) {
      const idx = body.type === 'sea' ? Math.floor(pts.length / 2) : Math.max(0, Math.min(pts.length - 1, pts.length >= 6 ? 1 : 0));
      const mid = pts[idx];
      if (mid[0] > map.x + 6 * u && mid[0] < map.x + map.w - 6 * u && mid[1] > map.y + 4 * u && mid[1] < map.y + map.h - 4 * u) {
        write(pen, helpers, body.label.toUpperCase(), mid[0], mid[1] + 0.5 * u, 1.25 * u, mixHex(T.water, T.text, 0.55), 0.5, 16 * u);
      }
    }
  }
}

/** Build parallel-offset edge table so overlapping routes stay visually separated. */
function buildEdgeOffsets(net) {
  const pairUsers = new Map();
  const edgeKey = (a, b) => (a < b ? `${a}|${b}` : `${b}|${a}`);
  for (const l of net.lines) {
    for (let i = 1; i < l.stations.length; i++) {
      const key = edgeKey(l.stations[i - 1], l.stations[i]);
      if (!pairUsers.has(key)) pairUsers.set(key, []);
      pairUsers.get(key).push(l.id);
    }
  }
  const offsetOf = (a, b, lid) => {
    const users = pairUsers.get(edgeKey(a, b)) || [lid];
    const idx = users.indexOf(lid);
    const n = users.length;
    if (n <= 1) return 0;
    const dir = a < b ? 1 : -1;
    return (idx - (n - 1) / 2) * dir;
  };
  return offsetOf;
}

/** Compute layout boxes for the Historical Network poster (portrait bottom band vs landscape side column). */
export function histNetPlan(net, card, u, helpers) {
  const pad = 1.2 * u, gap = 1.8 * u;
  const x = card.x, y = card.y + pad, w = card.w, h = card.h - pad - 0.6 * u;
  const beside = w > 1.42 * h;
  const headH = 6.2 * u;
  const kinds = usedNetKinds(net);
  const creditLines = histNetCredits(net);
  const showLegend = net.show.legend;
  const showNotice = net.show.notice;

  if (beside) {
    const sideW = Math.max(w * 0.31, Math.min(62 * u, w * 0.38));
    const map = { x, y: y + headH + 0.8 * u, w: w - sideW - gap, h: h - headH - 0.8 * u };
    const panel = { x: x + map.w + gap, y: y + headH + 0.8 * u, w: sideW, h: map.h };
    return { beside, head: { x, y, w, h: headH }, map, panel, kinds, creditLines, showLegend, showNotice };
  }
  // Portrait: bottom legend & credit band sized compactly so the network diagram dominates without clipping!
  const cols = w >= 85 * u ? 3 : 2;
  const legendRows = showLegend ? Math.ceil(net.lines.length / cols) : 0;
  const keyRows = showLegend && kinds.length ? Math.ceil((kinds.length + 1) / Math.min(3, kinds.length + 1)) : 0;
  const snapLines = showNotice && net.snapshotNote ? wrap(helpers, net.snapshotNote, 1.05 * u, w, 5).length : 0;
  const schLines = showNotice && net.schematicNote ? wrap(helpers, net.schematicNote, 0.98 * u, w, 4).length : 0;
  const footLines = creditLines.filter((c) => c !== net.schematicNote).flatMap((c) => wrap(helpers, c, 0.95 * u, w, 3)).length;
  const capH = net.caption ? 3.2 : 0;
  const rawPanelH = (
    (showLegend ? 2.6 + legendRows * 3.0 + (keyRows ? 0.9 + keyRows * 2.2 : 0) : 0) +
    capH +
    (snapLines ? snapLines * 1.48 + 0.5 : 0) +
    (schLines ? schLines * 1.38 + 0.5 : 0) +
    footLines * 1.32 +
    2.6
  ) * u;
  // What must not be cut off: the legend, the maker's own note, both descriptions and the source line, measured
  // as they are drawn. Where that exceeds the usual share of the card (a square sheet with many lines), the map
  // gives up some more room, up to half of the card.
  const lines = (text, size, most) => (text ? wrap(helpers, text, size * u, w, most).length : 0);
  const noteLines = lines(net.caption, 1.38, 2);
  const snap = showNotice ? lines(net.snapshotNote, 1.02, 7) : 0, sch = showNotice ? lines(net.schematicNote, 0.96, 6) : 0;
  const owedLines = creditLines.slice(net.verified ? 2 : 1).filter((c) => c !== net.schematicNote).reduce((n, c) => n + lines(c, 0.92, 4), 0);
  const needed = (
    (showLegend ? 3.5 + legendRows * 2.95 + Math.ceil((kinds.length + 1) / Math.min(3, kinds.length + 1)) * 2.15 + 0.6 : 1.8) +
    (noteLines ? noteLines * 1.8 + 0.3 : 0) +
    (snap ? snap * 1.38 + 0.35 : 0) +
    (sch ? sch * 1.28 + 0.35 : 0) +
    owedLines * 1.22 + 0.1
  ) * u;
  const panelH = Math.max(Math.min(h * 0.5, needed), Math.min(h * 0.42, Math.max(12 * u, rawPanelH)));
  const map = { x, y: y + headH + 0.8 * u, w, h: Math.max(20 * u, h - headH - 0.8 * u - gap - panelH) };
  const panel = { x, y: map.y + map.h + gap, w, h: panelH };
  return { beside, head: { x, y, w, h: headH }, map, panel, kinds, creditLines, showLegend, showNotice };
}

/** Draw the full Historical Network card inside L.card. */
export function drawHistNetCard(pen, net, L, T, helpers) {
  const card = L.card, u = L.u;
  const P = histNetPlan(net, card, u, helpers);
  const { head, map, panel, kinds, creditLines } = P;
  const faded = mixHex(T.bg, T.text, 0.22);
  const muted = mixHex(T.bg, T.text, 0.68);
  const highlight = net.show.highlight || '';

  /* --- Header bar: mode icon, year badge, gauge, schematic pill --- */
  drawNetworkIcon(pen, net.mode, head.x, head.y + 0.5 * u, 4.8 * u, 4.8 * u, T);
  const tx = head.x + 6.0 * u;
  write(pen, helpers, String(net.year), tx, head.y + 4.3 * u, 4.6 * u, T.accent, 0, 20 * u);
  const afterYear = tx + 13.5 * u;
  write(pen, helpers, NET_MODES[net.mode].toUpperCase(), afterYear, head.y + 2.2 * u, 1.5 * u, T.text, 0, head.w * 0.42);
  const subMeta = [net.country, net.gauge, `${histNetLineCount(net)} lines`].filter(Boolean).join('  ·  ');
  write(pen, helpers, subMeta, afterYear, head.y + 4.1 * u, 1.35 * u, muted, 0, head.w * 0.48);
  if (net.schematic) {
    const pillText = 'SCHEMATIC RECONSTRUCTION';
    const pw = Math.min(head.w * 0.36, 30 * u), ph = 3.0 * u;
    const px = head.x + head.w - pw, py = head.y + 1.4 * u;
    rect(pen, px, py, pw, ph); pen.fill(T.text);
    write(pen, helpers, pillText, px + pw / 2, py + 2.05 * u, 1.2 * u, T.bg, 0.5, pw - 1.8 * u);
  }
  rect(pen, head.x, head.y + head.h - 0.1 * u, head.w, 0.18 * u); pen.fill(T.text);

  /* --- Network map window --- */
  const b = histNetBounds(net);
  const cosLat = Math.cos(b.lat * RAD);
  const dense = net.stations.length >= 20;
  const padFracX = dense ? 0.08 : 0.12, padFracY = dense ? 0.10 : 0.14;
  const spanLon = Math.max(0.01, (b.east - b.west) * cosLat);
  const spanLat = Math.max(0.01, b.north - b.south);
  const sc = Math.min((map.w * (1 - 2 * padFracX)) / spanLon, (map.h * (1 - 2 * padFracY)) / spanLat);
  const project = (lat, lon) => [
    map.x + map.w / 2 + (lon - b.lon) * cosLat * sc,
    map.y + map.h / 2 - (lat - b.lat) * sc,
  ];
  const stById = new Map(net.stations.map((s) => [s.id, s]));

  // Subtle paper inset + frame
  rect(pen, map.x, map.y, map.w, map.h); pen.fill(mixHex(T.bg, T.water, 0.08));
  pen.clip({ ...map, id: 'hist-net-map' });

  // Schematic lat/lon graticule ticks
  const stepDeg = spanLat < 0.12 ? 0.02 : spanLat < 0.35 ? 0.05 : 0.1;
  const latMin = Math.floor((b.south - 0.05) / stepDeg) * stepDeg;
  const latMax = Math.ceil((b.north + 0.05) / stepDeg) * stepDeg;
  const lonMin = Math.floor((b.west - 0.05) / stepDeg) * stepDeg;
  const lonMax = Math.ceil((b.east + 0.05) / stepDeg) * stepDeg;
  for (let lat = latMin; lat <= latMax; lat += stepDeg) {
    const [, py] = project(lat, b.lon);
    if (py > map.y && py < map.y + map.h) { pen.M(map.x, py); pen.L(map.x + map.w, py); }
  }
  for (let lon = lonMin; lon <= lonMax; lon += stepDeg) {
    const [px] = project(b.lat, lon);
    if (px > map.x && px < map.x + map.w) { pen.M(px, map.y); pen.L(px, map.y + map.h); }
  }
  pen.stroke(mixHex(T.bg, T.text, 0.09), 0.08 * u);

  // Water bodies (simplified river / sea)
  drawWater(pen, net, project, T, u, helpers, map);

  // Draw network lines (non-highlighted first, highlighted on top!)
  const offsetOf = buildEdgeOffsets(net);
  const baseWidth = Math.max(0.68, Math.min(1.15, Math.min(map.w, map.h) / (72 * u))) * u;
  const parallelGap = baseWidth * 1.18;
  const orderedLines = [...net.lines].sort((a, z) => (a.id === highlight ? 1 : z.id === highlight ? -1 : 0));

  for (const l of orderedLines) {
    const isDim = Boolean(highlight && l.id !== highlight);
    const col = isDim ? faded : l.color;
    const lw = isDim ? baseWidth * 0.65 : highlight === l.id ? baseWidth * 1.38 : baseWidth;
    for (let i = 1; i < l.stations.length; i++) {
      const aId = l.stations[i - 1], zId = l.stations[i];
      const sA = stById.get(aId), sB = stById.get(zId);
      const [ax, ay] = project(sA.lat, sA.lon);
      const [bx, by] = project(sB.lat, sB.lon);
      const dx = bx - ax, dy = by - ay, len = Math.hypot(dx, dy) || 1;
      const off = offsetOf(aId, zId, l.id) * parallelGap;
      const nx = (-dy / len) * off, ny = (dx / len) * off;
      const pts = [[ax + nx, ay + ny], [bx + nx, by + ny]];
      const segKey = `${aId}->${zId}`, revKey = `${zId}->${aId}`;
      const segKind = l.segKinds?.[segKey] || l.segKinds?.[revKey] || l.kind;
      // Background halo so crossing lines read cleanly
      pen.M(pts[0][0], pts[0][1]); pen.L(pts[1][0], pts[1][1]);
      pen.stroke(T.bg, lw + 0.42 * u);
      strokeNetKind(pen, pts, segKind, col, lw, u);
    }
  }

  // Station nodes (count active lines per station)
  const degree = new Map();
  const activeHit = new Set();
  for (const l of net.lines) {
    for (const sid of l.stations) {
      degree.set(sid, (degree.get(sid) || 0) + 1);
      if (!highlight || l.id === highlight) activeHit.add(sid);
    }
  }
  for (const s of net.stations) {
    const [sx, sy] = project(s.lat, s.lon);
    const dim = highlight && !activeHit.has(s.id);
    const strokeCol = dim ? faded : T.text;
    if (s.hub) {
      disc(pen, sx, sy, 1.35 * u); pen.fill(T.bg);
      disc(pen, sx, sy, 1.35 * u); pen.stroke(strokeCol, 0.34 * u);
      disc(pen, sx, sy, 0.62 * u); pen.fill(strokeCol);
    } else if (s.end) {
      disc(pen, sx, sy, 0.92 * u); pen.fill(T.bg);
      disc(pen, sx, sy, 0.92 * u); pen.stroke(strokeCol, 0.3 * u);
    } else {
      disc(pen, sx, sy, 0.62 * u); pen.fill(T.bg);
      disc(pen, sx, sy, 0.62 * u); pen.stroke(strokeCol, 0.22 * u);
    }
  }

  // Collision-free station labels (hubs and endpoints first; overlapping labels omitted cleanly!)
  if (net.show.labels) {
    const ranked = [...net.stations]
      .filter((s) => s.name)
      .sort((a, z) => Number(Boolean(z.hub)) - Number(Boolean(a.hub)) || Number(Boolean(z.end)) - Number(Boolean(a.end)) || (degree.get(z.id) || 0) - (degree.get(a.id) || 0));
    const items = [], meta = new Map();
    for (const s of ranked) {
      const [sx, sy] = project(s.lat, s.lon);
      if (sx < map.x + 1.5 * u || sx > map.x + map.w - 1.5 * u || sy < map.y + 1.5 * u || sy > map.y + map.h - 1.5 * u) continue;
      const dim = highlight && !activeHit.has(s.id);
      const size = (dense ? (s.hub ? 1.32 : s.end ? 1.24 : 1.08) : (s.hub ? 1.62 : s.end ? 1.45 : 1.22)) * u;
      const set = helpers.setLine(helpers.face, helpers.plain ? helpers.plain(s.name) : s.name, 0.02);
      items.push({ id: s.id, mx: sx, my: sy, r: (s.hub ? 1.65 : 1.1) * u, w: set.width * size + 1.0 * u, h: size * 1.46 });
      meta.set(s.id, { set, size, dim, hub: Boolean(s.hub) });
    }
    const safeBox = { x: map.x + 0.5 * u, y: map.y + 0.5 * u, w: map.w - 1.0 * u, h: map.h - 1.0 * u };
    for (const box of placeNonOverlapping(items, safeBox, 0.5 * u, u)) {
      const m = meta.get(box.id), f = m.size / m.set.upm;
      if (box.leader) {
        const cx = Math.max(box.x, Math.min(box.x + box.w, box.mx));
        const cy = Math.max(box.y, Math.min(box.y + box.h, box.my));
        pen.M(box.mx, box.my); pen.L(cx, cy); pen.stroke(muted, 0.09 * u);
      }
      rect(pen, box.x, box.y, box.w, box.h); pen.fill(T.bg);
      if (m.hub) { rect(pen, box.x, box.y, box.w, box.h); pen.stroke(m.dim ? faded : muted, 0.09 * u); }
      for (const [dx, path] of m.set.run) helpers.glyph(pen, path, box.x + 0.5 * u + dx * f, box.y + m.size * 1.06, f);
      pen.fill(m.dim ? muted : T.text);
    }
  }

  // Vector north indicator in top-left of map window (no missing arrow glyphs)
  const nx0 = map.x + 2.2 * u, ny0 = map.y + 1.6 * u;
  pen.M(nx0, ny0); pen.L(nx0 - 0.65 * u, ny0 + 1.35 * u); pen.L(nx0 + 0.65 * u, ny0 + 1.35 * u); pen.Z(); pen.fill(muted);
  write(pen, helpers, 'N', nx0, ny0 + 2.9 * u, 1.3 * u, muted, 0.5, 4 * u);
  pen.unclip();
  rect(pen, map.x, map.y, map.w, map.h); pen.stroke(T.text, 0.16 * u);

  /* --- Legend, Key, Notice & Attribution panel --- */
  rect(pen, panel.x, panel.y, panel.w, 0.16 * u); pen.fill(T.text);
  let py = panel.y + 1.8 * u;

  if (P.showLegend) {
    write(pen, helpers, `LINES IN ${net.year}`, panel.x, py, 1.3 * u, T.text, 0, panel.w);
    py += 1.0 * u;
    const cols = P.beside ? 1 : (panel.w >= 85 * u ? 3 : 2);
    const colW = panel.w / cols;
    const rowH = P.beside ? (net.lines.length >= 8 ? 2.65 : 3.4) * u : 2.95 * u;
    net.lines.forEach((l, i) => {
      const cx = panel.x + (i % cols) * colW;
      const cy = py + Math.floor(i / cols) * rowH;
      const isDim = Boolean(highlight && l.id !== highlight);
      const col = isDim ? faded : l.color;
      // Swatch line in the line's actual style
      strokeNetKind(pen, [[cx, cy + 1.05 * u], [cx + 3.8 * u, cy + 1.05 * u]], l.kind, col, 0.82 * u, u);
      const label = [l.badge, l.name].filter(Boolean).join(' · ');
      const lSize = P.beside && net.lines.length >= 8 ? 1.16 * u : 1.32 * u;
      write(pen, helpers, label, cx + 4.6 * u, cy + 1.4 * u, lSize, isDim ? muted : T.text, 0, colW - 5.2 * u);
      if (l.termini) {
        write(pen, helpers, l.termini, cx + 4.6 * u, cy + (P.beside && net.lines.length >= 8 ? 2.28 : 2.6) * u, 0.92 * u, muted, 0, colW - 5.2 * u);
      }
    });
    py += Math.ceil(net.lines.length / cols) * rowH + 0.7 * u;

    // Style key (corridor / reconstruction / schematic / uncertain) + hub node glyph
    const keyCols = P.beside ? 1 : Math.min(3, kinds.length + 1);
    const kColW = panel.w / keyCols;
    const kRowH = (P.beside && net.lines.length >= 8 ? 1.8 : 2.15) * u;
    kinds.forEach((k, i) => {
      const kx = panel.x + (i % keyCols) * kColW;
      const ky = py + Math.floor(i / keyCols) * kRowH;
      strokeNetKind(pen, [[kx, ky + 0.65 * u], [kx + 3.0 * u, ky + 0.65 * u]], k, T.text, 0.52 * u, u);
      write(pen, helpers, NET_KINDS[k], kx + 3.6 * u, ky + 1.0 * u, 1.0 * u, muted, 0, kColW - 4.2 * u);
    });
    // Hub symbol
    const hi = kinds.length;
    const hx = panel.x + (hi % keyCols) * kColW;
    const hy = py + Math.floor(hi / keyCols) * kRowH;
    disc(pen, hx + 1.3 * u, hy + 0.65 * u, 0.68 * u); pen.fill(T.bg);
    disc(pen, hx + 1.3 * u, hy + 0.65 * u, 0.68 * u); pen.stroke(T.text, 0.2 * u);
    disc(pen, hx + 1.3 * u, hy + 0.65 * u, 0.3 * u); pen.fill(T.text);
    write(pen, helpers, 'Interchange hub', hx + 3.6 * u, hy + 1.0 * u, 1.0 * u, muted, 0, kColW - 4.2 * u);
    py += Math.ceil((kinds.length + 1) / keyCols) * kRowH + 0.6 * u;
  }

  if (net.caption) {
    for (const s of wrap(helpers, net.caption, 1.38 * u, panel.w, 2)) {
      write(pen, helpers, s, panel.x, py + 1.05 * u, 1.38 * u, T.accent, 0, panel.w);
      py += 1.8 * u;
    }
    py += 0.3 * u;
  }

  // The source and licence line is owed on every sheet: the notes leave room for it, and where the whole foot
  // does not fit, its first lines (they repeat the header and the date in the source line) give way.
  const wrapFoot = (list) => list.filter((c) => c !== net.schematicNote).flatMap((c) => wrap(helpers, c, 0.92 * u, panel.w, 4));
  const owed = wrapFoot(creditLines.slice(net.verified ? 2 : 1));
  const notesEnd = panel.y + panel.h - (owed.length * 1.22 + 0.1) * u;

  if (P.showNotice && net.snapshotNote) {
    for (const s of wrap(helpers, net.snapshotNote, 1.02 * u, panel.w, 7)) {
      if (py + 1.3 * u > notesEnd) break;
      write(pen, helpers, s, panel.x, py + 0.85 * u, 1.02 * u, T.text, 0, panel.w);
      py += 1.38 * u;
    }
    py = Math.min(py + 0.35 * u, notesEnd);
  }

  if (P.showNotice && net.schematicNote) {
    for (const s of wrap(helpers, net.schematicNote, 0.96 * u, panel.w, 6)) {
      if (py + 1.25 * u > notesEnd) break;
      write(pen, helpers, s, panel.x, py + 0.8 * u, 0.96 * u, muted, 0, panel.w);
      py += 1.28 * u;
    }
    py = Math.min(py + 0.35 * u, notesEnd);
  }

  // Mandatory attribution & verification date
  let foot = wrapFoot(creditLines);
  if (py + foot.length * 1.22 * u > panel.y + panel.h) foot = owed;
  for (const s of foot) {
    if (py + 1.2 * u > panel.y + panel.h) break;
    write(pen, helpers, s, panel.x, py + 0.78 * u, 0.92 * u, muted, 0, panel.w);
    py += 1.22 * u;
  }
}
