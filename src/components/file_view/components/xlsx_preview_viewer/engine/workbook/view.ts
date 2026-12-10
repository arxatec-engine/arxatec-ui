import type { EngineState } from "../domain/state.js";
import type {
  WorkbookCellView,
  WorkbookSheetView,
  WorkbookViewUpdate,
} from "../domain/view.js";
import type { Cell } from "exceljs";
import { cellStyle } from "./appearance.js";
import { readCell } from "./cell.js";
import { parseRangeReference } from "../package/range.js";

function cellView(state: EngineState, cell: Cell): WorkbookCellView {
  const value = readCell(
    cell,
    state.theme,
    Boolean(state.workbook.properties.date1904),
  );
  const appearance = cellStyle(cell, state.theme);
  if (!appearance.textAlign && typeof value.value === "number")
    appearance.textAlign = "right";
  return { ...value, appearance };
}

export function captureWorkbookView(state: EngineState): WorkbookViewUpdate {
  const objects = structuredClone(state.objects);
  const result: WorkbookViewUpdate = {
    revision: state.revision,
    cells: [],
    objects,
    protectedRanges: structuredClone([...state.pivotRanges.values()]),
    calculationPending: state.calculationPending,
  };
  if (state.viewStructure) {
    const sheets: WorkbookSheetView[] = state.sheets.map((identity) => {
      const sheet = state.workbook.getWorksheet(identity.nativeId)!;
      const view: WorkbookSheetView = {
        id: identity.id,
        name: identity.name,
        state: identity.state,
        nextRow: identity.nextRow,
        nextColumn: identity.nextColumn,
        rows: [...identity.rows],
        columns: [...identity.columns],
        rowCount: Math.max(sheet.rowCount, identity.rows.length),
        columnCount: Math.max(sheet.columnCount, identity.columns.length),
        defaultRowHeight: ((sheet.properties.defaultRowHeight || 15) * 4) / 3,
        defaultColumnWidth: (sheet.properties.defaultColWidth || 8.43) * 7 + 5,
        rowDimensions: {},
        columnDimensions: {},
        cells: {},
        merges: sheet.model.merges.map((merge) =>
          parseRangeReference(state, merge, sheet.name),
        ),
      };
      sheet.eachRow({ includeEmpty: true }, (row) => {
        if (row.height || row.hidden)
          view.rowDimensions[row.number - 1] = {
            size: row.height ? (row.height * 4) / 3 : undefined,
            hidden: row.hidden,
          };
        for (const descriptor of row.model?.cells ?? []) {
          const address: unknown = descriptor.address;
          if (typeof address !== "string") continue;
          const cell = sheet.getCell(address);
          if (!cell.isMerged || cell.master.address === cell.address)
            view.cells[`${row.number - 1}:${Number(cell.col) - 1}`] = cellView(
              state,
              cell,
            );
        }
      });
      (sheet.columns ?? []).forEach((column, index) => {
        if (column.width || column.hidden)
          view.columnDimensions[index] = {
            size: column.width ? column.width * 7 + 5 : undefined,
            hidden: column.hidden,
          };
      });
      return view;
    });
    result.full = {
      capabilities: structuredClone(state.features.capabilities),
      sheets,
      objects,
      protectedRanges: result.protectedRanges,
      calculationPending: state.calculationPending,
    };
  } else
    for (const key of state.viewChanges) {
      const [nativeId, row, column] = key.split(":").map(Number);
      const identity = state.sheets.find(
        (sheet) => sheet.nativeId === nativeId,
      );
      if (identity)
        result.cells.push({
          sheetId: identity.id,
          row,
          column,
          cell: cellView(
            state,
            state.workbook.getWorksheet(nativeId)!.getCell(row + 1, column + 1),
          ),
        });
    }
  state.viewStructure = false;
  state.viewChanges.clear();
  return result;
}
