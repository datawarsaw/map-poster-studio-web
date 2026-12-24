// SPDX-License-Identifier: MIT
// Minimal Mapbox Vector Tile 2 reader. Only the asked-for layers are unpacked.
// Input is treated as untrusted: anything malformed throws instead of reading past the end.

const text = new TextDecoder();
const bad = (why) => { throw new Error(`malformed vector tile: ${why}`); };

class Reader {
  constructor(bytes, at = 0, end = bytes.length) { this.b = bytes; this.at = at; this.end = end; }
  varint() { // exact up to 2^53, which covers every field used here
    let n = 0, scale = 1;
    for (let i = 0; i < 10; i++) {
      if (this.at >= this.end) bad('truncated number');
      const c = this.b[this.at++];
      n += (c & 127) * scale;
      if (c < 128) return n;
      scale *= 128;
    }
    return bad('number too long');
  }
  sub() {
    const n = this.varint(), start = this.at;
    if (n > this.end - start) bad('field runs past its container');
    this.at += n;
    return new Reader(this.b, start, this.at);
  }
  string() { const s = this.sub(); return text.decode(this.b.subarray(s.at, s.end)); }
  skip(wire) {
    if (wire === 0) this.varint();
    else if (wire === 1) this.at += 8;
    else if (wire === 2) this.sub();
    else if (wire === 5) this.at += 4;
    else bad(`wire type ${wire}`);
    if (this.at > this.end) bad('truncated field');
  }
  /** Calls visit(field, wire); visit returns true when it consumed the value. */
  each(visit) {
    while (this.at < this.end) {
      const tag = this.varint(), wire = tag % 8;
      if (!visit((tag - wire) / 8, wire)) this.skip(wire);
    }
  }
}

/**
 * @param {Uint8Array} bytes  one uncompressed tile; zero bytes is a valid empty tile
 * @param {Set<string>} wanted layer names
 * @param {(layer:string, type:number, tags:object, rings:number[][], extent:number) => void} emit
 *   type 2 = lines, 3 = polygons; rings are flat [x,y,...] arrays; polygon rings are not repeated-closed
 */
export function readTile(bytes, wanted, emit) {
  const r = new Reader(bytes);
  r.each((field, wire) => {
    if (field !== 3 || wire !== 2) return false;
    readLayer(r.sub(), wanted, emit);
    return true;
  });
}

function readLayer(r, wanted, emit) {
  let name = '', extent = 4096;
  const features = [], keys = [], values = [];
  r.each((f, w) => {
    if (w === 2 && f === 1) name = r.string();
    else if (w === 2 && f === 2) features.push(r.sub());
    else if (w === 2 && f === 3) keys.push(r.string());
    else if (w === 2 && f === 4) values.push(r.sub());
    else if (w === 0 && f === 5) extent = r.varint();
    else return false;
    return true;
  });
  if (!wanted.has(name)) return;
  if (!(extent > 0)) bad('extent');
  const parsed = values.map(readValue);
  for (const feature of features) {
    let type = 0, geometry = null;
    const tags = {};
    feature.each((f, w) => {
      if (f === 2 && w === 2) {
        const t = feature.sub();
        while (t.at < t.end) {
          const k = t.varint(), v = t.varint();
          if (k >= keys.length || v >= parsed.length) bad('tag index');
          tags[keys[k]] = parsed[v];
        }
      } else if (f === 3 && w === 0) type = feature.varint();
      else if (f === 4 && w === 2) geometry = feature.sub();
      else return false;
      return true;
    });
    if (geometry && (type === 2 || type === 3)) emit(name, type, tags, readGeometry(geometry, type), extent);
  }
}

function readValue(r) {
  let v = null;
  r.each((f, w) => {
    if (f === 1 && w === 2) v = r.string();
    else if ((f === 4 || f === 5) && w === 0) v = r.varint();
    else if (f === 6 && w === 0) { const n = r.varint(); v = n % 2 ? -(n + 1) / 2 : n / 2; }
    else if (f === 7 && w === 0) v = r.varint() !== 0;
    else return false; // floats are not used by any filter here
    return true;
  });
  return v;
}

function readGeometry(r, type) {
  const rings = [], min = type === 3 ? 6 : 4;
  let x = 0, y = 0, ring = null;
  const delta = () => { const n = r.varint(); return n % 2 ? -(n + 1) / 2 : n / 2; };
  const close = () => { if (ring && ring.length >= min) rings.push(ring); ring = null; };
  while (r.at < r.end) {
    const head = r.varint(), op = head % 8;
    let count = (head - op) / 8;
    if (op === 7) { close(); continue; }
    if (op !== 1 && op !== 2) bad(`command ${op}`);
    if (count > r.end - r.at) bad('command count');
    while (count--) {
      x += delta(); y += delta();
      if (op === 1) { close(); ring = [x, y]; }
      else if (ring) ring.push(x, y);
      else bad('line without a start');
    }
  }
  close();
  return rings;
}
