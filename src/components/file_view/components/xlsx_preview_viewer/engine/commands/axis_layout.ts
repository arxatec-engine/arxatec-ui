import type { AutoFilter, Worksheet } from "exceljs";
import {
  transformFormula,
  type ReferenceChange,
} from "../formulas/references.js";
import { cellName } from "../package/xml.js";

function filterReference(filter: AutoFilter): string {
  if (typeof filter === "string") return filter;
  const point = (value: string | { row: number; column: number }) =>
    typeof value === "string"
      ? value
      : cellName(value.row - 1, value.column - 1);
  return `${point(filter.from)}:${point(filter.to)}`;
}

export function prepareAxisLayout(
  sheet: Worksheet,
  length: number,
  change: Extract<ReferenceChange, { kind: "axis" }>,
): () => void {
  const dimensions = Array.from({ length }, (_, index) => {
    const axis =
      change.axis === "row"
        ? sheet.findRow(index + 1)
        : sheet.getColumn(index + 1);
    return {
      hidden: Boolean(axis?.hidden),
      outlineLevel: axis?.outlineLevel ?? 0,
    };
  });
  dimensions.splice(
    change.index,
    change.remove ? change.count : 0,
    ...Array.from({ length: change.remove ? 0 : change.count }, () => ({
      hidden: false,
      outlineLevel: 0,
    })),
  );
  const filter = sheet.autoFilter
    ? transformFormula(filterReference(sheet.autoFilter), sheet.name, change)
    : undefined;
  const views = (sheet.views ?? []).map((view) => {
    if (view.state !== "frozen") return view;
    const key = change.axis === "row" ? "ySplit" : "xSplit";
    const previous = view[key] ?? 0;
    const split =
      previous <= change.index
        ? previous
        : change.remove
          ? Math.max(change.index, previous - change.count)
          : previous + change.count;
    const result = { ...view, [key]: split };
    if (result.topLeftCell) {
      const moved = transformFormula(result.topLeftCell, sheet.name, change);
      result.topLeftCell = moved.includes("#REF!") ? undefined : moved;
    }
    return !result.xSplit && !result.ySplit
      ? { state: "normal" as const }
      : result;
  });
  return () => {
    dimensions.forEach((dimension, index) => {
      const axis =
        change.axis === "row"
          ? sheet.getRow(index + 1)
          : sheet.getColumn(index + 1);
      axis.hidden = dimension.hidden;
      axis.outlineLevel = dimension.outlineLevel;
    });
    sheet.autoFilter = filter?.includes("#REF!") ? undefined : filter;
    sheet.views = views;
  };
}
