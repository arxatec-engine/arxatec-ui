import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import type { SpreadsheetSelection, SpreadsheetSheet } from "../../types";
import { SpreadsheetStructureControls } from "../structure_controls";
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
      className="flex shrink-0 items-center gap-1 border-b px-3 py-1"
      data-slot="spreadsheet-advanced-toolbar"
    >
      <SpreadsheetStructureControls sheet={sheet} selection={selection} />
      <SpreadsheetLinkControl sheet={sheet} selection={selection} />
      <SpreadsheetImageControl sheet={sheet} selection={selection} />
      <SpreadsheetChartControl sheet={sheet} selection={selection} />
      <SpreadsheetPivotControl sheet={sheet} selection={selection} />
    </div>
  );
};
