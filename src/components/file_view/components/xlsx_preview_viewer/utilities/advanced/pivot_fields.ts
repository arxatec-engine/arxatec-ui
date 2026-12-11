import type {
  CellRange,
  CellValue,
  WorkbookPivot,
} from "../../engine/domain/types.js";
import type { SpreadsheetAdvancedLabels } from "../../constants/advanced";

export type PivotFieldSelection = Pick<
  WorkbookPivot,
  "rows" | "columns" | "values" | "filters"
>;

export function remapPivotFields(
  previous: CellRange | undefined,
  next: CellRange,
  fields: PivotFieldSelection,
): PivotFieldSelection {
  const remap = (field: number) => {
    if (!previous || previous.sheetId !== next.sheetId) return null;
    const column = previous.startColumn + field;
    return column < next.startColumn || column > next.endColumn
      ? null
      : column - next.startColumn;
  };
  const list = (values: number[]) =>
    values.flatMap((value) => {
      const field = remap(value);
      return field === null ? [] : [field];
    });
  return {
    rows: list(fields.rows),
    columns: list(fields.columns),
    values: fields.values.flatMap((value) => {
      const field = remap(value.field);
      return field === null ? [] : [{ ...value, field }];
    }),
    filters: fields.filters.flatMap((filter) => {
      const field = remap(filter.field);
      return field === null ? [] : [{ ...filter, field }];
    }),
  };
}

export function pivotFilterValueLabel(
  value: CellValue,
  labels: SpreadsheetAdvancedLabels,
): string {
  if (value === null) return labels.blankValue;
  if (typeof value === "string")
    return value ? `${labels.textValue}: ${value}` : labels.emptyTextValue;
  if (typeof value === "number") return `${labels.numberValue}: ${value}`;
  return `${labels.booleanValue}: ${value ? "TRUE" : "FALSE"}`;
}
