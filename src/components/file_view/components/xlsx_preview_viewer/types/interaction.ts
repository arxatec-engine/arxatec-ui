import type { SpreadsheetEdit, SpreadsheetEditorLabels } from "./editing";

export interface SpreadsheetCellDraft {
  id: string;
  position: () => { sheet: string; row: number; column: number } | null;
  commit: (input: string) => boolean;
}

export interface SpreadsheetEditorController {
  beginCell?: (
    sheet: string,
    row: number,
    column: number,
  ) => SpreadsheetCellDraft | null;
  currencyFormat?: string;
  apply: (edit: SpreadsheetEdit) => boolean;
  registerDraft: (commit: (() => void) | null, dirty: boolean) => void;
  labels: SpreadsheetEditorLabels;
}

export interface SpreadsheetCellEditing {
  draft?: SpreadsheetCellDraft;
  row: number;
  column: number;
  initialValue: string;
  originalValue: string;
  controller: SpreadsheetEditorController;
  close: (movement?: "next" | "down") => void;
}
