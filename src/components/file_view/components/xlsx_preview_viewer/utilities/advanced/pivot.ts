import type { SpreadsheetAdvancedController } from "../../contexts/advanced";
import type { SpreadsheetIdentity } from "../editor/projection";
import type {
  CellRange,
  CellValue,
  WorkbookPivot,
} from "../../engine/domain/types.js";
import type { WorkbookOperation } from "../../engine/domain/operations.js";
import type { SpreadsheetSheet } from "../../types";
import { anchorEditorRange } from "../editor/operation";
import { editorRangeText, parseEditorRange } from "./range";

export function pivotTargetText(
  pivot: WorkbookPivot | undefined,
  sheets: SpreadsheetIdentity[],
): string {
  const sheet =
    pivot && sheets.find((sheet) => sheet.id === pivot.target.sheetId);
  if (!sheet || !pivot) return "A1";
  const row = sheet.rows.indexOf(pivot.target.rowId);
  const column = sheet.columns.indexOf(pivot.target.columnId);
  return editorRangeText(
    {
      sheetId: sheet.id,
      startRow: row,
      endRow: row,
      startColumn: column,
      endColumn: column,
    },
    sheets,
  ).split(":")[0];
}

export function pivotFilterChoices(
  sheet: SpreadsheetSheet | undefined,
  range: CellRange | null,
  fields: number[],
): CellValue[][] {
  if (!sheet || !range) return fields.map(() => []);
  return fields.map((field) => {
    const values = new Map<string, CellValue>();
    for (let row = range.startRow + 1; row <= range.endRow; row++) {
      const value =
        sheet.cells[`${row}:${range.startColumn + field}`]?.value ?? null;
      values.set(JSON.stringify(value), value);
    }
    return [...values.values()];
  });
}

export function buildPivotOperations(input: {
  editor: SpreadsheetAdvancedController;
  baseline: SpreadsheetAdvancedController;
  identity: SpreadsheetIdentity;
  range: CellRange;
  headers: string[];
  name: string;
  rows: number[];
  columns: number[];
  values: WorkbookPivot["values"];
  filters: WorkbookPivot["filters"];
  newSheet: boolean;
  target: string;
  pivot?: WorkbookPivot;
}): { operations: WorkbookOperation[]; targetSheetId: string } {
  const { editor, baseline, identity, range, headers, pivot } = input;
  const operations: WorkbookOperation[] = [];
  let address;
  if (input.newSheet) {
    const id = crypto.randomUUID();
    let counter = 1;
    while (
      editor.identities.some(
        (sheet) => sheet.name.toLowerCase() === `pivot${counter}`,
      )
    )
      counter++;
    operations.push({
      kind: "sheet_add",
      sheetId: id,
      name: `Pivot${counter}`,
      afterId: identity.id,
    });
    address = {
      sheetId: id,
      rowId: `seed:${id}:row:0`,
      columnId: `seed:${id}:column:0`,
    };
  } else {
    const position = parseEditorRange(
      input.target,
      identity,
      baseline.identities,
    );
    const sheet = baseline.identities.find(
      (sheet) => sheet.id === position.sheetId,
    )!;
    address = editor.address(sheet, position.startRow, position.startColumn);
  }
  const source = baseline.identities.find(
    (sheet) => sheet.id === range.sheetId,
  )!;
  operations.push({
    kind: "pivot_set",
    pivot: {
      ...pivot,
      id: pivot?.id ?? crypto.randomUUID(),
      name: input.name,
      source: anchorEditorRange(range, baseline.identities),
      fieldIds: headers.map(
        (_, index) =>
          editor.address(source, 0, range.startColumn + index).columnId,
      ),
      target: address,
      rows: input.rows.filter((field) => field < headers.length),
      columns: input.columns.filter((field) => field < headers.length),
      values: input.values
        .filter((value) => value.field < headers.length)
        .map((value) => ({
          ...value,
          name:
            value.name ||
            `${headers[value.field]} (${editor.labels[value.aggregation]})`,
        })),
      filters: input.filters.filter((filter) => filter.field < headers.length),
    },
  });
  return { operations, targetSheetId: address.sheetId };
}
