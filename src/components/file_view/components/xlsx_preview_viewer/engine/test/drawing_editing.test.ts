import http from "node:http";
import https from "node:https";
import net from "node:net";
import { posix } from "node:path";
import tls from "node:tls";
import { DOMParser, XMLSerializer, type Element as XmlElement, type Node as XmlNode } from "@xmldom/xmldom";
import JSZip from "jszip";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { openSpreadsheet, restoreSpreadsheet, SpreadsheetFeatureError, WORKBOOK_LIMITS } from "../index.js";
import type { WorkbookOperation } from "../domain/operations.js";
import type { WorkbookImage } from "../domain/types.js";
import type { WorkbookSheetView } from "../domain/view.js";
import { axis } from "../../utilities/grid_layout.js";
import { pngFixture, readPart, relatedParts, sheetNamed, worksheetPart } from "./fixtures.js";
import { ART_NS, DRAWING_NS, MAIN_NS, mixedDrawingFixture, PACKAGE_REL_NS, REL_NS } from "./compatibility_fixtures.js";

const DRAWING_PART = "xl/drawings/drawing1.xml";
const METADATA_PART = "customXml/arxatec-workbook.xml";
const EMU_PER_PIXEL = 9525;
const PICTURE = "Synthetic picture";
const SHARED_PICTURE = "Shared picture";
const BEHIND = "Synthetic shape behind";
const FRONT = "Synthetic shape front";

type AnchorVariant = "oneCell" | "twoCell-oneCell" | "twoCell-twoCell";
type ImageChange = "move" | "resize" | "description";

const children = (node: XmlNode): XmlElement[] =>
  Array.from(node.childNodes).filter((child): child is XmlElement => child.nodeType === 1);

const parsePart = async (zip: JSZip, part: string) =>
  new DOMParser().parseFromString(await readPart(zip, part), "application/xml");

const withoutCustomMetadata = async (bytes: Uint8Array) => {
  const zip = await JSZip.loadAsync(bytes);
  expect(zip.file(METADATA_PART)).not.toBeNull();
  zip.remove(METADATA_PART);
  for (const [part, element, attribute, value] of [
    ["_rels/.rels", "Relationship", "Target", METADATA_PART],
    ["[Content_Types].xml", "Override", "PartName", `/${METADATA_PART}`],
  ]) {
    const document = await parsePart(zip, part);
    const node = Array.from(document.getElementsByTagNameNS("*", element))
      .find((item) => item.getAttribute(attribute) === value);
    expect(node).toBeDefined();
    node!.parentNode!.removeChild(node!);
    zip.file(part, new XMLSerializer().serializeToString(document));
  }
  return Uint8Array.from(await zip.generateAsync({ type: "uint8array" }));
};

const marker = (anchor: XmlElement, name: "from" | "to") => {
  const node = children(anchor).find((child) => child.namespaceURI === DRAWING_NS && child.localName === name);
  if (!node) throw new Error(`Missing drawing ${name} marker`);
  const value = (key: string) => {
    const item = children(node).find((child) => child.namespaceURI === DRAWING_NS && child.localName === key);
    if (!item || !/^\d+$/.test(item.textContent ?? "")) throw new Error(`Invalid drawing ${name}.${key}`);
    return Number(item.textContent);
  };
  return { col: value("col"), colOff: value("colOff"), row: value("row"), rowOff: value("rowOff") };
};

const directExtent = (anchor: XmlElement) => {
  const node = children(anchor).find((child) => child.namespaceURI === DRAWING_NS && child.localName === "ext");
  if (!node) throw new Error("Missing drawing extent");
  return { cx: Number(node.getAttribute("cx")), cy: Number(node.getAttribute("cy")) };
};

const pictureSize = (anchor: XmlElement, sheet: WorkbookSheetView) => {
  if (anchor.localName === "oneCellAnchor") {
    const extent = directExtent(anchor);
    return { width: extent.cx / EMU_PER_PIXEL, height: extent.cy / EMU_PER_PIXEL };
  }
  const from = marker(anchor, "from");
  const to = marker(anchor, "to");
  const width = (to.col - from.col) * sheet.defaultColumnWidth + (to.colOff - from.colOff) / EMU_PER_PIXEL;
  const height = (to.row - from.row) * sheet.defaultRowHeight + (to.rowOff - from.rowOff) / EMU_PER_PIXEL;
  return { width, height };
};

const semanticElement = (
  node: XmlElement,
  options: { omitGeometry?: boolean; omitDescription?: boolean; omitTransformGeometry?: boolean } = {},
): unknown => ({
  name: [node.namespaceURI, node.localName],
  attributes: Array.from(node.attributes)
    .filter((attribute) => !/^xmlns(?::|$)/.test(attribute.name))
    .filter((attribute) => !(node.localName === "blip" && attribute.namespaceURI === REL_NS && attribute.localName === "embed"))
    .filter((attribute) => !(options.omitDescription && node.localName === "cNvPr" && attribute.name === "descr"))
    .filter((attribute) => !(options.omitTransformGeometry && node.namespaceURI === ART_NS &&
      node.parentNode?.namespaceURI === ART_NS && node.parentNode.localName === "xfrm" &&
      ((node.localName === "off" && ["x", "y"].includes(attribute.name)) ||
        (node.localName === "ext" && ["cx", "cy"].includes(attribute.name)))))
    .map((attribute) => [attribute.namespaceURI ?? "", attribute.localName ?? attribute.name, attribute.value])
    .sort((left, right) => left.join("|").localeCompare(right.join("|"))),
  children: Array.from(node.childNodes).flatMap((child) => {
    if (child.nodeType === 1) {
      const element = child as XmlElement;
      if (options.omitGeometry && node.namespaceURI === DRAWING_NS && /^(?:oneCellAnchor|twoCellAnchor)$/.test(node.localName ?? "") &&
        element.namespaceURI === DRAWING_NS && ["from", "to", "ext"].includes(element.localName ?? "")) return [];
      return [semanticElement(element, options)];
    }
    return child.nodeType === 3 && child.nodeValue?.trim() ? [child.nodeValue] : [];
  }),
});

