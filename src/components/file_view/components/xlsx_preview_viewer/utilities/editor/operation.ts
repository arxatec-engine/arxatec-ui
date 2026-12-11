import type { WorkbookOperation } from "../../engine/domain/operations.js";
import type { SpreadsheetEdit } from "../../types/editing";
import type { SpreadsheetIdentity } from "./projection";
import { spreadsheetAddress } from "./address";
import {
  anchorWorkbookInputRange as anchorEditorRange,
  anchorWorkbookInputOperation as anchorEditorOperation,
} from "../../engine/commands/intent.js";

export { anchorEditorRange, anchorEditorOperation };

export function legacyEditorOperation(
  edit: SpreadsheetEdit,
  sheets: SpreadsheetIdentity[],
): WorkbookOperation {
  const sheet = sheets.find((sheet) => sheet.name === edit.sheet);
  if (!sheet) throw new Error("SPREADSHEET_SHEET_MISSING");
  if (edit.kind === "cell")
    return anchorEditorOperation(
      {
        kind: "cell",
        address: spreadsheetAddress(sheet, edit.row, edit.column),
        input: edit.input,
      },
      sheets,
    );
  if (edit.kind === "paste")
    return anchorEditorOperation(
      {
        kind: "paste",
        address: spreadsheetAddress(sheet, edit.row, edit.column),
        values: edit.values,
      },
      sheets,
    );
  if (edit.kind === "dimension") {
    const address = spreadsheetAddress(
      sheet,
      edit.axis === "row" ? edit.index : 0,
      edit.axis === "column" ? edit.index : 0,
    );
    return {
      kind: edit.kind,
      sheetId: sheet.id,
      axis: edit.axis,
      size: edit.size,
      id: edit.axis === "row" ? address.rowId : address.columnId,
    };
  }
  const range = anchorEditorRange({ ...edit.range, sheetId: sheet.id }, sheets);
  if (edit.kind === "format")
    return { kind: "format", range, format: edit.format };
  if (edit.kind === "merge") return { kind: "merge", range, merge: edit.merge };
  return { kind: "clear", range };
}
