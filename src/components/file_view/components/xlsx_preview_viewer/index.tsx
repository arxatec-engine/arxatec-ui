import { FileXlsxPreviewViewerContent } from "./components/file_xlsx_preview_viewer_content";
import type { FileXlsxPreviewViewerProps } from "./types";

export const FileXlsxPreviewViewer = ({
  className,
  ...props
}: FileXlsxPreviewViewerProps) => (
  <FileXlsxPreviewViewerContent className={className} {...props} />
);

export type {
  FileXlsxPreviewViewerProps,
  FileSpreadsheetConverter,
  FileXlsxPreviewViewerLabels,
  SpreadsheetToolbarControls,
  SpreadsheetToolbarRenderer,
} from "./types";

export type {
  WorkbookCapabilities,
  WorkbookFeatureCode,
} from "./engine/capabilities/types.js";

export { FileXlsxDocumentEditor } from "./components/document_editor";
export type {
  FileXlsxDocumentEditorProps,
  SpreadsheetEditorHandle,
  SpreadsheetEditorLabels,
} from "./types/editing";

export type {
  SpreadsheetCollaboration,
  SpreadsheetPeer,
  SpreadsheetBatch,
  SpreadsheetSynchronization,
} from "./types/collaboration";
export type { SpreadsheetAdvancedLabels } from "./constants/advanced";
export type {
  WorkbookOperation,
  WorkbookTransaction,
} from "./engine/domain/operations.js";
export type {
  CellAddress,
  CellRange,
  CellFormat,
  WorkbookChart,
  WorkbookPivot,
  WorkbookImage,
  WorkbookMedia,
} from "./engine/domain/types.js";
