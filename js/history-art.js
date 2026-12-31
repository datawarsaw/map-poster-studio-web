// SPDX-License-Identifier: MIT
// P19: original vector illustrations for Legendary Railways & Historical Networks, drawn for this studio.
// Units for trains are metres (x towards the front, y up from the rail). No third-party artwork, photograph,
// operator logo or roundel is copied. Drawings are artistic reconstructions with simplified detail.
// Pure module: shapes only, painted by rail-art.js.
import { poly, box, line, wheel, dot, word, arc, window_, windows, bogie } from './rail-art.js';

export const HISTORY_ART_IDS = ['warsaw1848', 'riihimaki1870', 'trainbleu1929', 'zephyr1949'];

/* ---------- 1848: Warsaw–Vienna 1A1 passenger steam (Cockerill / Sharp Roberts type) + wooden carriage ---------- */

function warsaw1848() {
  const s = [];
  // Wooden 4-wheel passenger carriage of the 1840s: varnished timber body, end footboards, raised roof vent.
  s.push(wheel(2.3, 0.48, { spokes: 8, kind: 'carried' }), wheel(6.7, 0.48, { spokes: 8, kind: 'carried' }));
  s.push(box(0.5, 0.85, 8.5, 1.05, 'under'), line([[0.25, 0.96], [0.5, 0.96]], 0.12, 'metal'), line([[8.5, 0.96], [8.75, 0.96]], 0.12, 'metal'));
  s.push(line([[1.0, 0.62], [8.0, 0.62]], 0.08, 'metal'), box(0.95, 1.05, 8.05, 2.95, 'body', { s: true }));
  s.push(poly([[0.65, 2.95], [8.35, 2.95], [8.05, 3.28], [0.95, 3.28]], 'roof', { s: true }));
  s.push(box(3.4, 3.28, 5.6, 3.5, 'roof', { s: true }));
  for (const x of [2.5, 4.5, 6.5]) s.push(line([[x, 1.08], [x, 2.92]], 0.05, 'trim'));
  s.push(...windows(1.3, 7.7, 3, 0.95, 1.98, 2.68, 0.12, 'glass'));
  s.push(box(0.95, 1.68, 8.05, 1.78, 'trim'), box(0.95, 1.08, 8.05, 1.2, 'trim'));
  s.push(word('W-W 1848', 4.5, 1.32, 0.28, 'trim', 4.2));
  s.push(line([[8.5, 0.96], [9.25, 0.96]], 0.12, 'under'));
  // Early 4-wheel tender.
  s.push(wheel(10.6, 0.5, { spokes: 8, kind: 'tender' }), wheel(13.2, 0.5, { spokes: 8, kind: 'tender' }));
  s.push(box(9.3, 0.84, 14.5, 1.12, 'under'));
  s.push(poly([[9.45, 1.12], [14.35, 1.12], [14.35, 2.28], [13.5, 2.28], [12.9, 2.05], [9.45, 2.05]], 'loco', { s: true }));
  s.push(box(9.8, 1.32, 14.0, 1.84, 'none', { s: 'trim' }));
  s.push(poly([[9.8, 2.05], [10.4, 2.45], [11.2, 2.3], [11.9, 2.55], [12.7, 2.25], [13.1, 2.05]], 'coal'));
  s.push(line([[14.45, 1.02], [15.1, 1.02]], 0.14, 'under'));
  // 1A1 locomotive (2-2-2): single large central driver, smaller carrying wheels, tall flared chimney, brass dome.
  s.push(box(15.05, 0.95, 22.15, 1.32, 'under'));
  s.push(wheel(16.15, 0.52, { spokes: 10, kind: 'trailing' }), wheel(18.55, 0.92, { spokes: 16, kind: 'driver' }), wheel(20.95, 0.52, { spokes: 10, kind: 'leading' }));
  s.push(poly([[17.48, 1.32], ...arc(18.55, 0.92, 1.06, 1.06, 158, 22, 12), [19.62, 1.32]], 'loco', { s: 'trim' }));
  s.push(box(16.95, 1.62, 20.9, 2.75, 'loco', { s: true }));
  for (const x of [17.75, 18.85, 19.95]) s.push(line([[x, 1.65], [x, 2.72]], 0.06, 'brass'));
  s.push(box(20.9, 1.32, 21.85, 2.86, 'under', { s: true }));
  // Tall flared chimney with brass crown.
  s.push(poly([[21.14, 2.86], [21.62, 2.86], [21.52, 3.92], [21.72, 4.18], [21.04, 4.18], [21.24, 3.92]], 'under'));
  s.push(box(21.02, 4.1, 21.74, 4.2, 'brass'));
  // Large brass steam dome (Sharp Roberts silhouette).
  s.push(poly([[18.4, 2.75], ...arc(18.85, 3.2, 0.45, 0.45, 180, 0, 10), [19.3, 2.75]], 'brass', { s: true }));
  s.push(box(17.15, 2.75, 17.45, 3.12, 'brass'), dot(17.3, 3.22, 0.12, 'brass'));
  // Open weatherboard cab.
  s.push(box(15.2, 1.32, 17.0, 2.55, 'loco', { s: true }), line([[16.9, 2.55], [16.9, 3.25]], 0.12, 'loco'), dot(16.9, 2.9, 0.16, 'glass', { s: 'brass' }));
  // Driving rod & red bufferbeam.
  s.push(box(20.1, 0.72, 20.95, 1.15, 'loco', { s: true }), line([[20.1, 0.92], [18.55, 0.92]], 0.1, 'metal'), dot(18.55, 0.92, 0.12, 'metal'));
  s.push(box(21.85, 0.95, 22.25, 1.35, 'red'), line([[22.25, 1.15], [22.65, 1.15]], 0.11, 'metal'), dot(22.68, 1.15, 0.18, 'metal'));
  s.push(box(21.65, 1.68, 21.95, 2.08, 'brass'));
  return {
    name: 'Warsaw–Vienna 1848', length: 23.2, height: 4.25, shapes: s,
    nose: { x: 21.85, y: 2.1, ry: 0.76 },
    dims: [{ from: 15.05, to: 22.15, label: '1A1 passenger steam (representative 1848 type)' }],
    note: 'Representative reconstruction of Cockerill / Sharp Roberts 1A1 passenger stock (1435 mm); exact livery simplified.',
    livery: { body: '#7c4c28', roof: '#c8c1b0', under: '#23201d', trim: '#dfbc68', glass: '#b5ced4', metal: '#615d56', loco: '#1e5038', brass: '#caa138', coal: '#171512', red: '#a32b20' },
    poster: { sky: '#18324a', ray: '#c56e32', ground: '#1d1915', ink: '#f2e8cf' },
  };
}

