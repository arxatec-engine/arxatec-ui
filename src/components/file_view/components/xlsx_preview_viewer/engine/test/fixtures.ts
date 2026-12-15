import { Buffer } from "node:buffer";
import { posix } from "node:path";
import { DOMParser, type Element as XmlElement } from "@xmldom/xmldom";
import ExcelJS from "exceljs";
import JSZip from "jszip";

import type { SheetIdentity, WorkbookMedia } from "../domain/types.js";

const RELATIONSHIP_NAMESPACE =
  "http://schemas.openxmlformats.org/officeDocument/2006/relationships";

export const workbookFixture = async (): Promise<Uint8Array<ArrayBuffer>> => {
  const workbook = new ExcelJS.Workbook();
  const data = workbook.addWorksheet("Datos");
  data.addRows([
    ["Item", "Qty", "Price"],
    ["Pencil", 2, 4],
    ["Pen", 3, 6],
    ["Paper", 4, 1],
  ]);
  data.getCell("H10").value = "extent";

  const summary = workbook.addWorksheet("Resumen");
  summary.getCell("A1").value = { formula: "Datos!B2*Datos!C2", result: 8 };
  summary.getCell("A2").value = 0;
  summary.getCell("A3").value = false;
  summary.getCell("H10").value = "extent";

  const hidden = workbook.addWorksheet("Oculta", { state: "hidden" });
  hidden.getCell("A1").value = "private";
  hidden.getCell("H10").value = "extent";
  return Uint8Array.from(new Uint8Array(await workbook.xlsx.writeBuffer()));
};

export const pngFixture = (): WorkbookMedia => ({
  id: "media-pixel",
  extension: "png",
  bytes: Uint8Array.from(Buffer.from(
    "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
    "base64",
  )),
});

export const sheetNamed = (sheets: SheetIdentity[], name: string): SheetIdentity => {
  const sheet = sheets.find((candidate) => candidate.name === name);
  if (!sheet) throw new Error(`Missing sheet: ${name}`);
  return sheet;
};

export const openWithExcel = async (bytes: Uint8Array): Promise<ExcelJS.Workbook> => {
  const workbook = new ExcelJS.Workbook();
  await workbook.xlsx.load(Uint8Array.from(bytes).buffer);
  return workbook;
};

export const readPart = async (zip: JSZip, name: string): Promise<string> => {
  const part = zip.file(name);
  if (!part) throw new Error(`Missing XLSX part: ${name}`);
  return part.async("string");
};

export const xmlElements = (xml: string, localName: string): XmlElement[] => {
  const document = new DOMParser().parseFromString(xml, "application/xml");
  return Array.from(document.getElementsByTagNameNS("*", localName));
};

const relationshipPart = (source: string): string =>
  posix.join(posix.dirname(source), "_rels", `${posix.basename(source)}.rels`);

const resolveTarget = (source: string, target: string): string =>
  target.startsWith("/")
    ? target.slice(1)
    : posix.normalize(posix.join(posix.dirname(source), target));

export const relatedParts = async (
  zip: JSZip,
  source: string,
  type: string,
): Promise<string[]> => {
  const relations = zip.file(relationshipPart(source));
  if (!relations) return [];
  return xmlElements(await relations.async("string"), "Relationship")
    .filter((item) => item.getAttribute("Type")?.endsWith(`/${type}`))
    .filter((item) => item.getAttribute("TargetMode") !== "External")
    .map((item) => resolveTarget(source, item.getAttribute("Target") ?? ""));
};

export const worksheetPart = async (zip: JSZip, name: string): Promise<string> => {
  const workbookPart = "xl/workbook.xml";
  const sheet = xmlElements(await readPart(zip, workbookPart), "sheet")
    .find((item) => item.getAttribute("name") === name);
  if (!sheet) throw new Error(`Missing worksheet in workbook XML: ${name}`);
  const id = sheet.getAttributeNS(RELATIONSHIP_NAMESPACE, "id");
  const relation = xmlElements(await readPart(zip, relationshipPart(workbookPart)), "Relationship")
    .find((item) => item.getAttribute("Id") === id);
  if (!relation) throw new Error(`Missing relationship for worksheet: ${name}`);
  return resolveTarget(workbookPart, relation.getAttribute("Target") ?? "");
};
