import type { SpreadsheetEdit, SpreadsheetEditorLabels } from "./editing";

export interface SpreadsheetInputChange {
  start: number;
  end: number;
}

export interface SpreadsheetCellDraft {
  id: string;
  position: () => { sheet: string; row: number; column: number } | null;
  commit: (input: string) => boolean;
  commitAsync?: (input: string) => Promise<boolean>;
  canEdit?: () => boolean;
  captureReference?: (input: string, start: number, end: number) => void;
  updateInput?: (input: string, change?: SpreadsheetInputChange) => void;
}

export interface SpreadsheetEditorController {
  beginCell?: (
    sheet: string,
    row: number,
    column: number,
  ) => SpreadsheetCellDraft | null;
  currencyFormat?: string;
  apply: (edit: SpreadsheetEdit) => boolean;
  applyAsync?: (edit: SpreadsheetEdit) => Promise<boolean>;
  registerDraft: (
    commit: (() => boolean | void | Promise<boolean | void>) | null,
    dirty: boolean,
    owner?: object,
  ) => boolean | void;
  canRegisterDraft?: (owner: object) => boolean;
  retainDraft?: boolean;
  labels: SpreadsheetEditorLabels;
}

export interface SpreadsheetCellEditing {
  draft?: SpreadsheetCellDraft;
  row: number;
  column: number;
  initialValue: string;
  originalValue: string;
  readOnly?: boolean;
  change?: (input: string) => void;
  controller: SpreadsheetEditorController;
  close: (movement?: "next" | "down") => void;
}