const fixture = async (variant: AnchorVariant = "twoCell-oneCell", shared = false) => {
  const zip = await JSZip.loadAsync(await mixedDrawingFixture(false));
  const document = await parsePart(zip, DRAWING_PART);
  const picture = document.getElementsByTagNameNS(DRAWING_NS, "pic")[0];
  const original = picture?.parentNode as XmlElement | undefined;
  if (!original || !document.documentElement) throw new Error("Synthetic picture is missing its anchor");
  let anchor = original;
  if (variant === "oneCell") {
    anchor = document.createElementNS(DRAWING_NS, "xdr:oneCellAnchor");
    for (const child of children(original)) {
      if (child.localName === "to") {
        const extent = document.createElementNS(DRAWING_NS, "xdr:ext");
        extent.setAttribute("cx", String(180 * EMU_PER_PIXEL));
        extent.setAttribute("cy", String(90 * EMU_PER_PIXEL));
        anchor.appendChild(extent);
      } else anchor.appendChild(child.cloneNode(true));
    }
    document.documentElement.replaceChild(anchor, original);
  } else anchor.setAttribute("editAs", variant === "twoCell-twoCell" ? "twoCell" : "oneCell");
  if (shared) {
    const second = anchor.cloneNode(true) as XmlElement;
    const properties = second.getElementsByTagNameNS(DRAWING_NS, "cNvPr")[0];
    properties.setAttribute("id", "22");
    properties.setAttribute("name", SHARED_PICTURE);
    properties.setAttribute("descr", "Second placement of the same media");
    for (const position of ["from", "to"]) {
      const current = children(second).find((child) => child.localName === position);
      if (!current) continue;
      for (const [axis, delta] of [["col", 5], ["row", 6]] as const) {
        const element = current.getElementsByTagNameNS(DRAWING_NS, axis)[0];
        element.textContent = String(Number(element.textContent) + delta);
      }
    }
    document.documentElement.insertBefore(second, anchor.nextSibling);
  }
  zip.file(DRAWING_PART, new XMLSerializer().serializeToString(document));
  return Uint8Array.from(await zip.generateAsync({ type: "uint8array" }));
};

const inspectDrawing = async (bytes: Uint8Array, sheetName = "Data") => {
  const zip = await JSZip.loadAsync(bytes, { checkCRC32: true });
  const sheet = await worksheetPart(zip, sheetName);
  const drawings = await relatedParts(zip, sheet, "drawing");
  expect(drawings).toHaveLength(1);
  const drawingPart = drawings[0];
  const document = await parsePart(zip, drawingPart);
  if (!document.documentElement) throw new Error("Drawing has no root");
  const anchors = children(document.documentElement);
  const names = anchors.map((anchor) => anchor.getElementsByTagNameNS(DRAWING_NS, "cNvPr")[0]?.getAttribute("name") ?? "");
  expect(new Set(names).size).toBe(names.length);
  const relationsPart = posix.join(posix.dirname(drawingPart), "_rels", `${posix.basename(drawingPart)}.rels`);
  const relations = zip.file(relationsPart) ? await parsePart(zip, relationsPart) : undefined;
  const images = new Map<string, { anchor: XmlElement; mediaPart: string; bytes: Uint8Array }>();
  for (const [index, anchor] of anchors.entries()) {
    const picture = anchor.getElementsByTagNameNS(DRAWING_NS, "pic")[0];
    if (!picture) continue;
    const blip = picture.getElementsByTagNameNS(ART_NS, "blip")[0];
    const id = blip?.getAttributeNS(REL_NS, "embed");
    const link = Array.from(relations?.getElementsByTagNameNS(PACKAGE_REL_NS, "Relationship") ?? [])
      .find((item) => item.getAttribute("Id") === id);
    expect(link?.getAttribute("Type")).toBe(`${REL_NS}/image`);
    expect(link?.getAttribute("TargetMode")).not.toBe("External");
    const target = link?.getAttribute("Target");
    if (!target) throw new Error("Picture has no local media relationship");
    const mediaPart = target.startsWith("/") ? target.slice(1) : posix.normalize(posix.join(posix.dirname(drawingPart), target));
    const media = zip.file(mediaPart);
    if (!media) throw new Error("Picture media part is missing");
    images.set(names[index], { anchor, mediaPart, bytes: await media.async("uint8array") });
  }
  return { names, anchors: new Map(names.map((name, index) => [name, anchors[index]])), images };
};

const checkShapes = (original: Awaited<ReturnType<typeof inspectDrawing>>, actual: Awaited<ReturnType<typeof inspectDrawing>>) => {
  for (const name of [BEHIND, FRONT]) {
    expect(actual.anchors.has(name)).toBe(true);
    expect(semanticElement(actual.anchors.get(name)!)).toEqual(semanticElement(original.anchors.get(name)!));
  }
};

const expectedImage = (image: WorkbookImage, change: ImageChange, rows: string[], columns: string[]): WorkbookImage => {
  if (change === "move") return { ...image, rowId: rows[5], columnId: columns[3] };
  if (change === "resize") return { ...image, width: 173, height: 91 };
  return { ...image, description: "Updated picture description & details" };
};

