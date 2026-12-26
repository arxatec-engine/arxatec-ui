import { createContext } from "react";

import type { FileXlsxPreviewViewerLabels } from "../types";

export const SpreadsheetLabelsContext = createContext<
  Partial<FileXlsxPreviewViewerLabels> | undefined
>(undefined);
