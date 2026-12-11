import type { CellValue } from "../domain/types.js";

export interface ParsedSpreadsheetInput {
  value: CellValue;
  valueKind?: "date";
  formula?: string;
  missingResult?: boolean;
}

export function parseSpreadsheetInput(input: string): ParsedSpreadsheetInput {
  if (input.length > 32767) throw new Error("SPREADSHEET_CELL_TOO_LONG");
  if (input.startsWith("=")) {
    if (input.length === 1 || input.length > 8193)
      throw new Error("SPREADSHEET_FORMULA_INVALID");
    return { value: null, formula: input.slice(1), missingResult: true };
  }
  if (input.startsWith("'")) return { value: input.slice(1) };
  if (!input) return { value: null };
  if (/^(true|false)$/i.test(input))
    return { value: input.toLowerCase() === "true" };
  if (/^\d{4}-\d{2}-\d{2}$/.test(input)) {
    const date = new Date(`${input}T00:00:00Z`);
    if (Number.isFinite(date.getTime()) && date.toISOString().startsWith(input))
      return { value: date.toISOString(), valueKind: "date" };
  }
  if (
    /^[+-]?(?:0|[1-9]\d*)(?:\.\d+)?(?:e[+-]?\d+)?$/i.test(input) &&
    Number.isFinite(Number(input))
  )
    return { value: Number(input) };
  if (input.length > 32767) throw new Error("SPREADSHEET_CELL_TOO_LONG");
  return { value: input };
}
