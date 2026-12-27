// SPDX-License-Identifier: MIT
// PNG, PDF and SVG writers. No libraries: CompressionStream('deflate') is exactly the
// zlib stream both PNG IDAT and PDF FlateDecode expect.
import { draw, layout, canvasPen, creditOf } from './scene.js';

const enc = new TextEncoder();
const notice = (data) => `${creditOf(data).text}, https://${creditOf(data).url}`;
const breathe = () => new Promise((r) => setTimeout(r));

export function pixelSize(state, dpi) {
  const { w, h } = layout(state);
  return [Math.round((w / 25.4) * dpi), Math.round((h / 25.4) * dpi)];
}

/* ---------- PNG ---------- */

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n;
});

function chunk(name, body) {
  const out = new Uint8Array(body.length + 12), v = new DataView(out.buffer);
  v.setUint32(0, body.length);
  out.set(enc.encode(name), 4);
  out.set(body, 8);
  let c = 0xffffffff;
  for (let i = 4; i < body.length + 8; i++) c = CRC[(c ^ out[i]) & 255] ^ (c >>> 8);
  v.setUint32(body.length + 8, ~c >>> 0);
  return out;
}

/** Renders in strips, so the result never depends on the browser's canvas size limit. */
export async function makePNG(state, data, dpi, onProgress = () => {}) {
  const [W, H] = pixelSize(state, dpi), scale = dpi / 25.4, STRIP = 256;
  const canvas = document.createElement('canvas');
  canvas.width = W; canvas.height = STRIP;
  const ctx = canvas.getContext('2d', { alpha: false, willReadFrequently: true });
  if (!ctx) throw new Error('no 2D canvas');

  const zip = new CompressionStream('deflate'), writer = zip.writable.getWriter();
  const parts = [];
  const drained = (async () => {
    for (const reader = zip.readable.getReader(); ;) {
      const { done, value } = await reader.read();
      if (done) return;
      parts.push(chunk('IDAT', value));
    }
  })();

  let above = new Uint8Array(W * 3);
  for (let y = 0; y < H; y += STRIP) {
    const rows = Math.min(STRIP, H - y);
    draw({ ...canvasPen(ctx, scale, 0, y), px: 1 / scale }, state, data, { x: 0, y: y / scale, w: W / scale, h: rows / scale });
    const px = ctx.getImageData(0, 0, W, rows).data;
    const out = new Uint8Array(rows * (W * 3 + 1));
    for (let r = 0, o = 0, i = 0; r < rows; r++) {
      const row = new Uint8Array(W * 3);
      for (let x = 0; x < W * 3; x += 3, i += 4) { row[x] = px[i]; row[x + 1] = px[i + 1]; row[x + 2] = px[i + 2]; }
      out[o++] = 2; // "Up" filter
      for (let x = 0; x < row.length; x++) out[o++] = row[x] - above[x];
      above = row;
    }
    await Promise.race([writer.write(out), drained]);
    onProgress(Math.min(1, (y + rows) / H));
    await breathe();
  }
  await writer.close();
  await drained;

  const head = new DataView(new ArrayBuffer(13));
  head.setUint32(0, W); head.setUint32(4, H);
  head.setUint8(8, 8); head.setUint8(9, 2); // 8-bit RGB
  const phys = new DataView(new ArrayBuffer(9));
  const ppm = Math.round(dpi / 0.0254);
  phys.setUint32(0, ppm); phys.setUint32(4, ppm); phys.setUint8(8, 1);
  const note = enc.encode(`Copyright\0\0\0\0\0${notice(data)}`);
  return new Blob([
    new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', new Uint8Array(head.buffer)), chunk('sRGB', new Uint8Array([0])),
    chunk('pHYs', new Uint8Array(phys.buffer)), chunk('iTXt', note),
    ...parts, chunk('IEND', new Uint8Array(0)),
  ], { type: 'image/png' });
}

/* ---------- PDF ---------- */

const n = (v) => String(Math.round(v * 1000) / 1000);
const rgb = (hex) => [1, 3, 5].map((i) => n(parseInt(hex.slice(i, i + 2), 16) / 255)).join(' ');
const utf16 = (s) => `<FEFF${[...Array(s.length).keys()].map((i) => s.charCodeAt(i).toString(16).padStart(4, '0')).join('')}>`;