/* ---------- 1870: Riihimäki–St. Petersburg VR Class A3 4-4-0 (wood burner) + Finnish coach ---------- */

function riihimaki1870() {
  const s = [];
  // Early broad-gauge timber coach: ochre/cream upper, pine-green waist, clerestory roof.
  s.push(...bogie(2.5, 0.9, 0.45), ...bogie(11.3, 0.9, 0.45));
  s.push(box(0.4, 0.95, 13.4, 1.18, 'under'));
  s.push(box(0.65, 1.18, 13.15, 3.12, 'body', { s: true }), box(0.65, 1.18, 13.15, 2.08, 'loco'));
  s.push(poly([[0.45, 3.12], [13.35, 3.12], [13.05, 3.45], [0.75, 3.45]], 'roof', { s: true }));
  s.push(box(2.1, 3.45, 11.7, 3.74, 'roof', { s: true }));
  s.push(...windows(1.3, 12.5, 7, 0.42, 2.22, 2.94, 0.14, 'glass'));
  s.push(box(0.65, 2.06, 13.15, 2.15, 'trim'), box(0.65, 1.18, 13.15, 1.28, 'trim'));
  s.push(word('VALTIONRAUTATIET', 6.9, 1.48, 0.28, 'trim', 6.2));
  s.push(line([[13.4, 1.05], [14.1, 1.05]], 0.12, 'under'));
  // Tender loaded with birch firewood (typical of early Finnish railways).
  s.push(wheel(15.2, 0.52, { spokes: 8, kind: 'tender' }), wheel(17.2, 0.52, { spokes: 8, kind: 'tender' }), wheel(19.2, 0.52, { spokes: 8, kind: 'tender' }));
  s.push(box(14.15, 0.85, 20.15, 1.16, 'under'));
  s.push(poly([[14.3, 1.16], [20.0, 1.16], [20.0, 2.42], [18.9, 2.42], [18.4, 2.18], [14.3, 2.18]], 'loco', { s: true }));
  s.push(poly([[14.55, 2.18], [15.1, 2.65], [16.2, 2.7], [17.4, 2.6], [18.3, 2.45], [18.5, 2.18]], 'wood', { s: true }));
  s.push(box(14.65, 1.38, 19.65, 1.94, 'none', { s: 'trim' }));
  s.push(line([[20.15, 1.08], [20.85, 1.08]], 0.14, 'under'));
  // VR Class A3 4-4-0 (Dübs, 1869–70): balloon spark-arrestor stack, cowcatcher, enclosed cab.
  s.push(box(20.8, 0.96, 29.3, 1.32, 'under'));
  s.push(wheel(22.4, 0.88, { spokes: 16, kind: 'driver' }), wheel(24.65, 0.88, { spokes: 16, kind: 'driver' }));
  s.push(wheel(26.95, 0.46, { spokes: 8, kind: 'leading' }), wheel(28.55, 0.46, { spokes: 8, kind: 'leading' }));
  s.push(poly([[22.8, 1.72], [27.9, 1.72], [27.9, 2.95], [22.8, 2.95]], 'loco', { s: true }));
  for (const x of [24.0, 25.3, 26.6]) s.push(line([[x, 1.75], [x, 2.92]], 0.06, 'brass'));
  s.push(box(27.9, 1.35, 28.9, 3.02, 'under', { s: true }));
  // Wide wood-burning balloon smokestack.
  s.push(poly([[28.2, 3.02], [28.62, 3.02], [28.58, 3.45], [28.96, 3.92], [28.76, 4.38], [28.06, 4.38], [27.86, 3.92], [28.24, 3.45]], 'under', { s: true }));
  s.push(box(28.06, 4.3, 28.76, 4.42, 'brass'));
  // Dome & brass bell.
  s.push(poly([[24.75, 2.95], ...arc(25.2, 3.38, 0.45, 0.45, 180, 0, 10), [25.65, 2.95]], 'brass', { s: true }));
  s.push(poly([[26.6, 2.95], [27.05, 2.95], [26.94, 3.35], [26.71, 3.35]], 'brass'));
  // Enclosed cab with arched window (Nordic winter protection).
  s.push(poly([[20.85, 1.32], [23.1, 1.32], [23.1, 3.55], [22.8, 3.76], [20.75, 3.76], [20.85, 3.45]], 'loco', { s: true }));
  s.push(window_(21.2, 2.38, 22.0, 3.22, 0.14, 'glass'), window_(22.15, 2.38, 22.85, 3.22, 0.14, 'glass'));
  s.push(word('A3', 21.95, 1.72, 0.42, 'trim', 1.4));
  // Cylinders, coupling rod, and cowcatcher (characteristic broad-gauge Nordic front).
  s.push(box(26.55, 0.65, 27.6, 1.15, 'loco', { s: true }), line([[26.55, 0.9], [24.65, 0.88]], 0.09, 'metal'), line([[22.4, 0.8], [24.65, 0.8]], 0.12, 'metal'));
  s.push(dot(22.4, 0.8, 0.11, 'metal'), dot(24.65, 0.8, 0.11, 'metal'));
  s.push(box(28.9, 1.0, 29.25, 1.36, 'red'), poly([[29.25, 1.02], [30.15, 0.18], [29.25, 0.18]], 'under', { s: 'metal' }));
  for (let i = 0; i < 4; i++) s.push(line([[29.25, 0.92 - i * 0.18], [29.95 - i * 0.14, 0.22]], 0.05, 'metal'));
  s.push(box(28.55, 2.15, 29.05, 2.75, 'brass'));
  return {
    name: 'Riihimäki–St. Petersburg 1870', length: 30.6, height: 4.45, shapes: s,
    nose: { x: 28.9, y: 2.18, ry: 0.78 },
    dims: [{ from: 20.8, to: 29.3, label: 'VR Class A3 4-4-0 (Dübs, 1869–70, 1524 mm)' }],
    note: 'Representative reconstruction of Finnish State Railways broad-gauge wood-burning stock (1524 mm).',
    livery: { body: '#e6d3a3', roof: '#5a605d', under: '#201f1d', trim: '#dfbd62', glass: '#a9c7d1', metal: '#6a6a65', loco: '#1b4b38', brass: '#cca136', wood: '#b88b54', red: '#9e2b20' },
    poster: { sky: '#163042', ray: '#4e8a7c', ground: '#1a1e20', ink: '#f4ebd4' },
  };
}

