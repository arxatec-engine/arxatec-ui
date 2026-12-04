import type { SpreadsheetEngine } from "../engine/workbook/engine.js";
import type { WorkbookOperation } from "../engine/domain/operations.js";
import type { SpreadsheetEdit } from "../types/editing";

export function legacySpreadsheetOperation(
  engine: SpreadsheetEngine,
  edit: SpreadsheetEdit,
): WorkbookOperation {
  const sheet = engine.sheets.find((sheet) => sheet.name === edit.sheet);
  if (!sheet) throw new Error("SPREADSHEET_SHEET_MISSING");
  if (edit.kind === "cell")
    return engine.prepareOperation({
      kind: "cell",
      address: engine.address(sheet.id, edit.row, edit.column),
      input: edit.input,
    });
  if (edit.kind === "paste")
    return engine.prepareOperation({
      kind: "paste",
      address: engine.address(sheet.id, edit.row, edit.column),
      values: edit.values,
    });
  if (edit.kind === "dimension") {
    const address = engine.address(
      sheet.id,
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
  const range = engine.range(
    sheet.id,
    edit.range.startRow,
    edit.range.endRow,
    edit.range.startColumn,
    edit.range.endColumn,
  );
  if (edit.kind === "format")
    return { kind: "format", range, format: edit.format };
  if (edit.kind === "merge") return { kind: "merge", range, merge: edit.merge };
  return { kind: "clear", range };
}
