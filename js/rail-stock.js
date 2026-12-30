// SPDX-License-Identifier: MIT
// P16.4: the eight vehicles of the Railway Art Collection, original vector drawings made for this studio.
// Units are metres: x towards the front of the train, y up from the rail. A side elevation shows one vehicle;
// a front elevation (front: true) is as wide as the vehicle. Drawings are reconstructions with simplified
// detail: the lengths the sources give are kept, everything else is drawn by eye.
// Pure module: shapes only, drawn by rail-art.js's painter.
import { poly, box, line, wheel, dot, word, arc, window_, windows } from './rail-art.js';

/** A bogie or truck: frame and wheels at xs (metres), radius r. */
const truck = (xs, r, extra = {}) => {
  const a = xs[0], z = xs.at(-1);
  return [
    box(a - r * 0.7, r * 0.8, z + r * 0.7, r * 1.45, 'under'),
    ...xs.map((x) => wheel(x, r, { kind: 'carried', ...extra })),
    line([[a, r], [(a + z) / 2, r * 1.3], [z, r]], 0.07, 'metal'),
    dot((a + z) / 2, r * 1.15, r * 0.22, 'metal'),
  ];
};
const pantograph = (x, y, reach) => [
  box(x - 1.0, y - 0.1, x + 1.0, y, 'under'),
  line([[x - 0.8, y], [x + 0.25, (y + reach) / 2], [x - 0.5, reach - 0.04]], 0.08, 'metal'),
  line([[x + 0.25, (y + reach) / 2], [x + 0.8, y]], 0.06, 'metal'),
  line([[x - 1.2, reach - 0.04], [x + 0.2, reach - 0.04]], 0.1, 'under'),
];
const buffers = (x, y, to = 1) => [line([[x, y], [x + 0.28 * to, y]], 0.14, 'metal'), line([[x + 0.3 * to, y - 0.22], [x + 0.3 * to, y + 0.22]], 0.1, 'metal')];
const door = (x0, x1, y0, y1, f = 'body') => [box(x0, y0, x1, y1, f, { s: 'metal' }), window_(x0 + 0.14, y1 - 0.95, x1 - 0.14, y1 - 0.2, 0.1), line([[x1 - 0.1, y0 + 0.35], [x1 - 0.1, y0 + 1.5]], 0.04, 'metal')];
const slats = (from, to, n, y0, y1, f = 'metal') => Array.from({ length: n }, (_, i) => box(from + (i * (to - from)) / n, y0, from + ((i + 0.55) * (to - from)) / n, y1, f));
/** A roof seen from the side, with its corners rounded. */
const roof = (x0, x1, y0, y1, r, f = 'roof') => poly([[x0, y0], [x1, y0], ...arc(x1 - r, y0, r, y1 - y0, 0, 90, 4), ...arc(x0 + r, y0, r, y1 - y0, 90, 180, 4)], f, { s: true });
const front = (width, height, shapes) => ({ front: true, length: width, height, shapes });

/* ---------- 1: Trans-Siberian Express, the Rossiya of the 2000s ---------- */

function transsiberian() {
  // EP1: 22.5 m, three two-axle bogies (2o-2o-2o), wheels 1.25 m, pivots 6.765 m apart, bogie wheelbase 2.9 m.
  const ep1 = [];
  for (const c of [4.485, 11.25, 18.015]) ep1.push(...truck([c - 1.45, c + 1.45], 0.625, { kind: 'driver' }));
  ep1.push(box(6.9, 0.55, 8.9, 1.15, 'under'), box(13.6, 0.55, 15.6, 1.15, 'under'), box(0.35, 1.3, 22.15, 1.55, 'under'));
  ep1.push(poly([[0.35, 1.55], [22.15, 1.55], [22.3, 2.45], [21.75, 3.85], [21.2, 4.05], [1.3, 4.05], [0.75, 3.85], [0.2, 2.45]], 'white', { s: true }));
  ep1.push(box(0.27, 2.05, 22.23, 2.5, 'blue'), box(0.3, 1.55, 22.2, 2.05, 'red'));
  ep1.push(roof(1.1, 21.4, 4.05, 4.25, 0.7));
  ep1.push(poly([[20.5, 2.85], [21.95, 2.85], [21.6, 3.72], [20.5, 3.72]], 'glass', { s: true }), poly([[2.0, 2.85], [2.0, 3.72], [0.95, 3.72], [0.55, 2.85]], 'glass', { s: true }));
  ep1.push(...door(19.3, 20.1, 1.55, 3.75, 'white'), ...door(2.4, 3.2, 1.55, 3.75, 'white'));
  for (const x of [4.0, 8.2, 12.4, 16.6]) ep1.push(box(x - 0.15, 2.8, x + 2.0, 3.75, 'white', { s: 'metal' }), ...slats(x, x + 1.85, 8, 2.95, 3.6));
  ep1.push(word('EP1', 11.25, 1.66, 0.3, 'white', 2), ...pantograph(5.0, 4.25, 5.1), ...pantograph(17.5, 4.25, 5.1));
  ep1.push(...buffers(22.2, 1.2, 0.7), ...buffers(0.3, 1.2, -0.7), poly([[21.0, 0.35], [22.3, 0.35], [22.15, 1.3], [21.0, 1.3]], 'under'));

  // A sleeping car: 24.537 m over couplers, body 23.6 m, bogie centres 17 m, bogie wheelbase 2.4 m, height 4.377 m.
  const car = [];
  for (const c of [3.77, 20.77]) car.push(...truck([c - 1.2, c + 1.2], 0.475));
  car.push(box(7.0, 0.55, 17.5, 1.2, 'under'), box(0.47, 1.1, 24.07, 1.32, 'under'));
  car.push(box(0.47, 1.32, 24.07, 3.85, 'white', { s: true }), box(0.47, 1.32, 24.07, 2.2, 'red'), box(0.47, 2.2, 24.07, 3.45, 'blue'));
  car.push(roof(0.47, 24.07, 3.85, 4.377, 1.4), ...windows(2.4, 22.1, 11, 0.62, 2.45, 3.3, 0.14));
  car.push(...door(0.95, 1.75, 1.32, 3.6, 'white'), ...door(22.8, 23.6, 1.32, 3.6, 'white'));
  car.push(word('ROSSIYA', 12.27, 1.55, 0.42, 'white', 5), dot(8.6, 1.76, 0.24, 'gold'), dot(15.9, 1.76, 0.24, 'gold'));
  car.push(box(0, 1.5, 0.47, 3.4, 'under'), box(24.07, 1.5, 24.54, 3.4, 'under'));

  const face = [
    box(0.35, 0, 0.6, 1.25, 'under'), box(2.62, 0, 2.87, 1.25, 'under'), box(0.3, 0.7, 2.93, 1.35, 'under'),
    poly([[0, 1.35], [3.232, 1.35], [3.232, 2.9], [2.85, 3.95], [2.4, 4.2], [0.83, 4.2], [0.38, 3.95], [0, 2.9]], 'white', { s: true }),
    box(0, 2.05, 3.232, 2.5, 'blue'), box(0, 1.35, 3.232, 2.05, 'red'),
    window_(0.3, 2.85, 1.52, 3.75, 0.18), window_(1.71, 2.85, 2.93, 3.75, 0.18),
    dot(1.616, 3.98, 0.14, 'gold', { s: true }), dot(0.45, 1.75, 0.16, 'gold', { s: true }), dot(2.78, 1.75, 0.16, 'gold', { s: true }),
    word('EP1', 1.616, 2.14, 0.28, 'white', 1.4), line([[0.55, 4.2], [1.6, 5.02], [2.68, 4.2]], 0.07, 'metal'), line([[0.9, 5.05], [2.33, 5.05]], 0.1, 'under'),
  ];
  return {
    name: 'Trans-Siberian Express', year: '2000s',
    units: [
      { length: 22.5, height: 5.1, shapes: ep1, dim: 'locomotive 22.5 m' },
      { length: 24.537, height: 4.377, shapes: car, dim: 'car 24.54 m over couplers' },
      { ...front(3.232, 5.1, face), dim: '3.23 m' },
    ],
    face: true,
    livery: { white: '#eef0ee', blue: '#1f4e9e', red: '#c22a2a', roof: '#9ea3a6', under: '#22211f', metal: '#77756f', glass: '#9fbfca', gold: '#d2a72e' },
    poster: { sky: '#12305a', ray: '#c8452d', ground: '#1a1d22', ink: '#f4ecd8' },
  };
}

