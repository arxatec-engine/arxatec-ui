import type { ReactNode, Ref } from "react";
import type { SpreadsheetAdvancedLabels } from "../constants/advanced";
import type { WorkbookCapabilities } from "../engine/capabilities/types.js";
import type {
  SpreadsheetCollaboration,
  SpreadsheetPeer,
} from "./collaboration";

import type {
  FileXlsxPreviewViewerLabels,
  SpreadsheetMerge,
  SpreadsheetToolbarRenderer,
} from ".";

export type { CellFormat as SpreadsheetCellFormat } from "../engine/domain/types.js";
import type { CellFormat as SpreadsheetCellFormat } from "../engine/domain/types.js";

export type SpreadsheetEdit =
  | { kind: "cell"; sheet: string; row: number; column: number; input: string }
  | { kind: "clear"; sheet: string; range: SpreadsheetMerge }
  | {
      kind: "format";
      sheet: string;
      range: SpreadsheetMerge;
      format: SpreadsheetCellFormat;
    }
  | {
      kind: "dimension";
      sheet: string;
      axis: "row" | "column";
      index: number;
      size: number;
    }
  | { kind: "merge"; sheet: string; range: SpreadsheetMerge; merge: boolean }
  | {
      kind: "paste";
      sheet: string;
      row: number;
      column: number;
      values: string[][];
    };

export interface SpreadsheetEditorHandle {
  save: () => Promise<Uint8Array<ArrayBuffer>>;
  getRevision: () => number | null;
  focus: () => void;
  flush?: () => Promise<void>;
  saveRecovery?: () => Promise<Uint8Array<ArrayBuffer>>;
}

export interface SpreadsheetEditorLabels extends FileXlsxPreviewViewerLabels {
  ribbon?: string;
  increaseFontSize?: string;
  decreaseFontSize?: string;
  increaseDecimals?: string;
  decreaseDecimals?: string;
  compatibility?: string;
  home?: string;
  insert?: string;
  data?: string;
  cells?: string;
  editCell: string;
  formatting: string;
  font: string;
  fontSize: string;
  bold: string;
  italic: string;
  underline: string;
  strike: string;
  textColor: string;
  fillColor: string;
  alignment: string;
  left: string;
  center: string;
  right: string;
  top: string;
  middle: string;
  bottom: string;
  wrap: string;
  numberFormat: string;
  general: string;
  number: string;
  currency: string;
  percent: string;
  date: string;
  borders: string;
  none: string;
  thin: string;
  medium: string;
  thick: string;
  dotted: string;
  dashed: string;
  double: string;
  dimensions: string;
  rowHeight: string;
  columnWidth: string;
  merge: string;
  unmerge: string;
  clear: string;
  apply: string;
  calculationPending: string;
  externalCalculationPending?: string;
  preservedDrawingNotice?: string;
  editError: string;
  unsupported: string;
}

export interface FileXlsxDocumentEditorProps {
  appearance?: import("../contexts/appearance").SpreadsheetAppearance;
  file: File;
  toolbarActions?: ReactNode;
  renderToolbar?: SpreadsheetToolbarRenderer;
  readOnly?: boolean;
  collaboration?: SpreadsheetCollaboration;
  peers?: SpreadsheetPeer[];
  advancedLabels?: Partial<SpreadsheetAdvancedLabels>;
  className?: string;
  labels?: Partial<SpreadsheetEditorLabels>;
  currencyFormat?: string;
  ref?: Ref<SpreadsheetEditorHandle>;
  onDownload?: () => void | Promise<void>;
  onReady?: (ready: boolean) => void;
  onChange?: (revision: number) => void;
  onError?: (error: Error) => void;
  onUnsupportedFeature?: (capabilities: WorkbookCapabilities) => void;
}
