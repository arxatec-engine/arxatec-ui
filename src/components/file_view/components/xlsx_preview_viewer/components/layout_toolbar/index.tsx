import { useSpreadsheetAdvanced } from "../../contexts/advanced";
import { useSpreadsheetEditing } from "../../contexts/editing";
import type { SpreadsheetSelection, SpreadsheetSheet } from "../../types";
import { selectionRange } from "../../utilities/selection";
import { SpreadsheetDimensionControls } from "../dimension_controls";
import { SpreadsheetRibbonGroup } from "../ribbon_group";
import { SpreadsheetStructureControls } from "../structure_controls";

interface Props {
  sheet: SpreadsheetSheet;
  selection: SpreadsheetSelection | null;
}

export const SpreadsheetLayoutToolbar = ({ sheet, selection }: Props) => {
  const editor = useSpreadsheetEditing();
  const advanced = useSpreadsheetAdvanced();
  const range = selection ? selectionRange(selection, sheet.merges) : null;
  if (!editor) return null;
  return (
    <div data-slot="spreadsheet-layout-toolbar" className="flex items-stretch">
      {advanced && (
        <SpreadsheetRibbonGroup
          label={advanced.labels.structure ?? advanced.labels.dimensions}
          className="w-[188px]"
        >
          <SpreadsheetStructureControls sheet={sheet} selection={selection} />
        </SpreadsheetRibbonGroup>
      )}
      <SpreadsheetRibbonGroup
        label={editor.labels.dimensions}
        className="w-[288px]"
      >
        <fieldset disabled={!range} className="min-w-0">
          <SpreadsheetDimensionControls
            labels={editor.labels}
            rowHeight={
              range
                ? (sheet.rows[range.startRow]?.size ?? sheet.defaultRowHeight)
                : sheet.defaultRowHeight
            }
            columnWidth={
              range
                ? (sheet.columns[range.startColumn]?.size ??
                  sheet.defaultColumnWidth)
                : sheet.defaultColumnWidth
            }
            onChange={(axis, size) => {
              if (range)
                editor.apply({
                  kind: "dimension",
                  sheet: sheet.name,
                  axis,
                  index: axis === "row" ? range.startRow : range.startColumn,
                  size,
                });
            }}
          />
        </fieldset>
      </SpreadsheetRibbonGroup>
    </div>
  );
};