/* ---------- 2: Golden Arrow, 1951 ---------- */

function goldenArrow() {
  // BR Standard class 7 with its BR1 tender: 20.96 m, height 3.97 m, coupled wheels 1.88 m, 4-6-2.
  const loco = [];
  // tender
  for (const x of [1.45, 3.55, 5.65]) loco.push(wheel(x, 0.53, { spokes: 10, kind: 'tender' }), box(x - 0.3, 0.45, x + 0.3, 0.72, 'under'));
  loco.push(box(0.35, 0.85, 7.1, 1.2, 'under'), ...buffers(0.35, 1.05, -1));
  loco.push(poly([[0.55, 1.2], [6.95, 1.2], [6.95, 2.9], [5.7, 2.9], [5.2, 3.3], [0.75, 3.3], [0.55, 2.95]], 'green', { s: true }));
  loco.push(box(0.95, 1.45, 6.55, 2.7, 'none', { s: 'lining' }), dot(3.75, 2.08, 0.42, 'under', { s: 'gold' }));
  loco.push(poly([[1.6, 3.3], [2.6, 3.65], [3.7, 3.45], [4.7, 3.72], [5.2, 3.3]], 'coal'));
  // engine
  loco.push(box(7.35, 1.02, 19.95, 1.28, 'under'), line([[6.95, 1.15], [7.4, 1.15]], 0.18, 'under'));
  loco.push(wheel(8.65, 0.5, { spokes: 10, kind: 'trailing' }), wheel(11.0, 0.94, { spokes: 17, kind: 'driver' }), wheel(13.15, 0.94, { spokes: 17, kind: 'driver' }), wheel(15.3, 0.94, { spokes: 17, kind: 'driver' }));
  loco.push(wheel(17.45, 0.46, { spokes: 10, kind: 'leading' }), wheel(19.25, 0.46, { spokes: 10, kind: 'leading' }));
  loco.push(poly([[10.3, 2.15], [18.9, 2.15], [18.9, 3.5], [12.0, 3.62], [10.3, 3.55]], 'green', { s: true }));
  for (const x of [11.6, 13.4, 15.2, 17.0]) loco.push(line([[x, 2.18], [x, 3.55]], 0.06, 'lining'));
  loco.push(box(18.9, 1.95, 20.1, 3.52, 'black', { s: true }));
  loco.push(poly([[19.25, 3.52], [19.95, 3.52], [19.85, 3.97], [19.35, 3.97]], 'black'));
  loco.push(poly([[13.6, 3.58], ...arc(14.1, 3.68, 0.5, 0.22, 180, 0, 8), [14.6, 3.58]], 'green', { s: true }));
  // the smoke deflector, carrying the arrow
  loco.push(poly([[18.15, 1.95], [19.85, 1.95], [19.85, 3.65], [19.4, 3.82], [18.15, 3.82]], 'green', { s: 'lining' }));
  loco.push(line([[17.55, 2.45], [20.35, 3.05]], 0.14, 'gold'), poly([[20.6, 3.1], [20.12, 3.19], [20.2, 2.85]], 'gold'), poly([[17.3, 2.4], [17.75, 2.73], [17.7, 2.36], [17.9, 2.14]], 'gold'));
  // the arrow along the boiler side
  loco.push(line([[11.0, 2.7], [16.6, 2.7]], 0.2, 'gold'), poly([[17.2, 2.7], [16.5, 3.02], [16.6, 2.7], [16.5, 2.38]], 'gold'));
  // cab
  loco.push(poly([[7.4, 1.28], [10.3, 1.28], [10.3, 3.55], [9.9, 3.87], [7.9, 3.87], [7.9, 2.7], [7.4, 2.45]], 'green', { s: true }));
  loco.push(window_(8.25, 2.65, 9.05, 3.42, 0.1), window_(9.2, 2.65, 10.0, 3.42, 0.1), word('70004', 8.9, 1.85, 0.42, 'gold', 2));
  loco.push(word('WILLIAM SHAKESPEARE', 13.9, 2.24, 0.26, 'gold', 4.4), box(11.3, 2.15, 16.4, 2.2, 'lining'));
  // motion
  loco.push(box(16.3, 0.65, 18.0, 1.35, 'black', { s: true }), line([[16.3, 1.0], [13.15, 0.94]], 0.11, 'metal'), line([[11.0, 0.82], [15.3, 0.82]], 0.15, 'metal'));
  loco.push(line([[16.9, 1.35], [15.8, 1.75], [13.9, 1.62], [13.15, 0.94]], 0.08, 'metal'));
  for (const x of [11.0, 13.15, 15.3]) loco.push(dot(x, 0.82, 0.14, 'metal'));
  loco.push(box(19.95, 1.0, 20.35, 1.5, 'red'), ...buffers(20.35, 1.25, 1));

  // A 1951 Pullman: 65 ft 10 in (20.07 m) over buffers, 63 ft 10 in (19.46 m) over vestibules,
  // bogie wheelbase 8 ft 6 in (2.59 m), 12 ft 5⅛ in (3.79 m), bogie centres 45 ft 4 in (13.82 m) from rail to roof.
  const car = [];
  for (const c of [3.125, 16.945]) car.push(...truck([c - 1.3, c + 1.3], 0.53, { spokes: 8 }));
  car.push(box(6.6, 0.6, 13.4, 1.1, 'under'), box(0.3, 1.02, 19.77, 1.22, 'under'), ...buffers(0.3, 1.1, -1), ...buffers(19.77, 1.1, 1));
  car.push(box(0.3, 1.22, 19.77, 3.3, 'umber', { s: true }), box(0.45, 2.15, 19.62, 3.18, 'cream'));
  car.push(roof(0.3, 19.77, 3.3, 3.79, 1.3), ...windows(3.3, 16.75, 8, 0.32, 2.3, 3.05, 0.1));
  for (const x of [2.45, 17.6]) car.push(dot(x, 2.66, 0.3, 'glass', { s: 'gold' }));
  car.push(...door(0.6, 1.5, 1.22, 3.2, 'umber'), ...door(18.57, 19.47, 1.22, 3.2, 'umber'));
  car.push(box(1.8, 2.02, 18.3, 2.08, 'gold'), box(1.8, 1.36, 18.3, 1.42, 'gold'), word('AQUILA', 10.03, 1.55, 0.34, 'gold', 4));

  const face = [
    box(0.55, 0, 0.8, 1.0, 'under'), box(1.94, 0, 2.19, 1.0, 'under'), box(0.1, 1.0, 2.64, 1.5, 'red', { s: true }),
    dot(0.35, 1.25, 0.22, 'metal', { s: true }), dot(2.39, 1.25, 0.22, 'metal', { s: true }),
    box(0.45, 1.5, 2.29, 2.0, 'black'),
    poly(arc(1.37, 2.55, 0.92, 0.92, 0, 345, 23), 'black', { s: true }), poly(arc(1.37, 2.55, 0.72, 0.72, 0, 345, 23), 'metal'), poly(arc(1.37, 2.55, 0.66, 0.66, 0, 345, 23), 'black'),
    box(1.12, 3.45, 1.62, 3.97, 'black'),
    poly([[0, 1.95], [0.42, 1.95], [0.5, 3.85], [0.1, 3.7]], 'green', { s: 'lining' }), poly([[2.74, 1.95], [2.32, 1.95], [2.24, 3.85], [2.64, 3.7]], 'green', { s: 'lining' }),
    line([[0.55, 1.95], [2.1, 3.0]], 0.15, 'gold'), poly([[2.45, 3.24], [1.9, 3.12], [2.12, 2.8]], 'gold'), poly([[0.3, 1.78], [0.82, 1.9], [0.62, 2.22]], 'gold'),
    dot(1.37, 2.55, 0.1, 'metal'), word('70004', 1.37, 1.62, 0.26, 'white', 1),
  ];
  return {
    name: 'Golden Arrow', year: '1951',
    units: [
      { length: 20.96, height: 3.97, shapes: loco, dim: 'locomotive and tender 20.96 m' },
      { length: 20.07, height: 3.79, shapes: car, dim: 'Pullman 20.07 m over buffers' },
      { ...front(2.74, 3.97, face), dim: '2.74 m' },
    ],
    face: true,
    livery: { green: '#1d4a33', black: '#1b1a18', under: '#1b1a18', metal: '#8f8b84', glass: '#aecbd2', lining: '#e2922f', gold: '#e0b53c', red: '#b3261e', umber: '#5a3426', cream: '#eadcb0', roof: '#c9c3b4', coal: '#14120f', white: '#f2ede0' },
    poster: { sky: '#e3b04b', ray: '#f0d28a', ground: '#24341f', ink: '#1d2416' },
  };
}

