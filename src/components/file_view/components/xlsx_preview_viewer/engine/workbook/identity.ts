import type { Workbook, Worksheet } from "exceljs";

import { WORKBOOK_LIMITS } from "../domain/limits.js";
import type { CellAddress, SheetIdentity } from "../domain/types.js";

export interface EngineSheet extends SheetIdentity {
  nativeId: number;
  nextRow: number;
  nextColumn: number;
  originalPart?: string;
}

export function sheetIdentity(
  sheet: Worksheet,
  id = `sheet:${sheet.id}`,
): EngineSheet {
  const result: EngineSheet = {
    id,
    nativeId: sheet.id,
    name: sheet.name,
    state: sheet.state,
    rows: [],
    columns: [],
    nextRow: 0,
    nextColumn: 0,
  };
  extendAxis(result, "row", Math.max(sheet.rowCount, 100));
  extendAxis(result, "column", Math.max(sheet.columnCount, 26));
  return result;
}

export function extendAxis(
  sheet: EngineSheet,
  axis: "row" | "column",
  count: number,
): void {
  const list = axis === "row" ? sheet.rows : sheet.columns;
  const limit = axis === "row" ? WORKBOOK_LIMITS.rows : WORKBOOK_LIMITS.columns;
  if (!Number.isInteger(count) || count < 0 || count > limit)
    throw new Error("SPREADSHEET_WORKBOOK_LIMIT");
  for (let index = list.length; index < count; index++) {
    const next = axis === "row" ? sheet.nextRow++ : sheet.nextColumn++;
    list.push(`seed:${sheet.id}:${axis}:${next}`);
  }
}

export function resolveSheet(
  workbook: Workbook,
  sheets: EngineSheet[],
  id: string,
): { identity: EngineSheet; sheet: Worksheet } {
  const identity = sheets.find((sheet) => sheet.id === id);
  const sheet = identity && workbook.getWorksheet(identity.nativeId);
  if (!identity || !sheet) throw new Error("SPREADSHEET_SHEET_MISSING");
  return { identity, sheet };
}

export function resolveAxisId(
  identity: EngineSheet,
  axis: "row" | "column",
  id: string,
): number {
  const list = axis === "row" ? identity.rows : identity.columns;
  const prefix = `seed:${identity.id}:${axis}:`;
  if (!list.includes(id) && id.startsWith(prefix)) {
    const sequence = Number(id.slice(prefix.length));
    const next = axis === "row" ? identity.nextRow : identity.nextColumn;
    if (
      Number.isSafeInteger(sequence) &&
      sequence >= next &&
      id === `${prefix}${sequence}`
    )
      extendAxis(identity, axis, list.length + sequence - next + 1);
  }
  return list.indexOf(id);
}

export function resolveAddress(
  workbook: Workbook,
  sheets: EngineSheet[],
  address: CellAddress,
) {
  const { identity, sheet } = resolveSheet(workbook, sheets, address.sheetId);
  const row = resolveAxisId(identity, "row", address.rowId);
  const column = resolveAxisId(identity, "column", address.columnId);
  if (row < 0 || column < 0) throw new Error("SPREADSHEET_CELL_MISSING");
  return {
    identity,
    sheet,
    row,
    column,
    cell: sheet.getCell(row + 1, column + 1),
  };
}
