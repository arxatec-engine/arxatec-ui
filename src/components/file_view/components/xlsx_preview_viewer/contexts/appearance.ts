import { createContext, useContext } from "react";
export type SpreadsheetAppearance = "inherit" | "light";
export const SpreadsheetAppearanceContext =
  createContext<SpreadsheetAppearance>("inherit");
export const useSpreadsheetAppearance = () =>
  useContext(SpreadsheetAppearanceContext);
