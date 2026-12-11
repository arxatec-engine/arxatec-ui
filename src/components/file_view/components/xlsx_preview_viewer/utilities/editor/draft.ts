import type { SpreadsheetCellDraft } from "../../types/interaction";
import type { SpreadsheetProjection } from "./projection";
import type { SpreadsheetEdit } from "../../types/editing";
import type { WorkbookOperation } from "../../engine/domain/operations.js";
import { spreadsheetAddress, spreadsheetAxisPosition } from "./address";
import { legacyEditorOperation } from "./operation";
import {
  anchorFormulaInput,
  type FormulaReference,
} from "../../engine/formulas/intent.js";
import { moveDraftReferences } from "./reference_draft";

interface Options {
  projection: () => SpreadsheetProjection | undefined;
  sheet: string;
  row: number;
  column: number;
  apply: (edit: SpreadsheetEdit, intent: WorkbookOperation) => boolean;
  applyAsync?: (
    edit: SpreadsheetEdit,
    intent: WorkbookOperation,
  ) => Promise<boolean>;
  reportError: (error: unknown) => void;
  canEdit?: () => boolean;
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
  let pickedInput = "";
  let picked: FormulaReference[] = [];
  let referenceError = false;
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
  const prepare = (input: string) => {
    const target = position();
    if (!target) {
      options.reportError(new Error("SPREADSHEET_CELL_MISSING"));
      return null;
    }
    const original: SpreadsheetEdit = {
      kind: "cell",
      sheet: options.sheet,
      row: options.row,
      column: options.column,
      input,
    };
    try {
      if (referenceError)
        throw new Error("SPREADSHEET_FORMULA_REFERENCE_INVALID");
      const intent = legacyEditorOperation(original, baseline.identities);
      if (intent.kind === "cell" && intent.references) {
        const captured = moveDraftReferences(pickedInput, input, picked);
        intent.references = intent.references.map(
          (reference) =>
            captured.find(
              (entry) =>
                entry.start === reference.start &&
                entry.token === reference.token,
            ) ?? reference,
        );
      }
      return {
        edit: { ...original, ...target },
        intent,
      };
    } catch (error) {
      options.reportError(error);
      return null;
    }
  };
  return {
    id: `${address.sheetId}/${address.rowId}/${address.columnId}`,
    position,
    canEdit: options.canEdit,
    updateInput: (input, change) => {
      try {
        picked = moveDraftReferences(pickedInput, input, picked, change);
      } catch {
        picked = [];
        referenceError = true;
      }
      if (input === "=" || !input.startsWith("=")) referenceError = false;
      pickedInput = input;
    },
    captureReference: (input, start, end) => {
      const current = options.projection();
      if (!current) return;
      picked = moveDraftReferences(pickedInput, input, picked).filter(
        (reference) =>
          reference.start + reference.token.length <= start ||
          reference.start >= end,
      );
      const references =
        anchorFormulaInput(input, address.sheetId, current.identities) ?? [];
      picked.push(
        ...references.filter(
          (reference) =>
            reference.start >= start &&
            reference.start + reference.token.length <= end,
        ),
      );
      pickedInput = input;
    },
    commit: (input) => {
      const request = prepare(input);
      return request ? options.apply(request.edit, request.intent) : false;
    },
    ...(options.applyAsync
      ? {
          commitAsync: (input: string) => {
            const request = prepare(input);
            return request
              ? options.applyAsync!(request.edit, request.intent)
              : Promise.resolve(false);
          },
        }
      : {}),
  };
}
