// SPDX-License-Identifier: MIT
// P16.3: original vector illustrations of the trains of the historical editions, drawn for this studio.
// Each train is described once, in metres (x to the front, y up from the rail), and shown three ways:
// a side elevation in livery, a retro poster in perspective and a technical drawing.
// Pure module: only the pen it is given. Dimensions are printed only where a source gives them.

export const ART_VARIANTS = { profile: 'Side profile', poster: 'Retro poster', technical: 'Technical drawing', none: 'No illustration' };
/** Height of the illustration's row on the card, in the card's unit. */
export const ART_HEIGHT = { profile: 13, poster: 28, technical: 22 };

/* ---------- shapes ---------- */

export const poly = (pts, f, extra) => ({ t: 'p', pts, f, ...extra });
export const box = (x0, y0, x1, y1, f, extra) => poly([[x0, y0], [x1, y0], [x1, y1], [x0, y1]], f, extra);
export const line = (pts, w, f, extra) => ({ t: 'l', pts, w, f, ...extra });
export const wheel = (x, r, extra) => ({ t: 'w', x, y: r, r, spokes: 0, ...extra });
export const dot = (x, y, r, f, extra) => ({ t: 'c', x, y, r, f, ...extra });
export const word = (s, x, y, h, f, max) => ({ t: 's', s, x, y, h, f, max });
/** Points along an arc, angles in degrees. */
export const arc = (cx, cy, rx, ry, from, to, n = 10) => Array.from({ length: n + 1 }, (_, i) => {
  const a = ((from + ((to - from) * i) / n) * Math.PI) / 180;
  return [cx + rx * Math.cos(a), cy + ry * Math.sin(a)];
});
/** A window with a rounded or arched head. */
export const window_ = (x0, y0, x1, y1, r, f = 'glass') => {
  const k = Math.min(r, (x1 - x0) / 2, (y1 - y0) / 2);
  return poly([[x0, y0], [x1, y0], ...arc(x1 - k, y1 - k, k, k, 0, 90, 4), ...arc(x0 + k, y1 - k, k, k, 90, 180, 4)], f);
};
export const bogie = (cx, half, r, extra = {}) => [
  box(cx - half - r * 0.6, r * 0.75, cx + half + r * 0.6, r * 1.45, 'under'),
  wheel(cx - half, r, { kind: 'carried', ...extra }), wheel(cx + half, r, { kind: 'carried', ...extra }),
  dot(cx, r * 1.1, r * 0.32, 'metal'),
  line([[cx - half, r], [cx, r * 1.25], [cx + half, r]], 0.07, 'metal'),
];
export const windows = (from, to, n, gap, y0, y1, r, f) => {
  const w = (to - from - gap * (n - 1)) / n;
  return Array.from({ length: n }, (_, i) => window_(from + i * (w + gap), y0, from + i * (w + gap) + w, y1, r, f));
};

/* ---------- 1883: a sleeping car, tender and 2-4-0 ---------- */

