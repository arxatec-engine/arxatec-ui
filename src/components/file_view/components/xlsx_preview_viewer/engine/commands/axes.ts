import type { WorkbookOperation } from "../domain/operations.js";
import type { EngineState } from "../domain/state.js";
import { WORKBOOK_LIMITS } from "../domain/limits.js";
import type { CellRange } from "../domain/types.js";
import type { WorkbookJournal } from "../workbook/journal.js";
import { resolveAxisId, resolveSheet } from "../workbook/identity.js";
import {
  transformFormula,
  transformInterval,
  transformWorkbookReferences,
  type ReferenceChange,
} from "../formulas/references.js";
import { prepareAxisLayout } from "./axis_layout.js";

function moveRange(
  range: CellRange,
  change: Extract<ReferenceChange, { kind: "axis" }>,
): CellRange {
  const start = change.axis === "row" ? range.startRow : range.startColumn;
  const end = change.axis === "row" ? range.endRow : range.endColumn;
  const moved = transformInterval(
    start,
    end,
    change.index,
    change.count,
    change.remove,
  );
  if (!moved) throw new Error("SPREADSHEET_RANGE_REFERENCED");
  return {
    ...range,
    ...(change.axis === "row"
      ? { startRow: moved[0], endRow: moved[1] }
      : { startColumn: moved[0], endColumn: moved[1] }),
  };
}

export function applyAxisOperation(
  state: EngineState,
  operation: WorkbookOperation,
  journal: WorkbookJournal,
): boolean {
  if (operation.kind !== "axis_insert" && operation.kind !== "axis_remove")
    return false;
  const { identity, sheet } = resolveSheet(
    state.workbook,
    state.sheets,
    operation.sheetId,
  );
  const list = operation.axis === "row" ? identity.rows : identity.columns;
  const remove = operation.kind === "axis_remove";
  const index = remove
    ? resolveAxisId(identity, operation.axis, operation.ids[0])
    : operation.beforeId === null
      ? list.length
      : resolveAxisId(identity, operation.axis, operation.beforeId);
  if (index < 0 || new Set(operation.ids).size !== operation.ids.length)
    throw new Error("SPREADSHEET_AXIS_MISSING");
  if (remove && operation.ids.some((id, offset) => list[index + offset] !== id))
    throw new Error("SPREADSHEET_AXIS_NONCONTIGUOUS");
  if (
    !remove &&
    operation.ids.some((id) => id.startsWith("seed:") || list.includes(id))
  )
    throw new Error("SPREADSHEET_AXIS_EXISTS");
  const count = operation.ids.length;
  if (
    list.length + (remove ? -count : count) < 1 ||
    list.length + (remove ? -count : count) >
      (operation.axis === "row"
        ? WORKBOOK_LIMITS.rows
        : WORKBOOK_LIMITS.columns)
  )
    throw new Error("SPREADSHEET_WORKBOOK_LIMIT");
  for (const output of state.pivotRanges.values())
    if (output.sheetId === identity.id) {
      const start =
        operation.axis === "row" ? output.startRow : output.startColumn;
      const end = operation.axis === "row" ? output.endRow : output.endColumn;
      if (
        remove
          ? index <= end && index + count > start
          : index > start && index <= end
      )
        throw new Error("SPREADSHEET_PIVOT_OUTPUT_READONLY");
    }
  const change = {
    kind: "axis",
    sheet: identity.name,
    axis: operation.axis,
    index,
    count,
    remove,
  } as const;
  const charts = state.objects.charts.map((chart) => ({
    ...chart,
    source:
      chart.source.sheetId === identity.id
        ? moveRange(chart.source, change)
        : chart.source,
  }));
  const pivots = state.objects.pivots.map((pivot) => {
    if (
      pivot.target.sheetId === identity.id &&
      remove &&
      operation.ids.includes(
        operation.axis === "row" ? pivot.target.rowId : pivot.target.columnId,
      )
    )
      throw new Error("SPREADSHEET_PIVOT_TARGET_REFERENCED");
    if (pivot.source.sheetId !== identity.id) return pivot;
    const source = moveRange(pivot.source, change);
    const field = (value: number) => {
      if (operation.axis !== "column") return value;
      const absolute = pivot.source.startColumn + value;
      if (remove && absolute >= index && absolute < index + count)
        throw new Error("SPREADSHEET_PIVOT_FIELD_REFERENCED");
      const shifted =
        absolute < index ? absolute : absolute + (remove ? -count : count);
      return shifted - source.startColumn;
    };
    return {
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
    };
  });
  const pivotRanges = new Map(
    [...state.pivotRanges].map(([id, range]) => [
      id,
      range.sheetId === identity.id ? moveRange(range, change) : range,
    ]),
  );
  journal.structure();
  const restoreLayout = prepareAxisLayout(sheet, list.length, change);
  const merges = [...sheet.model.merges];
  for (const address of merges) sheet.unMergeCells(address);
  transformWorkbookReferences(state.workbook, change, () => undefined);
  if (operation.axis === "row")
    sheet.spliceRows(
      index + 1,
      remove ? count : 0,
      ...Array.from({ length: remove ? 0 : count }, () => []),
    );
  else
    sheet.spliceColumns(
      index + 1,
      remove ? count : 0,
      ...Array.from({ length: remove ? 0 : count }, () => []),
    );
  list.splice(index, remove ? count : 0, ...(remove ? [] : operation.ids));
  restoreLayout();
  for (const address of merges) {
    const moved = transformFormula(address, identity.name, change);
    if (!moved.includes("#REF!")) sheet.mergeCells(moved);
  }
  state.objects.charts = charts;
  state.objects.pivots = pivots;
  state.pivotRanges = pivotRanges;
  state.pivotReports = new Map(
    [...state.pivotReports].map(([id, report]) => [
      id,
      {
        ...report,
        range:
          report.range.sheetId === identity.id
            ? moveRange(report.range, change)
            : report.range,
      },
    ]),
  );
  const replacement = list[Math.min(index, list.length - 1)];
  for (const object of [...state.objects.images, ...state.objects.charts])
    if (object.sheetId === identity.id) {
      const key = operation.axis === "row" ? "rowId" : "columnId";
      if (remove && operation.ids.includes(object[key]))
        object[key] = replacement;
    }
  state.calculationPending = true;
  return true;
}
