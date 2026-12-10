import http from "node:http";
import https from "node:https";
import net from "node:net";
import { posix } from "node:path";
import tls from "node:tls";
import { DOMParser, XMLSerializer, type Element as XmlElement, type Node as XmlNode } from "@xmldom/xmldom";
import JSZip from "jszip";
import { beforeAll, describe, expect, it, vi } from "vitest";

import {
  inspectSpreadsheetCapabilities,
  openSpreadsheet,
  restoreSpreadsheet,
  SpreadsheetFeatureError,
  spreadsheetFeatureFailure,
  workbookCapabilitiesSchema,
} from "../index.js";
import type { WorkbookOperation } from "../domain/operations.js";
import { pngFixture, readPart, sheetNamed, worksheetPart } from "./fixtures.js";
import {
  ART_NS,
  absPathFixture,
  absPathValue,
  calculationTransitionFixture,
  CONTENT_NS,
  DRAWING_NS,
  EXTERNAL_BOOKS,
  EXTERNAL_FORMULAS,
  EXTERNAL_TYPED_CELLS,
  externalAxisFixture,
  externalBookFixture,
  externalWithWorksheetExtension,
  homonymousNamesFixture,
  localFormulaBatchFixture,
  MAIN_NS,
  MC_NS,
  mixedDefinedNameFixture,
  mixedDrawingFixture,
  PACKAGE_REL_NS,
  REL_NS,
  sortExternalDependencyFixture,
  strictExternalNamesFixture,
  threeDimensionalFixture,
  unsupportedFixture,
  X15_NS,
  X15AC_NS,
} from "./compatibility_fixtures.js";

beforeAll(async () => { await import("../formulas/runtime.js"); });

const elements = (node: XmlNode): XmlElement[] =>
  Array.from(node.childNodes).filter((item): item is XmlElement => item.nodeType === 1);

const parsePart = async (zip: JSZip, name: string) =>
  new DOMParser().parseFromString(await readPart(zip, name), "application/xml");

const blockNetwork = () => {
  const blocked = () => { throw new Error("External access during workbook processing"); };
  return [
    vi.spyOn(globalThis, "fetch").mockImplementation(blocked),
    vi.spyOn(http, "request").mockImplementation(blocked),
    vi.spyOn(http, "get").mockImplementation(blocked),
    vi.spyOn(https, "request").mockImplementation(blocked),
    vi.spyOn(https, "get").mockImplementation(blocked),
    vi.spyOn(net, "connect").mockImplementation(blocked),
    vi.spyOn(net, "createConnection").mockImplementation(blocked),
    vi.spyOn(tls, "connect").mockImplementation(blocked),
  ];
};

const expectAbsPaths = async (
  bytes: Uint8Array,
  count: number,
  requiresNamespace = X15_NS,
): Promise<void> => {
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const workbook = await parsePart(zip, "xl/workbook.xml");
  const root = workbook.documentElement;
  if (!root) throw new Error("Workbook has no root element");
  const children = elements(root);
  const blocks = Array.from(workbook.getElementsByTagNameNS(MC_NS, "AlternateContent"));
  expect(blocks).toHaveLength(count);
  const properties = children.findIndex((node) => node.namespaceURI === MAIN_NS && node.localName === "workbookPr");
  expect(properties).toBeGreaterThanOrEqual(0);
  expect(children.slice(properties, properties + count + 2).map((node) => node.localName))
    .toEqual(["workbookPr", ...Array(count).fill("AlternateContent"), "bookViews"]);
  blocks.forEach((block, index) => {
    expect(block.parentNode).toBe(root);
    const choices = elements(block);
    expect(choices.map((node) => [node.namespaceURI, node.localName])).toEqual([[MC_NS, "Choice"]]);
    const choice = choices[0];
    const requires = choice.getAttribute("Requires");
    expect(requires).toBeTruthy();
    expect(choice.lookupNamespaceURI(requires!)).toBe(requiresNamespace);
    const paths = elements(choice);
    expect(paths.map((node) => [node.namespaceURI, node.localName])).toEqual([[X15AC_NS, "absPath"]]);
    expect(paths[0].lookupNamespaceURI(paths[0].prefix)).toBe(X15AC_NS);
    expect(paths[0].getAttribute("url")).toBe(absPathValue(index));
  });
};

const relationshipPart = (source: string): string =>
  posix.join(posix.dirname(source), "_rels", `${posix.basename(source)}.rels`);

const targetPart = (source: string, target: string): string =>
  target.startsWith("/") ? target.slice(1) : posix.normalize(posix.join(posix.dirname(source), target));

const drawingElement = (node: XmlElement): unknown => ({
  name: [node.namespaceURI, node.localName],
  attributes: Array.from(node.attributes)
    .filter((attribute) => !/^xmlns(?::|$)/.test(attribute.name))
    .filter((attribute) => !(node.localName === "cNvPr" && attribute.name === "id"))
    .filter((attribute) => !(node.localName === "blip" && attribute.namespaceURI === REL_NS && attribute.localName === "embed"))
    .map((attribute) => [attribute.namespaceURI ?? "", attribute.localName ?? attribute.name, attribute.value])
    .sort((left, right) => left.join("|").localeCompare(right.join("|"))),
  children: Array.from(node.childNodes).flatMap((child) => {
    if (child.nodeType === 1) return [drawingElement(child as XmlElement)];
    return child.nodeType === 3 && child.nodeValue?.trim() ? [child.nodeValue] : [];
  }),
});

const inspectMixedDrawing = async (bytes: Uint8Array) => {
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const sheetPart = await worksheetPart(zip, "Data");
  const worksheet = await parsePart(zip, sheetPart);
  const references = Array.from(worksheet.getElementsByTagNameNS(MAIN_NS, "drawing"));
  expect(references).toHaveLength(1);
  const sheetRels = await parsePart(zip, relationshipPart(sheetPart));
  const link = Array.from(sheetRels.getElementsByTagNameNS(PACKAGE_REL_NS, "Relationship"))
    .find((item) => item.getAttribute("Id") === references[0].getAttributeNS(REL_NS, "id"));
  expect(link).toBeDefined();
  expect(link!.getAttribute("Type")).toBe(`${REL_NS}/drawing`);
  expect(link!.getAttribute("TargetMode")).not.toBe("External");
  const drawingPart = targetPart(sheetPart, link!.getAttribute("Target")!);
  const drawing = await parsePart(zip, drawingPart);
  if (!drawing.documentElement) throw new Error("Drawing has no root element");
  expect([drawing.documentElement.namespaceURI, drawing.documentElement.localName]).toEqual([DRAWING_NS, "wsDr"]);
  const anchors = elements(drawing.documentElement);
  expect(anchors).toHaveLength(3);
  const names = anchors.map((anchor) => anchor.getElementsByTagNameNS(DRAWING_NS, "cNvPr")[0]?.getAttribute("name"));
  expect(new Set(names).size).toBe(3);
  const ids = Array.from(drawing.getElementsByTagNameNS(DRAWING_NS, "cNvPr"))
    .map((node) => node.getAttribute("id"));
  expect(ids).toHaveLength(3);
  expect(new Set(ids).size).toBe(3);
  for (const id of ids) {
    expect(id).toMatch(/^[1-9]\d*$/);
    expect(Number(id)).toBeLessThanOrEqual(0xffffffff);
  }
  const picture = drawing.getElementsByTagNameNS(DRAWING_NS, "pic");
  expect(picture).toHaveLength(1);
  expect(drawing.getElementsByTagNameNS(DRAWING_NS, "sp")).toHaveLength(2);
  const blip = picture[0].getElementsByTagNameNS(ART_NS, "blip")[0];
  const drawingRels = await parsePart(zip, relationshipPart(drawingPart));
  const imageLink = Array.from(drawingRels.getElementsByTagNameNS(PACKAGE_REL_NS, "Relationship"))
    .find((item) => item.getAttribute("Id") === blip?.getAttributeNS(REL_NS, "embed"));
  expect(imageLink).toBeDefined();
  expect(imageLink!.getAttribute("Type")).toBe(`${REL_NS}/image`);
  expect(imageLink!.getAttribute("TargetMode")).not.toBe("External");
  const imagePart = targetPart(drawingPart, imageLink!.getAttribute("Target")!);
  const image = zip.file(imagePart);
  expect(image).not.toBeNull();
  expect(await image!.async("uint8array")).toEqual(pngFixture().bytes);
  const types = await parsePart(zip, "[Content_Types].xml");
  const overrides = Array.from(types.getElementsByTagNameNS(CONTENT_NS, "Override"));
  const defaults = Array.from(types.getElementsByTagNameNS(CONTENT_NS, "Default"));
  expect(overrides.find((node) => node.getAttribute("PartName") === `/${drawingPart}`)?.getAttribute("ContentType"))
    .toBe("application/vnd.openxmlformats-officedocument.drawing+xml");
  const imageType = overrides.find((node) => node.getAttribute("PartName") === `/${imagePart}`)
    ?? defaults.find((node) => node.getAttribute("Extension") === "png");
  expect(imageType?.getAttribute("ContentType")).toBe("image/png");
  return {
    order: names,
    anchors: Object.fromEntries(anchors.map((anchor, index) => [names[index]!, drawingElement(anchor)])),
    picture: picture[0],
    drawing,
  };
};

