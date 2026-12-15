import { createContext, useContext } from "react";

export interface SpreadsheetNavigation {
  navigate: (
    sheetId: string,
    row?: number,
    column?: number,
    options?: { allowPending?: boolean },
  ) => void;
}
export const SpreadsheetNavigationContext =
  createContext<SpreadsheetNavigation | null>(null);
export const useSpreadsheetNavigation = () =>
  useContext(SpreadsheetNavigationContext);
