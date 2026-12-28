// SPDX-License-Identifier: MIT
// P9 Poster Mockups: pure procedural architectural room mockups on Canvas 2D.
// Zero external assets or uploads. Real-world wall width (2100 mm) keeps A4/A3/A2/A1
// at exact physical scale relative to the room, furniture, and comparison guides.

export const PRINT_SIZES = {
  a4: { label: 'A4 · 210 × 297 mm', w: 210, h: 297 },
  a3: { label: 'A3 · 297 × 420 mm', w: 297, h: 420 },
  a2: { label: 'A2 · 420 × 594 mm', w: 420, h: 594 },
  a1: { label: 'A1 · 594 × 841 mm', w: 594, h: 841 },
};

export const ROOMS = {
  gallery: {
    name: 'Warm Gallery',
    wallTop: '#EDE7DC', wallBot: '#DFD7C8',
    baseboard: '#C9C0B0', floorTop: '#BFA789', floorBot: '#9B8265',
    prop: '#D5CCC0', propAccent: '#7C6A58',
    shadow: 'rgba(34, 26, 18, 0.24)', ambient: 'rgba(34, 26, 18, 0.11)',
    light: 'rgba(255, 249, 232, 0.32)', guide: 'rgba(40, 34, 28, 0.55)',
    dark: false,
  },
  nordic: {
    name: 'Nordic Studio',
    wallTop: '#E2E7E3', wallBot: '#D0D8D3',
    baseboard: '#ECEFEA', floorTop: '#CEBEA8', floorBot: '#B3A189',
    prop: '#E5E1D8', propAccent: '#63756B',
    shadow: 'rgba(25, 36, 32, 0.20)', ambient: 'rgba(25, 36, 32, 0.09)',
    light: 'rgba(255, 255, 255, 0.30)', guide: 'rgba(30, 44, 38, 0.55)',
    dark: false,
  },
  study: {
    name: 'Dark Study',
    wallTop: '#2E3136', wallBot: '#1E2024',
    baseboard: '#17181B', floorTop: '#3A2E25', floorBot: '#241C16',
    prop: '#46382E', propAccent: '#A68863',
    shadow: 'rgba(0, 0, 0, 0.52)', ambient: 'rgba(0, 0, 0, 0.30)',
    light: 'rgba(255, 232, 190, 0.16)', guide: 'rgba(240, 234, 222, 0.55)',
    dark: true,
  },
  atelier: {
    name: 'Sunlit Atelier',
    wallTop: '#DFCCB8', wallBot: '#CCAFA0',
    baseboard: '#B89E89', floorTop: '#9F8066', floorBot: '#7B604A',
    prop: '#8B6850', propAccent: '#E7DACB',
    shadow: 'rgba(54, 28, 16, 0.26)', ambient: 'rgba(54, 28, 16, 0.12)',
    light: 'rgba(255, 240, 210, 0.28)', guide: 'rgba(58, 32, 20, 0.55)',
    dark: false,
  },
};

export const FRAMES = {
  black: { name: 'Matte Black', face: '#1E1F22', edge: '#34363B', lip: '#121315', widthMm: 18 },
  oak: { name: 'Natural Oak', face: '#B78C5B', edge: '#CCA476', lip: '#89643B', widthMm: 22 },
  brass: { name: 'Brushed Brass', face: '#C2A35E', edge: '#DDC27F', lip: '#8C7238', widthMm: 14 },
  white: { name: 'Gallery White', face: '#F5F2ED', edge: '#FFFFFF', lip: '#DCD6CB', widthMm: 20 },
  walnut: { name: 'Walnut', face: '#5B3D28', edge: '#7A543A', lip: '#382417', widthMm: 22 },
  none: { name: 'Frameless', face: null, edge: null, lip: null, widthMm: 0 },
};

const WALL_WIDTH_MM = 2100; // 2.1 m wall across the canvas — keeps A4/A3/A2/A1 true to scale

