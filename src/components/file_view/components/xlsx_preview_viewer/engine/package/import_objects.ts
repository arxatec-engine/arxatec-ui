import type { EngineState } from "../domain/state.js";
import type { WorkbookMedia } from "../domain/types.js";
import { extendAxis } from "../workbook/identity.js";
import { assertWorkbookMedia } from "../workbook/media.js";
import { readXml, xmlElements, XML_NS } from "./xml.js";
import { partText } from "./zip.js";
import { readRelationships, relationshipTarget } from "./relationships.js";
import { importChart } from "./import_charts.js";
import { elementChildren } from "../capabilities/workbook_xml.js";
import { isPreservedDrawingShape } from "../capabilities/drawing_graph.js";
import { preservedDrawingSources } from "../capabilities/drawing_graph.js";
import { initializeDrawingImage } from "../capabilities/drawing_image.js";
import { unsupportedWorkbookFeature } from "../capabilities/types.js";
import type { PreservedDrawing } from "../capabilities/drawing_graph.js";
import { importPivot } from "./import_pivots.js";

export function readWorkbookObjects(state: EngineState): void {
  for (const sheet of state.sheets) {
    if (!sheet.originalPart) continue;
    const relations = readRelationships(state.parts, sheet.originalPart);
    for (const relationship of relations) {
      if (relationship.external) continue;
      const part = relationshipTarget(sheet.originalPart, relationship.target);
      if (relationship.type.endsWith("/pivotTable"))
        state.objects.pivots.push(importPivot(state, part, sheet.id));
      if (!relationship.type.endsWith("/drawing")) continue;
      const document = readXml(partText(state.parts, part));
      const links = readRelationships(state.parts, part);
      for (const [index, anchor] of elementChildren(
        document.documentElement!,
      ).entries()) {
        if (isPreservedDrawingShape(state.features.context, part, index))
          continue;
        if (
          !["oneCellAnchor", "twoCellAnchor"].includes(anchor.localName ?? "")
        )
          throw new Error("SPREADSHEET_DRAWING_UNSUPPORTED");
        const from = xmlElements(anchor, "from")[0];
        const row = Number(from && xmlElements(from, "row")[0]?.textContent);
        const column = Number(from && xmlElements(from, "col")[0]?.textContent);
        const ext = xmlElements(anchor, "ext")[0];
        if (
          !Number.isInteger(row) ||
          !Number.isInteger(column) ||
          row < 0 ||
          column < 0
        )
          throw new Error("SPREADSHEET_ANCHOR_INVALID");
        extendAxis(sheet, "row", Math.max(sheet.rows.length, row + 1));
        extendAxis(sheet, "column", Math.max(sheet.columns.length, column + 1));
        const position = {
          sheetId: sheet.id,
          rowId: sheet.rows[row],
          columnId: sheet.columns[column],
          width: ext?.getAttribute("cx")
            ? Number(ext.getAttribute("cx")) / 9525
            : 480,
          height: ext?.getAttribute("cy")
            ? Number(ext.getAttribute("cy")) / 9525
            : 280,
        };
        const picture = xmlElements(anchor, "blip")[0];
        const chart = xmlElements(anchor, "chart")[0];
        const id =
          picture?.getAttributeNS(XML_NS.rel, "embed") ??
          chart?.getAttributeNS(XML_NS.rel, "id");
        const link = links.find((entry) => entry.id === id && !entry.external);
        if (!link) throw new Error("SPREADSHEET_DRAWING_UNSUPPORTED");
        const target = relationshipTarget(part, link.target);
        if (chart)
          state.objects.charts.push(importChart(state, target, position));
        else {
          const extension = /\.png$/i.test(target)
            ? "png"
            : /\.jpe?g$/i.test(target)
              ? "jpeg"
              : undefined;
          const bytes = state.parts.get(target);
          if (!extension || !bytes)
            throw new Error("SPREADSHEET_MEDIA_INVALID");
          const media: WorkbookMedia = {
            id: `media:${target.replace(/\//g, ":")}`,
            extension,
            bytes,
          };
          assertWorkbookMedia(media);
          state.media.set(media.id, media);
          const image = {
            ...position,
            id: `image:${sheet.id}:${state.objects.images.length}`,
            mediaId: media.id,
            description:
              xmlElements(anchor, "cNvPr")[0]?.getAttribute("descr") ?? "",
          };
          const native: PreservedDrawing["anchors"][number] = {
            kind: "picture",
            node: anchor,
          };
          initializeDrawingImage(state, sheet.id, native, image);
          if (
            !native.editable &&
            !preservedDrawingSources(state.features.context).some(
              (source) => source.part === part,
            )
          )
            throw unsupportedWorkbookFeature("drawing_shapes");
          state.objects.images.push(image);
        }
      }
    }
  }
}
