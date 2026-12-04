import type { PivotData } from "./data.js";
import type { EngineState } from "../domain/state.js";
import type { CellValue, WorkbookPivot } from "../domain/types.js";
import { XML_NS, xmlText } from "../package/xml.js";
import { rangeReference } from "../package/range.js";

function item(value: CellValue): string {
  return value === null
    ? "<m/>"
    : typeof value === "number"
      ? `<n v="${value}"/>`
      : typeof value === "boolean"
        ? `<b v="${value ? 1 : 0}"/>`
        : `<s v="${xmlText(value)}"/>`;
}

export function pivotCacheDefinition(
  state: EngineState,
  pivot: WorkbookPivot,
  data: PivotData,
): string {
  const sheet = state.sheets.find(
    (entry) => entry.id === pivot.source.sheetId,
  )!;
  const fields = data.headers
    .map((header, index) => {
      const values = data.shared[index];
      const containsString = values.some((value) => typeof value === "string");
      const containsNumber = values.some((value) => typeof value === "number");
      const containsBlank = values.some((value) => value === null);
      const containsNonDate = values.some((value) => value !== null);
      return `<cacheField name="${xmlText(header)}" numFmtId="0"><sharedItems count="${values.length}" containsString="${containsString ? 1 : 0}" containsNumber="${containsNumber ? 1 : 0}" containsBlank="${containsBlank ? 1 : 0}" containsNonDate="${containsNonDate ? 1 : 0}">${values.map(item).join("")}</sharedItems></cacheField>`;
    })
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><pivotCacheDefinition xmlns="${XML_NS.main}" xmlns:r="${XML_NS.rel}" r:id="records" refreshOnLoad="0" refreshedVersion="8" createdVersion="8" minRefreshableVersion="3" recordCount="${data.records.length}"><cacheSource type="worksheet"><worksheetSource ref="${rangeReference(state, pivot.source)}" sheet="${xmlText(sheet.name)}"/></cacheSource><cacheFields count="${data.headers.length}">${fields}</cacheFields></pivotCacheDefinition>`;
}

export function pivotCacheRecords(data: PivotData): string {
  const indexes = data.shared.map(
    (values) =>
      new Map(values.map((value, index) => [JSON.stringify(value), index])),
  );
  const records = data.records
    .map(
      (record) =>
        `<r>${record.map((value, index) => `<x v="${indexes[index].get(JSON.stringify(value))}"/>`).join("")}</r>`,
    )
    .join("");
  return `<?xml version="1.0" encoding="UTF-8" standalone="yes"?><pivotCacheRecords xmlns="${XML_NS.main}" count="${data.records.length}">${records}</pivotCacheRecords>`;
}
