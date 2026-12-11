import type { CellRange, WorkbookPivot } from "../domain/types.js";
import type { EngineState } from "../domain/state.js";
import type { WorkbookJournal } from "../workbook/journal.js";
import { resolveSheet } from "../workbook/identity.js";

export function rangesOverlap(first: CellRange, second: CellRange): boolean {
  return (
    first.sheetId === second.sheetId &&
    first.startRow <= second.endRow &&
    first.endRow >= second.startRow &&
    first.startColumn <= second.endColumn &&
    first.endColumn >= second.startColumn
  );
}

function contains(
  range: CellRange | undefined,
  row: number,
  column: number,
): boolean {
  return Boolean(
    range &&
    row >= range.startRow &&
    row <= range.endRow &&
    column >= range.startColumn &&
    column <= range.endColumn,
  );
}

export function assertWritableRange(
  state: EngineState,
  range: CellRange,
): void {
  if (
    [...state.pivotRanges.values()].some((output) =>
      rangesOverlap(range, output),
    )
  )
    throw new Error("SPREADSHEET_PIVOT_OUTPUT_READONLY");
}

export function assertPivotOutput(
  state: EngineState,
  pivot: WorkbookPivot,
  range: CellRange,
  ranges = state.pivotRanges,
): void {
  if (
    state.objects.pivots.some((other) => rangesOverlap(range, other.source)) ||
    rangesOverlap(range, pivot.source)
  )
    throw new Error("SPREADSHEET_PIVOT_SOURCE_OVERLAP");
  for (const [id, output] of ranges)
    if (id !== pivot.id && rangesOverlap(range, output))
      throw new Error("SPREADSHEET_PIVOT_OUTPUT_OVERLAP");
  const previous = state.pivotRanges.get(pivot.id);
  const { sheet } = resolveSheet(state.workbook, state.sheets, range.sheetId);
  for (let row = range.startRow; row <= range.endRow; row++)
    for (let column = range.startColumn; column <= range.endColumn; column++)
      if (
        !(
          previous?.sheetId === range.sheetId && contains(previous, row, column)
        ) &&
        sheet.getCell(row + 1, column + 1).value !== null
      )
        throw new Error("SPREADSHEET_PIVOT_OUTPUT_HAS_VALUES");
}

export function clearPivotOutput(
  state: EngineState,
  id: string,
  journal?: WorkbookJournal,
): void {
  const range = state.pivotRanges.get(id);
  if (!range) return;
  const { sheet } = resolveSheet(state.workbook, state.sheets, range.sheetId);
  for (let row = range.startRow; row <= range.endRow; row++)
    for (let column = range.startColumn; column <= range.endColumn; column++) {
      journal?.cell(sheet.id, row, column);
      sheet.getCell(row + 1, column + 1).value = null;
      if (!journal) state.dirtyCells.add(`${sheet.id}:${row}:${column}`);
    }
  state.pivotRanges.delete(id);
  state.pivotReports.delete(id);
  state.pivotCaches.delete(id);
}
