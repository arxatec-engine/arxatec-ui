import { Buffer } from "node:buffer";
import { DOMParser, XMLSerializer, type Document } from "@xmldom/xmldom";
import ExcelJS from "exceljs";
import JSZip from "jszip";

import { pngFixture, readPart, worksheetPart } from "./fixtures.js";

export const MAIN_NS = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
export const REL_NS = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
export const PACKAGE_REL_NS = "http://schemas.openxmlformats.org/package/2006/relationships";
export const CONTENT_NS = "http://schemas.openxmlformats.org/package/2006/content-types";
export const MC_NS = "http://schemas.openxmlformats.org/markup-compatibility/2006";
export const X15_NS = "http://schemas.microsoft.com/office/spreadsheetml/2010/11/main";
export const X15AC_NS = "http://schemas.microsoft.com/office/spreadsheetml/2010/11/ac";
export const DRAWING_NS = "http://schemas.openxmlformats.org/drawingml/2006/spreadsheetDrawing";
export const ART_NS = "http://schemas.openxmlformats.org/drawingml/2006/main";
const XMLNS_NS = "http://www.w3.org/2000/xmlns/";

export const EXTERNAL_FORMULAS = ["'[1]ExternalData'!$A$1", "'[2]OtherData'!$A$1"];
export const EXTERNAL_TYPED_CELLS = [
  { address: "D1", source: "A2", formula: "'[1]ExternalData'!$A$2", result: "cached text", value: "cached text", type: "str", xml: "cached text" },
  { address: "D2", source: "A3", formula: "'[1]ExternalData'!$A$3", result: true, value: true, type: "b", xml: "1" },
  { address: "E1", source: "A4", formula: "'[1]ExternalData'!$A$4", result: { error: "#N/A" }, value: "#N/A", type: "e", xml: "#N/A" },
] as const;
export const EXTERNAL_BOOKS = [
  { sheet: "ExternalData", name: "RemoteValue", cached: "42", target: "https://first.invalid/source.xlsx" },
  { sheet: "OtherData", name: "RemoteOther", cached: "84", target: "https://second.invalid/source.xlsx" },
];

const parsePart = async (zip: JSZip, name: string): Promise<Document> =>
  new DOMParser().parseFromString(await readPart(zip, name), "application/xml");

const savePart = (zip: JSZip, name: string, document: Document): void => {
  zip.file(name, new XMLSerializer().serializeToString(document));
};

const baseWorkbook = async (
  externalFormula = false,
  offsetName = false,
  setup?: (workbook: ExcelJS.Workbook, sheet: ExcelJS.Worksheet) => void,
): Promise<JSZip> => {
  const workbook = new ExcelJS.Workbook();
  workbook.views = [{
    x: 0, y: 0, width: 20000, height: 10000, firstSheet: 0, activeTab: 0, visibility: "visible",
  }];
  const sheet = workbook.addWorksheet("Data");
  sheet.getCell("A1").value = 7;
  sheet.getCell("C1").value = 5;
  if (externalFormula) {
    sheet.getCell("B1").value = { formula: EXTERNAL_FORMULAS[0], result: 42 };
    sheet.getCell("B2").value = { formula: EXTERNAL_FORMULAS[1], result: 84 };
    for (const cell of EXTERNAL_TYPED_CELLS)
      sheet.getCell(cell.address).value = { formula: cell.formula, result: cell.result };
  }
  if (offsetName) {
    sheet.getCell("F1").value = { formula: "Prior*2", result: 84 };
    workbook.addWorksheet("Inputs").getCell("B2").value = { formula: EXTERNAL_FORMULAS[0], result: 42 };
  }
  setup?.(workbook, sheet);
  return JSZip.loadAsync(await workbook.xlsx.writeBuffer());
};

const bytesOf = async (zip: JSZip): Promise<Uint8Array<ArrayBuffer>> =>
  Uint8Array.from(await zip.generateAsync({ type: "uint8array" }));

export const absPathValue = (index: number): string => `file:///C:/synthetic/book-${index}.xlsx`;

