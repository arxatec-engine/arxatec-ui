import type { WorkbookOperation } from "../domain/operations.js";
import type { EngineState } from "../domain/state.js";
import type { WorkbookJournal } from "../workbook/journal.js";
import { resolveAddress, resolveAxisId } from "../workbook/identity.js";
import { setCellInput } from "../workbook/cell.js";
import { assertWritableRange } from "../pivots/ranges.js";

export function applyAnchoredPaste(
  state: EngineState,
  operation: Extract<WorkbookOperation, { kind: "paste" }>,
  journal: WorkbookJournal,
): boolean {
  if (!operation.rowIds || !operation.columnIds) return false;
  const { sheet, identity } = resolveAddress(
    state.workbook,
    state.sheets,
    operation.address,
  );
  const width = Math.max(...operation.values.map((row) => row.length));
  if (
    operation.rowIds.length !== operation.values.length ||
    operation.columnIds.length !== width ||
    new Set(operation.rowIds).size !== operation.rowIds.length ||
    new Set(operation.columnIds).size !== operation.columnIds.length ||
    operation.rowIds[0] !== operation.address.rowId ||
    operation.columnIds[0] !== operation.address.columnId
  )
    throw new Error("SPREADSHEET_PASTE_INVALID");
  const rows = operation.rowIds.map((id) => resolveAxisId(identity, "row", id));
  const columns = operation.columnIds.map((id) =>
    resolveAxisId(identity, "column", id),
  );
  if ([...rows, ...columns].some((index) => index < 0))
    throw new Error("SPREADSHEET_AXIS_MISSING");
  for (const [r, row] of rows.entries())
    for (const [c, column] of columns.entries()) {
      assertWritableRange(state, {
        sheetId: identity.id,
        startRow: row,
        endRow: row,
        startColumn: column,
        endColumn: column,
      });
      const target = sheet.getCell(row + 1, column + 1);
      if (target.isMerged) throw new Error("SPREADSHEET_PASTE_MERGE");
      journal.cell(sheet.id, row, column);
      setCellInput(target, operation.values[r][c] ?? "");
    }
  return true;
}
