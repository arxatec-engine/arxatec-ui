import type { Document } from "@xmldom/xmldom";
import type { EngineState } from "../domain/state.js";
import type { WorkbookPivot } from "../domain/types.js";
import { xmlElements } from "./xml.js";
import { importPivotCache } from "../pivots/import_cache.js";

export function importPivotFilters(
  state: EngineState,
  pivot: WorkbookPivot,
  document: Document,
): WorkbookPivot["filters"] {
  if (xmlElements(document, "pivotFilters").length)
    throw new Error("SPREADSHEET_PIVOT_UNSUPPORTED");
  const fields = xmlElements(document, "pivotField");
  const pages = xmlElements(document, "pageField");
  if (
    !pages.length &&
    !fields.some((field) =>
      xmlElements(field, "item").some((item) => item.getAttribute("h") === "1"),
    )
  )
    return [];
  const cache = importPivotCache(state, pivot, 0);
  if (!cache) throw new Error("SPREADSHEET_PIVOT_UNSUPPORTED");
  return fields.flatMap((field, index) => {
    const items = xmlElements(field, "item").filter(
      (item) => !item.getAttribute("t") || item.getAttribute("t") === "data",
    );
    const page = pages.find(
      (entry) => Number(entry.getAttribute("fld")) === index,
    );
    const selected = page?.getAttribute("item");
    const single =
      selected && selected !== "1048832" && selected !== "32767"
        ? Number(selected)
        : undefined;
    if (
      single === undefined &&
      !items.some((item) => item.getAttribute("h") === "1")
    )
      return page ? [{ field: index, values: [] }] : [];
    const visible =
      single === undefined
        ? items.filter((item) => item.getAttribute("h") !== "1")
        : items[single]
          ? [items[single]]
          : [];
    const values = visible.map((item) => {
      const position = Number(item.getAttribute("x"));
      if (
        !Number.isInteger(position) ||
        position < 0 ||
        position >= cache.shared[index].length
      )
        throw new Error("SPREADSHEET_PIVOT_UNSUPPORTED");
      return cache.shared[index][position];
    });
    if (!values.length) throw new Error("SPREADSHEET_PIVOT_UNSUPPORTED");
    return [{ field: index, values }];
  });
}
