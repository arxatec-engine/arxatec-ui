import type { WorkbookViewUpdate } from "../engine/domain/view.js";
import type { WorkbookMedia } from "../engine/domain/types.js";
import type { WorkbookOperation } from "../engine/domain/operations.js";
import type { SpreadsheetEdit } from "./editing";
import type { WorkbookCapabilities } from "../engine/capabilities/types.js";
import type {
  SpreadsheetBatch,
  SpreadsheetSynchronization,
} from "./collaboration";

export type SpreadsheetEngineCommand =
  | {
      kind: "open";
      bytes: Uint8Array<ArrayBuffer>;
      collaboration?: SpreadsheetSynchronization;
    }
  | { kind: "edit"; id: string; edit: SpreadsheetEdit; shared: boolean }
  | { kind: "apply"; batch: SpreadsheetBatch; shared: boolean }
  | { kind: "synchronize"; state: SpreadsheetSynchronization }
  | { kind: "capture" }
  | { kind: "export" }
  | { kind: "exportRecovery" }
  | { kind: "discard" };
export type SpreadsheetEngineResult =
  | {
      kind: "view";
      view: WorkbookViewUpdate;
      media: WorkbookMedia[];
      pending: string[];
      calculationError?: string;
      batch?: SpreadsheetBatch;
    }
  | { kind: "export"; bytes: Uint8Array<ArrayBuffer> };
export interface SpreadsheetEngineRequest {
  id: number;
  command: SpreadsheetEngineCommand;
}
export type SpreadsheetEngineReply =
  | { id: number; result: SpreadsheetEngineResult; error?: never }
  | {
      id: number;
      error: string;
      capabilities?: WorkbookCapabilities;
      result?: never;
    };
export interface SpreadsheetOperationRequest {
  operations: WorkbookOperation[];
  media?: WorkbookMedia[];
}
export interface SpreadsheetEngineClient {
  request(command: SpreadsheetEngineCommand): Promise<SpreadsheetEngineResult>;
  destroy(): void;
}