/** Deterministic subtle plaster texture seeded without Math.random(). */
function paintWallTexture(ctx, W, wallH, dark) {
  ctx.save();
  ctx.fillStyle = dark ? 'rgba(255,255,255,0.018)' : 'rgba(60,48,36,0.018)';
  let s = 1337;
  const rand = () => ((s = (s * 48271) % 2147483647) / 2147483647);
  for (let i = 0; i < 650; i++) {
    const x = rand() * W, y = rand() * wallH;
    const r = 1 + rand() * 3.5;
    ctx.fillRect(x, y, r, r * 0.7);
  }
  ctx.restore();
}

/** Draw subtle furniture & ceramic vase props for real-world scale (~2.1 m wall). */
function paintProps(ctx, W, H, floorY, pxPerMm, room) {
  const consoleW = 1280 * pxPerMm;
  const consoleH = 260 * pxPerMm;
  const cx = (W - consoleW) / 2;
  const cy = floorY - consoleH + 14 * pxPerMm;

  // Floor
  const fg = ctx.createLinearGradient(0, floorY, 0, H);
  fg.addColorStop(0, room.floorTop);
  fg.addColorStop(1, room.floorBot);
  ctx.fillStyle = fg;
  ctx.fillRect(0, floorY, W, H - floorY);

  // Subtle floorboard planks
  ctx.strokeStyle = room.dark ? 'rgba(0,0,0,0.28)' : 'rgba(60,42,24,0.12)';
  ctx.lineWidth = Math.max(1, pxPerMm * 1.6);
  for (let i = 1; i <= 3; i++) {
    const py = floorY + ((H - floorY) * i) / 4;
    ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(W, py); ctx.stroke();
  }

  // Baseboard
  const bbH = 68 * pxPerMm;
  ctx.fillStyle = room.baseboard;
  ctx.fillRect(0, floorY - bbH, W, bbH);
  ctx.fillStyle = room.ambient;
  ctx.fillRect(0, floorY - bbH, W, Math.max(1.5, 4 * pxPerMm));

  // Minimalist low console silhouette (real-world ~128 cm wide)
  ctx.save();
  ctx.fillStyle = room.ambient;
  ctx.fillRect(cx + 12 * pxPerMm, cy + 10 * pxPerMm, consoleW, consoleH * 0.22);
  ctx.fillStyle = room.propAccent;
  ctx.fillRect(cx, cy, consoleW, 24 * pxPerMm);
  ctx.fillStyle = room.dark ? 'rgba(255,255,255,0.08)' : 'rgba(0,0,0,0.07)';
  ctx.fillRect(cx, cy, consoleW, 4 * pxPerMm);
  ctx.fillStyle = room.propAccent;
  const legW = 22 * pxPerMm;
  ctx.fillRect(cx + 60 * pxPerMm, cy + 24 * pxPerMm, legW, floorY - (cy + 24 * pxPerMm) + 12 * pxPerMm);
  ctx.fillRect(cx + consoleW - 60 * pxPerMm - legW, cy + 24 * pxPerMm, legW, floorY - (cy + 24 * pxPerMm) + 12 * pxPerMm);

  // Small ceramic vase on the left (~18 cm tall) for intuitive human scale
  const vx = cx + 120 * pxPerMm, vy = cy;
  const vw = 56 * pxPerMm, vh = 148 * pxPerMm;
  ctx.fillStyle = room.prop;
  ctx.beginPath();
  ctx.moveTo(vx - vw * 0.38, vy);
  ctx.quadraticCurveTo(vx - vw * 0.65, vy - vh * 0.42, vx - vw * 0.22, vy - vh * 0.78);
  ctx.lineTo(vx - vw * 0.20, vy - vh);
  ctx.lineTo(vx + vw * 0.20, vy - vh);
  ctx.lineTo(vx + vw * 0.22, vy - vh * 0.78);
  ctx.quadraticCurveTo(vx + vw * 0.65, vy - vh * 0.42, vx + vw * 0.38, vy);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = room.ambient;
  ctx.fillRect(vx - vw * 0.22, vy - vh, vw * 0.44, 4 * pxPerMm);

  // Stack of two small art books on the right
  const bx = cx + consoleW - 220 * pxPerMm;
  ctx.fillStyle = room.dark ? '#5D564E' : '#CFC7BA';
  ctx.fillRect(bx, vy - 26 * pxPerMm, 160 * pxPerMm, 26 * pxPerMm);
  ctx.fillStyle = room.dark ? '#7D6A56' : '#E7E1D7';
  ctx.fillRect(bx + 12 * pxPerMm, vy - 46 * pxPerMm, 136 * pxPerMm, 20 * pxPerMm);
  ctx.restore();
}

