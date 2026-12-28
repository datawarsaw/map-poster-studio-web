// SPDX-License-Identifier: MIT
// Pure-JS ZIP STORE writer (backwards-compatible with Collections) plus safe bounded
// STORE/DEFLATE reader with CRC-32 and path-traversal validation for My Studio backups.
const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  for (let j = 0; j < 8; j++) n = (n >>> 1) ^ ((n & 1) ? 0xedb88320 : 0);
  return n;
});

export function crc32(bytes) {
  let crc = -1;
  for (const byte of bytes) crc = (crc >>> 8) ^ CRC[(crc ^ byte) & 255];
  return (~crc) >>> 0;
}

export async function archive(files) {
  const local = [], central = [];
  let offset = 0;
  const u16 = (n) => [n & 255, (n >>> 8) & 255], u32 = (n) => [...u16(n), ...u16(n >>> 16)];
  for (const [name, blob] of files) {
    const path = new TextEncoder().encode(name);
    const bytes = new Uint8Array(await blob.arrayBuffer());
    const sum = crc32(bytes);
    const meta = [20, 0, 0, 8, 0, 0, 0, 0, 33, 0, ...u32(sum), ...u32(bytes.length), ...u32(bytes.length), ...u16(path.length), 0, 0];
    const head = new Uint8Array([80, 75, 3, 4, ...meta, ...path]);
    local.push(head, bytes);
    central.push(new Uint8Array([80, 75, 1, 2, 20, 0, ...meta, ...Array(10).fill(0), ...u32(offset), ...path]));
    offset += head.length + bytes.length;
  }
  const end = new Uint8Array([80, 75, 5, 6, 0, 0, 0, 0, ...u16(files.length), ...u16(files.length), ...u32(central.reduce((n, a) => n + a.length, 0)), ...u32(offset), 0, 0]);
  return new Blob([...local, ...central, end], { type: 'application/zip' });
}

export class ZipError extends Error { name = 'ZipError'; }

const isSafeEntryPath = (name) => {
  if (!name || typeof name !== 'string' || name.length > 260) return false;
  if (name.startsWith('/') || name.startsWith('\\') || /^[a-zA-Z]:/.test(name)) return false;
  if (name.includes('\0') || name.includes('\\')) return false;
  return !name.split('/').some((seg) => seg === '..');
};

async function inflateRaw(bytes, maxBytes) {
  if (typeof DecompressionStream !== 'function') throw new ZipError('Compressed ZIP entries are not supported in this browser.');
  const ds = new DecompressionStream('deflate-raw');
  const writer = ds.writable.getWriter();
  writer.write(bytes).catch(() => {});
  writer.close().catch(() => {});
  const reader = ds.readable.getReader();
  const chunks = [];
  let total = 0;
  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) { reader.cancel().catch(() => {}); throw new ZipError('ZIP entry exceeds allowed uncompressed size.'); }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let pos = 0;
  for (const c of chunks) { out.set(c, pos); pos += c.byteLength; }
  return out;
}

/**
 * Safely read a ZIP archive into a Map<path, Uint8Array>.
 * Enforces entry count, per-entry and total uncompressed size, path safety and CRC-32.
 */
export async function readZip(input, {
  maxEntries = 1000,
  maxEntryBytes = 10 * 1024 * 1024,
  maxTotalBytes = 50 * 1024 * 1024,
} = {}) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  if (bytes.byteLength < 22) throw new ZipError('The file is not a valid ZIP archive.');
  const dv = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);

  // Locate End of Central Directory (EOCD)
  const minPos = Math.max(0, bytes.byteLength - 65557);
  let eocd = -1;
  for (let i = bytes.byteLength - 22; i >= minPos; i--) {
    if (dv.getUint32(i, true) === 0x06054b50) { eocd = i; break; }
  }
  if (eocd < 0) throw new ZipError('ZIP directory not found (corrupted or unsupported archive).');

  const count = dv.getUint16(eocd + 10, true);
  const cdSize = dv.getUint32(eocd + 12, true);
  const cdOffset = dv.getUint32(eocd + 16, true);
  if (count > maxEntries) throw new ZipError(`ZIP contains too many files (${count} > ${maxEntries}).`);
  if (cdOffset + cdSize > bytes.byteLength) throw new ZipError('ZIP central directory is truncated.');

  const out = new Map();
  const td = new TextDecoder('utf-8');
  let pos = cdOffset;
  let totalUncomp = 0;

  for (let i = 0; i < count; i++) {
    if (pos + 46 > bytes.byteLength || dv.getUint32(pos, true) !== 0x02014b50) {
      throw new ZipError('ZIP central directory entry is damaged.');
    }
    const flags = dv.getUint16(pos + 8, true);
    const method = dv.getUint16(pos + 10, true);
    const expectedCrc = dv.getUint32(pos + 16, true);
    const compSize = dv.getUint32(pos + 20, true);
    const uncompSize = dv.getUint32(pos + 24, true);
    const nameLen = dv.getUint16(pos + 28, true);
    const extraLen = dv.getUint16(pos + 30, true);
    const commentLen = dv.getUint16(pos + 32, true);
    const localOff = dv.getUint32(pos + 42, true);
    const name = td.decode(bytes.subarray(pos + 46, pos + 46 + nameLen));
    pos += 46 + nameLen + extraLen + commentLen;

    if (flags & 1) throw new ZipError('Encrypted ZIP archives are not supported.');
    if (name.endsWith('/')) continue;
    if (!isSafeEntryPath(name)) throw new ZipError(`Unsafe path inside ZIP: ${name}`);
    if (uncompSize > maxEntryBytes) throw new ZipError(`File too large in ZIP: ${name}`);
    totalUncomp += uncompSize;
    if (totalUncomp > maxTotalBytes) throw new ZipError('ZIP total uncompressed size exceeds safety limit.');

    if (localOff + 30 > bytes.byteLength || dv.getUint32(localOff, true) !== 0x04034b50) {
      throw new ZipError(`Damaged ZIP entry header: ${name}`);
    }
    const lNameLen = dv.getUint16(localOff + 26, true);
    const lExtraLen = dv.getUint16(localOff + 28, true);
    const dataStart = localOff + 30 + lNameLen + lExtraLen;
    if (dataStart + compSize > bytes.byteLength) throw new ZipError(`Truncated ZIP entry data: ${name}`);
    const raw = bytes.subarray(dataStart, dataStart + compSize);

    let data;
    if (method === 0) {
      data = raw.slice();
    } else if (method === 8) {
      data = await inflateRaw(raw, maxEntryBytes);
    } else {
      throw new ZipError(`Unsupported ZIP compression method (${method}) for ${name}.`);
    }
    if (crc32(data) !== expectedCrc) throw new ZipError(`CRC mismatch (damaged file): ${name}`);
    out.set(name, data);
  }
  return out;
}
