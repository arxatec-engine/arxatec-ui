import type { CellRange, SheetIdentity } from "../domain/types.js";
import { WORKBOOK_LIMITS } from "../domain/limits.js";
import { columnName } from "../package/xml.js";
import { referencePattern } from "./references.js";

export interface FormulaReference {
  start: number;
  token: string;
  range: CellRange;
}
export interface FormulaIdentity extends SheetIdentity {
  nextRow: number;
  nextColumn: number;
}

export function anchorFormulaInput(
  input: string,
  hostId: string,
  sheets: FormulaIdentity[],
): FormulaReference[] | undefined {
  if (
    !input.startsWith("=") ||
    /(?:\$?[A-Z]{1,3}:\$?[A-Z]{1,3}|\$?\d+:\$?\d+|\[)/i.test(input)
  )
    return undefined;
  const references: FormulaReference[] = [];
  let offset = 0;
  for (const [index, piece] of input.split(/("(?:[^"]|"")*")/).entries()) {
    if (index % 2 === 0)
      for (const match of piece.matchAll(new RegExp(referencePattern))) {
        const name = match[2]?.startsWith("'")
          ? match[2].slice(1, -1).replace(/''/g, "'")
          : match[2];
        const sheet = sheets.find((sheet) =>
          name
            ? sheet.name.toLowerCase() === name.toLowerCase()
            : sheet.id === hostId,
        );
        if (!sheet) return undefined;
        const point = (address: string) => {
          const token = /^(\$?)([A-Z]+)(\$?)(\d+)$/i.exec(address)!;
          return {
            row: Number(token[4]) - 1,
            column:
              [...token[2].toUpperCase()].reduce(
                (value, letter) => value * 26 + letter.charCodeAt(0) - 64,
                0,
              ) - 1,
          };
        };
        const first = point(match[3]),
          last = point(match[4] ?? match[3]);
        if (
          first.row > last.row ||
          first.column > last.column ||
          first.row < 0 ||
          last.row < 0 ||
          Math.max(first.row, last.row) >= WORKBOOK_LIMITS.rows ||
          Math.max(first.column, last.column) >= WORKBOOK_LIMITS.columns
        )
          return undefined;
        const axisId = (axis: "row" | "column", index: number) =>
          axis === "row"
            ? (sheet.rows[index] ??
              `seed:${sheet.id}:row:${sheet.nextRow + index - sheet.rows.length}`)
            : (sheet.columns[index] ??
              `seed:${sheet.id}:column:${sheet.nextColumn + index - sheet.columns.length}`);
        references.push({
          start: offset + match.index,
          token: match[0],
          range: {
            sheetId: sheet.id,
            startRow: first.row,
            endRow: last.row,
            startColumn: first.column,
            endColumn: last.column,
            anchor: {
              startRowId: axisId("row", first.row),
              endRowId: axisId("row", last.row),
              startColumnId: axisId("column", first.column),
              endColumnId: axisId("column", last.column),
            },
          },
        });
      }
    offset += piece.length;
  }
  return references;
}

export function rewriteFormulaInput(
  input: string,
  references: FormulaReference[],
  resolve: (range: CellRange) => { range: CellRange; name: string } | undefined,
): string {
  let end = input.length;
  let result = "";
  for (const reference of [...references].reverse()) {
    if (
      reference.start < 1 ||
      reference.start + reference.token.length > end ||
      input.slice(reference.start, reference.start + reference.token.length) !==
        reference.token
    )
      throw new Error("SPREADSHEET_FORMULA_REFERENCE_INVALID");
    const match = new RegExp(`^(?:${referencePattern.source})$`, "i").exec(
      reference.token,
    );
    if (!match) throw new Error("SPREADSHEET_FORMULA_REFERENCE_INVALID");
    const resolved = resolve(reference.range);
    const address = (template: string, row: number, column: number) => {
      const flags = /^(\$?)[A-Z]+(\$?)\d+$/i.exec(template)!;
      return `${flags[1]}${columnName(column)}${flags[2]}${row + 1}`;
    };
    const value = resolved
      ? `${match[2] ? `'${resolved.name.replace(/'/g, "''")}'!` : ""}${address(match[3], resolved.range.startRow, resolved.range.startColumn)}${match[4] ? `:${address(match[4], resolved.range.endRow, resolved.range.endColumn)}` : ""}`
      : "#REF!";
    result =
      value +
      input.slice(reference.start + reference.token.length, end) +
      result;
    end = reference.start;
  }
  return input.slice(0, end) + result;
}