async function deflate(text) {
  const stream = new Blob([text]).stream().pipeThrough(new CompressionStream('deflate'));
  return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** One page, all vector: streets are strokes, lettering is outlines, so nothing needs embedding. */
export async function makePDF(state, data) {
  const { w, h } = layout(state), pt = 72 / 25.4, out = [], links = [];
  let x0 = 0, y0 = 0, open = false; // PDF forbids painting an empty path
  draw({
    eps: 0.02,
    M: (x, y) => { out.push(`${n(x)} ${n(y)} m`); x0 = x; y0 = y; open = true; },
    L: (x, y) => { out.push(`${n(x)} ${n(y)} l`); x0 = x; y0 = y; },
    Q: (a, b, x, y) => {
      out.push(`${n(x0 + (2 / 3) * (a - x0))} ${n(y0 + (2 / 3) * (b - y0))} ${n(x + (2 / 3) * (a - x))} ${n(y + (2 / 3) * (b - y))} ${n(x)} ${n(y)} c`);
      x0 = x; y0 = y;
    },
    Z: () => out.push('h'),
    fill: (c, eo) => { if (open) out.push(`${rgb(c)} rg ${eo ? 'f*' : 'f'}`); open = false; },
    stroke: (c, width) => { if (open) out.push(`${rgb(c)} RG ${n(width)} w S`); open = false; },
    clip: (r) => out.push(`q ${n(r.x)} ${n(r.y)} ${n(r.w)} ${n(r.h)} re W n`),
    unclip: () => out.push('Q'),
    link: (r, url) => links.push([r, url]),
  }, state, data);

  const body = await deflate(`${pt.toFixed(8)} 0 0 ${(-pt).toFixed(8)} 0 ${n(h * pt)} cm 1 j 1 J\n${out.join('\n')}\n`);
  const annots = links.map(([r, url]) => `<</Type/Annot/Subtype/Link/Border[0 0 0]/Rect[${n(r.x * pt)} ${n((h - r.y - r.h) * pt)} ${n((r.x + r.w) * pt)} ${n((h - r.y) * pt)}]/A<</S/URI/URI(${url})>>>>`);
  const page = `[0 0 ${n(w * pt)} ${n(h * pt)}]`;
  const objects = [
    ['<</Type/Catalog/Pages 2 0 R/ViewerPreferences<</PrintScaling/None/DisplayDocTitle true>>>>'],
    ['<</Type/Pages/Kids[3 0 R]/Count 1>>'],
    [`<</Type/Page/Parent 2 0 R/MediaBox${page}/TrimBox${page}/Resources<<>>/Contents 4 0 R/Annots[${annots.join('')}]>>`],
    [`<</Length ${body.length}/Filter/FlateDecode>>\nstream\n`, body, '\nendstream'],
    [`<</Title${utf16(state.title || 'Map poster')}/Subject${utf16(notice(data))}/Creator${utf16('Cartographication by Warsaw Digital Studio')}>>`],
  ];
  const chunks = [], offsets = [];
  let size = 0;
  const put = (p) => { const b = typeof p === 'string' ? enc.encode(p) : p; chunks.push(b); size += b.length; };
  put('%PDF-1.6\n%');
  put(new Uint8Array([0xe2, 0xe3, 0xcf, 0xd3, 10]));
  objects.forEach((o, i) => { offsets.push(size); put(`${i + 1} 0 obj\n`); o.forEach(put); put('\nendobj\n'); });
  const xref = size;
  put(`xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${offsets.map((o) => `${String(o).padStart(10, '0')} 00000 n \n`).join('')}`);
  put(`trailer\n<</Size ${objects.length + 1}/Root 1 0 R/Info 5 0 R>>\nstartxref\n${xref}\n%%EOF\n`);
  return new Blob(chunks, { type: 'application/pdf' });
}

/* ---------- SVG, for the browser's own print dialog and as a file ---------- */

/** Text safe to put in XML: escaped, and without characters XML does not allow. */
const xml = (s) => s.replace(/[^\t\n\r\u0020-\uD7FF\uE000-\uFFFD\u{10000}-\u{10FFFF}]/gu, '').replace(/[&<>"]/g, (c) => `&#${c.charCodeAt(0)};`);

export const makeSVGFile = (state, data) => new Blob([makeSVG(state, data, true)], { type: 'image/svg+xml' });

/** file: also carry the title, the map credit and its links, and clip in the way drawing programs understand. */
export function makeSVG(state, data, file = false) {
  const { w, h } = layout(state), out = [], links = [];
  let d = [];
  const emit = (attrs) => { if (d.length) out.push(`<path d="${d.join('')}" ${attrs}/>`); d = []; };
  draw({
    eps: 0.03,
    M: (x, y) => d.push(`M${n(x)} ${n(y)}`),
    L: (x, y) => d.push(`L${n(x)} ${n(y)}`),
    Q: (a, b, x, y) => d.push(`Q${n(a)} ${n(b)} ${n(x)} ${n(y)}`),
    Z: () => d.push('Z'),
    fill: (c, eo) => emit(`fill="${c}"${eo ? ' fill-rule="evenodd"' : ''}`),
    stroke: (c, width) => emit(`fill="none" stroke="${c}" stroke-width="${n(width)}"`),
    clip: (r) => out.push(file ? `<clipPath id="map"><rect x="${n(r.x)}" y="${n(r.y)}" width="${n(r.w)}" height="${n(r.h)}"/></clipPath><g clip-path="url(#map)">` : `<svg x="${n(r.x)}" y="${n(r.y)}" width="${n(r.w)}" height="${n(r.h)}" viewBox="${n(r.x)} ${n(r.y)} ${n(r.w)} ${n(r.h)}">`),
    unclip: () => out.push(file ? '</g>' : '</svg>'),
    ...(file && { link: (r, url) => links.push(`<a href="${xml(url)}"><rect x="${n(r.x)}" y="${n(r.y)}" width="${n(r.w)}" height="${n(r.h)}" fill="none" pointer-events="all"/></a>`) }),
  }, state, data);
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}mm" height="${h}mm" stroke-linecap="round" stroke-linejoin="round">${file ? `<title>${xml(state.title || 'Map poster')}</title><desc>${xml(notice(data))}</desc>` : ''}${out.join('')}${links.join('')}</svg>`;
}
