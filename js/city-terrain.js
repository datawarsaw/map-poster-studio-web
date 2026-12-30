// SPDX-License-Identifier: MIT
// P15.1: the ground under a city frame. The height grid is turned into flat pieces (large where the land is
// even), and every height in the drawing is read from those pieces, so that walls meet the ground exactly.
// Units: decimetres; heights above the grid's base.

export const LEAF = 2; // smallest piece: this many grid steps
const TOLERANCE = 8; // decimetres a merged piece may stray from the grid

/**
 * data.terrain → { has, z(x, y), planeAt(x, y), pieces(x0, y0, x1, y1), low, high }.
 * A piece is { ring: [[x, y]], c, sx, sy } with height c + sx·x + sy·y. Without terrain the ground is level.
 */
export function makeTerrain(t) {
  const flat = { c: 0, sx: 0, sy: 0 };
  if (!t) {
    return {
      has: false, low: 0, high: 0, z: () => 0, planeAt: () => flat,
      pieces: (x0, y0, x1, y1) => [{ ring: [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], c: 0, sx: 0, sy: 0 }],
    };
  }
  const { x0, y0, step, nx, ny, z } = t;
  const h = (i, j) => z[Math.max(0, Math.min(ny - 1, j)) * nx + Math.max(0, Math.min(nx - 1, i))];
  const leaves = [], owner = new Int32Array((nx - 1) * (ny - 1)).fill(-1);
  const plane = (p, q, r) => {
    const [x1, y1, z1] = p, [x2, y2, z2] = q, [x3, y3, z3] = r;
    const d = (x2 - x1) * (y3 - y1) - (x3 - x1) * (y2 - y1);
    const sx = ((z2 - z1) * (y3 - y1) - (z3 - z1) * (y2 - y1)) / d, sy = ((x2 - x1) * (z3 - z1) - (x3 - x1) * (z2 - z1)) / d;
    return { c: z1 - sx * x1 - sy * y1, sx, sy };
  };
  const corner = (i, j) => [x0 + i * step, y0 + j * step, h(i, j)];
  // A square block is one piece when all its grid points lie near one plane; else it is split in four, and
  // the smallest blocks in two triangles.
  const build = (i, j, size) => {
    if (i >= nx - 1 || j >= ny - 1) return;
    const i1 = Math.min(nx - 1, i + size), j1 = Math.min(ny - 1, j + size);
    const a = corner(i, j), b = corner(i1, j), c = corner(i1, j1), d = corner(i, j1);
    const fit = plane(a, b, d);
    let even = Math.abs(c[2] - (fit.c + fit.sx * c[0] + fit.sy * c[1])) <= TOLERANCE;
    for (let q = j; even && q <= j1; q++) {
      for (let p = i; p <= i1; p++) {
        if (Math.abs(h(p, q) - (fit.c + fit.sx * (x0 + p * step) + fit.sy * (y0 + q * step))) > TOLERANCE) { even = false; break; }
      }
    }
    if (!even && size > LEAF) {
      const half = size / 2;
      for (const [di, dj] of [[0, 0], [half, 0], [0, half], [half, half]]) build(i + di, j + dj, half);
      return;
    }
    const xy = (p) => [p[0], p[1]];
    const index = leaves.length;
    if (even) leaves.push({ ring: [a, b, c, d].map(xy), ...fit });
    else leaves.push({ ring: [a, b, c].map(xy), ...plane(a, b, c) }, { ring: [a, c, d].map(xy), ...plane(a, c, d) });
    for (let q = j; q < j1; q++) for (let p = i; p < i1; p++) owner[q * (nx - 1) + p] = even ? index : -2 - index;
  };
  const SIZE = LEAF * 8;
  for (let j = 0; j < ny - 1; j += SIZE) for (let i = 0; i < nx - 1; i += SIZE) build(i, j, SIZE);

  const planeAt = (x, y) => {
    const i = Math.max(0, Math.min(nx - 2, Math.floor((x - x0) / step))), j = Math.max(0, Math.min(ny - 2, Math.floor((y - y0) / step)));
    let k = owner[j * (nx - 1) + i];
    if (k >= 0) return leaves[k];
    k = -2 - k; // two triangles: below or above the diagonal from the lower left
    const [ax, ay] = leaves[k].ring[0], [cx, cy] = leaves[k].ring[2];
    return (x - ax) * (cy - ay) >= (y - ay) * (cx - ax) ? leaves[k] : leaves[k + 1];
  };
  let low = Infinity, high = -Infinity;
  for (const v of z) { low = Math.min(low, v); high = Math.max(high, v); }
  return {
    has: true, low, high, planeAt,
    z: (x, y) => { const p = planeAt(x, y); return p.c + p.sx * x + p.sy * y; },
    pieces: (ax, ay, bx, by) => leaves.filter((l) => {
      const xs = l.ring.map((p) => p[0]), ys = l.ring.map((p) => p[1]);
      return Math.max(...xs) > ax && Math.min(...xs) < bx && Math.max(...ys) > ay && Math.min(...ys) < by;
    }),
  };
}
