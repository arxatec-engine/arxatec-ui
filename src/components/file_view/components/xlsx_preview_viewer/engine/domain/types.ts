export type CellValue = string | number | boolean | null;

export interface CellFormat {
  fontName?: string;
  fontSize?: number;
  bold?: boolean;
  italic?: boolean;
  underline?: boolean;
  strike?: boolean;
  color?: string;
  fill?: string;
  horizontal?: "left" | "center" | "right" | "justify";
  vertical?: "top" | "middle" | "bottom";
  wrap?: boolean;
  indent?: number;
  numberFormat?: string;
  border?:
    "none" | "thin" | "medium" | "thick" | "dotted" | "dashed" | "double";
  borderColor?: string;
}

export interface CellAddress {
  sheetId: string;
  rowId: string;
  columnId: string;
}

export interface CellRange {
  anchor?: {
    startRowId: string;
    endRowId: string;
    startColumnId: string;
    endColumnId: string;
  };
  sheetId: string;
  startRow: number;
  endRow: number;
  startColumn: number;
  endColumn: number;
}

export interface SheetIdentity {
  id: string;
  name: string;
  state: "visible" | "hidden" | "veryHidden";
  rows: string[];
  columns: string[];
}

export interface WorkbookImage {
  id: string;
  sheetId: string;
  mediaId: string;
  rowId: string;
  columnId: string;
  width: number;
  height: number;
  description: string;
  offsetX?: number;
  offsetY?: number;
  crop?: { left: number; top: number; right: number; bottom: number };
}

export interface WorkbookMedia {
  id: string;
  extension: "png" | "jpeg";
  bytes: Uint8Array<ArrayBuffer>;
}

export interface WorkbookChart {
  id: string;
  sheetId: string;
  title: string;
  type: "column" | "bar" | "line" | "pie" | "area" | "scatter";
  source: CellRange;
  rowId: string;
  columnId: string;
  width: number;
  height: number;
  headers: boolean;
  originalPart?: string;
}

export interface PivotMeasure {
  field: number;
  aggregation: "sum" | "count" | "average" | "min" | "max";
  name: string;
}

export interface WorkbookPivot {
  fieldIds?: string[];
  id: string;
  name: string;
  source: CellRange;
  target: CellAddress;
  rows: number[];
  columns: number[];
  values: PivotMeasure[];
  filters: { field: number; values: CellValue[] }[];
  originalPart?: string;
}

export interface CalculationContext {
  timestamp: number;
  seed: number;
  timeZone: string;
}

export interface WorkbookObjects {
  images: WorkbookImage[];
  charts: WorkbookChart[];
  pivots: WorkbookPivot[];
}

export interface WorkbookRevision {
  revision: number;
  transactionId: string;
  changedSheets: string[];
  calculationPending: boolean;
}

export interface WorkbookCell {
  value: CellValue;
  text: string;
  formula?: string;
  valueKind?: "date" | "error";
  format: CellFormat;
  hyperlink?: string;
  calculationPending?: boolean;
}
