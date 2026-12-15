import type { FileViewLoadingChangeHandler } from "../../../types";
import type { FileWordDocumentConverter } from "../../docx_preview_viewer/types";
import type {
  FileSpreadsheetConverter,
  SpreadsheetToolbarRenderer,
} from "../../xlsx_preview_viewer/types";

export interface FileOfficeViewerProps {
  appearance?: "inherit" | "light";
  className?: string;
  documentLabel?: string;
  url: string;
  sourceId?: string;
  revision?: string;
  renderToolbar?: SpreadsheetToolbarRenderer;
  fileName?: string;
  mimeType?: string;
  isPending?: boolean;
  isError?: boolean;
  onDownload?: () => void;
  onLoadingChange?: FileViewLoadingChangeHandler;
  convertToDocx?: FileWordDocumentConverter;
  convertToXlsx?: FileSpreadsheetConverter;
}
