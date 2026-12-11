import type { EngineState } from "../domain/state.js";
import type { PivotMeasure, WorkbookPivot } from "../domain/types.js";
import { importPivotFilters } from "./import_pivot_filters.js";
import { partText } from "./zip.js";
import { readXml, xmlElements } from "./xml.js";
import { parseRangeReference } from "./range.js";
import { readRelationships, relationshipTarget } from "./relationships.js";

export function importPivot(
  state: EngineState,
  part: string,
  sheetId: string,
): WorkbookPivot {
  const document = readXml(partText(state.parts, part));
  const root = document.documentElement!;
  if (
    [
      "calculatedItems",
      "calculatedMembers",
      "fieldGroup",
      "calculatedFields",
    ].some((name) => xmlElements(document, name).length)
  )
    throw new Error("SPREADSHEET_PIVOT_UNSUPPORTED");
  const relation = readRelationships(state.parts, part).find((entry) =>
    entry.type.endsWith("/pivotCacheDefinition"),
  );
  if (!relation || relation.external)
    throw new Error("SPREADSHEET_PIVOT_UNSUPPORTED");
  const cache = readXml(
    partText(state.parts, relationshipTarget(part, relation.target)),
  );
  if (
    ["fieldGroup", "calculatedItems", "calculatedMembers"].some(
      (name) => xmlElements(cache, name).length,
    )
  )
    throw new Error("SPREADSHEET_PIVOT_UNSUPPORTED");
  const source = xmlElements(cache, "worksheetSource")[0];
  if (!source?.getAttribute("ref"))
    throw new Error("SPREADSHEET_PIVOT_UNSUPPORTED");
  const range = parseRangeReference(
    state,
    source.getAttribute("ref")!,
    source.getAttribute("sheet") ?? "",
  );
  const targetSheet = state.sheets.find((sheet) => sheet.id === sheetId)!;
  const location = xmlElements(document, "location")[0]?.getAttribute("ref");
  const target = parseRangeReference(state, location ?? "", targetSheet.name);
  const fields = (name: string) => {
    const element = xmlElements(document, name)[0];
    return element
      ? xmlElements(element, "field")
          .map((field) => Number(field.getAttribute("x")))
          .filter((field) => field >= 0)
      : [];
  };
  const values: PivotMeasure[] = xmlElements(document, "dataField").map(
    (field) => {
      const aggregation = field.getAttribute("subtotal") || "sum";
      if (!["sum", "count", "average", "min", "max"].includes(aggregation))
        throw new Error("SPREADSHEET_PIVOT_UNSUPPORTED");
      return {
        field: Number(field.getAttribute("fld")),
        name: field.getAttribute("name") || "Value",
        aggregation:
          aggregation === "sum"
            ? "sum"
            : aggregation === "count"
              ? "count"
              : aggregation === "average"
                ? "average"
                : aggregation === "min"
                  ? "min"
                  : "max",
      };
    },
  );
  const id = `pivot:${part.replace(/\//g, ":")}`;
  state.pivotRanges.set(id, target);
  const pivot: WorkbookPivot = {
    id,
    name: root.getAttribute("name") || "Pivot",
    source: range,
    target: {
      sheetId,
      rowId: targetSheet.rows[target.startRow],
      columnId: targetSheet.columns[target.startColumn],
    },
    rows: fields("rowFields"),
    columns: fields("colFields"),
    values,
    filters: [],
    originalPart: part,
  };
  pivot.filters = importPivotFilters(state, pivot, document);
  return pivot;
}
