import { rewriteFormulaInput } from "../formulas/intent.js";
import type { WorkbookOperation } from "../domain/operations.js";
import type { EngineState } from "../domain/state.js";
import { resolveWorkbookRange } from "../workbook/range.js";
import { resolveAxisId, resolveSheet } from "../workbook/identity.js";

export function resolveWorkbookOperation(
  state: EngineState,
  operation: WorkbookOperation,
): WorkbookOperation {
  const formula = (
    input: string,
    references: NonNullable<
      Extract<WorkbookOperation, { kind: "cell" }>["references"]
    >,
  ) =>
    rewriteFormulaInput(input, references, (range) => {
      try {
        return {
          range: resolveWorkbookRange(state.workbook, state.sheets, range),
          name: resolveSheet(state.workbook, state.sheets, range.sheetId)
            .identity.name,
        };
      } catch {
        return undefined;
      }
    });
  if (operation.kind === "cell" && operation.references)
    return {
      ...operation,
      input: formula(operation.input, operation.references),
    };
  if (operation.kind === "paste" && operation.references)
    return {
      ...operation,
      values: operation.values.map((row, r) =>
        row.map((input, c) => {
          const references = operation.references?.[r]?.[c];
          return references ? formula(input, references) : input;
        }),
      ),
    };
  if ("range" in operation) {
    const range = resolveWorkbookRange(
      state.workbook,
      state.sheets,
      operation.range,
    );
    if (operation.kind !== "sort" || !operation.columnId)
      return { ...operation, range };
    const { identity } = resolveSheet(
      state.workbook,
      state.sheets,
      range.sheetId,
    );
    const column = resolveAxisId(identity, "column", operation.columnId);
    if (column < 0) throw new Error("SPREADSHEET_AXIS_MISSING");
    return { ...operation, range, column };
  }
  if (operation.kind === "chart_set")
    return {
      ...operation,
      chart: {
        ...operation.chart,
        source: resolveWorkbookRange(
          state.workbook,
          state.sheets,
          operation.chart.source,
        ),
      },
    };
  if (operation.kind === "pivot_set") {
    const { fieldIds, ...pivot } = operation.pivot;
    const source = resolveWorkbookRange(
      state.workbook,
      state.sheets,
      pivot.source,
    );
    const { identity } = resolveSheet(
      state.workbook,
      state.sheets,
      source.sheetId,
    );
    const field = (value: number) => {
      if (!fieldIds) return value;
      const id = fieldIds[value];
      const index = id ? resolveAxisId(identity, "column", id) : -1;
      if (index < source.startColumn || index > source.endColumn)
        throw new Error("SPREADSHEET_PIVOT_FIELD_MISSING");
      return index - source.startColumn;
    };
    return {
      kind: "pivot_set",
      pivot: {
        ...pivot,
        source,
        rows: pivot.rows.map(field),
        columns: pivot.columns.map(field),
        values: pivot.values.map((measure) => ({
          ...measure,
          field: field(measure.field),
        })),
        filters: pivot.filters.map((filter) => ({
          ...filter,
          field: field(filter.field),
        })),
      },
    };
  }
  if (operation.kind === "freeze" && (operation.rowId || operation.columnId)) {
    const { identity } = resolveSheet(
      state.workbook,
      state.sheets,
      operation.sheetId,
    );
    const rows = operation.rowId
      ? resolveAxisId(identity, "row", operation.rowId)
      : operation.rows;
    const columns = operation.columnId
      ? resolveAxisId(identity, "column", operation.columnId)
      : operation.columns;
    if (rows < 0 || columns < 0) throw new Error("SPREADSHEET_AXIS_MISSING");
    return { ...operation, rows, columns };
  }
  return operation;
}