/* ---------- 1929: Le Train Bleu (PLM 231 Pacific + CIWL royal-blue steel sleeper) ---------- */

function trainbleu1929() {
  const s = [];
  // CIWL Voiture-Lits Type Lx10 / S steel sleeping car (1929 iconic midnight blue with gold pinstripes).
  s.push(...bogie(2.8, 1.2, 0.5), ...bogie(17.6, 1.2, 0.5));
  s.push(box(5.8, 0.65, 14.6, 1.0, 'under'), box(0.3, 1.0, 20.1, 1.26, 'under'));
  s.push(box(0.3, 1.26, 20.1, 3.28, 'blue', { s: true }), box(0.45, 2.24, 19.95, 3.12, 'blue'));
  s.push(poly([[0.25, 3.28], [20.15, 3.28], ...arc(18.6, 3.4, 1.55, 0.42, 0, 90, 5), ...arc(1.8, 3.4, 1.55, 0.42, 90, 180, 5)], 'roof', { s: true }));
  s.push(box(0.3, 2.15, 20.1, 2.24, 'gold'), box(0.3, 1.32, 20.1, 1.39, 'gold'), box(0.3, 3.1, 20.1, 3.17, 'gold'));
  s.push(...windows(1.9, 18.5, 10, 0.46, 2.34, 2.98, 0.1, 'glass'));
  s.push(window_(0.78, 2.28, 1.35, 2.95, 0.22, 'glass'), window_(19.05, 2.28, 19.62, 2.95, 0.22, 'glass'));
  s.push(word('COMPAGNIE INTERNATIONALE DES WAGONS-LITS', 10.2, 1.68, 0.26, 'gold', 13.5));
  s.push(dot(10.2, 1.98, 0.16, 'gold'));
  s.push(box(20.1, 1.35, 20.6, 3.4, 'under'));
  // PLM bogie tender.
  s.push(...bogie(22.1, 0.9, 0.5), ...bogie(26.1, 0.9, 0.5));
  s.push(box(20.7, 0.95, 27.6, 1.28, 'under'));
  s.push(poly([[20.85, 1.28], [27.45, 1.28], [27.45, 2.92], [25.6, 2.92], [25.1, 3.28], [21.05, 3.28], [20.85, 2.95]], 'loco', { s: true }));
  s.push(box(21.25, 1.54, 27.05, 2.7, 'none', { s: 'gold' }), word('P · L · M', 24.15, 1.92, 0.46, 'gold', 4));
  s.push(poly([[21.9, 3.28], [22.9, 3.66], [23.9, 3.5], [24.8, 3.74], [25.1, 3.28]], 'coal'));
  // PLM 231 Pacific (4-6-2): sleek dark olive-green boiler, conical smokebox front, wind deflectors, red bufferbeam.
  s.push(box(27.7, 1.0, 40.3, 1.3, 'under'));
  s.push(wheel(28.85, 0.54, { spokes: 10, kind: 'trailing' }), wheel(31.05, 0.98, { spokes: 20, kind: 'driver' }), wheel(33.25, 0.98, { spokes: 20, kind: 'driver' }), wheel(35.45, 0.98, { spokes: 20, kind: 'driver' }));
  s.push(wheel(37.75, 0.48, { spokes: 10, kind: 'leading' }), wheel(39.4, 0.48, { spokes: 10, kind: 'leading' }));
  s.push(poly([[30.7, 2.02], [38.9, 2.02], [38.9, 3.56], [31.5, 3.68], [30.7, 3.56]], 'loco', { s: true }));
  for (const x of [32.3, 34.0, 35.7, 37.4]) s.push(line([[x, 2.05], [x, 3.58]], 0.05, 'gold'));
  s.push(box(38.9, 1.9, 40.05, 3.52, 'under', { s: true }));
  s.push(poly([[39.15, 3.52], [39.75, 3.52], [39.68, 3.96], [39.22, 3.96]], 'under'));
  s.push(poly([[35.3, 3.6], ...arc(35.8, 3.72, 0.48, 0.24, 180, 0, 8), [36.3, 3.6]], 'loco', { s: true }));
  // Smoke deflector.
  s.push(poly([[38.3, 1.95], [39.9, 1.95], [39.9, 3.65], [39.45, 3.8], [38.3, 3.8]], 'loco', { s: 'gold' }));
  // Cab.
  s.push(poly([[27.7, 1.3], [30.7, 1.3], [30.7, 3.62], [30.35, 3.92], [28.2, 3.92], [28.2, 2.6], [27.7, 2.35]], 'loco', { s: true }));
  s.push(window_(28.5, 2.68, 29.35, 3.45, 0.1, 'glass'), window_(29.5, 2.68, 30.3, 3.45, 0.1, 'glass'));
  s.push(word('231', 29.3, 1.82, 0.42, 'gold', 1.8));
  s.push(box(36.7, 0.68, 38.2, 1.3, 'under', { s: true }), line([[36.7, 1.0], [33.25, 0.98]], 0.11, 'metal'), line([[31.05, 0.86], [35.45, 0.86]], 0.14, 'metal'));
  s.push(box(40.05, 0.98, 40.5, 1.48, 'red'), line([[40.5, 1.24], [40.95, 1.24]], 0.12, 'metal'), dot(40.98, 1.24, 0.18, 'metal'));
  return {
    name: 'Le Train Bleu 1929', length: 41.6, height: 4.05, shapes: s,
    nose: { x: 40.05, y: 2.7, ry: 0.78 },
    dims: [{ from: 0.3, to: 20.1, label: 'CIWL steel sleeping car (1929 era)' }, { from: 27.7, to: 40.5, label: 'PLM 231 Pacific type', level: true }],
    note: 'Representative reconstruction of PLM 231 Pacific and CIWL dark-blue steel sleeper (1929).',
    livery: { blue: '#182f60', roof: '#8f9296', under: '#1d1c1a', gold: '#d8b458', glass: '#b5cedb', metal: '#767470', loco: '#2e4630', coal: '#141210', red: '#ab2820' },
    poster: { sky: '#0f2347', ray: '#d8a64e', ground: '#141822', ink: '#f5ecd4' },
  };
}

