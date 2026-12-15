import type { SpreadsheetCell } from "../types";
import { parseSpreadsheetInput, spreadsheetInput } from "./editing/value";
export function spreadsheetFormulaInput(cell?: SpreadsheetCell): string {
  const input = spreadsheetInput(cell);
  if (!cell?.formula && typeof cell?.value === "string") {
    try {
      const parsed = parseSpreadsheetInput(cell.value);
      if (!parsed.formula && !parsed.valueKind && parsed.value === cell.value)
        return cell.value;
    } catch {
      return input;
    }
  }
  return input;
}
