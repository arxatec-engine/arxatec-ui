import SSF from "ssf";

import type { SpreadsheetCell } from "../../types";

export function spreadsheetInput(cell?: SpreadsheetCell): string {
  if (cell?.formula) return `=${cell.formula}`;
  if (cell?.valueKind === "date") return String(cell.value ?? "").slice(0, 10);
  const value = cell?.value == null ? (cell?.text ?? "") : String(cell.value);
  if (typeof cell?.value === "string" && value) return `'${value}`;
  return value;
}

export { parseSpreadsheetInput } from "../../engine/workbook/input.js";

export function spreadsheetText(cell: SpreadsheetCell): string {
  if (cell.formula) return cell.missingResult ? `=${cell.formula}` : cell.text;
  const value = cell.value;
  if (value == null) return "";
  if (typeof value === "boolean") return value ? "TRUE" : "FALSE";
  try {
    if (cell.valueKind === "date") {
      const serial = new Date(String(value)).getTime() / 86_400_000 + 25569;
      return SSF.format(cell.format?.numberFormat || "yyyy-mm-dd", serial);
    }
    return typeof value === "number"
      ? SSF.format(cell.format?.numberFormat || "General", value)
      : String(value);
  } catch {
    return String(value);
  }
}
