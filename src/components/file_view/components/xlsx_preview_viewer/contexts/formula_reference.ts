import { createContext, useContext } from "react";
import type { SpreadsheetSelection } from "../types";

export interface SpreadsheetFormulaReference {
  owner: object;
  begin: () => boolean;
  select: (sheet: string, selection: SpreadsheetSelection) => boolean;
  end: () => void;
}

export const SpreadsheetFormulaReferenceContext = createContext<{
  register: (reference: SpreadsheetFormulaReference) => void;
  release: (owner: object) => void;
  clear: (owner: object) => void;
  begin: () => boolean;
  end: () => void;
} | null>(null);

export const useSpreadsheetFormulaReference = () =>
  useContext(SpreadsheetFormulaReferenceContext);