function orient1883() {
  const s = [];
  // The sleeping car: teak body, clerestory roof, open end platforms, two bogies.
  s.push(line([[2.6, 1.05], [6, 0.55], [12.4, 0.55], [15.8, 1.05]], 0.08, 'metal'), line([[6, 0.55], [6, 1.1]], 0.08, 'metal'), line([[12.4, 0.55], [12.4, 1.1]], 0.08, 'metal'));
  s.push(...bogie(3.3, 0.95, 0.46), ...bogie(15.2, 0.95, 0.46));
  s.push(box(0.15, 1.02, 18.35, 1.25, 'under'));
  s.push(box(0.75, 1.25, 17.75, 3.35, 'body', { s: true }));
  s.push(poly([[0.55, 3.35], [17.95, 3.35], [17.6, 3.68], [0.9, 3.68]], 'roof'));
  s.push(poly([[2.4, 3.68], [16.1, 3.68], ...arc(15.6, 3.96, 0.5, 0.2, 0, 90, 4), ...arc(2.9, 3.96, 0.5, 0.2, 90, 180, 4)], 'roof'));
  s.push(...windows(2.7, 15.8, 14, 0.22, 3.76, 4.02, 0.05, 'glass'));
  s.push(...windows(1.15, 17.35, 11, 0.42, 2.22, 3.08, 0.28, 'glass'));
  s.push(box(0.75, 1.92, 17.75, 2.06, 'trim'), box(0.75, 3.19, 17.75, 3.26, 'trim'));
  for (let i = 0; i <= 22; i++) s.push(line([[1.0 + i * 0.75, 1.32], [1.0 + i * 0.75, 1.84]], 0.035, 'trim'));
  s.push(word('WAGONS-LITS', 9.25, 1.52, 0.34, 'trim', 7));
  for (const x of [0.2, 17.75]) s.push(line([[x, 1.25], [x, 2.35], [x + 0.55, 2.35]], 0.06, 'metal'), line([[x + 0.28, 1.25], [x + 0.28, 2.35]], 0.05, 'metal'));
  // The tender.
  s.push(box(18.75, 0.82, 25.35, 1.15, 'under'), wheel(20.1, 0.58, { spokes: 9, kind: 'tender' }), wheel(23.9, 0.58, { spokes: 9, kind: 'tender' }));
  s.push(poly([[19.0, 1.15], [25.2, 1.15], [25.2, 2.5], [24.4, 2.5], [23.6, 2.25], [19.0, 2.25]], 'loco', { s: true }));
  s.push(box(19.35, 1.4, 24.85, 1.98, 'none', { s: 'trim' }));
  s.push(poly([[19.3, 2.25], [20.0, 2.75], [20.9, 2.55], [21.7, 2.9], [22.6, 2.6], [23.4, 2.72], [23.9, 2.25]], 'coal'));
  s.push(line([[18.35, 1.1], [19.0, 1.1]], 0.14, 'under'), line([[25.2, 1.1], [25.9, 1.1]], 0.14, 'under'));
  // The engine: frames, boiler, smokebox, chimney, dome, weatherboard cab, splashers and rods.
  s.push(box(25.8, 1.0, 34.3, 1.42, 'under'));
  s.push(wheel(27.5, 0.98, { spokes: 16, kind: 'driver' }), wheel(30.0, 0.98, { spokes: 16, kind: 'driver' }), wheel(32.9, 0.56, { spokes: 10, kind: 'leading' }));
  for (const x of [27.5, 30.0]) s.push(poly([[x - 1.12, 1.42], ...arc(x, 0.98, 1.14, 1.14, 157, 23, 12), [x + 1.12, 1.42]], 'loco', { s: 'trim' }));
  s.push(box(28.6, 1.78, 33.0, 3.08, 'loco', { s: true }));
  for (const x of [29.6, 30.9, 32.2]) s.push(line([[x, 1.8], [x, 3.06]], 0.07, 'brass'));
  s.push(box(33.0, 1.42, 33.95, 3.18, 'under', { s: true }));
  s.push(poly([[33.25, 3.18], [33.75, 3.18], [33.66, 4.12], [33.82, 4.34], [33.18, 4.34], [33.34, 4.12]], 'under'));
  s.push(poly([[30.4, 3.08], ...arc(30.85, 3.5, 0.45, 0.45, 180, 0, 10), [31.3, 3.08]], 'brass', { s: true }));
  s.push(box(28.85, 3.08, 29.15, 3.45, 'brass'), dot(29.0, 3.55, 0.13, 'brass'));
  s.push(box(25.8, 1.42, 28.6, 2.62, 'loco', { s: true }), box(26.2, 1.62, 28.2, 2.4, 'none', { s: 'trim' }));
  s.push(line([[28.3, 2.62], [28.3, 3.72]], 0.16, 'loco'), line([[26.6, 2.62], [26.6, 3.66]], 0.07, 'metal'), poly([[26.35, 3.62], [28.75, 3.62], [28.6, 3.82], [26.5, 3.82]], 'under'));
  s.push(dot(28.3, 3.1, 0.2, 'glass', { s: true }));
  s.push(box(31.55, 0.72, 32.55, 1.22, 'loco', { s: true }), line([[31.55, 0.97], [30.0, 0.98]], 0.09, 'metal'), line([[27.5, 0.86], [30.0, 0.86]], 0.13, 'metal'));
  s.push(dot(27.5, 0.86, 0.12, 'metal'), dot(30.0, 0.86, 0.12, 'metal'));
  s.push(box(33.95, 1.05, 34.3, 1.4, 'red'), line([[34.3, 1.22], [34.75, 1.22]], 0.12, 'metal'), dot(34.78, 1.22, 0.2, 'metal'));
  s.push(box(33.7, 1.78, 34.0, 2.2, 'brass'), poly([[34.2, 1.05], [34.75, 0.18], [34.45, 0.18], [33.9, 1.05]], 'under'));
  return {
    name: 'Express d\'Orient', length: 35, height: 4.34, shapes: s,
    nose: { x: 33.95, y: 2.3, ry: 0.86 },
    dims: [{ from: 0.75, to: 17.75, label: 'sleeping car 17.5 m (E. About, 1884)' }],
    note: 'Engine not named in the sources: a 2-4-0 of the period is drawn. Train with engine and tender 75 m (H. de Blowitz).',
    livery: { body: '#8a5a2b', roof: '#cfc8b6', under: '#1f1c19', trim: '#e3c26f', glass: '#b9d3d8', metal: '#5d5a55', loco: '#24523b', brass: '#c9a23a', coal: '#17140f', red: '#9e2b20' },
    poster: { sky: '#132a3f', ray: '#c9622f', ground: '#1b1712', ink: '#f2e6c9' },
  };
}

/* ---------- 1928: LNER A1 4472, corridor tender and a teak coach ---------- */

