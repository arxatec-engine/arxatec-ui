import type { EngineState } from "../domain/state.js";
import type { WorkbookParts } from "./zip.js";
import { partText, setPartText } from "./zip.js";
import { readXml, writeXml, xmlElements, XML_NS } from "./xml.js";
import {
  cloneWorkbookElement,
  elementChildren,
  insertWorkbookElement,
} from "../capabilities/workbook_xml.js";
import {
  addRelationship,
  readRelationships,
  sheetParts,
  contentType,
} from "./relationships.js";

export function preserveWorkbookParts(
  state: EngineState,
  parts: WorkbookParts,
): void {
  for (const [name, bytes] of state.parts)
    if (
      !parts.has(name) &&
      !/^(?:xl\/(?:worksheets|drawings|media|charts|pivotTables|pivotCache)\/|customXml\/arxatec-workbook\.xml)/.test(
        name,
      )
    )
      parts.set(name, bytes);
  const original = readXml(partText(state.parts, "xl/workbook.xml"));
  const current = readXml(partText(parts, "xl/workbook.xml"));
  for (const node of elementChildren(original.documentElement!)) {
    if (
      node.nodeType !== 1 ||
      !node.localName ||
      xmlElements(current, node.localName).length ||
      [
        "pivotCaches",
        "sheets",
        "AlternateContent",
        "externalReferences",
      ].includes(node.localName) ||
      (node.localName === "definedNames" &&
        state.features.capabilities.features.some(
          (feature) => feature.code === "external_workbook_links",
        ))
    )
      continue;
    insertWorkbookElement(node, cloneWorkbookElement(node, current), current);
  }
  setPartText(parts, "xl/workbook.xml", writeXml(current));
  for (const link of readRelationships(state.parts, "xl/workbook.xml"))
    if (link.type.endsWith("/connections") && !link.external)
      addRelationship(parts, "xl/workbook.xml", link.type, link.target);
  const outputs = sheetParts(parts);
  for (const identity of state.sheets) {
    if (!identity.originalPart || !state.parts.has(identity.originalPart))
      continue;
    const output = outputs.get(identity.name)!;
    const source = readXml(partText(state.parts, identity.originalPart));
    const result = readXml(partText(parts, output));
    const links = readRelationships(state.parts, identity.originalPart);
    for (const node of elementChildren(source.documentElement!)) {
      if (
        node.nodeType !== 1 ||
        !node.localName ||
        !["queryTableParts", "extLst"].includes(node.localName) ||
        xmlElements(result, node.localName).length
      )
        continue;
      const copied = cloneWorkbookElement(node, result);
      result.documentElement!.appendChild(copied);
    }
    for (const link of links) {
      if (!link.type.endsWith("/queryTable") || link.external) continue;
      const id = addRelationship(
        parts,
        output,
        link.type,
        link.target,
        link.id,
      );
      for (const node of xmlElements(result, "queryTablePart"))
        if (node.getAttributeNS(XML_NS.rel, "id") === link.id)
          node.setAttributeNS(XML_NS.rel, "r:id", id);
    }
    setPartText(parts, output, writeXml(result));
  }
  const types = readXml(partText(state.parts, "[Content_Types].xml"));
  for (const node of xmlElements(types, "Override")) {
    const name = node.getAttribute("PartName")?.replace(/^\//, "");
    const type = node.getAttribute("ContentType");
    if (
      name &&
      type &&
      parts.has(name) &&
      /(?:connections|queryTable)/.test(type)
    )
      contentType(parts, name, type);
  }
  state.features.preserve(state, parts);
}
