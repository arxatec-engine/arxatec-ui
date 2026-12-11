import type { CellAddress } from "../../engine/domain/types.js";
import type { SpreadsheetIdentity } from "../editor/projection";
import type { SpreadsheetGridLayout } from "../../types";
import { lowerBound } from "../selection";
import { HEADER_HEIGHT, ROW_HEADER_WIDTH } from "../../constants/grid";

export function spreadsheetObjectVisible(
  position: { left: number; top: number },
  size: { width: number; height: number },
  viewport: {
    layout: Pick<SpreadsheetGridLayout, "virtualRows" | "virtualColumns">;
    scale: number;
  },
): boolean {
  const { layout, scale } = viewport;
  if (!layout.virtualRows.length || !layout.virtualColumns.length) return true;
  return (
    layout.virtualColumns.some(
      (column) =>
        position.left + size.width * scale >= column.start - ROW_HEADER_WIDTH &&
        position.left <= column.end - ROW_HEADER_WIDTH,
    ) &&
    layout.virtualRows.some(
      (row) =>
        position.top + size.height * scale >= row.start - HEADER_HEIGHT &&
        position.top <= row.end - HEADER_HEIGHT,
    )
  );
}

export function spreadsheetObjectPosition(
  address: CellAddress,
  identity: SpreadsheetIdentity,
  layout: SpreadsheetGridLayout,
) {
  const row = identity.rows.indexOf(address.rowId),
    column = identity.columns.indexOf(address.columnId);
  if (row < 0 || column < 0) return null;
  const rowIndex = lowerBound(layout.rows.indices, row),
    columnIndex = lowerBound(layout.columns.indices, column);
  if (
    rowIndex >= layout.rows.indices.length ||
    columnIndex >= layout.columns.indices.length
  )
    return null;
  return {
    left: layout.columns.offsets[columnIndex],
    top: layout.rows.offsets[rowIndex],
  };
}
