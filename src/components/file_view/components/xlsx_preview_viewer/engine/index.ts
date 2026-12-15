export { openSpreadsheet, restoreSpreadsheet } from "./workbook/open.js";
export { SpreadsheetEngine } from "./workbook/engine.js";
export { parseWorkbookTransaction } from "./domain/validation.js";
export { WORKBOOK_LIMITS, WORKBOOK_PROTOCOL } from "./domain/limits.js";
export { inspectSpreadsheetCapabilities } from "./capabilities/inspect.js";
export {
  parseWorkbookCapabilities,
  workbookCapabilitiesSchema,
  workbookFeatureCodeSchema,
  SpreadsheetFeatureError,
  spreadsheetFeatureFailure,
} from "./capabilities/types.js";
export type {
  WorkbookCapabilities,
  WorkbookFeatureCode,
  WorkbookFeature,
} from "./capabilities/types.js";
export type {
  WorkbookOperation,
  WorkbookTransaction,
} from "./domain/operations.js";
export type {
  CellAddress,
  CellFormat,
  CellRange,
  CellValue,
  SheetIdentity,
  WorkbookCell,
  WorkbookChart,
  WorkbookImage,
  WorkbookMedia,
  WorkbookObjects,
  WorkbookPivot,
  WorkbookRevision,
  CalculationContext,
} from "./domain/types.js";

export type {
  WorkbookView,
  WorkbookSheetView,
  WorkbookViewUpdate,
  WorkbookCellView,
} from "./domain/view.js";
