import type { WorkbookXmlElement } from "./context.js";
import type { PreservedDrawing } from "./drawing_graph.js";
import type { EngineState } from "../domain/state.js";
import type { WorkbookImage } from "../domain/types.js";
import { resolveAxisId } from "../workbook/identity.js";
import { XML_NS, xmlElements } from "../package/xml.js";
import { elementChildren } from "./workbook_xml.js";
import {
  DRAWING_EMU,
  drawingAxisOffset,
  drawingEndMarker,
  drawingGeometry,
  drawingMarker,
} from "./drawing_geometry.js";
import { unsupportedWorkbookFeature } from "./types.js";

type Anchor = PreservedDrawing["anchors"][number];

export function initializeDrawingImage(
  state: EngineState,
  sheetId: string,
  anchor: Anchor,
  image: WorkbookImage,
): void {
  const identity = state.sheets.find((sheet) => sheet.id === sheetId)!;
  const geometry = drawingGeometry(
    state.workbook.getWorksheet(identity.nativeId)!,
    anchor.node,
  );
  const crop = xmlElements(anchor.node, "srcRect").filter(
    (node) => node.namespaceURI === XML_NS.art,
  );
  const rectangle = crop[0];
  const transform = xmlElements(anchor.node, "xfrm").find(
    (node) => node.namespaceURI === XML_NS.art,
  );
  const transformed =
    transform &&
    (Number(transform.getAttribute("rot") || 0) !== 0 ||
      ["flipH", "flipV"].some((name) =>
        ["1", "true"].includes(transform.getAttribute(name) || ""),
      ));
  const values = ["l", "t", "r", "b"].map(
    (name) => Number(rectangle?.getAttribute(name) || "0") / 100000,
  );
  const supported =
    geometry.width >= 1 &&
    geometry.height >= 1 &&
    geometry.width <= 4096 &&
    geometry.height <= 4096 &&
    Math.abs(geometry.offsetX) <= 1_000_000 &&
    Math.abs(geometry.offsetY) <= 1_000_000 &&
    crop.length <= 1 &&
    values.every(
      (value) => Number.isFinite(value) && value >= 0 && value < 1,
    ) &&
    values[0] + values[2] <= 0.99 &&
    values[1] + values[3] <= 0.99;
  anchor.editable = supported && anchor.editable !== false;
  if (transformed) anchor.editable = false;
  if (supported) {
    Object.assign(image, geometry);
    image.description =
      xmlElements(anchor.node, "cNvPr")[0]?.getAttribute("descr") ?? "";
    if (rectangle)
      image.crop = {
        left: values[0],
        top: values[1],
        right: values[2],
        bottom: values[3],
      };
    else delete image.crop;
  }
  anchor.image = structuredClone(image);
}

export function transformDrawingImage(
  state: EngineState,
  anchor: Anchor,
  image: WorkbookImage,
  node: WorkbookXmlElement,
): void {
  const original = anchor.image;
  const fields: (keyof WorkbookImage)[] = [
    "sheetId",
    "rowId",
    "columnId",
    "width",
    "height",
    "description",
    "mediaId",
    "offsetX",
    "offsetY",
  ];
  if (
    original &&
    fields.every((field) => image[field] === original[field]) &&
    JSON.stringify(image.crop) === JSON.stringify(original.crop)
  )
    return;
  if (!original || !anchor.editable || original.sheetId !== image.sheetId)
    throw unsupportedWorkbookFeature("drawing_shapes");
  if (
    image.crop !== undefined &&
    JSON.stringify(image.crop) !== JSON.stringify(original.crop)
  )
    throw unsupportedWorkbookFeature("drawing_shapes");
  const identity = structuredClone(
    state.sheets.find((sheet) => sheet.id === image.sheetId)!,
  );
  const sheet = state.workbook.getWorksheet(identity.nativeId)!;
  const row = resolveAxisId(identity, "row", image.rowId);
  const column = resolveAxisId(identity, "column", image.columnId);
  if (row < 0 || column < 0) throw new Error("SPREADSHEET_CELL_MISSING");
  const moved =
    image.rowId !== original.rowId ||
    image.columnId !== original.columnId ||
    (image.offsetX ?? original.offsetX) !== original.offsetX ||
    (image.offsetY ?? original.offsetY) !== original.offsetY;
  const resized =
    image.width !== original.width || image.height !== original.height;
  if (moved || resized) {
    const from = drawingMarker(node, "from");
    const offsetX =
      image.offsetX === undefined
        ? from.offsetX
        : Math.round(image.offsetX * DRAWING_EMU);
    const offsetY =
      image.offsetY === undefined
        ? from.offsetY
        : Math.round(image.offsetY * DRAWING_EMU);
    const x = drawingAxisOffset(sheet, "column", column) + offsetX;
    const y = drawingAxisOffset(sheet, "row", row) + offsetY;
    const width = Math.round(image.width * DRAWING_EMU),
      height = Math.round(image.height * DRAWING_EMU);
    const endColumn = drawingEndMarker(sheet, "column", x + width);
    const endRow = drawingEndMarker(sheet, "row", y + height);
    xmlElements(from.node, "row")[0].textContent = String(row);
    xmlElements(from.node, "col")[0].textContent = String(column);
    xmlElements(from.node, "colOff")[0].textContent = String(offsetX);
    xmlElements(from.node, "rowOff")[0].textContent = String(offsetY);
    if (node.localName === "twoCellAnchor") {
      const to = drawingMarker(node, "to");
      for (const [name, value] of Object.entries({
        row: endRow.index,
        col: endColumn.index,
        rowOff: endRow.offset,
        colOff: endColumn.offset,
      }))
        xmlElements(to.node, name)[0].textContent = String(value);
    } else {
      const extent = elementChildren(node).find(
        (entry) =>
          entry.namespaceURI === XML_NS.drawing && entry.localName === "ext",
      )!;
      extent.setAttribute("cx", String(width));
      extent.setAttribute("cy", String(height));
    }
    const transform = xmlElements(node, "xfrm").find(
      (entry) => entry.namespaceURI === XML_NS.art,
    );
    if (transform) {
      const extent = xmlElements(transform, "ext")[0],
        offset = xmlElements(transform, "off")[0];
      extent?.setAttribute("cx", String(width));
      extent?.setAttribute("cy", String(height));
      offset?.setAttribute("x", String(x));
      offset?.setAttribute("y", String(y));
    }
  }
  if (image.description !== original.description)
    xmlElements(node, "cNvPr")[0].setAttribute("descr", image.description);
}