const expectImageOutput = async (
  bytes: Uint8Array,
  original: Awaited<ReturnType<typeof inspectDrawing>>,
  image: WorkbookImage,
  change: ImageChange,
  sheet: WorkbookSheetView,
) => {
  const actual = await inspectDrawing(bytes);
  expect(actual.names).toEqual([BEHIND, PICTURE, FRONT]);
  checkShapes(original, actual);
  const before = original.images.get(PICTURE)!;
  const after = actual.images.get(PICTURE)!;
  expect(after.bytes).toEqual(pngFixture().bytes);
  expect(after.anchor.localName).toBe(before.anchor.localName);
  expect(after.anchor.getAttribute("editAs")).toBe(before.anchor.getAttribute("editAs"));
  const options = { omitGeometry: true, omitDescription: change === "description", omitTransformGeometry: change !== "description" };
  expect(semanticElement(after.anchor, options)).toEqual(semanticElement(before.anchor, options));
  const properties = after.anchor.getElementsByTagNameNS(DRAWING_NS, "cNvPr")[0];
  expect(properties.getAttribute("descr")).toBe(image.description);
  const beforeFrom = marker(before.anchor, "from");
  const afterFrom = marker(after.anchor, "from");
  if (change !== "description") {
    const transform = after.anchor.getElementsByTagNameNS(ART_NS, "xfrm")[0];
    const offset = transform?.getElementsByTagNameNS(ART_NS, "off")[0];
    const extent = transform?.getElementsByTagNameNS(ART_NS, "ext")[0];
    expect(offset).toBeDefined();
    expect(extent).toBeDefined();
    expect(Number(offset.getAttribute("x"))).toBe(Math.round(sheet.defaultColumnWidth * EMU_PER_PIXEL) * afterFrom.col + afterFrom.colOff);
    expect(Number(offset.getAttribute("y"))).toBe(Math.round(sheet.defaultRowHeight * EMU_PER_PIXEL) * afterFrom.row + afterFrom.rowOff);
    expect(Number(extent.getAttribute("cx"))).toBe(Math.round(image.width * EMU_PER_PIXEL));
    expect(Number(extent.getAttribute("cy"))).toBe(Math.round(image.height * EMU_PER_PIXEL));
  }
  if (change === "move") {
    const delta = { col: 3 - beforeFrom.col, row: 5 - beforeFrom.row };
    expect(afterFrom).toEqual({ ...beforeFrom, col: 3, row: 5 });
    if (before.anchor.localName === "twoCellAnchor") {
      const beforeTo = marker(before.anchor, "to");
      expect(marker(after.anchor, "to")).toEqual({ ...beforeTo, col: beforeTo.col + delta.col, row: beforeTo.row + delta.row });
    } else expect(directExtent(after.anchor)).toEqual(directExtent(before.anchor));
  } else {
    expect(afterFrom).toEqual(beforeFrom);
    if (change === "description") {
      if (before.anchor.localName === "twoCellAnchor") expect(marker(after.anchor, "to")).toEqual(marker(before.anchor, "to"));
      else expect(directExtent(after.anchor)).toEqual(directExtent(before.anchor));
    }
  }
  const size = pictureSize(after.anchor, sheet);
  expect(size.width).toBeCloseTo(image.width, 0);
  expect(size.height).toBeCloseTo(image.height, 0);
};

let network: ReturnType<typeof vi.spyOn>[] = [];
beforeAll(async () => {
  await import("../formulas/runtime.js");
  const blocked = () => { throw new Error("External access during drawing editing"); };
  network = [
    vi.spyOn(globalThis, "fetch").mockImplementation(blocked),
    vi.spyOn(http, "request").mockImplementation(blocked),
    vi.spyOn(http, "get").mockImplementation(blocked),
    vi.spyOn(https, "request").mockImplementation(blocked),
    vi.spyOn(https, "get").mockImplementation(blocked),
    vi.spyOn(net, "connect").mockImplementation(blocked),
    vi.spyOn(net, "createConnection").mockImplementation(blocked),
    vi.spyOn(tls, "connect").mockImplementation(blocked),
  ];
});
afterAll(() => {
  try { for (const request of network) expect(request).not.toHaveBeenCalled(); }
  finally { for (const request of network) request.mockRestore(); }
});

