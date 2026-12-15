import { xmlElements } from "../package/xml.js";
import type { WorkbookFeatureProfile } from "./context.js";
import {
  externalWorkbookGraph,
  formulaUsesExternalName,
} from "./external_graph.js";
import { preserveExternalWorkbooks } from "./external_preservation.js";
import { unsupportedWorkbookFeature } from "./types.js";
import { cachedExternalFormulaCells } from "./external_calculation.js";

export const externalWorkbookProfile: WorkbookFeatureProfile = {
  inspect(context) {
    const graph = externalWorkbookGraph(context);
    if (!graph.references.length) return [];
    return [
      {
        code: graph.unsupported
          ? "external_data_source"
          : "external_workbook_links",
        support: graph.unsupported ? "unsupported" : "preserved",
      },
    ];
  },
  preserve: preserveExternalWorkbooks,
  assertOperations(context, state, operations) {
    const graph = externalWorkbookGraph(context);
    if (!graph.references.length) return;
    for (const operation of operations) {
      if (
        graph.opaqueNames &&
        [
          "axis_insert",
          "axis_remove",
          "sort",
          "sheet_rename",
          "sheet_remove",
          "sheet_duplicate",
        ].includes(operation.kind)
      )
        throw unsupportedWorkbookFeature("external_scoped_names");
      if (state.objects.charts.length || state.objects.pivots.length) {
        const inputs =
          operation.kind === "cell"
            ? [operation.input]
            : operation.kind === "paste"
              ? operation.values.flat()
              : [];
        const names = graph.names.map(
          (node) => node.getAttribute("name") ?? "",
        );
        if (
          inputs.some(
            (input) =>
              input.startsWith("=") && formulaUsesExternalName(input, names),
          )
        )
          throw unsupportedWorkbookFeature("external_calculation");
      }
      if (
        ["chart_set", "pivot_set", "pivot_refresh"].includes(operation.kind) &&
        cachedExternalFormulaCells(state).size
      )
        throw unsupportedWorkbookFeature("external_calculation");
      if (operation.kind === "sort") {
        const identity = state.sheets.find(
          (sheet) => sheet.id === operation.range.sheetId,
        );
        let formulas = false;
        state.workbook.getWorksheet(identity!.nativeId)!.eachRow((row) =>
          row.eachCell((cell) => {
            if (
              row.number - 1 >= operation.range.startRow &&
              row.number - 1 <= operation.range.endRow &&
              Number(cell.col) - 1 >= operation.range.startColumn &&
              Number(cell.col) - 1 <= operation.range.endColumn &&
              cell.formula
            )
              formulas = true;
          }),
        );
        if (formulas) throw unsupportedWorkbookFeature("external_calculation");
      }
      if (
        ["sheet_duplicate", "sheet_remove"].includes(operation.kind) &&
        graph.names.some((node) => node.hasAttribute("localSheetId"))
      )
        throw unsupportedWorkbookFeature("external_scoped_names");
      if (operation.kind === "sheet_duplicate") {
        const identity = state.sheets.find(
          (sheet) => sheet.id === operation.sheetId,
        );
        let formulas = false;
        state.workbook.getWorksheet(identity!.nativeId)!.eachRow((row) =>
          row.eachCell((cell) => {
            if (cell.formula) formulas = true;
          }),
        );
        if (formulas) throw unsupportedWorkbookFeature("external_calculation");
      }
      if (
        !["axis_insert", "axis_remove", "sort", "merge"].includes(
          operation.kind,
        )
      )
        continue;
      if (!("sheetId" in operation) && !("range" in operation)) continue;
      const id =
        "sheetId" in operation
          ? operation.sheetId
          : "range" in operation
            ? operation.range.sheetId
            : "";
      const identity = state.sheets.find((sheet) => sheet.id === id);
      if (
        identity?.originalPart &&
        xmlElements(context.document(identity.originalPart), "extLst").length
      )
        throw unsupportedWorkbookFeature("worksheet_extensions");
    }
  },
};