/** Draw the framed poster inside the room at exact physical scale. */
export function renderMockup(canvas, posterCanvas, { roomId = 'gallery', frameId = 'black', sizeId = 'a3', landscape = false, compare = false } = {}) {
  const room = ROOMS[roomId] || ROOMS.gallery;
  const frame = FRAMES[frameId] || FRAMES.black;
  const sz = PRINT_SIZES[sizeId] || PRINT_SIZES.a3;
  const pwMm = landscape ? sz.h : sz.w;
  const phMm = landscape ? sz.w : sz.h;

  const W = canvas.width, H = canvas.height;
  const ctx = canvas.getContext('2d', { alpha: false });
  const pxPerMm = W / WALL_WIDTH_MM;
  const floorY = H * 0.855;

  // 1. Wall gradient & texture
  const wg = ctx.createLinearGradient(0, 0, 0, floorY);
  wg.addColorStop(0, room.wallTop);
  wg.addColorStop(1, room.wallBot);
  ctx.fillStyle = wg;
  ctx.fillRect(0, 0, W, floorY);
  paintWallTexture(ctx, W, floorY, room.dark);

  // 2. Architectural lighting overlay
  ctx.save();
  if (roomId === 'study') {
    const spot = ctx.createRadialGradient(W * 0.5, H * 0.22, W * 0.04, W * 0.5, H * 0.42, W * 0.56);
    spot.addColorStop(0, room.light);
    spot.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = spot;
    ctx.fillRect(0, 0, W, floorY);
  } else {
    const beam = ctx.createLinearGradient(0, 0, W * 0.85, floorY * 0.9);
    beam.addColorStop(0, room.light);
    beam.addColorStop(0.55, 'rgba(255,255,255,0)');
    ctx.fillStyle = beam;
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.lineTo(W * 0.52, 0);
    ctx.lineTo(W * 0.92, floorY);
    ctx.lineTo(W * 0.16, floorY);
    ctx.closePath();
    ctx.fill();
  }
  ctx.restore();

  // 3. Floor, baseboard & scale props
  paintProps(ctx, W, H, floorY, pxPerMm, room);

  // 4. Poster placement (centered horizontally, anchored cleanly above the console at eye level)
  const centerX = W / 2;
  const centerY = H * 0.415;
  const pw = pwMm * pxPerMm;
  const ph = phMm * pxPerMm;
  const fw = frame.widthMm * pxPerMm;
  const ox = centerX - pw / 2 - fw;
  const oy = centerY - ph / 2 - fw;
  const ow = pw + fw * 2;
  const oh = ph + fw * 2;

  // 5. Optional true-to-scale A4/A3/A2/A1 comparison guides behind the frame
  if (compare) {
    ctx.save();
    ctx.setLineDash([Math.max(4, 10 * pxPerMm), Math.max(3, 7 * pxPerMm)]);
    ctx.lineWidth = Math.max(1.2, 2.2 * pxPerMm);
    ctx.strokeStyle = room.guide;
    ctx.fillStyle = room.guide;
    ctx.font = `600 ${Math.round(Math.max(10, 26 * pxPerMm))}px sans-serif`;
    ctx.textAlign = 'right';
    for (const [k, dim] of Object.entries(PRINT_SIZES)) {
      const gw = (landscape ? dim.h : dim.w) * pxPerMm;
      const gh = (landscape ? dim.w : dim.h) * pxPerMm;
      const gx = centerX - gw / 2;
      const gy = centerY - gh / 2;
      if (k !== sizeId) {
        ctx.strokeRect(gx, gy, gw, gh);
        ctx.fillText(k.toUpperCase(), gx + gw - 8 * pxPerMm, gy + 30 * pxPerMm);
      }
    }
    ctx.restore();
  }

  // 6. Layered wall drop shadows (directional + ambient)
  ctx.save();
  ctx.shadowColor = room.shadow;
  ctx.shadowBlur = Math.max(8, 38 * pxPerMm);
  ctx.shadowOffsetX = Math.max(3, 18 * pxPerMm);
  ctx.shadowOffsetY = Math.max(5, 24 * pxPerMm);
  ctx.fillStyle = frame.face || '#FFFFFF';
  ctx.fillRect(ox, oy, ow, oh);
  ctx.restore();

  ctx.save();
  ctx.shadowColor = room.ambient;
  ctx.shadowBlur = Math.max(4, 12 * pxPerMm);
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = Math.max(2, 6 * pxPerMm);
  ctx.fillStyle = frame.face || '#FFFFFF';
  ctx.fillRect(ox, oy, ow, oh);
  ctx.restore();

  // 7. Frame moulding & subtle edge highlight
  if (fw > 0) {
    const fg = ctx.createLinearGradient(ox, oy, ox + ow, oy + oh);
    fg.addColorStop(0, frame.edge);
    fg.addColorStop(0.5, frame.face);
    fg.addColorStop(1, frame.lip);
    ctx.fillStyle = fg;
    ctx.fillRect(ox, oy, ow, oh);

    // Subtle inner lip shadow onto print
    const lip = Math.max(1.5, 4 * pxPerMm);
    ctx.fillStyle = frame.lip;
    ctx.fillRect(ox + fw - lip, oy + fw - lip, pw + lip * 2, ph + lip * 2);
  }

  // 8. Poster artwork (aspect-preserving draw from live studio canvas)
  const px = centerX - pw / 2;
  const py = centerY - ph / 2;
  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(px, py, pw, ph);
  if (posterCanvas) {
    const srcRatio = posterCanvas.width / posterCanvas.height;
    const dstRatio = pw / ph;
    let dw = pw, dh = ph, dx = px, dy = py;
    if (Math.abs(srcRatio - dstRatio) > 0.01) {
      if (srcRatio > dstRatio) { dh = pw / srcRatio; dy = py + (ph - dh) / 2; }
      else { dw = ph * srcRatio; dx = px + (pw - dw) / 2; }
    }
    ctx.drawImage(posterCanvas, dx, dy, dw, dh);
  }

  // 9. Very subtle glass sheen reflection for framed posters
  if (fw > 0) {
    ctx.save();
    ctx.beginPath();
    ctx.rect(px, py, pw, ph);
    ctx.clip();
    const sheen = ctx.createLinearGradient(px, py, px + pw * 0.75, py + ph * 0.75);
    sheen.addColorStop(0, 'rgba(255,255,255,0.08)');
    sheen.addColorStop(0.32, 'rgba(255,255,255,0.015)');
    sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
    ctx.fillStyle = sheen;
    ctx.fillRect(px, py, pw, ph);
    ctx.restore();
  }

  // 10. Subtle scale caption in bottom-right corner
  ctx.save();
  ctx.fillStyle = room.dark ? 'rgba(240,234,222,0.72)' : 'rgba(30,26,22,0.62)';
  ctx.font = `500 ${Math.round(Math.max(11, 22 * pxPerMm))}px sans-serif`;
  ctx.textAlign = 'right';
  const orient = landscape ? 'landscape' : 'portrait';
  ctx.fillText(`${sizeId.toUpperCase()} (${Math.round(pwMm)} × ${Math.round(phMm)} mm, ${orient}) · ${frame.name} · 2.1 m wall scale`, W - 28 * pxPerMm, H - 22 * pxPerMm);
  ctx.restore();
}

export async function exportMockupPNG(posterCanvas, opts) {
  const c = document.createElement('canvas');
  c.width = 1600;
  c.height = 1200;
  renderMockup(c, posterCanvas, opts);
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png'));
}
