import { Buffer } from "node:buffer";
import { DOMParser, XMLSerializer } from "@xmldom/xmldom";
import ExcelJS from "exceljs";
import JSZip from "jszip";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { openSpreadsheet } from "../index.js";
import type { WorkbookChart, WorkbookImage, WorkbookPivot } from "../domain/types.js";
import {
  openWithExcel,
  pngFixture,
  readPart,
  relatedParts,
  sheetNamed,
  workbookFixture,
  worksheetPart,
  xmlElements,
} from "./fixtures.js";

beforeAll(async () => { await import("../formulas/runtime.js"); });

const withoutCustomMetadata = async (bytes: Uint8Array): Promise<Uint8Array<ArrayBuffer>> => {
  const zip = await JSZip.loadAsync(bytes);
  const metadata = "customXml/arxatec-workbook.xml";
  expect(zip.file(metadata)).not.toBeNull();
  zip.remove(metadata);
  for (const [part, element, attribute, expected] of [
    ["_rels/.rels", "Relationship", "Target", metadata],
    ["[Content_Types].xml", "Override", "PartName", `/${metadata}`],
  ]) {
    const document = new DOMParser().parseFromString(await readPart(zip, part), "application/xml");
    const node = Array.from(document.getElementsByTagNameNS("*", element))
      .find((item) => item.getAttribute(attribute) === expected);
    expect(node).toBeDefined();
    node!.parentNode!.removeChild(node!);
    zip.file(part, new XMLSerializer().serializeToString(document));
  }
  return Uint8Array.from(await zip.generateAsync({ type: "uint8array" }));
};

const emptyRowFixture = async (): Promise<Uint8Array<ArrayBuffer>> => {
  const workbook = new ExcelJS.Workbook();
  const data = workbook.addWorksheet("Datos");
  data.getCell("A1").value = "First populated cell";
  data.getCell("A5").value = "Last populated cell";
  workbook.addWorksheet("Resumen").getCell("A1").value = "Other sheet";
  const zip = await JSZip.loadAsync(await workbook.xlsx.writeBuffer());
  const part = await worksheetPart(zip, "Datos");
  const document = new DOMParser().parseFromString(await readPart(zip, part), "application/xml");
  const sheetData = document.getElementsByTagNameNS("*", "sheetData")[0];
  for (const number of [3, 15]) {
    const row = document.createElementNS(sheetData.namespaceURI, "row");
    row.setAttribute("r", String(number));
    row.setAttribute("hidden", "1");
    row.setAttribute("outlineLevel", "1");
    const following = Array.from(sheetData.getElementsByTagNameNS("*", "row"))
      .find((item) => Number(item.getAttribute("r")) > number);
    sheetData.insertBefore(row, following ?? null);
  }
  zip.file(part, new XMLSerializer().serializeToString(document));
  return Uint8Array.from(await zip.generateAsync({ type: "uint8array" }));
};

const expectEmptyRowFlags = async (bytes: Uint8Array, name: string) => {
  const zip = await JSZip.loadAsync(bytes);
  const part = await worksheetPart(zip, name);
  const rows = xmlElements(await readPart(zip, part), "row");
  for (const number of [3, 15]) {
    const row = rows.find((item) => item.getAttribute("r") === String(number));
    expect(row, `${name} row ${number} must exist`).toBeDefined();
    expect(row?.getAttribute("hidden")).toBe("1");
    expect(row?.getAttribute("outlineLevel")).toBe("1");
    expect(row?.hasAttribute("ht")).toBe(false);
    expect(row?.hasAttribute("customHeight")).toBe(false);
    expect(row?.getElementsByTagNameNS("*", "c")).toHaveLength(0);
  }
};

