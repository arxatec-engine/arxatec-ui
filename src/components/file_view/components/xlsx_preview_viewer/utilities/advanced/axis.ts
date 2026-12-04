import type { CellRange } from "../../engine/domain/types.js";
import type { WorkbookOperation } from "../../engine/domain/operations.js";
import type { SpreadsheetIdentity } from "../editor/projection";
import { spreadsheetAddress } from "../editor/address";

export function buildAxisOperation(input: {
  identity: SpreadsheetIdentity;
  range: CellRange;
  axis: "row" | "column";
  remove: boolean;
}): WorkbookOperation {
  const { identity, range, axis, remove } = input;
  const first = axis === "row" ? range.startRow : range.startColumn;
  const last = axis === "row" ? range.endRow : range.endColumn;
  const ids = Array.from({ length: last - first + 1 }, (_, offset) => {
    const address = spreadsheetAddress(
      identity,
      axis === "row" ? first + offset : 0,
      axis === "column" ? first + offset : 0,
    );
    return axis === "row" ? address.rowId : address.columnId;
  });
  return remove
    ? { kind: "axis_remove", sheetId: identity.id, axis, ids }
    : {
        kind: "axis_insert",
        sheetId: identity.id,
        axis,
        beforeId: ids[0],
        ids: ids.map(() => crypto.randomUUID()),
      };
}
