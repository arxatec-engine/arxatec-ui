import type { SpreadsheetSheet } from "../types";
import { referencePattern } from "../engine/formulas/references.js";

export const SPREADSHEET_FORMULA_FUNCTIONS = [
  "SUM",
  "AVERAGE",
  "MIN",
  "MAX",
  "COUNT",
] as const;

export function spreadsheetFormulaIncomplete(value: string): boolean {
  return (
    value.startsWith("=") &&
    (completeSpreadsheetFunction(value, value.length) !== null ||
      /[=(,+\-*/^&]\s*$/.test(value))
  );
}

export function completeSpreadsheetFunction(
  value: string,
  caret: number,
): string | null {
  const prefix = value.slice(0, caret);
  const match = /^=\s*([A-Z]+)$/i.exec(prefix);
  return match &&
    SPREADSHEET_FORMULA_FUNCTIONS.some(
      (name) => name === match[1].toUpperCase(),
    )
    ? `${prefix}(${value.slice(caret)}`
    : null;
}

export function spreadsheetCircularReference(
  input: string,
  sheet: Pick<SpreadsheetSheet, "name">,
  row: number,
  column: number,
): boolean {
  if (!input.startsWith("=")) return false;
  const point = (value: string) => {
    const match = /^\$?([A-Z]+)\$?(\d+)$/i.exec(value)!;
    return {
      row: Number(match[2]) - 1,
      column:
        [...match[1].toUpperCase()].reduce(
          (sum, letter) => sum * 26 + letter.charCodeAt(0) - 64,
          0,
        ) - 1,
    };
  };
  return input.split(/("(?:[^"]|"")*")/).some(
    (piece, index) =>
      index % 2 === 0 &&
      [
        ...piece
          .replace(
            /('(?:[^']|'')*\[[^\]\r\n]+\](?:[^']|'')*'![^,;+*/^&=()\s-]+|\[[^\]\r\n]+\][^,;+*/^&=()\s-]*)/g,
            "",
          )
          .matchAll(new RegExp(referencePattern)),
      ].some((match) => {
        const named = match[2]?.startsWith("'")
          ? match[2].slice(1, -1).replace(/''/g, "'")
          : match[2];
        if (named && named.toLowerCase() !== sheet.name.toLowerCase())
          return false;
        const first = point(match[3]),
          last = point(match[4] ?? match[3]);
        return (
          row >= Math.min(first.row, last.row) &&
          row <= Math.max(first.row, last.row) &&
          column >= Math.min(first.column, last.column) &&
          column <= Math.max(first.column, last.column)
        );
      }),
  );
}