const expectExternalBooks = async (bytes: Uint8Array, edited: number, dataScope = "0"): Promise<void> => {
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const workbookPart = "xl/workbook.xml";
  const workbook = await parsePart(zip, workbookPart);
  const references = Array.from(workbook.getElementsByTagNameNS(MAIN_NS, "externalReference"));
  expect(references).toHaveLength(EXTERNAL_BOOKS.length);
  const workbookRels = await parsePart(zip, relationshipPart(workbookPart));
  const relations = Array.from(workbookRels.getElementsByTagNameNS(PACKAGE_REL_NS, "Relationship"));
  const types = await parsePart(zip, "[Content_Types].xml");
  const overrides = Array.from(types.getElementsByTagNameNS(CONTENT_NS, "Override"));
  const linkedParts = new Set<string>();
  for (const [index, reference] of references.entries()) {
    const id = reference.getAttributeNS(REL_NS, "id");
    const relation = relations.find((node) => node.getAttribute("Id") === id);
    expect(relation).toBeDefined();
    expect(relation!.getAttribute("Type")).toBe(`${REL_NS}/externalLink`);
    expect(relation!.getAttribute("TargetMode")).not.toBe("External");
    const part = targetPart(workbookPart, relation!.getAttribute("Target")!);
    expect(part).toMatch(/^xl\/externalLinks\/[^/]+\.xml$/);
    expect(linkedParts.has(part)).toBe(false);
    linkedParts.add(part);
    const contentType = overrides.filter((node) => node.getAttribute("PartName") === `/${part}`);
    expect(contentType).toHaveLength(1);
    expect(contentType[0].getAttribute("ContentType"))
      .toBe("application/vnd.openxmlformats-officedocument.spreadsheetml.externalLink+xml");
    const external = await parsePart(zip, part);
    const books = Array.from(external.getElementsByTagNameNS(MAIN_NS, "externalBook"));
    expect(books).toHaveLength(1);
    const expected = EXTERNAL_BOOKS[index];
    const sheetNames = Array.from(books[0].getElementsByTagNameNS(MAIN_NS, "sheetName"));
    expect(sheetNames.map((node) => node.getAttribute("val"))).toEqual([expected.sheet]);
    const names = Array.from(books[0].getElementsByTagNameNS(MAIN_NS, "definedName"));
    expect(names.map((node) => [node.getAttribute("name"), node.getAttribute("refersTo")]))
      .toEqual([[expected.name, `'${expected.sheet}'!$A$1`]]);
    const sheetData = Array.from(books[0].getElementsByTagNameNS(MAIN_NS, "sheetData"));
    expect(sheetData).toHaveLength(1);
    expect(sheetData[0].getAttribute("sheetId")).toBe("0");
    const cached = Array.from(sheetData[0].getElementsByTagNameNS(MAIN_NS, "cell"));
    const expectedCache = [
      ["A1", "n", expected.cached],
      ...(index === 0 ? EXTERNAL_TYPED_CELLS.map((cell) => [cell.source, cell.type, cell.xml]) : []),
    ];
    expect(cached.map((cell) => [
      cell.getAttribute("r"), cell.getAttribute("t"),
      cell.getElementsByTagNameNS(MAIN_NS, "v")[0]?.textContent,
    ])).toEqual(expectedCache);
    const rels = await parsePart(zip, relationshipPart(part));
    const source = Array.from(rels.getElementsByTagNameNS(PACKAGE_REL_NS, "Relationship"))
      .find((node) => node.getAttribute("Id") === books[0].getAttributeNS(REL_NS, "id"));
    expect(source).toBeDefined();
    expect(source!.getAttribute("Type")).toBe(`${REL_NS}/externalLinkPath`);
    expect(source!.getAttribute("TargetMode")).toBe("External");
    expect(source!.getAttribute("Target")).toBe(expected.target);
  }
  const names = Array.from(workbook.getElementsByTagNameNS(MAIN_NS, "definedName"));
  const entries = names.map((node) => ({
    name: node.getAttribute("name"),
    scope: node.hasAttribute("localSheetId") ? node.getAttribute("localSheetId") : null,
    value: node.textContent,
  }));
  expect(entries).toEqual(expect.arrayContaining([
    { name: "LocalValue", scope: null, value: "Data!$A$1" },
    { name: "GlobalRemote", scope: null, value: EXTERNAL_FORMULAS[0] },
    { name: "SheetRemote", scope: dataScope, value: EXTERNAL_FORMULAS[1] },
  ]));
  expect(entries.filter((entry) => ["LocalValue", "GlobalRemote", "SheetRemote"].includes(entry.name!)))
    .toHaveLength(3);
  const sheet = await parsePart(zip, await worksheetPart(zip, "Data"));
  const cells = Array.from(sheet.getElementsByTagNameNS(MAIN_NS, "c"));
  for (const [index, address] of ["B1", "B2"].entries()) {
    const cell = cells.find((node) => node.getAttribute("r") === address);
    expect(cell).toBeDefined();
    expect(cell!.getElementsByTagNameNS(MAIN_NS, "f")[0]?.textContent).toBe(EXTERNAL_FORMULAS[index]);
    expect(cell!.getElementsByTagNameNS(MAIN_NS, "v")[0]?.textContent).toBe(EXTERNAL_BOOKS[index].cached);
  }
  for (const expected of EXTERNAL_TYPED_CELLS) {
    const cell = cells.find((node) => node.getAttribute("r") === expected.address);
    expect(cell).toBeDefined();
    expect(cell!.getAttribute("t")).toBe(expected.type);
    expect(cell!.getElementsByTagNameNS(MAIN_NS, "f")[0]?.textContent).toBe(expected.formula);
    expect(cell!.getElementsByTagNameNS(MAIN_NS, "v")[0]?.textContent).toBe(expected.xml);
  }
  expect(cells.find((node) => node.getAttribute("r") === "C1")
    ?.getElementsByTagNameNS(MAIN_NS, "v")[0]?.textContent).toBe(String(edited));
};