/* ---------- 3: 20th Century Limited, 1938 ---------- */

function century() {
  // NYC J-3a in Henry Dreyfuss's casing: 29.63 m with tender, height 4.60 m, driving wheels 79 in (2007 mm), 4-6-4.
  const loco = [];
  loco.push(...truck([2.0, 3.75, 5.5], 0.47), ...truck([8.9, 10.65, 12.4], 0.47));
  loco.push(box(0.7, 1.0, 14.1, 1.55, 'dark'), poly([[0.7, 1.55], [14.1, 1.55], [14.1, 3.95], [12.6, 4.2], [1.2, 4.2], [0.7, 3.9]], 'grey', { s: true }));
  loco.push(box(0.7, 2.35, 14.1, 3.35, 'dark'), box(0.7, 2.25, 14.1, 2.35, 'stripe'), box(0.7, 3.35, 14.1, 3.45, 'stripe'));
  loco.push(word('NEW YORK CENTRAL', 7.4, 2.62, 0.5, 'silver', 9), box(14.1, 1.3, 14.55, 3.4, 'under'));
  loco.push(wheel(15.55, 0.5, { spokes: 10, kind: 'trailing' }), wheel(17.2, 0.56, { spokes: 10, kind: 'trailing' }));
  for (const x of [19.15, 21.35, 23.55]) loco.push(wheel(x, 1.0, { spokes: 9, kind: 'driver' }));
  loco.push(wheel(25.65, 0.46, { spokes: 10, kind: 'leading' }), wheel(27.45, 0.46, { spokes: 10, kind: 'leading' }));
  loco.push(box(14.6, 0.95, 18.0, 1.6, 'dark'), box(24.7, 1.2, 28.3, 1.7, 'dark'));
  // the casing: a cab, a long straight boiler and the rounded prow with its fin
  loco.push(poly([[14.55, 1.6], [18.0, 1.6], [18.4, 2.15], [27.6, 2.15], [28.2, 1.2], [29.2, 1.05], [29.5, 1.9], [29.63, 2.6], [29.35, 3.45], [28.6, 4.05], [27.4, 4.38], [26.0, 4.45], [17.6, 4.45], [17.2, 4.6], [15.2, 4.6], [14.55, 4.2]], 'grey', { s: true }));
  loco.push(poly([[14.55, 2.35], [29.6, 2.35], [29.5, 3.0], [14.55, 3.35]], 'dark'), line([[14.6, 2.3], [29.55, 2.3]], 0.1, 'stripe'), line([[14.6, 3.42], [28.9, 3.12]], 0.1, 'stripe'));
  loco.push(line([[18.4, 2.15], [27.6, 2.15]], 0.14, 'silver'), line([[26.2, 4.45], [28.2, 4.35], [29.45, 3.45], [29.75, 2.45], [29.5, 1.5]], 0.16, 'silver'));
  loco.push(window_(15.2, 3.45, 16.1, 4.1, 0.12), window_(16.25, 3.45, 17.15, 4.1, 0.12), word('5450', 16.2, 2.62, 0.46, 'silver', 2), dot(29.3, 3.05, 0.2, 'gold', { s: true }));
  loco.push(line([[19.15, 0.85], [23.55, 0.85]], 0.18, 'silver'), line([[23.55, 0.85], [26.0, 1.0]], 0.14, 'silver'), box(26.0, 0.65, 28.0, 1.35, 'dark', { s: true }));
  for (const x of [19.15, 21.35, 23.55]) loco.push(dot(x, 0.85, 0.16, 'silver'));
  loco.push(poly([[28.3, 0.3], [29.6, 0.3], [29.25, 1.05], [28.3, 1.2]], 'under'));

  // Pullman-Standard cars of the 1938 set, in two greys with their stripes. Car lengths are drawn, not quoted.
  const stripes = (x0, x1) => [box(x0, 1.5, x1, 1.56, 'silver'), box(x0, 2.22, x1, 2.32, 'stripe'), box(x0, 3.28, x1, 3.38, 'stripe'), box(x0, 3.82, x1, 3.88, 'silver')];
  const skirt = () => [...truck([2.55, 4.95], 0.46), ...truck([20.95, 23.35], 0.46), box(6.2, 0.55, 19.7, 1.2, 'under')];
  const sleeper = [...skirt(), box(0.35, 1.15, 25.55, 3.95, 'grey', { s: true }), box(0.35, 2.32, 25.55, 3.28, 'dark'), roof(0.35, 25.55, 3.95, 4.25, 1.2, 'under'),
    ...stripes(0.35, 25.55), ...windows(2.3, 23.6, 13, 0.55, 2.45, 3.15, 0.1), ...door(0.65, 1.45, 1.15, 3.55, 'grey'), word('20th CENTURY LIMITED', 12.95, 1.75, 0.38, 'silver', 9),
    box(0, 1.4, 0.35, 3.7, 'under'), box(25.55, 1.4, 25.9, 3.7, 'under')];
  const tail = [...skirt(), poly([[25.55, 1.15], [3.2, 1.15], ...arc(3.2, 2.55, 2.8, 1.4, 270, 90, 16), [25.55, 3.95]], 'grey', { s: true }),
    poly([[25.55, 2.32], [0.75, 2.32], [0.45, 2.75], [0.75, 3.28], [25.55, 3.28]], 'dark'), roof(2.2, 25.55, 3.95, 4.25, 1.2, 'under'),
    ...stripes(1.3, 25.55), ...windows(1.4, 6.6, 5, 0.18, 2.45, 3.15, 0.14), ...windows(7.4, 23.6, 9, 0.6, 2.45, 3.15, 0.1), ...door(24.45, 25.25, 1.15, 3.55, 'grey'),
    box(25.55, 1.4, 25.9, 3.7, 'under'), dot(1.0, 1.85, 0.42, 'dark', { s: 'silver' }), word('20th', 1.0, 1.73, 0.22, 'silver', 0.7)];

  const face = [
    box(0.7, 0, 0.95, 0.9, 'under'), box(2.2, 0, 2.45, 0.9, 'under'), poly([[0.35, 0.35], [2.8, 0.35], [2.55, 1.2], [0.6, 1.2]], 'under', { s: true }),
    poly([[0.15, 1.2], [3.0, 1.2], ...arc(1.575, 3.1, 1.425, 1.42, 0, 180, 18)], 'grey', { s: true }),
    box(0.15, 2.3, 3.0, 2.38, 'stripe'), box(0.15, 1.55, 3.0, 1.62, 'silver'),
    poly([[1.44, 1.3], [1.71, 1.3], [1.66, 4.45], [1.575, 4.6], [1.49, 4.45]], 'silver', { s: true }),
    dot(1.575, 3.45, 0.34, 'gold', { s: 'silver' }), dot(0.7, 1.9, 0.14, 'gold'), dot(2.45, 1.9, 0.14, 'gold'), word('5450', 0.82, 2.65, 0.3, 'silver', 1),
  ];
  return {
    name: '20th Century Limited', year: '1938',
    units: [
      { length: 29.63, height: 4.6, shapes: loco, dim: 'locomotive and tender 97 ft 2 in (29.6 m)' },
      { length: 25.9, height: 4.25, shapes: sleeper },
      { length: 25.9, height: 4.25, shapes: tail },
      { ...front(3.15, 4.6, face) },
    ],
    livery: { grey: '#a9adae', dark: '#565b60', stripe: '#2f6aa8', silver: '#e6e7e4', under: '#1d1d1c', metal: '#c3c4c0', glass: '#c4d8dd', gold: '#f0cf6a' },
    poster: { sky: '#101f36', ray: '#284a72', ground: '#0e0f11', ink: '#eef0ec' },
  };
}

