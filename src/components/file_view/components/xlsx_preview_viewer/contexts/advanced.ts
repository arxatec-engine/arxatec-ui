import { createContext, useContext } from "react";
import type {
  SpreadsheetProjection,
  SpreadsheetIdentity,
} from "../utilities/editor/projection";
import type { SpreadsheetAdvancedLabels } from "../constants/advanced";
import type { SpreadsheetOperationRequest } from "../types/engine";
import type { CellAddress } from "../engine/domain/types.js";
import type { SpreadsheetPeer } from "../types/collaboration";

export interface SpreadsheetAdvancedController extends SpreadsheetProjection {
  readOnly: boolean;
  labels: SpreadsheetAdvancedLabels;
  media: Record<string, string>;
  peers: SpreadsheetPeer[];
  apply: (request: SpreadsheetOperationRequest) => Promise<boolean>;
  address: (
    sheet: SpreadsheetIdentity,
    row: number,
    column: number,
  ) => CellAddress;
  reportError: (error: unknown) => void;
  onSelectionChange?: (selection: SpreadsheetPeer["selection"]) => void;
}
export const SpreadsheetAdvancedContext =
  createContext<SpreadsheetAdvancedController | null>(null);
export const useSpreadsheetAdvanced = () =>
  useContext(SpreadsheetAdvancedContext);