export const absPathFixture = async (
  aliases: string[],
  requiresNamespace = X15_NS,
): Promise<Uint8Array<ArrayBuffer>> => {
  const zip = await baseWorkbook();
  const part = "xl/workbook.xml";
  const document = await parsePart(zip, part);
  const root = document.documentElement;
  if (!root) throw new Error("Synthetic workbook has no root element");
  root.setAttributeNS(XMLNS_NS, "xmlns:mc", MC_NS);
  root.setAttributeNS(XMLNS_NS, "xmlns:x15", X15_NS);
  root.setAttributeNS(XMLNS_NS, "xmlns:x15ac", X15AC_NS);
  root.setAttributeNS(MC_NS, "mc:Ignorable", "x15ac");
  const views = document.getElementsByTagNameNS(MAIN_NS, "bookViews")[0];
  if (!views) throw new Error("Synthetic workbook is missing bookViews");
  aliases.forEach((alias, index) => {
    const block = document.createElementNS(MC_NS, "mc:AlternateContent");
    const choice = document.createElementNS(MC_NS, "mc:Choice");
    if (alias !== "x15" || requiresNamespace !== X15_NS)
      choice.setAttributeNS(XMLNS_NS, `xmlns:${alias}`, requiresNamespace);
    choice.setAttribute("Requires", alias);
    const path = document.createElementNS(X15AC_NS, "x15ac:absPath");
    path.setAttribute("url", absPathValue(index));
    choice.appendChild(path);
    block.appendChild(choice);
    root.insertBefore(block, views);
  });
  savePart(zip, part, document);
  return bytesOf(zip);
};

export const externalBookFixture = async (
  offsetName = false,
  setup?: (workbook: ExcelJS.Workbook, sheet: ExcelJS.Worksheet) => void,
): Promise<Uint8Array<ArrayBuffer>> => {
  const zip = await baseWorkbook(true, offsetName, setup);
  const workbookPart = "xl/workbook.xml";
  const workbook = await parsePart(zip, workbookPart);
  const root = workbook.documentElement;
  if (!root) throw new Error("Synthetic workbook has no root element");
  root.setAttributeNS(XMLNS_NS, "xmlns:r", REL_NS);
  const refs = workbook.createElementNS(MAIN_NS, "externalReferences");
  const names = workbook.createElementNS(MAIN_NS, "definedNames");
  const appendName = (name: string, value: string, sheetId?: number) => {
    const node = workbook.createElementNS(MAIN_NS, "definedName");
    node.setAttribute("name", name);
    if (sheetId !== undefined) node.setAttribute("localSheetId", String(sheetId));
    node.appendChild(workbook.createTextNode(value));
    names.appendChild(node);
  };
  appendName("LocalValue", "Data!$A$1");
  appendName("GlobalRemote", EXTERNAL_FORMULAS[0]);
  appendName("SheetRemote", EXTERNAL_FORMULAS[1], 0);
  if (offsetName) appendName("Prior", "OFFSET(Inputs!$B$2,0,0)", 0);
  const calc = workbook.getElementsByTagNameNS(MAIN_NS, "calcPr")[0];
  if (!calc) throw new Error("Synthetic workbook is missing calcPr");
  root.insertBefore(refs, calc);
  root.insertBefore(names, calc);

  const relsPart = "xl/_rels/workbook.xml.rels";
  const rels = await parsePart(zip, relsPart);
  const typesPart = "[Content_Types].xml";
  const types = await parsePart(zip, typesPart);
  const relationsRoot = rels.documentElement;
  const typesRoot = types.documentElement;
  if (!relationsRoot || !typesRoot) throw new Error("Synthetic package has no relationship or content-type root");
  EXTERNAL_BOOKS.forEach((book, index) => {
    const number = index + 1;
    const id = `externalRel${number}`;
    const reference = workbook.createElementNS(MAIN_NS, "externalReference");
    reference.setAttributeNS(REL_NS, "r:id", id);
    refs.appendChild(reference);
    const relation = rels.createElementNS(PACKAGE_REL_NS, "Relationship");
    relation.setAttribute("Id", id);
    relation.setAttribute("Type", `${REL_NS}/externalLink`);
    relation.setAttribute("Target", `externalLinks/externalLink${number}.xml`);
    relationsRoot.appendChild(relation);
    const type = types.createElementNS(CONTENT_NS, "Override");
    type.setAttribute("PartName", `/xl/externalLinks/externalLink${number}.xml`);
    type.setAttribute("ContentType", "application/vnd.openxmlformats-officedocument.spreadsheetml.externalLink+xml");
    typesRoot.appendChild(type);
    const typedCache = index === 0 ? EXTERNAL_TYPED_CELLS.map((cell, row) =>
      `<row r="${row + 2}"><cell r="${cell.source}" t="${cell.type}"><v>${cell.xml}</v></cell></row>`,
    ).join("") : "";
    zip.file(`xl/externalLinks/externalLink${number}.xml`,
      `<?xml version="1.0" encoding="UTF-8"?><externalLink xmlns="${MAIN_NS}" xmlns:r="${REL_NS}">` +
      `<externalBook r:id="source"><sheetNames><sheetName val="${book.sheet}"/></sheetNames>` +
      `<definedNames><definedName name="${book.name}" refersTo="'${book.sheet}'!$A$1"/></definedNames>` +
      `<sheetDataSet><sheetData sheetId="0"><row r="1"><cell r="A1" t="n"><v>${book.cached}</v>` +
      `</cell></row>${typedCache}</sheetData></sheetDataSet></externalBook></externalLink>`);
    zip.file(`xl/externalLinks/_rels/externalLink${number}.xml.rels`,
      `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="${PACKAGE_REL_NS}">` +
      `<Relationship Id="source" Type="${REL_NS}/externalLinkPath" Target="${book.target}" TargetMode="External"/>` +
      `</Relationships>`);
  });
  savePart(zip, workbookPart, workbook);
  savePart(zip, relsPart, rels);
  savePart(zip, typesPart, types);
  return bytesOf(zip);
};

