import type { Node, Element } from "@xmldom/xmldom";
import type { EngineState } from "../domain/state.js";
import type { CellValue, WorkbookPivot } from "../domain/types.js";
import type { PivotData } from "./data.js";
import {
  readRelationships,
  relationshipTarget,
} from "../package/relationships.js";
import { partText } from "../package/zip.js";
import { readXml, xmlElements } from "../package/xml.js";

function isElement(node: Node): node is Element {
  return node.nodeType === 1;
}

function cachedValue(name: string, value: string | null): CellValue {
  if (name === "m") return null;
  if (name === "n") {
    const number = Number(value);
    if (!Number.isFinite(number))
      throw new Error("SPREADSHEET_PIVOT_CACHE_INVALID");
    return number;
  }
  if (name === "b") return value === "1";
  if (name === "s" || name === "d" || name === "e") return value ?? "";
  throw new Error("SPREADSHEET_PIVOT_CACHE_INVALID");
}

export function importPivotCache(
  state: EngineState,
  pivot: WorkbookPivot,
  index: number,
): PivotData | undefined {
  const part = pivot.originalPart ?? `xl/pivotTables/arxatec${index + 1}.xml`;
  if (!state.parts.has(part)) return undefined;
  const cacheLink = readRelationships(state.parts, part).find(
    (entry) => entry.type.endsWith("/pivotCacheDefinition") && !entry.external,
  );
  if (!cacheLink) return undefined;
  const cachePart = relationshipTarget(part, cacheLink.target);
  const document = readXml(partText(state.parts, cachePart));
  const fields = xmlElements(document, "cacheField");
  const headers = fields.map((field) => field.getAttribute("name") ?? "");
  const shared = fields.map((field) => {
    const items = xmlElements(field, "sharedItems")[0];
    return items
      ? Array.from(items.childNodes)
          .filter(isElement)
          .map((element) =>
            cachedValue(element.localName || "", element.getAttribute("v")),
          )
      : [];
  });
  const recordsLink = readRelationships(state.parts, cachePart).find(
    (entry) => entry.type.endsWith("/pivotCacheRecords") && !entry.external,
  );
  if (!recordsLink) return undefined;
  const records = xmlElements(
    readXml(
      partText(state.parts, relationshipTarget(cachePart, recordsLink.target)),
    ),
    "r",
  ).map((record) => {
    let column = 0;
    const values: CellValue[] = [];
    for (const element of Array.from(record.childNodes).filter(isElement)) {
      if (column >= fields.length)
        throw new Error("SPREADSHEET_PIVOT_CACHE_INVALID");
      const value = element.getAttribute("v");
      if (element.localName === "x") {
        const index = Number(value);
        if (
          !Number.isInteger(index) ||
          index < 0 ||
          index >= shared[column].length
        )
          throw new Error("SPREADSHEET_PIVOT_CACHE_INVALID");
        values.push(shared[column][index]);
      } else values.push(cachedValue(element.localName || "", value));
      column++;
    }
    if (values.length !== fields.length)
      throw new Error("SPREADSHEET_PIVOT_CACHE_INVALID");
    return values;
  });
  return { headers, shared, records };
}
