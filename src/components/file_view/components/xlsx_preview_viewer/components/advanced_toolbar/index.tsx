import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import type { SpreadsheetSelection, SpreadsheetSheet } from "../../types";
import { SpreadsheetLinkControl } from "../link_control";
import { SpreadsheetImageControl } from "../image_control";
import { SpreadsheetChartControl } from "../chart_control";
import { SpreadsheetPivotControl } from "../pivot_control";

interface Props {
  sheet: SpreadsheetSheet;
  selection: SpreadsheetSelection | null;
}

export const SpreadsheetAdvancedToolbar = ({ sheet, selection }: Props) => {
  const editor = useSpreadsheetAdvanced();
  if (!editor || editor.readOnly) return null;
  return (
    <div
      className="flex min-h-28 items-center gap-2 px-4 py-3"
      data-slot="spreadsheet-advanced-toolbar"
    >
      <SpreadsheetLinkControl sheet={sheet} selection={selection} />
      <SpreadsheetImageControl sheet={sheet} selection={selection} />
      <SpreadsheetChartControl sheet={sheet} selection={selection} />
      <SpreadsheetPivotControl sheet={sheet} selection={selection} />
    </div>
  );
};