export const homonymousNamesFixture = async (): Promise<Uint8Array<ArrayBuffer>> => {
  const zip = await JSZip.loadAsync(await externalBookFixture(false, (workbook) => {
    workbook.addWorksheet("Inputs").getCell("A1").value = 11;
  }));
  const part = "xl/workbook.xml";
  const workbook = await parsePart(zip, part);
  const names = workbook.getElementsByTagNameNS(MAIN_NS, "definedNames")[0];
  if (!names) throw new Error("Synthetic workbook is missing defined names");
  for (const [name, scope, expression] of [
    ["Homonym", null, EXTERNAL_FORMULAS[0]],
    ["Homonym", "0", "Data!$A$1"],
    ["Homonym", "1", "Inputs!$A$1"],
    ["LocalOnly", "1", "Inputs!$A$1"],
    ["GlobalOnly", null, "Data!$C$1"],
  ]) {
    const node = workbook.createElementNS(MAIN_NS, "definedName");
    node.setAttribute("name", name!);
    if (scope !== null) node.setAttribute("localSheetId", scope);
    node.appendChild(workbook.createTextNode(expression!));
    names.appendChild(node);
  }
  savePart(zip, part, workbook);
  return bytesOf(zip);
};

export const threeDimensionalFixture = async (): Promise<Uint8Array<ArrayBuffer>> =>
  externalBookFixture(false, (workbook, sheet) => {
    for (const address of ["B1", "B2", "D1", "D2", "E1"]) sheet.getCell(address).value = null;
    workbook.addWorksheet("Start").getCell("A1").value = 1;
    workbook.addWorksheet("Middle").getCell("A1").value = { formula: EXTERNAL_FORMULAS[0], result: 42 };
    workbook.addWorksheet("End").getCell("A1").value = 3;
    sheet.getCell("F1").value = { formula: "SUM(Start:End!A1)", result: 46 };
    sheet.getCell("F2").value = { formula: "F1*2", result: 92 };
  });

