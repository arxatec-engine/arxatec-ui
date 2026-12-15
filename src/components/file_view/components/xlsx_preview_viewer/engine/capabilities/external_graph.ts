import { XML_NS, xmlElements } from "../package/xml.js";
import {
  readRelationships,
  relationshipName,
  relationshipTarget,
} from "../package/relationships.js";
import type { WorkbookPackageContext, WorkbookXmlElement } from "./context.js";
import { elementChildren } from "./workbook_xml.js";

export interface ExternalWorkbookReference {
  node: WorkbookXmlElement;
  id: string;
  part: string;
  relationshipType: string;
}

export interface ExternalWorkbookGraph {
  references: ExternalWorkbookReference[];
  names: WorkbookXmlElement[];
  unsupported: boolean;
  opaqueNames: boolean;
}

const cached = new WeakMap<WorkbookPackageContext, ExternalWorkbookGraph>();

const nameLookups = new WeakMap<readonly string[], Set<string>>();

export function formulaUsesExternalName(
  formula: string,
  names: readonly string[],
): boolean {
  const plain = formula.replace(/"(?:[^"]|"")*"/g, '""');
  if (/\[[^\]\r\n]+\]/.test(plain)) return true;
  let lookup = nameLookups.get(names);
  if (!lookup) {
    lookup = new Set(names.map((name) => name.toLowerCase()));
    nameLookups.set(names, lookup);
  }
  return [...plain.matchAll(/[\p{L}_\\][\p{L}\p{N}_.\\]*/gu)].some((match) =>
    lookup!.has(match[0].toLowerCase()),
  );
}

export function externalWorkbookGraph(
  context: WorkbookPackageContext,
): ExternalWorkbookGraph {
  const previous = cached.get(context);
  if (previous) return previous;
  const graph: ExternalWorkbookGraph = {
    references: [],
    names: [],
    unsupported: false,
    opaqueNames: false,
  };
  const containers = xmlElements(context.workbook, "externalReferences");
  if (containers.length > 1)
    throw new Error("SPREADSHEET_RELATIONSHIP_INVALID");
  const links = readRelationships(context.parts, "xl/workbook.xml");
  const ids = new Set<string>();
  for (const node of containers.flatMap(elementChildren)) {
    if (
      node.localName !== "externalReference" ||
      node.namespaceURI !== XML_NS.main
    )
      throw new Error("SPREADSHEET_RELATIONSHIP_INVALID");
    const id = node.getAttributeNS(XML_NS.rel, "id") ?? "";
    const matching = links.filter((link) => link.id === id);
    const link = matching[0];
    if (
      !id ||
      ids.has(id) ||
      matching.length !== 1 ||
      link.external ||
      link.type !== `${XML_NS.rel}/externalLink`
    )
      throw new Error("SPREADSHEET_RELATIONSHIP_INVALID");
    ids.add(id);
    const part = relationshipTarget("xl/workbook.xml", link.target);
    if (
      !/^xl\/externalLinks\/[^/]+\.xml$/.test(part) ||
      !context.parts.has(part)
    )
      throw new Error("SPREADSHEET_RELATIONSHIP_INVALID");
    const document = context.document(part);
    const root = document.documentElement!;
    if (root.localName !== "externalLink" || root.namespaceURI !== XML_NS.main)
      throw new Error("SPREADSHEET_RELATIONSHIP_INVALID");
    const children = elementChildren(root);
    if (
      children.length !== 1 ||
      children[0].localName !== "externalBook" ||
      children[0].namespaceURI !== XML_NS.main
    ) {
      graph.unsupported = true;
    } else {
      const book = children[0];
      const pathId = book.getAttributeNS(XML_NS.rel, "id");
      const paths = readRelationships(context.parts, part);
      if (
        !pathId ||
        paths.length !== 1 ||
        paths[0].id !== pathId ||
        paths[0].type !== `${XML_NS.rel}/externalLinkPath` ||
        !paths[0].external ||
        !paths[0].target ||
        !context.parts.has(relationshipName(part))
      )
        throw new Error("SPREADSHEET_RELATIONSHIP_INVALID");
      if (
        elementChildren(book).some(
          (child) =>
            child.namespaceURI !== XML_NS.main ||
            !["sheetNames", "definedNames", "sheetDataSet"].includes(
              child.localName ?? "",
            ),
        )
      )
        graph.unsupported = true;
    }
    graph.references.push({ node, id, part, relationshipType: link.type });
  }
  const declaredParts = new Set(
    graph.references.flatMap((reference) => [
      reference.part,
      relationshipName(reference.part),
    ]),
  );
  for (const name of context.parts.keys())
    if (/^xl\/externalLinks\//.test(name) && !declaredParts.has(name))
      throw new Error("SPREADSHEET_RELATIONSHIP_INVALID");
  const names = xmlElements(context.workbook, "definedName");
  if (names.length > 1000) throw new Error("SPREADSHEET_WORKBOOK_LIMIT");
  graph.names = graph.references.length ? names : [];
  const externalRange =
    /^(?:'(?:[^']|'')*\[[^\]\r\n]+\](?:[^']|'')*'|\[[^\]\r\n]+\][^!\s]+)!(?:\$?[A-Z]{1,3}\$?\d+(?::\$?[A-Z]{1,3}\$?\d+)?|\$?[A-Z]{1,3}:\$?[A-Z]{1,3}|\$?\d+:\$?\d+|[\p{L}_][\p{L}\p{N}_.]*)$/iu;
  if (
    graph.names.some((name) => {
      const expression = (name.textContent ?? "").replace(/^=/, "").trim();
      return (
        !externalRange.test(expression) &&
        !graph.names.some(
          (candidate) =>
            candidate.getAttribute("name")?.toLowerCase() ===
            expression.toLowerCase(),
        )
      );
    })
  )
    graph.opaqueNames = true;
  cached.set(context, graph);
  return graph;
}