function scotsman1928() {
  const s = [];
  // A teak corridor coach.
  s.push(...bogie(3.2, 1.25, 0.53), ...bogie(15.4, 1.25, 0.53));
  s.push(box(6.0, 0.7, 12.6, 1.0, 'under'), box(0.3, 1.05, 18.3, 1.3, 'under'));
  s.push(box(0.3, 1.3, 18.3, 3.4, 'teak', { s: true }));
  s.push(poly([[0.3, 3.4], [18.3, 3.4], ...arc(16.8, 3.55, 1.5, 0.36, 0, 90, 5), ...arc(1.8, 3.55, 1.5, 0.36, 90, 180, 5)], 'roof', { s: true }));
  s.push(...windows(1.1, 17.5, 12, 0.3, 2.3, 3.14, 0.14));
  for (let i = 0; i <= 16; i++) s.push(line([[0.55 + i * 1.095, 1.38], [0.55 + i * 1.095, 2.2]], 0.045, 'trim'));
  s.push(box(0.3, 2.2, 18.3, 2.26, 'trim'), box(18.3, 1.5, 18.75, 3.55, 'under'));
  // The corridor tender, with its round window at the back.
  s.push(box(18.85, 0.95, 26.5, 1.3, 'under'));
  for (const x of [19.75, 21.55, 23.6, 25.6]) s.push(wheel(x, 0.64, { spokes: 10, kind: 'tender' }), box(x - 0.3, 0.55, x + 0.3, 0.8, 'under'));
  s.push(poly([[19.0, 1.3], [26.4, 1.3], [26.4, 3.05], [24.9, 3.05], [24.4, 3.42], [19.3, 3.42], [19.0, 3.1]], 'apple', { s: true }));
  s.push(box(19.45, 1.55, 25.95, 2.85, 'none', { s: 'lining' }));
  s.push(word('L · N · E · R', 22.7, 1.98, 0.62, 'lettering', 5));
  s.push(dot(19.75, 2.6, 0.26, 'glass', { s: 'brass' }), box(18.75, 1.5, 19.0, 3.4, 'under'));
  s.push(poly([[20.6, 3.42], [21.4, 3.82], [22.4, 3.64], [23.2, 3.9], [24.4, 3.42]], 'coal'));
  // The Pacific: cab, wide firebox, long tapered boiler, no smoke deflectors in 1928.
  s.push(box(26.6, 1.05, 39.6, 1.3, 'under'));
  s.push(wheel(27.55, 0.56, { spokes: 10, kind: 'trailing' }), wheel(29.65, 1.016, { spokes: 20, kind: 'driver' }), wheel(31.87, 1.016, { spokes: 20, kind: 'driver' }), wheel(34.09, 1.016, { spokes: 20, kind: 'driver' }));
  s.push(wheel(36.55, 0.48, { spokes: 10, kind: 'leading' }), wheel(38.45, 0.48, { spokes: 10, kind: 'leading' }));
  s.push(poly([[29.35, 1.95], [29.9, 2.3], [31.0, 2.02], [37.8, 2.02], [38.1, 3.5], [30.6, 3.62], [29.35, 3.55]], 'apple', { s: true }));
  for (const x of [31.4, 33.2, 35.0, 36.8]) s.push(line([[x, 2.05], [x, 3.56]], 0.05, 'lining'));
  s.push(box(37.8, 1.85, 39.0, 3.55, 'under', { s: true }), dot(39.0, 2.7, 0.16, 'metal'));
  s.push(poly([[38.0, 3.53], [38.75, 3.53], [38.68, 3.86], [38.78, 3.96], [37.97, 3.96], [38.07, 3.86]], 'under'));
  s.push(poly([[33.9, 3.55], ...arc(34.4, 3.66, 0.5, 0.24, 180, 0, 8), [34.9, 3.55]], 'apple', { s: true }));
  s.push(box(30.75, 3.6, 31.0, 3.85, 'brass'), box(31.2, 3.6, 31.45, 3.85, 'brass'));
  s.push(poly([[26.6, 1.3], [29.35, 1.3], [29.35, 3.55], [29.0, 3.82], [27.0, 3.82], [27.0, 2.55], [26.6, 2.3]], 'apple', { s: true }));
  s.push(poly([[27.35, 2.65], [27.35, 3.35], [27.75, 3.45], [28.75, 3.45], [28.75, 2.65]], 'glass', { s: 'brass' }));
  s.push(word('4472', 28.0, 1.78, 0.5, 'lettering', 1.9));
  s.push(poly([[29.35, 1.95], [30.0, 2.28], [35.9, 2.28], [36.5, 1.78], [39.2, 1.78], [39.2, 1.62], [36.4, 1.62], [35.8, 2.12], [30.1, 2.12], [29.35, 1.72]], 'under', { s: 'lining' }));
  s.push(poly([[30.95, 2.28], ...arc(31.87, 2.12, 0.92, 0.48, 180, 0, 10), [32.79, 2.28]], 'apple', { s: 'brass' }));
  s.push(word('FLYING SCOTSMAN', 31.87, 2.34, 0.17, 'lettering', 1.6));
  s.push(box(35.75, 0.62, 37.3, 1.38, 'apple', { s: true }), line([[35.75, 1.0], [34.09, 1.02]], 0.1, 'metal'));
  s.push(line([[29.65, 0.86], [34.09, 0.86]], 0.15, 'metal'), line([[34.09, 0.86], [35.7, 1.0]], 0.13, 'metal'));
  s.push(line([[36.2, 1.38], [35.3, 1.7], [33.2, 1.62], [31.87, 1.02]], 0.07, 'metal'), line([[33.2, 1.62], [33.4, 0.95]], 0.07, 'metal'));
  for (const x of [29.65, 31.87, 34.09]) s.push(dot(x, 0.86, 0.14, 'metal'));
  s.push(box(39.25, 1.0, 39.6, 1.45, 'red'), line([[39.6, 1.24], [39.95, 1.24]], 0.14, 'metal'), dot(39.98, 1.24, 0.22, 'metal'));
  return {
    name: 'Flying Scotsman', length: 40.2, height: 3.96, shapes: s,
    nose: { x: 39.0, y: 2.7, ry: 0.85 },
    dims: [{ from: 18.85, to: 40.19, label: 'engine and tender 70 ft (21.34 m)' }],
    note: 'LNER class A1 4-6-2 No. 4472 with corridor tender, driving wheels 6 ft 8 in (2032 mm), height 13 ft (3.96 m).',
    livery: { teak: '#9a6431', roof: '#d9d4c8', under: '#1c1b19', trim: '#e0b862', glass: '#b9d3d8', metal: '#8f8b84', apple: '#4f7f2f', lining: '#e9e2c4', lettering: '#f1dc94', brass: '#c9a23a', coal: '#17140f', red: '#b3261e' },
    poster: { sky: '#e7b85a', ray: '#f3d79a', ground: '#2a3320', ink: '#1d2416' },
  };
}

