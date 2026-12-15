import type { CellValue } from "../domain/types.js";
import type { EngineState } from "../domain/state.js";
import type { WorkbookOperation } from "../domain/operations.js";
import type { WorkbookJournal } from "../workbook/journal.js";
import { resolveSheet } from "../workbook/identity.js";
import { readCell } from "../workbook/cell.js";
import { assertWritableRange } from "../pivots/ranges.js";
import { parseRangeReference } from "../package/range.js";
import { rangesOverlap } from "../pivots/ranges.js";
import { translateFormula } from "../formulas/references.js";

function compare(first: CellValue, second: CellValue): number {
  if (first === second) return 0;
  if (first === null || first === "") return 1;
  if (second === null || second === "") return -1;
  if (typeof first === "number" && typeof second === "number")
    return first - second;
  if (typeof first !== typeof second)
    return typeof first === "number"
      ? -1
      : typeof second === "number"
        ? 1
        : typeof first === "string"
          ? -1
          : 1;
  return String(first).toLowerCase() < String(second).toLowerCase() ? -1 : 1;
}

export function applySortOperation(
  state: EngineState,
  operation: WorkbookOperation,
  journal: WorkbookJournal,
): boolean {
  if (operation.kind !== "sort") return false;
  const { range } = operation;
  assertWritableRange(state, range);
  const { sheet } = resolveSheet(state.workbook, state.sheets, range.sheetId);
  if (
    operation.column < range.startColumn ||
    operation.column > range.endColumn
  )
    throw new Error("SPREADSHEET_SORT_COLUMN_INVALID");
  if (
    sheet.model.merges.some((merge) =>
      rangesOverlap(range, parseRangeReference(state, merge, sheet.name)),
    )
  )
    throw new Error("SPREADSHEET_SORT_MERGE");
  const rows = Array.from(
    { length: range.endRow - range.startRow + 1 },
    (_, index) => {
      const row = range.startRow + index;
      return {
        row,
        value: readCell(sheet.getCell(row + 1, operation.column + 1)).value,
        cells: Array.from(
          { length: range.endColumn - range.startColumn + 1 },
          (_, offset) => {
            const cell = sheet.getCell(row + 1, range.startColumn + offset + 1);
            return {
              model: structuredClone(cell.model),
              formula: cell.formula,
            };
          },
        ),
      };
    },
  );
  rows.sort((first, second) => {
    const order = compare(first.value, second.value);
    return (
      (operation.direction === "desc" &&
      first.value !== null &&
      second.value !== null &&
      first.value !== "" &&
      second.value !== ""
        ? -order
        : order) || first.row - second.row
    );
  });
  for (const [index, row] of rows.entries())
    for (const [offset, cell] of row.cells.entries()) {
      const target = range.startRow + index;
      const column = range.startColumn + offset;
      journal.cell(sheet.id, target, column);
      const native = sheet.getCell(target + 1, column + 1);
      native.model = cell.model;
      if (cell.formula)
        native.value = {
          formula: translateFormula(cell.formula, target - row.row, 0),
          result: native.result,
        };
    }
  state.calculationPending = true;
  return true;
}
