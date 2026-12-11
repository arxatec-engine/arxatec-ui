import type { CellAddress } from "../domain/types.js";
import type { FormulaIdentity } from "../formulas/intent.js";
import { WORKBOOK_LIMITS } from "../domain/limits.js";

export function formulaIdentityAddress(
  identity: FormulaIdentity,
  row: number,
  column: number,
): CellAddress {
  if (
    !Number.isInteger(row) ||
    !Number.isInteger(column) ||
    row < 0 ||
    column < 0 ||
    row >= WORKBOOK_LIMITS.rows ||
    column >= WORKBOOK_LIMITS.columns
  )
    throw new Error("SPREADSHEET_ADDRESS_INVALID");
  return {
    sheetId: identity.id,
    rowId:
      identity.rows[row] ??
      `seed:${identity.id}:row:${identity.nextRow + row - identity.rows.length}`,
    columnId:
      identity.columns[column] ??
      `seed:${identity.id}:column:${identity.nextColumn + column - identity.columns.length}`,
  };
}