/* ---------- 1949: California Zephyr (CB&Q EMD F3 diesel + Budd stainless-steel Vista-Dome car) ---------- */

function zephyr1949() {
  const s = [];
  // Budd stainless-steel Vista-Dome car (fluted silver with iconic raised glass panoramic dome!).
  s.push(...bogie(2.9, 1.25, 0.46), ...bogie(21.1, 1.25, 0.46));
  s.push(box(6.4, 0.62, 17.6, 1.04, 'under'), box(0.35, 1.0, 23.65, 1.22, 'under'));
  // Main fluted stainless body.
  s.push(box(0.35, 1.22, 23.65, 3.85, 'silver', { s: true }));
  s.push(poly([[0.35, 3.85], [23.65, 3.85], ...arc(22.4, 3.85, 1.25, 0.32, 0, 90, 5), ...arc(1.6, 3.85, 1.25, 0.32, 90, 180, 5)], 'silver', { s: true }));
  // Signature horizontal stainless fluting ribs.
  for (const y of [1.42, 1.62, 1.82, 2.02, 2.22, 3.44, 3.64]) s.push(line([[0.45, y], [23.55, y]], 0.045, 'metal'));
  // Main level passenger windows.
  s.push(...windows(1.4, 6.2, 3, 0.38, 2.42, 3.22, 0.14, 'glass'));
  s.push(...windows(17.8, 22.6, 3, 0.38, 2.42, 3.22, 0.14, 'glass'));
  s.push(...windows(7.4, 16.6, 5, 0.32, 2.46, 3.16, 0.12, 'glass'));
  // RAISED VISTA-DOME!
  s.push(poly([[6.5, 3.85], [17.5, 3.85], [16.5, 4.78], [15.4, 4.92], [8.6, 4.92], [7.5, 4.78]], 'silver', { s: true }));
  s.push(poly([[7.1, 4.02], [16.9, 4.02], [16.1, 4.72], [15.2, 4.82], [8.8, 4.82], [7.9, 4.72]], 'dome', { s: true }));
  for (const x of [9.0, 10.7, 12.4, 14.1, 15.6]) s.push(line([[x, 4.04], [x + (x > 12 ? -0.15 : 0.15), 4.8]], 0.09, 'silver'));
  s.push(word('CALIFORNIA ZEPHYR', 12.0, 1.46, 0.3, 'red', 9.5));
  s.push(box(23.65, 1.18, 24.3, 3.7, 'under'));
  // EMD F3 bulldog-nose diesel locomotive (CB&Q stainless silver + red/orange nose chevron).
  s.push(...bogie(26.6, 1.3, 0.51, { kind: 'driver' }), ...bogie(35.3, 1.3, 0.51, { kind: 'driver' }));
  s.push(box(28.6, 0.52, 33.3, 1.18, 'under'), box(24.3, 1.1, 37.8, 1.34, 'under'));
  s.push(poly([
    [24.35, 1.34], [38.9, 1.34], [39.35, 2.25], [38.85, 2.72], [38.0, 3.05], [37.4, 3.86],
    [36.5, 4.25], [24.6, 4.25], [24.35, 3.95],
  ], 'silver', { s: true }));
  // Classic red/orange/black nose trim band (Burlington Route inspiration, simplified).
  s.push(poly([[38.8, 1.48], [39.25, 2.22], [38.82, 2.6], [36.2, 2.2], [24.35, 2.2], [24.35, 1.72], [36.5, 1.72]], 'red'));
  s.push(poly([[38.8, 1.34], [39.15, 1.98], [36.4, 1.66], [24.35, 1.66], [24.35, 1.34]], 'orange'));
  for (const y of [2.42, 2.6, 2.78]) s.push(line([[24.45, y], [36.0, y]], 0.04, 'metal'));
  // Bulldog cab windshield & side window + four iconic portholes.
  s.push(poly([[36.25, 3.12], [37.85, 3.12], [37.35, 3.78], [36.25, 3.78]], 'glass', { s: true }));
  for (const cx of [27.0, 29.2, 31.4, 33.6]) s.push(dot(cx, 3.35, 0.34, 'glass', { s: 'metal' }));
  // Roof cooling fans & headlights.
  for (const x of [26.8, 29.2, 31.6, 34.0]) s.push(box(x - 0.5, 4.25, x + 0.5, 4.44, 'metal'));
  s.push(dot(39.05, 2.38, 0.16, 'gold', { s: 'under' }), dot(37.65, 3.92, 0.14, 'gold', { s: 'under' }));
  s.push(poly([[38.6, 1.34], [39.45, 1.34], [39.15, 0.48], [38.35, 0.48]], 'under', { s: 'silver' }));
  s.push(word('CB&Q', 30.8, 1.82, 0.38, 'silver', 3.4));
  return {
    name: 'California Zephyr 1949', length: 40.2, height: 4.98, shapes: s,
    nose: { x: 38.95, y: 2.35, ry: 0.72 },
    dims: [{ from: 0.35, to: 23.65, label: 'Budd Vista-Dome car (1949 era)' }, { from: 24.35, to: 39.35, label: 'EMD F3 diesel', level: true }],
    note: 'Representative reconstruction of CB&Q EMD F3 and Budd stainless-steel Vista-Dome stock (1949).',
    livery: { silver: '#dde2e6', dome: '#6e9eb8', glass: '#8eb2c6', metal: '#889096', under: '#232528', red: '#b22a22', orange: '#e07d24', gold: '#f2d36b' },
    poster: { sky: '#183654', ray: '#e59a38', ground: '#2a221b', ink: '#f8f2e4' },
  };
}

