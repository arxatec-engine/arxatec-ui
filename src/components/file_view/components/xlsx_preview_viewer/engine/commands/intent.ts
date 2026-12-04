import type { CellRange } from "../domain/types.js";
import type { WorkbookOperation } from "../domain/operations.js";
import {
  anchorFormulaInput,
  type FormulaIdentity,
} from "../formulas/intent.js";
import { formulaIdentityAddress } from "../workbook/intent_address.js";

export function anchorWorkbookInputRange(
  range: CellRange,
  sheets: FormulaIdentity[],
): CellRange {
  const sheet = sheets.find((sheet) => sheet.id === range.sheetId);
  if (!sheet || range.anchor) return range;
  const first = formulaIdentityAddress(
    sheet,
    range.startRow,
    range.startColumn,
  );
  const last = formulaIdentityAddress(sheet, range.endRow, range.endColumn);
  return {
    ...range,
    anchor: {
      startRowId: first.rowId,
      endRowId: last.rowId,
      startColumnId: first.columnId,
      endColumnId: last.columnId,
    },
  };
}

export function anchorWorkbookInputOperation(
  operation: WorkbookOperation,
  sheets: FormulaIdentity[],
): WorkbookOperation {
  if (operation.kind === "cell")
    return {
      ...operation,
      references:
        operation.references ??
        anchorFormulaInput(operation.input, operation.address.sheetId, sheets),
    };
  if (operation.kind === "paste") {
    const sheet = sheets.find(
      (sheet) => sheet.id === operation.address.sheetId,
    );
    if (!sheet) return operation;
    const position = (axis: "row" | "column", id: string) => {
      const list = axis === "row" ? sheet.rows : sheet.columns,
        next = axis === "row" ? sheet.nextRow : sheet.nextColumn;
      const existing = list.indexOf(id),
        prefix = `seed:${sheet.id}:${axis}:`,
        sequence = Number(id.slice(prefix.length));
      return existing >= 0
        ? existing
        : id.startsWith(prefix) &&
            Number.isInteger(sequence) &&
            sequence >= next
          ? list.length + sequence - next
          : -1;
    };
    const row = position("row", operation.address.rowId),
      column = position("column", operation.address.columnId);
    if (row < 0 || column < 0) return operation;
    return {
      ...operation,
      rowIds:
        operation.rowIds ??
        operation.values.map(
          (_, index) =>
            formulaIdentityAddress(sheet, row + index, column).rowId,
        ),
      columnIds:
        operation.columnIds ??
        Array.from(
          { length: Math.max(...operation.values.map((row) => row.length)) },
          (_, index) =>
            formulaIdentityAddress(sheet, row, column + index).columnId,
        ),
      references:
        operation.references ??
        operation.values.map((row) =>
          row.map(
            (input) => anchorFormulaInput(input, sheet.id, sheets) ?? null,
          ),
        ),
    };
  }
  if ("range" in operation) {
    const range = anchorWorkbookInputRange(operation.range, sheets);
    const sheet = sheets.find((sheet) => sheet.id === range.sheetId);
    if (operation.kind === "sort" && sheet)
      return {
        ...operation,
        range,
        columnId:
          operation.columnId ??
          formulaIdentityAddress(sheet, 0, operation.column).columnId,
      };
    return { ...operation, range };
  }
  if (operation.kind === "chart_set")
    return {
      ...operation,
      chart: {
        ...operation.chart,
        source: anchorWorkbookInputRange(operation.chart.source, sheets),
      },
    };
  if (operation.kind === "pivot_set") {
    const sheet = sheets.find(
      (sheet) => sheet.id === operation.pivot.source.sheetId,
    );
    const source = anchorWorkbookInputRange(operation.pivot.source, sheets);
    const fieldIds =
      operation.pivot.fieldIds ??
      (sheet
        ? Array.from(
            { length: source.endColumn - source.startColumn + 1 },
            (_, index) =>
              formulaIdentityAddress(sheet, 0, source.startColumn + index)
                .columnId,
          )
        : undefined);
    return { ...operation, pivot: { ...operation.pivot, source, fieldIds } };
  }
  if (operation.kind === "freeze") {
    const sheet = sheets.find((sheet) => sheet.id === operation.sheetId);
    if (!sheet) return operation;
    return {
      ...operation,
      rowId: operation.rows
        ? formulaIdentityAddress(sheet, operation.rows, 0).rowId
        : undefined,
      columnId: operation.columns
        ? formulaIdentityAddress(sheet, 0, operation.columns).columnId
        : undefined,
    };
  }
  return operation;
}
