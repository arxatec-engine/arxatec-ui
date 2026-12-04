import type { SpreadsheetCellDraft } from "../../types/interaction";
import type { SpreadsheetProjection } from "./projection";
import type { SpreadsheetEdit } from "../../types/editing";
import type { WorkbookOperation } from "../../engine/domain/operations.js";
import { spreadsheetAddress, spreadsheetAxisPosition } from "./address";
import { legacyEditorOperation } from "./operation";

interface Options {
  projection: () => SpreadsheetProjection | undefined;
  sheet: string;
  row: number;
  column: number;
  apply: (edit: SpreadsheetEdit, intent: WorkbookOperation) => boolean;
  reportError: (error: unknown) => void;
}

export function createSpreadsheetCellDraft(
  options: Options,
): SpreadsheetCellDraft | null {
  const baseline = options.projection();
  const sheet = baseline?.identities.find(
    (sheet) => sheet.name === options.sheet,
  );
  if (!baseline || !sheet) return null;
  const address = spreadsheetAddress(sheet, options.row, options.column);
  const position: SpreadsheetCellDraft["position"] = () => {
    const current = options
      .projection()
      ?.identities.find((sheet) => sheet.id === address.sheetId);
    if (!current) return null;
    const row = spreadsheetAxisPosition(
      current.rows,
      current.nextRow,
      `seed:${current.id}:row:`,
      address.rowId,
    );
    const column = spreadsheetAxisPosition(
      current.columns,
      current.nextColumn,
      `seed:${current.id}:column:`,
      address.columnId,
    );
    return row < 0 || column < 0 ? null : { sheet: current.name, row, column };
  };
  return {
    id: `${address.sheetId}/${address.rowId}/${address.columnId}`,
    position,
    commit: (input) => {
      const target = position();
      if (!target) {
        options.reportError(new Error("SPREADSHEET_CELL_MISSING"));
        return false;
      }
      const original: SpreadsheetEdit = {
        kind: "cell",
        sheet: options.sheet,
        row: options.row,
        column: options.column,
        input,
      };
      try {
        return options.apply(
          { ...original, ...target },
          legacyEditorOperation(original, baseline.identities),
        );
      } catch (error) {
        options.reportError(error);
        return false;
      }
    },
  };
}
