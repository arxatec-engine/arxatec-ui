import type { WorkbookFeatureProfile } from "./context.js";
import { xmlElements } from "../package/xml.js";
import { WORKBOOK_LIMITS } from "../domain/limits.js";
import { unsupportedWorkbookFeature } from "./types.js";
import { preservedDrawingSources } from "./drawing_graph.js";
import { restorePreservedDrawing } from "./drawing_preservation.js";
import {
  initializeDrawingImage,
  transformDrawingImage,
} from "./drawing_image.js";
import { cloneWorkbookElement } from "./workbook_xml.js";

export const drawingShapeProfile: WorkbookFeatureProfile = {
  inspect(context) {
    return preservedDrawingSources(context).length
      ? [{ code: "drawing_shapes", support: "preserved" }]
      : [];
  },
  initialize(context, state) {
    if (
      new Set(state.objects.images.map((image) => image.id)).size !==
      state.objects.images.length
    )
      throw new Error("SPREADSHEET_DRAWING_INVALID");
    for (const source of preservedDrawingSources(context)) {
      const sheet = state.sheets.find(
        (identity) => identity.originalPart === source.sheetPart,
      );
      const available = state.objects.images.filter(
        (image) => image.sheetId === sheet?.id,
      );
      const ambiguous = new Set<string>();
      if (state.objects.charts.some((chart) => chart.sheetId === sheet?.id))
        throw new Error("SPREADSHEET_DRAWING_INVALID");
      for (const anchor of source.anchors) {
        if (anchor.kind !== "picture" || !sheet) continue;
        const from = xmlElements(anchor.node, "from")[0];
        const row = Number(xmlElements(from, "row")[0]?.textContent);
        const column = Number(xmlElements(from, "col")[0]?.textContent);
        const original = context.parts.get(anchor.mediaPart!)!;
        const matches = available.filter((image) => {
          const media = state.media.get(image.mediaId);
          return (
            image.rowId === sheet.rows[row] &&
            image.columnId === sheet.columns[column] &&
            media?.bytes.length === original.length &&
            media.bytes.every((byte, position) => byte === original[position])
          );
        });
        if (matches.length > 1)
          for (const image of matches) ambiguous.add(image.id);
        const index = available.indexOf(matches[0]);
        if (index < 0) throw new Error("SPREADSHEET_DRAWING_INVALID");
        const image = available.splice(index, 1)[0];
        anchor.imageId = image.id;
        anchor.editable = !ambiguous.has(image.id);
        initializeDrawingImage(state, sheet!.id, anchor, image);
      }
      if (available.length) throw new Error("SPREADSHEET_DRAWING_INVALID");
    }
  },
  assertOperations(context, state, operations) {
    for (const source of preservedDrawingSources(context)) {
      const sheet = state.sheets.find(
        (identity) => identity.originalPart === source.sheetPart,
      );
      if (!sheet) continue;
      for (const operation of operations) {
        if (
          operation.kind === "chart_set" &&
          operation.chart.sheetId === sheet.id
        )
          throw unsupportedWorkbookFeature("drawing_shapes");
        if (
          ["sheet_rename", "sheet_remove", "sheet_move"].includes(
            operation.kind,
          )
        )
          throw unsupportedWorkbookFeature("drawing_shapes");
        if (
          operation.kind === "image_set" &&
          !state.objects.images.some(
            (image) => image.id === operation.image.id,
          ) &&
          state.objects.images.length +
            preservedDrawingSources(context)
              .flatMap((item) => item.anchors)
              .filter((item) => item.kind === "shape").length >=
            WORKBOOK_LIMITS.objects
        )
          throw new Error("SPREADSHEET_OBJECT_LIMIT");
        const sheetId =
          "sheetId" in operation
            ? operation.sheetId
            : "range" in operation
              ? operation.range.sheetId
              : undefined;
        if (
          sheetId === sheet.id &&
          [
            "axis_insert",
            "axis_remove",
            "sort",
            "sheet_duplicate",
            "dimension",
          ].includes(operation.kind)
        )
          throw unsupportedWorkbookFeature("drawing_shapes");
        if (operation.kind === "image_set") {
          const anchor = source.anchors.find(
            (entry) => entry.imageId === operation.image.id,
          );
          if (anchor)
            transformDrawingImage(
              state,
              anchor,
              operation.image,
              cloneWorkbookElement(anchor.node, context.document(source.part)),
            );
        }
        if (
          operation.kind === "image_remove" &&
          source.anchors.some(
            (entry) => entry.imageId === operation.id && !entry.editable,
          )
        )
          throw unsupportedWorkbookFeature("drawing_shapes");
      }
    }
  },
  finalize(context, state, output) {
    for (const source of preservedDrawingSources(context))
      restorePreservedDrawing(state, output, source);
  },
};