/* ---------- 1961: SBB RAe TEE II ---------- */

function gottardo1961() {
  const s = [];
  const skirt = (x0, x1) => s.push(box(x0, 0.45, x1, 1.0, 'under'));
  // The power car in the middle of the set: two three-axle bogies, the middle axle only carrying, and pantographs.
  skirt(7.4, 16.2);
  for (const cx of [4.3, 19.3]) {
    s.push(box(cx - 2.5, 0.55, cx + 2.5, 1.0, 'under'), wheel(cx - 1.8, 0.555, { kind: 'driver' }), wheel(cx, 0.47, { kind: 'carried' }), wheel(cx + 1.8, 0.555, { kind: 'driver' }));
  }
  s.push(box(0.4, 1.0, 23.2, 3.55, 'cream', { s: true }), box(0.4, 2.15, 23.2, 3.05, 'band'));
  s.push(poly([[0.4, 3.55], [23.2, 3.55], [22.8, 3.9], [0.8, 3.9]], 'roof', { s: true }));
  s.push(...windows(1.4, 8.6, 6, 0.28, 2.27, 2.93, 0.12));
  for (let i = 0; i < 14; i++) s.push(box(9.4 + i * 0.6, 2.2, 9.75 + i * 0.6, 3.0, 'metal'));
  s.push(...windows(18.4, 22.4, 3, 0.3, 2.27, 2.93, 0.12));
  s.push(box(0.4, 1.55, 23.2, 1.68, 'band'));
  for (const x of [6.0, 17.2]) {
    s.push(line([[x - 0.9, 4.0], [x + 0.2, 4.55], [x - 0.6, 5.1]], 0.09, 'metal'), line([[x + 0.2, 4.55], [x + 0.8, 4.0]], 0.07, 'metal'), line([[x - 1.35, 5.1], [x + 0.15, 5.1]], 0.12, 'under'));
    s.push(box(x - 1.0, 3.9, x + 1.0, 4.02, 'under'));
  }
  s.push(box(23.2, 1.1, 23.9, 3.45, 'under'));
  // The driving trailer: the rounded nose with its raised windscreen.
  skirt(30.0, 41.4);
  s.push(...bogie(27.2, 1.3, 0.47), ...bogie(44.4, 1.3, 0.47));
  s.push(poly([[23.9, 1.0], [46.6, 1.0], [48.4, 1.15], [49.35, 1.55], [49.55, 2.0], [49.3, 2.4], [48.4, 2.72], [47.55, 2.9], [46.7, 3.5], [45.8, 3.6], [23.9, 3.55]], 'cream', { s: true }));
  s.push(poly([[23.9, 2.15], [47.6, 2.15], [47.55, 2.9], [47.3, 3.05], [23.9, 3.05]], 'band'));
  s.push(poly([[23.9, 3.55], [44.6, 3.6], [44.2, 3.9], [24.3, 3.9]], 'roof', { s: true }));
  s.push(...windows(24.6, 42.0, 13, 0.3, 2.27, 2.93, 0.12));
  s.push(window_(43.3, 1.2, 44.1, 2.98, 0.18, 'glass'), window_(45.0, 2.45, 45.8, 3.0, 0.12, 'glass'));
  s.push(poly([[46.45, 2.95], [47.45, 2.93], [46.75, 3.42], [46.3, 3.45]], 'glass', { s: true }));
  s.push(box(23.9, 1.55, 42.9, 1.68, 'band'), poly([[47.6, 1.55], [49.4, 1.6], [49.5, 1.75], [47.6, 1.68]], 'band'));
  s.push(dot(48.95, 1.75, 0.16, 'glass', { s: true }), dot(48.6, 2.35, 0.1, 'glass', { s: true }));
  s.push(word('T E E', 47.6, 1.82, 0.36, 'band', 1.3), word('GOTTARDO', 33.0, 1.2, 0.34, 'band', 4));
  s.push(poly([[46.8, 0.55], [48.6, 0.55], [49.1, 1.15], [46.8, 1.0]], 'under'));
  return {
    name: 'TEE Gottardo', length: 49.6, height: 5.16, shapes: s,
    dims: [],
    note: 'SBB RAe TEE II, five cars, 125.3 m (power car and one driving car drawn). Height 4210 mm, wheels 1110 mm driven, 940 mm carrying.',
    livery: { cream: '#ece0bd', band: '#8f1f27', roof: '#9a9b99', under: '#35332f', glass: '#a9c6cf', metal: '#6b6a66' },
    poster: { sky: '#8f1f27', ray: '#b0353a', ground: '#1f1d1b', ink: '#f4ead0' },
  };
}