describe("editing original images in mixed native drawings", () => {
  const cases: [AnchorVariant, ImageChange][] = ["oneCell", "twoCell-oneCell", "twoCell-twoCell"]
    .flatMap((variant) => (["move", "resize", "description"] as const)
      .map((change): [AnchorVariant, ImageChange] => [variant as AnchorVariant, change]));

  it.each(cases)("preserves a %s drawing through %s, export, reopen and replay", async (variant, change) => {
    const input = await fixture(variant);
    const original = await inspectDrawing(input);
    expect(original.names).toEqual([BEHIND, PICTURE, FRONT]);
    const crop = original.images.get(PICTURE)!.anchor.getElementsByTagNameNS(ART_NS, "srcRect")[0];
    expect(["l", "t", "r", "b"].map((name) => crop.getAttribute(name))).toEqual(["12500", "5000", "9000", "2500"]);
    const engine = await openSpreadsheet(input);
    try {
      const sheet = sheetNamed(engine.sheets, "Data");
      const view = engine.captureView(true).full!.sheets.find((item) => item.id === sheet.id)!;
      const image = engine.objects.images[0];
      expect(image).toBeDefined();
      const updated = expectedImage(image, change, sheet.rows, sheet.columns);
      const transaction = { id: `drawing-${variant}-${change}`, operations: [{ kind: "image_set" as const, image: updated }] };
      engine.apply(transaction);
      expect(engine.objects.images).toEqual([updated]);
      expect(engine.getMedia(image.mediaId)?.bytes).toEqual(pngFixture().bytes);
      const saved = await engine.export();
      await expectImageOutput(saved, original, updated, change, view);
      const reopened = await openSpreadsheet(saved);
      try {
        expect(reopened.objects.images).toEqual([updated]);
        await expectImageOutput(await reopened.export(), original, updated, change, view);
      } finally { reopened.destroy(); }
      const restored = await restoreSpreadsheet(engine.snapshot());
      try {
        expect(restored.objects.images).toEqual([updated]);
        expect(restored.apply(transaction).revision).toBe(engine.revision);
        await expectImageOutput(await restored.export(), original, updated, change, view);
      } finally { restored.destroy(); }
    } finally { engine.destroy(); }
  });

  it.each(["mixed drawing", "new sheet"] as const)("imports a new picture with offsets and crop without custom metadata on a %s", async (placement) => {
    const input = await fixture();
    const original = await inspectDrawing(input);
    const engine = await openSpreadsheet(input);
    try {
      if (placement === "new sheet") engine.apply({ id: "add-picture-sheet", operations: [
        { kind: "sheet_add", sheetId: "picture-sheet", name: "Pictures" },
      ] });
      const sheetName = placement === "new sheet" ? "Pictures" : "Data";
      const sheet = sheetNamed(engine.sheets, sheetName);
      const media = pngFixture();
      engine.addMedia(media);
      const image: WorkbookImage = {
        id: "new-cropped-picture", sheetId: sheet.id, mediaId: media.id,
        rowId: sheet.rows[7], columnId: sheet.columns[6], width: 140, height: 80,
        offsetX: 12.8, offsetY: 7.2,
        crop: { left: 0.13, top: 0.07, right: 0.19, bottom: 0.03 },
        description: "New picture & details",
      };
      engine.apply({ id: `add-${placement.replace(" ", "-")}`, operations: [{ kind: "image_set", image }] });
      const checkNative = async (bytes: Uint8Array) => {
        const target = await inspectDrawing(bytes, sheetName);
        const picture = [...target.images.values()].find(({ anchor }) =>
          anchor.getElementsByTagNameNS(DRAWING_NS, "cNvPr")[0]?.getAttribute("descr") === image.description);
        expect(picture).toBeDefined();
        expect(picture!.anchor.localName).toBe("oneCellAnchor");
        expect(marker(picture!.anchor, "from")).toEqual({
          col: 6, row: 7, colOff: Math.round(image.offsetX! * EMU_PER_PIXEL), rowOff: Math.round(image.offsetY! * EMU_PER_PIXEL),
        });
        expect(directExtent(picture!.anchor)).toEqual({ cx: 140 * EMU_PER_PIXEL, cy: 80 * EMU_PER_PIXEL });
        const crop = picture!.anchor.getElementsByTagNameNS(ART_NS, "srcRect")[0];
        expect(["l", "t", "r", "b"].map((name) => crop?.getAttribute(name))).toEqual(["13000", "7000", "19000", "3000"]);
        expect(picture!.bytes).toEqual(media.bytes);
        const data = sheetName === "Data" ? target : await inspectDrawing(bytes);
        checkShapes(original, data);
        expect(semanticElement(data.images.get(PICTURE)!.anchor)).toEqual(semanticElement(original.images.get(PICTURE)!.anchor));
      };

      const saved = await engine.export();
      await checkNative(saved);
      const noMetadata = await withoutCustomMetadata(saved);
      const reopened = await openSpreadsheet(noMetadata);
      try {
        const importedSheet = sheetNamed(reopened.sheets, sheetName);
        const imported = reopened.objects.images.find((entry) => entry.description === image.description);
        expect(imported).toBeDefined();
        expect(imported).toMatchObject({
          sheetId: importedSheet.id, rowId: importedSheet.rows[7], columnId: importedSheet.columns[6],
          width: 140, height: 80, crop: image.crop,
        });
        expect(imported!.offsetX).toBeCloseTo(image.offsetX!, 4);
        expect(imported!.offsetY).toBeCloseTo(image.offsetY!, 4);
        expect(reopened.getMedia(imported!.mediaId)?.bytes).toEqual(media.bytes);
        await checkNative(await reopened.export());
      } finally { reopened.destroy(); }
    } finally { engine.destroy(); }
  });

  it("rejects moving a rotated original picture and preserves its native transform", async () => {
    const zip = await JSZip.loadAsync(await fixture());
    const document = await parsePart(zip, DRAWING_PART);
    const picture = document.getElementsByTagNameNS(DRAWING_NS, "pic")[0];
    const transform = picture.getElementsByTagNameNS(ART_NS, "xfrm")[0];
    transform.setAttribute("rot", "5400000");
    zip.file(DRAWING_PART, new XMLSerializer().serializeToString(document));
    const input = Uint8Array.from(await zip.generateAsync({ type: "uint8array" }));
    const original = await inspectDrawing(input);
    const engine = await openSpreadsheet(input);
    try {
      const sheet = sheetNamed(engine.sheets, "Data");
      const image = engine.objects.images[0];
      const before = engine.snapshot();
      expect(() => engine.apply({ id: "move-rotated-picture", operations: [
        { kind: "image_set", image: { ...image, rowId: sheet.rows[5], columnId: sheet.columns[3] }, requireExisting: true },
      ] })).toThrow(SpreadsheetFeatureError);
      expect(engine.snapshot()).toEqual(before);
      expect(engine.objects.images).toEqual([image]);
      const saved = await engine.export();
      const actual = await inspectDrawing(saved);
      checkShapes(original, actual);
      expect(semanticElement(actual.images.get(PICTURE)!.anchor)).toEqual(semanticElement(original.images.get(PICTURE)!.anchor));
      expect(actual.images.get(PICTURE)!.anchor.getElementsByTagNameNS(ART_NS, "xfrm")[0].getAttribute("rot")).toBe("5400000");
      const reopened = await openSpreadsheet(saved);
      try {
        const reopenedSheet = sheetNamed(reopened.sheets, "Data");
        const reopenedImage = reopened.objects.images[0];
        expect(() => reopened.apply({ id: "move-rotated-after-reopen", operations: [{
          kind: "image_set", image: { ...reopenedImage, rowId: reopenedSheet.rows[5] }, requireExisting: true,
        }] })).toThrow(SpreadsheetFeatureError);
      } finally { reopened.destroy(); }
    } finally { engine.destroy(); }
  });

  it("uses grid row geometry for a 1.5pt row and a hidden row inside a picture", async () => {
    const zip = await JSZip.loadAsync(await fixture());
    const sheetPart = await worksheetPart(zip, "Data");
    const document = await parsePart(zip, sheetPart);
    const sheetData = document.getElementsByTagNameNS(MAIN_NS, "sheetData")[0];
    for (const [number, attributes] of [
      [4, { ht: "1.5", customHeight: "1" }],
      [5, { hidden: "1" }],
    ] as const) {
      const row = document.createElementNS(MAIN_NS, "row");
      row.setAttribute("r", String(number));
      for (const [name, value] of Object.entries(attributes)) row.setAttribute(name, value);
      const next = children(sheetData).find((node) => Number(node.getAttribute("r")) > number);
      sheetData.insertBefore(row, next ?? null);
    }
    zip.file(sheetPart, new XMLSerializer().serializeToString(document));
    const input = Uint8Array.from(await zip.generateAsync({ type: "uint8array" }));
    const original = await inspectDrawing(input);
    const engine = await openSpreadsheet(input);
    try {
      const sheet = sheetNamed(engine.sheets, "Data");
      const view = engine.captureView(true).full!.sheets.find((item) => item.id === sheet.id)!;
      expect(view.rowDimensions[3].size).toBe(2);
      expect(view.rowDimensions[4].hidden).toBe(true);
      const rows = axis(view.rowCount, view.rowDimensions, view.defaultRowHeight, 1);
      expect(rows.sizes[rows.indices.indexOf(3)]).toBe(4);
      expect(rows.indices).not.toContain(4);
      const heightInGrid = (anchor: XmlElement) => {
        const from = marker(anchor, "from");
        const to = marker(anchor, "to");
        const start = rows.indices.indexOf(from.row);
        const end = rows.indices.indexOf(to.row);
        expect(start).toBeGreaterThanOrEqual(0);
        expect(end).toBeGreaterThanOrEqual(0);
        return rows.offsets[end] - rows.offsets[start] + (to.rowOff - from.rowOff) / EMU_PER_PIXEL;
      };
      const image = engine.objects.images[0];
      expect(image.height).toBeCloseTo(heightInGrid(original.images.get(PICTURE)!.anchor), 4);
      const resized = { ...image, height: 56 };
      engine.apply({ id: "resize-over-small-and-hidden-rows", operations: [{ kind: "image_set", image: resized, requireExisting: true }] });
      const saved = await engine.export();
      const actual = await inspectDrawing(saved);
      checkShapes(original, actual);
      expect(heightInGrid(actual.images.get(PICTURE)!.anchor)).toBeCloseTo(56, 4);
      const reopened = await openSpreadsheet(saved);
      try { expect(reopened.objects.images[0].height).toBeCloseTo(56, 4); }
      finally { reopened.destroy(); }
    } finally { engine.destroy(); }
  });

  it.each(["oneCell", "twoCell-oneCell"] as const)("reconciles old 480x280 metadata with the %s XML geometry", async (variant) => {
    const source = await openSpreadsheet(await fixture(variant));
    let exported: Uint8Array;
    try { exported = await source.export(); }
    finally { source.destroy(); }
    const zip = await JSZip.loadAsync(exported);
    const metadata = await parsePart(zip, METADATA_PART);
    const value = JSON.parse(metadata.documentElement!.textContent ?? "") as { objects: { images: WorkbookImage[] } };
    expect(value.objects.images).toHaveLength(1);
    value.objects.images[0].width = 480;
    value.objects.images[0].height = 280;
    metadata.documentElement!.textContent = JSON.stringify(value);
    zip.file(METADATA_PART, new XMLSerializer().serializeToString(metadata));
    const stale = Uint8Array.from(await zip.generateAsync({ type: "uint8array" }));
    const original = await inspectDrawing(stale);
    const engine = await openSpreadsheet(stale);
    try {
      const sheet = sheetNamed(engine.sheets, "Data");
      const view = engine.captureView(true).full!.sheets.find((item) => item.id === sheet.id)!;
      const image = engine.objects.images[0];
      const size = pictureSize(original.images.get(PICTURE)!.anchor, view);
      expect(size.width).not.toBeCloseTo(480, 0);
      expect(size.height).not.toBeCloseTo(280, 0);
      expect(image.width).toBeCloseTo(size.width, 0);
      expect(image.height).toBeCloseTo(size.height, 0);
      const updated = { ...image, description: "Description after legacy metadata" };
      engine.apply({ id: `legacy-${variant}`, operations: [{ kind: "image_set", image: updated }] });
      const saved = await engine.export();
      await expectImageOutput(saved, original, updated, "description", view);
      const reopened = await openSpreadsheet(saved);
      try { expect(reopened.objects.images).toEqual([updated]); }
      finally { reopened.destroy(); }
      const restored = await restoreSpreadsheet(engine.snapshot());
      try {
        expect(restored.objects.images).toEqual([updated]);
        await expectImageOutput(await restored.export(), original, updated, "description", view);
      } finally { restored.destroy(); }
    } finally { engine.destroy(); }
  });

  it("keeps another placement and the shared media unchanged when the original is edited", async () => {
    const input = await fixture("twoCell-oneCell", true);
    const original = await inspectDrawing(input);
    const engine = await openSpreadsheet(input);
    try {
      const [image, shared] = engine.objects.images;
      expect(image.mediaId).toBe(shared.mediaId);
      const updated = { ...image, description: "Edited shared picture" };
      engine.apply({ id: "edit-shared-picture", operations: [{ kind: "image_set", image: updated }] });
      const check = async (bytes: Uint8Array) => {
        const actual = await inspectDrawing(bytes);
        expect(actual.names).toEqual([BEHIND, PICTURE, SHARED_PICTURE, FRONT]);
        checkShapes(original, actual);
        expect(actual.images.get(PICTURE)!.mediaPart).toBe(actual.images.get(SHARED_PICTURE)!.mediaPart);
        expect(actual.images.get(PICTURE)!.bytes).toEqual(pngFixture().bytes);
        expect(actual.images.get(SHARED_PICTURE)!.bytes).toEqual(pngFixture().bytes);
        expect(semanticElement(actual.images.get(SHARED_PICTURE)!.anchor))
          .toEqual(semanticElement(original.images.get(SHARED_PICTURE)!.anchor));
        expect(actual.images.get(PICTURE)!.anchor.getElementsByTagNameNS(DRAWING_NS, "cNvPr")[0].getAttribute("descr"))
          .toBe(updated.description);
      };
      const saved = await engine.export();
      await check(saved);
      const reopened = await openSpreadsheet(saved);
      try {
        expect(reopened.objects.images).toEqual([updated, shared]);
        await check(await reopened.export());
      } finally { reopened.destroy(); }
      const restored = await restoreSpreadsheet(engine.snapshot());
      try {
        expect(restored.objects.images).toEqual([updated, shared]);
        await check(await restored.export());
      } finally { restored.destroy(); }
    } finally { engine.destroy(); }
  });

  it.each([
    ["oneCell", false], ["twoCell-oneCell", false],
    ["oneCell", true], ["twoCell-oneCell", true],
  ] as const)("removes the original %s placement with shared media=%s through reopen and replay", async (variant, hasShared) => {
    const input = await fixture(variant, hasShared);
    const original = await inspectDrawing(input);
    expect(original.names).toEqual(hasShared ? [BEHIND, PICTURE, SHARED_PICTURE, FRONT] : [BEHIND, PICTURE, FRONT]);
    if (hasShared) expect(original.images.get(PICTURE)!.mediaPart).toBe(original.images.get(SHARED_PICTURE)!.mediaPart);
    const engine = await openSpreadsheet(input);
    try {
      const [image, shared] = engine.objects.images;
      if (hasShared) expect(image.mediaId).toBe(shared.mediaId);
      const remaining = hasShared ? [shared] : [];
      const transaction = { id: `remove-${variant}`, operations: [{ kind: "image_remove" as const, id: image.id }] };
      engine.apply(transaction);
      expect(engine.objects.images).toEqual(remaining);
      const check = async (bytes: Uint8Array) => {
        const actual = await inspectDrawing(bytes);
        expect(actual.names).toEqual(hasShared ? [BEHIND, SHARED_PICTURE, FRONT] : [BEHIND, FRONT]);
        expect(actual.images.has(PICTURE)).toBe(false);
        if (hasShared) {
          expect(actual.images.get(SHARED_PICTURE)!.bytes).toEqual(pngFixture().bytes);
          expect(semanticElement(actual.images.get(SHARED_PICTURE)!.anchor))
            .toEqual(semanticElement(original.images.get(SHARED_PICTURE)!.anchor));
        } else expect(actual.images.size).toBe(0);
        checkShapes(original, actual);
      };
      const saved = await engine.export();
      await check(saved);
      const reopened = await openSpreadsheet(saved);
      try {
        expect(reopened.objects.images).toEqual(remaining);
        await check(await reopened.export());
      } finally { reopened.destroy(); }
      const restored = await restoreSpreadsheet(engine.snapshot());
      try {
        expect(restored.objects.images).toEqual(remaining);
        expect(restored.apply(transaction).revision).toBe(engine.revision);
        await check(await restored.export());
      } finally { restored.destroy(); }
    } finally { engine.destroy(); }
  });

  it.each(["image_set", "image_remove"] as const)("rolls back %s when the same transaction contains unsupported drawing operations", async (kind) => {
    const engine = await openSpreadsheet(await fixture());
    try {
      const sheet = sheetNamed(engine.sheets, "Data");
      const image = engine.objects.images[0];
      const accepted = { ...image, description: "Accepted before rollback" };
      engine.apply({ id: `accepted-${kind}`, operations: [{ kind: "image_set", image: accepted }] });
      const address = engine.address(sheet.id, 0, 2);
      const before = { objects: engine.objects, sheets: engine.sheets, cell: engine.getCell(address), snapshot: engine.snapshot(), revision: engine.revision };
      const imageOperation: WorkbookOperation = kind === "image_set"
        ? { kind, image: { ...accepted, description: "Must be rolled back" } }
        : { kind, id: image.id };
      const unsupported: WorkbookOperation[] = [
        { kind: "axis_insert", sheetId: sheet.id, axis: "row", beforeId: sheet.rows[0], ids: ["forbidden-row"] },
        { kind: "axis_remove", sheetId: sheet.id, axis: "row", ids: [sheet.rows[0]] },
        { kind: "dimension", sheetId: sheet.id, axis: "column", id: sheet.columns[0], size: 200 },
        { kind: "sort", range: engine.range(sheet.id, 0, 1, 0, 0), column: 0, direction: "asc" },
        { kind: "chart_set", chart: {
          id: "forbidden-chart", sheetId: sheet.id, rowId: sheet.rows[0], columnId: sheet.columns[0],
          title: "Chart", type: "column", width: 320, height: 180, headers: false,
          source: { sheetId: sheet.id, startRow: 0, endRow: 1, startColumn: 0, endColumn: 1 },
        } },
        { kind: "sheet_rename", sheetId: sheet.id, name: "Forbidden" },
        { kind: "sheet_remove", sheetId: sheet.id },
        { kind: "sheet_move", sheetId: sheet.id, afterId: null },
        { kind: "sheet_duplicate", sheetId: sheet.id, newId: "forbidden-copy", name: "Copy" },
      ];
      for (const operation of unsupported) {
        expect(() => engine.apply({ id: `rollback-${kind}-${operation.kind}`, operations: [
          { kind: "cell", address, input: "99" }, imageOperation, operation,
        ] })).toThrow(SpreadsheetFeatureError);
        expect(engine.objects).toEqual(before.objects);
        expect(engine.sheets).toEqual(before.sheets);
        expect(engine.getCell(address)).toEqual(before.cell);
        expect(engine.revision).toBe(before.revision);
        expect(engine.snapshot()).toEqual(before.snapshot);
      }
    } finally { engine.destroy(); }
  });

  it.each([
    ["image_set", false], ["image_remove", false],
    ["image_set", true], ["image_remove", true],
  ] as const)("rejects a late %s requiring the deleted image across compaction with shared media=%s", async (kind, hasShared) => {
    const engine = await openSpreadsheet(await fixture("twoCell-oneCell", hasShared));
    const opened: Awaited<ReturnType<typeof openSpreadsheet>>[] = [engine];
    try {
      const [image, shared] = engine.objects.images;
      const late: WorkbookOperation = kind === "image_set"
        ? { kind, image: { ...image, description: "Late edit" }, requireExisting: true }
        : { kind, id: image.id, requireExisting: true };
      engine.apply({ id: "delete-before-late-update", operations: [
        { kind: "image_remove", id: image.id, requireExisting: true },
      ] });
      expect(engine.objects.images).toEqual(hasShared ? [shared] : []);

      const replayed = await restoreSpreadsheet(engine.snapshot());
      opened.push(replayed);
      const compacted = await openSpreadsheet(await engine.export());
      opened.push(compacted);
      const compactSnapshot = compacted.snapshot();
      const checkpoint = JSON.parse(new TextDecoder().decode(compactSnapshot)) as { transactions: unknown[] };
      expect(checkpoint.transactions).toEqual([]);
      const restoredCompact = await restoreSpreadsheet(compactSnapshot);
      opened.push(restoredCompact);

      for (const current of opened) {
        const sheet = sheetNamed(current.sheets, "Data");
        const address = current.address(sheet.id, 0, 2);
        const before = {
          snapshot: current.snapshot(), objects: current.objects,
          cell: current.getCell(address), revision: current.revision,
        };
        expect(() => current.apply({ id: `late-${kind}`, operations: [
          { kind: "cell", address, input: "99" }, late,
        ] })).toThrow("SPREADSHEET_IMAGE_MISSING");
        expect(current.snapshot()).toEqual(before.snapshot);
        expect(current.objects).toEqual(before.objects);
        expect(current.getCell(address)).toEqual(before.cell);
        expect(current.revision).toBe(before.revision);
        const drawing = await inspectDrawing(await current.export());
        expect(drawing.names).toEqual(hasShared ? [BEHIND, SHARED_PICTURE, FRONT] : [BEHIND, FRONT]);
        expect(drawing.images.has(PICTURE)).toBe(false);
        if (hasShared) expect(drawing.images.get(SHARED_PICTURE)!.bytes).toEqual(pngFixture().bytes);
      }
    } finally { for (const current of opened) current.destroy(); }
  });

  it("retains legacy image upsert without requireExisting after compaction", async () => {
    const source = await openSpreadsheet(await fixture("twoCell-oneCell", true));
    let compacted: Awaited<ReturnType<typeof openSpreadsheet>> | undefined;
    try {
      const [image, shared] = source.objects.images;
      source.apply({ id: "delete-for-legacy-upsert", operations: [
        { kind: "image_remove", id: image.id, requireExisting: true },
      ] });
      compacted = await openSpreadsheet(await source.export());
      expect(compacted.objects.images).toEqual([shared]);
      const recreated: WorkbookImage = {
        id: image.id, sheetId: image.sheetId, mediaId: image.mediaId,
        rowId: image.rowId, columnId: image.columnId,
        width: image.width, height: image.height, description: "Legacy insertion",
      };
      compacted.apply({ id: "legacy-image-upsert", operations: [{ kind: "image_set", image: recreated }] });
      expect(compacted.objects.images).toEqual([shared, recreated]);
      const reopened = await openSpreadsheet(await compacted.export());
      try {
        expect(reopened.objects.images).toHaveLength(2);
        expect(reopened.objects.images.find((entry) => entry.id === image.id)).toMatchObject(recreated);
        expect(reopened.getMedia(recreated.mediaId)?.bytes).toEqual(pngFixture().bytes);
      } finally { reopened.destroy(); }
    } finally {
      compacted?.destroy();
      source.destroy();
    }
  });

  it("rejects moving an original image to another sheet without changing the workbook", async () => {
    const engine = await openSpreadsheet(await fixture());
    try {
      const image = engine.objects.images[0];
      engine.apply({ id: "add-existing-supported-sheet", operations: [{ kind: "sheet_add", sheetId: "other-sheet", name: "Other" }] });
      const other = sheetNamed(engine.sheets, "Other");
      const before = engine.snapshot();
      expect(() => engine.apply({ id: "cross-sheet-image", operations: [{ kind: "image_set", image: {
        ...image, sheetId: other.id, rowId: other.rows[0], columnId: other.columns[0],
      } }] })).toThrow();
      expect(engine.snapshot()).toEqual(before);
      expect(engine.objects.images).toEqual([image]);
    } finally { engine.destroy(); }
  });

  it.each(["oneCell", "twoCell-oneCell"] as const)("rejects a %s image whose size crosses the last supported column", async (variant) => {
    const engine = await openSpreadsheet(await fixture(variant));
    try {
      const sheet = sheetNamed(engine.sheets, "Data");
      const image = engine.objects.images[0];
      const destination = engine.address(sheet.id, 0, WORKBOOK_LIMITS.columns - 1);
      const before = engine.snapshot();
      expect(() => engine.apply({ id: `out-of-bounds-${variant}`, operations: [{ kind: "image_set", image: {
        ...image, ...destination, width: 200,
      } }] })).toThrow();
      expect(engine.snapshot()).toEqual(before);
      expect(engine.objects.images).toEqual([image]);
    } finally { engine.destroy(); }
  });

  it.each(["reversed", "missing-offset"] as const)("rejects editing an image with %s geometry", async (defect) => {
    const zip = await JSZip.loadAsync(await fixture());
    const document = await parsePart(zip, DRAWING_PART);
    const anchor = document.getElementsByTagNameNS(DRAWING_NS, "pic")[0].parentNode as XmlElement;
    const to = children(anchor).find((child) => child.localName === "to")!;
    if (defect === "reversed") to.getElementsByTagNameNS(DRAWING_NS, "col")[0].textContent = "0";
    else {
      const offset = to.getElementsByTagNameNS(DRAWING_NS, "colOff")[0];
      to.removeChild(offset);
    }
    zip.file(DRAWING_PART, new XMLSerializer().serializeToString(document));
    const bytes = Uint8Array.from(await zip.generateAsync({ type: "uint8array" }));
    let engine: Awaited<ReturnType<typeof openSpreadsheet>> | undefined;
    let openError: unknown;
    try { engine = await openSpreadsheet(bytes); }
    catch (error) { openError = error; }
    if (!engine) {
      expect(openError).toBeInstanceOf(Error);
      return;
    }
    try {
      const image = engine.objects.images[0];
      const before = engine.snapshot();
      expect(() => engine!.apply({ id: `ambiguous-${defect}`, operations: [{ kind: "image_set", image: {
        ...image, width: 175,
      } }] })).toThrow();
      expect(engine.snapshot()).toEqual(before);
    } finally { engine.destroy(); }
  });
});

