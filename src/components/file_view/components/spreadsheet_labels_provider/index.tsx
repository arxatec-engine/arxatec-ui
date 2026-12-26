import type { ReactNode } from "react";

import { SpreadsheetLabelsContext } from "../xlsx_preview_viewer/contexts/labels";
import type { FileXlsxPreviewViewerLabels } from "../xlsx_preview_viewer/types";

export interface SpreadsheetLabelsProviderProps {
  labels: Partial<FileXlsxPreviewViewerLabels>;
  children: ReactNode;
}

export const SpreadsheetLabelsProvider = ({
  labels,
  children,
}: SpreadsheetLabelsProviderProps) => (
  <SpreadsheetLabelsContext.Provider value={labels}>
    {children}
  </SpreadsheetLabelsContext.Provider>
);
