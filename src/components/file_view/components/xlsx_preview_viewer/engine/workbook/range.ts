import type { Workbook } from "exceljs";
import type { CellRange } from "../domain/types.js";
import {
  extendAxis,
  resolveAxisId,
  resolveSheet,
  type EngineSheet,
} from "./identity.js";

export function anchorWorkbookRange(
  identity: EngineSheet,
  range: CellRange,
): CellRange {
  extendAxis(identity, "row", Math.max(identity.rows.length, range.endRow + 1));
  extendAxis(
    identity,
    "column",
    Math.max(identity.columns.length, range.endColumn + 1),
  );
  return {
    ...range,
    anchor: {
      startRowId: identity.rows[range.startRow],
      endRowId: identity.rows[range.endRow],
      startColumnId: identity.columns[range.startColumn],
      endColumnId: identity.columns[range.endColumn],
    },
  };
}

export function resolveWorkbookRange(
  workbook: Workbook,
  sheets: EngineSheet[],
  range: CellRange,
): CellRange {
  const { identity } = resolveSheet(workbook, sheets, range.sheetId);
  if (!range.anchor) return { ...range };
  const startRow = resolveAxisId(identity, "row", range.anchor.startRowId);
  const endRow = resolveAxisId(identity, "row", range.anchor.endRowId);
  const startColumn = resolveAxisId(
    identity,
    "column",
    range.anchor.startColumnId,
  );
  const endColumn = resolveAxisId(identity, "column", range.anchor.endColumnId);
  if (
    Math.min(startRow, endRow, startColumn, endColumn) < 0 ||
    startRow > endRow ||
    startColumn > endColumn
  )
    throw new Error("SPREADSHEET_RANGE_MISSING");
  return { sheetId: identity.id, startRow, endRow, startColumn, endColumn };
}