/* ---------- 4: Shinkansen 0 series, 1964 ---------- */

function shinkansen() {
  // Lead car 25.15 m, intermediate 25 m, width 3.383 m.
  const bogies = () => [...truck([2.95, 5.45], 0.46, { kind: 'driver' }), ...truck([19.55, 22.05], 0.46, { kind: 'driver' })];
  const lead = [...bogies(), box(6.4, 0.5, 18.4, 1.2, 'skirt')];
  lead.push(poly([[0.2, 1.1], [21.6, 1.1], [23.9, 0.55], [24.75, 0.75], [25.15, 1.55], [24.85, 2.15], [23.4, 2.62], [21.4, 3.0], [20.0, 3.75], [19.0, 3.98], [0.2, 3.98]], 'white', { s: true }));
  lead.push(poly([[0.2, 2.3], [21.9, 2.3], [23.1, 2.55], [21.3, 2.98], [21.0, 3.2], [0.2, 3.2]], 'blue'));
  lead.push(poly([[0.2, 1.1], [21.6, 1.1], [23.9, 0.55], [24.75, 0.75], [24.95, 1.15], [23.4, 1.5], [0.2, 1.5]], 'blue'));
  lead.push(roof(0.6, 19.1, 3.98, 4.15, 0.6), ...windows(2.3, 16.9, 12, 0.42, 2.45, 3.05, 0.2), ...door(0.65, 1.55, 1.5, 3.6, 'white'), ...door(17.7, 18.6, 1.5, 3.6, 'white'));
  lead.push(poly([[20.1, 3.62], [20.85, 3.25], [21.75, 3.02], [21.0, 3.02], [20.0, 3.15]], 'glass', { s: true }), window_(19.05, 2.45, 19.75, 3.1, 0.14));
  lead.push(dot(24.72, 1.62, 0.3, 'light', { s: true }), line([[24.2, 1.3], [25.0, 1.5]], 0.07, 'blue'), line([[18.2, 4.15], [18.2, 4.49], [19.0, 4.49]], 0.06, 'metal'), box(0, 1.5, 0.2, 3.5, 'under'));
  const mid = [...bogies(), box(6.4, 0.5, 18.4, 1.2, 'skirt'), box(0.2, 1.1, 24.8, 3.98, 'white', { s: true }), box(0.2, 2.3, 24.8, 3.2, 'blue'), box(0.2, 1.1, 24.8, 1.5, 'blue'),
    roof(0.6, 24.4, 3.98, 4.15, 0.6), ...windows(2.3, 22.7, 17, 0.42, 2.45, 3.05, 0.2), ...door(0.65, 1.55, 1.5, 3.6, 'white'), ...door(23.45, 24.35, 1.5, 3.6, 'white'),
    ...pantograph(12.5, 4.15, 4.49), box(0, 1.5, 0.2, 3.5, 'under'), box(24.8, 1.5, 25, 3.5, 'under')];
  const face = [
    box(0.8, 0, 1.05, 0.9, 'under'), box(2.33, 0, 2.58, 0.9, 'under'),
    poly([[0.25, 0.55], [3.13, 0.55], [3.383, 1.5], [3.383, 2.9], [2.9, 3.7], [2.1, 4.15], [1.28, 4.15], [0.48, 3.7], [0, 2.9], [0, 1.5]], 'white', { s: true }),
    poly([[0.25, 0.55], [3.13, 0.55], [3.383, 1.5], [0, 1.5]], 'blue'),
    poly([[0.45, 3.05], [1.62, 3.05], [1.62, 3.9], [1.3, 3.9], [0.66, 3.55]], 'glass', { s: true }), poly([[2.93, 3.05], [1.76, 3.05], [1.76, 3.9], [2.08, 3.9], [2.72, 3.55]], 'glass', { s: true }),
    poly(arc(1.69, 2.0, 0.78, 0.78, 0, 345, 23), 'blue', { s: true }), poly(arc(1.69, 2.0, 0.55, 0.55, 0, 345, 23), 'light', { s: true }),
    dot(0.55, 1.85, 0.14, 'light', { s: true }), dot(2.83, 1.85, 0.14, 'light', { s: true }), line([[1.69, 4.15], [1.69, 4.45]], 0.06, 'metal'),
  ];
  return {
    name: 'Shinkansen 0 Series', year: '1964',
    units: [
      { length: 25.15, height: 4.49, shapes: lead, dim: 'end car 25.15 m' },
      { length: 25, height: 4.49, shapes: mid, dim: 'intermediate car 25 m' },
      { ...front(3.383, 4.49, face), dim: '3.38 m' },
    ],
    livery: { white: '#f3efe2', blue: '#1c3f7c', roof: '#b9b7af', under: '#26251f', skirt: '#8d8c86', metal: '#77756f', glass: '#8fb3c2', light: '#fbf7e8' },
    poster: { sky: '#d9472f', ray: '#e8723f', ground: '#14213f', ink: '#fdf4df' },
  };
}