it.each<AnchorVariant>(["oneCell", "twoCell-oneCell", "twoCell-twoCell"])(
  "preserves fractional within-cell movement and resize for %s without private metadata",
  async (variant) => {
    const source = await fixture(variant);
    const before = await inspectDrawing(source);
    const engine = await openSpreadsheet(source);
    try {
      const previous = engine.objects.images[0];
      const image = { ...previous, offsetX: 17.5, offsetY: 2.25, width: 173.5, height: 91.25 };
      engine.apply({ id: `fractional-${variant}`, operations: [{ kind: "image_set", image, requireExisting: true }] });
      const replayed = await restoreSpreadsheet(engine.snapshot());
      try { expect(replayed.objects.images).toEqual([image]); }
      finally { replayed.destroy(); }
      const bytes = await engine.export();
      const native = await inspectDrawing(bytes);
      checkShapes(before, native);
      expect(native.names).toEqual(before.names);
      const anchor = native.images.get(PICTURE)!.anchor;
      expect(marker(anchor, "from")).toMatchObject({ colOff: Math.round(17.5 * EMU_PER_PIXEL), rowOff: Math.round(2.25 * EMU_PER_PIXEL) });
      expect(anchor.localName).toBe(before.images.get(PICTURE)!.anchor.localName);
      expect(semanticElement(anchor.getElementsByTagNameNS(ART_NS, "srcRect")[0])).toEqual(
        semanticElement(before.images.get(PICTURE)!.anchor.getElementsByTagNameNS(ART_NS, "srcRect")[0]),
      );
      const reopened = await openSpreadsheet(await withoutCustomMetadata(bytes));
      try {
        const actual = reopened.objects.images[0];
        for (const key of ["width", "height", "offsetX", "offsetY"] as const)
          expect(actual[key]).toBeCloseTo(image[key], 3);
        const again = await inspectDrawing(await reopened.export());
        checkShapes(before, again);
        expect(marker(again.images.get(PICTURE)!.anchor, "from")).toEqual(marker(anchor, "from"));
      } finally { reopened.destroy(); }
    } finally { engine.destroy(); }
  },
);
