import type { FormulaReference } from "../formulas/intent.js";
import type {
  CalculationContext,
  CellAddress,
  CellFormat,
  CellRange,
  WorkbookChart,
  WorkbookImage,
  WorkbookPivot,
} from "./types.js";

export type WorkbookOperation =
  | {
      kind: "cell";
      address: CellAddress;
      input: string;
      references?: FormulaReference[];
    }
  | { kind: "format"; range: CellRange; format: CellFormat }
  | { kind: "clear"; range: CellRange }
  | {
      kind: "paste";
      address: CellAddress;
      values: string[][];
      rowIds?: string[];
      columnIds?: string[];
      references?: (FormulaReference[] | null)[][];
    }
  | { kind: "sheet_add"; sheetId: string; name: string; afterId?: string }
  | { kind: "sheet_rename"; sheetId: string; name: string }
  | {
      kind: "sheet_visibility";
      sheetId: string;
      state: "visible" | "hidden" | "veryHidden";
    }
  | { kind: "sheet_remove"; sheetId: string }
  | { kind: "sheet_move"; sheetId: string; afterId: string | null }
  | { kind: "sheet_duplicate"; sheetId: string; newId: string; name: string }
  | {
      kind: "axis_insert";
      sheetId: string;
      axis: "row" | "column";
      beforeId: string | null;
      ids: string[];
    }
  | {
      kind: "axis_remove";
      sheetId: string;
      axis: "row" | "column";
      ids: string[];
    }
  | {
      kind: "dimension";
      sheetId: string;
      axis: "row" | "column";
      id: string;
      size: number;
    }
  | { kind: "merge"; range: CellRange; merge: boolean }
  | {
      kind: "hyperlink";
      address: CellAddress;
      url: string | null;
      text?: string;
    }
  | { kind: "image_set"; image: WorkbookImage; requireExisting?: true }
  | { kind: "image_remove"; id: string; requireExisting?: true }
  | { kind: "chart_set"; chart: WorkbookChart }
  | { kind: "chart_remove"; id: string }
  | { kind: "pivot_set"; pivot: WorkbookPivot }
  | { kind: "pivot_remove"; id: string }
  | { kind: "pivot_refresh"; id: string }
  | {
      kind: "freeze";
      sheetId: string;
      rows: number;
      columns: number;
      rowId?: string;
      columnId?: string;
    }
  | { kind: "filter"; range: CellRange; enabled: boolean }
  | {
      kind: "sort";
      range: CellRange;
      column: number;
      columnId?: string;
      direction: "asc" | "desc";
    };

export interface WorkbookTransaction {
  id: string;
  operations: WorkbookOperation[];
  calculationContext?: CalculationContext;
}
