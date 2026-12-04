import JSZip from "jszip";

import { WORKBOOK_LIMITS } from "../domain/limits.js";

export type WorkbookParts = Map<string, Uint8Array<ArrayBuffer>>;
interface ZipEntry {
  size: number;
  crc: number;
  offset: number;
  compressed: number;
  method: number;
}

function zipDirectory(bytes: Uint8Array): Map<string, ZipEntry> {
  if (bytes.byteLength < 22 || bytes.byteLength > WORKBOOK_LIMITS.bytes)
    throw new Error("SPREADSHEET_PACKAGE_LIMIT");
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let end = bytes.byteLength - 22;
  const minimum = Math.max(0, bytes.length - 65557);
  while (end >= minimum && view.getUint32(end, true) !== 0x06054b50) end--;
  if (
    end < minimum ||
    end + 22 + view.getUint16(end + 20, true) !== bytes.length
  )
    throw new Error("SPREADSHEET_PACKAGE_INVALID");
  const count = view.getUint16(end + 10, true);
  if (
    !count ||
    count > WORKBOOK_LIMITS.entries ||
    view.getUint16(end + 4, true) ||
    view.getUint16(end + 6, true) ||
    count !== view.getUint16(end + 8, true)
  )
    throw new Error("SPREADSHEET_PACKAGE_LIMIT");
  let offset = view.getUint32(end + 16, true);
  const directoryEnd = offset + view.getUint32(end + 12, true);
  if (directoryEnd !== end) throw new Error("SPREADSHEET_PACKAGE_INVALID");
  let expanded = 0;
  const entries = new Map<string, ZipEntry>();
  for (let index = 0; index < count; index++) {
    if (offset + 46 > end || view.getUint32(offset, true) !== 0x02014b50)
      throw new Error("SPREADSHEET_PACKAGE_INVALID");
    const length = view.getUint16(offset + 28, true);
    const extra = view.getUint16(offset + 30, true);
    const comment = view.getUint16(offset + 32, true);
    if (offset + 46 + length + extra + comment > end)
      throw new Error("SPREADSHEET_PACKAGE_INVALID");
    const name = new TextDecoder().decode(
      bytes.subarray(offset + 46, offset + 46 + length),
    );
    const size = view.getUint32(offset + 24, true);
    expanded += size;
    if (
      size > WORKBOOK_LIMITS.partBytes ||
      expanded > WORKBOOK_LIMITS.expandedBytes ||
      view.getUint16(offset + 8, true) & 1
    )
      throw new Error("SPREADSHEET_PACKAGE_LIMIT");
    if (
      entries.has(name) ||
      name.startsWith("/") ||
      name.includes("\\") ||
      name.includes("\0") ||
      name.split("/").includes("..") ||
      /(?:vbaProject|activeX|embeddings|externalLinks)/i.test(name)
    )
      throw new Error("SPREADSHEET_FEATURE_UNSUPPORTED");
    const method = view.getUint16(offset + 10, true);
    if (method !== 0 && method !== 8)
      throw new Error("SPREADSHEET_PACKAGE_UNSUPPORTED");
    entries.set(name, {
      size,
      crc: view.getUint32(offset + 16, true),
      offset: view.getUint32(offset + 42, true),
      compressed: view.getUint32(offset + 20, true),
      method,
    });
    offset += 46 + length + extra + comment;
  }
  if (offset !== directoryEnd) throw new Error("SPREADSHEET_PACKAGE_INVALID");
  return entries;
}

const crcTable = Array.from({ length: 256 }, (_, index) => {
  let value = index;
  for (let bit = 0; bit < 8; bit++)
    value = value & 1 ? 0xedb88320 ^ (value >>> 1) : value >>> 1;
  return value >>> 0;
});

