import type { EngineState } from "../domain/state.js";
import type { CellValue, WorkbookPivot } from "../domain/types.js";
import { resolveSheet } from "../workbook/identity.js";
import { readCell } from "../workbook/cell.js";

export interface PivotData {
  headers: string[];
  records: CellValue[][];
  shared: CellValue[][];
}

export function pivotData(state: EngineState, pivot: WorkbookPivot): PivotData {
  const { sheet } = resolveSheet(
    state.workbook,
    state.sheets,
    pivot.source.sheetId,
  );
  const { startRow, endRow, startColumn, endColumn } = pivot.source;
  const headers: string[] = [];
  const records: CellValue[][] = [];
  for (let column = startColumn; column <= endColumn; column++)
    headers.push(
      sheet.getCell(startRow + 1, column + 1).text ||
        `Column ${column - startColumn + 1}`,
    );
  if (
    new Set(headers.map((header) => header.toLowerCase())).size !==
    headers.length
  )
    throw new Error("SPREADSHEET_PIVOT_HEADERS_DUPLICATE");
  const shared = headers.map(() => new Map<string, CellValue>());
  for (let row = startRow + 1; row <= endRow; row++) {
    const record: CellValue[] = [];
    for (let column = startColumn; column <= endColumn; column++) {
      const value = readCell(sheet.getCell(row + 1, column + 1)).value;
      record.push(value);
      shared[column - startColumn].set(JSON.stringify(value), value);
    }
    records.push(record);
  }
  return {
    headers,
    records,
    shared: shared.map((values) => [...values.values()]),
  };
}

export function pivotRecordVisible(
  pivot: WorkbookPivot,
  record: CellValue[],
): boolean {
  return pivot.filters.every(
    (filter) =>
      !filter.values.length ||
      filter.values.some((value) => value === record[filter.field]),
  );
}
