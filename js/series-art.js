// SPDX-License-Identifier: MIT
// P18: vehicle illustrations of the Metro and Tram Collections, drawn for this studio in code. They are
// invented vehicles: no operator's stock, livery or logo is copied. Pure module: only the pen it is given.
import { write, disc } from './rail.js';
import { mix } from './line-poster.js';

const shape = (pen, pts, X, Y) => { pts.forEach(([px, py], i) => (i ? pen.L(X(px), Y(py)) : pen.M(X(px), Y(py)))); pen.Z(); };
function box(pen, x, y, w, h, r = 0) {
  if (!r) { pen.M(x, y); pen.L(x + w, y); pen.L(x + w, y + h); pen.L(x, y + h); pen.Z(); return; }
  pen.M(x + r, y); pen.L(x + w - r, y); pen.Q(x + w, y, x + w, y + r); pen.L(x + w, y + h - r); pen.Q(x + w, y + h, x + w - r, y + h);
  pen.L(x + r, y + h); pen.Q(x, y + h, x, y + h - r); pen.L(x, y + r); pen.Q(x, y, x + r, y); pen.Z();
}

export const METRO_ART = 100 / 100; // height of the tunnel scene, as a part of its width
export const TRAM_ART = 34 / 100;

/** A train coming out of a round tunnel, head on. colors: the rings of the tunnel. */
export function metroPortal(pen, x, y, w, { ink, T, colors, label, helpers }) {
  const s = w / 100, X = (v) => x + v * s, Y = (v) => y + v * s;
  // the tunnel: rings that close in on the train, each with its footing
  const rings = 5;
  for (let i = 0; i < rings; i++) {
    const r = 48 - i * 5.4, foot = 92 - i * 1.2, cy = 50 + i * 1.4;
    pen.M(X(50 - r), Y(foot));
    pen.L(X(50 - r), Y(cy));
    pen.Q(X(50 - r), Y(cy - r * 1.02), X(50), Y(cy - r * 1.02));
    pen.Q(X(50 + r), Y(cy - r * 1.02), X(50 + r), Y(cy));
    pen.L(X(50 + r), Y(foot));
    pen.stroke(i % 2 ? mix(T.bg, T.text, 0.22) : colors[(i / 2) % colors.length], (i % 2 ? 0.7 : 1.6) * s);
  }
  // rails and sleepers running towards the viewer
  for (let i = 0; i < 5; i++) {
    const t = i / 5, yy = 84 + t * t * 18, half = 13 + t * t * 20;
    box(pen, X(50 - half), Y(yy), 2 * half * s, (0.5 + t * 1.4) * s); pen.fill(mix(T.bg, T.text, 0.45));
  }
  for (const side of [-1, 1]) {
    pen.M(X(50 + side * 9), Y(82)); pen.L(X(50 + side * 27), Y(100)); pen.stroke(T.text, 0.9 * s);
  }
  // the car
  const body = () => {
    pen.M(X(27), Y(80)); pen.L(X(27), Y(42)); pen.Q(X(27.5), Y(25), X(40), Y(22.5)); pen.Q(X(50), Y(21), X(60), Y(22.5));
    pen.Q(X(72.5), Y(25), X(73), Y(42)); pen.L(X(73), Y(80)); pen.Q(X(73), Y(84), X(69), Y(84)); pen.L(X(31), Y(84)); pen.Q(X(27), Y(84), X(27), Y(80)); pen.Z();
  };
  body(); pen.fill(T.bg);
  body(); pen.stroke(T.bg, 3.4 * s);
  body(); pen.fill(ink);
  // the glass, one pane either side of the cab door
  for (const [a, b] of [[31.5, 48.8], [51.2, 68.5]]) {
    box(pen, X(a), Y(35), (b - a) * s, 24 * s, 3.2 * s); pen.fill(T.text);
    shape(pen, [[a + 2, 37], [a + 7.5, 37], [a + 2, 50]], X, Y); pen.fill(mix(T.text, T.bg, 0.28)); // light on the glass
  }
  box(pen, X(36), Y(25.5), 28 * s, 6.6 * s, 1.4 * s); pen.fill(T.text);
  write(pen, helpers, label, X(50), Y(30.4), 5.2 * s, T.bg, 0.5, 25 * s);
  // the skirt, the lamps and the coupler
  box(pen, X(27), Y(62.5), 46 * s, 1.5 * s); pen.fill(T.bg);
  for (const cx of [34.5, 65.5]) {
    disc(pen, X(cx), Y(72), 4 * s); pen.fill(T.text);
    disc(pen, X(cx), Y(72), 2.7 * s); pen.fill('#FFD774');
  }
  for (let i = 0; i < 4; i++) { box(pen, X(42), Y(68.5 + i * 2.5), 16 * s, 1 * s); pen.fill(mix(ink, T.text, 0.55)); }
  box(pen, X(42.5), Y(84), 15 * s, 4.4 * s, 1 * s); pen.fill(T.text);
  disc(pen, X(50), Y(86.2), 1.3 * s); pen.fill(T.bg);
  for (const cx of [33, 67]) { box(pen, X(cx - 3.5), Y(84), 7 * s, 5 * s, 1.6 * s); pen.fill(T.text); }
}

