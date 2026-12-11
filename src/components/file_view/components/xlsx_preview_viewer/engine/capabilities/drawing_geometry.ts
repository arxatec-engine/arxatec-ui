import type { Worksheet } from "exceljs";
import type { WorkbookXmlElement } from "./context.js";
import { elementChildren } from "./workbook_xml.js";
import { XML_NS, xmlElements } from "../package/xml.js";
import { WORKBOOK_LIMITS } from "../domain/limits.js";
import { unsupportedWorkbookFeature } from "./types.js";

export const DRAWING_EMU = 9525;

export function drawingAxisSize(
  sheet: Worksheet,
  axis: "row" | "column",
  index: number,
): number {
  const item =
    axis === "row" ? sheet.findRow(index + 1) : sheet.getColumn(index + 1);
  if (item?.hidden) return 0;
  const pixels =
    axis === "row"
      ? ((sheet.findRow(index + 1)?.height ??
          sheet.properties.defaultRowHeight ??
          15) *
          4) /
        3
      : (sheet.getColumn(index + 1).width ??
          sheet.properties.defaultColWidth ??
          8.43) *
          7 +
        5;
  if (!Number.isFinite(pixels) || pixels < 0)
    throw new Error("SPREADSHEET_ANCHOR_INVALID");
  return Math.round(Math.max(4, pixels) * DRAWING_EMU);
}

export function drawingAxisOffset(
  sheet: Worksheet,
  axis: "row" | "column",
  index: number,
): number {
  let offset = 0;
  for (let position = 0; position < index; position++)
    offset += drawingAxisSize(sheet, axis, position);
  return offset;
}

export function drawingMarker(node: WorkbookXmlElement, name: string) {
  const marker = elementChildren(node).find(
    (entry) =>
      entry.namespaceURI === XML_NS.drawing && entry.localName === name,
  );
  if (!marker) throw new Error("SPREADSHEET_ANCHOR_INVALID");
  const values = ["row", "col", "rowOff", "colOff"].map((key) => {
    const matches = xmlElements(marker, key).filter(
      (entry) => entry.namespaceURI === XML_NS.drawing,
    );
    if (matches.length !== 1 || !/^-?\d+$/.test(matches[0].textContent ?? ""))
      throw new Error("SPREADSHEET_ANCHOR_INVALID");
    const value = Number(matches[0].textContent);
    if (!Number.isSafeInteger(value))
      throw new Error("SPREADSHEET_ANCHOR_INVALID");
    return value;
  });
  return {
    node: marker,
    row: values[0],
    column: values[1],
    offsetY: values[2],
    offsetX: values[3],
  };
}

export function drawingGeometry(sheet: Worksheet, node: WorkbookXmlElement) {
  const from = drawingMarker(node, "from");
  const x = drawingAxisOffset(sheet, "column", from.column) + from.offsetX;
  const y = drawingAxisOffset(sheet, "row", from.row) + from.offsetY;
  let width: number, height: number;
  if (node.localName === "twoCellAnchor") {
    const to = drawingMarker(node, "to");
    width = drawingAxisOffset(sheet, "column", to.column) + to.offsetX - x;
    height = drawingAxisOffset(sheet, "row", to.row) + to.offsetY - y;
  } else {
    const extent = elementChildren(node).find(
      (entry) =>
        entry.namespaceURI === XML_NS.drawing && entry.localName === "ext",
    );
    width = Number(extent?.getAttribute("cx"));
    height = Number(extent?.getAttribute("cy"));
  }
  if (
    ![width, height].every((value) => Number.isSafeInteger(value) && value > 0)
  )
    throw new Error("SPREADSHEET_ANCHOR_INVALID");
  return {
    width: width / DRAWING_EMU,
    height: height / DRAWING_EMU,
    offsetX: from.offsetX / DRAWING_EMU,
    offsetY: from.offsetY / DRAWING_EMU,
  };
}

export function drawingEndMarker(
  sheet: Worksheet,
  axis: "row" | "column",
  coordinate: number,
) {
  const limit = axis === "row" ? WORKBOOK_LIMITS.rows : WORKBOOK_LIMITS.columns;
  if (!Number.isSafeInteger(coordinate) || coordinate < 0)
    throw unsupportedWorkbookFeature("drawing_shapes");
  let offset = coordinate;
  for (let index = 0; index < limit; index++) {
    const size = drawingAxisSize(sheet, axis, index);
    if ((size > 0 && offset < size) || (index === limit - 1 && offset === size))
      return { index, offset };
    offset -= size;
  }
  throw unsupportedWorkbookFeature("drawing_shapes");
}
