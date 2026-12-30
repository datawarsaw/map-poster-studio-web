// SPDX-License-Identifier: MIT
// P9 + P10 Poster Mockups: 3 photorealistic local WebP rooms (Unsplash License, zero hotlinking)
// plus 4 procedural rooms, 1/2/3-poster gallery walls with mixed portrait/landscape aspect ratios,
// and true direct-rendered UHD 3840×2160 PNG export (no upscaling of preview).

export const PRINT_SIZES = {
  poster: { label: 'As the poster' }, // its own width and height
  a5: { label: 'A5 · 148 × 210 mm', w: 148, h: 210 },
  a4: { label: 'A4 · 210 × 297 mm', w: 210, h: 297 },
  a3: { label: 'A3 · 297 × 420 mm', w: 297, h: 420 },
  a2: { label: 'A2 · 420 × 594 mm', w: 420, h: 594 },
  a1: { label: 'A1 · 594 × 841 mm', w: 594, h: 841 },
};

export const DEFAULT_CUSTOM_ZONE = { x: 0.14, y: 0.10, w: 0.72, h: 0.70 };

/** Clamp a normalized custom wall zone so posters always stay safely inside the frame. */
export function clampCustomZone(z = DEFAULT_CUSTOM_ZONE) {
  const w = Math.max(0.18, Math.min(0.92, Number(z.w) || DEFAULT_CUSTOM_ZONE.w));
  const h = Math.max(0.18, Math.min(0.88, Number(z.h) || DEFAULT_CUSTOM_ZONE.h));
  const x = Math.max(0.04, Math.min(0.96 - w, Number.isFinite(Number(z.x)) ? Number(z.x) : DEFAULT_CUSTOM_ZONE.x));
  const y = Math.max(0.04, Math.min(0.96 - h, Number.isFinite(Number(z.y)) ? Number(z.y) : DEFAULT_CUSTOM_ZONE.y));
  return { x, y, w, h };
}

/** Check whether a raster image meets the target export slot/background pixel dimensions. */
export function checkImageResolution(srcW, srcH, targetW, targetH, label = 'Image') {
  if (!srcW || !srcH || !targetW || !targetH) return { lowRes: false, warning: '' };
  const ratioW = srcW / targetW, ratioH = srcH / targetH;
  if (ratioW < 0.85 || ratioH < 0.85) {
    return {
      lowRes: true,
      warning: `${label} is ${Math.round(srcW)}×${Math.round(srcH)} px (below target ${Math.round(targetW)}×${Math.round(targetH)} px); it may look soft in UHD export.`,
    };
  }
  return { lowRes: false, warning: '' };
}