/* ---------- 5: TGV Sud-Est, 1983 ---------- */

function tgv() {
  // Set: power car, eight trailers, power car (Bo'Bo' - Bo' + 7 x 2' + Bo' - Bo'Bo'), 200.12 m, 4.10 m high, 2.814 m wide.
  const power = [...truck([3.1, 6.1], 0.46, { kind: 'driver' }), ...truck([15.4, 18.4], 0.46, { kind: 'driver' }), box(7.6, 0.45, 13.9, 1.15, 'under')];
  power.push(poly([[0.3, 1.05], [21.0, 1.05], [21.9, 1.3], [22.15, 1.75], [21.85, 2.1], [19.4, 2.55], [17.7, 3.62], [16.9, 3.85], [0.3, 3.85]], 'orange', { s: true }));
  power.push(poly([[0.3, 2.35], [19.72, 2.35], [18.3, 3.25], [0.3, 3.25]], 'grey'), box(0.3, 2.22, 19.9, 2.3, 'white'), box(0.3, 1.45, 21.8, 1.53, 'white'));
  power.push(roof(0.3, 17.2, 3.85, 4.02, 0.6), poly([[18.0, 3.42], [19.3, 2.62], [18.4, 2.62], [17.35, 3.2], [17.35, 3.42]], 'glass', { s: true }), window_(16.05, 2.6, 16.85, 3.35, 0.14));
  for (const x of [2.6, 5.2, 7.8, 10.4]) power.push(...slats(x, x + 2.0, 9, 2.45, 3.15, 'under'));
  power.push(...door(14.6, 15.4, 1.55, 3.3, 'orange'), word('TGV', 13.0, 1.7, 0.42, 'white', 3), word('SNCF', 20.2, 1.62, 0.3, 'white', 2), ...pantograph(4.0, 4.02, 4.1), ...pantograph(13.5, 4.02, 4.1));
  power.push(poly([[20.4, 0.35], [21.9, 0.35], [21.75, 1.2], [20.4, 1.05]], 'under'), box(0, 1.3, 0.3, 3.6, 'under'));

  const coach = (length, x0, x1) => [box(x0, 1.0, x1, 3.45, 'orange', { s: true }), box(x0, 2.22, x1, 2.3, 'white'), box(x0, 2.35, x1, 3.15, 'grey'), box(x0, 1.45, x1, 1.53, 'white'), roof(x0, x1, 3.45, 3.72, 0.7)];
  const first = [...truck([17.6, 20.0], 0.46, { kind: 'driver' }), ...truck([0.0, 1.5], 0.46), box(4.0, 0.55, 15.6, 1.05, 'under'), ...coach(21.85, 0.25, 21.55),
    ...windows(3.6, 18.4, 9, 0.38, 2.45, 3.05, 0.14), ...door(1.5, 2.4, 1.0, 3.3, 'orange'), ...door(19.6, 20.5, 1.0, 3.3, 'orange'), box(21.55, 1.3, 21.85, 3.3, 'under'), box(0, 1.3, 0.25, 3.3, 'under')];
  const middle = [wheel(0.0, 0.46), wheel(0.75, 0.46), wheel(17.95, 0.46), wheel(18.7, 0.46), box(0, 0.55, 1.5, 0.85, 'under'), box(17.2, 0.55, 18.7, 0.85, 'under'), box(3.4, 0.55, 15.3, 1.05, 'under'),
    ...coach(18.7, 0.2, 18.5), ...windows(2.9, 17.0, 9, 0.36, 2.45, 3.05, 0.14), ...door(1.1, 2.0, 1.0, 3.3, 'orange'), word('2', 17.5, 1.75, 0.4, 'white', 1), box(0, 1.3, 0.2, 3.3, 'under'), box(18.5, 1.3, 18.7, 3.3, 'under')];
  const face = [
    box(0.65, 0, 0.9, 0.8, 'under'), box(1.91, 0, 2.16, 0.8, 'under'), poly([[0.25, 0.35], [2.56, 0.35], [2.66, 1.05], [0.15, 1.05]], 'under', { s: true }),
    poly([[0.1, 1.05], [2.71, 1.05], [2.814, 2.2], [2.45, 3.6], [1.95, 4.02], [0.86, 4.02], [0.36, 3.6], [0, 2.2]], 'orange', { s: true }),
    box(0.04, 1.45, 2.77, 1.55, 'white'), box(0.04, 2.0, 2.77, 2.08, 'white'),
    poly([[0.55, 2.55], [2.26, 2.55], [2.0, 3.45], [0.81, 3.45]], 'glass', { s: true }), line([[1.407, 2.55], [1.407, 3.45]], 0.05, 'under'),
    dot(0.55, 1.75, 0.13, 'white', { s: true }), dot(2.26, 1.75, 0.13, 'white', { s: true }), dot(1.407, 3.72, 0.12, 'white', { s: true }), word('TGV', 1.407, 1.15, 0.24, 'white', 1.2),
  ];
  return {
    name: 'TGV Sud-Est', year: '1983',
    units: [
      { length: 22.15, height: 4.1, shapes: power },
      { length: 21.85, height: 3.72, shapes: first },
      { length: 18.7, height: 3.72, shapes: middle },
      { ...front(2.814, 4.1, face), dim: '2.81 m' },
    ],
    livery: { orange: '#e8641b', grey: '#4a4a4c', white: '#f4efe4', roof: '#a6a7a4', under: '#232220', metal: '#77756f', glass: '#9dbdc8' },
    poster: { sky: '#163d63', ray: '#24608c', ground: '#1c1b1a', ink: '#fbf3e3' },
  };
}