export const calculationTransitionFixture = async (): Promise<Uint8Array<ArrayBuffer>> => {
  const zip = await JSZip.loadAsync(await externalBookFixture(false, (_workbook, sheet) => {
    sheet.getCell("A1").value = { formula: EXTERNAL_FORMULAS[0], result: 42 };
    sheet.getCell("B1").value = { formula: "A1+1", result: 43 };
  }));
  const part = "xl/workbook.xml";
  const workbook = await parsePart(zip, part);
  const localName = Array.from(workbook.getElementsByTagNameNS(MAIN_NS, "definedName"))
    .find((node) => node.getAttribute("name") === "LocalValue");
  if (!localName) throw new Error("Synthetic workbook is missing its local name");
  localName.parentNode!.removeChild(localName);
  savePart(zip, part, workbook);
  return bytesOf(zip);
};

export const sortExternalDependencyFixture = async (): Promise<Uint8Array<ArrayBuffer>> => {
  const zip = await JSZip.loadAsync(await externalBookFixture(false, (_workbook, sheet) => {
    sheet.getCell("A1").value = { formula: EXTERNAL_FORMULAS[0], result: 42 };
    sheet.getCell("A2").value = 7;
    sheet.getCell("B1").value = 100;
    sheet.getCell("B2").value = { formula: "A2", result: 7 };
    sheet.getCell("C1").value = 2;
    sheet.getCell("C2").value = 1;
    for (const address of ["D1", "D2", "E1"]) sheet.getCell(address).value = null;
  }));
  const part = "xl/workbook.xml";
  const workbook = await parsePart(zip, part);
  const localName = Array.from(workbook.getElementsByTagNameNS(MAIN_NS, "definedName"))
    .find((node) => node.getAttribute("name") === "LocalValue");
  if (!localName) throw new Error("Synthetic workbook is missing its local name");
  localName.parentNode!.removeChild(localName);
  savePart(zip, part, workbook);
  return bytesOf(zip);
};

export const localFormulaBatchFixture = async (withExternal: boolean): Promise<Uint8Array<ArrayBuffer>> => {
  const setup = (workbook: ExcelJS.Workbook, sheet: ExcelJS.Worksheet) => {
    sheet.getCell("A1").value = 1;
    sheet.getCell("A2").value = 7;
    sheet.getCell("B1").value = 100;
    sheet.getCell("B2").value = { formula: "A2", result: 7 };
    sheet.getCell("C1").value = 2;
    sheet.getCell("C2").value = 1;
    for (const address of ["D1", "D2", "E1"]) sheet.getCell(address).value = null;
    const values = workbook.addWorksheet("Values");
    values.getCell("A1").value = 5;
    values.getCell("A2").value = 6;
  };
  if (!withExternal) return bytesOf(await baseWorkbook(false, false, setup));
  const zip = await JSZip.loadAsync(await externalBookFixture(false, setup));
  const part = "xl/workbook.xml";
  const workbook = await parsePart(zip, part);
  const names = Array.from(workbook.getElementsByTagNameNS(MAIN_NS, "definedName"));
  for (const name of names)
    if (name.getAttribute("name") !== "GlobalRemote") name.parentNode!.removeChild(name);
  savePart(zip, part, workbook);
  return bytesOf(zip);
};

export const strictExternalNamesFixture = async (): Promise<Uint8Array<ArrayBuffer>> => {
  const zip = await JSZip.loadAsync(await externalBookFixture());
  const part = "xl/workbook.xml";
  const workbook = await parsePart(zip, part);
  const localName = Array.from(workbook.getElementsByTagNameNS(MAIN_NS, "definedName"))
    .find((node) => node.getAttribute("name") === "LocalValue");
  if (!localName) throw new Error("Synthetic workbook is missing its local name");
  localName.parentNode!.removeChild(localName);
  savePart(zip, part, workbook);
  return bytesOf(zip);
};

