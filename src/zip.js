import { inflateRawSync } from "node:zlib";

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) {
    crc ^= byte;
    for (let k = 0; k < 8; k += 1) {
      crc = (crc >>> 1) ^ (0xedb88320 & -(crc & 1));
    }
  }
  return (crc ^ 0xffffffff) >>> 0;
}

function u16(value) {
  const b = new Uint8Array(2);
  new DataView(b.buffer).setUint16(0, value, true);
  return b;
}

function u32(value) {
  const b = new Uint8Array(4);
  new DataView(b.buffer).setUint32(0, value >>> 0, true);
  return b;
}

function concat(parts) {
  const size = parts.reduce((sum, p) => sum + p.length, 0);
  const out = new Uint8Array(size);
  let offset = 0;
  for (const part of parts) {
    out.set(part, offset);
    offset += part.length;
  }
  return out;
}

function encodeText(text) {
  return new TextEncoder().encode(String(text ?? ""));
}

function sanitizeZipName(name, fallback) {
  let value = String(name || fallback || "file").replace(/\\/g, "/");
  value = value.split("/").pop() || fallback || "file";
  value = value.replace(/[\x00-\x1f<>:"|?*]/g, "_");
  return value || fallback || "file";
}

function uniqueName(name, used) {
  const clean = sanitizeZipName(name, "file");
  if (!used.has(clean)) {
    used.add(clean);
    return clean;
  }
  const dot = clean.lastIndexOf(".");
  const base = dot > 0 ? clean.slice(0, dot) : clean;
  const ext = dot > 0 ? clean.slice(dot) : "";
  let n = 2;
  while (used.has(base + "_" + n + ext)) n += 1;
  const out = base + "_" + n + ext;
  used.add(out);
  return out;
}

function makeZip(entries) {
  const localParts = [];
  const centralParts = [];
  let offset = 0;

  for (const entry of entries) {
    const nameBytes = encodeText(entry.name);
    const data = entry.data instanceof Uint8Array
      ? entry.data
      : new Uint8Array(entry.data);
    const crc = crc32(data);
    const flags = 0x0800; // UTF-8 filenames.

    const local = concat([
      u32(0x04034b50),
      u16(20),
      u16(flags),
      u16(0), // store, no compression
      u16(0),
      u16(0),
      u32(crc),
      u32(data.length),
      u32(data.length),
      u16(nameBytes.length),
      u16(0),
      nameBytes,
      data,
    ]);
    localParts.push(local);

    const central = concat([
      u32(0x02014b50),
      u16(20),
      u16(20),
      u16(flags),
      u16(0),
      u16(0),
      u16(0),
      u32(crc),
      u32(data.length),
      u32(data.length),
      u16(nameBytes.length),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      u32(0),
      u32(offset),
      nameBytes,
    ]);
    centralParts.push(central);
    offset += local.length;
  }

  const central = concat(centralParts);
  const end = concat([
    u32(0x06054b50),
    u16(0),
    u16(0),
    u16(entries.length),
    u16(entries.length),
    u32(central.length),
    u32(offset),
    u16(0),
  ]);

  return concat([...localParts, central, end]);
}

export {
  encodeText,
  sanitizeZipName,
  uniqueName,
  makeZip,
  readZipArchive,
  safeZipPath,
};


function findEndOfCentralDirectory(bytes) {
  const min = Math.max(0, bytes.length - 65557);
  for (let i = bytes.length - 22; i >= min; i -= 1) {
    if (
      bytes[i] === 0x50 &&
      bytes[i + 1] === 0x4b &&
      bytes[i + 2] === 0x05 &&
      bytes[i + 3] === 0x06
    ) {
      return i;
    }
  }
  return -1;
}

function safeZipPath(name) {
  const normalized = String(name || "").replace(/\\/g, "/");
  if (!normalized || normalized.startsWith("/") || /^[A-Za-z]:\//.test(normalized)) {
    throw new Error("Unsafe ZIP path");
  }
  const parts = normalized.split("/").filter(Boolean);
  if (parts.some((part) => part === "..")) {
    throw new Error("Unsafe ZIP path");
  }
  return parts.join("/");
}

function readZipArchive(input, {
  maxEntries = 60,
  maxUncompressedBytes = 40 * 1024 * 1024,
  maxEntryBytes = 20 * 1024 * 1024,
  maxCompressionRatio = 200,
} = {}) {
  const bytes = input instanceof Uint8Array ? input : new Uint8Array(input);
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const eocd = findEndOfCentralDirectory(bytes);
  if (eocd < 0) throw new Error("Invalid ZIP: end record not found");

  const totalEntries = view.getUint16(eocd + 10, true);
  const centralSize = view.getUint32(eocd + 12, true);
  const centralOffset = view.getUint32(eocd + 16, true);

  if (totalEntries > maxEntries) throw new Error("ZIP contains too many files");
  if (centralOffset + centralSize > bytes.length) throw new Error("Invalid ZIP directory");

  const entries = [];
  let pos = centralOffset;
  let totalUncompressed = 0;

  for (let index = 0; index < totalEntries; index += 1) {
    if (view.getUint32(pos, true) !== 0x02014b50) {
      throw new Error("Invalid ZIP central directory");
    }

    const flags = view.getUint16(pos + 8, true);
    const method = view.getUint16(pos + 10, true);
    const expectedCrc = view.getUint32(pos + 16, true);
    const compressedSize = view.getUint32(pos + 20, true);
    const uncompressedSize = view.getUint32(pos + 24, true);
    const nameLength = view.getUint16(pos + 28, true);
    const extraLength = view.getUint16(pos + 30, true);
    const commentLength = view.getUint16(pos + 32, true);
    const localOffset = view.getUint32(pos + 42, true);

    if (flags & 0x0001) throw new Error("Encrypted ZIP files are not supported");
    if (method !== 0 && method !== 8) throw new Error("Unsupported ZIP compression method");
    if (uncompressedSize > maxEntryBytes) throw new Error("ZIP entry is too large");
    if (compressedSize > 0 && uncompressedSize / compressedSize > maxCompressionRatio) {
      throw new Error("ZIP compression ratio is too high");
    }

    const nameBytes = bytes.slice(pos + 46, pos + 46 + nameLength);
    const rawName = new TextDecoder("utf-8").decode(nameBytes);
    const normalizedRawName = rawName.replace(/\\/g, "/");
    const isDirectory = normalizedRawName.endsWith("/");
    const name = safeZipPath(rawName);

    pos += 46 + nameLength + extraLength + commentLength;

    // Directory entries in ZIP archives normally have zero bytes and must
    // never become Rich Message media attachments.
    if (!name || isDirectory) continue;

    if (view.getUint32(localOffset, true) !== 0x04034b50) {
      throw new Error("Invalid ZIP local header");
    }

    const localNameLength = view.getUint16(localOffset + 26, true);
    const localExtraLength = view.getUint16(localOffset + 28, true);
    const dataStart = localOffset + 30 + localNameLength + localExtraLength;
    const dataEnd = dataStart + compressedSize;
    if (dataEnd > bytes.length) throw new Error("Invalid ZIP entry data");

    const compressed = bytes.slice(dataStart, dataEnd);
    let data;
    if (method === 0) {
      data = compressed;
    } else {
      const inflated = inflateRawSync(compressed);
      data = inflated instanceof Uint8Array ? inflated : new Uint8Array(inflated);
    }

    if (data.length !== uncompressedSize) throw new Error("ZIP size mismatch");
    if (crc32(data) !== expectedCrc) throw new Error("ZIP CRC mismatch");

    totalUncompressed += data.length;
    if (totalUncompressed > maxUncompressedBytes) {
      throw new Error("ZIP expands beyond the allowed size");
    }

    entries.push({ name, data });
  }

  return entries;
}