/* ---------- 6 and 7: the Polish electric locomotives ---------- */

function eu07() {
  // Pafawag 4E: 15 915 mm, Bo'Bo', wheels 1255 mm, height 4343 mm, width 3038 mm.
  const s = [];
  for (const c of [3.55, 12.36]) s.push(...truck([c - 1.55, c + 1.55], 0.6275, { kind: 'driver' }));
  s.push(box(5.9, 0.55, 10.0, 1.2, 'under'), box(0.45, 1.25, 15.46, 1.55, 'under'));
  s.push(poly([[0.45, 1.55], [15.46, 1.55], [15.55, 2.5], [15.2, 3.62], [14.7, 3.85], [1.21, 3.85], [0.71, 3.62], [0.36, 2.5]], 'olive', { s: true }));
  s.push(box(0.4, 2.12, 15.51, 2.24, 'cream'), box(0.41, 1.72, 15.5, 1.79, 'cream'), roof(0.9, 15.0, 3.85, 4.08, 0.6));
  s.push(poly([[14.0, 2.65], [15.35, 2.65], [15.1, 3.45], [14.0, 3.45]], 'glass', { s: true }), poly([[1.91, 2.65], [1.91, 3.45], [0.81, 3.45], [0.56, 2.65]], 'glass', { s: true }));
  s.push(...door(13.05, 13.75, 1.55, 3.55, 'olive'), ...door(2.16, 2.86, 1.55, 3.55, 'olive'));
  for (const x of [3.6, 6.0, 8.4, 10.8]) s.push(window_(x, 2.75, x + 1.5, 3.55, 0.3), line([[x + 0.75, 2.75], [x + 0.75, 3.55]], 0.05, 'metal'));
  s.push(...slats(4.0, 6.4, 10, 1.85, 2.02, 'under'), ...slats(9.5, 11.9, 10, 1.85, 2.02, 'under'), word('EU07-241', 7.95, 2.42, 0.26, 'cream', 2.2));
  s.push(...pantograph(3.6, 4.08, 4.343), ...pantograph(12.3, 4.08, 4.343), ...buffers(15.5, 1.3, 1), ...buffers(0.42, 1.3, -1), box(5.5, 4.08, 10.4, 4.18, 'metal'));
  const face = [
    box(0.55, 0, 0.8, 1.2, 'under'), box(2.24, 0, 2.49, 1.2, 'under'), box(0.12, 1.2, 2.92, 1.55, 'red', { s: true }),
    dot(0.45, 1.38, 0.22, 'metal', { s: true }), dot(2.59, 1.38, 0.22, 'metal', { s: true }),
    poly([[0, 1.55], [3.038, 1.55], [3.038, 2.9], [2.7, 3.8], [2.2, 4.03], [0.84, 4.03], [0.34, 3.8], [0, 2.9]], 'olive', { s: true }),
    box(0, 2.12, 3.038, 2.24, 'cream'), box(0, 1.72, 3.038, 1.79, 'cream'),
    window_(0.28, 2.6, 1.4, 3.52, 0.14), window_(1.64, 2.6, 2.76, 3.52, 0.14),
    dot(1.519, 3.78, 0.15, 'light', { s: true }), dot(0.5, 1.95, 0.15, 'light', { s: true }), dot(2.54, 1.95, 0.15, 'light', { s: true }),
    word('EU07-241', 1.519, 2.33, 0.2, 'cream', 1.6), line([[0.5, 4.03], [1.52, 4.3], [2.54, 4.03]], 0.07, 'metal'), line([[0.82, 4.34], [2.22, 4.34]], 0.09, 'under'),
  ];
  return {
    name: 'EU07', year: '1980s',
    units: [{ length: 15.915, height: 4.343, shapes: s, dim: '15 915 mm' }, { ...front(3.038, 4.343, face), dim: '3038 mm' }],
    face: true,
    livery: { olive: '#566b3a', cream: '#e8dfb8', roof: '#8d9086', under: '#201f1c', metal: '#7d7b73', glass: '#a9c6cc', red: '#a92a22', light: '#f6efd4' },
    poster: { sky: '#e6c265', ray: '#f1daa0', ground: '#33301f', ink: '#27301a' },
  };
}

