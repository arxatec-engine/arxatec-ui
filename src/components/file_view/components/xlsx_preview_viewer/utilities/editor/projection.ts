import type {
  WorkbookSheetView,
  WorkbookViewUpdate,
} from "../../engine/domain/view.js";
import type { WorkbookObjects, CellRange } from "../../engine/domain/types.js";
import type {
  SpreadsheetCell,
  SpreadsheetSheet,
  SpreadsheetWorkbook,
} from "../../types";

export type SpreadsheetIdentity = Omit<
  WorkbookSheetView,
  "cells" | "rowDimensions" | "columnDimensions"
>;
export interface SpreadsheetProjection {
  workbook: SpreadsheetWorkbook;
  identities: SpreadsheetIdentity[];
  objects: WorkbookObjects;
  protectedRanges: CellRange[];
}

function projectCell(
  cell: WorkbookViewUpdate["cells"][number]["cell"],
): SpreadsheetCell {
  return {
    text: cell.text,
    value: cell.value,
    valueKind: cell.valueKind,
    formula: cell.formula,
    missingResult: cell.calculationPending,
    format: cell.format,
    style: cell.appearance,
    hyperlink: cell.hyperlink,
  };
}

export function projectSpreadsheetView(
  previous: SpreadsheetProjection | undefined,
  update: WorkbookViewUpdate,
): SpreadsheetProjection {
  if (update.full) {
    const sheets: SpreadsheetSheet[] = update.full.sheets.map((sheet) => ({
      id: sheet.id,
      name: sheet.name,
      state: sheet.state,
      rowCount: sheet.rowCount,
      columnCount: sheet.columnCount,
      defaultRowHeight: sheet.defaultRowHeight,
      defaultColumnWidth: sheet.defaultColumnWidth,
      rows: sheet.rowDimensions,
      columns: sheet.columnDimensions,
      merges: sheet.merges,
      cells: Object.fromEntries(
        Object.entries(sheet.cells).map(([key, cell]) => [
          key,
          projectCell(cell),
        ]),
      ),
    }));
    const identities = update.full.sheets.map(
      ({ cells, rowDimensions, columnDimensions, ...identity }) => {
        void cells;
        void rowDimensions;
        void columnDimensions;
        return identity;
      },
    );
    return {
      workbook: {
        capabilities: update.full.capabilities,
        basic: false,
        sheets,
        calculationPending: update.calculationPending,
      },
      identities,
      objects: update.objects,
      protectedRanges: update.protectedRanges,
    };
  }
  if (!previous) throw new Error("SPREADSHEET_VIEW_MISSING");
  const changes = new Map<string, WorkbookViewUpdate["cells"]>();
  for (const cell of update.cells) {
    const sheet = changes.get(cell.sheetId) ?? [];
    sheet.push(cell);
    changes.set(cell.sheetId, sheet);
  }
  const sheets = previous.workbook.sheets.map((sheet) => {
    const cells = changes.get(sheet.id ?? "");
    if (!cells) return sheet;
    const result = { ...sheet, cells: { ...sheet.cells } };
    for (const change of cells) {
      result.cells[`${change.row}:${change.column}`] = projectCell(change.cell);
      result.rowCount = Math.max(result.rowCount, change.row + 1);
      result.columnCount = Math.max(result.columnCount, change.column + 1);
    }
    return result;
  });
  return {
    ...previous,
    workbook: {
      ...previous.workbook,
      sheets,
      calculationPending: update.calculationPending,
    },
    objects: update.objects,
    protectedRanges: update.protectedRanges,
  };
}
