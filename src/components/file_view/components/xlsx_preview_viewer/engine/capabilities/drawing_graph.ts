import type { WorkbookPackageContext, WorkbookXmlElement } from "./context.js";
import { XML_NS, xmlElements } from "../package/xml.js";
import {
  readRelationships,
  relationshipTarget,
  sheetParts,
} from "../package/relationships.js";
import { elementChildren } from "./workbook_xml.js";
import { unsupportedWorkbookFeature } from "./types.js";
import { WORKBOOK_LIMITS } from "../domain/limits.js";
import type { WorkbookImage } from "../domain/types.js";

export interface PreservedDrawing {
  sheetPart: string;
  part: string;
  anchors: {
    node: WorkbookXmlElement;
    kind: "shape" | "picture";
    mediaPart?: string;
    imageId?: string;
    image?: Readonly<WorkbookImage>;
    editable?: boolean;
  }[];
}
const sources = new WeakMap<WorkbookPackageContext, PreservedDrawing[]>();

export function preservedDrawingSources(
  context: WorkbookPackageContext,
): PreservedDrawing[] {
  const cached = sources.get(context);
  if (cached) return cached;
  const result: PreservedDrawing[] = [];
  for (const sheetPart of sheetParts(context.parts).values()) {
    const relations = readRelationships(context.parts, sheetPart).filter(
      (link) => link.type === `${XML_NS.rel}/drawing`,
    );
    const nodes = xmlElements(context.document(sheetPart), "drawing");
    if (
      relations.length !== nodes.length ||
      relations.length > 1 ||
      nodes.some(
        (node) =>
          node.namespaceURI !== XML_NS.main ||
          node.parentNode !== context.document(sheetPart).documentElement,
      ) ||
      (relations.length === 1 &&
        nodes[0].getAttributeNS(XML_NS.rel, "id") !== relations[0].id)
    )
      throw new Error("SPREADSHEET_RELATIONSHIP_INVALID");
    for (const relationship of relations) {
      if (relationship.external)
        throw unsupportedWorkbookFeature("drawing_shapes");
      const part = relationshipTarget(sheetPart, relationship.target);
      const document = context.document(part);
      const nativeAnchors = elementChildren(document.documentElement!);
      if (
        !nativeAnchors.some((anchor) =>
          elementChildren(anchor).some((child) => child.localName === "sp"),
        )
      )
        continue;
      if (
        relations.length !== 1 ||
        document.documentElement?.namespaceURI !== XML_NS.drawing
      )
        throw unsupportedWorkbookFeature("drawing_shapes");
      const drawing: PreservedDrawing = { sheetPart, part, anchors: [] };
      const links = readRelationships(context.parts, part);
      const ids = new Set<string>();
      for (const anchor of nativeAnchors) {
        if (
          anchor.namespaceURI !== XML_NS.drawing ||
          !["oneCellAnchor", "twoCellAnchor"].includes(anchor.localName ?? "")
        )
          throw unsupportedWorkbookFeature("drawing_shapes");
        for (const marker of ["from", "to"].flatMap((name) =>
          xmlElements(anchor, name),
        )) {
          const row = Number(xmlElements(marker, "row")[0]?.textContent);
          const column = Number(xmlElements(marker, "col")[0]?.textContent);
          if (
            !Number.isInteger(row) ||
            !Number.isInteger(column) ||
            row < 0 ||
            column < 0 ||
            row >= WORKBOOK_LIMITS.rows ||
            column >= WORKBOOK_LIMITS.columns
          )
            throw new Error("SPREADSHEET_ANCHOR_INVALID");
        }
        const objects = elementChildren(anchor).filter(
          (node) =>
            !["from", "to", "ext", "clientData"].includes(node.localName ?? ""),
        );
        const object = objects[0];
        if (
          objects.length !== 1 ||
          object.namespaceURI !== XML_NS.drawing ||
          !["sp", "pic"].includes(object.localName ?? "")
        )
          throw unsupportedWorkbookFeature("drawing_shapes");
        const nodes = [object, ...Array.from(object.getElementsByTagName("*"))];
        if (
          nodes.some(
            (node) =>
              (node.hasAttribute("textlink") &&
                node.getAttribute("textlink")) ||
              (node.hasAttribute("macro") && node.getAttribute("macro")) ||
              node.localName === "fld",
          )
        )
          throw unsupportedWorkbookFeature("drawing_shapes");
        for (const node of xmlElements(object, "cNvPr")) {
          const id = node.getAttribute("id") ?? "";
          if (!/^[1-9]\d*$/.test(id) || ids.has(id))
            throw unsupportedWorkbookFeature("drawing_shapes");
          ids.add(id);
        }
        const relationshipAttributes = nodes
          .flatMap((node) => Array.from(node.attributes))
          .filter((attribute) => attribute.namespaceURI === XML_NS.rel);
        if (object.localName === "sp") {
          if (relationshipAttributes.length)
            throw unsupportedWorkbookFeature("drawing_shapes");
          drawing.anchors.push({ node: anchor, kind: "shape" });
        } else {
          const blips = xmlElements(object, "blip");
          const id = blips[0]?.getAttributeNS(XML_NS.rel, "embed");
          const link = links.find((candidate) => candidate.id === id);
          if (
            blips.length !== 1 ||
            relationshipAttributes.length !== 1 ||
            relationshipAttributes[0].localName !== "embed" ||
            !id ||
            !link ||
            link.external ||
            link.type !== `${XML_NS.rel}/image`
          )
            throw unsupportedWorkbookFeature("drawing_shapes");
          const mediaPart = relationshipTarget(part, link.target);
          if (
            !/\.(?:png|jpe?g)$/i.test(mediaPart) ||
            !context.parts.has(mediaPart)
          )
            throw unsupportedWorkbookFeature("drawing_shapes");
          drawing.anchors.push({ node: anchor, kind: "picture", mediaPart });
        }
      }
      result.push(drawing);
    }
  }
  if (
    result.reduce((sum, source) => sum + source.anchors.length, 0) >
    WORKBOOK_LIMITS.objects
  )
    throw new Error("SPREADSHEET_OBJECT_LIMIT");
  sources.set(context, result);
  return result;
}

export function isPreservedDrawingShape(
  context: WorkbookPackageContext,
  part: string,
  index: number,
): boolean {
  return (
    preservedDrawingSources(context).find((source) => source.part === part)
      ?.anchors[index]?.kind === "shape"
  );
}
