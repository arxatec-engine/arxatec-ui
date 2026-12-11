import type { EngineState } from "../domain/state.js";
import type { WorkbookPivot } from "../domain/types.js";
import type { PivotReport } from "./report.js";
import { readCell } from "../workbook/cell.js";
import { resolveSheet } from "../workbook/identity.js";

export function persistedPivotReport(
  state: EngineState,
  pivot: WorkbookPivot,
  fallback: PivotReport,
): PivotReport {
  const saved = state.pivotReports.get(pivot.id);
  if (saved) return saved;
  const range = state.pivotRanges.get(pivot.id) ?? fallback.range;
  const { sheet } = resolveSheet(state.workbook, state.sheets, range.sheetId);
  const values = Array.from(
    { length: range.endRow - range.startRow + 1 },
    (_, row) =>
      Array.from(
        { length: range.endColumn - range.startColumn + 1 },
        (_, column) =>
          readCell(
            sheet.getCell(
              range.startRow + row + 1,
              range.startColumn + column + 1,
            ),
          ).value,
      ),
  );
  const body = values.slice(1, pivot.rows.length ? -1 : undefined);
  return {
    range,
    values,
    rowKeys: pivot.rows.length
      ? body.map((row) => row.slice(0, pivot.rows.length))
      : [[]],
    columnKeys: fallback.columnKeys,
  };
}