/* ---------- 1936: PKP SAx, the Luxtorpeda ---------- */

function luxtorpeda1936() {
  const s = [];
  s.push(box(6.6, 0.45, 15.9, 0.85, 'under'));
  for (const cx of [4.3, 18.2]) {
    s.push(wheel(cx - 1.535, 0.515, { kind: cx < 10 ? 'carried' : 'driver' }), wheel(cx + 1.535, 0.515, { kind: cx < 10 ? 'driver' : 'carried' }));
    s.push(box(cx - 0.9, 0.55, cx + 0.9, 0.9, 'under'));
  }
  // One streamlined body, a cab at each end, with arches over the wheels.
  const arches = [2.765, 5.835, 16.665, 19.735];
  const bottom = arches.flatMap((x) => [[x - 0.68, 0.62], ...arc(x, 0.6, 0.66, 0.66, 165, 15, 8), [x + 0.68, 0.62]]);
  s.push(poly([[0.55, 0.62], ...bottom, [21.95, 0.62], [22.4, 0.95], [22.5, 1.35], [22.15, 1.75], [21.2, 2.02], [20.45, 2.42], [19.4, 2.62], [3.1, 2.62], [2.05, 2.42], [1.3, 2.02], [0.35, 1.75], [0, 1.35], [0.1, 0.95]], 'cream', { s: true }));
  s.push(poly([[0.1, 0.95], [0.02, 1.25], [1.4, 1.42], [21.1, 1.42], [22.48, 1.25], [22.4, 0.95], [21.95, 0.62], [20.45, 0.62], [20.3, 1.0], [19.73, 1.26], [19.16, 1.0], [19.0, 0.62], [17.4, 0.62], [17.23, 1.0], [16.66, 1.26], [16.1, 1.0], [15.95, 0.62], [6.55, 0.62], [6.4, 1.0], [5.83, 1.26], [5.27, 1.0], [5.1, 0.62], [3.5, 0.62], [3.33, 1.0], [2.76, 1.26], [2.2, 1.0], [2.05, 0.62], [0.55, 0.62]], 'band'));
  s.push(poly([[2.4, 2.58], [3.2, 2.62], [19.3, 2.62], [20.1, 2.58], [19.2, 2.74], [3.3, 2.74]], 'roof', { s: true }));
  s.push(...windows(3.6, 16.2, 11, 0.16, 1.62, 2.34, 0.16));
  s.push(box(16.75, 0.95, 17.5, 2.42, 'none', { s: 'metal' }), window_(16.86, 1.62, 17.39, 2.34, 0.16, 'glass'), ...windows(17.95, 19.35, 2, 0.14, 1.62, 2.34, 0.16));
  for (const flip of [false, true]) {
    const at = (x) => (flip ? 22.5 - x : x);
    s.push(poly([[at(20.3), 2.3], [at(20.95), 2.0], [at(21.35), 1.78], [at(19.85), 1.7], [at(19.8), 2.3]], 'glass', { s: true }));
    s.push(dot(at(22.12), 1.3, 0.14, 'glass', { s: true }), line([[at(20.6), 0.62], [at(20.6), 1.7]], 0.03, 'metal'));
  }
  s.push(line([[1.4, 1.5], [21.1, 1.5]], 0.06, 'trim'));
  for (let i = 0; i < 8; i++) s.push(line([[9.6 + i * 0.45, 0.68], [9.6 + i * 0.45, 1.15]], 0.07, 'metal'));
  s.push(word('PKP', 12.9, 1.02, 0.3, 'trim', 1.4), word('SAx 90081', 15.0, 1.02, 0.24, 'trim', 1.8));
  return {
    name: 'Luxtorpeda', length: 22.5, height: 2.74, shapes: s,
    dims: [{ from: 0, to: 22.5, label: '22.5 m' }, { from: 2.765, to: 5.835, label: '3.07 m', level: 1 }],
    note: 'PKP SAx 90081-85 (Fablok), axles (1A)′(A1)′, wheels 1030 mm, height 2.64 m, two MAN diesels. Colours illustrative.',
    livery: { cream: '#e9ddb8', band: '#7d2320', roof: '#a7a8a4', under: '#24221f', glass: '#a9c6cf', metal: '#6f6c66', trim: '#e9ddb8' },
    poster: { sky: '#1f4a46', ray: '#2f665c', ground: '#171512', ink: '#f0e4c2' },
  };
}

