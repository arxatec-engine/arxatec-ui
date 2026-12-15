import type { Workbook } from "exceljs";

import { columnName } from "../package/xml.js";

export const referencePattern =
  /(?<![\w.])(?:(('(?:[^']|'')*'|[A-Za-z_\u00c0-\uffff][\w.\u00c0-\uffff]*)!))?(\$?[A-Z]{1,3}\$?\d+)(?::(\$?[A-Z]{1,3}\$?\d+))?(?![\w.(])/gi;

function mapLocalFormulaSegments(
  formula: string,
  transform: (piece: string) => string,
): string {
  return formula
    .split(/("(?:[^"]|"")*")/)
    .map((piece, index) =>
      index % 2
        ? piece
        : piece
            .split(
              /('(?:[^']|'')*\[[^\]\r\n]+\](?:[^']|'')*'![^,;+*/^&=()\s-]+|\[[^\]\r\n]+\][^,;+*/^&=()\s-]*)/g,
            )
            .map((part, position) => (position % 2 ? part : transform(part)))
            .join(""),
    )
    .join("");
}

export type ReferenceChange =
  | { kind: "rename"; sheet: string; name: string }
  | { kind: "remove"; sheet: string }
  | {
      kind: "axis";
      sheet: string;
      axis: "row" | "column";
      index: number;
      count: number;
      remove: boolean;
    };

function axisIndex(address: string, axis: "row" | "column"): number {
  const match = /^(\$?)([A-Z]{1,3})(\$?)(\d+)$/i.exec(address)!;
  return axis === "row"
    ? Number(match[4]) - 1
    : [...match[2].toUpperCase()].reduce(
        (value, letter) => value * 26 + letter.charCodeAt(0) - 64,
        0,
      ) - 1;
}

function addressAt(
  address: string,
  axis: "row" | "column",
  index: number,
): string {
  return axis === "row"
    ? address.replace(/\d+$/, String(index + 1))
    : address.replace(/[A-Z]+/i, columnName(index));
}

export function transformInterval(
  start: number,
  end: number,
  index: number,
  count: number,
  remove: boolean,
): [number, number] | undefined {
  if (end < index) return [start, end];
  if (!remove) return [start >= index ? start + count : start, end + count];
  if (start >= index + count) return [start - count, end - count];
  if (start >= index && end < index + count) return undefined;
  return [
    start < index ? start : index,
    end >= index + count ? end - count : index - 1,
  ];
}

export function transformFormula(
  formula: string,
  host: string,
  change: ReferenceChange,
): string {
  return mapLocalFormulaSegments(formula, (piece) =>
    piece.replace(
      referencePattern,
      (
        whole: string,
        qualifier: string | undefined,
        named: string | undefined,
        start: string,
        end: string | undefined,
      ) => {
        const sheet = named
          ? named.startsWith("'")
            ? named.slice(1, -1).replace(/''/g, "'")
            : named
          : host;
        if (sheet.toLowerCase() !== change.sheet.toLowerCase()) return whole;
        if (change.kind === "remove") return "#REF!";
        if (change.kind === "rename")
          return named
            ? `'${change.name.replace(/'/g, "''")}'!${start}${end ? `:${end}` : ""}`
            : whole;
        const interval = transformInterval(
          axisIndex(start, change.axis),
          axisIndex(end ?? start, change.axis),
          change.index,
          change.count,
          change.remove,
        );
        if (!interval) return "#REF!";
        return `${qualifier ?? ""}${addressAt(start, change.axis, interval[0])}${end ? `:${addressAt(end, change.axis, interval[1])}` : ""}`;
      },
    ),
  );
}

export function transformWorkbookReferences(
  workbook: Workbook,
  change: ReferenceChange,
  before: (sheet: number, row: number, column: number) => void,
): void {
  workbook.eachSheet((sheet) =>
    sheet.eachRow((row) =>
      row.eachCell((cell) => {
        if (!cell.formula) return;
        const previous = cell.formula;
        const next = transformFormula(previous, sheet.name, change);
        if (next !== previous) {
          before(sheet.id, Number(cell.row) - 1, Number(cell.col) - 1);
          cell.value = { formula: next, result: cell.result };
        }
      }),
    ),
  );
  const names = workbook.definedNames.model;
  workbook.definedNames.model = names.map((entry) => ({
    ...entry,
    ranges: entry.ranges.map((range) => transformFormula(range, "", change)),
  }));
}

export function translateFormula(
  formula: string,
  rows: number,
  columns: number,
): string {
  const move = (address: string) => {
    const match = /^(\$?)([A-Z]{1,3})(\$?)(\d+)$/i.exec(address)!;
    const row = axisIndex(address, "row") + (match[3] ? 0 : rows);
    const column = axisIndex(address, "column") + (match[1] ? 0 : columns);
    return row < 0 || column < 0
      ? "#REF!"
      : `${match[1]}${columnName(column)}${match[3]}${row + 1}`;
  };
  return mapLocalFormulaSegments(formula, (piece) =>
    piece.replace(
      referencePattern,
      (
        _whole: string,
        qualifier: string | undefined,
        _sheet: string | undefined,
        start: string,
        end: string | undefined,
      ) => `${qualifier ?? ""}${move(start)}${end ? `:${move(end)}` : ""}`,
    ),
  );
}
