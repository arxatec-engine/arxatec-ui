import type { WorkbookMedia } from "../domain/types.js";
import { WORKBOOK_LIMITS } from "../domain/limits.js";
import type { EngineState } from "../domain/state.js";
import type { WorkbookParts } from "../package/zip.js";

export function assertWorkbookImagePartsBudget(parts: WorkbookParts): void {
  let count = 0;
  let bytes = 0;
  for (const [name, data] of parts) {
    if (!/^xl\/media\//i.test(name)) continue;
    count++;
    bytes += data.length;
  }
  if (
    count > WORKBOOK_LIMITS.imageParts ||
    bytes > WORKBOOK_LIMITS.totalMediaBytes
  )
    throw new Error("SPREADSHEET_IMAGE_LIMIT");
}

export function assertWorkbookImageBudget(state: EngineState): void {
  const referenced = new Set(
    state.objects.images.map((image) => image.mediaId),
  );
  let bytes = 0;
  for (const id of referenced) {
    const media = state.media.get(id);
    if (!media) throw new Error("SPREADSHEET_MEDIA_MISSING");
    bytes += media.bytes.length;
  }
  if (
    referenced.size > WORKBOOK_LIMITS.imageParts ||
    bytes > WORKBOOK_LIMITS.totalMediaBytes
  )
    throw new Error("SPREADSHEET_IMAGE_LIMIT");
}

export function workbookMediaSize(media: WorkbookMedia): {
  width: number;
  height: number;
} {
  const bytes = media.bytes;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  let width = 0,
    height = 0;
  if (
    media.extension === "png" &&
    bytes.length >= 24 &&
    [137, 80, 78, 71, 13, 10, 26, 10].every(
      (value, index) => bytes[index] === value,
    )
  ) {
    width = view.getUint32(16);
    height = view.getUint32(20);
  } else if (
    media.extension === "jpeg" &&
    bytes[0] === 255 &&
    bytes[1] === 216
  ) {
    let offset = 2;
    while (offset + 4 < bytes.length) {
      if (bytes[offset++] !== 255) continue;
      while (bytes[offset] === 255) offset++;
      const marker = bytes[offset++];
      if (marker === 0xd9 || marker === 0xda) break;
      if (marker === 0 || marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7))
        continue;
      if (offset + 2 > bytes.length) break;
      const size = view.getUint16(offset);
      if (size < 2 || offset + size > bytes.length) break;
      if (
        marker >= 0xc0 &&
        marker <= 0xcf &&
        ![0xc4, 0xc8, 0xcc].includes(marker) &&
        size >= 7
      ) {
        height = view.getUint16(offset + 3);
        width = view.getUint16(offset + 5);
        break;
      }
      offset += size;
    }
  }
  if (
    !width ||
    !height ||
    width > 16384 ||
    height > 16384 ||
    width * height > 16777216
  )
    throw new Error("SPREADSHEET_MEDIA_INVALID");
  return { width, height };
}

export function assertWorkbookMedia(media: WorkbookMedia): void {
  if (
    !/^[\w:.-]{1,160}$/.test(media.id) ||
    !media.bytes.length ||
    media.bytes.length > WORKBOOK_LIMITS.mediaBytes
  )
    throw new Error("SPREADSHEET_MEDIA_INVALID");
  workbookMediaSize(media);
}