const BUILD = { orient1883, scotsman1928, gottardo1961, luxtorpeda1936 };
export const ART_TRAINS = Object.keys(BUILD);
const made = new Map();
export const trainArt = (id) => { if (!made.has(id)) made.set(id, BUILD[id]()); return made.get(id); };

/* ---------- drawing ---------- */

export const circle = (x, y, r, n = 20) => arc(x, y, r, r, 0, 360 - 360 / n, n - 1);

/** Trace a closed shape through a projection of metres to the page. */
export function trace(pen, pts, at, close = true) {
  pts.forEach((p, i) => { const [x, y] = at(p); if (i) pen.L(x, y); else pen.M(x, y); });
  if (close) pen.Z();
}
/** A round thing as a polygon, so that perspective bends it correctly. */
const ring = (pen, x, y, r, at, n = 24) => trace(pen, circle(x, y, r, n), at);

/**
 * The train, shape by shape. at: metres → page; scale(x): page units per metre at that place;
 * colour(role) → colour or null; edge: the outline every solid shape gets, or null. mono: a drawing in line.
 */
export function paint(pen, train, at, scale, colour, edge, thin, helpers, mono = false) {
  for (const s of train.shapes) {
    if (s.t === 'p') {
      const fill = s.f === 'none' ? null : colour(s.f);
      if (fill) { trace(pen, s.pts, at); pen.fill(fill); }
      const out = s.s === true ? edge : typeof s.s === 'string' ? colour(s.s) : edge;
      if (out) { trace(pen, s.pts, at); pen.stroke(out, thin * (typeof s.s === 'string' ? 1.3 : 1)); }
    } else if (s.t === 'l') {
      trace(pen, s.pts, at, false); pen.stroke(mono ? edge : colour(s.f), mono ? thin : s.w * scale(s.pts[0][0]));
    } else if (s.t === 'c') {
      ring(pen, s.x, s.y, s.r, at, 14); pen.fill(colour(s.f));
      const out = typeof s.s === 'string' ? colour(s.s) : edge;
      if (out) { ring(pen, s.x, s.y, s.r, at, 14); pen.stroke(out, thin); }
    } else if (s.t === 'w') {
      // A tyre, a face lighter than it, spokes or a disc, and the hub.
      ring(pen, s.x, s.y, s.r, at); pen.fill(colour('tyre'));
      if (edge) { ring(pen, s.x, s.y, s.r, at); pen.stroke(edge, thin); }
      ring(pen, s.x, s.y, s.r * 0.8, at); pen.fill(colour(s.spokes ? 'well' : 'face'));
      if (edge) { ring(pen, s.x, s.y, s.r * 0.8, at); pen.stroke(edge, thin); }
      for (let i = 0; i < s.spokes; i++) {
        const a = (i * 2 * Math.PI) / s.spokes;
        trace(pen, [[s.x, s.y], [s.x + 0.8 * s.r * Math.cos(a), s.y + 0.8 * s.r * Math.sin(a)]], at, false);
      }
      if (s.spokes) pen.stroke(mono ? edge : colour('spoke'), mono ? thin : s.r * 0.07 * scale(s.x));
      ring(pen, s.x, s.y, s.r * 0.2, at, 12); pen.fill(colour('hub'));
    } else {
      const set = helpers.setLine(helpers.face, s.s, 0.04), k = scale(s.x);
      const size = Math.min((s.h * k) / 0.72, set.width ? (s.max * k) / set.width : Infinity), f = size / set.upm;
      const [x, y] = at([s.x, s.y]);
      for (const [dx, path] of set.run) helpers.glyph(pen, path, x - (set.width * size) / 2 + dx * f, y, f);
      if (set.run.length) pen.fill(mono ? edge : colour(s.f));
    }
  }
}