async function boundedEntry(
  bytes: Uint8Array<ArrayBuffer>,
  descriptor: ZipEntry,
  remaining: number,
): Promise<Uint8Array<ArrayBuffer>> {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  const offset = descriptor.offset;
  if (
    offset + 30 > bytes.length ||
    view.getUint32(offset, true) !== 0x04034b50 ||
    view.getUint16(offset + 8, true) !== descriptor.method
  )
    throw new Error("SPREADSHEET_PACKAGE_INVALID");
  const start =
    offset +
    30 +
    view.getUint16(offset + 26, true) +
    view.getUint16(offset + 28, true);
  if (start + descriptor.compressed > bytes.length)
    throw new Error("SPREADSHEET_PACKAGE_INVALID");
  const source = new ReadableStream<Uint8Array<ArrayBuffer>>({
    start(controller) {
      controller.enqueue(bytes.subarray(start, start + descriptor.compressed));
      controller.close();
    },
  });
  const stream =
    descriptor.method === 8
      ? source.pipeThrough(new DecompressionStream("deflate-raw"))
      : source;
  const reader = stream.getReader();
  let length = 0;
  let crc = 0xffffffff;
  const chunks: Uint8Array[] = [];
  try {
    while (true) {
      const { value, done } = await reader.read();
      if (done) break;
      length += value.length;
      if (
        length > descriptor.size ||
        length > WORKBOOK_LIMITS.partBytes ||
        length > remaining
      )
        throw new Error("SPREADSHEET_PACKAGE_LIMIT");
      for (const byte of value)
        crc = crcTable[(crc ^ byte) & 0xff] ^ (crc >>> 8);
      chunks.push(value);
    }
    if (
      length !== descriptor.size ||
      (crc ^ 0xffffffff) >>> 0 !== descriptor.crc
    )
      throw new Error("SPREADSHEET_PACKAGE_INVALID");
    const result = new Uint8Array(length);
    let position = 0;
    for (const chunk of chunks) {
      result.set(chunk, position);
      position += chunk.length;
    }
    return result;
  } finally {
    await reader.cancel();
  }
}

export async function readWorkbookParts(
  bytes: Uint8Array<ArrayBuffer>,
): Promise<WorkbookParts> {
  const directory = zipDirectory(bytes);
  const parts: WorkbookParts = new Map();
  let expanded = 0;
  for (const [name, descriptor] of directory) {
    if (name.endsWith("/")) continue;
    const content = await boundedEntry(
      bytes,
      descriptor,
      WORKBOOK_LIMITS.expandedBytes - expanded,
    );
    expanded += content.length;
    parts.set(name, content);
  }
  for (const name of [
    "[Content_Types].xml",
    "xl/workbook.xml",
    "xl/_rels/workbook.xml.rels",
  ])
    if (!parts.has(name)) throw new Error("SPREADSHEET_PACKAGE_INVALID");
  return parts;
}

export async function writeWorkbookParts(
  parts: WorkbookParts,
): Promise<Uint8Array<ArrayBuffer>> {
  const zip = new JSZip();
  for (const [name, bytes] of parts)
    zip.file(name, Uint8Array.from(bytes), {
      date: new Date("2000-01-01T00:00:00Z"),
    });
  const result = Uint8Array.from(
    await zip.generateAsync({
      type: "uint8array",
      compression: "DEFLATE",
      compressionOptions: { level: 6 },
    }),
  );
  zipDirectory(result);
  return result;
}

export function partText(parts: WorkbookParts, name: string): string {
  const bytes = parts.get(name);
  if (!bytes) throw new Error("SPREADSHEET_PACKAGE_INVALID");
  const utf16 =
    bytes[0] === 0xff && bytes[1] === 0xfe
      ? "utf-16le"
      : bytes[0] === 0xfe && bytes[1] === 0xff
        ? "utf-16be"
        : "utf-8";
  return new TextDecoder(utf16).decode(bytes);
}

export function setPartText(
  parts: WorkbookParts,
  name: string,
  value: string,
): void {
  parts.set(name, Uint8Array.from(new TextEncoder().encode(value)));
}
