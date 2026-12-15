import type { WorkbookParts } from "./zip.js";
import { partText, setPartText } from "./zip.js";
import { readXml, writeXml, xmlElements, XML_NS } from "./xml.js";

export interface PackageRelationship {
  id: string;
  type: string;
  target: string;
  external: boolean;
}

export function relationshipName(source: string): string {
  const slash = source.lastIndexOf("/");
  return `${source.slice(0, slash + 1)}_rels/${source.slice(slash + 1)}.rels`;
}

export function relationshipTarget(source: string, target: string): string {
  const result: string[] = [];
  const prefix = target.startsWith("/")
    ? ""
    : source.slice(0, source.lastIndexOf("/") + 1);
  for (const part of (prefix + target).split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") {
      if (!result.length) throw new Error("SPREADSHEET_RELATIONSHIP_INVALID");
      result.pop();
    } else result.push(part);
  }
  return result.join("/");
}

export function readRelationships(
  parts: WorkbookParts,
  source: string,
): PackageRelationship[] {
  const path = relationshipName(source);
  if (!parts.has(path)) return [];
  return xmlElements(readXml(partText(parts, path)), "Relationship").map(
    (node) => ({
      id: node.getAttribute("Id") ?? "",
      type: node.getAttribute("Type") ?? "",
      target: node.getAttribute("Target") ?? "",
      external: node.getAttribute("TargetMode") === "External",
    }),
  );
}

export function addRelationship(
  parts: WorkbookParts,
  source: string,
  type: string,
  target: string,
  requested?: string,
): string {
  const name = relationshipName(source);
  const document = readXml(
    parts.has(name)
      ? partText(parts, name)
      : `<Relationships xmlns="${XML_NS.package}"/>`,
  );
  const existing = xmlElements(document, "Relationship");
  const same = existing.find(
    (node) =>
      node.getAttribute("Type") === type &&
      node.getAttribute("Target") === target,
  );
  if (same) return same.getAttribute("Id")!;
  let id = requested ?? `arx${existing.length + 1}`;
  while (existing.some((node) => node.getAttribute("Id") === id)) id += "x";
  const node = document.createElementNS(XML_NS.package, "Relationship");
  node.setAttribute("Id", id);
  node.setAttribute("Type", type);
  node.setAttribute("Target", target);
  document.documentElement!.appendChild(node);
  setPartText(parts, name, writeXml(document));
  return id;
}

export function contentType(
  parts: WorkbookParts,
  name: string,
  type: string,
): void {
  const document = readXml(partText(parts, "[Content_Types].xml"));
  let node = xmlElements(document, "Override").find(
    (entry) => entry.getAttribute("PartName") === `/${name}`,
  );
  if (!node) {
    node = document.createElementNS(
      "http://schemas.openxmlformats.org/package/2006/content-types",
      "Override",
    );
    node.setAttribute("PartName", `/${name}`);
    document.documentElement!.appendChild(node);
  }
  node.setAttribute("ContentType", type);
  setPartText(parts, "[Content_Types].xml", writeXml(document));
}

export function sheetParts(parts: WorkbookParts): Map<string, string> {
  const relationships = readRelationships(parts, "xl/workbook.xml");
  return new Map(
    xmlElements(readXml(partText(parts, "xl/workbook.xml")), "sheet").map(
      (sheet) => {
        const id = sheet.getAttributeNS(XML_NS.rel, "id");
        const link = relationships.find(
          (entry) => entry.id === id && !entry.external,
        );
        if (!link) throw new Error("SPREADSHEET_RELATIONSHIP_INVALID");
        return [
          sheet.getAttribute("name") ?? "",
          relationshipTarget("xl/workbook.xml", link.target),
        ];
      },
    ),
  );
}
