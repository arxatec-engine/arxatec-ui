import type { Workbook } from "exceljs";

import { WORKBOOK_LIMITS } from "../domain/limits.js";

export function workbookCellCount(workbook: Workbook): number {
  if (
    !workbook.worksheets.length ||
    workbook.worksheets.length > WORKBOOK_LIMITS.sheets ||
    !workbook.worksheets.some((sheet) => sheet.state === "visible")
  )
    throw new Error("SPREADSHEET_WORKBOOK_LIMIT");
  let count = 0;
  workbook.eachSheet((sheet) => {
    if (
      sheet.rowCount > WORKBOOK_LIMITS.rows ||
      sheet.columnCount > WORKBOOK_LIMITS.columns
    )
      throw new Error("SPREADSHEET_WORKBOOK_LIMIT");
    const rows: unknown = Reflect.get(sheet.model, "rows");
    if (!Array.isArray(rows)) throw new Error("SPREADSHEET_WORKBOOK_INVALID");
    for (const row of rows) {
      if (!row || typeof row !== "object") continue;
      const cells: unknown = Reflect.get(row, "cells");
      if (Array.isArray(cells)) count += cells.filter(Boolean).length;
    }
  });
  if (count > WORKBOOK_LIMITS.cells)
    throw new Error("SPREADSHEET_WORKBOOK_LIMIT");
  return count;
}

export function workbookFormulaCount(workbook: Workbook): number {
  let count = 0;
  workbook.eachSheet((sheet) =>
    sheet.eachRow((row) =>
      row.eachCell((cell) => {
        if (cell.formula) count++;
      }),
    ),
  );
  return count;
}
