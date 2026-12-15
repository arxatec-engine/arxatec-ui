import type { WorkbookOperation } from "../domain/operations.js";
import type { EngineState } from "../domain/state.js";
import { WORKBOOK_LIMITS } from "../domain/limits.js";
import type { WorkbookJournal } from "../workbook/journal.js";
import { nativeWorksheetModel } from "../workbook/native.js";
import {
  extendAxis,
  resolveSheet,
  sheetIdentity,
} from "../workbook/identity.js";
import {
  transformFormula,
  transformWorkbookReferences,
} from "../formulas/references.js";

export function applySheetOperation(
  state: EngineState,
  operation: WorkbookOperation,
  journal: WorkbookJournal,
): boolean {
  if (
    ![
      "sheet_add",
      "sheet_rename",
      "sheet_remove",
      "sheet_move",
      "sheet_duplicate",
      "sheet_visibility",
    ].includes(operation.kind)
  )
    return false;
  journal.structure();
  const { workbook, sheets } = state;
  if (
    "name" in operation &&
    sheets.some(
      (sheet) => sheet.name.toLowerCase() === operation.name.toLowerCase(),
    )
  )
    throw new Error("SPREADSHEET_SHEET_NAME_EXISTS");
  if (operation.kind === "sheet_add" || operation.kind === "sheet_duplicate") {
    const id =
      operation.kind === "sheet_add" ? operation.sheetId : operation.newId;
    if (
      sheets.length >= WORKBOOK_LIMITS.sheets ||
      sheets.some((sheet) => sheet.id === id)
    )
      throw new Error("SPREADSHEET_WORKBOOK_LIMIT");
    const original =
      operation.kind === "sheet_duplicate"
        ? resolveSheet(workbook, sheets, operation.sheetId)
        : undefined;
    const copy = original?.sheet;
    const native = workbook.addWorksheet(operation.name);
    if (copy)
      native.model = {
        ...structuredClone(nativeWorksheetModel(copy)),
        id: native.id,
        name: operation.name,
      };
    const identity = sheetIdentity(native, id);
    if (original) {
      extendAxis(identity, "row", original.identity.rows.length);
      extendAxis(identity, "column", original.identity.columns.length);
      native.eachRow((row) =>
        row.eachCell((cell) => {
          if (cell.formula)
            cell.value = {
              formula: transformFormula(cell.formula, identity.name, {
                kind: "rename",
                sheet: original.identity.name,
                name: identity.name,
              }),
            };
        }),
      );
      const anchor = (rowId: string, columnId: string) => ({
        rowId: identity.rows[original.identity.rows.indexOf(rowId)],
        columnId: identity.columns[original.identity.columns.indexOf(columnId)],
      });
      const images = state.objects.images
        .filter((image) => image.sheetId === original.identity.id)
        .map((image, index) => ({
          ...image,
          id: `copy:${id}:image:${index}`,
          sheetId: id,
          ...anchor(image.rowId, image.columnId),
        }));
      const charts = state.objects.charts
        .filter((chart) => chart.sheetId === original.identity.id)
        .map((chart, index) => ({
          ...chart,
          id: `copy:${id}:chart:${index}`,
          sheetId: id,
          ...anchor(chart.rowId, chart.columnId),
          source:
            chart.source.sheetId === original.identity.id
              ? { ...chart.source, sheetId: id }
              : chart.source,
        }));
      const pivotNames = new Set(
        state.objects.pivots.map((pivot) => pivot.name.toLowerCase()),
      );
      let nextPivot = state.objects.pivots.length + 1;
      const pivots = state.objects.pivots
        .filter((pivot) => pivot.target.sheetId === original.identity.id)
        .map((pivot, index) => {
          const copiedId = `copy:${id}:pivot:${index}`;
          while (pivotNames.has(`pivot${nextPivot}`)) nextPivot++;
          const name = `Pivot${nextPivot++}`;
          pivotNames.add(name.toLowerCase());
          const output = state.pivotRanges.get(pivot.id);
          if (output)
            state.pivotRanges.set(copiedId, { ...output, sheetId: id });
          const cache = state.pivotCaches.get(pivot.id);
          if (cache) state.pivotCaches.set(copiedId, cache);
          const report = state.pivotReports.get(pivot.id);
          if (report)
            state.pivotReports.set(copiedId, {
              ...report,
              range: { ...report.range, sheetId: id },
            });
          return {
            ...pivot,
            id: copiedId,
            name,
            target: {
              sheetId: id,
              ...anchor(pivot.target.rowId, pivot.target.columnId),
            },
            fieldIds:
              pivot.source.sheetId === original.identity.id
                ? pivot.fieldIds?.map(
                    (columnId) =>
                      identity.columns[
                        original.identity.columns.indexOf(columnId)
                      ],
                  )
                : pivot.fieldIds,
            source:
              pivot.source.sheetId === original.identity.id
                ? { ...pivot.source, sheetId: id }
                : pivot.source,
          };
        });
      for (const [existing, copies] of [
        [state.objects.images, images],
        [state.objects.charts, charts],
        [state.objects.pivots, pivots],
      ])
        if (existing.length + copies.length > WORKBOOK_LIMITS.objects)
          throw new Error("SPREADSHEET_OBJECT_LIMIT");
      state.objects.images.push(...images);
      state.objects.charts.push(...charts);
      state.objects.pivots.push(...pivots);
    }
    const after =
      operation.kind === "sheet_add" ? operation.afterId : operation.sheetId;
    const position = after
      ? sheets.findIndex((sheet) => sheet.id === after) + 1
      : sheets.length;
    if (after && !position) throw new Error("SPREADSHEET_SHEET_MISSING");
    sheets.splice(position, 0, identity);
  } else if (operation.kind === "sheet_rename") {
    const { identity, sheet } = resolveSheet(
      workbook,
      sheets,
      operation.sheetId,
    );
    transformWorkbookReferences(
      workbook,
      { kind: "rename", sheet: identity.name, name: operation.name },
      () => undefined,
    );
    sheet.name = operation.name;
    identity.name = operation.name;
  } else if (operation.kind === "sheet_visibility") {
    const { identity, sheet } = resolveSheet(
      workbook,
      sheets,
      operation.sheetId,
    );
    if (
      identity.state === "visible" &&
      operation.state !== "visible" &&
      sheets.filter((entry) => entry.state === "visible").length === 1
    )
      throw new Error("SPREADSHEET_LAST_VISIBLE_SHEET");
    identity.state = operation.state;
    sheet.state = operation.state;
  } else if (operation.kind === "sheet_remove") {
    const { identity, sheet } = resolveSheet(
      workbook,
      sheets,
      operation.sheetId,
    );
    if (
      identity.state === "visible" &&
      sheets.filter((entry) => entry.state === "visible").length === 1
    )
      throw new Error("SPREADSHEET_LAST_VISIBLE_SHEET");
    if (
      state.objects.charts.some(
        (chart) =>
          chart.source.sheetId === identity.id && chart.sheetId !== identity.id,
      ) ||
      state.objects.pivots.some(
        (pivot) =>
          pivot.source.sheetId === identity.id &&
          pivot.target.sheetId !== identity.id,
      )
    )
      throw new Error("SPREADSHEET_SHEET_REFERENCED");
    transformWorkbookReferences(
      workbook,
      { kind: "remove", sheet: identity.name },
      () => undefined,
    );
    workbook.removeWorksheet(sheet.id);
    sheets.splice(sheets.indexOf(identity), 1);
    state.objects.images = state.objects.images.filter(
      (image) => image.sheetId !== identity.id,
    );
    state.objects.charts = state.objects.charts.filter(
      (chart) => chart.sheetId !== identity.id,
    );
    for (const pivot of state.objects.pivots)
      if (pivot.target.sheetId === identity.id) {
        state.pivotRanges.delete(pivot.id);
        state.pivotReports.delete(pivot.id);
        state.pivotCaches.delete(pivot.id);
      }
    state.objects.pivots = state.objects.pivots.filter(
      (pivot) => pivot.target.sheetId !== identity.id,
    );
  } else if (operation.kind === "sheet_move") {
    const { identity } = resolveSheet(workbook, sheets, operation.sheetId);
    if (operation.afterId === identity.id) return true;
    if (
      operation.afterId !== null &&
      !sheets.some((sheet) => sheet.id === operation.afterId)
    )
      throw new Error("SPREADSHEET_SHEET_MISSING");
    sheets.splice(sheets.indexOf(identity), 1);
    sheets.splice(
      operation.afterId === null
        ? 0
        : sheets.findIndex((sheet) => sheet.id === operation.afterId) + 1,
      0,
      identity,
    );
  }
  state.calculationPending = true;
  return true;
}
