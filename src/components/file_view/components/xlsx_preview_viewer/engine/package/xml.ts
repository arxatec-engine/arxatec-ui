import {
  DOMParser,
  XMLSerializer,
  type Document,
  type Element,
} from "@xmldom/xmldom";

export const XML_NS = {
  main: "http://schemas.openxmlformats.org/spreadsheetml/2006/main",
  rel: "http://schemas.openxmlformats.org/officeDocument/2006/relationships",
  package: "http://schemas.openxmlformats.org/package/2006/relationships",
  drawing:
    "http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing",
  chart: "http://schemas.openxmlformats.org/drawingml/2006/chart",
  art: "http://schemas.openxmlformats.org/drawingml/2006/main",
} as const;

export function readXml(value: string): Document {
  if (/<!DOCTYPE|<!ENTITY/i.test(value))
    throw new Error("SPREADSHEET_XML_INVALID");
  const parsed = new DOMParser({
    onError: () => {
      throw new Error("SPREADSHEET_XML_INVALID");
    },
  }).parseFromString(value, "application/xml");
  if (!parsed.documentElement) throw new Error("SPREADSHEET_XML_INVALID");
  return parsed;
}

export function xmlElements(root: Document | Element, name: string): Element[] {
  return Array.from(root.getElementsByTagNameNS("*", name));
}

export function xmlText(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

export function writeXml(value: Document | Element): string {
  return new XMLSerializer().serializeToString(value);
}

export function columnName(column: number): string {
  let result = "";
  for (let index = column + 1; index > 0; index = Math.floor((index - 1) / 26))
    result = String.fromCharCode(65 + ((index - 1) % 26)) + result;
  return result;
}

export function cellName(row: number, column: number): string {
  return `${columnName(column)}${row + 1}`;
}
