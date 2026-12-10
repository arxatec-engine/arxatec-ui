import type { EngineState } from "../domain/state.js";
import { XML_NS, readXml, writeXml, xmlElements } from "../package/xml.js";
import { partText, setPartText, type WorkbookParts } from "../package/zip.js";
import {
  addRelationship,
  contentType,
  relationshipName,
  sheetParts,
} from "../package/relationships.js";
import type { WorkbookPackageContext } from "./context.js";
import { externalWorkbookGraph } from "./external_graph.js";
import { cloneWorkbookElement, insertWorkbookElement } from "./workbook_xml.js";

export function preserveExternalWorkbooks(
  context: WorkbookPackageContext,
  state: EngineState,
  output: WorkbookParts,
): void {
  const graph = externalWorkbookGraph(context);
  if (!graph.references.length) return;
  const ids = new Map<string, string>();
  for (const reference of graph.references) {
    for (const name of [reference.part, relationshipName(reference.part)])
      output.set(name, context.parts.get(name)!);
    ids.set(
      reference.id,
      addRelationship(
        output,
        "xl/workbook.xml",
        reference.relationshipType,
        `/${reference.part}`,
        reference.id,
      ),
    );
  }
  const generated = readXml(partText(output, "xl/workbook.xml"));
  const sourceCalculation = xmlElements(context.workbook, "calcPr")[0];
  if (sourceCalculation) {
    for (const node of xmlElements(generated, "calcPr"))
      node.parentNode?.removeChild(node);
    insertWorkbookElement(
      sourceCalculation,
      cloneWorkbookElement(sourceCalculation, generated),
      generated,
    );
  }
  for (const old of xmlElements(generated, "externalReferences"))
    old.parentNode?.removeChild(old);
  const original = xmlElements(context.workbook, "externalReferences")[0];
  const copied = cloneWorkbookElement(original, generated);
  for (const node of xmlElements(copied, "externalReference")) {
    const id = ids.get(node.getAttributeNS(XML_NS.rel, "id") ?? "");
    if (!id) throw new Error("SPREADSHEET_RELATIONSHIP_INVALID");
    node.setAttributeNS(XML_NS.rel, "r:id", id);
  }
  insertWorkbookElement(original, copied, generated);
  const sourceSheets = xmlElements(context.workbook, "sheet");
  const sourceParts = sheetParts(context.parts);
  let names = xmlElements(generated, "definedNames")[0];
  for (const source of graph.names) {
    const name = source.getAttribute("name");
    const scope = source.getAttribute("localSheetId");
    let currentScope: number | undefined;
    if (scope !== null) {
      const index = Number(scope);
      if (!/^\d+$/.test(scope) || !sourceSheets[index])
        throw new Error("SPREADSHEET_RELATIONSHIP_INVALID");
      const part = sourceParts.get(
        sourceSheets[index].getAttribute("name") ?? "",
      );
      currentScope = state.sheets.findIndex(
        (sheet) => sheet.originalPart === part,
      );
      if (currentScope < 0) continue;
    }
    if (!names) {
      names = generated.createElementNS(XML_NS.main, "definedNames");
      insertWorkbookElement(
        xmlElements(context.workbook, "definedNames")[0],
        names,
        generated,
      );
    }
    for (const entry of xmlElements(names, "definedName"))
      if (
        entry.getAttribute("name")?.toLowerCase() === name?.toLowerCase() &&
        entry.getAttribute("localSheetId") ===
          (currentScope === undefined ? null : String(currentScope))
      )
        names.removeChild(entry);
    const entry = cloneWorkbookElement(source, generated);
    if (currentScope !== undefined)
      entry.setAttribute("localSheetId", String(currentScope));
    names.appendChild(entry);
  }
  setPartText(output, "xl/workbook.xml", writeXml(generated));
  for (const node of xmlElements(
    context.document("[Content_Types].xml"),
    "Override",
  )) {
    const part = node.getAttribute("PartName")?.replace(/^\//, "");
    const type = node.getAttribute("ContentType");
    if (
      part &&
      type &&
      graph.references.some((reference) => reference.part === part)
    )
      contentType(output, part, type);
  }
}