export const ROOMS = {
  photo_plaster: {
    name: 'Sunlit Plaster',
    photo: 'mockups/room-plaster.webp',
    // Safe straight-on wall region (normalized 0..1 of 16:9 image)
    zone: { x: 0.14, y: 0.10, w: 0.72, h: 0.76 },
    shadow: 'rgba(42, 24, 10, 0.28)', ambient: 'rgba(42, 24, 10, 0.14)',
    shadowDir: [1, 0.75], guide: 'rgba(42, 28, 18, 0.58)',
    wallScaleMm: 2200, dark: false, isPhoto: true,
  },
  photo_museum: {
    name: 'Concrete Museum',
    photo: 'mockups/room-museum.webp',
    // Central flat gallery wall panel, strictly clear of doorway and floor
    zone: { x: 0.56, y: 0.26, w: 0.305, h: 0.49 },
    shadow: 'rgba(18, 20, 22, 0.26)', ambient: 'rgba(18, 20, 22, 0.12)',
    shadowDir: [0.65, 0.9], guide: 'rgba(30, 32, 34, 0.55)',
    wallScaleMm: 4600, dark: false, isPhoto: true,
  },
  photo_clay: {
    name: 'Dark Clay Studio',
    photo: 'mockups/room-clay.webp',
    // Dark clay wall strictly inside recessed alcove, above the wooden bench and ceramic vessels
    zone: { x: 0.325, y: 0.11, w: 0.35, h: 0.49 },
    shadow: 'rgba(0, 0, 0, 0.55)', ambient: 'rgba(0, 0, 0, 0.30)',
    shadowDir: [0.5, 0.85], guide: 'rgba(240, 232, 218, 0.58)',
    wallScaleMm: 2900, dark: true, isPhoto: true,
  },
  gallery: {
    name: 'Warm Gallery',
    wallTop: '#EDE7DC', wallBot: '#DFD7C8',
    baseboard: '#C9C0B0', floorTop: '#BFA789', floorBot: '#9B8265',
    prop: '#D5CCC0', propAccent: '#7C6A58',
    shadow: 'rgba(34, 26, 18, 0.24)', ambient: 'rgba(34, 26, 18, 0.11)',
    light: 'rgba(255, 249, 232, 0.32)', guide: 'rgba(40, 34, 28, 0.55)',
    shadowDir: [0.75, 1], wallScaleMm: 2100, dark: false,
  },
  nordic: {
    name: 'Nordic Studio',
    wallTop: '#E2E7E3', wallBot: '#D0D8D3',
    baseboard: '#ECEFEA', floorTop: '#CEBEA8', floorBot: '#B3A189',
    prop: '#E5E1D8', propAccent: '#63756B',
    shadow: 'rgba(25, 36, 32, 0.20)', ambient: 'rgba(25, 36, 32, 0.09)',
    light: 'rgba(255, 255, 255, 0.30)', guide: 'rgba(30, 44, 38, 0.55)',
    shadowDir: [0.75, 1], wallScaleMm: 2100, dark: false,
  },
  study: {
    name: 'Dark Study',
    wallTop: '#2E3136', wallBot: '#1E2024',
    baseboard: '#17181B', floorTop: '#3A2E25', floorBot: '#241C16',
    prop: '#46382E', propAccent: '#A68863',
    shadow: 'rgba(0, 0, 0, 0.52)', ambient: 'rgba(0, 0, 0, 0.30)',
    light: 'rgba(255, 232, 190, 0.16)', guide: 'rgba(240, 234, 222, 0.55)',
    shadowDir: [0.2, 1], wallScaleMm: 2100, dark: true,
  },
  atelier: {
    name: 'Sunlit Atelier',
    wallTop: '#DFCCB8', wallBot: '#CCAFA0',
    baseboard: '#B89E89', floorTop: '#9F8066', floorBot: '#7B604A',
    prop: '#8B6850', propAccent: '#E7DACB',
    shadow: 'rgba(54, 28, 16, 0.26)', ambient: 'rgba(54, 28, 16, 0.12)',
    light: 'rgba(255, 240, 210, 0.28)', guide: 'rgba(58, 32, 20, 0.55)',
    shadowDir: [0.85, 1], wallScaleMm: 2100, dark: false,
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

/**
 * Pure layout math for 1, 2, or 3 posters inside a wall zone (supports mixed portrait & landscape).
 * Every outer framed rectangle stays strictly inside `zone` with zero overlap.
 */
export function computeWallSlots(zone, ratios, { frameRatio = 0.04, gapRatio = 0.09 } = {}) {
  const count = Math.max(1, Math.min(3, ratios.length));
  const clean = ratios.slice(0, count).map((r) => (Number.isFinite(r) && r > 0.2 && r < 5 ? r : 297 / 420));
  // Common inner height H = 1 unit: each item outer width = (r + 2*f), outer height = (1 + 2*f)
  const unitW = clean.reduce((s, r) => s + r + 2 * frameRatio, 0) + (count - 1) * gapRatio;
  const unitH = 1 + 2 * frameRatio;
  const h = Math.min(zone.w / unitW, zone.h / unitH);
  const totalW = unitW * h;
  const totalH = unitH * h;
  const fw = frameRatio * h;
  const gap = gapRatio * h;
  let x = zone.x + (zone.w - totalW) / 2;
  const oy = zone.y + (zone.h - totalH) / 2;

  return clean.map((ratio) => {
    const pw = ratio * h;
    const ow = pw + 2 * fw;
    const oh = h + 2 * fw;
    const slot = { ox: x, oy, ow, oh, px: x + fw, py: oy + fw, pw, ph: h, fw };
    x += ow + gap;
    return slot;
  });
}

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

function paintProps(ctx, W, H, floorY, pxPerMm, room) {
  const consoleW = 1280 * pxPerMm;
  const consoleH = 260 * pxPerMm;
  const cx = (W - consoleW) / 2;
  const cy = floorY - consoleH + 14 * pxPerMm;

  const fg = ctx.createLinearGradient(0, floorY, 0, H);
  fg.addColorStop(0, room.floorTop);
  fg.addColorStop(1, room.floorBot);
  ctx.fillStyle = fg;
  ctx.fillRect(0, floorY, W, H - floorY);

  ctx.strokeStyle = room.dark ? 'rgba(0,0,0,0.28)' : 'rgba(60,42,24,0.12)';
  ctx.lineWidth = Math.max(1, pxPerMm * 1.6);
  for (let i = 1; i <= 3; i++) {
    const py = floorY + ((H - floorY) * i) / 4;
    ctx.beginPath(); ctx.moveTo(0, py); ctx.lineTo(W, py); ctx.stroke();
  }

  const bbH = 68 * pxPerMm;
  ctx.fillStyle = room.baseboard;
  ctx.fillRect(0, floorY - bbH, W, bbH);
  ctx.fillStyle = room.ambient;
  ctx.fillRect(0, floorY - bbH, W, Math.max(1.5, 4 * pxPerMm));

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

  const vx = cx + 120 * pxPerMm, vy = cy, vw = 56 * pxPerMm, vh = 148 * pxPerMm;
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

  const bx = cx + consoleW - 220 * pxPerMm;
  ctx.fillStyle = room.dark ? '#5D564E' : '#CFC7BA';
  ctx.fillRect(bx, vy - 26 * pxPerMm, 160 * pxPerMm, 26 * pxPerMm);
  ctx.fillStyle = room.dark ? '#7D6A56' : '#E7E1D7';
  ctx.fillRect(bx + 12 * pxPerMm, vy - 46 * pxPerMm, 136 * pxPerMm, 20 * pxPerMm);
  ctx.restore();
}

function paintFramedArt(ctx, slot, frame, room, drawArt) {
  const { ox, oy, ow, oh, px, py, pw, ph, fw } = slot;
  const [dx, dy] = room.shadowDir || [0.75, 1];
  const scale = Math.max(0.5, ow / 300);

  // Layered directional + ambient shadows
  ctx.save();
  ctx.shadowColor = room.shadow;
  ctx.shadowBlur = 22 * scale;
  ctx.shadowOffsetX = 11 * scale * dx;
  ctx.shadowOffsetY = 14 * scale * dy;
  ctx.fillStyle = frame.face || '#FFFFFF';
  ctx.fillRect(ox, oy, ow, oh);
  ctx.restore();

  ctx.save();
  ctx.shadowColor = room.ambient;
  ctx.shadowBlur = 8 * scale;
  ctx.shadowOffsetX = 0;
  ctx.shadowOffsetY = 4 * scale;
  ctx.fillStyle = frame.face || '#FFFFFF';
  ctx.fillRect(ox, oy, ow, oh);
  ctx.restore();

  if (fw > 0) {
    const fg = ctx.createLinearGradient(ox, oy, ox + ow, oy + oh);
    fg.addColorStop(0, frame.edge);
    fg.addColorStop(0.5, frame.face);
    fg.addColorStop(1, frame.lip);
    ctx.fillStyle = fg;
    ctx.fillRect(ox, oy, ow, oh);
    const lip = Math.max(1.5, fw * 0.18);
    ctx.fillStyle = frame.lip;
    ctx.fillRect(ox + fw - lip, oy + fw - lip, pw + lip * 2, ph + lip * 2);
  }

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(px, py, pw, ph);
  ctx.save();
  try {
    ctx.beginPath();
    ctx.rect(px, py, pw, ph);
    ctx.clip();
    drawArt(ctx, px, py, pw, ph);
    if (fw > 0) {
      const sheen = ctx.createLinearGradient(px, py, px + pw * 0.75, py + ph * 0.75);
      sheen.addColorStop(0, 'rgba(255,255,255,0.08)');
      sheen.addColorStop(0.32, 'rgba(255,255,255,0.015)');
      sheen.addColorStop(0.5, 'rgba(255,255,255,0)');
      ctx.fillStyle = sheen;
      ctx.fillRect(px, py, pw, ph);
    }
  } finally {
    ctx.restore();
  }
}

/** Draw cover-fitted image without distortion onto target rectangle. */
function drawCover(ctx, img, W, H) {
  const ir = img.width / img.height, cr = W / H;
  let sw = img.width, sh = img.height, sx = 0, sy = 0;
  if (ir > cr) { sw = img.height * cr; sx = (img.width - sw) / 2; }
  else { sh = img.width / cr; sy = (img.height - sh) / 2; }
  ctx.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
}

/**
 * Render a 1, 2, or 3 poster mockup on a canvas (works identically for preview and true 4K UHD 3840×2160 export).
 * Each item in `artworks`: { ratio, draw(ctx, x, y, w, h) }.
 */
export function renderWallMockup(canvas, artworks, {
  roomId = 'photo_plaster',
  roomImage = null,
  customZone = null,
  frameId = 'black',
  sizeId = 'a3',
  paper = null,
  landscape = false,
  compare = false,
} = {}) {
  const isCustom = roomId === 'custom' && Boolean(roomImage);
  const room = isCustom
    ? {
        name: 'Custom Wall',
        zone: clampCustomZone(customZone || DEFAULT_CUSTOM_ZONE),
        shadow: 'rgba(20, 18, 16, 0.30)', ambient: 'rgba(20, 18, 16, 0.14)',
        shadowDir: [0.75, 0.9], guide: 'rgba(30, 30, 30, 0.55)',
        wallScaleMm: 2400, dark: false, isPhoto: true,
      }
    : (ROOMS[roomId] || ROOMS.photo_plaster);
  const frame = FRAMES[frameId] || FRAMES.black;
  // paper: the poster's own portrait size in mm, for 'poster'
  const sz = sizeId === 'poster' && paper ? { w: Math.min(...paper), h: Math.max(...paper) } : PRINT_SIZES[sizeId]?.w ? PRINT_SIZES[sizeId] : PRINT_SIZES.a3;
  const W = canvas.width, H = canvas.height;
  const ctx = canvas.getContext('2d', { alpha: false });
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';

  const pxPerMm = W / room.wallScaleMm;
  const floorY = H * 0.855;

  // 1. Background: photorealistic image OR procedural architectural wall
  if (room.isPhoto && roomImage) {
    drawCover(ctx, roomImage, W, H);
  } else {
    const wg = ctx.createLinearGradient(0, 0, 0, floorY);
    wg.addColorStop(0, room.wallTop || '#EDE7DC');
    wg.addColorStop(1, room.wallBot || '#DFD7C8');
    ctx.fillStyle = wg;
    ctx.fillRect(0, 0, W, floorY);
    paintWallTexture(ctx, W, floorY, room.dark);

    ctx.save();
    if (roomId === 'study') {
      const spot = ctx.createRadialGradient(W * 0.5, H * 0.22, W * 0.04, W * 0.5, H * 0.42, W * 0.56);
      spot.addColorStop(0, room.light || 'rgba(255,232,190,0.16)');
      spot.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = spot;
      ctx.fillRect(0, 0, W, floorY);
    } else {
      const beam = ctx.createLinearGradient(0, 0, W * 0.85, floorY * 0.9);
      beam.addColorStop(0, room.light || 'rgba(255,255,255,0.28)');
      beam.addColorStop(0.55, 'rgba(255,255,255,0)');
      ctx.fillStyle = beam;
      ctx.beginPath();
      ctx.moveTo(0, 0); ctx.lineTo(W * 0.52, 0); ctx.lineTo(W * 0.92, floorY); ctx.lineTo(W * 0.16, floorY);
      ctx.closePath(); ctx.fill();
    }
    ctx.restore();
    paintProps(ctx, W, H, floorY, pxPerMm, room);
  }

  const list = artworks.length ? artworks : [{ ratio: landscape ? 420 / 297 : 297 / 420, draw: () => {} }];
  let slots;

  // Single poster in procedural room preserves exact P9 true-to-scale A4/A3/A2/A1 math & comparison overlay
  if (list.length === 1 && !room.isPhoto) {
    const pwMm = landscape ? sz.h : sz.w;
    const phMm = landscape ? sz.w : sz.h;
    const pw = pwMm * pxPerMm, ph = phMm * pxPerMm, fw = frame.widthMm * pxPerMm;
    const cx = W / 2, cy = H * 0.415;
    if (compare) {
      ctx.save();
      ctx.setLineDash([Math.max(4, 10 * pxPerMm), Math.max(3, 7 * pxPerMm)]);
      ctx.lineWidth = Math.max(1.2, 2.2 * pxPerMm);
      ctx.strokeStyle = room.guide; ctx.fillStyle = room.guide;
      ctx.font = `600 ${Math.round(Math.max(10, 26 * pxPerMm))}px sans-serif`;
      ctx.textAlign = 'right';
      for (const [k, dim] of Object.entries(PRINT_SIZES).filter(([, d]) => d.w)) {
        const gw = (landscape ? dim.h : dim.w) * pxPerMm;
        const gh = (landscape ? dim.w : dim.h) * pxPerMm;
        const gx = cx - gw / 2, gy = cy - gh / 2;
        if (k !== sizeId) { ctx.strokeRect(gx, gy, gw, gh); ctx.fillText(k.toUpperCase(), gx + gw - 8 * pxPerMm, gy + 30 * pxPerMm); }
      }
      ctx.restore();
    }
    slots = [{ ox: cx - pw / 2 - fw, oy: cy - ph / 2 - fw, ow: pw + 2 * fw, oh: ph + 2 * fw, px: cx - pw / 2, py: cy - ph / 2, pw, ph, fw }];
  } else {
    const z = room.zone || { x: 0.14, y: 0.10, w: 0.72, h: 0.60 };
    const zone = { x: z.x * W, y: z.y * H, w: z.w * W, h: z.h * H };
    const frameRatio = frame.widthMm ? (room.isPhoto ? 0.042 : 0.048) : 0;
    slots = computeWallSlots(zone, list.map((a) => a.ratio), { frameRatio, gapRatio: 0.085 });
  }

  for (let i = 0; i < list.length; i++) {
    paintFramedArt(ctx, slots[i], frame, room, list[i].draw);
  }

  // Subtle corner caption
  ctx.save();
  ctx.fillStyle = room.dark ? 'rgba(244,238,228,0.74)' : 'rgba(28,24,20,0.62)';
  ctx.font = `500 ${Math.round(Math.max(11, W * 0.0115))}px sans-serif`;
  ctx.textAlign = 'right';
  const countTxt = list.length === 1 ? `${sizeId === 'poster' ? `${landscape ? sz.h : sz.w} × ${landscape ? sz.w : sz.h} mm` : sizeId.toUpperCase()} (${landscape ? 'landscape' : 'portrait'})` : `${list.length}-poster gallery wall`;
  ctx.fillText(`${room.name} · ${frame.name} · ${countTxt}`, W - Math.round(W * 0.02), H - Math.round(H * 0.02));
  ctx.restore();
}

/** Backwards-compatible P9 wrapper. */
export function renderMockup(canvas, posterCanvas, opts = {}) {
  const ratio = posterCanvas ? posterCanvas.width / posterCanvas.height : (opts.landscape ? 420 / 297 : 297 / 420);
  renderWallMockup(canvas, [{
    ratio,
    draw: (ctx, x, y, w, h) => {
      if (posterCanvas) ctx.drawImage(posterCanvas, x, y, w, h);
    },
  }], opts);
}

/** Export PNG rendered directly at the target resolution (default 3840×2160 UHD). */
export async function exportMockupPNG(posterCanvasOrArtworks, opts = {}, { width = 3840, height = 2160 } = {}) {
  const c = document.createElement('canvas');
  c.width = width;
  c.height = height;
  if (Array.isArray(posterCanvasOrArtworks)) {
    renderWallMockup(c, posterCanvasOrArtworks, opts);
  } else {
    renderMockup(c, posterCanvasOrArtworks, opts);
  }
  return new Promise((resolve, reject) => c.toBlob((b) => (b ? resolve(b) : reject(new Error('PNG export failed'))), 'image/png'));
}