export const mixedDrawingFixture = async (withExternal = true): Promise<Uint8Array<ArrayBuffer>> => {
  const zip = withExternal ? await JSZip.loadAsync(await externalBookFixture()) : await baseWorkbook();
  const native = new ExcelJS.Workbook();
  const sheet = native.addWorksheet("Data");
  const image = native.addImage({
    base64: `data:image/png;base64,${Buffer.from(pngFixture().bytes).toString("base64")}`,
    extension: "png",
  });
  sheet.addImage(image, "B3:D6");
  const source = await JSZip.loadAsync(await native.xlsx.writeBuffer());
  const drawingPart = "xl/drawings/drawing1.xml";
  const drawingRelsPart = "xl/drawings/_rels/drawing1.xml.rels";
  const mediaPart = "xl/media/image1.png";
  for (const part of [drawingRelsPart, mediaPart]) {
    const file = source.file(part);
    if (!file) throw new Error(`Synthetic image package is missing ${part}`);
    zip.file(part, await file.async("uint8array"));
  }
  const drawing = await parsePart(source, drawingPart);
  const root = drawing.documentElement;
  if (!root) throw new Error("Synthetic drawing has no root element");
  const picture = drawing.getElementsByTagNameNS(DRAWING_NS, "pic")[0];
  const pictureAnchor = picture?.parentNode;
  if (!picture || !pictureAnchor) throw new Error("Synthetic drawing is missing its picture");
  if (pictureAnchor.nodeType !== 1) throw new Error("Synthetic picture has an invalid anchor");
  const pictureContainer = pictureAnchor as typeof picture;
  pictureContainer.setAttribute("editAs", "oneCell");
  for (const [position, colOff, rowOff] of [["from", "127999", "18000"], ["to", "191999", "72000"]]) {
    const marker = pictureContainer.getElementsByTagNameNS(DRAWING_NS, position)[0];
    marker.getElementsByTagNameNS(DRAWING_NS, "colOff")[0].textContent = colOff;
    marker.getElementsByTagNameNS(DRAWING_NS, "rowOff")[0].textContent = rowOff;
  }
  const pictureName = picture.getElementsByTagNameNS(DRAWING_NS, "cNvPr")[0];
  pictureName.setAttribute("name", "Synthetic picture");
  pictureName.setAttribute("descr", "Synthetic cropped pixel");
  const fill = picture.getElementsByTagNameNS(DRAWING_NS, "blipFill")[0];
  const crop = drawing.createElementNS(ART_NS, "a:srcRect");
  for (const [key, value] of Object.entries({ l: "12500", t: "5000", r: "9000", b: "2500" }))
    crop.setAttribute(key, value);
  fill.insertBefore(crop, fill.getElementsByTagNameNS(ART_NS, "stretch")[0] ?? null);
  const parseAnchor = (xml: string) => {
    const document = new DOMParser().parseFromString(xml, "application/xml");
    if (!document.documentElement) throw new Error("Synthetic shape has no anchor");
    return drawing.importNode(document.documentElement, true);
  };
  const behind = parseAnchor(
    `<xdr:twoCellAnchor xmlns:xdr="${DRAWING_NS}" xmlns:a="${ART_NS}" editAs="twoCell">` +
    `<xdr:from><xdr:col>0</xdr:col><xdr:colOff>25400</xdr:colOff><xdr:row>1</xdr:row><xdr:rowOff>12700</xdr:rowOff></xdr:from>` +
    `<xdr:to><xdr:col>4</xdr:col><xdr:colOff>76200</xdr:colOff><xdr:row>6</xdr:row><xdr:rowOff>38100</xdr:rowOff></xdr:to>` +
    `<xdr:sp><xdr:nvSpPr><xdr:cNvPr id="20" name="Synthetic shape behind" descr="Background shape"/><xdr:cNvSpPr/></xdr:nvSpPr>` +
    `<xdr:spPr><a:xfrm rot="540000"><a:off x="12345" y="23456"/><a:ext cx="400000" cy="300000"/></a:xfrm>` +
    `<a:prstGeom prst="rect"><a:avLst/></a:prstGeom><a:solidFill><a:srgbClr val="336699"/></a:solidFill>` +
    `<a:ln w="19050"><a:solidFill><a:srgbClr val="112233"/></a:solidFill></a:ln></xdr:spPr>` +
    `<xdr:txBody><a:bodyPr wrap="square"/><a:lstStyle/><a:p><a:r><a:rPr lang="en-US" b="1"/>` +
    `<a:t>Back label</a:t></a:r><a:endParaRPr lang="en-US"/></a:p></xdr:txBody></xdr:sp><xdr:clientData/></xdr:twoCellAnchor>`,
  );
  const front = parseAnchor(
    `<xdr:oneCellAnchor xmlns:xdr="${DRAWING_NS}" xmlns:a="${ART_NS}">` +
    `<xdr:from><xdr:col>2</xdr:col><xdr:colOff>33333</xdr:colOff><xdr:row>3</xdr:row><xdr:rowOff>44444</xdr:rowOff></xdr:from>` +
    `<xdr:ext cx="500000" cy="250000"/><xdr:sp><xdr:nvSpPr><xdr:cNvPr id="21" name="Synthetic shape front" ` +
    `descr="Foreground shape"/><xdr:cNvSpPr/></xdr:nvSpPr><xdr:spPr><a:xfrm flipH="1"><a:off x="55555" y="66666"/>` +
    `<a:ext cx="500000" cy="250000"/></a:xfrm><a:prstGeom prst="ellipse"><a:avLst/></a:prstGeom>` +
    `<a:solidFill><a:srgbClr val="EEDD88"/></a:solidFill></xdr:spPr><xdr:txBody><a:bodyPr/><a:lstStyle/>` +
    `<a:p><a:r><a:t>Front label</a:t></a:r></a:p></xdr:txBody></xdr:sp><xdr:clientData/></xdr:oneCellAnchor>`,
  );
  root.insertBefore(behind, pictureAnchor);
  root.appendChild(front);
  savePart(zip, drawingPart, drawing);

  const sheetPart = await worksheetPart(zip, "Data");
  const sheetDocument = await parsePart(zip, sheetPart);
  if (!sheetDocument.documentElement) throw new Error("Synthetic worksheet has no root element");
  const reference = sheetDocument.createElementNS(MAIN_NS, "drawing");
  reference.setAttributeNS(REL_NS, "r:id", "drawingFixture");
  sheetDocument.documentElement.appendChild(reference);
  savePart(zip, sheetPart, sheetDocument);
  const sheetRelsPart = "xl/worksheets/_rels/sheet1.xml.rels";
  if (zip.file(sheetRelsPart)) throw new Error("Synthetic worksheet already has relationships");
  zip.file(sheetRelsPart,
    `<?xml version="1.0" encoding="UTF-8"?><Relationships xmlns="${PACKAGE_REL_NS}">` +
    `<Relationship Id="drawingFixture" Type="${REL_NS}/drawing" Target="../drawings/drawing1.xml"/></Relationships>`);

  const typesPart = "[Content_Types].xml";
  const types = await parsePart(zip, typesPart);
  if (!types.documentElement) throw new Error("Synthetic package has no content-type root");
  const png = types.createElementNS(CONTENT_NS, "Default");
  png.setAttribute("Extension", "png");
  png.setAttribute("ContentType", "image/png");
  types.documentElement.appendChild(png);
  const drawingType = types.createElementNS(CONTENT_NS, "Override");
  drawingType.setAttribute("PartName", `/${drawingPart}`);
  drawingType.setAttribute("ContentType", "application/vnd.openxmlformats-officedocument.drawing+xml");
  types.documentElement.appendChild(drawingType);
  savePart(zip, typesPart, types);
  return bytesOf(zip);
};

