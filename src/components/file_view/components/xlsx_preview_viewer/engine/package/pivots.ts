import type { EngineState } from "../domain/state.js";
import type { WorkbookParts } from "./zip.js";
import { partText, setPartText } from "./zip.js";
import { readXml, writeXml, XML_NS, xmlElements } from "./xml.js";
import { addRelationship, contentType, sheetParts } from "./relationships.js";
import { pivotData } from "../pivots/data.js";
import { persistedPivotReport } from "../pivots/persisted_report.js";
import { buildPivotReport } from "../pivots/report.js";
import { pivotCacheDefinition, pivotCacheRecords } from "../pivots/cache.js";
import { pivotTableDefinition } from "../pivots/definition.js";

export function writeWorkbookPivots(
  state: EngineState,
  parts: WorkbookParts,
): void {
  if (!state.objects.pivots.length) return;
  const workbook = readXml(partText(parts, "xl/workbook.xml"));
  const caches = workbook.createElementNS(XML_NS.main, "pivotCaches");
  const sheets = sheetParts(parts);
  for (let index = 0; index < state.objects.pivots.length; index++) {
    const pivot = state.objects.pivots[index];
    const id = index + 1;
    const pivotPart = `xl/pivotTables/arxatec${id}.xml`;
    const cachePart = `xl/pivotCache/pivotCacheDefinition${id}.xml`;
    const recordsPart = `xl/pivotCache/pivotCacheRecords${id}.xml`;
    const rawData = state.calculationPending
      ? (state.pivotCaches.get(pivot.id) ?? pivotData(state, pivot))
      : pivotData(state, pivot);
    const data = {
      ...rawData,
      shared: rawData.shared.map((values) => [...values]),
    };
    const computed = buildPivotReport(state, pivot, data);
    const report = state.calculationPending
      ? persistedPivotReport(state, pivot, computed)
      : computed;
    for (const [position, field] of pivot.rows.entries())
      for (const key of report.rowKeys)
        if (!data.shared[field].includes(key[position]))
          data.shared[field] = [...data.shared[field], key[position]];
    for (const [position, field] of pivot.columns.entries())
      for (const key of report.columnKeys)
        if (!data.shared[field].includes(key[position]))
          data.shared[field] = [...data.shared[field], key[position]];
    state.pivotReports.set(pivot.id, report);
    setPartText(
      parts,
      pivotPart,
      pivotTableDefinition(state, pivot, data, report, id),
    );
    setPartText(parts, cachePart, pivotCacheDefinition(state, pivot, data));
    setPartText(parts, recordsPart, pivotCacheRecords(data));
    contentType(
      parts,
      pivotPart,
      "application/vnd.openxmlformats-officedocument.spreadsheetml.pivotTable+xml",
    );
    contentType(
      parts,
      cachePart,
      "application/vnd.openxmlformats-officedocument.spreadsheetml.pivotCacheDefinition+xml",
    );
    contentType(
      parts,
      recordsPart,
      "application/vnd.openxmlformats-officedocument.spreadsheetml.pivotCacheRecords+xml",
    );
    addRelationship(
      parts,
      cachePart,
      `${XML_NS.rel}/pivotCacheRecords`,
      `pivotCacheRecords${id}.xml`,
      "records",
    );
    addRelationship(
      parts,
      pivotPart,
      `${XML_NS.rel}/pivotCacheDefinition`,
      `../pivotCache/pivotCacheDefinition${id}.xml`,
    );
    const relation = addRelationship(
      parts,
      "xl/workbook.xml",
      `${XML_NS.rel}/pivotCacheDefinition`,
      `pivotCache/pivotCacheDefinition${id}.xml`,
    );
    const cache = workbook.createElementNS(XML_NS.main, "pivotCache");
    cache.setAttribute("cacheId", String(id));
    cache.setAttributeNS(XML_NS.rel, "r:id", relation);
    caches.appendChild(cache);
    const identity = state.sheets.find(
      (sheet) => sheet.id === pivot.target.sheetId,
    )!;
    const sheetPart = sheets.get(identity.name)!;
    const sheet = readXml(partText(parts, sheetPart));
    let pivotParts = xmlElements(sheet, "pivotTableParts")[0];
    if (!pivotParts) {
      pivotParts = sheet.createElementNS(XML_NS.main, "pivotTableParts");
      sheet.documentElement!.insertBefore(
        pivotParts,
        xmlElements(sheet, "extLst")[0] ?? null,
      );
    }
    const table = sheet.createElementNS(XML_NS.main, "pivotTablePart");
    const pivotRelation = addRelationship(
      parts,
      sheetPart,
      `${XML_NS.rel}/pivotTable`,
      `../pivotTables/arxatec${id}.xml`,
    );
    table.setAttributeNS(XML_NS.rel, "r:id", pivotRelation);
    pivotParts.appendChild(table);
    pivotParts.setAttribute(
      "count",
      String(xmlElements(pivotParts, "pivotTablePart").length),
    );
    setPartText(parts, sheetPart, writeXml(sheet));
  }
  for (const previous of xmlElements(workbook, "pivotCaches"))
    previous.parentNode?.removeChild(previous);
  workbook.documentElement!.insertBefore(
    caches,
    xmlElements(workbook, "extLst")[0] ?? null,
  );
  setPartText(parts, "xl/workbook.xml", writeXml(workbook));
}
