import type { SpreadsheetResizeHandle } from "../../types/object_interaction";
import type { SpreadsheetGridLayout } from "../../types";

export interface SpreadsheetObjectRectangle {
  left: number;
  top: number;
  width: number;
  height: number;
}

export function resizeSpreadsheetObject(
  rectangle: SpreadsheetObjectRectangle,
  direction: SpreadsheetResizeHandle | undefined,
  x: number,
  y: number,
): SpreadsheetObjectRectangle {
  const next = { ...rectangle };
  if (!direction)
    return {
      ...next,
      left: Math.max(0, next.left + x),
      top: Math.max(0, next.top + y),
    };
  const clamp = (value: number, min: number, max: number) =>
    Math.max(min, Math.min(max, value));
  if (direction.includes("w")) {
    const right = rectangle.left + rectangle.width;
    next.left = clamp(rectangle.left + x, Math.max(0, right - 4096), right - 1);
    next.width = right - next.left;
  } else if (direction.includes("e"))
    next.width = clamp(rectangle.width + x, 1, 4096);
  if (direction.includes("n")) {
    const bottom = rectangle.top + rectangle.height;
    next.top = clamp(rectangle.top + y, Math.max(0, bottom - 4096), bottom - 1);
    next.height = bottom - next.top;
  } else if (direction.includes("s"))
    next.height = clamp(rectangle.height + y, 1, 4096);
  return next;
}

export function spreadsheetObjectAnchor(
  rectangle: SpreadsheetObjectRectangle,
  layout: SpreadsheetGridLayout,
  scale: number,
) {
  const position = (offsets: number[], value: number) => {
    let low = 0,
      high = offsets.length - 1;
    while (low < high) {
      const middle = Math.ceil((low + high) / 2);
      if (offsets[middle] <= value) low = middle;
      else high = middle - 1;
    }
    return low;
  };
  const row = position(layout.rows.offsets, rectangle.top * scale);
  const column = position(layout.columns.offsets, rectangle.left * scale);
  return {
    row: layout.rows.indices[row],
    column: layout.columns.indices[column],
    offsetX: rectangle.left - layout.columns.offsets[column] / scale,
    offsetY: rectangle.top - layout.rows.offsets[row] / scale,
  };
}