const BUILD = { warsaw1848, riihimaki1870, trainbleu1929, zephyr1949 };
const CACHE = new Map();

export function historyTrainArt(id) {
  if (!CACHE.has(id) && BUILD[id]) CACHE.set(id, BUILD[id]());
  return CACHE.get(id) || null;
}

/** Original minimal geometric mode icons for Historical Networks (no copied operator logos or roundels). */
export function drawNetworkIcon(pen, kind, x, y, w, h, T) {
  const s = Math.min(w, h), ox = x + (w - s) / 2, oy = y + (h - s) / 2;
  const X = (v) => ox + v * s, Y = (v) => oy + v * s;
  const rbox = (ax, ay, bx, by) => { pen.M(X(ax), Y(ay)); pen.L(X(bx), Y(ay)); pen.L(X(bx), Y(by)); pen.L(X(ax), Y(by)); pen.Z(); };
  if (kind === 'tram') {
    // Simple historic tram car front silhouette + diamond pantograph.
    pen.M(X(0.32), Y(0.24)); pen.L(X(0.5), Y(0.08)); pen.L(X(0.68), Y(0.24)); pen.stroke(T.text, 0.045 * s);
    pen.M(X(0.3), Y(0.08)); pen.L(X(0.7), Y(0.08)); pen.stroke(T.text, 0.055 * s);
    rbox(0.2, 0.24, 0.8, 0.82); pen.fill(T.accent);
    rbox(0.2, 0.24, 0.8, 0.82); pen.stroke(T.text, 0.04 * s);
    rbox(0.27, 0.34, 0.47, 0.56); pen.fill(T.bg);
    rbox(0.53, 0.34, 0.73, 0.56); pen.fill(T.bg);
    pen.M(X(0.33), Y(0.86)); pen.L(X(0.25), Y(0.95)); pen.M(X(0.67), Y(0.86)); pen.L(X(0.75), Y(0.95)); pen.stroke(T.text, 0.055 * s);
  } else {
    // Minimal tunnel portal arch with twin rails (generic metro/underground emblem, NOT a roundel).
    pen.M(X(0.14), Y(0.88)); pen.L(X(0.14), Y(0.52)); pen.Q(X(0.14), Y(0.14), X(0.5), Y(0.14)); pen.Q(X(0.86), Y(0.14), X(0.86), Y(0.52)); pen.L(X(0.86), Y(0.88));
    pen.stroke(T.text, 0.07 * s);
    rbox(0.3, 0.38, 0.7, 0.76); pen.fill(T.accent);
    rbox(0.35, 0.44, 0.48, 0.6); pen.fill(T.bg);
    rbox(0.52, 0.44, 0.65, 0.6); pen.fill(T.bg);
    pen.M(X(0.34), Y(0.78)); pen.L(X(0.22), Y(0.94)); pen.M(X(0.66), Y(0.78)); pen.L(X(0.78), Y(0.94)); pen.stroke(T.text, 0.05 * s);
  }
}
