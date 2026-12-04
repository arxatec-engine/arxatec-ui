import type { CellRange } from "../domain/types.js";
import type { EngineState } from "../domain/state.js";
import { extendAxis } from "../workbook/identity.js";
import { cellName } from "./xml.js";

export function parseCellReference(value: string): {
  row: number;
  column: number;
} {
  const match = /^\$?([A-Z]{1,3})\$?(\d+)$/i.exec(value);
  if (!match) throw new Error("SPREADSHEET_REFERENCE_INVALID");
  const column =
    [...match[1].toUpperCase()].reduce(
      (sum, letter) => sum * 26 + letter.charCodeAt(0) - 64,
      0,
    ) - 1;
  const row = Number(match[2]) - 1;
  if (row < 0 || row >= 20_000 || column < 0 || column >= 512)
    throw new Error("SPREADSHEET_REFERENCE_INVALID");
  return { row, column };
}

export function parseRangeReference(
  state: EngineState,
  value: string,
  sheetName?: string,
): CellRange {
  const bang = value.lastIndexOf("!");
  let name = bang >= 0 ? value.slice(0, bang) : (sheetName ?? "");
  if (name.startsWith("'")) name = name.slice(1, -1).replace(/''/g, "'");
  const identity = state.sheets.find(
    (sheet) => sheet.name.toLowerCase() === name.toLowerCase(),
  );
  if (!identity) throw new Error("SPREADSHEET_SHEET_MISSING");
  const [first, last = first] = (
    bang >= 0 ? value.slice(bang + 1) : value
  ).split(":");
  const start = parseCellReference(first);
  const end = parseCellReference(last);
  if (start.row > end.row || start.column > end.column)
    throw new Error("SPREADSHEET_REFERENCE_INVALID");
  extendAxis(identity, "row", Math.max(identity.rows.length, end.row + 1));
  extendAxis(
    identity,
    "column",
    Math.max(identity.columns.length, end.column + 1),
  );
  return {
    sheetId: identity.id,
    startRow: start.row,
    startColumn: start.column,
    endRow: end.row,
    endColumn: end.column,
  };
}

export function rangeReference(
  state: EngineState,
  range: CellRange,
  qualified = false,
): string {
  const name = state.sheets.find((sheet) => sheet.id === range.sheetId)?.name;
  if (!name) throw new Error("SPREADSHEET_SHEET_MISSING");
  return `${qualified ? `'${name.replace(/'/g, "''")}'!` : ""}${cellName(range.startRow, range.startColumn)}:${cellName(range.endRow, range.endColumn)}`;
}
