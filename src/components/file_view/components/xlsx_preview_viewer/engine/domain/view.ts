import type {
  CellRange,
  SheetIdentity,
  WorkbookCell,
  WorkbookObjects,
} from "./types.js";
import type { WorkbookCapabilities } from "../capabilities/types.js";

export interface CellAppearance {
  fontFamily?: string;
  fontSize?: string;
  fontWeight?: number;
  fontStyle?: "italic" | "normal";
  textDecoration?: string;
  color?: string;
  backgroundColor?: string;
  textAlign?: "left" | "center" | "right" | "justify";
  whiteSpace?: "pre-wrap" | "pre";
  paddingLeft?: number;
  alignItems?: "flex-start" | "center" | "flex-end";
  borderTop?: string;
  borderBottom?: string;
  borderLeft?: string;
  borderRight?: string;
}
export interface WorkbookCellView extends WorkbookCell {
  appearance: CellAppearance;
}
export interface WorkbookSheetView extends SheetIdentity {
  nextRow: number;
  nextColumn: number;
  rowCount: number;
  columnCount: number;
  defaultRowHeight: number;
  defaultColumnWidth: number;
  rowDimensions: Record<number, { size?: number; hidden?: boolean }>;
  columnDimensions: Record<number, { size?: number; hidden?: boolean }>;
  cells: Record<string, WorkbookCellView>;
  merges: CellRange[];
}
export interface WorkbookView {
  capabilities?: WorkbookCapabilities;
  sheets: WorkbookSheetView[];
  objects: WorkbookObjects;
  calculationPending: boolean;
  protectedRanges: CellRange[];
}
export interface WorkbookViewUpdate {
  revision: number;
  full?: WorkbookView;
  cells: Array<{
    sheetId: string;
    row: number;
    column: number;
    cell: WorkbookCellView;
  }>;
  objects: WorkbookObjects;
  calculationPending: boolean;
  protectedRanges: CellRange[];
}