describe("OOXML compatibility preservation", () => {
  it("reports preserved workbook locations and cached external links before opening", async () => {
    const local = await inspectSpreadsheetCapabilities(await absPathFixture(["x15"]));
    expect(workbookCapabilitiesSchema.parse(local)).toEqual(local);
    expect(local).toMatchObject({ editable: true, calculation: "local" });
    expect(local.features).toContainEqual({ code: "workbook_location", support: "preserved" });

    const external = await inspectSpreadsheetCapabilities(await externalBookFixture());
    expect(workbookCapabilitiesSchema.parse(external)).toEqual(external);
    expect(external).toMatchObject({ editable: true, calculation: "cached_external" });
    expect(external.features).toContainEqual({ code: "external_workbook_links", support: "preserved" });
  });

  it.each([
    { kind: "macros", code: "macros" },
    { kind: "dde", code: "external_data_source" },
    { kind: "unknown_mc", code: "markup_compatibility" },
  ] as const)("identifies unsupported $kind before editing", async ({ kind, code }) => {
    const input = await unsupportedFixture(kind);
    const capabilities = await inspectSpreadsheetCapabilities(input);
    expect(workbookCapabilitiesSchema.parse(capabilities)).toEqual(capabilities);
    expect(capabilities.editable).toBe(false);
    expect(capabilities.features).toContainEqual({ code, support: "unsupported" });
    const result: unknown = await openSpreadsheet(input).then(
      (engine) => { engine.destroy(); return undefined; },
      (error: unknown) => error,
    );
    expect(result).toBeInstanceOf(SpreadsheetFeatureError);
    expect(result).toMatchObject({ code: "SPREADSHEET_FEATURE_UNSUPPORTED", message: "SPREADSHEET_FEATURE_UNSUPPORTED" });
    expect(spreadsheetFeatureFailure(result)).toEqual(capabilities);
  });

  it.each([
    { label: "x15 at workbook scope", aliases: ["x15"], requiresNamespace: X15_NS },
    { label: "an aliased namespace on the choice", aliases: ["capability"], requiresNamespace: X15_NS },
    { label: "multiple adjacent compatible blocks", aliases: ["x15", "capability"], requiresNamespace: X15_NS },
    { label: "the legacy x15ac namespace alias", aliases: ["legacy"], requiresNamespace: X15AC_NS },
  ])("preserves $label through editing, export, reopen and replay", async ({ aliases, requiresNamespace }) => {
    const input = await absPathFixture(aliases, requiresNamespace);
    await expectAbsPaths(input, aliases.length, requiresNamespace);
    const engine = await openSpreadsheet(input);
    try {
      const data = sheetNamed(engine.sheets, "Data");
      const address = engine.address(data.id, 0, 2);
      engine.apply({ id: "local-edit", operations: [{ kind: "cell", address, input: "23" }] });
      expect(engine.getCell(address).value).toBe(23);
      const saved = await engine.export();
      await expectAbsPaths(saved, aliases.length, requiresNamespace);
      const reopened = await openSpreadsheet(saved);
      try {
        expect(reopened.getCell(reopened.address(sheetNamed(reopened.sheets, "Data").id, 0, 2)).value).toBe(23);
        await expectAbsPaths(await reopened.export(), aliases.length, requiresNamespace);
      } finally {
        reopened.destroy();
      }
      const restored = await restoreSpreadsheet(engine.snapshot());
      try {
        expect(restored.getCell(address).value).toBe(23);
        await expectAbsPaths(await restored.export(), aliases.length, requiresNamespace);
      } finally {
        restored.destroy();
      }
    } finally {
      engine.destroy();
    }
  });

  it("preserves external book graphs, names, formulas and caches without fetching sources", async () => {
    const input = await externalBookFixture();
    await expectExternalBooks(input, 5);
    const requests = blockNetwork();
    try {
      const engine = await openSpreadsheet(input);
      try {
        const data = sheetNamed(engine.sheets, "Data");
        const address = engine.address(data.id, 0, 2);
        expect(engine.getCell(engine.address(data.id, 0, 1))).toMatchObject({ formula: EXTERNAL_FORMULAS[0], value: 42 });
        expect(engine.getCell(engine.address(data.id, 1, 1))).toMatchObject({ formula: EXTERNAL_FORMULAS[1], value: 84 });
        for (const [expected, row, column] of [
          [EXTERNAL_TYPED_CELLS[0], 0, 3], [EXTERNAL_TYPED_CELLS[1], 1, 3], [EXTERNAL_TYPED_CELLS[2], 0, 4],
        ] as const) {
          expect(engine.getCell(engine.address(data.id, row, column))).toMatchObject({
            formula: expected.formula, value: expected.value,
            ...(expected.type === "e" ? { valueKind: "error" } : {}),
          });
        }
        expect(engine.captureView(true).calculationPending).toBe(true);
        engine.apply({ id: "local-edit", operations: [{ kind: "cell", address, input: "23" }] });
        expect(engine.getCell(address).value).toBe(23);
        const saved = await engine.export();
        expect(engine.captureView(true).calculationPending).toBe(true);
        await expectExternalBooks(saved, 23);
        const reopened = await openSpreadsheet(saved);
        try {
          expect(reopened.getCell(reopened.address(sheetNamed(reopened.sheets, "Data").id, 0, 2)).value).toBe(23);
          expect(reopened.captureView(true).calculationPending).toBe(true);
          await expectExternalBooks(await reopened.export(), 23);
        } finally {
          reopened.destroy();
        }
        const restored = await restoreSpreadsheet(engine.snapshot());
        try {
          expect(restored.getCell(address).value).toBe(23);
          expect(restored.captureView(true).calculationPending).toBe(true);
          await expectExternalBooks(await restored.export(), 23);
        } finally {
          restored.destroy();
        }
        for (const request of requests) expect(request).not.toHaveBeenCalled();
      } finally {
        engine.destroy();
      }
    } finally {
      for (const request of requests) request.mockRestore();
    }
  });

  it("keeps a newly entered external formula pending without inventing a cached result", async () => {
    const input = await externalBookFixture();
    const requests = blockNetwork();
    const assertUncached = async (bytes: Uint8Array) => {
      await expectExternalBooks(bytes, 5);
      const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
      const sheet = await parsePart(zip, await worksheetPart(zip, "Data"));
      const cell = Array.from(sheet.getElementsByTagNameNS(MAIN_NS, "c"))
        .find((node) => node.getAttribute("r") === "F3");
      expect(cell).toBeDefined();
      expect(cell!.getElementsByTagNameNS(MAIN_NS, "f")[0]?.textContent).toBe(EXTERNAL_FORMULAS[0]);
      const values = Array.from(cell!.getElementsByTagNameNS(MAIN_NS, "v"));
      expect(values.every((value) => !value.textContent)).toBe(true);
    };
    try {
      const engine = await openSpreadsheet(input);
      const assertView = (current: typeof engine) => {
        const data = sheetNamed(current.sheets, "Data");
        expect(current.getCell(current.address(data.id, 2, 5))).toMatchObject({
          formula: EXTERNAL_FORMULAS[0], value: null, calculationPending: true,
        });
        expect(current.captureView(true).calculationPending).toBe(true);
      };
      try {
        const data = sheetNamed(engine.sheets, "Data");
        engine.apply({ id: "new-uncached-external", operations: [{
          kind: "cell", address: engine.address(data.id, 2, 5), input: `=${EXTERNAL_FORMULAS[0]}`,
        }] });
        assertView(engine);
        const saved = await engine.export();
        assertView(engine);
        await assertUncached(saved);
        const reopened = await openSpreadsheet(saved);
        try {
          assertView(reopened);
          await assertUncached(await reopened.export());
        } finally {
          reopened.destroy();
        }
        const restored = await restoreSpreadsheet(engine.snapshot());
        try {
          assertView(restored);
          await assertUncached(await restored.export());
        } finally {
          restored.destroy();
        }
        for (const request of requests) expect(request).not.toHaveBeenCalled();
      } finally {
        engine.destroy();
      }
    } finally {
      for (const request of requests) request.mockRestore();
    }
  });

  it("preserves homonymous global and sheet-scoped names through sheet reordering", async () => {
    const input = await homonymousNamesFixture();
    const expected = [
      ["LocalValue", null, "Data!$A$1"],
      ["GlobalRemote", null, EXTERNAL_FORMULAS[0]],
      ["SheetRemote", "Data", EXTERNAL_FORMULAS[1]],
      ["Homonym", null, EXTERNAL_FORMULAS[0]],
      ["Homonym", "Data", "Data!$A$1"],
      ["Homonym", "Inputs", "Inputs!$A$1"],
      ["LocalOnly", "Inputs", "Inputs!$A$1"],
      ["GlobalOnly", null, "Data!$C$1"],
    ].map((entry) => JSON.stringify(entry)).sort();
    const assertNames = async (bytes: Uint8Array, order: string[], edited: number) => {
      await expectExternalBooks(bytes, edited, String(order.indexOf("Data")));
      const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
      const workbook = await parsePart(zip, "xl/workbook.xml");
      const sheets = Array.from(workbook.getElementsByTagNameNS(MAIN_NS, "sheet"))
        .map((node) => node.getAttribute("name"));
      expect(sheets).toEqual(order);
      const names = Array.from(workbook.getElementsByTagNameNS(MAIN_NS, "definedName"))
        .map((node) => {
          const scope = node.getAttribute("localSheetId");
          if (scope !== null) expect(scope).toMatch(/^\d+$/);
          return JSON.stringify([node.getAttribute("name"), scope === null ? null : sheets[Number(scope)], node.textContent]);
        }).sort();
      expect(names).toEqual(expected);
    };
    await assertNames(input, ["Data", "Inputs"], 5);
    const requests = blockNetwork();
    try {
      const engine = await openSpreadsheet(input);
      try {
        const data = sheetNamed(engine.sheets, "Data");
        const inputs = sheetNamed(engine.sheets, "Inputs");
        engine.apply({ id: "reorder-homonymous-names", operations: [
          { kind: "cell", address: engine.address(data.id, 0, 2), input: "23" },
          { kind: "sheet_move", sheetId: inputs.id, afterId: null },
        ] });
        expect(engine.sheets.map((sheet) => sheet.name)).toEqual(["Inputs", "Data"]);
        const saved = await engine.export();
        await assertNames(saved, ["Inputs", "Data"], 23);
        const reopened = await openSpreadsheet(saved);
        try {
          expect(reopened.sheets.map((sheet) => sheet.name)).toEqual(["Inputs", "Data"]);
          await assertNames(await reopened.export(), ["Inputs", "Data"], 23);
        } finally {
          reopened.destroy();
        }
        const restored = await restoreSpreadsheet(engine.snapshot());
        try {
          expect(restored.sheets.map((sheet) => sheet.name)).toEqual(["Inputs", "Data"]);
          await assertNames(await restored.export(), ["Inputs", "Data"], 23);
        } finally {
          restored.destroy();
        }
        for (const request of requests) expect(request).not.toHaveBeenCalled();
      } finally {
        engine.destroy();
      }
    } finally {
      for (const request of requests) request.mockRestore();
    }
  });

  it("keeps 3D formula caches pending when the external source is in an intermediate sheet", async () => {
    const input = await threeDimensionalFixture();
    const assertPackage = async (bytes: Uint8Array, startValue: string) => {
      const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
      const workbook = await parsePart(zip, "xl/workbook.xml");
      const sheets = Array.from(workbook.getElementsByTagNameNS(MAIN_NS, "sheet"))
        .map((node) => node.getAttribute("name"));
      expect(sheets).toEqual(["Data", "Start", "Middle", "End"]);
      expect(workbook.getElementsByTagNameNS(MAIN_NS, "externalReference")).toHaveLength(2);
      for (const [sheetName, address, formula, value] of [
        ["Data", "F1", "SUM(Start:End!A1)", "46"],
        ["Data", "F2", "F1*2", "92"],
        ["Middle", "A1", EXTERNAL_FORMULAS[0], "42"],
        ["Start", "A1", null, startValue],
      ] as const) {
        const sheet = await parsePart(zip, await worksheetPart(zip, sheetName));
        const cell = Array.from(sheet.getElementsByTagNameNS(MAIN_NS, "c"))
          .find((node) => node.getAttribute("r") === address);
        expect(cell).toBeDefined();
        const formulas = cell!.getElementsByTagNameNS(MAIN_NS, "f");
        if (formula === null) expect(formulas).toHaveLength(0);
        else expect(formulas[0]?.textContent).toBe(formula);
        expect(cell!.getElementsByTagNameNS(MAIN_NS, "v")[0]?.textContent).toBe(value);
      }
    };
    await assertPackage(input, "1");
    const requests = blockNetwork();
    try {
      const engine = await openSpreadsheet(input);
      const assertView = (current: typeof engine) => {
        const data = sheetNamed(current.sheets, "Data");
        const middle = sheetNamed(current.sheets, "Middle");
        expect(current.getCell(current.address(data.id, 0, 5))).toMatchObject({ formula: "SUM(Start:End!A1)", value: 46 });
        expect(current.getCell(current.address(data.id, 1, 5))).toMatchObject({ formula: "F1*2", value: 92 });
        expect(current.getCell(current.address(middle.id, 0, 0))).toMatchObject({ formula: EXTERNAL_FORMULAS[0], value: 42 });
        expect(current.captureView(true).calculationPending).toBe(true);
      };
      try {
        const start = sheetNamed(engine.sheets, "Start");
        engine.apply({ id: "edit-before-3d-pending", operations: [
          { kind: "cell", address: engine.address(start.id, 0, 0), input: "10" },
        ] });
        await engine.calculate();
        assertView(engine);
        const saved = await engine.export();
        await assertPackage(saved, "10");
        const reopened = await openSpreadsheet(saved);
        try {
          assertView(reopened);
          await assertPackage(await reopened.export(), "10");
        } finally {
          reopened.destroy();
        }
        const restored = await restoreSpreadsheet(engine.snapshot());
        try {
          await restored.calculate();
          assertView(restored);
          await assertPackage(await restored.export(), "10");
        } finally {
          restored.destroy();
        }
        for (const request of requests) expect(request).not.toHaveBeenCalled();
      } finally {
        engine.destroy();
      }
    } finally {
      for (const request of requests) request.mockRestore();
    }
  });

  it.each(["cell", "axis_insert/cell"] as const)(
    "atomically rejects a calculable-to-external transition with %s",
    async (kind) => {
      const requests = blockNetwork();
      try {
        const engine = await openSpreadsheet(await calculationTransitionFixture());
        try {
          const data = sheetNamed(engine.sheets, "Data");
          const source = engine.address(data.id, 0, 0);
          const dependent = engine.address(data.id, 0, 1);
          const local = engine.address(data.id, 0, 2);
          expect(engine.getCell(source)).toMatchObject({ formula: EXTERNAL_FORMULAS[0], value: 42 });
          expect(engine.getCell(dependent)).toMatchObject({ formula: "A1+1", value: 43 });
          engine.apply({ id: "transition-t1", operations: [{ kind: "cell", address: source, input: "=1+1" }] });
          await engine.calculate();
          expect(engine.getCell(source)).toMatchObject({ formula: "1+1", value: 2 });
          expect(engine.getCell(dependent)).toMatchObject({ formula: "A1+1", value: 3 });
          const snapshot = engine.snapshot();
          const originalSheets = engine.sheets;
          const originalCell = engine.getCell(local);
          const axis: WorkbookOperation = {
            kind: "axis_insert", sheetId: data.id, axis: "row", beforeId: data.rows[0], ids: ["transition-row"],
          };
          if (kind === "axis_insert/cell") {
            const probe = await restoreSpreadsheet(snapshot);
            try {
              await probe.calculate();
              probe.apply({ id: "transition-axis-probe", operations: [axis] });
              expect(probe.getCell(dependent)).toMatchObject({ formula: "A2+1", value: 3 });
            } finally {
              probe.destroy();
            }
          }
          let failure: unknown;
          try {
            engine.apply({ id: "transition-t2", operations: [
              { kind: "cell", address: local, input: "99" },
              ...(kind === "axis_insert/cell" ? [axis] : []),
              { kind: "cell", address: source, input: `=${EXTERNAL_FORMULAS[0]}` },
            ] });
          } catch (error) {
            failure = error;
          }
          expect(failure).toBeInstanceOf(SpreadsheetFeatureError);
          expect(failure).toMatchObject({ code: "SPREADSHEET_FEATURE_UNSUPPORTED", message: "SPREADSHEET_FEATURE_UNSUPPORTED" });
          expect(spreadsheetFeatureFailure(failure)).toMatchObject({
            editable: false, features: [{ code: "external_calculation", support: "unsupported" }],
          });
          expect(engine.revision).toBe(1);
          expect(engine.sheets).toEqual(originalSheets);
          expect(engine.getCell(local)).toEqual(originalCell);
          expect(engine.getCell(source)).toMatchObject({ formula: "1+1", value: 2 });
          expect(engine.getCell(dependent)).toMatchObject({ formula: "A1+1", value: 3 });
          expect(engine.snapshot()).toEqual(snapshot);
          const assertSaved = async (bytes: Uint8Array) => {
            const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
            const sheet = await parsePart(zip, await worksheetPart(zip, "Data"));
            for (const [address, formula, value] of [
              ["A1", "1+1", "2"], ["B1", "A1+1", "3"], ["B2", EXTERNAL_FORMULAS[1], "84"],
            ]) {
              const cell = Array.from(sheet.getElementsByTagNameNS(MAIN_NS, "c"))
                .find((node) => node.getAttribute("r") === address);
              expect(cell).toBeDefined();
              expect(cell!.getElementsByTagNameNS(MAIN_NS, "f")[0]?.textContent).toBe(formula);
              expect(cell!.getElementsByTagNameNS(MAIN_NS, "v")[0]?.textContent).toBe(value);
            }
          };
          const saved = await engine.export();
          await assertSaved(saved);
          const reopened = await openSpreadsheet(saved);
          try {
            const sheet = sheetNamed(reopened.sheets, "Data");
            expect(reopened.getCell(reopened.address(sheet.id, 0, 1))).toMatchObject({ formula: "A1+1", value: 3 });
          } finally {
            reopened.destroy();
          }
          const restored = await restoreSpreadsheet(snapshot);
          try {
            await restored.calculate();
            expect(restored.getCell(source)).toMatchObject({ formula: "1+1", value: 2 });
            expect(restored.getCell(dependent)).toMatchObject({ formula: "A1+1", value: 3 });
            await assertSaved(await restored.export());
          } finally {
            restored.destroy();
          }
          for (const request of requests) expect(request).not.toHaveBeenCalled();
        } finally {
          engine.destroy();
        }
      } finally {
        for (const request of requests) request.mockRestore();
      }
    },
  );

  it("atomically rejects sort that would move a local formula onto an external dependency", async () => {
    const requests = blockNetwork();
    try {
      const engine = await openSpreadsheet(await sortExternalDependencyFixture());
      try {
        const data = sheetNamed(engine.sheets, "Data");
        const external = engine.address(data.id, 0, 0);
        const formula = engine.address(data.id, 1, 1);
        const firstKey = engine.address(data.id, 0, 2);
        const secondKey = engine.address(data.id, 1, 2);
        const local = engine.address(data.id, 2, 0);
        expect(engine.getCell(external)).toMatchObject({ formula: EXTERNAL_FORMULAS[0], value: 42 });
        expect(engine.getCell(formula)).toMatchObject({ formula: "A2", value: 7 });
        expect(engine.getCell(firstKey).value).toBe(2);
        expect(engine.getCell(secondKey).value).toBe(1);
        const initialSheets = engine.sheets;
        const initialLocal = engine.getCell(local);
        const snapshot = engine.snapshot();
        let failure: unknown;
        try {
          engine.apply({ id: "unsafe-sort-external-dependency", operations: [
            { kind: "cell", address: local, input: "99" },
            { kind: "sort", range: engine.range(data.id, 0, 1, 1, 2), column: 2, direction: "asc" },
          ] });
        } catch (error) {
          failure = error;
        }
        expect(failure).toBeInstanceOf(SpreadsheetFeatureError);
        expect(failure).toMatchObject({ code: "SPREADSHEET_FEATURE_UNSUPPORTED", message: "SPREADSHEET_FEATURE_UNSUPPORTED" });
        expect(spreadsheetFeatureFailure(failure)).toMatchObject({
          editable: false, features: [{ code: "external_calculation", support: "unsupported" }],
        });
        expect(engine.revision).toBe(0);
        expect(engine.sheets).toEqual(initialSheets);
        expect(engine.getCell(local)).toEqual(initialLocal);
        expect(engine.getCell(external)).toMatchObject({ formula: EXTERNAL_FORMULAS[0], value: 42 });
        expect(engine.getCell(formula)).toMatchObject({ formula: "A2", value: 7 });
        expect(engine.getCell(firstKey).value).toBe(2);
        expect(engine.getCell(secondKey).value).toBe(1);
        expect(engine.snapshot()).toEqual(snapshot);
        for (const request of requests) expect(request).not.toHaveBeenCalled();
      } finally {
        engine.destroy();
      }
    } finally {
      for (const request of requests) request.mockRestore();
    }
  });

  it.each(["sort", "duplicate"] as const)(
    "atomically rejects %s followed by an external formula when no formula is initially frozen",
    async (kind) => {
      const requests = blockNetwork();
      try {
        const control = await openSpreadsheet(await localFormulaBatchFixture(false));
        let duplicateTarget: ReturnType<typeof control.address> | undefined;
        try {
          const data = sheetNamed(control.sheets, "Data");
          if (kind === "sort") {
            control.apply({ id: "local-sort-probe", operations: [{
              kind: "sort", range: control.range(data.id, 0, 1, 1, 2), column: 2, direction: "asc",
            }] });
            expect(control.getCell(control.address(data.id, 0, 1)).formula).toBe("A1");
          } else {
            control.apply({ id: "local-duplicate-probe", operations: [{
              kind: "sheet_duplicate", sheetId: data.id, newId: "future-copy", name: "Copy",
            }] });
            duplicateTarget = control.address("future-copy", 1, 0);
            expect(control.getCell(control.address("future-copy", 1, 1)).formula).toBe("A2");
          }
        } finally {
          control.destroy();
        }

        const engine = await openSpreadsheet(await localFormulaBatchFixture(true));
        try {
          expect(engine.capabilities).toMatchObject({ editable: true, calculation: "cached_external" });
          const data = sheetNamed(engine.sheets, "Data");
          const local = engine.address(data.id, 2, 2);
          const source = engine.address(data.id, 0, 0);
          const dependent = engine.address(data.id, 1, 1);
          await engine.calculate();
          expect(engine.captureView(true).calculationPending).toBe(false);
          expect(engine.getCell(source).value).toBe(1);
          expect(engine.getCell(dependent)).toMatchObject({ formula: "A2", value: 7 });
          const snapshot = engine.snapshot();
          const originalSheets = engine.sheets;
          const originalLocal = engine.getCell(local);
          const trigger: WorkbookOperation = kind === "sort"
            ? { kind: "sort", range: engine.range(data.id, 0, 1, 1, 2), column: 2, direction: "asc" }
            : { kind: "sheet_duplicate", sheetId: data.id, newId: "future-copy", name: "Copy" };
          if (kind === "duplicate") expect(duplicateTarget?.sheetId).toBe("future-copy");
          let failure: unknown;
          try {
            engine.apply({ id: `local-${kind}-then-external`, operations: [
              { kind: "cell", address: local, input: "99" },
              trigger,
              { kind: "cell", address: kind === "sort" ? source : duplicateTarget!, input: `=${EXTERNAL_FORMULAS[0]}` },
            ] });
          } catch (error) {
            failure = error;
          }
          expect(failure).toBeInstanceOf(SpreadsheetFeatureError);
          expect(failure).toMatchObject({ code: "SPREADSHEET_FEATURE_UNSUPPORTED", message: "SPREADSHEET_FEATURE_UNSUPPORTED" });
          expect(spreadsheetFeatureFailure(failure)).toMatchObject({
            editable: false, features: [{ code: "external_calculation", support: "unsupported" }],
          });
          expect(engine.revision).toBe(0);
          expect(engine.sheets).toEqual(originalSheets);
          expect(engine.getCell(local)).toEqual(originalLocal);
          expect(engine.getCell(source).value).toBe(1);
          expect(engine.getCell(dependent)).toMatchObject({ formula: "A2", value: 7 });
          expect(engine.snapshot()).toEqual(snapshot);

          if (kind === "sort") {
            engine.apply({ id: "values-only-sort", operations: [{
              kind: "sort", range: engine.range(data.id, 0, 1, 2, 2), column: 2, direction: "asc",
            }] });
            expect(engine.getCell(engine.address(data.id, 0, 2)).value).toBe(1);
            expect(engine.getCell(engine.address(data.id, 1, 2)).value).toBe(2);
            expect(engine.getCell(dependent).formula).toBe("A2");
          } else {
            const values = sheetNamed(engine.sheets, "Values");
            engine.apply({ id: "values-only-duplicate", operations: [{
              kind: "sheet_duplicate", sheetId: values.id, newId: "values-copy", name: "Values copy",
            }] });
            expect(engine.getCell(engine.address("values-copy", 0, 0)).value).toBe(5);
            expect(engine.getCell(engine.address("values-copy", 1, 0)).value).toBe(6);
          }
          for (const request of requests) expect(request).not.toHaveBeenCalled();
        } finally {
          engine.destroy();
        }
      } finally {
        for (const request of requests) request.mockRestore();
      }
    },
  );

  it("keeps a sheet-scoped OFFSET name and its dependent cached external result through replay", async () => {
    const input = await externalBookFixture(true);
    const assertPackage = async (bytes: Uint8Array, edited: string) => {
      const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
      const workbook = await parsePart(zip, "xl/workbook.xml");
      const names = Array.from(workbook.getElementsByTagNameNS(MAIN_NS, "definedName"))
        .filter((name) => name.getAttribute("name") === "Prior");
      expect(names).toHaveLength(1);
      const prior = names[0];
      expect(prior.textContent).toBe("OFFSET(Inputs!$B$2,0,0)");
      expect(prior.hasAttribute("localSheetId")).toBe(true);
      const sheetIndex = Number(prior.getAttribute("localSheetId"));
      expect(workbook.getElementsByTagNameNS(MAIN_NS, "sheet")[sheetIndex]?.getAttribute("name")).toBe("Data");
      for (const [name, address, formula, value] of [
        ["Data", "F1", "Prior*2", "84"],
        ["Inputs", "B2", EXTERNAL_FORMULAS[0], "42"],
      ]) {
        const sheet = await parsePart(zip, await worksheetPart(zip, name));
        const cell = Array.from(sheet.getElementsByTagNameNS(MAIN_NS, "c"))
          .find((item) => item.getAttribute("r") === address);
        expect(cell).toBeDefined();
        expect(cell!.getElementsByTagNameNS(MAIN_NS, "f")[0]?.textContent).toBe(formula);
        expect(cell!.getElementsByTagNameNS(MAIN_NS, "v")[0]?.textContent).toBe(value);
      }
      const sheet = await parsePart(zip, await worksheetPart(zip, "Data"));
      const changed = Array.from(sheet.getElementsByTagNameNS(MAIN_NS, "c"))
        .find((item) => item.getAttribute("r") === "C1");
      expect(changed?.getElementsByTagNameNS(MAIN_NS, "v")[0]?.textContent).toBe(edited);
    };
    await assertPackage(input, "5");
    const requests = blockNetwork();
    try {
      const engine = await openSpreadsheet(input);
      const assertView = (current: typeof engine) => {
        const data = sheetNamed(current.sheets, "Data");
        const inputs = sheetNamed(current.sheets, "Inputs");
        expect(current.getCell(current.address(data.id, 0, 5))).toMatchObject({ formula: "Prior*2", value: 84 });
        expect(current.getCell(current.address(inputs.id, 1, 1)))
          .toMatchObject({ formula: EXTERNAL_FORMULAS[0], value: 42 });
        expect(current.captureView(true).calculationPending).toBe(true);
      };
      try {
        assertView(engine);
        const local = engine.address(sheetNamed(engine.sheets, "Data").id, 0, 2);
        engine.apply({ id: "offset-local-edit", operations: [{ kind: "cell", address: local, input: "23" }] });
        const saved = await engine.export();
        assertView(engine);
        await assertPackage(saved, "23");
        const reopened = await openSpreadsheet(saved);
        try {
          assertView(reopened);
          await assertPackage(await reopened.export(), "23");
        } finally {
          reopened.destroy();
        }
        const restored = await restoreSpreadsheet(engine.snapshot());
        try {
          assertView(restored);
          await assertPackage(await restored.export(), "23");
        } finally {
          restored.destroy();
        }
        for (const request of requests) expect(request).not.toHaveBeenCalled();
      } finally {
        engine.destroy();
      }
    } finally {
      for (const request of requests) request.mockRestore();
    }
  });

  it("preserves mixed drawing anchor properties, image crop, media and external caches through replay", async () => {
    const input = await mixedDrawingFixture();
    await expectExternalBooks(input, 5);
    const original = await inspectMixedDrawing(input);
    expect(original.order).toEqual(["Synthetic shape behind", "Synthetic picture", "Synthetic shape front"]);
    const crop = original.picture.getElementsByTagNameNS(ART_NS, "srcRect")[0];
    expect(["l", "t", "r", "b"].map((name) => crop?.getAttribute(name))).toEqual(["12500", "5000", "9000", "2500"]);
    const pictureAnchor = original.picture.parentNode as XmlElement;
    const from = pictureAnchor.getElementsByTagNameNS(DRAWING_NS, "from")[0];
    const to = pictureAnchor.getElementsByTagNameNS(DRAWING_NS, "to")[0];
    expect(Number(from.getElementsByTagNameNS(DRAWING_NS, "colOff")[0]?.textContent)).toBeGreaterThan(0);
    expect(Number(from.getElementsByTagNameNS(DRAWING_NS, "rowOff")[0]?.textContent)).toBeGreaterThan(0);
    expect(Number(to.getElementsByTagNameNS(DRAWING_NS, "colOff")[0]?.textContent)).toBeGreaterThan(0);
    expect(Number(to.getElementsByTagNameNS(DRAWING_NS, "rowOff")[0]?.textContent)).toBeGreaterThan(0);
    expect(Array.from(original.drawing.getElementsByTagNameNS(ART_NS, "prstGeom"))
      .map((node) => node.getAttribute("prst"))).toEqual(["rect", "rect", "ellipse"]);
    expect(Array.from(original.drawing.getElementsByTagNameNS(ART_NS, "t"))
      .map((node) => node.textContent)).toEqual(["Back label", "Front label"]);
    const checkOutput = async (bytes: Uint8Array) => {
      await expectExternalBooks(bytes, 23);
      const exported = await inspectMixedDrawing(bytes);
      expect(exported.anchors).toEqual(original.anchors);
    };
    const requests = blockNetwork();
    try {
      const capabilities = await inspectSpreadsheetCapabilities(input);
      expect(capabilities).toMatchObject({ editable: true, calculation: "cached_external" });
      expect(capabilities.features).toContainEqual({ code: "drawing_shapes", support: "preserved" });
      const engine = await openSpreadsheet(input);
      try {
        const data = sheetNamed(engine.sheets, "Data");
        const images = engine.objects.images;
        expect(images).toHaveLength(1);
        expect(images[0].description).toBe("Synthetic cropped pixel");
        expect(engine.getMedia(images[0].mediaId)?.bytes).toEqual(pngFixture().bytes);
        engine.apply({ id: "mixed-drawing-local-edit", operations: [
          { kind: "cell", address: engine.address(data.id, 0, 2), input: "23" },
        ] });
        const saved = await engine.export();
        expect(engine.captureView(true).calculationPending).toBe(true);
        await checkOutput(saved);
        const reopened = await openSpreadsheet(saved);
        try {
          expect(reopened.objects.images).toHaveLength(1);
          await checkOutput(await reopened.export());
        } finally {
          reopened.destroy();
        }
        const restored = await restoreSpreadsheet(engine.snapshot());
        try {
          expect(restored.objects.images).toHaveLength(1);
          await checkOutput(await restored.export());
        } finally {
          restored.destroy();
        }
        for (const request of requests) expect(request).not.toHaveBeenCalled();
      } finally {
        engine.destroy();
      }
    } finally {
      for (const request of requests) request.mockRestore();
    }
  });

  it("preserves mixed drawing stacking order across export, reopen and replay", async () => {
    const input = await mixedDrawingFixture(false);
    const original = await inspectMixedDrawing(input);
    expect(original.order).toEqual(["Synthetic shape behind", "Synthetic picture", "Synthetic shape front"]);
    const engine = await openSpreadsheet(input);
    try {
      const sheet = sheetNamed(engine.sheets, "Data");
      engine.apply({ id: "mixed-drawing-order-edit", operations: [
        { kind: "cell", address: engine.address(sheet.id, 0, 2), input: "23" },
      ] });
      const saved = await engine.export();
      expect((await inspectMixedDrawing(saved)).order).toEqual(original.order);
      const reopened = await openSpreadsheet(saved);
      try {
        expect((await inspectMixedDrawing(await reopened.export())).order).toEqual(original.order);
      } finally {
        reopened.destroy();
      }
      const restored = await restoreSpreadsheet(engine.snapshot());
      try {
        expect((await inspectMixedDrawing(await restored.export())).order).toEqual(original.order);
      } finally {
        restored.destroy();
      }
    } finally {
      engine.destroy();
    }
  });

  it.each(["axis_insert", "axis_remove", "sort", "sheet_duplicate", "image_set", "image_remove", "chart_set"] as const)(
    "atomically rejects mixed drawing %s operations",
    async (kind) => {
      const engine = await openSpreadsheet(await mixedDrawingFixture(false));
      try {
        const data = sheetNamed(engine.sheets, "Data");
        const image = engine.objects.images[0];
        expect(image).toBeDefined();
        const local = engine.address(data.id, 0, 2);
        const originalCell = engine.getCell(local);
        const originalSheets = engine.sheets;
        const originalObjects = engine.objects;
        const originalSnapshot = engine.snapshot();
        const operation: WorkbookOperation = kind === "axis_insert"
          ? { kind, sheetId: data.id, axis: "row", beforeId: data.rows[0], ids: ["unsafe-drawing-row"] }
          : kind === "axis_remove"
            ? { kind, sheetId: data.id, axis: "row", ids: [data.rows[0]] }
            : kind === "sort"
              ? { kind, range: engine.range(data.id, 0, 1, 0, 0), column: 0, direction: "asc" }
              : kind === "sheet_duplicate"
                ? { kind, sheetId: data.id, newId: "unsafe-copy", name: "Copy" }
                : kind === "chart_set"
                  ? { kind, chart: {
                    id: "unsafe-chart", sheetId: data.id, title: "Synthetic chart", type: "column",
                    source: { sheetId: data.id, startRow: 0, endRow: 1, startColumn: 0, endColumn: 0 },
                    rowId: data.rows[0], columnId: data.columns[0], width: 320, height: 180, headers: false,
                  } }
                  : kind === "image_set"
                    ? { kind, image: { ...image, width: image.width + 1 } }
                    : { kind, id: image.id };
        let failure: unknown;
        try {
          engine.apply({ id: `unsafe-drawing-${kind}`, operations: [
            { kind: "cell", address: local, input: "99" }, operation,
          ] });
        } catch (error) {
          failure = error;
        }
        expect(failure).toBeInstanceOf(SpreadsheetFeatureError);
        expect(failure).toMatchObject({ code: "SPREADSHEET_FEATURE_UNSUPPORTED", message: "SPREADSHEET_FEATURE_UNSUPPORTED" });
        expect(spreadsheetFeatureFailure(failure)).toMatchObject({
          editable: false, features: [{ code: "drawing_shapes", support: "unsupported" }],
        });
        expect(engine.revision).toBe(0);
        expect(engine.sheets).toEqual(originalSheets);
        expect(engine.objects).toEqual(originalObjects);
        expect(engine.getCell(local)).toEqual(originalCell);
        expect(engine.snapshot()).toEqual(originalSnapshot);
      } finally {
        engine.destroy();
      }
    },
  );

  it("rejects an orphaned mixed drawing relationship", async () => {
    const zip = await JSZip.loadAsync(await mixedDrawingFixture(false));
    const sheetPart = await worksheetPart(zip, "Data");
    const sheet = await parsePart(zip, sheetPart);
    const drawings = Array.from(sheet.getElementsByTagNameNS(MAIN_NS, "drawing"));
    expect(drawings).toHaveLength(1);
    const rels = await parsePart(zip, relationshipPart(sheetPart));
    const relation = Array.from(rels.getElementsByTagNameNS(PACKAGE_REL_NS, "Relationship"))
      .find((node) => node.getAttribute("Id") === drawings[0].getAttributeNS(REL_NS, "id"));
    expect(relation?.getAttribute("Type")).toBe(`${REL_NS}/drawing`);
    expect(zip.file(targetPart(sheetPart, relation!.getAttribute("Target")!))).not.toBeNull();
    drawings[0].parentNode!.removeChild(drawings[0]);
    expect(sheet.getElementsByTagNameNS(MAIN_NS, "drawing")).toHaveLength(0);
    zip.file(sheetPart, new XMLSerializer().serializeToString(sheet));
    const input = Uint8Array.from(await zip.generateAsync({ type: "uint8array" }));
    await expect(inspectSpreadsheetCapabilities(input)).rejects.toThrow("SPREADSHEET_RELATIONSHIP_INVALID");
    await expect(openSpreadsheet(input)).rejects.toThrow("SPREADSHEET_RELATIONSHIP_INVALID");
  });

  it("rejects a surplus image in mixed drawing metadata", async () => {
    const engine = await openSpreadsheet(await mixedDrawingFixture(false));
    let saved: Uint8Array<ArrayBuffer>;
    try {
      expect(engine.objects.images).toHaveLength(1);
      saved = await engine.export();
    } finally {
      engine.destroy();
    }
    const valid = await openSpreadsheet(saved);
    try {
      expect(valid.objects.images).toHaveLength(1);
    } finally {
      valid.destroy();
    }
    const zip = await JSZip.loadAsync(saved);
    const metadataPart = "customXml/arxatec-workbook.xml";
    const document = await parsePart(zip, metadataPart);
    if (!document.documentElement) throw new Error("Synthetic metadata has no root element");
    const metadata = JSON.parse(document.documentElement.textContent ?? "") as {
      objects: { images: Array<{ id: string; [key: string]: unknown }> };
    };
    expect(metadata.objects.images).toHaveLength(1);
    metadata.objects.images.push({ ...metadata.objects.images[0], id: "surplus-metadata-image" });
    document.documentElement.textContent = JSON.stringify(metadata);
    zip.file(metadataPart, new XMLSerializer().serializeToString(document));
    const input = Uint8Array.from(await zip.generateAsync({ type: "uint8array" }));
    const capabilities = await inspectSpreadsheetCapabilities(input);
    expect(capabilities.features).toContainEqual({ code: "drawing_shapes", support: "preserved" });
    await expect(openSpreadsheet(input)).rejects.toThrow("SPREADSHEET_DRAWING_INVALID");
  });

  it("rejects duplicate image identifiers in otherwise matched mixed drawing metadata", async () => {
    const engine = await openSpreadsheet(await mixedDrawingFixture(false));
    let saved: Uint8Array<ArrayBuffer>;
    try {
      const data = sheetNamed(engine.sheets, "Data");
      const image = engine.objects.images[0];
      expect(image).toBeDefined();
      engine.apply({ id: "metadata-second-image", operations: [{ kind: "image_set", image: {
        ...image, id: "second-native-image", rowId: data.rows[0], columnId: data.columns[0],
      } }] });
      saved = await engine.export();
    } finally {
      engine.destroy();
    }
    const valid = await openSpreadsheet(saved);
    try {
      expect(valid.objects.images).toHaveLength(2);
      expect(new Set(valid.objects.images.map((image) => image.id)).size).toBe(2);
    } finally {
      valid.destroy();
    }
    const zip = await JSZip.loadAsync(saved);
    const part = "customXml/arxatec-workbook.xml";
    const document = await parsePart(zip, part);
    if (!document.documentElement) throw new Error("Synthetic metadata has no root element");
    const metadata = JSON.parse(document.documentElement.textContent ?? "") as {
      objects: { images: Array<{ id: string; [key: string]: unknown }> };
    };
    expect(metadata.objects.images).toHaveLength(2);
    expect(metadata.objects.images[0].id).not.toBe(metadata.objects.images[1].id);
    metadata.objects.images[1].id = metadata.objects.images[0].id;
    document.documentElement.textContent = JSON.stringify(metadata);
    zip.file(part, new XMLSerializer().serializeToString(document));
    const input = Uint8Array.from(await zip.generateAsync({ type: "uint8array" }));
    const capabilities = await inspectSpreadsheetCapabilities(input);
    expect(capabilities.features).toContainEqual({ code: "drawing_shapes", support: "preserved" });
    await expect(openSpreadsheet(input)).rejects.toThrow("SPREADSHEET_DRAWING_INVALID");
  });

  it.each([
    { kind: "column", name: "MixedColumns", expression: "'[1]ExternalData'!$A$1,Data!$A:$A", scope: null },
    { kind: "row", name: "MixedRows", expression: "'[1]ExternalData'!$A$1,Data!$1:$1", scope: "0" },
  ] as const)("atomically rejects structural edits for mixed external name with full $kind references", async ({ kind, name, expression, scope }) => {
    const input = await mixedDefinedNameFixture(kind);
    const assertName = async (bytes: Uint8Array, edited: number) => {
      await expectExternalBooks(bytes, edited);
      const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
      const workbook = await parsePart(zip, "xl/workbook.xml");
      const names = Array.from(workbook.getElementsByTagNameNS(MAIN_NS, "definedName"))
        .filter((node) => node.getAttribute("name") === name);
      expect(names).toHaveLength(1);
      expect(names[0].textContent).toBe(expression);
      expect(names[0].hasAttribute("localSheetId") ? names[0].getAttribute("localSheetId") : null).toBe(scope);
    };
    await assertName(input, 5);
    const requests = blockNetwork();
    try {
      const engine = await openSpreadsheet(input);
      try {
        expect(engine.capabilities).toMatchObject({ editable: true, calculation: "cached_external" });
        const data = sheetNamed(engine.sheets, "Data");
        const local = engine.address(data.id, 0, 2);
        const formula = engine.address(data.id, 0, 1);
        const operations: WorkbookOperation[] = [
          { kind: "axis_insert", sheetId: data.id, axis: "row", beforeId: data.rows[0], ids: ["blocked-mixed-row"] },
          { kind: "axis_remove", sheetId: data.id, axis: "column", ids: [data.columns[0]] },
          { kind: "sort", range: engine.range(data.id, 0, 1, 0, 0), column: 0, direction: "asc" },
          { kind: "sheet_rename", sheetId: data.id, name: "Renamed" },
          { kind: "sheet_remove", sheetId: data.id },
          { kind: "sheet_duplicate", sheetId: data.id, newId: "blocked-copy", name: "Copy" },
        ];
        const originalSheets = engine.sheets;
        const originalCell = engine.getCell(local);
        const originalFormula = engine.getCell(formula);
        const snapshot = engine.snapshot();
        for (const [index, operation] of operations.entries()) {
          let failure: unknown;
          try {
            engine.apply({ id: `mixed-name-blocked-${index}`, operations: [
              { kind: "cell", address: local, input: "99" }, operation,
            ] });
          } catch (error) {
            failure = error;
          }
          expect(failure).toBeInstanceOf(SpreadsheetFeatureError);
          expect(failure).toMatchObject({ code: "SPREADSHEET_FEATURE_UNSUPPORTED", message: "SPREADSHEET_FEATURE_UNSUPPORTED" });
          expect(spreadsheetFeatureFailure(failure)).toMatchObject({
            editable: false, features: [{ code: "external_scoped_names", support: "unsupported" }],
          });
          expect(engine.revision).toBe(0);
          expect(engine.sheets).toEqual(originalSheets);
          expect(engine.getCell(local)).toEqual(originalCell);
          expect(engine.getCell(formula)).toEqual(originalFormula);
          expect(engine.snapshot()).toEqual(snapshot);
        }
        engine.apply({ id: "mixed-name-safe-cell", operations: [{ kind: "cell", address: local, input: "23" }] });
        const saved = await engine.export();
        await assertName(saved, 23);
        const reopened = await openSpreadsheet(saved);
        try {
          expect(reopened.getCell(reopened.address(sheetNamed(reopened.sheets, "Data").id, 0, 2)).value).toBe(23);
          await assertName(await reopened.export(), 23);
        } finally {
          reopened.destroy();
        }
        const restored = await restoreSpreadsheet(engine.snapshot());
        try {
          expect(restored.getCell(local).value).toBe(23);
          await assertName(await restored.export(), 23);
        } finally {
          restored.destroy();
        }
        for (const request of requests) expect(request).not.toHaveBeenCalled();
      } finally {
        engine.destroy();
      }
    } finally {
      for (const request of requests) request.mockRestore();
    }
  });

  it("shifts local row references without changing an unquoted external sheet reference or its cache", async () => {
    const engine = await openSpreadsheet(await externalAxisFixture());
    const assertMoved = (current: typeof engine) => {
      const sheet = sheetNamed(current.sheets, "Data");
      expect(current.getCell(current.address(sheet.id, 1, 5))).toMatchObject({
        formula: "[1]Data!$A$1+Data!A2", value: 49,
      });
      expect(current.captureView(true).calculationPending).toBe(true);
    };
    const assertExport = async (bytes: Uint8Array) => {
      const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
      const worksheet = await parsePart(zip, await worksheetPart(zip, "Data"));
      const cell = Array.from(worksheet.getElementsByTagNameNS(MAIN_NS, "c"))
        .find((item) => item.getAttribute("r") === "F2");
      expect(cell).toBeDefined();
      expect(cell!.getElementsByTagNameNS(MAIN_NS, "f")[0]?.textContent).toBe("[1]Data!$A$1+Data!A2");
      expect(cell!.getElementsByTagNameNS(MAIN_NS, "v")[0]?.textContent).toBe("49");
      const workbook = await parsePart(zip, "xl/workbook.xml");
      const names = Array.from(workbook.getElementsByTagNameNS(MAIN_NS, "definedName"));
      expect(names.find((name) => name.getAttribute("name") === "GlobalRemote")?.textContent)
        .toBe("'[1]Data'!$A$1");
      const scoped = names.find((name) => name.getAttribute("name") === "SheetRemote");
      expect(scoped?.getAttribute("localSheetId")).toBe("0");
      expect(scoped?.textContent).toBe(EXTERNAL_FORMULAS[1]);
    };
    try {
      const data = sheetNamed(engine.sheets, "Data");
      const formula = engine.address(data.id, 0, 5);
      expect(engine.getCell(formula)).toMatchObject({ formula: "[1]Data!$A$1+Data!A1", value: 49 });
      engine.apply({ id: "insert-before-formula", operations: [{
        kind: "axis_insert", sheetId: data.id, axis: "row", beforeId: data.rows[0], ids: ["inserted-row"],
      }] });
      expect(engine.address(data.id, 1, 5)).toEqual(formula);
      assertMoved(engine);
      const bytes = await engine.export();
      await assertExport(bytes);
      const reopened = await openSpreadsheet(bytes);
      try {
        assertMoved(reopened);
      } finally {
        reopened.destroy();
      }
      const restored = await restoreSpreadsheet(engine.snapshot());
      try {
        assertMoved(restored);
        await assertExport(await restored.export());
      } finally {
        restored.destroy();
      }
    } finally {
      engine.destroy();
    }
  });

  it.each([
    { kind: "sort", code: "external_calculation" },
    { kind: "duplicate", code: "external_scoped_names" },
    { kind: "axis", code: "worksheet_extensions" },
  ] as const)("atomically rejects unsafe $kind operations", async ({ kind, code }) => {
    const input = kind === "axis" ? await externalWithWorksheetExtension()
      : kind === "sort" ? await strictExternalNamesFixture()
        : await externalBookFixture();
    if (kind === "axis") {
      const zip = await JSZip.loadAsync(input);
      const sheet = await parsePart(zip, await worksheetPart(zip, "Data"));
      expect(sheet.getElementsByTagNameNS(MAIN_NS, "extLst")).toHaveLength(1);
    }
    const engine = await openSpreadsheet(input);
    try {
      const data = sheetNamed(engine.sheets, "Data");
      const local = engine.address(data.id, 0, 2);
      const external = engine.address(data.id, 0, 1);
      const originalSheets = engine.sheets;
      const originalCell = engine.getCell(local);
      const originalFormula = engine.getCell(external);
      const originalSnapshot = engine.snapshot();
      const operation: WorkbookOperation = kind === "sort"
        ? { kind: "sort", range: engine.range(data.id, 0, 1, 0, 1), column: 0, direction: "asc" }
        : kind === "duplicate"
          ? { kind: "sheet_duplicate", sheetId: data.id, newId: "copy-data", name: "Copy" }
          : { kind: "axis_insert", sheetId: data.id, axis: "row", beforeId: data.rows[0], ids: ["unsafe-row"] };
      let failure: unknown;
      try {
        engine.apply({ id: `unsafe-${kind}`, operations: [
          { kind: "cell", address: local, input: "99" }, operation,
        ] });
      } catch (error) {
        failure = error;
      }
      expect(failure).toBeInstanceOf(SpreadsheetFeatureError);
      expect(failure).toMatchObject({ code: "SPREADSHEET_FEATURE_UNSUPPORTED", message: "SPREADSHEET_FEATURE_UNSUPPORTED" });
      expect(spreadsheetFeatureFailure(failure)).toMatchObject({
        editable: false, features: [{ code, support: "unsupported" }],
      });
      expect(engine.revision).toBe(0);
      expect(engine.sheets).toEqual(originalSheets);
      expect(engine.getCell(local)).toEqual(originalCell);
      expect(engine.getCell(external)).toEqual(originalFormula);
      expect(engine.snapshot()).toEqual(originalSnapshot);
    } finally {
      engine.destroy();
    }
  });
});