describe("XLSX round trips", () => {
  it("preserves native hidden outlined empty rows inside and beyond populated cells", async () => {
    const input = await emptyRowFixture();
    await expectEmptyRowFlags(input, "Datos");
    const engine = await openSpreadsheet(input);
    const data = sheetNamed(engine.sheets, "Datos");
    const view = engine.captureView(true).full?.sheets.find((sheet) => sheet.id === data.id);
    expect(view?.rowDimensions[2]?.hidden).toBe(true);
    expect(view?.rowDimensions[14]?.hidden).toBe(true);
    const output = await engine.export();
    await expectEmptyRowFlags(output, "Datos");
    const native = (await openWithExcel(output)).getWorksheet("Datos")!;
    expect(native.getCell("A1").value).toBe("First populated cell");
    expect(native.getCell("A5").value).toBe("Last populated cell");
    for (const number of [3, 15]) {
      expect(native.getRow(number).hidden).toBe(true);
      expect(native.getRow(number).outlineLevel).toBe(1);
      expect(native.getRow(number).height).toBeUndefined();
      expect(native.getRow(number).actualCellCount).toBe(0);
    }
    const reopened = await openSpreadsheet(output);
    await expectEmptyRowFlags(await reopened.export(), "Datos");
  });

  it("restores hidden outlined empty rows after rolling back a structural transaction", async () => {
    const input = await emptyRowFixture();
    await expectEmptyRowFlags(input, "Datos");
    const engine = await openSpreadsheet(input);
    const data = sheetNamed(engine.sheets, "Datos");
    const checkView = () => {
      const sheet = engine.captureView(true).full?.sheets.find((item) => item.id === data.id);
      expect(sheet?.rowDimensions[2]?.hidden).toBe(true);
      expect(sheet?.rowDimensions[14]?.hidden).toBe(true);
    };
    checkView();
    expect(() => engine.apply({ id: "rollback-empty-rows", operations: [
      { kind: "axis_insert", sheetId: data.id, axis: "row", beforeId: data.rows[1], ids: ["rollback-row"] },
      { kind: "sheet_rename", sheetId: data.id, name: "Resumen" },
    ] })).toThrow("SPREADSHEET_SHEET_NAME_EXISTS");
    expect(sheetNamed(engine.sheets, "Datos").rows).toEqual(data.rows);
    checkView();
    const output = await engine.export();
    await expectEmptyRowFlags(output, "Datos");
    const reopened = await openSpreadsheet(output);
    await expectEmptyRowFlags(await reopened.export(), "Datos");
  });

  it("duplicates hidden outlined empty rows without creating heights or cells", async () => {
    const input = await emptyRowFixture();
    await expectEmptyRowFlags(input, "Datos");
    const engine = await openSpreadsheet(input);
    const data = sheetNamed(engine.sheets, "Datos");
    engine.apply({ id: "copy-empty-rows", operations: [
      { kind: "sheet_duplicate", sheetId: data.id, newId: "copy-empty", name: "Copia" },
    ] });
    const copy = sheetNamed(engine.sheets, "Copia");
    const view = engine.captureView(true).full?.sheets.find((sheet) => sheet.id === copy.id);
    expect(view?.rowDimensions[2]?.hidden).toBe(true);
    expect(view?.rowDimensions[14]?.hidden).toBe(true);
    const output = await engine.export();
    await expectEmptyRowFlags(output, "Datos");
    await expectEmptyRowFlags(output, "Copia");
    const nativeCopy = (await openWithExcel(output)).getWorksheet("Copia")!;
    expect(nativeCopy.getCell("A1").value).toBe("First populated cell");
    expect(nativeCopy.getCell("A5").value).toBe("Last populated cell");
    const reopened = await openSpreadsheet(output);
    await expectEmptyRowFlags(await reopened.export(), "Copia");
  });

  it("rejects a native structured table instead of silently losing its definition", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Datos");
    sheet.addTable({
      name: "Orders", ref: "A1", headerRow: true,
      columns: [{ name: "Item", filterButton: true }, { name: "Amount", filterButton: true }],
      rows: [["Pencil", 2], ["Pen", 3]],
    });
    const input = Uint8Array.from(new Uint8Array(await workbook.xlsx.writeBuffer()));
    const zip = await JSZip.loadAsync(input);
    const tables = Object.keys(zip.files).filter((name) => /^xl\/tables\/[^/]+\.xml$/i.test(name));
    expect(tables).toHaveLength(1);
    expect(xmlElements(await readPart(zip, tables[0]), "table")[0]?.getAttribute("name")).toBe("Orders");
    expect((await openWithExcel(input)).getWorksheet("Datos")?.getTable("Orders")).toBeDefined();
    const opened = openSpreadsheet(input).then((unexpected) => {
      unexpected.destroy();
      return "accepted";
    });
    await expect(opened).rejects.toThrow("SPREADSHEET_FEATURE_UNSUPPORTED");
  });

  it("continues to preserve opaque query tables when no structured table is present", async () => {
    const workbook = new ExcelJS.Workbook();
    workbook.addWorksheet("Datos").getCell("A1").value = 2;
    const zip = await JSZip.loadAsync(await workbook.xlsx.writeBuffer());
    const query = '<queryTable xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" name="Imported" connectionId="1"><queryTableRefresh nextId="2"/></queryTable>';
    const connections = '<connections xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><connection id="1" name="Imported" type="6"><textPr sourceFile="fixture.csv"/></connection></connections>';
    zip.file("xl/queryTables/queryTable1.xml", query);
    zip.file("xl/connections.xml", connections);
    zip.file("xl/worksheets/_rels/sheet1.xml.rels",
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/queryTable" Target="../queryTables/queryTable1.xml"/></Relationships>');
    const workbookRels = "xl/_rels/workbook.xml.rels";
    zip.file(workbookRels, (await readPart(zip, workbookRels)).replace("</Relationships>",
      '<Relationship Id="rId99" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/connections" Target="connections.xml"/></Relationships>'));
    zip.file("[Content_Types].xml", (await readPart(zip, "[Content_Types].xml")).replace("</Types>",
      '<Override PartName="/xl/connections.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.connections+xml"/><Override PartName="/xl/queryTables/queryTable1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.queryTable+xml"/></Types>'));
    expect(Object.keys(zip.files).some((name) => /^xl\/tables\/[^/]+\.xml$/i.test(name))).toBe(false);
    const input = Uint8Array.from(await zip.generateAsync({ type: "uint8array" }));
    const engine = await openSpreadsheet(input);
    const data = sheetNamed(engine.sheets, "Datos");
    engine.apply({ id: "edit-with-query", operations: [{ kind: "cell", address: engine.address(data.id, 0, 0), input: "5" }] });
    const saved = await JSZip.loadAsync(await engine.export());
    expect(await readPart(saved, "xl/queryTables/queryTable1.xml")).toBe(query);
    expect(await readPart(saved, "xl/connections.xml")).toBe(connections);
    expect(await relatedParts(saved, await worksheetPart(saved, "Datos"), "queryTable")).toContain("xl/queryTables/queryTable1.xml");
    expect(await relatedParts(saved, "xl/workbook.xml", "connections")).toContain("xl/connections.xml");
  });

  it.each(["filterColumn", "sortState"] as const)("accepts an empty native autoFilter but rejects native %s", async (kind) => {
    const workbook = await openWithExcel(await workbookFixture());
    workbook.getWorksheet("Datos")!.autoFilter = "A1:C4";
    const empty = Uint8Array.from(new Uint8Array(await workbook.xlsx.writeBuffer()));
    const zip = await JSZip.loadAsync(empty);
    const part = await worksheetPart(zip, "Datos");
    const document = new DOMParser().parseFromString(await readPart(zip, part), "application/xml");
    const filter = document.getElementsByTagNameNS("*", "autoFilter")[0];
    expect(filter?.getAttribute("ref")).toBe("A1:C4");
    expect(filter?.getElementsByTagNameNS("*", "filterColumn")).toHaveLength(0);
    const engine = await openSpreadsheet(empty);
    const savedZip = await JSZip.loadAsync(await engine.export());
    const savedPart = await worksheetPart(savedZip, "Datos");
    expect(xmlElements(await readPart(savedZip, savedPart), "autoFilter")[0]?.getAttribute("ref")).toBe("A1:C4");

    const node = document.createElementNS(filter.namespaceURI, kind);
    if (kind === "filterColumn") {
      node.setAttribute("colId", "1");
      const criteria = document.createElementNS(filter.namespaceURI, "filters");
      const value = document.createElementNS(filter.namespaceURI, "filter");
      value.setAttribute("val", "2");
      criteria.appendChild(value);
      node.appendChild(criteria);
    } else {
      node.setAttribute("ref", "A1:C4");
      const order = document.createElementNS(filter.namespaceURI, "sortCondition");
      order.setAttribute("ref", "B2:B4");
      order.setAttribute("descending", "1");
      node.appendChild(order);
    }
    filter.appendChild(node);
    zip.file(part, new XMLSerializer().serializeToString(document));
    const protectedCriteria = Uint8Array.from(await zip.generateAsync({ type: "uint8array" }));
    expect(xmlElements(await readPart(zip, part), kind)).toHaveLength(1);
    const opened = openSpreadsheet(protectedCriteria).then((unexpected) => {
      unexpected.destroy();
      return "accepted";
    });
    await expect(opened).rejects.toThrow("SPREADSHEET_FEATURE_UNSUPPORTED");
  });

  it("unfreezes a sheet into a normal native view when both split counts are zero", async () => {
    const workbook = await openWithExcel(await workbookFixture());
    workbook.getWorksheet("Datos")!.views = [{ state: "frozen", xSplit: 2, ySplit: 3, topLeftCell: "C4" }];
    const input = Uint8Array.from(new Uint8Array(await workbook.xlsx.writeBuffer()));
    const originalZip = await JSZip.loadAsync(input);
    const originalPart = await worksheetPart(originalZip, "Datos");
    expect(xmlElements(await readPart(originalZip, originalPart), "pane")).toHaveLength(1);

    const engine = await openSpreadsheet(input);
    const data = sheetNamed(engine.sheets, "Datos");
    engine.apply({ id: "unfreeze", operations: [{ kind: "freeze", sheetId: data.id, rows: 0, columns: 0 }] });
    const output = await engine.export();
    const savedZip = await JSZip.loadAsync(output);
    const savedPart = await worksheetPart(savedZip, "Datos");
    const savedXml = await readPart(savedZip, savedPart);
    expect(xmlElements(savedXml, "pane")).toHaveLength(0);
    expect(xmlElements(savedXml, "sheetView").some((view) => view.getAttribute("state") === "frozen")).toBe(false);
    const saved = (await openWithExcel(output)).getWorksheet("Datos")!;
    expect(saved.views.every((view) => view.state !== "frozen")).toBe(true);
    const reopened = await openSpreadsheet(output);
    const reopenedZip = await JSZip.loadAsync(await reopened.export());
    expect(xmlElements(await readPart(reopenedZip, await worksheetPart(reopenedZip, "Datos")), "pane")).toHaveLength(0);
  });

  it("moves a native autoFilter range through row and column insertions and removals", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Datos");
    sheet.getCell("B2").value = "Header";
    sheet.getCell("D5").value = "Last";
    sheet.autoFilter = "B2:D5";
    const engine = await openSpreadsheet(Uint8Array.from(new Uint8Array(await workbook.xlsx.writeBuffer())));
    const data = sheetNamed(engine.sheets, "Datos");
    const filterRef = async () => {
      const zip = await JSZip.loadAsync(await engine.export());
      const part = await worksheetPart(zip, "Datos");
      return xmlElements(await readPart(zip, part), "autoFilter")[0]?.getAttribute("ref");
    };
    expect(await filterRef()).toBe("B2:D5");
    engine.apply({ id: "insert-filter-axes", operations: [
      { kind: "axis_insert", sheetId: data.id, axis: "row", beforeId: data.rows[1], ids: ["filter-insert-row"] },
      { kind: "axis_insert", sheetId: data.id, axis: "column", beforeId: data.columns[1], ids: ["filter-insert-column"] },
    ] });
    expect(await filterRef()).toBe("C3:E6");
    engine.apply({ id: "remove-filter-axes", operations: [
      { kind: "axis_remove", sheetId: data.id, axis: "row", ids: [data.rows[3]] },
      { kind: "axis_remove", sheetId: data.id, axis: "column", ids: [data.columns[3]] },
    ] });
    expect(await filterRef()).toBe("C3:D5");
    const saved = await engine.export();
    const reopened = await openSpreadsheet(saved);
    const reopenedZip = await JSZip.loadAsync(await reopened.export());
    expect(xmlElements(await readPart(reopenedZip, await worksheetPart(reopenedZip, "Datos")), "autoFilter")[0]?.getAttribute("ref"))
      .toBe("C3:D5");
  });

  it("preserves hidden rows and columns by identity across insertions and removals", async () => {
    const workbook = new ExcelJS.Workbook();
    const sheet = workbook.addWorksheet("Datos");
    sheet.getCell("C3").value = "Hidden cell";
    sheet.getCell("A1").value = "Visible cell";
    sheet.getRow(3).hidden = true;
    sheet.getColumn(3).hidden = true;
    const bytes = Uint8Array.from(new Uint8Array(await workbook.xlsx.writeBuffer()));
    const engine = await openSpreadsheet(bytes);
    const data = sheetNamed(engine.sheets, "Datos");
    const check = async (index: number) => {
      const view = engine.captureView(true).full?.sheets.find((item) => item.id === data.id);
      expect(view?.rows[index]).toBe(data.rows[2]);
      expect(view?.columns[index]).toBe(data.columns[2]);
      expect(view?.rowDimensions[index]?.hidden).toBe(true);
      expect(view?.columnDimensions[index]?.hidden).toBe(true);
      expect(view?.rowDimensions[index - 1]?.hidden ?? false).toBe(false);
      expect(view?.columnDimensions[index - 1]?.hidden ?? false).toBe(false);
      const saved = (await openWithExcel(await engine.export())).getWorksheet("Datos")!;
      expect(saved.getRow(index + 1).hidden).toBe(true);
      expect(saved.getColumn(index + 1).hidden).toBe(true);
      expect(saved.getRow(index).hidden).toBe(false);
      expect(saved.getColumn(index).hidden).toBe(false);
      expect(saved.getCell(index + 1, index + 1).value).toBe("Hidden cell");
    };
    await check(2);
    engine.apply({ id: "insert-before-hidden", operations: [
      { kind: "axis_insert", sheetId: data.id, axis: "row", beforeId: data.rows[1], ids: ["hidden-insert-row"] },
      { kind: "axis_insert", sheetId: data.id, axis: "column", beforeId: data.columns[1], ids: ["hidden-insert-column"] },
    ] });
    await check(3);
    engine.apply({ id: "remove-before-hidden", operations: [
      { kind: "axis_remove", sheetId: data.id, axis: "row", ids: ["hidden-insert-row"] },
      { kind: "axis_remove", sheetId: data.id, axis: "column", ids: ["hidden-insert-column"] },
    ] });
    await check(2);
    const reopened = await openSpreadsheet(await engine.export());
    const view = reopened.captureView(true).full?.sheets.find((item) => item.id === data.id);
    expect(view?.rowDimensions[2]?.hidden).toBe(true);
    expect(view?.columnDimensions[2]?.hidden).toBe(true);
  });

  it("writes a hyperlink and an anchored image as native workbook objects", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const media = pngFixture();
    const image: WorkbookImage = {
      id: "image-one",
      sheetId: data.id,
      mediaId: media.id,
      rowId: data.rows[4],
      columnId: data.columns[2],
      width: 40,
      height: 24,
      description: "A pixel",
    };
    engine.addMedia(media);
    engine.apply({
      id: "link-and-image",
      operations: [
        { kind: "hyperlink", address: engine.address(data.id, 4, 0), url: "https://example.com/guide", text: "Guide" },
        { kind: "image_set", image },
      ],
    });

    const bytes = await engine.export();
    const worksheet = (await openWithExcel(bytes)).getWorksheet("Datos")!;
    expect(worksheet.getCell("A5").value).toEqual({ text: "Guide", hyperlink: "https://example.com/guide" });
    expect(worksheet.getImages()).toHaveLength(1);
    expect(worksheet.getImages()[0].range.tl).toMatchObject({ nativeRow: 4, nativeCol: 2 });
    const zip = await JSZip.loadAsync(bytes);
    const sheetPart = await worksheetPart(zip, "Datos");
    expect(xmlElements(await readPart(zip, sheetPart), "hyperlink")).toHaveLength(1);
    const drawings = await relatedParts(zip, sheetPart, "drawing");
    expect(drawings).toHaveLength(1);
    const images = await relatedParts(zip, drawings[0], "image");
    expect(images).toHaveLength(1);
    expect(await zip.file(images[0])?.async("uint8array")).toEqual(media.bytes);

    const reopened = await openSpreadsheet(bytes);
    expect(reopened.objects.images).toHaveLength(1);
    expect(reopened.objects.images[0]).toMatchObject({ width: 40, height: 24, description: "A pixel" });
    const reopenedData = sheetNamed(reopened.sheets, "Datos");
    expect(reopened.objects.images[0]).toMatchObject({
      sheetId: reopenedData.id,
      rowId: reopenedData.rows[4],
      columnId: reopenedData.columns[2],
    });
    const secondExport = (await openWithExcel(await reopened.export())).getWorksheet("Datos")!;
    expect(secondExport.getCell("A5").value).toEqual({ text: "Guide", hyperlink: "https://example.com/guide" });
    expect(secondExport.getImages()).toHaveLength(1);
  });

  it("round-trips native objects and chart sources beyond the populated cells without custom metadata", async () => {
    const native = new ExcelJS.Workbook();
    const worksheet = native.addWorksheet("Datos");
    worksheet.getCell("A1").value = "Only populated cell";
    const media = pngFixture();
    const imageId = native.addImage({
      base64: `data:image/png;base64,${Buffer.from(media.bytes).toString("base64")}`,
      extension: "png",
    });
    worksheet.addImage(imageId, { tl: { col: 18, row: 299 }, ext: { width: 40, height: 24 } });
    const initial = Uint8Array.from(new Uint8Array(await native.xlsx.writeBuffer()));
    const initialZip = await JSZip.loadAsync(initial);
    expect(Object.values(initialZip.files).filter((part) => !part.dir && part.name.startsWith("customXml/"))).toEqual([]);
    const initialSheet = (await openWithExcel(initial)).getWorksheet("Datos")!;
    expect(initialSheet.actualRowCount).toBe(1);
    expect(initialSheet.getImages()).toHaveLength(1);
    expect(initialSheet.getImages()[0].range.tl).toMatchObject({ nativeRow: 299, nativeCol: 18 });

    const seed = await openSpreadsheet(initial);
    const seedSheet = sheetNamed(seed.sheets, "Datos");
    expect(seed.objects.images[0]).toMatchObject({
      sheetId: seedSheet.id, rowId: seedSheet.rows[299], columnId: seedSheet.columns[18],
    });
    const chart: WorkbookChart = {
      id: "native-source-chart", sheetId: seedSheet.id, title: "Sparse source", type: "column",
      source: { sheetId: seedSheet.id, startRow: 0, endRow: 1, startColumn: 0, endColumn: 1 },
      rowId: seedSheet.rows[0], columnId: seedSheet.columns[1], width: 320, height: 180, headers: false,
    };
    seed.apply({ id: "add-native-source-chart", operations: [{ kind: "chart_set", chart }] });
    const scaffold = await JSZip.loadAsync(await withoutCustomMetadata(await seed.export()));
    const sourceSheetPart = await worksheetPart(scaffold, "Datos");
    const drawings = await relatedParts(scaffold, sourceSheetPart, "drawing");
    expect(drawings).toHaveLength(1);
    const charts = await relatedParts(scaffold, drawings[0], "chart");
    expect(charts).toHaveLength(1);
    const chartDocument = new DOMParser().parseFromString(await readPart(scaffold, charts[0]), "application/xml");
    const categories = chartDocument.getElementsByTagNameNS("*", "cat")[0]?.getElementsByTagNameNS("*", "f")[0];
    const values = chartDocument.getElementsByTagNameNS("*", "val")[0]?.getElementsByTagNameNS("*", "f")[0];
    expect(categories).toBeDefined();
    expect(values).toBeDefined();
    categories!.textContent = "'Datos'!$AA$500:$AA$501";
    values!.textContent = "'Datos'!$AB$500:$AB$501";
    scaffold.file(charts[0], new XMLSerializer().serializeToString(chartDocument));
    expect(Object.values(scaffold.files).filter((part) => !part.dir && part.name.startsWith("customXml/"))).toEqual([]);
    const input = Uint8Array.from(await scaffold.generateAsync({ type: "uint8array" }));
    const inputSheet = (await openWithExcel(input)).getWorksheet("Datos")!;
    expect(inputSheet.actualRowCount).toBe(1);
    expect(inputSheet.actualColumnCount).toBe(1);
    expect(inputSheet.getCell("A1").value).toBe("Only populated cell");

    const imported = await openSpreadsheet(input);
    const check = (engine: typeof imported) => {
      const identity = sheetNamed(engine.sheets, "Datos");
      expect(identity.rows.length).toBeGreaterThanOrEqual(501);
      expect(identity.columns.length).toBeGreaterThanOrEqual(28);
      expect(engine.objects.images).toHaveLength(1);
      const image = engine.objects.images[0];
      expect(image.rowId).toBeTruthy();
      expect(image.columnId).toBeTruthy();
      expect(image).toMatchObject({ sheetId: identity.id, rowId: identity.rows[299], columnId: identity.columns[18] });
      expect(engine.getMedia(image.mediaId)?.bytes).toEqual(media.bytes);
      expect(engine.objects.charts).toHaveLength(1);
      expect(engine.objects.charts[0].source).toMatchObject({
        sheetId: identity.id, startRow: 499, endRow: 500, startColumn: 26, endColumn: 27,
      });
      const view = engine.captureView(true);
      const displayed = view.full?.sheets.find((sheet) => sheet.id === identity.id);
      expect(displayed).toBeDefined();
      expect(displayed?.rowCount).toBeGreaterThanOrEqual(501);
      expect(displayed?.columnCount).toBeGreaterThanOrEqual(28);
      expect(displayed?.rows[299]).toBe(image.rowId);
      expect(displayed?.columns[18]).toBe(image.columnId);
      expect(view.objects.images).toContainEqual(image);
      expect(engine.getCell(engine.address(identity.id, 0, 0)).value).toBe("Only populated cell");
    };
    check(imported);
    const saved = await withoutCustomMetadata(await imported.export());
    const savedZip = await JSZip.loadAsync(saved);
    expect(Object.values(savedZip.files).filter((part) => !part.dir && part.name.startsWith("customXml/"))).toEqual([]);
    const savedSheet = (await openWithExcel(saved)).getWorksheet("Datos")!;
    expect(savedSheet.getImages()).toHaveLength(1);
    expect(savedSheet.getImages()[0].range.tl).toMatchObject({ nativeRow: 299, nativeCol: 18 });
    const reopened = await openSpreadsheet(saved);
    check(reopened);
  });

  it("exports a chart as a linked OOXML chart and reopens it", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const chart: WorkbookChart = {
      id: "chart-quantity",
      sheetId: data.id,
      title: "Quantity by item",
      type: "column",
      source: { sheetId: data.id, startRow: 0, endRow: 3, startColumn: 0, endColumn: 1 },
      rowId: data.rows[5],
      columnId: data.columns[2],
      width: 480,
      height: 280,
      headers: true,
    };
    engine.apply({ id: "add-chart", operations: [{ kind: "chart_set", chart }] });

    const bytes = await engine.export();
    const zip = await JSZip.loadAsync(bytes);
    const sheetPart = await worksheetPart(zip, "Datos");
    expect(xmlElements(await readPart(zip, sheetPart), "drawing")).toHaveLength(1);
    const drawings = await relatedParts(zip, sheetPart, "drawing");
    expect(drawings).toHaveLength(1);
    expect(xmlElements(await readPart(zip, drawings[0]), "chart")).toHaveLength(1);
    const charts = await relatedParts(zip, drawings[0], "chart");
    expect(charts).toHaveLength(1);
    const chartXml = await readPart(zip, charts[0]);
    expect(xmlElements(chartXml, "chartSpace")).toHaveLength(1);
    expect(xmlElements(chartXml, "barChart")).toHaveLength(1);
    expect(xmlElements(chartXml, "barDir")[0]?.getAttribute("val")).toBe("col");
    expect(chartXml).toContain("Quantity by item");
    const formulas = xmlElements(chartXml, "f")
      .map((node) => node.textContent?.replace(/['$\s]/g, "").toUpperCase());
    expect(formulas).toContain("DATOS!A2:A4");
    expect(formulas).toContain("DATOS!B2:B4");
    const overrides = xmlElements(await readPart(zip, "[Content_Types].xml"), "Override");
    expect(overrides.some((item) =>
      item.getAttribute("PartName") === `/${charts[0]}` &&
      item.getAttribute("ContentType")?.includes("chart+xml"),
    )).toBe(true);

    expect((await openWithExcel(bytes)).getWorksheet("Datos")?.getCell("B2").value).toBe(2);
    const reopened = await openSpreadsheet(bytes);
    const chartAgain = reopened.objects.charts.find((item) => item.title === chart.title);
    expect(chartAgain).toMatchObject({ type: "column", headers: true });
    expect(chartAgain?.source).toMatchObject({
      sheetId: sheetNamed(reopened.sheets, "Datos").id,
      startRow: 0, endRow: 3, startColumn: 0, endColumn: 1,
    });
    const reopenedZip = await JSZip.loadAsync(await reopened.export());
    const reopenedSheet = await worksheetPart(reopenedZip, "Datos");
    const reopenedDrawings = await relatedParts(reopenedZip, reopenedSheet, "drawing");
    expect(reopenedDrawings).toHaveLength(1);
    const reopenedCharts = await relatedParts(reopenedZip, reopenedDrawings[0], "chart");
    expect(reopenedCharts).toHaveLength(1);
    expect(await readPart(reopenedZip, reopenedCharts[0])).toContain("Quantity by item");
  });

  it("preserves zero and omits blank points in the native chart cache", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const chart: WorkbookChart = {
      id: "sparse-chart", sheetId: data.id, title: "Sparse values", type: "column",
      source: { sheetId: data.id, startRow: 0, endRow: 3, startColumn: 0, endColumn: 1 },
      rowId: data.rows[5], columnId: data.columns[3], width: 480, height: 280, headers: true,
    };
    engine.apply({ id: "sparse-chart-values", operations: [
      { kind: "cell", address: engine.address(data.id, 1, 1), input: "0" },
      { kind: "clear", range: { sheetId: data.id, startRow: 2, endRow: 2, startColumn: 1, endColumn: 1 } },
      { kind: "chart_set", chart },
    ] });
    const bytes = await engine.export();
    const zip = await JSZip.loadAsync(bytes);
    const sheetPart = await worksheetPart(zip, "Datos");
    const drawings = await relatedParts(zip, sheetPart, "drawing");
    expect(drawings).toHaveLength(1);
    const charts = await relatedParts(zip, drawings[0], "chart");
    expect(charts).toHaveLength(1);
    const cache = xmlElements(await readPart(zip, charts[0]), "numCache")[0];
    expect(Array.from(cache.getElementsByTagNameNS("*", "ptCount"))[0]?.getAttribute("val")).toBe("3");
    const points = Array.from(cache.getElementsByTagNameNS("*", "pt"))
      .map((point) => [point.getAttribute("idx"), Array.from(point.getElementsByTagNameNS("*", "v"))[0]?.textContent]);
    expect(points).toEqual([["0", "0"], ["2", "4"]]);
    const excel = await openWithExcel(bytes);
    expect(excel.getWorksheet("Datos")?.getCell("B2").value).toBe(0);
    expect(excel.getWorksheet("Datos")?.getCell("B3").value).toBeNull();
    const reopened = await openSpreadsheet(bytes);
    expect(reopened.objects.charts).toContainEqual(chart);
  });

  it("exports a pivot table, its linked cache and source range, and reopens it", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const summary = sheetNamed(engine.sheets, "Resumen");
    const pivot: WorkbookPivot = {
      id: "pivot-quantity",
      name: "QuantityByItem",
      source: { sheetId: data.id, startRow: 0, endRow: 3, startColumn: 0, endColumn: 2 },
      target: engine.address(summary.id, 1, 4),
      rows: [0],
      columns: [],
      values: [{ field: 1, aggregation: "sum", name: "Total Qty" }],
      filters: [],
    };
    engine.apply({ id: "add-pivot", operations: [{ kind: "pivot_set", pivot }] });
    engine.apply({ id: "refresh-pivot", operations: [{ kind: "pivot_refresh", id: pivot.id }] });

    const bytes = await engine.export();
    const zip = await JSZip.loadAsync(bytes);
    const sheetPart = await worksheetPart(zip, "Resumen");
    const pivots = await relatedParts(zip, sheetPart, "pivotTable");
    expect(pivots).toHaveLength(1);
    const pivotXml = await readPart(zip, pivots[0]);
    const definition = xmlElements(pivotXml, "pivotTableDefinition")[0];
    expect(definition?.getAttribute("name")).toBe("QuantityByItem");
    const rowFields = xmlElements(pivotXml, "rowFields")[0];
    const rowField = rowFields && Array.from(rowFields.getElementsByTagNameNS("*", "field"))[0];
    expect(rowField?.getAttribute("x")).toBe("0");
    const measure = xmlElements(pivotXml, "dataField")[0];
    expect(measure?.getAttribute("fld")).toBe("1");
    expect(measure?.getAttribute("name")).toBe("Total Qty");
    expect([null, "sum"]).toContain(measure?.getAttribute("subtotal"));
    expect(xmlElements(pivotXml, "location")[0]?.getAttribute("ref")
      ?.replace(/\$/g, "").split(":")[0]).toBe("E2");
    const caches = await relatedParts(zip, pivots[0], "pivotCacheDefinition");
    expect(caches).toHaveLength(1);
    expect(await relatedParts(zip, "xl/workbook.xml", "pivotCacheDefinition")).toContain(caches[0]);
    const cacheXml = await readPart(zip, caches[0]);
    const source = xmlElements(cacheXml, "worksheetSource")[0];
    expect(source?.getAttribute("sheet")).toBe("Datos");
    expect(source?.getAttribute("ref")?.replace(/\$/g, "")).toBe("A1:C4");
    expect(xmlElements(cacheXml, "cacheField").map((field) => field.getAttribute("name")))
      .toEqual(["Item", "Qty", "Price"]);
    const overrides = xmlElements(await readPart(zip, "[Content_Types].xml"), "Override");
    expect(overrides.some((item) =>
      item.getAttribute("PartName") === `/${pivots[0]}` &&
      item.getAttribute("ContentType")?.includes("pivotTable+xml"),
    )).toBe(true);
    expect(overrides.some((item) =>
      item.getAttribute("PartName") === `/${caches[0]}` &&
      item.getAttribute("ContentType")?.includes("pivotCacheDefinition+xml"),
    )).toBe(true);

    expect((await openWithExcel(bytes)).getWorksheet("Datos")?.getCell("B2").value).toBe(2);
    const reopened = await openSpreadsheet(bytes);
    const pivotAgain = reopened.objects.pivots.find((item) => item.name === pivot.name);
    expect(pivotAgain).toMatchObject({ rows: [0], columns: [], values: pivot.values });
    expect(pivotAgain?.source).toMatchObject({
      sheetId: sheetNamed(reopened.sheets, "Datos").id,
      startRow: 0, endRow: 3, startColumn: 0, endColumn: 2,
    });
    expect(pivotAgain?.target).toEqual(reopened.address(sheetNamed(reopened.sheets, "Resumen").id, 1, 4));
    const reopenedZip = await JSZip.loadAsync(await reopened.export());
    const reopenedSheet = await worksheetPart(reopenedZip, "Resumen");
    const reopenedPivots = await relatedParts(reopenedZip, reopenedSheet, "pivotTable");
    expect(reopenedPivots).toHaveLength(1);
    expect(await relatedParts(reopenedZip, reopenedPivots[0], "pivotCacheDefinition")).toHaveLength(1);
  });

  it.each([
    { label: "single page item", selected: [4], names: ["Pencil"], total: 2 },
    { label: "multiple page items", selected: [4, 6], names: ["Pencil", "Pen"], total: 5 },
  ])("imports native pivot filters for $label without custom metadata", async ({ selected, names, total }) => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const summary = sheetNamed(engine.sheets, "Resumen");
    const pivot: WorkbookPivot = {
      id: "filter-pivot", name: "FilteredPivot",
      source: { sheetId: data.id, startRow: 0, endRow: 3, startColumn: 0, endColumn: 2 },
      target: engine.address(summary.id, 1, 4), rows: [0], columns: [],
      values: [{ field: 1, aggregation: "sum", name: "Total Qty" }],
      filters: [{ field: 2, values: selected }],
    };
    engine.apply({ id: "create-filter-pivot", operations: [{ kind: "pivot_set", pivot }] });
    const original = await engine.export();
    const sourceZip = await JSZip.loadAsync(original);
    const sourceSheet = await worksheetPart(sourceZip, "Resumen");
    const sourcePivots = await relatedParts(sourceZip, sourceSheet, "pivotTable");
    expect(sourcePivots).toHaveLength(1);
    const sourceXml = await readPart(sourceZip, sourcePivots[0]);
    const page = xmlElements(sourceXml, "pageField")[0];
    expect(page?.getAttribute("fld")).toBe("2");
    if (selected.length === 1) expect(page?.getAttribute("item")).not.toBeNull();
    else expect(xmlElements(sourceXml, "item").some((item) => item.getAttribute("h") === "1")).toBe(true);

    const imported = await openSpreadsheet(await withoutCustomMetadata(original));
    expect(imported.objects.pivots).toHaveLength(1);
    expect(imported.objects.pivots[0]).toMatchObject({ name: "FilteredPivot", filters: [{ field: 2, values: selected }] });
    await imported.calculate();
    const importedSummary = sheetNamed(imported.sheets, "Resumen");
    for (const [index, name] of names.entries())
      expect(imported.getCell(imported.address(importedSummary.id, index + 2, 4)).value).toBe(name);
    expect(imported.getCell(imported.address(importedSummary.id, names.length + 2, 5)).value).toBe(total);

    const saved = await imported.export();
    const excel = await openWithExcel(saved);
    expect(excel.getWorksheet("Resumen")?.getCell(names.length === 1 ? "F4" : "F5").value).toBe(total);
    const reopened = await openSpreadsheet(await withoutCustomMetadata(saved));
    expect(reopened.objects.pivots).toHaveLength(1);
    expect(reopened.objects.pivots[0].filters).toEqual([{ field: 2, values: selected }]);
    await reopened.calculate();
    const finalSheet = sheetNamed(reopened.sheets, "Resumen");
    expect(reopened.getCell(reopened.address(finalSheet.id, names.length + 2, 5)).value).toBe(total);
  });

  it.each(["workbook", "worksheet"] as const)("rejects a protected %s explicitly", async (kind) => {
    const workbook = await openWithExcel(await workbookFixture());
    if (kind === "worksheet") await workbook.getWorksheet("Datos")!.protect("test-only", { spinCount: 1 });
    const initial = Uint8Array.from(new Uint8Array(await workbook.xlsx.writeBuffer()));
    const zip = await JSZip.loadAsync(initial);
    if (kind === "workbook") {
      const part = "xl/workbook.xml";
      const document = new DOMParser().parseFromString(await readPart(zip, part), "application/xml");
      const root = document.documentElement!;
      const protection = document.createElementNS(root.namespaceURI, "workbookProtection");
      protection.setAttribute("lockStructure", "1");
      protection.setAttribute("workbookPassword", "DAA7");
      const before = document.getElementsByTagNameNS("*", "bookViews")[0] ??
        document.getElementsByTagNameNS("*", "sheets")[0];
      root.insertBefore(protection, before ?? null);
      zip.file(part, new XMLSerializer().serializeToString(document));
      expect(xmlElements(await readPart(zip, part), "workbookProtection")).toHaveLength(1);
    } else {
      const sheetPart = await worksheetPart(zip, "Datos");
      expect(xmlElements(await readPart(zip, sheetPart), "sheetProtection")).toHaveLength(1);
    }
    const bytes = Uint8Array.from(await zip.generateAsync({ type: "uint8array" }));
    await expect(openSpreadsheet(bytes)).rejects.toThrow("SPREADSHEET_FEATURE_UNSUPPORTED");
  });

  it("accepts an empty workbookProtection element without active locks", async () => {
    const zip = await JSZip.loadAsync(await workbookFixture());
    const part = "xl/workbook.xml";
    const document = new DOMParser().parseFromString(await readPart(zip, part), "application/xml");
    const root = document.documentElement!;
    const protection = document.createElementNS(root.namespaceURI, "workbookProtection");
    const before = document.getElementsByTagNameNS("*", "bookViews")[0] ??
      document.getElementsByTagNameNS("*", "sheets")[0];
    root.insertBefore(protection, before ?? null);
    zip.file(part, new XMLSerializer().serializeToString(document));
    const present = xmlElements(await readPart(zip, part), "workbookProtection");
    expect(present).toHaveLength(1);
    expect(present[0].attributes.length).toBe(0);
    const bytes = Uint8Array.from(await zip.generateAsync({ type: "uint8array" }));
    const engine = await openSpreadsheet(bytes);
    const data = sheetNamed(engine.sheets, "Datos");
    expect(engine.getCell(engine.address(data.id, 1, 1)).value).toBe(2);
    const saved = await openWithExcel(await engine.export());
    expect(saved.getWorksheet("Datos")?.getCell("B2").value).toBe(2);
  });

  it("duplicates native objects with independent identities and sheet references", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const media = pngFixture();
    const image: WorkbookImage = {
      id: "original-image", sheetId: data.id, mediaId: media.id,
      rowId: data.rows[6], columnId: data.columns[3],
      width: 40, height: 24, description: "Copied image",
    };
    const chart: WorkbookChart = {
      id: "original-chart", sheetId: data.id, title: "Copied chart", type: "column",
      source: { sheetId: data.id, startRow: 0, endRow: 3, startColumn: 0, endColumn: 1 },
      rowId: data.rows[6], columnId: data.columns[6], width: 480, height: 280, headers: true,
    };
    const pivot: WorkbookPivot = {
      id: "original-pivot", name: "OriginalPivot",
      source: { sheetId: data.id, startRow: 0, endRow: 3, startColumn: 0, endColumn: 2 },
      target: engine.address(data.id, 1, 4), rows: [0], columns: [],
      values: [{ field: 1, aggregation: "sum", name: "Total Qty" }], filters: [],
    };
    engine.addMedia(media);
    engine.apply({ id: "original-objects", operations: [
      { kind: "image_set", image }, { kind: "chart_set", chart }, { kind: "pivot_set", pivot },
    ] });
    await engine.calculate();
    engine.apply({ id: "duplicate-with-objects", operations: [
      { kind: "sheet_duplicate", sheetId: data.id, newId: "copied-sheet", name: "Copia Datos" },
    ] });

    const checkObjects = (objects: typeof engine.objects, sheets: typeof engine.sheets) => {
      const original = sheetNamed(sheets, "Datos");
      const copy = sheetNamed(sheets, "Copia Datos");
      expect(copy.id).not.toBe(original.id);
      expect(objects.images).toHaveLength(2);
      expect(objects.charts).toHaveLength(2);
      expect(objects.pivots).toHaveLength(2);
      expect(objects.images.find((item) => item.id === image.id)).toMatchObject(image);
      expect(objects.charts.find((item) => item.id === chart.id)).toMatchObject(chart);
      expect(objects.pivots.find((item) => item.id === pivot.id)).toMatchObject(pivot);
      const copiedImage = objects.images.find((item) => item.sheetId === copy.id)!;
      const copiedChart = objects.charts.find((item) => item.sheetId === copy.id)!;
      const copiedPivot = objects.pivots.find((item) => item.target.sheetId === copy.id)!;
      expect(copiedImage.id).not.toBe(image.id);
      expect(copiedImage).toMatchObject({ mediaId: media.id, rowId: copy.rows[6], columnId: copy.columns[3] });
      expect(copiedChart.id).not.toBe(chart.id);
      expect(copiedChart).toMatchObject({ rowId: copy.rows[6], columnId: copy.columns[6],
        source: { sheetId: copy.id, startRow: 0, endRow: 3, startColumn: 0, endColumn: 1 } });
      expect(copiedPivot.id).not.toBe(pivot.id);
      expect(copiedPivot.name).not.toBe(pivot.name);
      expect(copiedPivot).toMatchObject({
        source: { sheetId: copy.id, startRow: 0, endRow: 3, startColumn: 0, endColumn: 2 },
        target: { sheetId: copy.id, rowId: copy.rows[1], columnId: copy.columns[4] },
      });
      expect(copy.rows[1]).not.toBe(original.rows[1]);
      expect(copy.columns[4]).not.toBe(original.columns[4]);
    };
    checkObjects(engine.objects, engine.sheets);

    const bytes = await engine.export();
    const reopened = await openSpreadsheet(bytes);
    checkObjects(reopened.objects, reopened.sheets);
    const workbook = await openWithExcel(bytes);
    const zip = await JSZip.loadAsync(bytes);
    const chartParts: string[] = [];
    const pivotParts: string[] = [];
    for (const name of ["Datos", "Copia Datos"]) {
      expect(workbook.getWorksheet(name)?.getCell("B2").value).toBe(2);
      expect(workbook.getWorksheet(name)?.getImages()).toHaveLength(1);
      const sheetPart = await worksheetPart(zip, name);
      const drawings = await relatedParts(zip, sheetPart, "drawing");
      expect(drawings).toHaveLength(1);
      expect(await relatedParts(zip, drawings[0], "image")).toHaveLength(1);
      const charts = await relatedParts(zip, drawings[0], "chart");
      expect(charts).toHaveLength(1);
      chartParts.push(charts[0]);
      const formulas = xmlElements(await readPart(zip, charts[0]), "f").map((item) => item.textContent ?? "");
      expect(formulas.some((formula) => formula.includes(name))).toBe(true);
      const pivots = await relatedParts(zip, sheetPart, "pivotTable");
      expect(pivots).toHaveLength(1);
      pivotParts.push(pivots[0]);
      const caches = await relatedParts(zip, pivots[0], "pivotCacheDefinition");
      expect(caches).toHaveLength(1);
      const source = xmlElements(await readPart(zip, caches[0]), "worksheetSource")[0];
      expect(source?.getAttribute("sheet")).toBe(name);
      expect(source?.getAttribute("ref")?.replace(/\$/g, "")).toBe("A1:C4");
    }
    expect(new Set(chartParts).size).toBe(2);
    expect(new Set(pivotParts).size).toBe(2);
  });

  it("exports one consistent revision when an edit arrives during ZIP creation", async () => {
    const engine = await openSpreadsheet(await workbookFixture());
    const data = sheetNamed(engine.sheets, "Datos");
    const address = engine.address(data.id, 1, 1);
    const chart: WorkbookChart = {
      id: "concurrent-chart", sheetId: data.id, title: "Before export", type: "column",
      source: { sheetId: data.id, startRow: 0, endRow: 3, startColumn: 0, endColumn: 1 },
      rowId: data.rows[5], columnId: data.columns[3], width: 480, height: 280, headers: true,
    };
    engine.apply({ id: "before-export", operations: [{ kind: "chart_set", chart }] });
    await engine.calculate();

    let signalStarted = () => {};
    let release = () => {};
    const started = new Promise<void>((resolve) => { signalStarted = resolve; });
    const gate = new Promise<void>((resolve) => { release = resolve; });
    const prototype = Object.getPrototypeOf(new ExcelJS.Workbook().xlsx) as ExcelJS.Xlsx;
    const writeBuffer = prototype.writeBuffer;
    const spy = vi.spyOn(prototype, "writeBuffer").mockImplementation(function (this: ExcelJS.Xlsx, options) {
      const written = writeBuffer.call(this, options);
      signalStarted();
      return Promise.all([gate, written]).then(([, bytes]) => bytes);
    });

    try {
      const pending = engine.export();
      await Promise.race([
        started,
        pending.then(() => { throw new Error("Export finished before ZIP creation was observed"); }),
      ]);
      const updated = { ...chart, title: "After export" };
      engine.apply({ id: "during-export", operations: [
        { kind: "cell", address, input: "9" },
        { kind: "chart_set", chart: updated },
      ] });
      release();
      const bytes = await pending;
      spy.mockRestore();

      expect((await openWithExcel(bytes)).getWorksheet("Datos")?.getCell("B2").value).toBe(2);
      const reopened = await openSpreadsheet(bytes);
      expect(reopened.getCell(address).value).toBe(2);
      expect(reopened.objects.charts).toHaveLength(1);
      expect(reopened.objects.charts[0]).toMatchObject(chart);
      const zip = await JSZip.loadAsync(bytes);
      const drawings = await relatedParts(zip, await worksheetPart(zip, "Datos"), "drawing");
      expect(drawings).toHaveLength(1);
      const charts = await relatedParts(zip, drawings[0], "chart");
      expect(charts).toHaveLength(1);
      expect(await readPart(zip, charts[0])).toContain("Before export");

      expect(engine.getCell(address).value).toBe(9);
      expect(engine.objects.charts[0]).toMatchObject(updated);
      const latest = await openSpreadsheet(await engine.export());
      expect(latest.getCell(address).value).toBe(9);
      expect(latest.objects.charts[0]).toMatchObject(updated);
    } finally {
      release();
      spy.mockRestore();
    }
  });
});
