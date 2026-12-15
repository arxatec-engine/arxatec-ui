import type { Cell, CellValue as ExcelValue } from "exceljs";
import SSF from "ssf";

import type { WorkbookCell } from "../domain/types.js";
import { cellStyle } from "./appearance.js";
import { spreadsheetDocumentFormat } from "./read_format.js";
import { parseSpreadsheetInput } from "./input.js";

export function readCell(
  cell: Cell,
  theme?: string[],
  date1904 = false,
): WorkbookCell {
  const result: WorkbookCell = {
    value: null,
    text: cell.text ?? "",
    format: spreadsheetDocumentFormat(
      cell,
      theme ? cellStyle(cell, theme) : undefined,
    ),
  };
  let value: ExcelValue = cell.value;
  if (cell.formula) {
    result.formula = cell.formula;
    value = cell.result;
    result.calculationPending = value === undefined;
  }
  if (
    typeof value === "string" ||
    typeof value === "number" ||
    typeof value === "boolean"
  )
    result.value = value;
  else if (value instanceof Date) {
    result.value = value.toISOString();
    result.valueKind = "date";
    result.text = SSF.format(
      cell.numFmt || "yyyy-mm-dd",
      value.getTime() / 86400000 + (date1904 ? 24107 : 25569),
      { date1904 },
    );
  } else if (value && typeof value === "object") {
    if ("error" in value) {
      result.value = value.error;
      result.valueKind = "error";
    } else if ("hyperlink" in value) {
      result.value = value.text;
      result.hyperlink = value.hyperlink;
    } else if ("richText" in value)
      result.value = value.richText.map((run) => run.text).join("");
  }
  if (typeof result.value === "number" && cell.numFmt) {
    try {
      result.text = SSF.format(cell.numFmt, result.value);
    } catch {
      result.text = String(result.value);
    }
  } else if (typeof result.value === "boolean")
    result.text = result.value ? "TRUE" : "FALSE";
  else if (result.value !== null && result.valueKind !== "date")
    result.text = String(result.value);
  if (result.calculationPending) result.text = `=${result.formula}`;
  return result;
}

export function setCellInput(cell: Cell, input: string): void {
  const parsed = parseSpreadsheetInput(input);
  if (parsed.formula) cell.value = { formula: parsed.formula };
  else if (parsed.valueKind === "date") {
    cell.value = new Date(String(parsed.value));
    if (!cell.numFmt || cell.numFmt === "General") cell.numFmt = "yyyy-mm-dd";
  } else cell.value = parsed.value;
}
