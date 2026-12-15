import type { SpreadsheetSelection, SpreadsheetSheet } from "../types";
import { SPREADSHEET_EDITOR_LIMITS } from "../constants/editor";
import { spreadsheetSelectionAddress } from "./formula_reference";

export function spreadsheetAutoSum(
  sheet: SpreadsheetSheet,
  selection: SpreadsheetSelection | null,
): { row: number; column: number; input: string } | null {
  if (!selection) return null;
  if (
    [selection.anchor, selection.focus].some(
      (point) =>
        !Number.isInteger(point.row) ||
        !Number.isInteger(point.column) ||
        point.row < 0 ||
        point.column < 0 ||
        point.row >= SPREADSHEET_EDITOR_LIMITS.rows ||
        point.column >= SPREADSHEET_EDITOR_LIMITS.columns,
    )
  )
    return null;
  const first = {
    row: Math.min(selection.anchor.row, selection.focus.row),
    column: Math.min(selection.anchor.column, selection.focus.column),
  };
  const last = {
    row: Math.max(selection.anchor.row, selection.focus.row),
    column: Math.max(selection.anchor.column, selection.focus.column),
  };
  const merged = (row: number, column: number) =>
    sheet.merges.some(
      (range) =>
        row >= range.startRow &&
        row <= range.endRow &&
        column >= range.startColumn &&
        column <= range.endColumn,
    );
  const empty = (row: number, column: number) => {
    const cell = sheet.cells[`${row}:${column}`];
    return (
      !cell?.formula &&
      (cell?.value === undefined || cell.value === null || cell.value === "") &&
      !cell?.text
    );
  };
  const numeric = (row: number, column: number) =>
    !merged(row, column) &&
    typeof sheet.cells[`${row}:${column}`]?.value === "number";
  let target = { row: first.row, column: first.column };
  if (
    first.row === last.row &&
    first.column === last.column &&
    empty(first.row, first.column)
  ) {
    if (merged(first.row, first.column)) return null;
    if (first.row > 0 && numeric(first.row - 1, first.column)) {
      last.row--;
      first.row--;
      while (first.row > 0 && numeric(first.row - 1, first.column)) first.row--;
    } else if (first.column > 0 && numeric(first.row, first.column - 1)) {
      last.column--;
      first.column--;
      while (first.column > 0 && numeric(first.row, first.column - 1))
        first.column--;
    } else return null;
  } else {
    target = { row: last.row + 1, column: first.column };
    while (
      target.row < SPREADSHEET_EDITOR_LIMITS.rows &&
      (!empty(target.row, target.column) || merged(target.row, target.column))
    )
      target.row++;
  }
  if (
    target.row >= SPREADSHEET_EDITOR_LIMITS.rows ||
    target.column >= SPREADSHEET_EDITOR_LIMITS.columns
  )
    return null;
  return {
    ...target,
    input: `=SUM(${spreadsheetSelectionAddress({ anchor: first, focus: last })})`,
  };
}