export const rectPath = (pen, x, y, w, h) => { pen.M(x, y); pen.L(x + w, y); pen.L(x + w, y + h); pen.L(x, y + h); pen.Z(); };
export const seg = (pen, x0, y0, x1, y1) => { pen.M(x0, y0); pen.L(x1, y1); };

function profile(pen, train, b, T, u, helpers) {
  const k = Math.min(b.w / train.length, (b.h - 1.6 * u) / train.height), x0 = b.x + (b.w - train.length * k) / 2, rail = b.y + b.h - 1.0 * u;
  const colours = { ...train.livery, tyre: '#22201d', face: train.livery.metal, well: '#34302b', spoke: train.livery.metal, hub: '#d8d3c6' };
  rectPath(pen, b.x, rail, b.w, 0.22 * u); pen.fill(T.text);
  for (let x = b.x + 0.6 * u; x < b.x + b.w - u; x += 2.2 * u) rectPath(pen, x, rail + 0.45 * u, 1.1 * u, 0.3 * u);
  pen.fill(T.text);
  // A hairline round the large shapes keeps cream bodies on cream paper and dark wheels on dark paper.
  paint(pen, train, ([x, y]) => [x0 + x * k, rail - y * k], () => k, (role) => colours[role], T.text, 0.09 * u, helpers);
}

/** Side shapes through a projective transform: straight lines stay straight, the far end shrinks. */
export function posterProjection(train, b) {
  const L = train.length, c = 1.2 / L, eye = 1.25;
  const f = Math.min((b.h * 0.64) / train.height, (b.w * 0.9 * (1 + c * L)) / L);
  const nose = b.x + b.w * 0.95 - Math.max(0, b.w * 0.9 - (f * L) / (1 + c * L)) * 0.4;
  const ground = b.y + b.h * 0.9, horizon = ground - eye * f;
  const scale = (x) => f / (1 + c * Math.max(0, L - x));
  const at = ([x, y]) => { const d = Math.max(-0.02 / c, L - x), w = 1 + c * d; return [nose - (f * d) / w, horizon + ((eye - y) * f) / w]; };
  return { at, scale, horizon, ground, nose, vanish: [nose - f / c, horizon], f };
}

function poster(pen, train, b, T, u, helpers, title) {
  const P = posterProjection(train, b), C = train.poster;
  rectPath(pen, b.x, b.y, b.w, b.h); pen.fill(C.sky);
  pen.clip({ ...b, id: 'train-art' }); // its own name in an SVG file, or it would borrow the map's window
  const [vx, vy] = P.vanish, far = 3 * (b.w + b.h), sun = P.nose - b.w * 0.2; // the rays rise behind the engine
  for (let i = 0; i < 13; i += 2) {
    const a0 = (-Math.PI * i) / 13, a1 = (-Math.PI * (i + 1)) / 13;
    pen.M(sun, vy); pen.L(sun + far * Math.cos(a0), vy + far * Math.sin(a0)); pen.L(sun + far * Math.cos(a1), vy + far * Math.sin(a1)); pen.Z();
  }
  pen.fill(C.ray);
  pen.M(vx, vy); pen.L(b.x + b.w + u, P.ground - 0.2 * u); pen.L(b.x + b.w + u, b.y + b.h + u); pen.L(b.x - u, b.y + b.h + u); pen.L(b.x - u, vy); pen.Z(); pen.fill(C.ground);
  for (const dy of [0, 2.2 * u]) seg(pen, vx, vy, vx + (b.x + b.w + u - vx) * 1.02, P.ground + dy + (dy * (b.x + b.w - P.nose)) / Math.max(u, P.nose - vx));
  pen.stroke(C.ink, 0.3 * u);
  const night = C.ink;
  const colours = { ...train.livery, tyre: '#141210', face: train.livery.metal, well: '#34302b', spoke: train.livery.metal, hub: night };
  paint(pen, train, P.at, P.scale, (role) => colours[role], null, 0.12 * u, helpers);
  if (train.nose) { // a steam engine shows its smokebox door to whoever stands beside the track
    const [x, y] = P.at([train.nose.x, train.nose.y]), ry = train.nose.ry * P.scale(train.nose.x), rx = ry * 0.46;
    for (const [k, fill] of [[1, train.livery.under], [0.8, train.livery.metal], [0.72, train.livery.under], [0.16, night]]) {
      trace(pen, arc(x + rx * 0.55, y, rx * k, ry * k, 0, 345, 23), (p) => p); pen.fill(fill);
    }
  }
  // Lettering: the name large, the year under it, in the sky above the train.
  const set = helpers.setLine(helpers.face, title.name, 0.14), size = Math.min(4.6 * u, set.width ? (b.w * 0.6) / set.width : 4.6 * u), f = size / set.upm;
  for (const [dx, path] of set.run) helpers.glyph(pen, path, b.x + 2 * u + dx * f, b.y + 1.6 * u + size * 0.8, f);
  if (set.run.length) pen.fill(C.ink);
  const year = helpers.setLine(helpers.face, title.year, 0.3), ys = 2.4 * u, yf = ys / year.upm;
  for (const [dx, path] of year.run) helpers.glyph(pen, path, b.x + 2 * u + dx * yf, b.y + 1.6 * u + size * 0.8 + ys * 1.25, yf);
  if (year.run.length) pen.fill(C.ink);
  pen.unclip();
  rectPath(pen, b.x, b.y, b.w, b.h); pen.stroke(T.text, 0.3 * u);
}

