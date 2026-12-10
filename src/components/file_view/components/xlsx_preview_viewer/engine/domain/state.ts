import type { PivotData } from "../pivots/data.js";
import type { PivotReport } from "../pivots/report.js";
import type { Workbook } from "exceljs";
import type { WorkbookFeaturePolicy } from "../capabilities/registry.js";

import type { WorkbookParts } from "../package/zip.js";
import type { EngineSheet } from "../workbook/identity.js";
import type { WorkbookTransaction } from "./operations.js";
import type {
  CalculationContext,
  CellRange,
  WorkbookMedia,
  WorkbookObjects,
} from "./types.js";

export interface EngineState {
  workbook: Workbook;
  parts: WorkbookParts;
  features: WorkbookFeaturePolicy;
  source: Uint8Array<ArrayBuffer>;
  sheets: EngineSheet[];
  objects: WorkbookObjects;
  media: Map<string, WorkbookMedia>;
  pivotRanges: Map<string, CellRange>;
  pivotReports: Map<string, PivotReport>;
  pivotCaches: Map<string, PivotData>;
  transactions: WorkbookTransaction[];
  receipts: Map<string, { fingerprint: string; revision: number }>;
  revision: number;
  calculationPending: boolean;
  calculationContext: CalculationContext;
  cellCount: number;
  formulaCount: number;
  structuralRevision: number;
  dirtyCells: Set<string>;
  viewChanges: Set<string>;
  viewStructure: boolean;
  theme: string[];
}