/**
 * A tram seen from the side, under its wire. kind: 'heritage' (two-axle, wooden-window style) or 'modern'
 * (three low-floor sections). label: the number on its board.
 */
export function tramSide(pen, x, y, w, { ink, T, label, kind = 'modern', helpers }) {
  const s = w / 100, X = (v) => x + v * s, Y = (v) => y + v * s;
  const soft = mix(T.bg, T.text, 0.5), pale = mix(T.bg, ink, 0.18);
  const line = (ax, ay, bx, by, color, width) => { pen.M(X(ax), Y(ay)); pen.L(X(bx), Y(by)); pen.stroke(color, width * s); };
  line(0, 1, 100, 1, soft, 0.22); // the wire
  // pantograph
  pen.M(X(46), Y(8.6)); pen.L(X(53), Y(4.8)); pen.L(X(47.5), Y(1.4)); pen.stroke(T.text, 0.45 * s);
  line(43.5, 1.2, 51.5, 1.2, T.text, 0.7);
  box(pen, X(42), Y(8), 9 * s, 1.4 * s); pen.fill(T.text);
  const wheel = (cx, r) => {
    disc(pen, X(cx), Y(31 - r), r * s); pen.fill(T.text);
    disc(pen, X(cx), Y(31 - r), r * 0.62 * s); pen.fill(T.bg);
    for (const a of [0, Math.PI / 3, (2 * Math.PI) / 3]) line(cx - Math.cos(a) * r * 0.6, 31 - r - Math.sin(a) * r * 0.6, cx + Math.cos(a) * r * 0.6, 31 - r + Math.sin(a) * r * 0.6, T.text, 0.35);
    disc(pen, X(cx), Y(31 - r), r * 0.18 * s); pen.fill(ink);
  };
  if (kind === 'heritage') {
    box(pen, X(17), Y(8.6), 66 * s, 3.6 * s, 1.6 * s); pen.fill(T.text); // clerestory
    for (let i = 0; i < 12; i++) { box(pen, X(20 + i * 5.1), Y(9.6), 3.4 * s, 1.5 * s, 0.4 * s); pen.fill(T.bg); }
    pen.M(X(7), Y(13.6)); pen.Q(X(10), Y(11), X(18), Y(11)); pen.L(X(82), Y(11)); pen.Q(X(90), Y(11), X(93), Y(13.6)); pen.Z(); pen.fill(T.text);
    box(pen, X(8), Y(13.6), 84 * s, 13 * s, 1 * s); pen.fill(ink);
    box(pen, X(9.4), Y(14.6), 81.2 * s, 7.6 * s); pen.fill(T.bg);
    for (let i = 0; i < 9; i++) { // arched windows
      const a = 10.6 + i * 8.9;
      pen.M(X(a), Y(21.4)); pen.L(X(a), Y(17)); pen.Q(X(a), Y(15.4), X(a + 3.6), Y(15.4)); pen.Q(X(a + 7.2), Y(15.4), X(a + 7.2), Y(17)); pen.L(X(a + 7.2), Y(21.4)); pen.Z(); pen.fill(T.text);
      line(a + 3.6, 16.4, a + 3.6, 21.4, T.bg, 0.3);
    }
    for (const a of [19.5, 73]) { // doors
      box(pen, X(a), Y(14.4), 7.4 * s, 13.4 * s, 0.6 * s); pen.fill(T.text);
      for (const d of [0.7, 3.9]) { box(pen, X(a + d), Y(15.4), 2.7 * s, 6.6 * s); pen.fill(pale); }
      line(a + 3.7, 15, a + 3.7, 27.4, T.bg, 0.3);
    }
    line(9.4, 23.6, 90.6, 23.6, T.bg, 0.45);
    line(9.4, 25.2, 90.6, 25.2, T.bg, 0.2);
    box(pen, X(36), Y(22.7), 28 * s, 3.7 * s, 0.6 * s); pen.fill(T.bg);
    write(pen, helpers, label, X(50), Y(25.6), 3.3 * s, T.text, 0.5, 26 * s);
    for (const [cx, dir] of [[8, -1], [92, 1]]) { // lamp and bumper
      disc(pen, X(cx + dir * 0.4), Y(24), 1.3 * s); pen.fill(T.text);
      disc(pen, X(cx + dir * 0.4), Y(24), 0.8 * s); pen.fill('#FFD774');
      box(pen, X(cx - 1.4 + dir * 0.6), Y(26.4), 2.8 * s, 1.4 * s, 0.4 * s); pen.fill(T.text);
    }
    box(pen, X(16), Y(26.6), 24 * s, 2 * s, 0.5 * s); pen.fill(T.text);
    box(pen, X(60), Y(26.6), 24 * s, 2 * s, 0.5 * s); pen.fill(T.text);
    for (const cx of [23, 33, 67, 77]) wheel(cx, 2.6);
  } else {
    const section = (a, b, front) => {
      pen.M(X(a), Y(27.4));
      if (front < 0) { pen.L(X(a - 3.4), Y(27.4)); pen.Q(X(a - 4.6), Y(25), X(a - 3.6), Y(19)); pen.Q(X(a - 2.2), Y(10.4), X(a + 4), Y(10)); }
      else { pen.L(X(a), Y(11)); pen.Q(X(a), Y(10), X(a + 1), Y(10)); }
      if (front > 0) { pen.L(X(b - 4), Y(10)); pen.Q(X(b + 2.2), Y(10.4), X(b + 3.6), Y(19)); pen.Q(X(b + 4.6), Y(25), X(b + 3.4), Y(27.4)); }
      else { pen.L(X(b - 1), Y(10)); pen.Q(X(b), Y(10), X(b), Y(11)); pen.L(X(b), Y(27.4)); }
      pen.Z();
    };
    for (const [a, b, front] of [[8, 32, -1], [35, 65, 0], [68, 92, 1]]) {
      section(a, b, front); pen.fill(ink);
      box(pen, X(a + (front < 0 ? 2 : 0.8)), Y(13), (b - a - (front ? 2.8 : 1.6)) * s, 8.8 * s, 1.6 * s); pen.fill(T.text); // one band of glass
      for (let i = a + (front < 0 ? 8 : 6); i < b - 3; i += 6.4) line(i, 13, i, 21.8, mix(T.text, T.bg, 0.3), 0.3);
      shape(pen, [[a + 3, 14], [a + 6.4, 14], [a + 3.2, 20]], X, Y); pen.fill(mix(T.text, T.bg, 0.25));
    }
    for (const a of [17, 43, 53, 77]) { // doors down to the low floor
      box(pen, X(a), Y(13.6), 6.4 * s, 13.8 * s, 0.7 * s); pen.fill(T.bg);
      for (const d of [0.6, 3.4]) { box(pen, X(a + d), Y(14.4), 2.4 * s, 10.6 * s, 0.5 * s); pen.fill(T.text); }
    }
    for (const a of [32, 65]) { // bellows between the sections
      box(pen, X(a), Y(11.4), 3 * s, 15.4 * s); pen.fill(mix(T.bg, T.text, 0.72));
      for (let i = 0.7; i < 3; i += 0.8) line(a + i, 11.4, a + i, 26.8, T.bg, 0.18);
    }
    box(pen, X(36), Y(7.8), 28 * s, 2.2 * s, 0.8 * s); pen.fill(mix(T.bg, T.text, 0.72)); // roof gear
    box(pen, X(12), Y(8.4), 14 * s, 1.6 * s, 0.7 * s); pen.fill(mix(T.bg, T.text, 0.72));
    line(5, 23.8, 16.4, 23.8, T.bg, 0.5); line(84, 23.8, 95, 23.8, T.bg, 0.5);
    box(pen, X(24.6), Y(22.8), 7 * s, 3.6 * s, 0.6 * s); pen.fill(T.bg);
    write(pen, helpers, label, X(28.1), Y(25.6), 3.1 * s, T.text, 0.5, 6 * s);
    for (const [cx, col] of [[6.4, '#FFD774'], [93.6, '#FFD774']]) { disc(pen, X(cx), Y(25.2), 0.9 * s); pen.fill(col); }
    for (const a of [9, 37, 70]) { box(pen, X(a), Y(27), 21 * s, 2.4 * s, 1.2 * s); pen.fill(T.text); }
    for (const cx of [14, 25, 42, 58, 75, 86]) wheel(cx, 1.9);
  }
  // rail, sleepers and ground
  line(0, 31.3, 100, 31.3, T.text, 0.6);
  for (let i = 1.5; i < 100; i += 4.2) { box(pen, X(i), Y(31.9), 2.2 * s, 1.1 * s); pen.fill(soft); }
}
