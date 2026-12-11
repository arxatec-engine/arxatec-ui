import type { CellRange } from "../../engine/domain/types.js";
import type { SpreadsheetIdentity } from "../editor/projection";
import { columnLabel } from "../column_label";

export function editorRangeText(
  range: CellRange,
  sheets: SpreadsheetIdentity[],
): string {
  const name = sheets.find((sheet) => sheet.id === range.sheetId)?.name ?? "";
  return `'${name.replace(/'/g, "''")}'!${columnLabel(range.startColumn)}${range.startRow + 1}:${columnLabel(range.endColumn)}${range.endRow + 1}`;
}

export function parseEditorRange(
  value: string,
  current: SpreadsheetIdentity,
  sheets: SpreadsheetIdentity[],
): CellRange {
  const qualified = /^(?:'((?:[^']|'')+)'|([^!]+))!(.+)$/.exec(value.trim());
  const name = qualified
    ? (qualified[1]?.replace(/''/g, "'") ?? qualified[2])
    : current.name;
  const sheet = sheets.find(
    (sheet) => sheet.name.toLowerCase() === name.toLowerCase(),
  );
  if (!sheet) throw new Error("SPREADSHEET_SHEET_MISSING");
  const [start, end = start] = (qualified?.[3] ?? value.trim()).split(":");
  const point = (input: string) => {
    const match = /^\$?([A-Z]{1,3})\$?([1-9]\d*)$/i.exec(input.trim());
    if (!match) throw new Error("SPREADSHEET_RANGE_INVALID");
    const column =
      [...match[1].toUpperCase()].reduce(
        (value, letter) => value * 26 + letter.charCodeAt(0) - 64,
        0,
      ) - 1;
    const row = Number(match[2]) - 1;
    if (row >= 20000 || column >= 512)
      throw new Error("SPREADSHEET_RANGE_INVALID");
    return { row, column };
  };
  const first = point(start),
    last = point(end);
  return {
    sheetId: sheet.id,
    startRow: Math.min(first.row, last.row),
    endRow: Math.max(first.row, last.row),
    startColumn: Math.min(first.column, last.column),
    endColumn: Math.max(first.column, last.column),
  };
}
