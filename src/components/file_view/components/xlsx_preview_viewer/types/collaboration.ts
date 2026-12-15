import type { WorkbookMedia, CellAddress } from "../engine/domain/types.js";
import type { WorkbookTransaction } from "../engine/domain/operations.js";

export interface SpreadsheetBatch {
  after?: number;
  transaction: WorkbookTransaction;
  media: WorkbookMedia[];
}
export interface SpreadsheetSynchronization {
  generation: string;
  sequence: number;
  snapshotSequence: number;
  snapshot?: Uint8Array<ArrayBuffer>;
  updates: Array<{ sequence: number; batch: SpreadsheetBatch }>;
  confirmed?: string[];
}
export interface SpreadsheetPeer {
  id: string;
  name: string;
  color: string;
  mode: "read" | "edit";
  selection: { anchor: CellAddress; focus: CellAddress } | null;
}
export interface SpreadsheetCollaboration {
  initial: SpreadsheetSynchronization;
  submit: (batch: SpreadsheetBatch) => Promise<SpreadsheetSynchronization>;
  subscribe: (
    listener: (state: SpreadsheetSynchronization) => void,
  ) => () => void;
  onBusyChange?: (busy: boolean) => void;
  onError?: (error: unknown) => void;
  onPendingChange?: (ids: string[]) => void;
  onSelectionChange?: (selection: SpreadsheetPeer["selection"]) => void;
}
