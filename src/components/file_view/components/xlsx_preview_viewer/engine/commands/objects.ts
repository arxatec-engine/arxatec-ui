import type { WorkbookOperation } from "../domain/operations.js";
import type { EngineState } from "../domain/state.js";
import type { CellRange } from "../domain/types.js";
import { WORKBOOK_LIMITS } from "../domain/limits.js";
import {
  extendAxis,
  resolveAddress,
  resolveSheet,
} from "../workbook/identity.js";
import type { WorkbookJournal } from "../workbook/journal.js";
import { clearPivotOutput } from "../pivots/ranges.js";
import { refreshWorkbookPivots } from "../pivots/report.js";

function assertSource(state: EngineState, range: CellRange): void {
  const { identity } = resolveSheet(
    state.workbook,
    state.sheets,
    range.sheetId,
  );
  extendAxis(identity, "row", Math.max(identity.rows.length, range.endRow + 1));
  extendAxis(
    identity,
    "column",
    Math.max(identity.columns.length, range.endColumn + 1),
  );
}

function replaceObject<T extends { id: string }>(objects: T[], object: T): T[] {
  const previous = objects.findIndex((candidate) => candidate.id === object.id);
  if (previous >= 0)
    return objects.map((candidate, index) =>
      index === previous ? structuredClone(object) : candidate,
    );
  if (objects.length >= WORKBOOK_LIMITS.objects)
    throw new Error("SPREADSHEET_OBJECT_LIMIT");
  return [...objects, structuredClone(object)];
}

export function applyObjectOperation(
  state: EngineState,
  operation: WorkbookOperation,
  journal: WorkbookJournal,
): boolean {
  if (operation.kind === "image_set") {
    const previous = state.objects.images.find(
      (image) => image.id === operation.image.id,
    );
    if (operation.requireExisting && !previous)
      throw new Error("SPREADSHEET_IMAGE_MISSING");
    resolveAddress(state.workbook, state.sheets, operation.image);
    if (!state.media.has(operation.image.mediaId))
      throw new Error("SPREADSHEET_MEDIA_MISSING");
    state.objects.images = replaceObject(state.objects.images, {
      ...previous,
      ...operation.image,
    });
  } else if (operation.kind === "chart_set") {
    resolveAddress(state.workbook, state.sheets, operation.chart);
    assertSource(state, operation.chart.source);
    if (
      operation.chart.source.endColumn <= operation.chart.source.startColumn ||
      operation.chart.source.endRow <
        operation.chart.source.startRow + Number(operation.chart.headers)
    )
      throw new Error("SPREADSHEET_CHART_SOURCE_INVALID");
    const previous = state.objects.charts.find(
      (chart) => chart.id === operation.chart.id,
    );
    if (operation.chart.originalPart !== previous?.originalPart)
      throw new Error("SPREADSHEET_OBJECT_PROVENANCE_INVALID");
    state.objects.charts = replaceObject(state.objects.charts, operation.chart);
  } else if (operation.kind === "pivot_set") {
    const { pivot } = operation;
    resolveAddress(state.workbook, state.sheets, pivot.target);
    assertSource(state, pivot.source);
    const width = pivot.source.endColumn - pivot.source.startColumn + 1;
    const previous = state.objects.pivots.find((item) => item.id === pivot.id);
    if (pivot.originalPart !== previous?.originalPart)
      throw new Error("SPREADSHEET_OBJECT_PROVENANCE_INVALID");
    if (
      state.objects.pivots.some(
        (other) =>
          other.id !== pivot.id &&
          other.name.toLowerCase() === pivot.name.toLowerCase(),
      )
    )
      throw new Error("SPREADSHEET_PIVOT_NAME_EXISTS");
    if (
      new Set([...pivot.rows, ...pivot.columns]).size !==
      pivot.rows.length + pivot.columns.length
    )
      throw new Error("SPREADSHEET_PIVOT_FIELD_INVALID");
    if (
      [
        ...pivot.rows,
        ...pivot.columns,
        ...pivot.values.map((value) => value.field),
        ...pivot.filters.map((filter) => filter.field),
      ].some((field) => field >= width)
    )
      throw new Error("SPREADSHEET_PIVOT_FIELD_INVALID");
    const target = resolveAddress(state.workbook, state.sheets, pivot.target);
    if (
      pivot.source.sheetId === pivot.target.sheetId &&
      target.row >= pivot.source.startRow &&
      target.row <= pivot.source.endRow &&
      target.column >= pivot.source.startColumn &&
      target.column <= pivot.source.endColumn
    )
      throw new Error("SPREADSHEET_PIVOT_SOURCE_OVERLAP");
    state.objects.pivots = replaceObject(state.objects.pivots, pivot);
    refreshWorkbookPivots(state, journal);
    state.calculationPending = true;
  } else if (operation.kind === "image_remove") {
    if (
      operation.requireExisting &&
      !state.objects.images.some((image) => image.id === operation.id)
    )
      throw new Error("SPREADSHEET_IMAGE_MISSING");
    state.objects.images = state.objects.images.filter(
      (image) => image.id !== operation.id,
    );
  } else if (operation.kind === "chart_remove")
    state.objects.charts = state.objects.charts.filter(
      (chart) => chart.id !== operation.id,
    );
  else if (operation.kind === "pivot_remove") {
    clearPivotOutput(state, operation.id, journal);
    state.objects.pivots = state.objects.pivots.filter(
      (pivot) => pivot.id !== operation.id,
    );
    state.calculationPending = true;
  } else if (operation.kind === "pivot_refresh") {
    if (!state.objects.pivots.some((pivot) => pivot.id === operation.id))
      throw new Error("SPREADSHEET_PIVOT_MISSING");
    state.calculationPending = true;
  } else return false;
  return true;
}
