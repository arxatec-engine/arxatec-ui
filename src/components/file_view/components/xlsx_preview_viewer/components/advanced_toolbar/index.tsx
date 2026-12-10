import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import type { SpreadsheetSelection, SpreadsheetSheet } from "../../types";
import { SpreadsheetRibbonGroup } from "../ribbon_group";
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
      className="flex items-stretch"
      data-slot="spreadsheet-advanced-toolbar"
    >
      <SpreadsheetRibbonGroup label={editor.labels.elements ?? "Elements"}>
        <div className="flex items-center">
          <SpreadsheetLinkControl sheet={sheet} selection={selection} />
          <SpreadsheetImageControl sheet={sheet} selection={selection} />
        </div>
      </SpreadsheetRibbonGroup>
      <SpreadsheetRibbonGroup label={editor.labels.analysis ?? "Analysis"}>
        <div className="flex items-center">
          <SpreadsheetChartControl sheet={sheet} selection={selection} />
          <SpreadsheetPivotControl sheet={sheet} selection={selection} />
        </div>
      </SpreadsheetRibbonGroup>
    </div>
  );
};