function et22() {
  // Pafawag 201E: 19 240 mm, Co'Co', wheels 1250 mm, height 4456 mm, width 3000 mm; upper walls lean inwards.
  const s = [];
  for (const c of [4.4, 14.84]) s.push(...truck([c - 2.0, c, c + 2.0], 0.625, { kind: 'driver' }));
  s.push(box(7.6, 0.55, 11.65, 1.2, 'under'), box(0.45, 1.25, 18.79, 1.58, 'under'));
  s.push(poly([[0.45, 1.58], [18.79, 1.58], [18.9, 2.6], [18.45, 3.78], [17.9, 3.98], [1.34, 3.98], [0.79, 3.78], [0.34, 2.6]], 'olive', { s: true }));
  s.push(box(0.36, 2.55, 18.88, 2.66, 'cream'), line([[0.62, 3.25], [18.62, 3.25]], 0.03, 'metal'), roof(1.0, 18.24, 3.98, 4.2, 0.6));
  s.push(poly([[17.2, 2.82], [18.55, 2.82], [18.3, 3.6], [17.2, 3.6]], 'glass', { s: true }), poly([[2.04, 2.82], [2.04, 3.6], [0.94, 3.6], [0.69, 2.82]], 'glass', { s: true }));
  s.push(...door(15.95, 16.75, 1.58, 3.6, 'olive'), ...door(2.49, 3.29, 1.58, 3.6, 'olive'));
  for (const x of [4.0, 6.3, 8.6, 10.9, 13.2]) s.push(box(x, 2.85, x + 1.9, 3.7, 'olive', { s: 'metal' }), ...slats(x + 0.12, x + 1.78, 8, 2.97, 3.58, 'under'));
  s.push(word('ET22-1120', 9.62, 1.95, 0.34, 'cream', 3), ...pantograph(4.2, 4.2, 4.456), ...pantograph(15.0, 4.2, 4.456), box(6.8, 4.2, 12.4, 4.3, 'metal'));
  s.push(...buffers(18.82, 1.32, 1), ...buffers(0.42, 1.32, -1));
  const face = [
    box(0.55, 0, 0.8, 1.2, 'under'), box(2.2, 0, 2.45, 1.2, 'under'), box(0.1, 1.2, 2.9, 1.58, 'red', { s: true }),
    dot(0.45, 1.4, 0.22, 'metal', { s: true }), dot(2.55, 1.4, 0.22, 'metal', { s: true }),
    poly([[0, 1.58], [3.0, 1.58], [3.0, 2.9], [2.62, 3.95], [2.15, 4.18], [0.85, 4.18], [0.38, 3.95], [0, 2.9]], 'olive', { s: true }),
    box(0, 2.55, 3.0, 2.66, 'cream'), window_(0.3, 2.82, 1.38, 3.68, 0.14), window_(1.62, 2.82, 2.7, 3.68, 0.14),
    dot(1.5, 3.92, 0.15, 'light', { s: true }), dot(0.48, 2.0, 0.17, 'light', { s: true }), dot(2.52, 2.0, 0.17, 'light', { s: true }),
    word('ET22-1120', 1.5, 2.12, 0.2, 'cream', 1.7), line([[0.5, 4.18], [1.5, 4.42], [2.5, 4.18]], 0.07, 'metal'), line([[0.8, 4.45], [2.2, 4.45]], 0.09, 'under'),
  ];
  return {
    name: 'ET22', year: '1980s',
    units: [{ length: 19.24, height: 4.456, shapes: s, dim: '19 240 mm' }, { ...front(3, 4.456, face), dim: '3000 mm' }],
    face: true,
    livery: { olive: '#5c6736', cream: '#e6dcb0', roof: '#8d9086', under: '#201f1c', metal: '#7d7b73', glass: '#a9c6cc', red: '#a92a22', light: '#f6efd4' },
    poster: { sky: '#9c3b22', ray: '#bc5a2c', ground: '#181715', ink: '#f6e8c6' },
  };
}