function technical(pen, train, b, T, u, helpers) {
  const note = 1.35 * u, margin = 3.2 * u;
  const words = (s, x, y, size, align, max) => {
    const set = helpers.setLine(helpers.face, helpers.plain ? helpers.plain(s) : s, 0.02);
    const z = Math.min(size, set.width ? max / set.width : size), f = z / set.upm;
    for (const [dx, path] of set.run) helpers.glyph(pen, path, x - set.width * z * align + dx * f, y, f);
    if (set.run.length) pen.fill(T.text);
  };
  for (let x = b.x; x <= b.x + b.w + 0.01; x += b.w / Math.round(b.w / (4 * u))) seg(pen, x, b.y, x, b.y + b.h - 4.2 * u);
  for (let y = b.y; y <= b.y + b.h - 4.2 * u; y += 4 * u) seg(pen, b.x, y, b.x + b.w, y);
  pen.stroke(T.water, 0.07 * u);
  // The note takes a second line rather than smaller print.
  const measure = (s) => helpers.setLine(helpers.face, helpers.plain ? helpers.plain(s) : s, 0.02).width * note;
  const noted = [train.note];
  if (measure(train.note) > b.w - 2 * u) {
    const spaces = [...train.note.matchAll(/ /g)].map((m) => m.index), at = spaces.sort((a, z) => Math.abs(a - train.note.length / 2) - Math.abs(z - train.note.length / 2))[0];
    noted.splice(0, 1, train.note.slice(0, at), train.note.slice(at + 1));
  }
  const room = b.h - 10 * u, k = Math.min((b.w - 2 * margin) / train.length, room / train.height);
  const x0 = b.x + margin + (b.w - 2 * margin - train.length * k) / 2, rail = b.y + 1.0 * u + train.height * k;
  const at = ([x, y]) => [x0 + x * k, rail - y * k];
  seg(pen, b.x + u, rail, b.x + b.w - u, rail); pen.stroke(T.text, 0.22 * u);
  paint(pen, train, at, () => k, (role) => (['glass', 'under', 'coal'].includes(role) ? T.water : T.bg), T.text, 0.1 * u, helpers, true);
  // Axle centre lines, chain-dotted.
  const wheels = train.shapes.filter((s) => s.t === 'w');
  for (const w of wheels) {
    const [x, y] = at([w.x, w.y]);
    for (let d = y - w.r * k - 0.8 * u; d < rail + 1.3 * u; d += 1.1 * u) { seg(pen, x, d, x, Math.min(rail + 1.3 * u, d + 0.6 * u)); seg(pen, x, d + 0.78 * u, x, d + 0.92 * u); }
  }
  pen.stroke(T.accent, 0.07 * u);
  const dim = (x1, x2, y, label) => {
    seg(pen, x1, rail + 0.5 * u, x1, y + 0.6 * u); seg(pen, x2, rail + 0.5 * u, x2, y + 0.6 * u); seg(pen, x1, y, x2, y);
    for (const [x, d] of [[x1, 1], [x2, -1]]) { seg(pen, x, y, x + 0.9 * u * d, y - 0.35 * u); seg(pen, x, y, x + 0.9 * u * d, y + 0.35 * u); }
    pen.stroke(T.text, 0.09 * u);
    words(label, (x1 + x2) / 2, y - 0.45 * u, note, 0.5, Math.max(x2 - x1 - u, 7 * u));
  };
  for (const d of train.dims) dim(x0 + d.from * k, x0 + d.to * k, rail + (train.dims.length > 1 && !d.level ? 4.9 : 3) * u, d.label);
  noted.forEach((s, i) => words(s, b.x + b.w / 2, b.y + b.h - 0.8 * u - (noted.length - 1 - i) * 1.7 * u, note, 0.5, b.w - 2 * u));
  rectPath(pen, b.x, b.y, b.w, b.h); pen.stroke(T.text, 0.12 * u);
}

/** The illustration in box { x, y, w, h }. art: { train, variant }; u: the card's unit. spec: optional pre-built train description. */
export function drawTrainArt(pen, art, b, T, u, helpers, year, spec = null) {
  const train = spec || (art && BUILD[art.train] ? trainArt(art.train) : null);
  if (!art || art.variant === 'none' || !train) return;
  if (art.variant === 'poster') poster(pen, train, b, T, u, helpers, { name: train.name.toUpperCase(), year: String(year || '') });
  else if (art.variant === 'technical') technical(pen, train, b, T, u, helpers);
  else profile(pen, train, b, T, u, helpers);
}