export type UnsupportedFixture = "macros" | "dde" | "unknown_mc";

export const mixedDefinedNameFixture = async (range: "column" | "row"): Promise<Uint8Array<ArrayBuffer>> => {
  const zip = await JSZip.loadAsync(await externalBookFixture());
  const workbookPart = "xl/workbook.xml";
  const workbook = await parsePart(zip, workbookPart);
  const names = workbook.getElementsByTagNameNS(MAIN_NS, "definedNames")[0];
  if (!names) throw new Error("Synthetic workbook is missing defined names");
  const name = workbook.createElementNS(MAIN_NS, "definedName");
  name.setAttribute("name", range === "column" ? "MixedColumns" : "MixedRows");
  if (range === "row") name.setAttribute("localSheetId", "0");
  const local = range === "column" ? "Data!$A:$A" : "Data!$1:$1";
  name.appendChild(workbook.createTextNode(`'[1]ExternalData'!$A$1,${local}`));
  names.appendChild(name);
  savePart(zip, workbookPart, workbook);
  return bytesOf(zip);
};

export const externalAxisFixture = async (): Promise<Uint8Array<ArrayBuffer>> => {
  const zip = await JSZip.loadAsync(await externalBookFixture());
  const workbookPart = "xl/workbook.xml";
  const workbook = await parsePart(zip, workbookPart);
  const localName = Array.from(workbook.getElementsByTagNameNS(MAIN_NS, "definedName"))
    .find((node) => node.getAttribute("name") === "LocalValue");
  if (!localName) throw new Error("Synthetic workbook is missing its local name");
  localName.parentNode!.removeChild(localName);
  for (const name of Array.from(workbook.getElementsByTagNameNS(MAIN_NS, "definedName")))
    name.textContent = (name.textContent ?? "").replaceAll("'[1]ExternalData'", "'[1]Data'");
  savePart(zip, workbookPart, workbook);
  const externalPart = "xl/externalLinks/externalLink1.xml";
  const external = await parsePart(zip, externalPart);
  external.getElementsByTagNameNS(MAIN_NS, "sheetName")[0].setAttribute("val", "Data");
  external.getElementsByTagNameNS(MAIN_NS, "definedName")[0].setAttribute("refersTo", "'Data'!$A$1");
  savePart(zip, externalPart, external);
  const part = await worksheetPart(zip, "Data");
  const sheet = await parsePart(zip, part);
  for (const formula of Array.from(sheet.getElementsByTagNameNS(MAIN_NS, "f")))
    formula.textContent = (formula.textContent ?? "").replaceAll("'[1]ExternalData'", "'[1]Data'");
  const row = Array.from(sheet.getElementsByTagNameNS(MAIN_NS, "row"))
    .find((item) => item.getAttribute("r") === "1");
  if (!row) throw new Error("Synthetic worksheet is missing its first row");
  const cell = sheet.createElementNS(MAIN_NS, "c");
  cell.setAttribute("r", "F1");
  const formula = sheet.createElementNS(MAIN_NS, "f");
  formula.appendChild(sheet.createTextNode("[1]Data!$A$1+Data!A1"));
  const value = sheet.createElementNS(MAIN_NS, "v");
  value.appendChild(sheet.createTextNode("49"));
  cell.appendChild(formula);
  cell.appendChild(value);
  row.appendChild(cell);
  savePart(zip, part, sheet);
  return bytesOf(zip);
};