/* ---------- 8: EN57 in yellow and navy ---------- */

function en57() {
  // Three cars (control, motor, control), 64 970 mm, 3720 mm high, 2880 mm wide. Bogie wheelbase 2.7 m; pivots
  // 14.9 m apart under the control cars and 15.87 m under the motor car; wheels 940 mm, and 1000 mm driven.
  const body = (L) => [box(0.25, 1.1, L, 3.42, 'navy', { s: true }), box(0.25, 2.12, L, 3.3, 'yellow'), box(0.25, 2.06, L, 2.12, 'cream'), roof(0.25, L, 3.42, 3.72, 0.8)];
  const slide = (x) => [...door(x, x + 0.65, 1.1, 3.25, 'navy'), ...door(x + 0.65, x + 1.3, 1.1, 3.25, 'navy')];
  const bogies = (L, pivots, r, kind) => [...truck([(L - pivots) / 2 - 1.35, (L - pivots) / 2 + 1.35], r, { kind }), ...truck([(L + pivots) / 2 - 1.35, (L + pivots) / 2 + 1.35], r, { kind })];
  const cab = () => {
    const L = 21.6;
    return [...bogies(L, 14.9, 0.47, 'carried'), box(6.1, 0.55, 15.4, 1.1, 'under'),
      poly([[0.25, 1.1], [21.35, 1.1], [21.6, 1.9], [21.2, 3.25], [20.6, 3.42], [0.25, 3.42]], 'navy', { s: true }),
      poly([[0.25, 2.12], [21.52, 2.12], [21.2, 3.25], [20.9, 3.33], [0.25, 3.3]], 'yellow'), box(0.25, 2.06, 21.55, 2.12, 'cream'), roof(0.25, 20.7, 3.42, 3.72, 0.8),
      ...windows(1.9, 4.6, 2, 0.3, 2.28, 3.1, 0.08), ...slide(4.95), ...windows(6.7, 13.0, 5, 0.3, 2.28, 3.1, 0.08), ...slide(13.45), ...windows(15.2, 18.0, 2, 0.3, 2.28, 3.1, 0.08),
      ...door(18.35, 19.05, 1.1, 3.2, 'navy'), window_(19.45, 2.35, 20.2, 3.12, 0.08), poly([[20.55, 2.35], [21.3, 2.35], [21.08, 3.15], [20.55, 3.15]], 'glass', { s: true }),
      dot(21.4, 1.6, 0.12, 'light', { s: true }), ...buffers(21.45, 1.15, 0.4), box(0, 1.3, 0.25, 3.3, 'under')];
  };
  const motor = [...bogies(21.77, 15.87, 0.5, 'driver'), box(6.0, 0.5, 15.8, 1.1, 'under'), ...body(21.52),
    ...windows(1.0, 4.2, 3, 0.28, 2.28, 3.1, 0.08), ...slide(4.6), ...windows(6.4, 15.1, 7, 0.28, 2.28, 3.1, 0.08), ...slide(15.6), ...windows(17.4, 20.8, 3, 0.28, 2.28, 3.1, 0.08),
    ...pantograph(5.2, 3.72, 4.5), ...pantograph(16.5, 3.72, 4.5), box(0, 1.3, 0.25, 3.3, 'under'), box(21.52, 1.3, 21.77, 3.3, 'under'), word('EN57', 10.9, 1.42, 0.36, 'cream', 3)];
  const mirrored = (shapes, L) => shapes.map((s) => (s.pts ? { ...s, pts: s.pts.map(([x, y]) => [L - x, y]) } : { ...s, x: L - s.x }));
  const face = [
    box(0.55, 0, 0.8, 0.8, 'under'), box(2.08, 0, 2.33, 0.8, 'under'), box(0.2, 0.75, 2.68, 1.15, 'under', { s: true }),
    poly([[0, 1.1], [2.88, 1.1], [2.88, 3.0], [2.45, 3.55], [1.9, 3.72], [0.98, 3.72], [0.43, 3.55], [0, 3.0]], 'yellow', { s: true }),
    poly([[0, 1.1], [2.88, 1.1], [2.88, 1.8], [1.44, 2.15], [0, 1.8]], 'navy'),
    window_(0.2, 2.3, 0.92, 3.18, 0.08), window_(1.02, 2.3, 1.86, 3.25, 0.08), window_(1.96, 2.3, 2.68, 3.18, 0.08),
    dot(0.45, 1.45, 0.15, 'light', { s: true }), dot(2.43, 1.45, 0.15, 'light', { s: true }), dot(1.44, 3.5, 0.13, 'light', { s: true }), word('EN57', 1.44, 1.45, 0.3, 'cream', 1.2),
  ];
  return {
    name: 'EN57', year: '1976',
    units: [{ length: 21.6, height: 3.72, shapes: cab() }, { length: 21.77, height: 4.5, shapes: motor }, { length: 21.6, height: 3.72, shapes: mirrored(cab(), 21.6) }, { ...front(2.88, 3.72, face), dim: '2880 mm' }],
    face: true,
    overall: 'three cars, 64 970 mm',
    livery: { yellow: '#f0b81e', navy: '#1f2f57', cream: '#efe7c8', roof: '#97999a', under: '#211f1d', metal: '#77756f', glass: '#a9c6cc', light: '#f8f2da' },
    poster: { sky: '#3b7f92', ray: '#57a0ab', ground: '#2a2a24', ink: '#fbf0d0' },
  };
}

const BUILD = { transsiberian, 'golden-arrow': goldenArrow, century, 'shinkansen-0': shinkansen, 'tgv-sud-est': tgv, eu07, et22, en57 };
export const STOCK_IDS = Object.keys(BUILD);
const made = new Map();
export const stockArt = (id) => { if (!made.has(id)) made.set(id, BUILD[id]()); return made.get(id); };