export const externalWithWorksheetExtension = async (): Promise<Uint8Array<ArrayBuffer>> => {
  const zip = await JSZip.loadAsync(await strictExternalNamesFixture());
  const part = await worksheetPart(zip, "Data");
  const sheet = await parsePart(zip, part);
  if (!sheet.documentElement) throw new Error("Synthetic worksheet has no root element");
  const extensions = sheet.createElementNS(MAIN_NS, "extLst");
  const extension = sheet.createElementNS(MAIN_NS, "ext");
  extension.setAttribute("uri", "{12345678-1234-1234-1234-123456789ABC}");
  extensions.appendChild(extension);
  sheet.documentElement.appendChild(extensions);
  savePart(zip, part, sheet);
  return bytesOf(zip);
};

export const unsupportedFixture = async (kind: UnsupportedFixture): Promise<Uint8Array<ArrayBuffer>> => {
  if (kind === "unknown_mc") {
    const zip = await JSZip.loadAsync(await absPathFixture(["x15"]));
    const part = "xl/workbook.xml";
    const workbook = await parsePart(zip, part);
    const choice = workbook.getElementsByTagNameNS(MC_NS, "Choice")[0];
    if (!choice) throw new Error("Synthetic workbook is missing its compatibility choice");
    choice.setAttributeNS(XMLNS_NS, "xmlns:future", "urn:synthetic:future-feature");
    choice.setAttribute("Requires", "future");
    while (choice.firstChild) choice.removeChild(choice.firstChild);
    choice.appendChild(workbook.createElementNS("urn:synthetic:future-feature", "future:feature"));
    const fallback = workbook.createElementNS(MC_NS, "mc:Fallback");
    choice.parentNode!.appendChild(fallback);
    savePart(zip, part, workbook);
    return bytesOf(zip);
  }

  const zip = await baseWorkbook();
  const workbookPart = "xl/workbook.xml";
  const workbook = await parsePart(zip, workbookPart);
  const relsPart = "xl/_rels/workbook.xml.rels";
  const rels = await parsePart(zip, relsPart);
  const typesPart = "[Content_Types].xml";
  const types = await parsePart(zip, typesPart);
  if (!workbook.documentElement || !rels.documentElement || !types.documentElement)
    throw new Error("Synthetic package has no workbook, relationship or content-type root");
  const relation = rels.createElementNS(PACKAGE_REL_NS, "Relationship");
  relation.setAttribute("Id", "unsupportedFeature");
  const type = types.createElementNS(CONTENT_NS, "Override");

  if (kind === "macros") {
    relation.setAttribute("Type", "http://schemas.microsoft.com/office/2006/relationships/vbaProject");
    relation.setAttribute("Target", "vbaProject.bin");
    type.setAttribute("PartName", "/xl/vbaProject.bin");
    type.setAttribute("ContentType", "application/vnd.ms-office.vbaProject");
    const workbookType = Array.from(types.getElementsByTagNameNS(CONTENT_NS, "Override"))
      .find((entry) => entry.getAttribute("PartName") === "/xl/workbook.xml");
    if (!workbookType) throw new Error("Synthetic package has no workbook content type");
    workbookType.setAttribute("ContentType", "application/vnd.ms-excel.sheet.macroEnabled.main+xml");
    zip.file("xl/vbaProject.bin", Uint8Array.from([0, 1, 2, 3]));
  } else {
    relation.setAttribute("Type", `${REL_NS}/externalLink`);
    relation.setAttribute("Target", "externalLinks/externalLink1.xml");
    type.setAttribute("PartName", "/xl/externalLinks/externalLink1.xml");
    type.setAttribute("ContentType", "application/vnd.openxmlformats-officedocument.spreadsheetml.externalLink+xml");
    const references = workbook.createElementNS(MAIN_NS, "externalReferences");
    const reference = workbook.createElementNS(MAIN_NS, "externalReference");
    workbook.documentElement.setAttributeNS(XMLNS_NS, "xmlns:r", REL_NS);
    reference.setAttributeNS(REL_NS, "r:id", "unsupportedFeature");
    references.appendChild(reference);
    const calc = workbook.getElementsByTagNameNS(MAIN_NS, "calcPr")[0];
    if (!calc) throw new Error("Synthetic workbook is missing calcPr");
    workbook.documentElement.insertBefore(references, calc);
    zip.file("xl/externalLinks/externalLink1.xml",
      `<?xml version="1.0" encoding="UTF-8"?><externalLink xmlns="${MAIN_NS}">` +
      `<ddeLink ddeService="synthetic" ddeTopic="unavailable"><ddeItems><ddeItem name="Value"/>` +
      `</ddeItems></ddeLink></externalLink>`);
  }
  rels.documentElement.appendChild(relation);
  types.documentElement.appendChild(type);
  savePart(zip, workbookPart, workbook);
  savePart(zip, relsPart, rels);
  savePart(zip, typesPart, types);
  return bytesOf(zip);
};
